import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import ChartCard from "@/components/charts/ChartCard";
import { CAUSES } from "@/sim/spec";
import { evaluateAgent } from "@/sim/evaluate";
import { modelMeta } from "@/sim/inference";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/evaluation")({
  component: EvaluationPage,
  head: () => ({ meta: [{ title: "Agent Evaluation — Manufacturing Quality AI" }] }),
});

const SHORT = {
  "Tool Wear": "Tool",
  "Fixture Misalignment": "Fixture",
  "Incorrect Machining Parameters": "Parameters",
  "Material Inconsistency": "Material",
  "Coolant-Related Issue": "Coolant",
  "Measurement Variation": "Gauge",
  "Unmodelled Cause": "Unmodelled",
};
const CASES = 1000;

function EvaluationPage() {
  const [result, setResult] = useState(null);
  const [offset, setOffset] = useState(0);
  const [running, setRunning] = useState(false);

  const run = () => {
    setRunning(true);
    // Let the button repaint before the calculation blocks the page for a moment.
    setTimeout(() => {
      setResult(evaluateAgent(CASES, offset));
      setOffset((v) => v + CASES);
      setRunning(false);
    }, 30);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="How good is the agent?"
        title="Agent Evaluation"
        subtitle="Runs the agent on fresh simulated cases and compares its answer with the hidden fault. Every run uses new cases."
        actions={
          <Button onClick={run} disabled={running}>
            {running ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Play className="mr-1.5 h-4 w-4" />}
            {running ? "Running…" : `Run ${formatNumber(CASES)} ${result ? "new " : ""}cases`}
          </Button>
        }
      />

      {!result && (
        <div className="panel p-10 text-center text-[12.5px] text-muted-foreground">
          The agent learned its probabilities from {formatNumber(modelMeta.alarms)} simulated alarms. The test cases use different random seeds.
        </div>
      )}

      {result && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Right from records alone" value={formatPercent(result.accuracy.evidenceOnly)} hint="Before any physical check" />
            <StatCard label="Right after its checks" value={formatPercent(result.accuracy.guided)} hint={`${result.checks.guided.toFixed(2)} checks per case on average`} tone="success" />
            <StatCard label="Same, checks picked at random" value={formatPercent(result.accuracy.random)} hint={`${result.checks.random.toFixed(2)} checks per case on average`} />
            <StatCard label="Handed to a person" value={formatPercent(result.escalated)} hint="Low confidence or no known cause" tone="warning" />
          </div>

          <div className="grid gap-3 xl:grid-cols-3">
            <ChartCard className="xl:col-span-2" title="Hidden fault against the agent's answer" subtitle="Rows: what was really wrong. Columns: what the agent said. Share of each row.">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-separate border-spacing-0.5 text-[11px]">
                  <thead>
                    <tr>
                      <th />
                      {CAUSES.map((c) => (
                        <th key={c} scope="col" className="px-1 pb-1 font-medium text-muted-foreground">
                          {SHORT[c]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {CAUSES.map((truth) => {
                      const total = Object.values(result.confusion[truth]).reduce((s, v) => s + v, 0);
                      return (
                        <tr key={truth}>
                          <th scope="row" className="whitespace-nowrap pr-2 text-left font-medium text-foreground">
                            {SHORT[truth]} <span className="num font-normal text-muted-foreground">({total})</span>
                          </th>
                          {CAUSES.map((answer) => {
                            const share = total ? result.confusion[truth][answer] / total : 0;
                            return (
                              <td
                                key={answer}
                                className={cn("num rounded px-1 py-1.5 text-center", share > 0.5 ? "text-white" : "text-foreground")}
                                style={{ background: `rgba(37, 99, 235, ${share ? 0.08 + share * 0.85 : 0.03})` }}
                              >
                                {share ? formatPercent(share, 0) : ""}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </ChartCard>

            <ChartCard title="Can its confidence be trusted?" subtitle="When it says 90%, is it right 90% of the time?">
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="border-b border-border text-[10px] uppercase tracking-[0.07em] text-muted-foreground">
                    <th className="py-2 font-semibold">It said</th>
                    <th className="py-2 font-semibold">It was right</th>
                    <th className="py-2 text-right font-semibold">Cases</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.calibration.map((b) => (
                    <tr key={b.from}>
                      <td className="num py-2">{b.n ? formatPercent(b.confidence, 0) : `${Math.round(b.from * 100)}–${Math.round(b.to * 100)}%`}</td>
                      <td className="num py-2 font-semibold">{b.n ? formatPercent(b.accuracy, 0) : "—"}</td>
                      <td className="num py-2 text-right text-muted-foreground">{b.n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">Rows with few cases swing a lot from run to run.</p>
            </ChartCard>
          </div>

          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] leading-relaxed text-amber-900">
            These numbers hold for this simulator only. The agent learned from the same kind of plant it is tested on. Real machines would need
            their own data, and the accuracy there would be lower until proven otherwise.
          </p>
        </>
      )}
    </div>
  );
}
