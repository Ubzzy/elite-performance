"use client";

import * as React from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";

import { ChartFrame } from "./chart-frame";
import { ChartTable, useChartTableToggle } from "./chart-table";
import { ChartTooltip } from "./chart-tooltip";
import { axisTick, CHART, compactNumber, shortDate, toneColor, type ChartTone } from "./theme";

export interface LineSeries {
  key: string;
  label: string;
  tone?: ChartTone;
}

export interface TrendLineChartProps {
  data: Record<string, string | number | null>[];
  /** Key of the x value (an ISO date by default formatting). */
  xKey: string;
  series: LineSeries[];
  height?: number;
  label: string;
  /** Formats y values in ticks and tooltips. */
  valueFormatter?: (value: number, key: string) => string;
  /** Formats x values in ticks and tooltips (default: ISO date → "Dec 16"). */
  xFormatter?: (x: string) => string;
  /** Dashed reference line, e.g. a target or the value at the start of a range. */
  reference?: { value: number; label: string };
  /** Soft area wash under the first series. */
  area?: boolean;
  /** Pad the y domain so small changes are visible but not exaggerated. */
  yPadding?: number;
  footer?: (row: Record<string, unknown>) => React.ReactNode;
  /** Heading of the first column in the table view. */
  categoryLabel?: string;
}

/** Line chart for values over time (one axis; up to two series). */
export function TrendLineChart({
  data,
  xKey,
  series,
  height = 240,
  label,
  valueFormatter = (v) => compactNumber(v),
  xFormatter = shortDate,
  reference,
  area = true,
  yPadding = 0.08,
  footer,
  categoryLabel = "Date",
}: TrendLineChartProps) {
  const gradientId = React.useId().replace(/:/g, "");
  const values = data.flatMap((row) =>
    series.map((s) => row[s.key]).filter((v): v is number => typeof v === "number" && Number.isFinite(v)),
  );
  if (reference) values.push(reference.value);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 1;
  const pad = Math.max((max - min) * yPadding, Math.abs(max) * 0.01, 0.5);
  const domain: [number, number] = [Math.max(0, min - pad), max + pad];
  const first = series[0];
  const firstColor = toneColor(first?.tone);

  const { asTable, toggle } = useChartTableToggle();
  if (asTable)
    return (
      <div className="flex flex-col">
        <ChartTable
          caption={label}
          rows={data}
          categoryKey={xKey}
          categoryLabel={categoryLabel}
          columns={series.map((s) => ({ key: s.key, label: s.label }))}
          formatCategory={xFormatter}
          formatValue={valueFormatter}
        />
        {toggle}
      </div>
    );
  return (
    <div className="flex flex-col">
      <ChartFrame height={height} label={label}>
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={firstColor} stopOpacity={0.18} />
              <stop offset="100%" stopColor={firstColor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={CHART.grid} strokeWidth={1} />
          <XAxis
            dataKey={xKey}
            tickFormatter={(v: string) => xFormatter(String(v))}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: CHART.grid }}
            minTickGap={24}
          />
          <YAxis
            domain={domain}
            // Axis ticks stay short (whole numbers, no unit) so labels never wrap;
            // the full formatted value is in the tooltip.
            tickFormatter={(v: number) => compactNumber(Math.round(v))}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={56}
            allowDecimals
            tickCount={5}
          />
          <Tooltip
            cursor={{ stroke: CHART.reference, strokeWidth: 1 }}
            content={(props) => (
              <ChartTooltip
                active={props.active}
                label={props.label}
                payload={props.payload}
                labelFormatter={(l) => xFormatter(l)}
                valueFormatter={(v, k) => valueFormatter(v, k)}
                footer={footer}
              />
            )}
          />
          {reference ? (
            <ReferenceLine
              y={reference.value}
              stroke={CHART.reference}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{
                value: `${reference.label} ${valueFormatter(reference.value, "reference")}`,
                position: "insideTopRight",
                fill: CHART.reference,
                fontSize: 11,
              }}
            />
          ) : null}
          {area && first ? (
            <Area
              type="monotone"
              dataKey={first.key}
              stroke="none"
              fill={`url(#${gradientId})`}
              connectNulls
              isAnimationActive={false}
              tooltipType="none"
              legendType="none"
            />
          ) : null}
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={toneColor(s.tone)}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              connectNulls
              dot={
                data.length <= 16
                  ? { r: 3, strokeWidth: 2, stroke: CHART.surface, fill: toneColor(s.tone) }
                  : false
              }
              activeDot={{ r: 5, strokeWidth: 2, stroke: CHART.surface, fill: toneColor(s.tone) }}
              animationDuration={500}
            />
          ))}
        </ComposedChart>
      </ChartFrame>
      {toggle}
    </div>
  );
}
