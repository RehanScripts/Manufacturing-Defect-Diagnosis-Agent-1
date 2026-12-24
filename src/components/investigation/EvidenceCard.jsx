import { useState } from "react";
import { Ban, ChevronDown, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/common/StatusBadge";
import Sparkline from "@/components/charts/Sparkline";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One evidence record. `onExclude(id, excluded)` shows the control that removes it from the reasoning. */
export default function EvidenceCard({ evidence, excluded = false, onExclude, caseLink }) {
  const [open, setOpen] = useState(false);
  const usable = Boolean(evidence.key && evidence.level);

  return (
    <article className={cn("panel flex flex-col gap-2 p-3.5", excluded && "opacity-60")}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="num rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-[#12406F]">{evidence.id}</span>
          <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">{evidence.sourceType}</span>
        </div>
        <StatusBadge value={excluded ? "Excluded" : evidence.status} />
      </div>

      <div>
        <p className="text-[12.5px] font-semibold leading-snug text-foreground">{evidence.name}</p>
        <p className="mt-0.5 text-[10.5px] text-muted-foreground">{evidence.reference}</p>
      </div>
      <p className="flex-1 text-[12px] leading-relaxed text-muted-foreground">{evidence.finding}</p>
      {evidence.series && <Sparkline values={evidence.series} label="Bore deviation in µm, part 1 to 24" />}

      {usable && (
        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase tracking-[0.07em] text-muted-foreground">Relevance</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${evidence.relevance}%` }} />
          </div>
          <span className="num text-[10.5px] font-semibold text-foreground">{evidence.relevance}%</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
        <span className="text-[10px] text-muted-foreground">{caseLink ?? formatDateTime(evidence.timestamp)}</span>
        <div className="flex items-center gap-1">
          {onExclude && usable && (
            <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={() => onExclude(evidence.id, !excluded)}>
              {excluded ? <Undo2 className="mr-1 h-3 w-3" /> : <Ban className="mr-1 h-3 w-3" />}
              {excluded ? "Include" : "Exclude"}
            </Button>
          )}
          <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            How reliable is this?
            <ChevronDown className={cn("ml-1 h-3 w-3 transition-transform", open && "rotate-180")} />
          </Button>
        </div>
      </div>
      {open && <p className="rounded-md bg-secondary/50 p-2.5 text-[11.5px] leading-relaxed text-muted-foreground">{evidence.detail}</p>}
    </article>
  );
}
