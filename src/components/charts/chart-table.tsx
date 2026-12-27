"use client";

import { Table2, LineChart } from "lucide-react";
import * as React from "react";

export interface ChartTableColumn {
  key: string;
  label: string;
}

/**
 * The same numbers as a chart, as a table: easier to read on a phone, and
 * the reliable way for a screen reader to get every value. Values are shown
 * with the chart's own formatters, so nothing is rounded differently.
 */
export function ChartTable({
  caption,
  rows,
  categoryKey,
  categoryLabel,
  columns,
  formatCategory,
  formatValue,
}: {
  caption: string;
  rows: Record<string, string | number | null>[];
  categoryKey: string;
  categoryLabel: string;
  columns: ChartTableColumn[];
  formatCategory: (value: string) => string;
  formatValue: (value: number, key: string) => string;
}) {
  return (
    <div
      className="max-h-72 overflow-auto rounded-lg bg-surface-2"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className="w-full text-sm tabular">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-surface-2">
          <tr className="text-left text-xs text-subtle">
            <th scope="col" className="px-3 py-2 font-medium">
              {categoryLabel}
            </th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className="px-3 py-2 text-right font-medium">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={`${String(row[categoryKey])}-${i}`} className="border-t border-border">
              <th scope="row" className="px-3 py-2 text-left font-normal text-muted">
                {formatCategory(String(row[categoryKey] ?? ""))}
              </th>
              {columns.map((c) => {
                const v = row[c.key];
                return (
                  <td key={c.key} className="px-3 py-2 text-right text-foreground">
                    {typeof v === "number" && Number.isFinite(v) ? formatValue(v, c.key) : "–"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Small toggle under a chart: "Show as table" / "Show as chart". */
export function useChartTableToggle(): { asTable: boolean; toggle: React.ReactNode } {
  const [asTable, setAsTable] = React.useState(false);
  const toggle = (
    <button
      type="button"
      aria-pressed={asTable}
      onClick={() => setAsTable((v) => !v)}
      className="mt-1 inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-1.5 text-xs font-medium text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {asTable ? (
        <LineChart className="size-3.5" aria-hidden="true" />
      ) : (
        <Table2 className="size-3.5" aria-hidden="true" />
      )}
      {asTable ? "Show as chart" : "Show as table"}
    </button>
  );
  return { asTable, toggle };
}
