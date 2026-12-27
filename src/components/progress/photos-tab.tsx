"use client";

import { Camera, ImagePlus, Lock, Trash2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { shortDate } from "@/components/charts/theme";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldError, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import { useAsync } from "@/lib/hooks/use-async";
import type { ProgressPhoto } from "@/lib/types";

import { LoadError, Panel } from "./shared";

type Pose = ProgressPhoto["pose"];
const POSES: { value: Pose; label: string }[] = [
  { value: "front", label: "Front" },
  { value: "side", label: "Side" },
  { value: "back", label: "Back" },
  { value: "other", label: "Other" },
];
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

function PrivacyNote() {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-transparent bg-surface-2/60 px-3 py-2.5 text-sm text-muted">
      <Lock className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
      <span>
        Photos are private by default: stored in a private bucket, only you can see them, and they&apos;re
        shown through short-lived links. They are not analysed and never used to estimate body fat. Delete any
        photo at any time.
      </span>
    </p>
  );
}

export function PhotosTab({ today }: { today: string }) {
  const store = useStore();
  if (!store.supportsPhotos) {
    return (
      <EmptyState
        icon={Camera}
        title="Progress photos need an account"
        description="Photos are never part of the demo, so nothing personal is stored in this browser. With an account, photos go to a private bucket that only you can see."
        action={
          <Link href="/login" className={buttonVariants({ variant: "secondary" })}>
            Create an account
          </Link>
        }
      />
    );
  }
  return <PhotoLibrary today={today} />;
}

