import { Fragment } from "react";

export interface HighlightSegment {
  text: string;
  mark: boolean;
}

export function splitHighlight(fragment: string): HighlightSegment[] {
  const parts = fragment.split(/(<mark>|<\/mark>)/g);
  const segments: HighlightSegment[] = [];
  let mark = false;
  for (const part of parts) {
    if (part === "<mark>") {
      mark = true;
      continue;
    }
    if (part === "</mark>") {
      mark = false;
      continue;
    }
    if (part) segments.push({ text: part, mark });
  }
  return segments;
}

export function normalizeFragment(fragment: string): string {
  return fragment.trim().replace(/^[…\s]+|[…\s]+$/g, "");
}

export function HighlightedText({ fragment }: { fragment: string }) {
  return splitHighlight(fragment).map((s, i) =>
    s.mark ? (
      <mark
        key={i}
        className="box-decoration-clone rounded-sm bg-amber-200/70 px-0.5 text-inherit"
      >
        {s.text}
      </mark>
    ) : (
      <Fragment key={i}>{s.text}</Fragment>
    ),
  );
}
