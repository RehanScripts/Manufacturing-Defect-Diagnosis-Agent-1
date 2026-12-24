export function ChartTooltip({ active, payload, label, format = (v) => v }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-white px-2.5 py-2 shadow-lg">
      <p className="mb-1 text-[11px] font-semibold text-foreground">{payload[0].payload.title ?? label}</p>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center gap-2 text-[11px]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: entry.payload.color ?? entry.color }} />
          <span className="text-muted-foreground">{entry.name}</span>
          <span className="num ml-auto pl-3 font-semibold text-foreground">{format(entry.value)}</span>
        </div>
      ))}
    </div>
  );
}
