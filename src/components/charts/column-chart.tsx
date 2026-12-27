"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";

import { ChartFrame } from "./chart-frame";
import { ChartTable, useChartTableToggle } from "./chart-table";
import { ChartTooltip } from "./chart-tooltip";
import { axisTick, CHART, compactNumber, toneColor, type ChartTone } from "./theme";

export interface BarSeries {
  key: string;
  label: string;
  tone?: ChartTone;
}

export interface ColumnChartProps {
  data: Record<string, string | number | null>[];
  /** Category key (x for columns, y for horizontal bars). */
  categoryKey: string;
  series: BarSeries[];
  label: string;
  height?: number;
  /** "horizontal" = bars grow left-to-right (good for long category names). */
  orientation?: "vertical" | "horizontal";
  valueFormatter?: (value: number, key: string) => string;
  categoryFormatter?: (category: string) => string;
  reference?: { value: number; label: string };
  /** Optional per-row tone override for the first series (e.g. highlight today). */
  rowTone?: (row: Record<string, unknown>) => ChartTone | undefined;
  footer?: (row: Record<string, unknown>) => React.ReactNode;
  categoryWidth?: number;
  /** Heading of the first column in the table view. */
  categoryLabel?: string;
}

/** Column / bar chart with thin, rounded bars growing from one baseline. */
export function ColumnChart({
  data,
  categoryKey,
  series,
  label,
  height = 240,
  orientation = "vertical",
  valueFormatter = (v) => compactNumber(v),
  categoryFormatter = (c) => c,
  categoryLabel = "Item",
  reference,
  rowTone,
  footer,
  categoryWidth = 96,
}: ColumnChartProps) {
  const horizontal = orientation === "horizontal";
  const radius: [number, number, number, number] = horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0];
  const valueAxisProps = {
    tickFormatter: (v: number) => valueFormatter(v, series[0]?.key ?? ""),
    tick: axisTick,
    tickLine: false,
    axisLine: false,
    allowDecimals: false,
  } as const;
  const categoryAxisProps = {
    dataKey: categoryKey,
    tickFormatter: (v: string) => categoryFormatter(String(v)),
    tick: axisTick,
    tickLine: false,
    axisLine: { stroke: CHART.grid },
    interval: 0 as const,
  };

  const { asTable, toggle } = useChartTableToggle();
  if (asTable)
    return (
      <div className="flex flex-col">
        <ChartTable
          caption={label}
          rows={data}
          categoryKey={categoryKey}
          categoryLabel={categoryLabel}
          columns={series.map((s) => ({ key: s.key, label: s.label }))}
          formatCategory={categoryFormatter}
          formatValue={valueFormatter}
        />
        {toggle}
      </div>
    );
  return (
    <div className="flex flex-col">
      <ChartFrame height={height} label={label}>
        <BarChart
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          margin={{ top: 8, right: 16, bottom: 0, left: 0 }}
          barGap={2}
          barCategoryGap={horizontal ? 6 : "24%"}
        >
          <CartesianGrid vertical={horizontal} horizontal={!horizontal} stroke={CHART.grid} strokeWidth={1} />
          {horizontal ? (
            <>
              <XAxis type="number" {...valueAxisProps} />
              <YAxis type="category" width={categoryWidth} {...categoryAxisProps} />
            </>
          ) : (
            <>
              <XAxis {...categoryAxisProps} interval="preserveStartEnd" minTickGap={8} />
              <YAxis width={52} {...valueAxisProps} />
            </>
          )}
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
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={toneColor(s.tone)}
              radius={radius}
              maxBarSize={24}
              animationDuration={500}
            >
              {i === 0 && rowTone
                ? data.map((row, j) => <Cell key={j} fill={toneColor(rowTone(row) ?? s.tone)} />)
                : null}
            </Bar>
          ))}
          {reference ? (
            <ReferenceLine
              {...(horizontal ? { x: reference.value } : { y: reference.value })}
              stroke={CHART.reference}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              ifOverflow="extendDomain"
              label={{
                value: `${reference.label} ${valueFormatter(reference.value, "reference")}`,
                position: horizontal ? "insideTopRight" : "insideTopRight",
                fill: CHART.reference,
                fontSize: 11,
              }}
            />
          ) : null}
        </BarChart>
      </ChartFrame>
      {toggle}
    </div>
  );
}
