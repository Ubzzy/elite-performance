"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import { DASHBOARD_MODULES, type DashboardModule, type Profile } from "@/lib/types";

export const MODULE_INFO: Record<DashboardModule, { label: string; description: string }> = {
  today_workout: {
    label: "Today's training",
    description: "Today's session or rest-day advice, and the week so far",
  },
  readiness: { label: "Readiness", description: "Today's check-in result and the 7-day trend" },
  weekly_summary: { label: "Weekly summary", description: "Sessions, sets, volume and records over the last 7 days" },
  muscle_map: { label: "Muscle map", description: "Which muscles you trained in the last 7 days" },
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

/** Show or hide dashboard modules; saved to the profile so it follows the account. */
export function CustomizeDialog({ open, onOpenChange, profile }: CustomizeDialogProps) {
  const store = useStore();
  const toast = useToast();
  const [hidden, setHidden] = React.useState<DashboardModule[]>(profile.hiddenModules);
  const [saving, setSaving] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(open);

  // Reset the draft each time the dialog opens (derived state, no effect).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setHidden(profile.hiddenModules);
  }

  async function save() {
    setSaving(true);
    try {
      await store.saveProfile({
        ...profile,
        hiddenModules: DASHBOARD_MODULES.filter((m) => hidden.includes(m)),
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
      description="Choose what you see each day. Hidden modules keep their data."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <ul className="flex flex-col divide-y divide-border">
        {DASHBOARD_MODULES.map((m) => {
          const id = `module-${m}`;
          const shown = !hidden.includes(m);
          const disabled = m === "nutrition" && nutritionOff;
          return (
            <li key={m} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <label htmlFor={id} className="text-sm font-medium text-foreground">
                  {MODULE_INFO[m].label}
                </label>
                <p className="text-xs text-muted">
                  {disabled
                    ? "Nutrition tracking is off. Turn it on in Settings."
                    : MODULE_INFO[m].description}
                </p>
              </div>
              <Switch
                id={id}
                checked={shown && !disabled}
                disabled={disabled}
                onCheckedChange={(on) =>
                  setHidden((prev) =>
                    on ? prev.filter((x) => x !== m) : [...prev.filter((x) => x !== m), m],
                  )
                }
              />
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
