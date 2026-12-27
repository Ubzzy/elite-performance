import { Bot, Database, Sparkles, User } from "lucide-react";

import { SourceList } from "@/components/research/source-list";
import { Badge } from "@/components/ui/badge";
import { splitCitationMarkers } from "@/lib/ai/citations";
import type { StoredCoachMessage } from "@/lib/coach/conversation-storage";
import { cn } from "@/lib/utils";

const ORIGIN_LABEL = {
  ai: { text: "AI", variant: "accent", icon: Sparkles },
  cache: { text: "AI · cached", variant: "secondary", icon: Database },
  rules: { text: "Built-in", variant: "neutral", icon: Bot },
} as const;

function MessageText({ message }: { message: StoredCoachMessage }) {
  const citations = message.role === "assistant" ? (message.citations ?? []) : [];
  if (message.role !== "assistant") return <>{message.content}</>;
  // Markers become superscript numbers; markers without a verified citation are dropped.
  return (
    <>
      {splitCitationMarkers(message.content, citations).map((seg, i) =>
        seg.type === "text" ? (
          <span key={i}>{seg.text}</span>
        ) : (
          <sup key={i} className="ml-0.5 text-[0.7em] font-semibold text-accent-ink">
            <a href={`#cite-${message.id}-${seg.id}`} aria-label={`Source ${seg.n}`}>
              {seg.n}
            </a>
          </sup>
        ),
      )}
    </>
  );
}

export function CoachMessageBubble({ message }: { message: StoredCoachMessage }) {
  const mine = message.role === "user";
  const citations = !mine ? (message.citations ?? []) : [];
  const origin = !mine ? ORIGIN_LABEL[message.origin ?? "rules"] : null;
  const OriginIcon = origin?.icon;
  return (
    <li className={cn("flex gap-3", mine ? "flex-row-reverse" : "flex-row")}>
      <div
        aria-hidden="true"
        className={cn(
          "mt-1 flex size-8 shrink-0 items-center justify-center rounded-full",
          mine ? "bg-surface-3 text-muted" : "bg-accent-soft text-accent-ink",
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
            mine ? "bg-surface-3 text-foreground" : "border border-transparent bg-surface-2 text-foreground",
          )}
        >
          <MessageText message={message} />
        </div>
        {citations.length > 0 ? (
          <SourceList
            items={citations}
            as="p"
            idPrefix={`cite-${message.id}`}
            className="rounded-lg border border-transparent bg-surface px-3 py-2"
          />
        ) : null}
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
