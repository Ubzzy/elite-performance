"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { READINESS_THRESHOLDS } from "@/lib/domain/recovery";
import { dayMonth } from "@/lib/nutrition-ui/dates";

export interface ReadinessTrendChartProps {
  data: { date: string; score: number }[];
}

const AXIS = { fill: "var(--subtle)", fontSize: 12 };

/** Client-only (loaded with ssr: false): ResponsiveContainer measures the DOM. */
export function ReadinessTrendChart({ data }: ReadinessTrendChartProps) {
  const rows = data.map((d) => ({ ...d, label: dayMonth(d.date) }));
  return (
    <div className="h-56 w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={rows}
          margin={{ top: 8, right: 8, bottom: 0, left: -20 }}
          accessibilityLayer={false}
          tabIndex={-1}
        >
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            minTickGap={16}
          />
          <YAxis domain={[0, 100]} ticks={[0, 45, 70, 100]} tick={AXIS} tickLine={false} axisLine={false} />
          <ReferenceLine
            y={READINESS_THRESHOLDS.train}
            stroke="var(--success)"
            strokeOpacity={0.4}
            strokeDasharray="4 4"
          />
          <ReferenceLine
            y={READINESS_THRESHOLDS.reduce}
            stroke="var(--warning)"
            strokeOpacity={0.4}
            strokeDasharray="4 4"
          />
          <Tooltip
            cursor={{ stroke: "var(--border-strong)" }}
            contentStyle={{
              background: "var(--surface-2)",
              border: "1px solid var(--border-strong)",
              borderRadius: 12,
              color: "var(--foreground)",
              fontSize: 13,
            }}
            labelStyle={{ color: "var(--muted)" }}
            formatter={(value) => [`${value} / 100`, "Readiness (estimate)"]}
          />
          <Line
            type="monotone"
            dataKey="score"
            stroke="var(--accent-ink)"
            strokeWidth={2.5}
            dot={{ r: 3, fill: "var(--accent-ink)", strokeWidth: 0 }}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
