"use client";

import { ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import {
  DASHBOARD_MODULES,
  DEFAULT_HIDDEN_MODULES,
  effectiveHiddenModules,
  orderDashboardModules,
  type DashboardModule,
  type Profile,
  type ProfileInput,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export const MODULE_INFO: Record<DashboardModule, { label: string; description: string }> = {
  today_workout: {
    label: "Today's training",
    description: "Today's session, a resume button or rest-day advice",
  },
  readiness: { label: "Readiness", description: "Today's check-in result and the 7-day trend" },
  weekly_summary: {
    label: "This week",
    description: "Sessions, sets, volume, records and daily activity this week, Monday to today",
  },
  muscle_map: { label: "Muscle map", description: "Which muscles you trained this week, Monday to today" },
  nutrition: { label: "Nutrition", description: "Calories and protein against today's targets" },
  hydration_supplements: {
    label: "Water & supplements",
    description: "Quick water logging and supplement check-offs",
  },
  strength: { label: "Recent strength", description: "New personal bests from the last 14 days" },
  trend: { label: "6-week trend", description: "Bodyweight and sessions per week" },
  insight: { label: "Coaching insight", description: "The most useful rule-based insight right now" },
};

export interface CustomizeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: Profile;
}

/** Profile → the input shape saveProfile expects. */
function toInput(profile: Profile): ProfileInput {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = profile;
  void _id;
  void _createdAt;
  void _updatedAt;
  return rest;
}

type Dir = "up" | "down";

/**
 * Show, hide and reorder dashboard modules. Changes are a draft until Save;
 * both `hiddenModules` and `dashboardOrder` are saved to the profile so the
 * layout follows the account. Moves are announced in a polite live region and
 * keyboard focus stays on the moved row's button.
 */
export function CustomizeDialog({ open, onOpenChange, profile }: CustomizeDialogProps) {
  const store = useStore();
  const toast = useToast();
  const savedOrder = orderDashboardModules(profile.dashboardOrder);
  const savedHidden = effectiveHiddenModules(profile);
  const [order, setOrder] = React.useState<DashboardModule[]>(savedOrder);
  const [hidden, setHidden] = React.useState<DashboardModule[]>(savedHidden);
  const [announcement, setAnnouncement] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(open);
  const pendingFocus = React.useRef<{ module: DashboardModule; dir: Dir } | null>(null);
  const buttons = React.useRef(new Map<string, HTMLButtonElement>());

  // Reset the draft each time the dialog opens (derived state, no effect).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setOrder(savedOrder);
      setHidden(savedHidden);
      setAnnouncement("");
    }
  }

  // After a move, keep focus on the moved module (the other arrow if it hit an end).
  React.useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    const same = buttons.current.get(`${pending.module}-${pending.dir}`);
    const other = buttons.current.get(`${pending.module}-${pending.dir === "up" ? "down" : "up"}`);
    (same && !same.disabled ? same : other)?.focus();
  });

  function move(m: DashboardModule, dir: Dir) {
    const i = order.indexOf(m);
    const j = dir === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    setAnnouncement(`${MODULE_INFO[m].label} moved to position ${j + 1} of ${next.length}.`);
    pendingFocus.current = { module: m, dir };
  }

  function toggle(m: DashboardModule, on: boolean) {
    setHidden((prev) => (on ? prev.filter((x) => x !== m) : [...prev.filter((x) => x !== m), m]));
    setAnnouncement(`${MODULE_INFO[m].label} ${on ? "shown" : "hidden"}.`);
  }

  const isDefault =
    hidden.length === DEFAULT_HIDDEN_MODULES.length &&
    DEFAULT_HIDDEN_MODULES.every((m) => hidden.includes(m)) &&
    order.every((m, i) => m === DASHBOARD_MODULES[i]);

  function reset() {
    setOrder([...DASHBOARD_MODULES]);
    setHidden([...DEFAULT_HIDDEN_MODULES]);
    setAnnouncement("Default layout restored. Save to keep it.");
  }

  async function save() {
    setSaving(true);
    try {
      // Saving the default layout stores no choice, so the dashboard keeps
      // following the default if it improves later.
      await store.saveProfile({
        ...toInput(profile),
        hiddenModules: isDefault ? [] : order.filter((m) => hidden.includes(m)),
        dashboardOrder: isDefault ? [] : order,
      });
      toast.success("Dashboard updated");
      onOpenChange(false);
    } catch {
      toast.error("Couldn't save your layout", "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const nutritionOff = !profile.nutritionEnabled;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Customize dashboard"
      description="Choose what you see and in what order. Hidden modules keep their data."
      footer={
        <>
          <Button variant="ghost" onClick={reset} disabled={isDefault} className="sm:mr-auto">
            <RotateCcw aria-hidden="true" />
            Reset to default
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <ol className="flex flex-col divide-y divide-border" aria-label="Dashboard modules, in display order">
        {order.map((m, i) => {
          const id = `module-${m}`;
          const descId = `module-${m}-desc`;
          const disabled = m === "nutrition" && nutritionOff;
          const shown = !hidden.includes(m) && !disabled;
          const label = MODULE_INFO[m].label;
          return (
            <li key={m} className="flex items-center gap-2 py-3 sm:gap-3">
              <span
                aria-hidden="true"
                className={cn(
                  "tabular flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold",
                  shown ? "bg-accent-soft text-accent-ink" : "bg-surface-2 text-subtle",
                )}
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <label
                  htmlFor={id}
                  className={cn("text-sm font-medium", shown ? "text-foreground" : "text-muted")}
                >
                  {label}
                </label>
                <p id={descId} className="text-xs text-muted">
                  {disabled
                    ? "Nutrition tracking is off. Turn it on in Settings."
                    : MODULE_INFO[m].description}
                </p>
              </div>
              <div className="flex shrink-0 items-center">
                <Button
                  ref={(el) => {
                    if (el) buttons.current.set(`${m}-up`, el);
                    else buttons.current.delete(`${m}-up`);
                  }}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${label} up`}
                  disabled={i === 0}
                  onClick={() => move(m, "up")}
                >
                  <ChevronUp aria-hidden="true" />
                </Button>
                <Button
                  ref={(el) => {
                    if (el) buttons.current.set(`${m}-down`, el);
                    else buttons.current.delete(`${m}-down`);
                  }}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${label} down`}
                  disabled={i === order.length - 1}
                  onClick={() => move(m, "down")}
                >
                  <ChevronDown aria-hidden="true" />
                </Button>
              </div>
              <Switch
                id={id}
                aria-describedby={descId}
                checked={shown}
                disabled={disabled}
                onCheckedChange={(on) => toggle(m, on)}
                className="ml-1"
              />
            </li>
          );
        })}
      </ol>
    </Dialog>
  );
}
