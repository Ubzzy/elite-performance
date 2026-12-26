import type { Profile, ProfileInput } from "@/lib/types";

/** Strip server-managed fields so a profile can be passed back to saveProfile. */
export function toProfileInput(profile: Profile): ProfileInput {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, updatedAt, ...input } = profile;
  return input;
}
