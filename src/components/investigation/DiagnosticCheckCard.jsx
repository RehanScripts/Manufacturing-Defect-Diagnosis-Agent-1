import { CheckCircle2, Star } from "lucide-react";
import StatusBadge from "@/components/common/StatusBadge";
import { getCheck } from "@/sim/checks";
import { cn } from "@/lib/utils";

function Detail({ label, value, wide }) {
  return (
    <div className={wide ? "col-span-2 sm:col-span-4" : undefined}>
      <dt className="text-[9.5px] uppercase tracking-[0.06em] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium text-foreground">{value}</dd>
    </div>
  );
}

const STATUS_LABEL = { available: "Available", approved: "Approved", completed: "Completed", rejected: "Rejected" };

/** `entry` is the case's own record of the check, `gain` the information it is expected to add. */
export default function DiagnosticCheckCard({ entry, gain, recommended = false, selected = false, onSelect, compact = false }) {
  const check = getCheck(entry.id);
  const Tag = onSelect ? "button" : "div";

  return (
    <Tag
      type={onSelect ? "button" : undefined}
      aria-pressed={onSelect ? selected : undefined}
      onClick={onSelect}
      className={cn(
        "block w-full rounded-xl border bg-white p-3.5 text-left transition-colors",
        selected ? "border-[#2563EB] ring-1 ring-[#2563EB]/25" : "border-border",
        onSelect && "hover:border-[#BFD3F2]"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          {onSelect && (
            <span
              className={cn(
                "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                selected ? "border-[#2563EB] bg-[#2563EB] text-white" : "border-slate-300"
              )}
            >
              {selected && <CheckCircle2 className="h-3 w-3" />}
            </span>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="num rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-[#12406F]">{check.id}</span>
              <h4 className="font-heading text-[13px] font-semibold text-[#0B2138]">{check.name}</h4>
              {recommended && (
                <span className="inline-flex items-center gap-1 rounded bg-[#EEF4FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4FD8]">
                  <Star className="h-2.5 w-2.5" /> Recommended
                </span>
              )}
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{check.purpose}</p>
            {compact && gain !== undefined && (
              <p className="num mt-1 text-[10.5px] text-muted-foreground">
                Expected information {gain.toFixed(2)} bits · {check.minutes} min
              </p>
            )}
          </div>
        </div>
        <StatusBadge value={entry.status} label={STATUS_LABEL[entry.status]} />
      </div>

      {!compact && (
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-border pt-2.5 text-[11px] sm:grid-cols-4">
          <Detail label="Tests for" value={check.target} />
          <Detail label="Equipment" value={check.equipment} />
          <Detail label="Done by" value={check.engineer} />
          <Detail label="Duration" value={`${check.minutes} min`} />
          <Detail label="Result will be" value={check.expected} wide />
        </dl>
      )}
    </Tag>
  );
}
