"use client";

/**
 * Progress-specific charts built on the shared chart primitives (frame,
 * tooltip, theme). They add what the analytics screens need beyond the shared
 * charts: an axis title with the unit, a lighter dashed previous-period
 * series with a legend, explicit target lines, and "nice" y ticks that never
 * repeat a label when values are close together.
 */
import * as React from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ChartFrame } from "@/components/charts/chart-frame";
import { ChartTable, useChartTableToggle } from "@/components/charts/chart-table";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import { CHART, shortDate, toneColor, type ChartTone } from "@/components/charts/theme";
import { cn } from "@/lib/utils";

import { niceScale, tickText } from "./scale";

const axisTick = { fill: CHART.axis, fontSize: CHART.fontSize } as const;

type Row = Record<string, string | number | null>;

// ---------------------------------------------------------------------------
// Legend
// ---------------------------------------------------------------------------

export interface LegendItem {
  label: string;
  kind: "bar" | "line" | "dashed" | "target";
  tone?: ChartTone;
}

export function ChartLegend({ items, className }: { items: LegendItem[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted", className)}>
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5">
          {item.kind === "bar" ? (
            <span
              aria-hidden="true"
              className="size-2.5 rounded-sm"
              style={{ background: toneColor(item.tone) }}
            />
          ) : (
            <svg aria-hidden="true" width="18" height="6" viewBox="0 0 18 6">
              <line
                x1="1"
                y1="3"
                x2="17"
                y2="3"
                stroke={item.kind === "target" ? CHART.reference : toneColor(item.tone)}
                strokeWidth={item.kind === "line" ? 2.5 : 2}
                strokeDasharray={item.kind === "line" ? undefined : "4 3"}
                strokeLinecap="round"
                opacity={item.kind === "dashed" ? 0.75 : 1}
              />
            </svg>
          )}
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** Small axis title above a chart, e.g. "kg per week". */
export function AxisTitle({ children }: { children: React.ReactNode }) {
  return <p className="mb-1 text-xs font-medium uppercase tracking-[0.1em] text-subtle">{children}</p>;
}

// ---------------------------------------------------------------------------
// Bars with optional previous-period line and target line
// ---------------------------------------------------------------------------

export interface ComparisonBarChartProps {
  data: Row[];
  categoryKey: string;
  /** Main series, drawn as bars. Null values draw no bar (e.g. "not logged"). */
  series: { key: string; label: string; tone?: ChartTone };
  /** Lighter dashed line, e.g. the same week in the previous period. */
  comparison?: { key: string; label: string };
  /** Dashed horizontal target line. */
  target?: { value: number; label: string };
  /** Axis title, e.g. "kg per week". */
  axisTitle: string;
  label: string;
  height?: number;
  valueFormatter: (value: number, key: string) => string;
  categoryFormatter?: (category: string) => string;
  /** Per-row tone for the bars (e.g. highlight a day in progress). */
  rowTone?: (row: Row) => ChartTone | undefined;
  /** Extra tooltip lines from the hovered row. */
  footer?: (row: Record<string, unknown>) => React.ReactNode;
  /** Extra legend items (e.g. explaining a highlighted bar). */
  extraLegend?: LegendItem[];
  /** Heading of the first column in the table view, e.g. "Week" or "Day". */
  categoryLabel?: string;
  className?: string;
}

export function ComparisonBarChart({
  data,
  categoryKey,
  series,
  comparison,
  target,
  axisTitle,
  label,
  height = 240,
  valueFormatter,
  categoryFormatter = shortDate,
  rowTone,
  footer,
  categoryLabel = "Week",
  extraLegend = [],
  className,
}: ComparisonBarChartProps) {
  const values = data.flatMap((r) =>
    [r[series.key], comparison ? r[comparison.key] : null].filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v),
    ),
  );
  if (target) values.push(target.value);
  const scale = niceScale(values, { zero: true });
  const legend: LegendItem[] = [
    { label: series.label, kind: "bar", tone: series.tone },
    ...extraLegend,
    ...(comparison ? [{ label: comparison.label, kind: "dashed" as const, tone: "neutral" as const }] : []),
    ...(target
      ? [{ label: `${target.label} ${valueFormatter(target.value, "target")}`, kind: "target" as const }]
      : []),
  ];
  const { asTable, toggle } = useChartTableToggle();
  if (asTable)
    return (
      <div className={cn("flex min-w-0 flex-col", className)}>
        <ChartTable
          caption={label}
          rows={data as Record<string, string | number | null>[]}
          categoryKey={categoryKey}
          categoryLabel={categoryLabel}
          columns={[series, ...(comparison ? [comparison] : [])].map((c) => ({ key: c.key, label: c.label }))}
          formatCategory={categoryFormatter}
          formatValue={valueFormatter}
        />
        {toggle}
      </div>
    );
  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      <AxisTitle>{axisTitle}</AxisTitle>
      <ChartFrame height={height} label={label}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={CHART.grid} strokeWidth={1} />
          <XAxis
            dataKey={categoryKey}
            tickFormatter={(v: string) => categoryFormatter(String(v))}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: CHART.grid }}
            interval="preserveStartEnd"
            minTickGap={12}
          />
          <YAxis
            domain={scale.domain}
            ticks={scale.ticks}
            tickFormatter={(v: number) => tickText(v, scale.decimals)}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={48}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-2)" }}
            content={(props) => (
              <ChartTooltip
                active={props.active}
                label={props.label}
                payload={props.payload}
                labelFormatter={(l) => categoryFormatter(l)}
                valueFormatter={(v, k) => valueFormatter(v, k)}
                footer={footer}
              />
            )}
          />
          {target ? (
            <ReferenceLine
              y={target.value}
              stroke={CHART.reference}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              ifOverflow="extendDomain"
            />
          ) : null}
          <Bar
            dataKey={series.key}
            name={series.label}
            fill={toneColor(series.tone)}
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
            animationDuration={500}
          >
            {rowTone
              ? data.map((row, i) => <Cell key={i} fill={toneColor(rowTone(row) ?? series.tone)} />)
              : null}
          </Bar>
          {comparison ? (
            <Line
              type="monotone"
              dataKey={comparison.key}
              name={comparison.label}
              stroke={CHART.neutral}
              strokeWidth={2}
              strokeDasharray="5 4"
              strokeOpacity={0.9}
              dot={{ r: 2.5, strokeWidth: 0, fill: CHART.neutral }}
              activeDot={{ r: 4, strokeWidth: 0, fill: CHART.neutral }}
              connectNulls
              isAnimationActive={false}
            />
          ) : null}
        </ComposedChart>
      </ChartFrame>
      <ChartLegend items={legend} className="mt-3" />
      {toggle}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trend line with unit axis title and distinct ticks
