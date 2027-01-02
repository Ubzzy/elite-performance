import { ExternalLink } from "lucide-react";

import { getSource, shortCitation } from "@/lib/research/sources";
import { cn } from "@/lib/utils";

export interface SourceListItem {
  id: string;
  title: string;
  url: string;
}

export interface SourceListProps {
  items: readonly SourceListItem[];
  /** Visible heading text. */
  heading?: string;
  /** Heading element; defaults to h4. */
  as?: "h3" | "h4" | "h5" | "p";
  /** Prefix for list item ids so superscript markers can link to them. */
  idPrefix?: string;
  className?: string;
}

/**
 * A numbered "Sources" list. Only ids found in the verified research registry
 * are rendered, and the link always comes from the registry, so this list can
 * never show an unverified URL.
 */
export function SourceList({
  items,
  heading = "Sources",
  as: Heading = "h4",
  idPrefix,
  className,
}: SourceListProps) {
  const sources = items.map((i) => getSource(i.id)).filter((s) => !!s);
  if (sources.length === 0) return null;
  return (
    <div className={cn("text-xs text-muted", className)}>
      <Heading className="mb-1 font-semibold text-foreground">{heading}</Heading>
      <ol className="flex list-decimal flex-col gap-1 pl-5 marker:text-subtle">
        {sources.map((s) => (
          <li key={s!.id} id={idPrefix ? `${idPrefix}-${s!.id}` : undefined}>
            <a
              href={s!.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-baseline gap-1 text-accent-ink underline-offset-2 hover:underline"
            >
              <span>
                {shortCitation(s!)}: {s!.title}
              </span>
              <ExternalLink className="size-3 shrink-0 self-center" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
