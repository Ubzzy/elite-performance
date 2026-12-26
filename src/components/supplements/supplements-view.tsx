"use client";

import { Bell, BellOff, Check, HeartPulse, Pencil, Pill, Plus, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import { newId, toIsoDate } from "@/lib/data/store";
import { SUPPLEMENT_INFO } from "@/lib/domain/supplements";
import { useAsync } from "@/lib/hooks/use-async";
import { toggleTaken, updateDailyLog } from "@/lib/nutrition-ui/daily-log";
import { shortDate } from "@/lib/nutrition-ui/dates";
import type { SupplementKind, UserSupplement } from "@/lib/types";
import { cn } from "@/lib/utils";

import { defaultDraft, SupplementDialog, SUPPLEMENT_KINDS, type SupplementDraft } from "./supplement-dialog";
import { SupplementInfo } from "./supplement-info";

interface DialogState {
  open: boolean;
  editing: UserSupplement | null;
  initial: SupplementDraft;
}

export function SupplementsView() {
  const store = useStore();
  const toast = useToast();
  const [today] = React.useState(() => toIsoDate());
  const [dialog, setDialog] = React.useState<DialogState>({
    open: false,
    editing: null,
    initial: defaultDraft("creatine"),
  });
  // Optimistic copy of today's ticks; null = use what the store returned.
  const [taken, setTaken] = React.useState<string[] | null>(null);
  const [reminderBusy, setReminderBusy] = React.useState<string | null>(null);

  const supsQ = useAsync(() => store.listSupplements(), [store]);
  const logQ = useAsync(() => store.getDailyLog(today), [store, today]);

  const supplements = supsQ.data ?? [];
  const takenIds = taken ?? logQ.data?.supplementsTaken ?? [];
  const takenCount = supplements.filter((s) => takenIds.includes(s.id)).length;
  const trackedKinds = new Set(supplements.map((s) => s.kind));
  const quickStart = SUPPLEMENT_KINDS.filter((k) => k === "other" || !trackedKinds.has(k));

  function openAdd(kind: SupplementKind) {
    setDialog({ open: true, editing: null, initial: defaultDraft(kind) });
  }
  function openEdit(s: UserSupplement) {
    setDialog({
      open: true,
      editing: s,
      initial: { kind: s.kind, name: s.name, dose: s.dose, reminder: s.reminder },
    });
  }

  async function save(draft: SupplementDraft) {
    const editing = dialog.editing;
    const record: UserSupplement = {
      id: editing?.id ?? newId(),
      userId: store.userId,
      ...draft,
    };
    try {
      await store.saveSupplement(record);
      supsQ.reload();
      toast.success(editing ? "Supplement updated" : `${record.name} added`);
    } catch (err) {
      toast.error("Couldn't save that supplement", "Check your connection and try again.");
      throw err;
    }
  }

  async function remove() {
    const s = dialog.editing;
    if (!s) return;
    try {
      await store.deleteSupplement(s.id);
      supsQ.reload();
      toast.toast({
        title: `${s.name} removed`,
        tone: "info",
        action: {
          label: "Undo",
          onClick: () => {
            store
              .saveSupplement(s)
              .then(supsQ.reload)
              .catch(() => toast.error("Couldn't restore it"));
          },
        },
      });
    } catch (err) {
      toast.error("Couldn't remove that supplement");
      throw err;
    }
  }

  async function setReminder(s: UserSupplement, reminder: boolean) {
    setReminderBusy(s.id);
    try {
      await store.saveSupplement({ ...s, reminder });
      supsQ.reload();
    } catch {
      toast.error("Couldn't update the reminder");
    } finally {
      setReminderBusy(null);
    }
  }

  async function toggle(s: UserSupplement) {
    const nowTaken = !takenIds.includes(s.id);
    const before = takenIds;
    setTaken(nowTaken ? [...before, s.id] : before.filter((id) => id !== s.id));
    try {
      const saved = await updateDailyLog(store, today, (l) => toggleTaken(l, s.id, nowTaken));
      setTaken(saved.supplementsTaken);
    } catch {
      setTaken(before);
      toast.error("Couldn't save that", "Check your connection and try again.");
    }
  }

  const loading = supsQ.data === undefined && !supsQ.error;

  return (
    <>
      <PageHeader
        title="Supplements"
        eyebrow={shortDate(today)}
        description="Optional. Track what you already take, tick it off in a tap, and read balanced, evidence-based information. Food comes first."
        actions={
          <>
            <Link href="/app/recovery" className={buttonVariants({ variant: "secondary" })}>
              <HeartPulse aria-hidden="true" />
              Recovery
            </Link>
            <Link href="/app/nutrition" className={buttonVariants({ variant: "ghost" })}>
              <UtensilsCrossed aria-hidden="true" />
              Nutrition
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="flex flex-col gap-6 lg:col-span-3">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <CardTitle>Today</CardTitle>
                <CardDescription>
                  {supplements.length > 0
                    ? `${takenCount} of ${supplements.length} taken. Tap to tick off.`
                    : "Nothing tracked yet."}
                </CardDescription>
              </div>
              {supplements.length > 0 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="min-h-11 shrink-0"
                  onClick={() => openAdd("other")}
                >
                  <Plus aria-hidden="true" />
                  Add
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {supsQ.error && !supsQ.data ? (
                <div className="flex flex-col items-start gap-2 text-sm">
                  <p className="text-danger">Couldn&apos;t load your supplements.</p>
                  <Button variant="secondary" size="sm" onClick={supsQ.reload}>
                    Try again
                  </Button>
                </div>
              ) : loading ? (
                <div className="flex flex-col gap-3" aria-busy="true">
                  <span className="sr-only">Loading supplements</span>
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : supplements.length === 0 ? (
                <EmptyState
                  compact
                  icon={Pill}
                  title="No supplements tracked"
                  description="That's completely fine: none are required. If you already take something, add it below to tick it off each day."
                />
              ) : (
                <ul className="flex flex-col gap-2">
                  {supplements.map((s) => {
                    const isTaken = takenIds.includes(s.id);
                    return (
                      <li
                        key={s.id}
                        className={cn(
                          "flex items-center gap-3 rounded-xl border p-2 pr-1 transition-colors",
                          isTaken ? "border-success/40 bg-success-soft" : "border-border bg-surface-2/60",
                        )}
                      >
                        <button
                          type="button"
                          aria-pressed={isTaken}
                          onClick={() => void toggle(s)}
                          disabled={logQ.data === undefined}
                          className={cn(
                            "inline-flex size-12 shrink-0 items-center justify-center rounded-lg border-2 transition-colors",
                            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50",
                            isTaken
                              ? "border-success bg-success text-background"
                              : "border-border-strong text-transparent hover:border-muted",
                          )}
                        >
                          <Check className="size-6" aria-hidden="true" />
                          <span className="sr-only">
                            {s.name}: {isTaken ? "taken today" : "mark as taken today"}
                          </span>
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-medium">{s.name}</p>
                            {s.reminder ? (
                              <Badge variant="secondary">
                                <Bell aria-hidden="true" />
                                Reminder
                              </Badge>
                            ) : null}
                          </div>
                          {s.dose ? <p className="truncate text-xs text-muted">{s.dose}</p> : null}
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="hidden items-center gap-2 pr-2 sm:flex">
                            <span className="text-xs text-muted" aria-hidden="true">
                              Remind
                            </span>
                            <Switch
                              checked={s.reminder}
                              disabled={reminderBusy === s.id}
                              onCheckedChange={(v) => void setReminder(s, v)}
                              label={`Dashboard reminder for ${s.name}`}
                            />
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(s)}
                            aria-label={`Edit ${s.name}`}
                          >
                            <Pencil aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {logQ.error ? (
                <p className="mt-3 text-sm text-danger">
                  Couldn&apos;t load today&apos;s ticks.{" "}
                  <button type="button" className="underline" onClick={logQ.reload}>
                    Retry
                  </button>
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quick start</CardTitle>
              <CardDescription>
                Adds a common, label-style dose you can edit. Not a recommendation to start one.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {quickStart.map((k) => (
                <Button key={k} variant="secondary" onClick={() => openAdd(k)}>
                  <Plus aria-hidden="true" />
                  {k === "other" ? "Other supplement" : SUPPLEMENT_INFO[k].title}
                </Button>
              ))}
            </CardContent>
          </Card>

          <SupplementInfo />
        </div>

        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BellOff className="size-5 text-secondary" aria-hidden="true" />
                Gentle, in-app reminders
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm text-muted">
              <p>
                Turn on a reminder and that supplement shows on your dashboard until you tick it off for the
                day. There are no push notifications, emails or streaks.
              </p>
              <p>Missing a day is fine. Consistency over weeks matters far more than any single dose.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Food first</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm text-muted">
              <p>
                Total daily protein matters more than any brand of powder. Your protein target and progress
                are on the Nutrition page.
              </p>
              <Link href="/app/nutrition" className={buttonVariants({ variant: "secondary", block: true })}>
                View protein target
              </Link>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recovery basics</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm text-muted">
              <p>
                Sleep, food and sensible training load do most of the work. A daily check-in takes 30 seconds.
              </p>
              <Link href="/app/recovery" className={buttonVariants({ variant: "secondary", block: true })}>
                Do today&apos;s check-in
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      <SupplementDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        editing={dialog.editing}
        initial={dialog.initial}
        onSave={save}
        onDelete={dialog.editing ? remove : undefined}
      />
    </>
  );
}
