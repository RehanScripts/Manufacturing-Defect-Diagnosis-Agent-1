import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, Play, SearchCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/common/PageHeader";
import StatusBadge from "@/components/common/StatusBadge";
import ChartCard from "@/components/charts/ChartCard";
import BatchRateChart from "@/components/charts/BatchRateChart";
import { CAUSES, LIMITS, MACHINES, MACHINE_IDS } from "@/sim/spec";
import { SIGNALS } from "@/sim/signals";
import { categoryRate, dominantCategory, feedFromDeviation, isAlarm } from "@/sim/plant";
import { latestBatch, machineStatus } from "@/sim/engine";
import { formatDateTime, formatPercent } from "@/lib/format";
import { useInvestigation } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/production")({
  component: ProductionPage,
  head: () => ({ meta: [{ title: "Production Line — Manufacturing Quality AI" }] }),
});

const READINGS = [
  { key: "vibration", label: "Vibration", ok: ["normal"], show: (v) => `${v.toFixed(1)} mm/s` },
  { key: "spindleLoad", label: "Spindle load", ok: ["normal"], show: (v) => `${Math.round(v)}%` },
  { key: "feedTrace", label: "Feed", ok: ["inside window"], show: (v) => `${feedFromDeviation(v).toFixed(3)} mm/rev` },
  { key: "coolantLog", label: "Coolant", ok: ["in specification"], show: (v) => `${v.toFixed(1)}%` },
  { key: "toolOverdue", label: "Tool cycles", ok: ["on schedule"], show: (v) => `${LIMITS.toolInterval + v} of ${LIMITS.toolInterval}` },
];

