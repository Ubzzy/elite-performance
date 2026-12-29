/**
 * What a person agreed to, and when.
 *
 * Stored in the account's own auth metadata (user_metadata), so it travels with
 * the session, works offline, is deleted with the account and needs no table.
 * It is a record for the app to act on, not a security control.
 *
 * Raise a version when the wording changes in a way people must see again:
 * everyone is then asked once more the next time they open the app.
 */
export const MIN_AGE = 18;
export const TERMS_VERSION = "2027-01";
export const HEALTH_CONSENT_VERSION = "2027-01";

/** Each kind of health detail and why the app wants it. Kept in step with the privacy page. */
export const HEALTH_DETAILS: readonly { what: string; why: string }[] = [
  { what: "Movements to avoid", why: "so your plan leaves out exercises that don't suit you" },
  { what: "Age, sex, height, weight and body fat", why: "to estimate calories and protein" },
  { what: "Diet and allergies", why: "to filter meal ideas" },
  { what: "Sleep, energy, soreness, stress and pain", why: "to suggest an easier or harder day" },
  { what: "Workouts, food, measurements and photos", why: "to show your progress" },
];

export interface ConsentState {
  /** Said they are MIN_AGE or older and agreed to the current terms. */
  terms: boolean;
  /** Agreed to the app storing the health details they enter. */
  health: boolean;
}

export const NO_CONSENT: ConsentState = { terms: false, health: false };

type Metadata = Record<string, unknown> | null | undefined;

export function readConsent(meta: Metadata): ConsentState {
  return {
    terms: meta?.adult_confirmed === true && meta?.terms_version === TERMS_VERSION,
    health: meta?.health_consent_version === HEALTH_CONSENT_VERSION,
  };
}

export function needsConsent(c: ConsentState): boolean {
  return !c.terms || !c.health;
}

/** Metadata written when someone ticks the age and terms box. */
export function termsMetadata(now: Date = new Date()): Record<string, unknown> {
  return { adult_confirmed: true, terms_version: TERMS_VERSION, terms_agreed_at: now.toISOString() };
}

/** Metadata written when someone agrees to health details being stored. */
export function healthMetadata(now: Date = new Date()): Record<string, unknown> {
  return { health_consent_version: HEALTH_CONSENT_VERSION, health_consent_at: now.toISOString() };
}
