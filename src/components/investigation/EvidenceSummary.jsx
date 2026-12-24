import { AlertTriangle, CheckCircle2, HelpCircle, Layers } from "lucide-react";

export default function EvidenceSummary({ item }) {
  const records = item.evidence;
  const count = (status) => records.filter((e) => e.status === status && item.evidenceReviews[e.id] !== "Excluded").length;
  const excluded = records.filter((e) => item.evidenceReviews[e.id] === "Excluded").length;
  const metrics = [
    { label: "Records found", value: records.length - count("Missing"), icon: Layers, tone: "text-[#12406F] bg-secondary" },
    { label: "Relevant", value: count("Relevant"), icon: CheckCircle2, tone: "text-emerald-700 bg-emerald-50" },
    { label: "Inconclusive", value: count("Inconclusive"), icon: AlertTriangle, tone: "text-amber-700 bg-amber-50" },
    { label: "Missing", value: count("Missing"), icon: HelpCircle, tone: "text-red-700 bg-red-50" },
  ];

  return (
    <section className="panel p-4">
      <h3 className="font-heading text-[13px] font-semibold tracking-[-0.01em] text-[#0B2138]">Evidence summary</h3>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-lg border border-border p-2.5">
            <div className="flex items-center gap-1.5">
              <span className={`grid h-5 w-5 place-items-center rounded ${metric.tone}`}>
                <metric.icon className="h-3 w-3" />
              </span>
              <span className="num font-heading text-[16px] font-semibold leading-none text-foreground">{metric.value}</span>
            </div>
            <p className="mt-1.5 text-[10.5px] leading-tight text-muted-foreground">{metric.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Relevance is how strongly a record can tell the possible causes apart.
        {excluded > 0 && ` ${excluded} excluded by you.`}
      </p>
    </section>
  );
}
