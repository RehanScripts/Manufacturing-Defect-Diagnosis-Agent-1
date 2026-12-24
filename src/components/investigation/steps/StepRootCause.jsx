import { ArrowRight, Loader2, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import HypothesisCard from "@/components/investigation/HypothesisCard";
import InvestigationTimeline from "@/components/investigation/InvestigationTimeline";
import { useCaseActivity, useInvestigation } from "@/lib/store";

export default function StepRootCause({ item, goToStep }) {
  const { recommendCheck } = useInvestigation();
  const { busy } = useCaseActivity(item.id);
  const { hypotheses, recommended } = item;
  const [top, second] = hypotheses;
  const started = item.stage > 4;
  const gap = top.confidence - second.confidence;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-3">
        <div>
          <h2 className="font-heading text-[14px] font-semibold tracking-[-0.01em] text-[#0B2138]">Possible root causes</h2>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">
            Probabilities given everything observed so far. They add up to 100%, and none of them is confirmed.
          </p>
        </div>
        {hypotheses.map((hypothesis, index) => (
          <HypothesisCard key={hypothesis.name} hypothesis={hypothesis} rank={index} />
        ))}
      </div>

      <aside className="space-y-3">
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
          <h3 className="flex items-center gap-1.5 font-heading text-[12px] font-semibold text-amber-900">
            <Radar className="h-3.5 w-3.5" /> How sure is this?
          </h3>
          <p className="mt-1 text-[11.5px] leading-relaxed text-amber-900/80">
            {gap >= 60
              ? `${top.name} is far ahead, but on records alone. Records can mislead, so a physical check comes first.`
              : `${top.name} and ${second.name.toLowerCase()} are ${gap} points apart. A physical check has to separate them.`}
          </p>
        </div>

        {started ? (
          <Button className="w-full" onClick={() => goToStep(5)}>
            View diagnostic checks <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        ) : (
          <Button className="w-full" disabled={busy || Boolean(item.escalation) || !recommended} onClick={() => recommendCheck(item.id, () => goToStep(5))}>
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {busy ? "Comparing checks…" : "Find the best next check"}
            {!busy && <ArrowRight className="ml-1.5 h-4 w-4" />}
          </Button>
        )}
        {item.escalation && !started && <p className="text-[11px] text-red-800">Resolve the escalation above to continue.</p>}

        <div className="panel p-3.5">
          <h3 className="mb-2.5 font-heading text-[12px] font-semibold tracking-[-0.01em] text-[#0B2138]">Latest events</h3>
          <InvestigationTimeline events={item.timeline.slice(-5)} compact />
        </div>
      </aside>
    </div>
  );
}