function MachineCard({ id, revealed }) {
  const { state, openCaseFromBatch, injectFault } = useInvestigation();
  const navigate = useNavigate();
  const status = machineStatus(state, id);
  const batch = latestBatch(state, id);
  const { fault } = state.plant.machines[id];
  const history = state.plant.batches.filter((b) => b.plantId === id).slice(0, 14).reverse();
  const worst = batch && dominantCategory(batch);

  return (
    <section className={cn("panel flex flex-col p-4", status.label === "Alarm" && "border-red-300")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-heading text-[15px] font-semibold text-[#0B2138]">{id}</h2>
          <p className="text-[11px] text-muted-foreground">{MACHINES[id].line}</p>
        </div>
        <StatusBadge value={status.label} />
      </div>

      {batch ? (
        <>
          <p className="mt-3 text-[12px] text-foreground">
            Batch {batch.id}: <span className="font-semibold">{formatPercent(categoryRate(batch, worst))}</span> {worst.toLowerCase()}
          </p>
          <div className="mt-2 flex h-10 items-end gap-[3px]" role="img" aria-label={`Defect rate of the last ${history.length} batches`}>
            {history.map((b) => (
              <span
                key={b.id}
                title={`${b.id}: ${formatPercent(categoryRate(b, dominantCategory(b)))} ${dominantCategory(b).toLowerCase()}`}
                className={cn("flex-1 rounded-t-sm", isAlarm(b) ? "bg-red-500" : "bg-[#9DB9F0]")}
                style={{ height: `${Math.min(100, 6 + categoryRate(b, dominantCategory(b)) * 520)}%` }}
              />
            ))}
          </div>
          <dl className="mt-3 space-y-1 text-[11.5px]">
            {READINGS.map((r) => {
              const value = batch.signals[r.key];
              const ok = value !== null && r.ok.includes(SIGNALS[r.key].classify(value));
              return (
                <div key={r.key} className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{r.label}</dt>
                  <dd className={cn("num", value === null ? "text-muted-foreground" : ok ? "text-foreground" : "font-semibold text-amber-700")}>
                    {value === null ? "no record" : r.show(value)}
                  </dd>
                </div>
              );
            })}
          </dl>
        </>
      ) : (
        <p className="mt-3 text-[12px] text-muted-foreground">No batch produced yet.</p>
      )}

      {revealed && (
        <div className="mt-3 rounded-md border border-dashed border-border bg-secondary/40 p-2.5">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">Hidden fault</p>
          <Select value={fault?.cause ?? "none"} disabled={status.label === "On hold"} onValueChange={(v) => injectFault(id, v === "none" ? null : v)}>
            <SelectTrigger aria-label={`Hidden fault on ${id}`} className="h-8 bg-white text-[11.5px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Healthy</SelectItem>
              {CAUSES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="mt-auto pt-3">
        {status.label === "Alarm" && (
          <Button
            size="sm"
            className="w-full"
            onClick={() => {
              const caseId = openCaseFromBatch(status.batch.id);
              if (caseId) navigate({ to: "/cases/$caseId", params: { caseId }, search: {} });
            }}
          >
            <SearchCheck className="mr-1.5 h-3.5 w-3.5" /> Investigate batch {status.batch.id}
          </Button>
        )}
        {status.label === "On hold" && (
          <Button size="sm" variant="outline" className="w-full" asChild>
            <Link to="/cases/$caseId" params={{ caseId: status.caseId }} search={{}}>
              Open {status.caseId}
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}

function ProductionPage() {
  const { state, runShift } = useInvestigation();
  const [revealed, setRevealed] = useState(false);
  const batches = state.plant.batches.filter((b) => !b.sandbox);
  const held = MACHINE_IDS.filter((id) => machineStatus(state, id).label === "On hold");
  const allHeld = held.length === MACHINE_IDS.length;

  const produce = (shifts) => {
    for (let i = 0; i < shifts; i += 1) runShift();
    toast.success(shifts === 1 ? "One batch per running machine produced" : `${shifts} shifts produced`, {
      description: held.length ? `${held.join(", ")} on hold until the investigation is closed.` : undefined,
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Simulated plant"
        title="Production Line"
        subtitle="Produce batches until a machine raises an alarm, then investigate it. Faults appear at random, or plant one yourself."
        actions={
          <>
            <Button variant="ghost" onClick={() => setRevealed((v) => !v)}>
              {revealed ? <EyeOff className="mr-1.5 h-4 w-4" /> : <Eye className="mr-1.5 h-4 w-4" />}
              {revealed ? "Hide faults" : "Show and plant faults"}
            </Button>
            <Button variant="outline" disabled={allHeld} onClick={() => produce(5)}>
              Run 5 shifts
            </Button>
            <Button disabled={allHeld} onClick={() => produce(1)}>
              <Play className="mr-1.5 h-4 w-4" /> Run one shift
            </Button>
          </>
        }
      />
      {allHeld && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
          Every machine is on hold. Close an investigation to restart production.
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {MACHINE_IDS.map((id) => (
          <MachineCard key={id} id={id} revealed={revealed} />
        ))}
      </div>

      <ChartCard title="Defect rate by batch" subtitle={`Last ${Math.min(40, batches.length)} batches from all machines`}>
        <BatchRateChart batches={batches.slice(0, 40).reverse()} />
      </ChartCard>

      <section className="panel overflow-hidden">
        <h2 className="border-b border-border px-4 py-3 font-heading text-[13px] font-semibold text-[#0B2138]">Batch log</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-border bg-secondary/50 text-[10px] uppercase tracking-[0.07em] text-muted-foreground">
                {["Batch", "Machine", "Produced", "Inspected", "Defective units", "Most common defect", "Rate"].map((h) => (
                  <th key={h} className="px-4 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {batches.slice(0, 12).map((b) => {
                const c = dominantCategory(b);
                return (
                  <tr key={b.id}>
                    <td className="num px-4 py-2 font-medium">{b.id}</td>
                    <td className="num px-4 py-2 text-muted-foreground">{b.machineId}</td>
                    <td className="num px-4 py-2 text-muted-foreground">{formatDateTime(b.at)}</td>
                    <td className="num px-4 py-2">{b.inspected}</td>
                    <td className="num px-4 py-2">{b.defective}</td>
                    <td className="px-4 py-2 text-muted-foreground">{c}</td>
                    <td className={cn("num px-4 py-2 font-medium", isAlarm(b) && "text-red-700")}>{formatPercent(categoryRate(b, c))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
