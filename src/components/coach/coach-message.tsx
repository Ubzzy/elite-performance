import { Bot, Database, Sparkles, User } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { StoredCoachMessage } from "@/lib/coach/conversation-storage";
import { cn } from "@/lib/utils";

const ORIGIN_LABEL = {
  ai: { text: "AI", variant: "accent", icon: Sparkles },
  cache: { text: "AI · cached", variant: "secondary", icon: Database },
  rules: { text: "Built-in", variant: "neutral", icon: Bot },
} as const;

export function CoachMessageBubble({ message }: { message: StoredCoachMessage }) {
  const mine = message.role === "user";
  const origin = !mine ? ORIGIN_LABEL[message.origin ?? "rules"] : null;
  const OriginIcon = origin?.icon;
  return (
    <li className={cn("flex gap-3", mine ? "flex-row-reverse" : "flex-row")}>
      <div
        aria-hidden="true"
        className={cn(
          "mt-1 flex size-8 shrink-0 items-center justify-center rounded-full",
          mine ? "bg-surface-3 text-muted" : "bg-accent-soft text-accent",
        )}
      >
        {mine ? <User className="size-4" /> : <Bot className="size-4" />}
      </div>
      <div className={cn("flex min-w-0 max-w-[85%] flex-col gap-1.5", mine ? "items-end" : "items-start")}>
        <span className="sr-only">{mine ? "You said:" : "Coach replied:"}</span>
        {message.note ? <p className="text-xs text-warning">{message.note}</p> : null}
        <div
          className={cn(
            "whitespace-pre-wrap break-words rounded-xl px-4 py-3 text-sm leading-relaxed",
            mine ? "bg-surface-3 text-foreground" : "border border-border bg-surface-2 text-foreground",
          )}
        >
          {message.content}
        </div>
        {origin && OriginIcon ? (
          <Badge variant={origin.variant}>
            <OriginIcon aria-hidden="true" />
            <span>
              <span className="sr-only">Source: </span>
              {origin.text}
            </span>
          </Badge>
        ) : null}
      </div>
    </li>
  );
}
