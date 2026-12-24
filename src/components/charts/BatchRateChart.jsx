import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ALARM_RATE } from "@/sim/spec";
import { categoryRate, dominantCategory, isAlarm } from "@/sim/plant";
import { ChartTooltip } from "@/components/charts/ChartTooltip";

const axis = { tick: { fontSize: 10.5, fill: "#64748B" }, axisLine: false, tickLine: false };

/** Rate of the most common defect in each batch, oldest first. Red bars raised an alarm. */
export default function BatchRateChart({ batches, height = 220 }) {
  const rows = batches.map((b) => {
    const category = dominantCategory(b);
    return {
      id: b.id,
      title: `${b.id} · ${b.machineId} · ${category}`,
      rate: Number((categoryRate(b, category) * 100).toFixed(1)),
      color: isAlarm(b) ? "#DC2626" : "#2563EB",
    };
  });
  return (
    <div>
      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 6, right: 4, left: -14, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F4" vertical={false} />
            <XAxis dataKey="id" {...axis} minTickGap={16} />
            <YAxis {...axis} width={48} unit="%" />
            <Tooltip content={<ChartTooltip format={(v) => `${v}%`} />} cursor={{ fill: "#F4F7FB" }} />
            <ReferenceLine y={ALARM_RATE * 100} stroke="#DC2626" strokeDasharray="4 3" />
            <Bar dataKey="rate" name="Defect rate" radius={[3, 3, 0, 0]} maxBarSize={18} isAnimationActive={false}>
              {rows.map((row) => (
                <Cell key={row.id} fill={row.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-[10.5px] text-muted-foreground">
        Most common defect in each batch. The dashed line is the {ALARM_RATE * 100}% alarm level; red batches crossed it.
      </p>
    </div>
  );
}
