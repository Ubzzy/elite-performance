"use client";

import * as React from "react";
import { Line, LineChart, YAxis } from "recharts";

import { ChartFrame } from "./chart-frame";
import { CHART, toneColor, type ChartTone } from "./theme";

export interface SparklineProps {
  values: number[];
  label: string;
  height?: number;
  tone?: ChartTone;
}

/** Tiny trend line with no axes; the end point is marked. Pair it with the number it summarises. */
export function Sparkline({ values, label, height = 48, tone = "accent" }: SparklineProps) {
  const data = values.map((v, i) => ({ i, v }));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max((max - min) * 0.15, 0.1);
  const color = toneColor(tone);
  const last = data.length - 1;
  return (
    <ChartFrame height={height} label={label}>
      <LineChart data={data} margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
        <YAxis hide domain={[min - pad, max + pad]} />
        <Line
          type="monotone"
          dataKey="v"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          isAnimationActive={false}
          dot={(props: { cx?: number; cy?: number; index?: number }) =>
            props.index === last && props.cx !== undefined && props.cy !== undefined ? (
              <circle
                key="end"
                cx={props.cx}
                cy={props.cy}
                r={4}
                fill={color}
                stroke={CHART.surface}
                strokeWidth={2}
              />
            ) : (
              <g key={`d${props.index}`} />
            )
          }
        />
      </LineChart>
    </ChartFrame>
  );
}
