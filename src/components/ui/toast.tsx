"use client";

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export type ToastTone = "success" | "error" | "info" | "warning";

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  /**
   * Milliseconds before auto-dismiss; 0 keeps it until dismissed. Default
   * 4000, and at least 10000 when the toast has an action such as Undo.
   */
  duration?: number;
  action?: { label: string; onClick: () => void };
  /**
   * Extra buttons under the description (for example a meal picker). Pressing
   * any of them closes the toast. Counts as an action for the auto-dismiss time.
   */
  content?: React.ReactNode;
}

interface ToastItem extends ToastOptions {
  id: number;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => number;
  success: (title: string, description?: string) => number;
  error: (title: string, description?: string) => number;
  dismiss: (id: number) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const icons = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warning: AlertTriangle,
} as const;

const toneClass = {
  success: "text-success",
  error: "text-danger",
  info: "text-secondary",
  warning: "text-warning",
} as const;

const MAX_VISIBLE = 3;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const nextId = React.useRef(1);
  const timers = React.useRef(
    new Map<number, { timer: ReturnType<typeof setTimeout> | null; endsAt: number; left: number }>(),
  );

  const dismiss = React.useCallback((id: number) => {
    const t = timers.current.get(id);
    if (t?.timer) clearTimeout(t.timer);
    timers.current.delete(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const schedule = React.useCallback(
    (id: number, ms: number) => {
      timers.current.set(id, { timer: setTimeout(() => dismiss(id), ms), endsAt: Date.now() + ms, left: ms });
    },
    [dismiss],
  );

  /** Hold every auto-dismiss while a toast is hovered, focused or touched (WCAG 2.2.1). */
  const pauseAll = React.useCallback(() => {
    for (const t of timers.current.values()) {
      if (!t.timer) continue;
      clearTimeout(t.timer);
      t.timer = null;
      t.left = Math.max(1500, t.endsAt - Date.now());
    }
  }, []);
  const resumeAll = React.useCallback(() => {
    for (const [id, t] of timers.current) if (!t.timer) schedule(id, t.left);
  }, [schedule]);

  const toast = React.useCallback(
    (options: ToastOptions) => {
      const id = nextId.current++;
      setItems((prev) => [...prev, { ...options, id }].slice(-MAX_VISIBLE));
      const requested = options.duration ?? 4000;
      // Give people time to reach an Undo.
      const duration =
        requested > 0 && (options.action || options.content) ? Math.max(requested, 10_000) : requested;
      if (duration > 0) schedule(id, duration);
      return id;
    },
    [schedule],
  );

  React.useEffect(() => {
    const map = timers.current;
    return () =>
      map.forEach((t) => {
        if (t.timer) clearTimeout(t.timer);
      });
  }, []);

  const value = React.useMemo<ToastContextValue>(
    () => ({
      toast,
      dismiss,
      success: (title, description) => toast({ title, description, tone: "success" }),
      error: (title, description) => toast({ title, description, tone: "error", duration: 6000 }),
    }),
    [toast, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Polite live region: screen readers announce new toasts without stealing focus. */}
      <div
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        aria-relevant="additions"
        onPointerEnter={pauseAll}
        onPointerLeave={resumeAll}
        onFocus={pauseAll}
        onBlur={resumeAll}
        onTouchStart={pauseAll}
        // Sits above the rest timer while it is showing (see RestTimerBar).
        className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-height)+var(--safe-bottom)+0.75rem+var(--rest-bar-offset,0px))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-[calc(1.5rem+var(--rest-bar-offset,0px))] md:items-end md:px-6"
      >
        {items.map((item) => {
          const tone = item.tone ?? "info";
          const Icon = icons[tone];
          return (
            <div
              key={item.id}
              className="pointer-events-auto flex w-full max-w-sm animate-rise items-start gap-3 rounded-xl border border-border-strong bg-surface-2 p-4 shadow-pop"
            >
              <Icon className={cn("mt-0.5 size-5 shrink-0", toneClass[tone])} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{item.title}</p>
                {item.description ? <p className="mt-0.5 text-sm text-muted">{item.description}</p> : null}
                {item.content ? (
                  <div
                    className="mt-2"
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("button")) dismiss(item.id);
                    }}
                  >
                    {item.content}
                  </div>
                ) : null}
                {item.action ? (
                  <button
                    type="button"
                    onClick={() => {
                      item.action?.onClick();
                      dismiss(item.id);
                    }}
                    className="-ml-2 mt-1 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-accent-ink hover:bg-surface-3"
                  >
                    {item.action.label}
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="-m-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-3 hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

/** Show lightweight notifications. Must be used under <ToastProvider>. */
export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>.");
  return ctx;
}
