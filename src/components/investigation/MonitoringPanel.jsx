import { LineChart, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/common/StatusBadge";
import { MONITORING_BATCHES, getBatch, monitoringOpen } from "@/sim/engine";
import { categoryRate } from "@/sim/plant";
import { formatPercent } from "@/lib/format";
import { useCaseActivity, useInvestigation } from "@/lib/store";

export function MonitoringBatches({ item }) {
  return (
    <div className="grid gap-3 p-4 sm:grid-cols-3">
      {Array.from({ length: MONITORING_BATCHES }, (_, i) => item.monitoring[i]).map((row, i) => (
        <div key={row?.batchId ?? i} className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between">
            <p className="num font-heading text-[12px] font-semibold text-[#0B2138]">{row ? `Batch ${row.batchId}` : `Batch ${i + 1} of 3`}</p>
            <StatusBadge value={row?.result ?? "Pending"} />
          </div>
          <dl className="mt-2 space-y-1 text-[11.5px]">
            {[
              ["Inspected", row?.inspections ?? "—"],
              ["With this defect", row?.defects ?? "—"],
              ["Defect rate", formatPercent(row?.rate)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="num text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

export default function MonitoringPanel({ item }) {
  const { state, runMonitoringBatch } = useInvestigation();
  const { busy } = useCaseActivity(item.id);
  const open = monitoringOpen(item);
  const origin = getBatch(state, item.batchId, item.plantId);
  const done = item.monitoring.length;

  return (
    <section className="panel">
      <div className="flex flex-col gap-2 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 grid h-6 w-6 place-items-center rounded bg-amber-50 text-amber-600">
            <LineChart className="h-3 w-3" />
          </span>
          <div>
            <h2 className="font-heading text-[13.5px] font-semibold tracking-[-0.01em] text-[#0B2138]">Monitoring after the fix</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {item.defectCategory} was at {formatPercent(categoryRate(origin, item.defectCategory))} in batch {item.batchId}. Target 4%.
            </p>
          </div>
        </div>
        {done < MONITORING_BATCHES && (
          <Button
            size="sm"
            disabled={!open || busy}
            onClick={() => {
              runMonitoringBatch(item.id);
              toast.success(`Monitoring batch ${done + 1} of 3 produced`);
            }}
          >
            <Play className="mr-1.5 h-3.5 w-3.5" /> Run batch {done + 1} of 3
          </Button>
        )}
      </div>
      {!open && done < MONITORING_BATCHES && (
        <p className="border-b border-border bg-secondary/40 px-4 py-2 text-[11px] text-muted-foreground">
          {item.actionsApproved ? "Monitoring opens when every action above is completed." : "Monitoring opens after the plan is approved and carried out."}
        </p>
      )}
      <MonitoringBatches item={item} />
      {item.effectiveness && (
        <div className="border-t border-border p-4">
          <StatusBadge value={item.effectiveness.result} />
          <p className="mt-1.5 text-[12px] leading-relaxed text-foreground">{item.effectiveness.rationale}</p>
        </div>
      )}
    </section>
  );
}
