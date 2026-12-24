import { useState } from "react";
import { ArrowRight, BadgeCheck, FileSearch, ShieldAlert, ThumbsDown, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import { canApproveDiagnosis } from "@/sim/engine";
import { POLICY } from "@/sim/inference";
import { useCaseActivity, useInvestigation } from "@/lib/store";
import { cn } from "@/lib/utils";

function Observations({ title, items, tone, empty }) {
  return (
    <div>
      <p className={cn("mb-1.5 text-[10px] font-semibold uppercase tracking-[0.07em]", tone)}>{title}</p>
      <ul className="space-y-1">
        {items.length === 0 && <li className="text-[11.5px] text-muted-foreground">{empty}</li>}
        {items.slice(0, 6).map((x) => (
          <li key={x.id} className="text-[11.5px] leading-snug text-muted-foreground">
            <span className="num mr-1.5 rounded bg-secondary px-1 py-0.5 text-[9.5px] font-semibold text-[#12406F]">{x.id}</span>
            {x.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function StepDiagnosis({ item, goToStep }) {
  const { approveDiagnosis, rejectDiagnosis, escalate } = useInvestigation();
  const { busy } = useCaseActivity(item.id);
  const [mode, setMode] = useState(null);
  const [reason, setReason] = useState("");
  const { diagnosis, diagnosisReview: review } = item;

  if (!diagnosis) {
    return (
      <div className="panel p-8 text-center">
        <p className="text-[12.5px] text-muted-foreground">There is no diagnosis yet. It appears after the first diagnostic check.</p>
        <Button className="mt-3" variant="outline" onClick={() => goToStep(5)}>
          Go to diagnostic checks
        </Button>
      </div>
    );
  }

  const approved = review?.state === "approved";
  const allowed = canApproveDiagnosis(item);
  const openChecks = item.checks.some((c) => c.status === "available" || c.status === "approved");
  const rows = item.hypotheses.map((h) => {
    const before = item.previousHypotheses?.find((x) => x.name === h.name)?.confidence;
    return { name: h.name, before, after: h.confidence, delta: before === undefined ? 0 : h.confidence - before };
  });
  const close = () => {
    setMode(null);
    setReason("");
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <div className="panel p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-muted-foreground">Most likely root cause</p>
              <h2 className="mt-1 font-heading text-[19px] font-semibold tracking-[-0.02em] text-[#0B2138]">{diagnosis.primary}</h2>
            </div>
            {!diagnosis.assigned && (
              <p className="num font-heading text-[24px] font-semibold leading-none text-[#1D4FD8]">{diagnosis.confidence}%</p>
            )}
          </div>
          <span
            className={cn(
              "mt-2 inline-block rounded px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
              approved
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : diagnosis.unresolved
                  ? "bg-red-50 text-red-700 ring-red-200"
                  : "bg-amber-50 text-amber-700 ring-amber-200"
            )}
          >
            {diagnosis.status}
          </span>
          <p className="mt-3 rounded-lg bg-secondary/60 p-3 text-[12px] leading-relaxed text-foreground">
            {diagnosis.assigned ? `Assigned by ${review.by}. ${review.note} The agent's own view: ${diagnosis.summary}` : diagnosis.summary}
          </p>
          {!diagnosis.assigned && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Observations title="Speaks for it" items={diagnosis.supporting} tone="text-emerald-700" empty="Nothing specific." />
              <Observations title="Speaks against it" items={diagnosis.contradicting} tone="text-red-700" empty="Nothing found." />
            </div>
          )}
        </div>

        <div className="panel overflow-hidden">
          <div className="border-b border-border px-4 py-2.5">
            <h3 className="font-heading text-[13px] font-semibold tracking-[-0.01em] text-[#0B2138]">What the last result changed</h3>
          </div>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border bg-secondary/50 text-[10px] uppercase tracking-[0.07em] text-muted-foreground">
                <th className="px-4 py-2 font-semibold">Hypothesis</th>
                <th className="px-3 py-2 font-semibold">Before</th>
                <th className="px-3 py-2 font-semibold">Now</th>
                <th className="px-4 py-2 font-semibold">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-[12px]">
              {rows.map((row) => (
                <tr key={row.name}>
                  <td className="px-4 py-2 font-medium text-foreground">{row.name}</td>
                  <td className="num px-3 py-2 text-muted-foreground">{row.before === undefined ? "—" : `${row.before}%`}</td>
                  <td className="num px-3 py-2 font-semibold text-foreground">{row.after}%</td>
                  <td
                    className={cn("num px-4 py-2 text-[11.5px]", row.delta > 0 ? "text-emerald-700" : row.delta < 0 ? "text-red-700" : "text-muted-foreground")}
                  >
                    {row.delta === 0 ? "no change" : `${row.delta > 0 ? "+" : "−"}${Math.abs(row.delta)} points`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <aside className="space-y-3">
        <div className="panel p-4">
          <h3 className="font-heading text-[13px] font-semibold tracking-[-0.01em] text-[#0B2138]">Your decision</h3>
          {approved ? (
            <>
              <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-emerald-800">
                <BadgeCheck className="h-3.5 w-3.5" /> Approved by {review.by}
              </p>
              <Button className="mt-3 w-full" onClick={() => goToStep(7)}>
                Open corrective action <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </>
          ) : item.escalation ? (
            <p className="mt-2 text-[11.5px] leading-relaxed text-red-900/80">Resolve the escalation above first.</p>
          ) : (
            <>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                {diagnosis.needsMore
                  ? "The agent advises one more check before a decision."
                  : allowed
                    ? "The agent has measured what it considers useful."
                    : `Approval needs at least ${Math.round(POLICY.minimum * 100)}% for a known cause. Measure more or escalate.`}
              </p>
              <div className="mt-3 space-y-2">
                {openChecks && (
                  <Button variant={diagnosis.needsMore ? "default" : "outline"} className="w-full" disabled={busy} onClick={() => goToStep(5)}>
                    <FileSearch className="mr-1.5 h-3.5 w-3.5" /> Run another check
                  </Button>
                )}
                <Button variant={diagnosis.needsMore ? "outline" : "default"} className="w-full" disabled={!allowed || busy} onClick={() => setMode("approve")}>
                  <BadgeCheck className="mr-1.5 h-4 w-4" /> Approve diagnosis
                </Button>
                <Button variant="outline" className="w-full" disabled={busy} onClick={() => setMode("reject")}>
                  <ThumbsDown className="mr-1.5 h-3.5 w-3.5" /> Reject diagnosis
                </Button>
                <Button variant="outline" className="w-full border-red-200 text-red-700 hover:bg-red-50 hover:text-red-700" disabled={busy} onClick={() => setMode("escalate")}>
                  <ShieldAlert className="mr-1.5 h-3.5 w-3.5" /> Escalate to senior engineer
                </Button>
              </div>
            </>
          )}
        </div>

        {review?.state === "rejected" && (
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-red-800">
              <XCircle className="h-3.5 w-3.5" /> You rejected {review.cause.toLowerCase()}
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-red-900/80">
              {review.reason} The agent now treats that cause as five times less likely.
            </p>
          </div>
        )}

        {item.attempts.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <p className="text-[12px] font-semibold text-amber-900">Earlier fixes that did not work</p>
            {item.attempts.map((attempt) => (
              <p key={attempt.effectiveness.at} className="mt-1 text-[11.5px] leading-relaxed text-amber-900/80">
                {attempt.cause}: {attempt.effectiveness.rationale}
              </p>
            ))}
          </div>
        )}
      </aside>

      <ConfirmationModal
        open={mode === "approve"}
        onOpenChange={close}
        title="Approve this diagnosis?"
        description={`${diagnosis.primary}, ${diagnosis.confidence}%. The agent then drafts a corrective action plan, which needs its own approval.`}
        confirmLabel="Approve diagnosis"
        onConfirm={() => {
          approveDiagnosis(item.id);
          close();
          toast.success("Diagnosis approved");
          goToStep(7);
        }}
      />
      <ConfirmationModal
        open={mode === "reject" || mode === "escalate"}
        onOpenChange={close}
        title={mode === "escalate" ? "Escalate to the senior engineer" : "Reject this diagnosis"}
        description={
          mode === "escalate"
            ? "The agent stops until the senior engineer decides."
            : "Your rejection counts against this cause and the scores are recalculated."
        }
        confirmLabel={mode === "escalate" ? "Escalate case" : "Reject diagnosis"}
        tone="destructive"
        confirmDisabled={reason.trim().length < 5}
        onConfirm={() => {
          if (mode === "escalate") {
            escalate(item.id, reason.trim());
            toast.info("Case escalated");
          } else {
            rejectDiagnosis(item.id, reason.trim());
            toast.info("Diagnosis rejected", { description: "The scores were recalculated." });
          }
          close();
        }}
      >
        <Label htmlFor="decision-reason" className="mb-1.5 block text-[11.5px] font-medium">
          Reason
        </Label>
        <Textarea id="decision-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="text-[12px] md:text-[12px]" />
      </ConfirmationModal>
    </div>
  );
}
