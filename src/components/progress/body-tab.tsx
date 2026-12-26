"use client";

import { Pencil, Ruler, Trash2 } from "lucide-react";
import * as React from "react";

import { shortDate } from "@/components/charts/theme";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldError, FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import { newId } from "@/lib/data/store";
import { formatLength, formatWeight, fromCm, fromKg, toCm, toKg, unitLabels } from "@/lib/domain/units";
import type { BodyMetric, Profile, UnitSystem } from "@/lib/types";

import { daysBetweenIso } from "@/lib/domain/coach/context";

import { NotEnoughData, TrendChart } from "./charts";
import { RANGE_LABEL, inRange, type ResolvedRange } from "./range";
import { Panel, signed } from "./shared";

type MetricKey =
  | "weightKg"
  | "waistCm"
  | "hipsCm"
  | "chestCm"
  | "shouldersCm"
  | "armCm"
  | "forearmCm"
  | "thighCm"
  | "calfCm"
  | "bodyFatPct";
type Kind = "weight" | "length" | "pct";

const METRICS: { key: MetricKey; label: string; kind: Kind; min: number; max: number }[] = [
  { key: "weightKg", label: "Weight", kind: "weight", min: 20, max: 400 },
  { key: "waistCm", label: "Waist", kind: "length", min: 30, max: 250 },
  { key: "hipsCm", label: "Hips", kind: "length", min: 40, max: 250 },
  { key: "chestCm", label: "Chest", kind: "length", min: 40, max: 250 },
  { key: "shouldersCm", label: "Shoulders", kind: "length", min: 50, max: 250 },
  { key: "armCm", label: "Arm", kind: "length", min: 10, max: 100 },
  { key: "forearmCm", label: "Forearm", kind: "length", min: 10, max: 80 },
  { key: "thighCm", label: "Thigh", kind: "length", min: 20, max: 150 },
  { key: "calfCm", label: "Calf", kind: "length", min: 15, max: 100 },
  { key: "bodyFatPct", label: "Body fat", kind: "pct", min: 2, max: 70 },
];

/** Stored → display number in the user's units. */
function toDisplay(kind: Kind, v: number, units: UnitSystem): number {
  return kind === "weight"
    ? fromKg(v, units)
    : kind === "length"
      ? fromCm(v, units)
      : Math.round(v * 10) / 10;
}

function formatMetric(kind: Kind, v: number | null, units: UnitSystem): string {
  if (v === null) return "—";
  return kind === "weight"
    ? formatWeight(v, units)
    : kind === "length"
      ? formatLength(v, units)
      : `${Math.round(v * 10) / 10}%`;
}

type Draft = Record<MetricKey, string>;
const emptyDraft = (): Draft => Object.fromEntries(METRICS.map((m) => [m.key, ""])) as Draft;

function draftFrom(metric: BodyMetric | undefined, units: UnitSystem): Draft {
  const d = emptyDraft();
  if (!metric) return d;
  for (const m of METRICS) {
    const v = metric[m.key];
    d[m.key] = v === null ? "" : String(toDisplay(m.kind, v, units));
  }
  return d;
}

export interface BodyTabProps {
  profile: Profile;
  range: ResolvedRange;
  today: string;
  bodyMetrics: BodyMetric[];
  onChanged: () => void;
  busy: boolean;
}

