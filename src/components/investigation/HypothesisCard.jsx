import { useState } from "react";
import { ChevronDown, Info, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

const level = (value) => {
  if (value >= 70) return { bar: "bg-[#2563EB]", text: "text-[#1D4FD8]", label: "Leading" };
  if (value >= 35) return { bar: "bg-[#0EA5E9]", text: "text-[#0369A1]", label: "Plausible" };
  if (value >= 10) return { bar: "bg-[#F59E0B]", text: "text-amber-700", label: "Weak" };
  return { bar: "bg-[#94A3B8]", text: "text-slate-600", label: "Unlikely" };
};

/** "3.2× more likely", or "8× less likely" for ratios below one. */
const factor = (ratio) => {
  const value = ratio >= 1 ? ratio : 1 / ratio;
  const size = value >= 100 ? "over 100" : value >= 10 ? Math.round(value) : value.toFixed(1);
  return `${size}× ${ratio >= 1 ? "more" : "less"} likely`;
};

function Pulls({ title, items, tone }) {
  if (!items.length) return null;
  return (
    <div>
      <p className={cn("text-[10.5px] font-semibold", tone)}>{title}</p>
      <ul className="mt-0.5 space-y-0.5">
        {items.map((x) => (
          <li key={x.id} className="flex justify-between gap-3 text-[11px] text-muted-foreground">
            <span>{x.label}</span>
            <span className="num shrink-0">{factor(x.ratio)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function HypothesisCard({ hypothesis, rank, before }) {
  const [open, setOpen] = useState(rank === 0);
  const tone = level(hypothesis.confidence);
  const delta = before === undefined ? 0 : hypothesis.confidence - before;

  return (
    <article className={cn("panel p-3.5", rank === 0 && "ring-1 ring-[#2563EB]/25")}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded bg-secondary text-[10px] font-semibold text-[#12406F]">
            {rank + 1}
          </span>
          <div>
            <h4 className="font-heading text-[13px] font-semibold leading-tight text-[#0B2138]">{hypothesis.name}</h4>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hypothesis.summary}</p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <span className={cn("num font-heading text-[17px] font-semibold leading-none", tone.text)}>
            {hypothesis.confidence < 1 ? "<1" : hypothesis.confidence}%
          </span>
          {delta !== 0 && (
            <span className={cn("mt-1 flex items-center justify-end gap-0.5 text-[10px] font-medium", delta > 0 ? "text-emerald-700" : "text-red-600")}>
              {delta > 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
              {delta > 0 ? "+" : ""}
              {delta}
            </span>
          )}
        </div>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div className={cn("h-full rounded-full transition-[width] duration-500", tone.bar)} style={{ width: `${Math.max(1, hypothesis.confidence)}%` }} />
      </div>

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-md border border-border px-2 py-1.5 text-left text-[11px] font-medium text-[#12406F] transition-colors hover:bg-secondary/50"
      >
        <span className="flex items-center gap-1.5">
          <Info className="h-3 w-3" />
          {tone.label} · {hypothesis.supporting.length} for, {hypothesis.contradicting.length} against
        </span>
        <ChevronDown className={cn("h-3 w-3 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="mt-2 space-y-2 rounded-md bg-secondary/50 p-2.5">
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">{hypothesis.rationale}</p>
          <Pulls title="Speaks for it" items={hypothesis.supporting} tone="text-emerald-800" />
          <Pulls title="Speaks against it" items={hypothesis.contradicting} tone="text-red-700" />
          {hypothesis.missing.length > 0 && (
            <p className="text-[11px] text-amber-800">
              <span className="font-semibold">Not measured yet:</span> {hypothesis.missing.join(", ")}
            </p>
          )}
          <p className="text-[10px] text-muted-foreground/80">
            Factors compare this cause with all others, given the same observation.
          </p>
        </div>
      )}
    </article>
  );
}
