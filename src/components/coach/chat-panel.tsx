"use client";

import { Send, Trash2 } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Citation } from "@/lib/ai/citations";
import { COACH_DISCLAIMER } from "@/lib/ai/safety";
import {
  clearConversation,
  loadConversation,
  saveConversation,
  type StoredCoachMessage,
} from "@/lib/coach/conversation-storage";
import { newId, nowIso } from "@/lib/data/store";

import { CoachMessageBubble } from "./coach-message";

export const SUGGESTED_PROMPTS = [
  "Summarize my week",
  "Why did my bench press stall?",
  "Suggest a substitute for barbell rows",
  "Am I getting enough protein?",
] as const;

const MAX_QUESTION_CHARS = 1000;

export interface CoachReply {
  content: string;
  origin: "ai" | "cache" | "rules";
  /** Shown above the reply, e.g. why built-in guidance was used. */
  note?: string;
  /** Verified registry citations shown as a numbered Sources list. */
  citations?: Citation[];
}

export interface ChatPanelProps {
  /** Storage key owner; the panel should be keyed by it so it remounts per account. */
  ownerKey: string;
  /** Produces the coach's reply; receives the conversation before the question. */
  onAsk: (question: string, previous: StoredCoachMessage[]) => Promise<CoachReply>;
  disabled?: boolean;
  /** Short line under the input, e.g. remaining AI requests. */
  footer?: React.ReactNode;
}

export function ChatPanel({ ownerKey, onAsk, disabled = false, footer }: ChatPanelProps) {
  const [messages, setMessages] = React.useState<StoredCoachMessage[]>(() => loadConversation(ownerKey));
  const [draft, setDraft] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const listRef = React.useRef<HTMLOListElement>(null);
  const inputId = React.useId();
  const hintId = React.useId();

  React.useEffect(() => {
    saveConversation(ownerKey, messages);
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ownerKey, messages]);

  async function send(text: string) {
    const question = text.trim().slice(0, MAX_QUESTION_CHARS);
    if (!question || pending || disabled) return;
    const previous = messages;
    const userMessage: StoredCoachMessage = {
      id: newId(),
      role: "user",
      content: question,
      createdAt: nowIso(),
    };
    setMessages((m) => [...m, userMessage]);
    setDraft("");
    setPending(true);
    let reply: CoachReply;
    try {
      reply = await onAsk(question, previous);
    } catch {
      reply = {
        content: "Something went wrong while answering. Please try again.",
        origin: "rules",
      };
    }
    setMessages((m) => [
      ...m,
      {
        id: newId(),
        role: "assistant",
        content: reply.content,
        origin: reply.origin,
        note: reply.note,
        citations: reply.citations?.length ? reply.citations : undefined,
        createdAt: nowIso(),
      },
    ]);
    setPending(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(draft);
    }
  }

  function clear() {
    clearConversation(ownerKey);
    setMessages([]);
  }

  return (
    <Card className={cn("flex flex-col", messages.length > 0 && "min-h-[28rem]")}>
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <h2 className="font-display text-lg font-semibold">Ask the coach</h2>
        {messages.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={clear} disabled={pending}>
            <Trash2 aria-hidden="true" />
            Clear chat
          </Button>
        ) : null}
      </div>

      <ol
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Conversation with the coach"
        className={cn(
          "flex max-h-[60vh] flex-1 flex-col gap-4 overflow-y-auto px-5",
          messages.length > 0 || pending ? "min-h-48 py-4" : "py-0",
        )}
      >
        {messages.map((m) => (
          <CoachMessageBubble key={m.id} message={m} />
        ))}
        {pending ? (
          <li className="text-sm text-muted" aria-busy="true">
            Coach is thinking…
          </li>
        ) : null}
      </ol>

      {messages.length === 0 ? (
        <div className="px-5 pb-4 pt-4">
          <p className="mb-2 text-sm text-muted">Try one of these:</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_PROMPTS.map((p) => (
              <Button
                key={p}
                variant="secondary"
                size="sm"
                disabled={disabled || pending}
                onClick={() => void send(p)}
              >
                {p}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <form
        className="flex flex-col gap-2 border-t border-border px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <Label htmlFor={inputId}>Your question</Label>
        <div className="flex items-end gap-2">
          <Textarea
            id={inputId}
            rows={2}
            value={draft}
            maxLength={MAX_QUESTION_CHARS}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            aria-describedby={hintId}
            placeholder="e.g. How should I progress my squat?"
            disabled={disabled}
            className="min-h-14 flex-1"
          />
          <Button
            type="submit"
            size="icon"
            loading={pending}
            disabled={disabled || !draft.trim()}
            aria-label="Send question"
          >
            {pending ? null : <Send aria-hidden="true" />}
          </Button>
        </div>
        <p id={hintId} className="text-xs text-subtle">
          Enter to send, Shift+Enter for a new line. {COACH_DISCLAIMER}
        </p>
        <p className="text-xs text-subtle">
          Sources: Citations come only from a curated list of verified sources (see{" "}
          <code className="text-[0.95em]">docs/RESEARCH_SOURCES.md</code> in the project repository).
        </p>
        {footer ? <div className="text-xs text-muted">{footer}</div> : null}
      </form>
    </Card>
  );
}
