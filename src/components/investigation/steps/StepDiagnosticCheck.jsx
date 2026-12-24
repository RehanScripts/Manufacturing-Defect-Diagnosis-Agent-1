import { useState } from "react";
import { ArrowRight, CheckCircle2, ClipboardList, FlaskConical, Loader2, PencilLine, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import DiagnosticCheckCard from "@/components/investigation/DiagnosticCheckCard";
import { OUTCOME_LABEL, getCheck } from "@/sim/checks";
import { gainText } from "@/sim/engine";
import { useCaseActivity, useInvestigation } from "@/lib/store";

const OUTCOMES = Object.values(OUTCOME_LABEL);

export default function StepDiagnosticCheck({ item, goToStep }) {
  const { approveCheck, rejectCheck, runCheck, enterCheckResult } = useInvestigation();
  const { busy } = useCaseActivity(item.id);
  const [picker, setPicker] = useState(false);
  const [selected, setSelected] = useState(null);
  const [resultFor, setResultFor] = useState(null);
  const [outcome, setOutcome] = useState(OUTCOMES[0]);
  const [notes, setNotes] = useState("");

  const { recommended } = item;
  const by = (status) => item.checks.filter((c) => c.status === status);
  const approved = by("approved");
  const completed = by("completed");
  const gains = Object.fromEntries((recommended?.options ?? []).map((o) => [o.id, o.gain]));
  const locked = item.diagnosisReview?.state === "approved" || Boolean(item.escalation);
  const suggest = !locked && !approved.length && recommended && (recommended.needed || !completed.length);
  const selectable = item.checks.filter((c) => c.status === "available" || c.status === "rejected");

  const approve = (id) => {
    approveCheck(item.id, id);
    toast.success(`${getCheck(id).name} approved`, { description: `Released to ${getCheck(id).engineer}.` });
    setPicker(false);
    setSelected(null);
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading text-[14px] font-semibold tracking-[-0.01em] text-[#0B2138]">Diagnostic checks</h2>
        <p className="mt-0.5 text-[11.5px] text-muted-foreground">
          The agent ranks checks by how much uncertainty each is expected to remove. Nothing is measured without your approval.
        </p>
      </div>

      {suggest && (
        <div className="panel p-4">
          <p className="mb-3 flex items-start gap-2 rounded-lg bg-[#F4F8FF] p-2.5 text-[11.5px] leading-relaxed text-[#12406F]">
            <FlaskConical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
            <span>
              <span className="font-semibold">{getCheck(recommended.id).name}</span> {gainText(recommended.gain).replace(/^expected/, "is expected")}.
            </span>
          </p>
          <DiagnosticCheckCard entry={item.checks.find((c) => c.id === recommended.id)} recommended />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => approve(recommended.id)}>
              <CheckCircle2 className="mr-1.5 h-4 w-4" /> Approve check
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                rejectCheck(item.id, recommended.id);
                toast.info("Recommendation declined", { description: "The agent moved to the next best check." });
              }}
            >
              <XCircle className="mr-1.5 h-3.5 w-3.5" /> Decline
            </Button>
          </div>
        </div>
      )}

      {approved.map((entry) => {
        const check = getCheck(entry.id);
        return (
          <div key={entry.id} className="flex flex-col gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[13px] font-semibold text-foreground">
                {check.id} · {check.name}
              </p>
              <p className="text-[11.5px] text-muted-foreground">
                Approved and assigned to {check.engineer}, about {check.minutes} minutes.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy || locked} onClick={() => runCheck(item.id, entry.id, () => goToStep(6))}>
                {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="mr-1.5 h-3.5 w-3.5" />}
                {busy ? "Measuring…" : "Take the measurement"}
              </Button>
              <Button size="sm" variant="outline" className="bg-white" disabled={busy || locked} onClick={() => setResultFor(entry.id)}>
                <PencilLine className="mr-1.5 h-3.5 w-3.5" /> Enter a result by hand
              </Button>
            </div>
          </div>
        );
      })}

      {completed.length > 0 && (
        <div className="panel p-4">
          <h3 className="mb-2 font-heading text-[13px] font-semibold text-[#0B2138]">Completed checks</h3>
          <div className="space-y-2">
            {completed.map(({ id, result }) => (
              <div key={id} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12.5px] font-medium text-foreground">
                    {id} · {getCheck(id).name}
                  </p>
                  <span className="rounded bg-secondary px-1.5 py-0.5 text-[10.5px] font-medium text-[#12406F]">{result.outcome}</span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{result.finding}</p>
                <p className="mt-1 text-[10.5px] text-muted-foreground">
                  {result.by}
                  {result.manual && " · entered by hand"}
                </p>
              </div>
            ))}
          </div>
          <Button className="mt-3" disabled={busy} onClick={() => goToStep(6)}>
            Go to the diagnosis <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        </div>
      )}

      {!locked && selectable.length > 0 && (
        <div>
          <Button variant="outline" size="sm" aria-expanded={picker} onClick={() => setPicker((v) => !v)}>
            <ClipboardList className="mr-1.5 h-3.5 w-3.5" />
            {picker ? "Hide the other checks" : "Choose a check yourself"}
          </Button>
          {picker && (
            <div className="panel mt-3 p-4">
              <div className="space-y-2">
                {selectable.map((entry) => (
                  <DiagnosticCheckCard
                    key={entry.id}
                    entry={entry}
                    gain={gains[entry.id]}
                    recommended={entry.id === recommended?.id}
                    selected={selected === entry.id}
                    compact
                    onSelect={() => setSelected(entry.id)}
                  />
                ))}
              </div>
              <Button className="mt-3" disabled={!selected || busy} onClick={() => approve(selected)}>
                <CheckCircle2 className="mr-1.5 h-4 w-4" /> Approve selected check
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmationModal
        open={Boolean(resultFor)}
        onOpenChange={() => setResultFor(null)}
        title="Enter a result by hand"
        description={resultFor ? `${resultFor} · ${getCheck(resultFor).name}. This replaces the simulated measurement and is marked in the audit trail.` : ""}
        confirmLabel="Submit result"
        onConfirm={() => {
          enterCheckResult(item.id, resultFor, { outcome, notes }, () => goToStep(6));
          setResultFor(null);
          setNotes("");
        }}
      >
        <div className="space-y-3">
          <RadioGroup value={outcome} onValueChange={setOutcome} aria-label="Result" className="space-y-1.5">
            {OUTCOMES.map((option) => (
              <div key={option} className="flex items-center gap-2">
                <RadioGroupItem value={option} id={`outcome-${option}`} />
                <Label htmlFor={`outcome-${option}`} className="text-[12px] font-normal">
                  {option}
                </Label>
              </div>
            ))}
          </RadioGroup>
          <div>
            <Label htmlFor="result-notes" className="mb-1.5 block text-[11.5px] font-medium">
              Measured value or observation (optional)
            </Label>
            <Textarea id="result-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="text-[12px] md:text-[12px]" />
          </div>
        </div>
      </ConfirmationModal>
    </div>
  );
}
