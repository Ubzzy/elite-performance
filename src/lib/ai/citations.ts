/**
 * Citation integrity for coach answers.
 *
 * The model may cite only registry sources that were supplied for the current
 * question, using markers of the form [src:<id>]. After every reply (fresh or
 * cached) the server runs `validateCitations`:
 *
 *  1. Links: Markdown links keep their text and lose the URL; bare URLs
 *     (http/https, www., and bare domains on common TLDs such as doi.org or
 *     example.com/path) are stripped. The model has no way to verify a link, so
 *     none is shown; the only links a user sees are the registry URLs in the
 *     structured citation list. A short note says a link was removed.
 *  2. Markers: each id inside a marker is kept only if it is in the registry
 *     AND among the ids supplied for this request. Anything else is removed
 *     and the reply ends with "One citation was removed because it could not
 *     be verified." (or the plural).
 *  3. The kept ids become structured citations { id, title, url } taken from
 *     the registry (never from the model), numbered by first appearance.
 *
 * Kept markers stay in the text as [src:<id>]; the UI turns them into
 * superscript numbers with `splitCitationMarkers`. This module is pure and
 * runs in the browser too (stored messages are re-checked on load).
 */
import { getSource, isKnownSourceId } from "@/lib/research/sources";

export interface Citation {
  id: string;
  title: string;
  url: string;
}

export interface CitationValidation {
  text: string;
  citations: Citation[];
  removedCitations: number;
  removedLinks: number;
}

const MARKER_RE = /\[\s*src\s*:\s*([^\]\n]{0,300})\]/gi;
const MARKDOWN_LINK_RE = /\[([^\]\n]*)\]\(\s*<?([^)\s>]+)>?\s*\)/g;
const URL_RE = /<?\b(?:https?:\/\/|www\.)[^\s<>]+>?/gi;
const BARE_DOMAIN_RE =
  /\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:com|org|net|gov|edu|int|io|ca|co|uk|us|info|health|bio)(?:\/[^\s<>]*)?(?=[\s.,;:!?)"'\]]|$)/gi;
const BARE_DOMAIN_TEST = new RegExp(BARE_DOMAIN_RE.source, "i");

export function citationRemovedNote(count: number): string {
  return count === 1
    ? "One citation was removed because it could not be verified."
    : `${count} citations were removed because they could not be verified.`;
}

export const LINK_REMOVED_NOTE =
  "A web link was removed because it isn't from the app's verified source list.";

function parseIds(inner: string): string[] {
  return inner
    .split(/[\s,;|]+/)
    .map((x) =>
      x
        .trim()
        .toLowerCase()
        .replace(/^src\s*:\s*/, ""),
    )
    .filter(Boolean);
}

function stripLinks(text: string): { text: string; removed: number } {
  let removed = 0;
  let out = text.replace(MARKDOWN_LINK_RE, (_m, label: string, target: string) => {
    if (/^(?:https?:|www\.|mailto:|\/\/)/i.test(target) || BARE_DOMAIN_TEST.test(target)) {
      removed++;
      return label;
    }
    return _m;
  });
  out = out.replace(URL_RE, () => {
    removed++;
    return "";
  });
  out = out.replace(BARE_DOMAIN_RE, () => {
    removed++;
    return "";
  });
  return { text: out, removed };
}

function tidy(text: string): string {
  return text
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]+([.,;:!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Citation from the registry for an id, or null when unknown. */
export function citationFor(id: string): Citation | null {
  const s = getSource(id);
  return s ? { id: s.id, title: s.title, url: s.url } : null;
}

/**
 * Validates a model reply against the ids supplied for this request. See the
 * module comment for the exact rules.
 */
export function validateCitations(reply: string, allowedIds: readonly string[]): CitationValidation {
  const allowed = new Set(allowedIds.filter(isKnownSourceId));
  const links = stripLinks(reply);
  let removedCitations = 0;

  const withMarkers = links.text.replace(MARKER_RE, (_m, inner: string) => {
    const ids = parseIds(inner);
    if (ids.length === 0) {
      removedCitations++;
      return "";
    }
    const kept: string[] = [];
    for (const id of ids) {
      if (allowed.has(id)) {
        if (!kept.includes(id)) kept.push(id);
      } else {
        removedCitations++;
      }
    }
    return kept.map((id) => `[src:${id}]`).join("");
  });

  const order: string[] = [];
  for (const m of withMarkers.matchAll(/\[src:([a-z0-9-]+)\]/g)) if (!order.includes(m[1])) order.push(m[1]);
  const citations = order.map(citationFor).filter((c): c is Citation => !!c);

  const notes: string[] = [];
  if (removedCitations > 0) notes.push(citationRemovedNote(removedCitations));
  if (links.removed > 0) notes.push(LINK_REMOVED_NOTE);
  let text = tidy(withMarkers);
  if (notes.length) text = `${text}\n\n${notes.join(" ")}`;
  return { text, citations, removedCitations, removedLinks: links.removed };
}

/**
 * Keeps only well-formed citations whose id is in the registry, replacing
 * title and URL with the registry's own (so a tampered response or stored
 * message can never show an unverified link). Duplicates are dropped.
 */
export function normalizeCitations(raw: unknown): Citation[] {
  if (!Array.isArray(raw)) return [];
  const out: Citation[] = [];
  for (const item of raw) {
    const id = typeof (item as { id?: unknown })?.id === "string" ? (item as { id: string }).id : null;
    const c = id ? citationFor(id) : null;
    if (c && !out.some((x) => x.id === c.id)) out.push(c);
  }
  return out;
}

export type CitationSegment = { type: "text"; text: string } | { type: "cite"; n: number; id: string };

/**
 * Splits text into plain segments and numbered citation markers. Markers for
 * ids not in `citations` are dropped; numbers follow the order of `citations`.
 */
export function splitCitationMarkers(text: string, citations: readonly Citation[]): CitationSegment[] {
  const index = new Map(citations.map((c, i) => [c.id, i + 1]));
  const segments: CitationSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKER_RE)) {
    const start = m.index ?? 0;
    if (start > last) segments.push({ type: "text", text: text.slice(last, start) });
    for (const id of parseIds(m[1])) {
      const n = index.get(id);
      if (n && !segments.some((s, i) => i === segments.length - 1 && s.type === "cite" && s.id === id)) {
        segments.push({ type: "cite", n, id });
      }
    }
    last = start + m[0].length;
  }
  if (last < text.length) segments.push({ type: "text", text: text.slice(last) });
  return segments;
}

/** Removes every citation marker (for plain-text uses). */
export function stripCitationMarkers(text: string): string {
  return text
    .replace(MARKER_RE, "")
    .replace(/[ \t]+([.,;:!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ");
}
