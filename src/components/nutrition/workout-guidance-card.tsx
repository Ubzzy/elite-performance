import { Dumbbell } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { WORKOUT_NUTRITION_GUIDANCE } from "@/lib/domain/nutrition";
import { cn } from "@/lib/utils";

export interface WorkoutGuidanceCardProps {
  /** Title of the planned session when the selected day is a training day. */
  trainingTitle: string | null;
}

export function WorkoutGuidanceCard({ trainingTitle }: WorkoutGuidanceCardProps) {
  const training = trainingTitle != null;
  return (
    <Card className={cn(training && "border-accent/40 bg-accent-soft/40")}>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2">
            <Dumbbell className="size-5 text-accent-ink" aria-hidden="true" />
            Around your workout
          </CardTitle>
          {training ? <Badge variant="accent">Training day: {trainingTitle}</Badge> : null}
        </div>
        <CardDescription>
          {training
            ? "You have a session planned. A few simple habits help; nothing here is required."
            : "General guidance for training days. Nothing here is required."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <div>
          <h4 className="mb-1.5 font-semibold">Before</h4>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-muted marker:text-subtle">
            {WORKOUT_NUTRITION_GUIDANCE.pre.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="mb-1.5 font-semibold">After</h4>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-muted marker:text-subtle">
            {WORKOUT_NUTRITION_GUIDANCE.post.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
        <details className="rounded-lg border border-border px-3 py-2">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium">General habits</summary>
          <ul className="flex list-disc flex-col gap-1.5 pb-2 pl-5 text-muted marker:text-subtle">
            {WORKOUT_NUTRITION_GUIDANCE.general.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </details>
      </CardContent>
    </Card>
  );
}