function PhotoLibrary({ today }: { today: string }) {
  const store = useStore();
  const toast = useToast();
  const { data, error, reload } = useAsync(async () => {
    const photos = await store.listPhotos();
    const sorted = [...photos].sort((a, b) => b.takenOn.localeCompare(a.takenOn));
    const urls = await Promise.all(sorted.map((p) => store.getPhotoUrl(p).catch(() => null)));
    return sorted.map((p, i) => ({ photo: p, url: urls[i] }));
  }, [store]);

  const [file, setFile] = React.useState<File | null>(null);
  const [takenOn, setTakenOn] = React.useState(today);
  const [pose, setPose] = React.useState<Pose>("front");
  const [note, setNote] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [inputKey, setInputKey] = React.useState(0);
  const [toDelete, setToDelete] = React.useState<ProgressPhoto | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [compareA, setCompareA] = React.useState("");
  const [compareB, setCompareB] = React.useState("");

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setFormError("Choose a photo to upload.");
    if (!TYPES.includes(file.type)) return setFormError("Use a JPEG, PNG, WebP or HEIC image.");
    if (file.size > MAX_BYTES) return setFormError("Photos must be 10 MB or smaller.");
    if (!takenOn || takenOn > today) return setFormError("Choose a date that isn't in the future.");
    setFormError(null);
    setUploading(true);
    try {
      await store.uploadPhoto(file, { takenOn, pose, note: note.trim() ? note.trim().slice(0, 200) : null });
      toast.success("Photo uploaded", "Stored privately.");
      setFile(null);
      setNote("");
      setInputKey((k) => k + 1);
      reload();
    } catch {
      toast.error("Upload failed", "Please try again.");
    } finally {
      setUploading(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await store.deletePhoto(toDelete);
      toast.success("Photo deleted");
      setToDelete(null);
      reload();
    } catch {
      toast.error("Couldn't delete the photo", "Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  const items = data ?? [];
  const byId = new Map(items.map((i) => [i.photo.id, i]));
  const options = items.map((i) => ({
    value: i.photo.id,
    label: `${shortDate(i.photo.takenOn)} ${i.photo.takenOn.slice(0, 4)} · ${i.photo.pose}`,
  }));
  const a = byId.get(compareA) ?? items[items.length - 1];
  const b = byId.get(compareB) ?? items[0];

  return (
    <div className="flex flex-col gap-4">
      <PrivacyNote />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Panel
          className="lg:col-span-2"
          title="Add a photo"
          description="Same light, pose and time of day makes comparisons fair."
        >
          <form onSubmit={upload} noValidate className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="photo-file">Photo</Label>
              <Input
                key={inputKey}
                id="photo-file"
                type="file"
                accept={TYPES.join(",")}
                className="h-auto py-2 file:mr-3 file:rounded-md file:border-0 file:bg-surface-3 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="photo-date">Date</Label>
                <Input
                  id="photo-date"
                  type="date"
                  value={takenOn}
                  max={today}
                  onChange={(e) => setTakenOn(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="photo-pose">Pose</Label>
                <Select
                  id="photo-pose"
                  value={pose}
                  onChange={(e) => setPose(e.target.value as Pose)}
                  options={POSES}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="photo-note" optional>
                Note
              </Label>
              <Input id="photo-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
            </div>
            <FieldError>{formError}</FieldError>
            <Button type="submit" loading={uploading}>
              <ImagePlus aria-hidden="true" />
              Upload privately
            </Button>
          </form>
        </Panel>
        <Panel className="lg:col-span-3" title="Compare" description="Pick two dates to view side by side.">
          {items.length >= 2 && a && b ? (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Select
                  aria-label="Earlier photo"
                  value={a.photo.id}
                  onChange={(e) => setCompareA(e.target.value)}
                  options={options}
                />
                <Select
                  aria-label="Later photo"
                  value={b.photo.id}
                  onChange={(e) => setCompareB(e.target.value)}
                  options={options}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[a, b].map((item, i) => (
                  <figure key={`${item.photo.id}-${i}`} className="flex flex-col gap-1.5">
                    <PhotoImage
                      url={item.url}
                      alt={`${item.photo.pose} progress photo from ${item.photo.takenOn}`}
                    />
                    <figcaption className="text-xs text-muted">
                      {shortDate(item.photo.takenOn)} {item.photo.takenOn.slice(0, 4)} · {item.photo.pose}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">Upload at least two photos to compare them.</p>
          )}
        </Panel>
      </div>

      <Panel
        title="Your photos"
        description={data ? `${items.length} photo${items.length === 1 ? "" : "s"}` : undefined}
      >
        {error && !data ? (
          <LoadError what="your photos" onRetry={reload} />
        ) : !data ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="aspect-[3/4]" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted">No photos yet.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {items.map(({ photo, url }) => (
              <li key={photo.id} className="flex flex-col gap-1.5">
                <div className="relative">
                  <PhotoImage url={url} alt={`${photo.pose} progress photo from ${photo.takenOn}`} />
                  <Button
                    variant="secondary"
                    size="icon-sm"
                    className="absolute right-2 top-2"
                    aria-label={`Delete photo from ${photo.takenOn}`}
                    onClick={() => setToDelete(photo)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                <p className="text-xs text-muted">
                  {shortDate(photo.takenOn)} {photo.takenOn.slice(0, 4)} · {photo.pose}
                  {photo.note ? ` · ${photo.note}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog
        open={toDelete !== null}
        onOpenChange={(o) => (o ? null : setToDelete(null))}
        title="Delete this photo?"
        description="It's removed from private storage permanently. This can't be undone."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleting}>
              Delete photo
            </Button>
          </>
        }
      />
    </div>
  );
}

function PhotoImage({ url, alt }: { url: string | null; alt: string }) {
  if (!url) {
    return (
      <div className="flex aspect-[3/4] items-center justify-center rounded-lg border border-transparent bg-surface-2 text-xs text-muted">
        Unavailable
      </div>
    );
  }
  return (
    // Short-lived signed URLs from private storage: next/image would cache them, so a plain img is intentional.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      loading="lazy"
      className="aspect-[3/4] w-full rounded-lg border border-border object-cover"
    />
  );
}
