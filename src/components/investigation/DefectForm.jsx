import { useMemo, useState } from "react";
import { ImagePlus, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CAUSES, COMPONENT, DEFECT_CATEGORIES, ENGINEERS, FACILITY, MACHINES, MACHINE_IDS } from "@/sim/spec";
import { imageUrl, readUpload } from "@/lib/images";
import { fromDateInput, toDateInput } from "@/lib/format";

const SEVERITIES = ["Low", "Medium", "High", "Critical"];
const NO_DEFECT = "No visible defect";
const text = "h-9 text-[12.5px] md:text-[12.5px]";

const sample = (category) => ({
  kind: "simulated",
  seed: `sample-${Math.random().toString(36).slice(2, 8)}`,
  category: category === NO_DEFECT ? null : category,
  severity: 0.4 + Math.random() * 0.6,
});

function Field({ label, htmlFor, hint, className, children }) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor} className="mb-1.5 block text-[11.5px] font-medium">
        {label}
      </Label>
      {children}
      {hint && <p className="mt-1 text-[10.5px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Choice({ id, value, onChange, options }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="h-9 text-[12.5px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => {
          const [key, label] = Array.isArray(option) ? option : [option, option];
          return (
            <SelectItem key={key} value={key}>
              {label}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

export default function DefectForm({ initial = {}, onSubmit, onSaveDraft, submitLabel = "Start Investigation" }) {
  const [form, setForm] = useState(() => {
    const category = initial.defectCategory || DEFECT_CATEGORIES[0];
    return {
      componentId: initial.componentId || "PMH-88213",
      batchId: initial.batchId || "B-300",
      machineId: initial.machineId || MACHINE_IDS[0],
      inspectedAt: toDateInput(initial.inspectedAt),
      defectCategory: category,
      severity: initial.severity || "Medium",
      description: initial.description || "",
      inspector: initial.inspector || ENGINEERS[1],
      faultSetup: typeof initial.faultSetup === "string" ? initial.faultSetup : "random",
      image: initial.image ?? sample(category),
    };
  });
  const [error, setError] = useState("");
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const preview = useMemo(() => imageUrl(form.image), [form.image]);

  // The sample photo follows the reported category until the user picks a photo themselves.
  const setCategory = (category) =>
    setForm((prev) => ({
      ...prev,
      defectCategory: category,
      image: prev.image?.kind === "simulated" && prev.image.category === prev.defectCategory ? sample(category) : prev.image,
    }));

  const applyFile = async (file) => {
    try {
      const image = await readUpload(file);
      set("image", image);
    } catch (problem) {
      toast.error("Could not use this file", { description: problem.message });
    }
  };

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) applyFile(file);
  };

  const loadExample = async () => {
    const blob = await (await fetch("/images/demo-inspection.png")).blob();
    applyFile(new File([blob], "example-photo.png", { type: blob.type }));
  };

  const submit = () => {
    if (!form.componentId.trim() || !form.batchId.trim()) return setError("Component ID and batch ID are required.");
    if (form.description.trim().length < 10) return setError("Describe the defect in at least 10 characters.");
    if (!form.image) return setError("Add an inspection image: the agent needs one to look at.");
    setError("");
    return onSubmit({ ...form, inspectedAt: fromDateInput(form.inspectedAt || toDateInput()) });
  };

  const imageName =
    form.image?.kind === "upload" ? form.image.name : form.image ? `Simulated camera · ${form.image.category ?? NO_DEFECT}` : "";

  return (
    <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
      <div className="panel p-4 sm:p-5">
        <h2 className="font-heading text-[14px] font-semibold tracking-[-0.01em] text-[#0B2138]">Defect report</h2>
        <p className="mb-4 mt-0.5 text-[11.5px] text-muted-foreground">
          {FACILITY} · {COMPONENT}, CNC machining
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Component ID" htmlFor="component-id">
            <Input id="component-id" value={form.componentId} onChange={(e) => set("componentId", e.target.value)} className={text} />
          </Field>
          <Field label="Production batch ID" htmlFor="batch-id">
            <Input id="batch-id" value={form.batchId} onChange={(e) => set("batchId", e.target.value)} className={text} />
          </Field>
          <Field label="Machine" htmlFor="machine" hint={MACHINES[form.machineId].line}>
            <Choice id="machine" value={form.machineId} onChange={(v) => set("machineId", v)} options={MACHINE_IDS} />
          </Field>
          <Field label="Inspection date" htmlFor="inspected-at">
            <Input id="inspected-at" type="date" max={toDateInput()} value={form.inspectedAt} onChange={(e) => set("inspectedAt", e.target.value)} className={text} />
          </Field>
          <Field label="Defect category" htmlFor="category">
            <Choice id="category" value={form.defectCategory} onChange={setCategory} options={DEFECT_CATEGORIES} />
          </Field>
          <Field label="Severity" htmlFor="severity">
            <Choice id="severity" value={form.severity} onChange={(v) => set("severity", v)} options={SEVERITIES} />
          </Field>
          <Field label="Defect description" htmlFor="description" className="sm:col-span-2">
            <Textarea
              id="description"
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              rows={3}
              className="text-[12.5px] md:text-[12.5px]"
              placeholder="What the defect looks like, where it is on the part and how it was found."
            />
          </Field>
          <Field label="Inspector" htmlFor="inspector">
            <Choice id="inspector" value={form.inspector} onChange={(v) => set("inspector", v)} options={ENGINEERS} />
          </Field>
          <Field
            label="Hidden fault in the simulator"
            htmlFor="fault"
            hint="The agent never sees this. It decides which measurements the machine will produce."
          >
            <Choice
              id="fault"
              value={form.faultSetup}
              onChange={(v) => set("faultSetup", v)}
              options={[["random", "Random (blind test)"], ...CAUSES]}
            />
          </Field>
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button onClick={submit}>{submitLabel}</Button>
          {onSaveDraft && (
            <Button
              variant="outline"
              onClick={() => onSaveDraft({ ...form, inspectedAt: fromDateInput(form.inspectedAt || toDateInput()) })}
            >
              Save Draft
            </Button>
          )}
        </div>
      </div>

      <div className="panel h-fit p-4 sm:p-5">
        <h2 className="font-heading text-[14px] font-semibold tracking-[-0.01em] text-[#0B2138]">Inspection image</h2>
        <p className="mt-0.5 text-[11.5px] text-muted-foreground">Uploaded photos stay in this browser.</p>

        <div className="relative mt-3 overflow-hidden rounded-lg border border-border bg-secondary/40">
          {preview ? (
            <>
              <img src={preview} alt="Inspection preview" className="max-h-[320px] w-full object-contain" />
              <button
                type="button"
                onClick={() => set("image", null)}
                className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-md bg-white/90 text-slate-700 shadow-sm hover:bg-white"
                aria-label="Remove image"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <div className="flex h-[220px] flex-col items-center justify-center gap-2 text-muted-foreground">
              <ImagePlus className="h-6 w-6" />
              <p className="text-[11.5px]">No image selected</p>
            </div>
          )}
        </div>
        {imageName && <p className="mt-2 truncate text-[11px] text-muted-foreground">{imageName}</p>}

        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Simulated photo of" htmlFor="sample" className="min-w-[180px] flex-1">
            <Select
              value={form.image?.kind === "simulated" ? form.image.category ?? NO_DEFECT : ""}
              onValueChange={(value) => set("image", sample(value))}
            >
              <SelectTrigger id="sample" className="h-9 text-[12.5px]">
                <SelectValue placeholder="Choose a defect" />
              </SelectTrigger>
              <SelectContent>
                {[...DEFECT_CATEGORIES, NO_DEFECT].map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Button variant="outline" asChild>
            <label htmlFor="defect-image-input" className="cursor-pointer">
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              Upload photo
            </label>
          </Button>
          <input id="defect-image-input" type="file" accept="image/*" className="sr-only" onChange={handleFile} />
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
          Pick a photo that does not match the category to see whether the agent notices. No photo at hand?{" "}
          <button type="button" className="font-medium text-[#2563EB] hover:underline" onClick={loadExample}>
            Use the example photo
          </button>
        </p>
      </div>
    </div>
  );
}