export function BodyTab({ profile, range, today, bodyMetrics, onChanged }: BodyTabProps) {
  const store = useStore();
  const toast = useToast();
  const units = profile.units;
  const labels = unitLabels(units);
  const formRef = React.useRef<HTMLFormElement>(null);

  const byDate = React.useMemo(() => new Map(bodyMetrics.map((m) => [m.measuredOn, m])), [bodyMetrics]);
  const [date, setDate] = React.useState(today);
  const [draft, setDraft] = React.useState<Draft>(() => draftFrom(byDate.get(today), units));
  const [errors, setErrors] = React.useState<Partial<Record<MetricKey | "form" | "date", string>>>({});
  const [saving, setSaving] = React.useState(false);
  const [toDelete, setToDelete] = React.useState<BodyMetric | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const inR = bodyMetrics.filter((m) => inRange(m.measuredOn, range));
  const available = METRICS.filter((m) => inR.some((x) => x[m.key] !== null));
  const [chosen, setChosen] = React.useState<MetricKey>("weightKg");
  const selected = available.find((m) => m.key === chosen) ?? available[0];

  function pickDate(next: string) {
    setDate(next);
    setDraft(draftFrom(byDate.get(next), units));
    setErrors({});
  }

  function edit(m: BodyMetric) {
    pickDate(m.measuredOn);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) nextErrors.date = "Choose a date.";
    else if (date > today) nextErrors.date = "Measurements can't be in the future.";
    const values: Partial<Record<MetricKey, number | null>> = {};
    for (const m of METRICS) {
      const raw = draft[m.key].trim().replace(",", ".");
      if (raw === "") {
        values[m.key] = null;
        continue;
      }
      const n = Number(raw);
      const stored = m.kind === "weight" ? toKg(n, units) : m.kind === "length" ? toCm(n, units) : n;
      if (!Number.isFinite(n) || stored < m.min || stored > m.max) {
        const lo = toDisplay(m.kind, m.min, units);
        const hi = toDisplay(m.kind, m.max, units);
        const unit = m.kind === "weight" ? labels.weight : m.kind === "length" ? labels.length : "%";
        nextErrors[m.key] = `Enter a value between ${lo} and ${hi} ${unit}.`;
        continue;
      }
      values[m.key] = m.kind === "pct" ? Math.round(n * 10) / 10 : stored;
    }
    if (Object.values(values).every((v) => v === null) && !nextErrors.date) {
      nextErrors.form = "Enter at least one measurement.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const existing = byDate.get(date);
      await store.saveBodyMetric({
        id: existing?.id ?? newId(),
        userId: store.userId,
        measuredOn: date,
        weightKg: values.weightKg ?? null,
        waistCm: values.waistCm ?? null,
        hipsCm: values.hipsCm ?? null,
        chestCm: values.chestCm ?? null,
        shouldersCm: values.shouldersCm ?? null,
        armCm: values.armCm ?? null,
        forearmCm: values.forearmCm ?? null,
        thighCm: values.thighCm ?? null,
        calfCm: values.calfCm ?? null,
        bodyFatPct: values.bodyFatPct ?? null,
      });
      toast.success(existing ? "Measurements updated" : "Measurements saved", shortDate(date));
      onChanged();
    } catch {
      toast.error("Couldn't save measurements", "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await store.deleteBodyMetric(toDelete.id);
      toast.success("Entry deleted", shortDate(toDelete.measuredOn));
      if (toDelete.measuredOn === date) setDraft(emptyDraft());
      setToDelete(null);
      onChanged();
    } catch {
      toast.error("Couldn't delete the entry", "Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  const chartData = selected
    ? inR
        .filter((m) => m[selected.key] !== null)
        .map((m) => ({
          date: m.measuredOn,
          value: toDisplay(selected.kind, m[selected.key] as number, units),
        }))
    : [];
  const startValue = chartData[0]?.value;
  const unitText = (kind: Kind) =>
    kind === "weight" ? ` ${labels.weight}` : kind === "length" ? ` ${labels.length}` : "%";
  const unitName = (kind: Kind) =>
    kind === "weight" ? labels.weight : kind === "length" ? labels.length : "%";
  // A trend needs at least two readings at least a week apart.
  const spanDays =
    chartData.length > 1 ? daysBetweenIso(chartData[0].date, chartData[chartData.length - 1].date) : 0;
  const enoughForTrend = chartData.length > 1 && spanDays >= 7;

  const existingForDate = byDate.get(date);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Panel
          className="lg:col-span-2"
          title={existingForDate ? "Edit measurements" : "Log measurements"}
          description="Fill in what you measured; everything is optional. One entry per day."
        >
          <form ref={formRef} onSubmit={save} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bm-date">Date</Label>
              <Input
                id="bm-date"
                type="date"
                value={date}
                max={today}
                onChange={(e) => pickDate(e.target.value)}
                aria-invalid={errors.date ? true : undefined}
                aria-describedby={errors.date ? "bm-date-error" : undefined}
              />
              <FieldError id="bm-date-error">{errors.date}</FieldError>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {METRICS.map((m) => {
                const id = `bm-${m.key}`;
                const unit = m.kind === "weight" ? labels.weight : m.kind === "length" ? labels.length : "%";
                const describedBy = [
                  errors[m.key] ? `${id}-error` : null,
                  m.kind === "pct" ? `${id}-hint` : null,
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <div
                    key={m.key}
                    className={
                      m.kind === "pct" ? "col-span-2 flex flex-col gap-1.5" : "flex flex-col gap-1.5"
                    }
                  >
                    <Label htmlFor={id} optional={m.kind === "pct"}>
                      {m.label} ({unit})
                    </Label>
                    <Input
                      id={id}
                      inputMode="decimal"
                      autoComplete="off"
                      value={draft[m.key]}
                      onChange={(e) => setDraft((d) => ({ ...d, [m.key]: e.target.value }))}
                      aria-invalid={errors[m.key] ? true : undefined}
                      aria-describedby={describedBy || undefined}
                      className="tabular"
                    />
                    {m.kind === "pct" ? (
                      <FieldHint id={`${id}-hint`}>
                        Only if you have a reading you trust (scale, calipers, scan). Treat it as an estimate.
                      </FieldHint>
                    ) : null}
                    <FieldError id={`${id}-error`}>{errors[m.key]}</FieldError>
                  </div>
                );
              })}
            </div>
            <FieldError>{errors.form}</FieldError>
            <Button type="submit" loading={saving}>
              {existingForDate ? "Update entry" : "Save entry"}
            </Button>
          </form>
        </Panel>

        <Panel
          className="lg:col-span-3"
          title={selected ? `${selected.label} trend (${unitName(selected.kind)})` : "Trend"}
          description={`Compared with the first reading in the last ${RANGE_LABEL[range.key].toLowerCase()}.`}
          actions={
            available.length > 0 && selected ? (
              <div className="w-40">
                <Select
                  aria-label="Measurement to chart"
                  value={selected.key}
                  onChange={(e) => setChosen(e.target.value as MetricKey)}
                  options={available.map((m) => ({ value: m.key, label: m.label }))}
                />
              </div>
            ) : null
          }
        >
          {selected && chartData.length > 0 ? (
            <div className="flex flex-col gap-4">
              {enoughForTrend ? (
                <TrendChart
                  data={chartData}
                  xKey="date"
                  series={{ key: "value", label: selected.label, tone: "secondary" }}
                  axisTitle={`${selected.label.toLowerCase()}, ${unitName(selected.kind)}${selected.kind === "pct" ? " (estimate)" : ""}`}
                  valueFormatter={(v) => `${Math.round(v * 10) / 10}${unitText(selected.kind)}`}
                  reference={startValue !== undefined ? { value: startValue, label: "Start" } : undefined}
                  label={`${selected.label} from ${shortDate(chartData[0].date)} to ${shortDate(chartData[chartData.length - 1].date)}`}
                  height={240}
                />
              ) : (
                <NotEnoughData
                  need={
                    selected.kind === "weight"
                      ? "Log 2+ weigh-ins over a week to see a trend."
                      : `Log 2+ ${selected.label.toLowerCase()} measurements over a week to see a trend.`
                  }
                  height={180}
                >
                  <p className="tabular mt-1 text-xs text-subtle">
                    {chartData.length === 1
                      ? `1 reading so far: ${Math.round(chartData[0].value * 10) / 10}${unitText(selected.kind)} on ${shortDate(chartData[0].date)}.`
                      : `${chartData.length} readings over ${spanDays} ${spanDays === 1 ? "day" : "days"} so far.`}
                  </p>
                </NotEnoughData>
              )}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[22rem] text-sm">
                  <caption className="sr-only">Change in each measurement over the selected range</caption>
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th scope="col" className="py-2 font-medium">
                        Measurement
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Start
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Latest
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Change
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {available.map((m) => {
                      const pts = inR.filter((x) => x[m.key] !== null);
                      const first = pts[0][m.key] as number;
                      const last = pts[pts.length - 1][m.key] as number;
                      return (
                        <tr key={m.key}>
                          <th scope="row" className="py-2 text-left font-medium text-foreground">
                            {m.label}
                            {m.kind === "pct" ? (
                              <span className="ml-1 text-xs font-normal text-subtle">(estimate)</span>
                            ) : null}
                          </th>
                          <td className="tabular py-2 text-right text-muted">
                            {formatMetric(m.kind, first, units)}
                          </td>
                          <td className="tabular py-2 text-right text-foreground">
                            {formatMetric(m.kind, last, units)}
                          </td>
                          <td className="tabular py-2 text-right text-muted">
                            {pts.length > 1
                              ? signed(last - first, (a) => formatMetric(m.kind, a, units))
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState
              compact
              icon={Ruler}
              title="No measurements in this range"
              description="Weekly weigh-ins and a monthly tape measure are plenty to see the trend."
            />
          )}
        </Panel>
      </div>

      <Panel title="History" description="Every entry, newest first. Edit loads it into the form.">
        {bodyMetrics.length === 0 ? (
          <p className="text-sm text-muted">No entries yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <caption className="sr-only">Body measurement history</caption>
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="py-2 font-medium">
                    Date
                  </th>
                  {METRICS.map((m) => (
                    <th key={m.key} scope="col" className="py-2 text-right font-medium">
                      {m.label}
                    </th>
                  ))}
                  <th scope="col" className="py-2 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...bodyMetrics].reverse().map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="tabular py-1.5 text-left font-medium text-foreground">
                      {shortDate(row.measuredOn)}{" "}
                      <span className="text-xs text-subtle">{row.measuredOn.slice(0, 4)}</span>
                    </th>
                    {METRICS.map((m) => (
                      <td key={m.key} className="tabular py-1.5 text-right text-muted">
                        {formatMetric(m.kind, row[m.key], units)}
                      </td>
                    ))}
                    <td className="py-1.5 text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit entry for ${row.measuredOn}`}
                          onClick={() => edit(row)}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete entry for ${row.measuredOn}`}
                          onClick={() => setToDelete(row)}
                          className="hover:text-danger"
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog
        open={toDelete !== null}
        onOpenChange={(o) => (o ? null : setToDelete(null))}
        title="Delete this entry?"
        description={
          toDelete
            ? `All measurements logged on ${shortDate(toDelete.measuredOn)} ${toDelete.measuredOn.slice(0, 4)} will be removed.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleting}>
              Delete
            </Button>
          </>
        }
      />
    </div>
  );
}
