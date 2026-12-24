import { useState } from "react";
import { AlertOctagon, ArrowLeft, Gavel } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import { CAUSES, SENIOR_ENGINEER } from "@/sim/spec";
import { useInvestigation } from "@/lib/store";

export default function EscalationAlert({ item, goToStep }) {
  const { returnToInvestigation, assignRootCause } = useInvestigation();
  const [mode, setMode] = useState(null);
  const [note, setNote] = useState("");
  const [cause, setCause] = useState("");
  const { escalation } = item;
  if (!escalation) return null;

  // Sending an unresolved case back only makes sense while something is left to measure.
  const openChecks = item.checks.some((c) => c.status !== "completed");
  const canReturn = escalation.rule !== "unresolved" || openChecks;
  const canAssign = item.hypotheses.length > 0;
  const close = () => {
    setMode(null);
    setNote("");
  };

  return (
    <section className="rounded-xl border border-red-200 bg-red-50/70 p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-red-100 text-red-700">
          <AlertOctagon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-heading text-[13.5px] font-semibold text-red-900">Escalated: {escalation.reason}</h3>
          <p className="mt-1 text-[12px] leading-relaxed text-red-900/80">{escalation.detail}</p>
          <p className="mt-1 text-[11px] text-red-900/70">
            Raised by {escalation.raisedBy}. The agent has stopped until {SENIOR_ENGINEER} (senior engineer) decides.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {canReturn && (
              <Button size="sm" onClick={() => setMode("return")}>
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Release to investigation
              </Button>
            )}
            {canAssign && (
              <Button size="sm" variant="outline" className="bg-white" onClick={() => setMode("assign")}>
                <Gavel className="mr-1.5 h-3.5 w-3.5" />
                Assign the root cause
              </Button>
            )}
          </div>
        </div>
      </div>

      <ConfirmationModal
        open={mode === "return"}
        onOpenChange={close}
        title="Release this case?"
        description={`You are deciding as ${SENIOR_ENGINEER}. The agent continues from where it stopped.`}
        confirmLabel="Release case"
        onConfirm={() => {
          returnToInvestigation(item.id, note);
          toast.success("Case released to the investigation");
          close();
        }}
      >
        <Label htmlFor="release-note" className="mb-1.5 block text-[11.5px] font-medium">
          Note for the audit trail (optional)
        </Label>
        <Textarea id="release-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="text-[12px] md:text-[12px]" />
      </ConfirmationModal>

      <ConfirmationModal
        open={mode === "assign"}
        onOpenChange={close}
        title="Assign the root cause"
        description={`You are deciding as ${SENIOR_ENGINEER}. This replaces the agent's diagnosis and opens the corrective action plan.`}
        confirmLabel="Assign cause"
        confirmDisabled={!cause || note.trim().length < 5}
        onConfirm={() => {
          assignRootCause(item.id, cause, note);
          toast.success("Root cause assigned", { description: cause });
          close();
          goToStep(7);
        }}
      >
        <div className="space-y-3">
          <div>
            <Label htmlFor="assign-cause" className="mb-1.5 block text-[11.5px] font-medium">
              Root cause
            </Label>
            <Select value={cause} onValueChange={setCause}>
              <SelectTrigger id="assign-cause" className="h-9 text-[12.5px]">
                <SelectValue placeholder="Choose a cause" />
              </SelectTrigger>
              <SelectContent>
                {CAUSES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="assign-note" className="mb-1.5 block text-[11.5px] font-medium">
              Reason
            </Label>
            <Textarea id="assign-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="text-[12px] md:text-[12px]" />
          </div>
        </div>
      </ConfirmationModal>
    </section>
  );
}
