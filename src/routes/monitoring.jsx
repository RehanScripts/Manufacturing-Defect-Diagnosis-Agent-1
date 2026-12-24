import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/common/PageHeader";
import StatusBadge from "@/components/common/StatusBadge";
import ChartCard from "@/components/charts/ChartCard";
import CategoryDonut from "@/components/charts/CategoryDonut";
import { MonitoringBatches } from "@/components/investigation/MonitoringPanel";
import { formatPercent } from "@/lib/format";
import { useInvestigation } from "@/lib/store";

export const Route = createFileRoute("/monitoring")({
  component: MonitoringPage,
  head: () => ({ meta: [{ title: "Quality Monitoring — Manufacturing Quality AI" }] }),
});

const COLORS = { Effective: "#059669", "Partially Effective": "#F59E0B", "Insufficient Data": "#94A3B8", Ineffective: "#DC2626" };

function MonitoringPage() {
  const { cases } = useInvestigation();
  // Every fix ever assessed, including the ones that failed before a case was reopened.
  const fixes = cases.flatMap((c) => [
    ...(c.effectiveness ? [{ item: c, cause: c.diagnosis.primary, ...c.effectiveness }] : []),
    ...c.attempts.map((a) => ({ item: c, cause: a.cause, ...a.effectiveness })),
  ]);
  const share = Object.entries(COLORS)
    .map(([name, color]) => ({ name, color, value: fixes.filter((f) => f.result === name).length }))
    .filter((x) => x.value);
  const active = cases.filter((c) => c.actionsApproved);

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="After the fix" title="Quality Monitoring" subtitle="Did the corrective actions work? Judged only from the batches produced afterwards." />

      <div className="grid gap-3 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Before and after each fix" subtitle="Rate of the investigated defect">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-[0.07em] text-muted-foreground">
                  {["Case", "Fixed cause", "Before", "After", "Result"].map((h) => (
                    <th key={h} className="py-2 pr-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {fixes.map((f) => (
                  <tr key={`${f.item.id}-${f.at}`}>
                    <td className="py-2 pr-3">
                      <Link to="/cases/$caseId" params={{ caseId: f.item.id }} search={{}} className="num font-medium text-[#2563EB] hover:underline">
                        {f.item.id}
                      </Link>
                    </td>
                    <td className="py-2 pr-3 text-foreground">{f.cause}</td>
                    <td className="num py-2 pr-3 text-muted-foreground">{formatPercent(f.before)}</td>
                    <td className="num py-2 pr-3 font-medium text-foreground">{formatPercent(f.after)}</td>
                    <td className="py-2">
                      <StatusBadge value={f.result} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {fixes.length === 0 && <p className="py-8 text-center text-[12px] text-muted-foreground">No fix has been assessed yet.</p>}
          </div>
        </ChartCard>
        <ChartCard title="Assessed fixes">
          {share.length ? <CategoryDonut data={share} centerLabel="Fixes" /> : <p className="py-8 text-center text-[12px] text-muted-foreground">Nothing to show yet.</p>}
        </ChartCard>
      </div>

      {active.map((item) => (
        <section key={item.id} className="panel overflow-hidden">
          <div className="flex flex-col gap-2 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="num text-[12.5px] font-semibold text-foreground">{item.id}</span>
                <StatusBadge value={item.status} />
                {item.effectiveness && <StatusBadge value={item.effectiveness.result} />}
              </div>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                {item.defectCategory} on {item.machineId} · {item.monitoring.length} of 3 batches
              </p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/cases/$caseId" params={{ caseId: item.id }} search={{ step: 7 }}>
                {item.monitoring.length < 3 ? "Run monitoring" : "Open"} <ExternalLink className="ml-1.5 h-3 w-3" />
              </Link>
            </Button>
          </div>
          <MonitoringBatches item={item} />
        </section>
      ))}
    </div>
  );
}
