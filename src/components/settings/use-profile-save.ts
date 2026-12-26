"use client";

import * as React from "react";

import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { profileInputSchema, profileToInput } from "@/lib/profile/schema";
import type { ProfileInput } from "@/lib/types";

/**
 * Save a small change (a switch, the units) on top of the stored profile.
 * One save at a time, so quick toggles can't overwrite each other.
 */
export function useProfilePatch() {
  const store = useStore();
  const { profile } = useDataStore();
  const toast = useToast();
  const [pending, setPending] = React.useState(false);

  const save = React.useCallback(
    async (patch: Partial<ProfileInput>, success: { title: string; description?: string }) => {
      if (!profile) return false;
      const next = profileInputSchema.safeParse({ ...profileToInput(profile), ...patch });
      if (!next.success) {
        toast.error("That change couldn't be saved", next.error.issues[0]?.message);
        return false;
      }
      setPending(true);
      try {
        await store.saveProfile(next.data);
        toast.success(success.title, success.description);
        return true;
      } catch (err) {
        console.error("Settings save failed", err);
        toast.error("Couldn't save", "Check your connection and try again.");
        return false;
      } finally {
        setPending(false);
      }
    },
    [profile, store, toast],
  );

  return { save, pending, profile };
}
