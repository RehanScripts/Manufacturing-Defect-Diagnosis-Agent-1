import { ArrowRight, Database, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import EvidenceCard from "@/components/investigation/EvidenceCard";
import EvidenceSummary from "@/components/investigation/EvidenceSummary";
import { useCaseActivity, useInvestigation } from "@/lib/store";

export default function StepEvidenceRetrieval({ item, goToStep }) {
  const { retrieveEvidence, generateHypotheses, setEvidenceExcluded } = useInvestigation();
  const { busy } = useCaseActivity(item.id);
  const locked = item.diagnosisReview?.state === "approved";

  if (!item.evidence.length) {
    return (
      <div className="panel flex flex-col items-center gap-3 p-10 text-center">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#2563EB]">
          <Database className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-heading text-[14px] font-semibold text-[#0B2138]">Collect the evidence for batch {item.batchId}</h2>
          <p className="mx-auto mt-1 max-w-lg text-[12px] leading-relaxed text-muted-foreground">
            The agent searches machine logs, production records, maintenance records, material reports, past cases and
            procedures, and compares every value with its limit.
          </p>
        </div>
        <Button disabled={busy || !item.vision} onClick={() => retrieveEvidence(item.id)}>
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Search className="mr-1.5 h-4 w-4" />}
          {busy ? "Searching…" : "Retrieve evidence"}
        </Button>
        {!item.vision && <p className="text-[11px] text-muted-foreground">Run the visual inspection first.</p>}
      </div>
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
      <div className="grid h-fit gap-3 md:grid-cols-2">
        {item.evidence.map((evidence) => (
          <EvidenceCard
            key={evidence.id}
            evidence={evidence}
            excluded={item.evidenceReviews[evidence.id] === "Excluded"}
            onExclude={locked ? undefined : (id, excluded) => setEvidenceExcluded(item.id, id, excluded)}
          />
        ))}
      </div>
      <div className="space-y-3">
        <EvidenceSummary item={item} />
        <div className="panel p-4">
          <h3 className="font-heading text-[12.5px] font-semibold text-[#0B2138]">Next step</h3>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
            The agent weighs these records against seven possible causes. Exclude any record you do not trust; the scores
            follow.
          </p>
          {item.hypotheses.length ? (
            <Button className="mt-3 w-full" onClick={() => goToStep(4)}>
              View hypotheses <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          ) : (
            <Button className="mt-3 w-full" disabled={busy || Boolean(item.escalation)} onClick={() => generateHypotheses(item.id, () => goToStep(4))}>
              {busy ? "Scoring…" : "Generate hypotheses"}
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          )}
          {item.escalation && !item.hypotheses.length && (
            <p className="mt-2 text-[11px] text-red-800">Resolve the escalation above to continue.</p>
          )}
        </div>
      </div>
    </div>
  );
}