// ---------------------------------------------------------------------------

export interface TrendChartProps {
  data: Row[];
  xKey: string;
  series: { key: string; label: string; tone?: ChartTone };
  axisTitle: string;
  label: string;
  height?: number;
  valueFormatter: (value: number, key: string) => string;
  xFormatter?: (x: string) => string;
  reference?: { value: number; label: string };
  footer?: (row: Record<string, unknown>) => React.ReactNode;
  className?: string;
}

export function TrendChart({
  data,
  xKey,
  series,
  axisTitle,
  label,
  height = 240,
  valueFormatter,
  xFormatter = shortDate,
  reference,
  footer,
  className,
}: TrendChartProps) {
  const values = data
    .map((r) => r[series.key])
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (reference) values.push(reference.value);
  const scale = niceScale(values);
  const color = toneColor(series.tone);
  const legend: LegendItem[] = [
    { label: series.label, kind: "line", tone: series.tone },
    ...(reference
      ? [
          {
            label: `${reference.label} ${valueFormatter(reference.value, "reference")}`,
            kind: "target" as const,
          },
        ]
      : []),
  ];
  const { asTable, toggle } = useChartTableToggle();
  if (asTable)
    return (
      <div className={cn("flex min-w-0 flex-col", className)}>
        <ChartTable
          caption={label}
          rows={data as Record<string, string | number | null>[]}
          categoryKey={xKey}
          categoryLabel="Date"
          columns={[{ key: series.key, label: series.label }]}
          formatCategory={xFormatter}
          formatValue={valueFormatter}
        />
        {toggle}
      </div>
    );
  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      <AxisTitle>{axisTitle}</AxisTitle>
      <ChartFrame height={height} label={label}>
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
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
            domain={scale.domain}
            ticks={scale.ticks}
            tickFormatter={(v: number) => tickText(v, scale.decimals)}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={52}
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
            />
          ) : null}
          <Line
            type="monotone"
            dataKey={series.key}
            name={series.label}
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            connectNulls
            dot={data.length <= 16 ? { r: 3, strokeWidth: 2, stroke: CHART.surface, fill: color } : false}
            activeDot={{ r: 5, strokeWidth: 2, stroke: CHART.surface, fill: color }}
            animationDuration={500}
          />
        </ComposedChart>
      </ChartFrame>
      <ChartLegend items={legend} className="mt-3" />
      {toggle}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Not enough data
// ---------------------------------------------------------------------------

/** Explicit "not enough data yet" state that says what's needed. */
export function NotEnoughData({
  title = "Not enough data yet",
  need,
  height,
  children,
}: {
  title?: string;
  /** What the user needs to log, e.g. "Log 2+ weigh-ins over a week to see a trend." */
  need: string;
  height?: number;
  children?: React.ReactNode;
}) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-surface-2/40 px-4 py-6 text-center"
      style={height ? { minHeight: height } : undefined}
    >
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="max-w-sm text-sm text-muted">{need}</p>
      {children}
    </div>
  );
}
