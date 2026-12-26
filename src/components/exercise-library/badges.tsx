import {
  Armchair,
  Cable,
  Dumbbell,
  GripHorizontal,
  PersonStanding,
  Settings2,
  Waves,
  Weight,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { equipmentLabel } from "@/lib/training/labels";
import type { Equipment, Exercise } from "@/lib/types";
import { cn } from "@/lib/utils";

import { DIFFICULTY_LABELS, displayEquipment, type Difficulty } from "./filter";

export const EQUIPMENT_ICONS: Record<Equipment, LucideIcon> = {
  barbell: Dumbbell,
  dumbbell: Dumbbell,
  cable: Cable,
  machine: Settings2,
  bodyweight: PersonStanding,
  pullup_bar: GripHorizontal,
  bench: Armchair,
  kettlebell: Weight,
  bands: Waves,
};

/** One neutral badge per required equipment item ("Bodyweight" when none). */
export function EquipmentBadges({ exercise, className }: { exercise: Exercise; className?: string }) {
  return (
    <span className={cn("flex flex-wrap gap-1", className)}>
      {displayEquipment(exercise).map((q) => {
        const Icon = EQUIPMENT_ICONS[q];
        return (
          <Badge key={q} variant="neutral">
            <Icon aria-hidden="true" />
            {equipmentLabel(q)}
          </Badge>
        );
      })}
    </span>
  );
}

const DIFFICULTY_STEPS: Record<Difficulty, number> = { beginner: 1, intermediate: 2, advanced: 3 };

const DIFFICULTY_VARIANT = {
  beginner: "success",
  intermediate: "secondary",
  advanced: "warning",
} as const;

/** Difficulty label with a small three-step meter (the meter is decorative). */
export function DifficultyBadge({ level, className }: { level: Difficulty | undefined; className?: string }) {
  if (!level) return null;
  const steps = DIFFICULTY_STEPS[level];
  return (
    <Badge variant={DIFFICULTY_VARIANT[level]} className={className}>
      <span aria-hidden="true" className="flex items-end gap-px">
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn("w-[3px] rounded-[1px] bg-current", i > steps && "opacity-30")}
            style={{ height: `${4 + i * 2}px` }}
          />
        ))}
      </span>
      {DIFFICULTY_LABELS[level]}
    </Badge>
  );
}
