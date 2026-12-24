import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORY_COLORS, DEFECT_CATEGORIES } from "@/sim/spec";
import { ChartTooltip } from "@/components/charts/ChartTooltip";

const axis = { tick: { fontSize: 10.5, fill: "#64748B" }, axisLine: false, tickLine: false };

/** `data`: one row per day with a count for every defect category. */
export default function TrendAreaChart({ data }) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {DEFECT_CATEGORIES.map((name) => (
          <span key={name} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: CATEGORY_COLORS[name] }} />
            {name}
          </span>
        ))}
      </div>
      <div className="h-[236px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 6, left: -22, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F4" vertical={false} />
            <XAxis dataKey="label" {...axis} minTickGap={24} />
            <YAxis {...axis} width={48} allowDecimals={false} />
            <Tooltip content={<ChartTooltip />} />
            {DEFECT_CATEGORIES.map((name) => (
              <Area
                key={name}
                type="linear"
                dataKey={name}
                stroke={CATEGORY_COLORS[name]}
                strokeWidth={1.8}
                fill={CATEGORY_COLORS[name]}
                fillOpacity={0.07}
                activeDot={{ r: 3, strokeWidth: 0 }}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
