/** Tiny line chart with a zero line. */
export default function Sparkline({ values, label }) {
  const w = 240;
  const h = 48;
  const max = Math.max(10, ...values.map(Math.abs));
  const x = (i) => 3 + (i / (values.length - 1)) * (w - 6);
  const y = (v) => h / 2 - (v / max) * (h / 2 - 4);
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-12 w-full" preserveAspectRatio="none" role="img" aria-label={label}>
        <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="#CBD5E1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <polyline
          points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
          fill="none"
          stroke="#2563EB"
          strokeWidth="1.6"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <figcaption className="text-[10px] text-muted-foreground">
        {label} (scale ±{max.toFixed(0)})
      </figcaption>
    </figure>
  );
}
