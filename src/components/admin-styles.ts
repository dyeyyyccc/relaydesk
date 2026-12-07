/**
 * Class names for the inbox's admin pages. A plain module, not "use client", so server pages
 * get the strings themselves rather than client references.
 */

/** The column every admin page sits in. */
export const pageClass = "mx-auto max-w-[65rem] px-6 py-10 lg:px-10 lg:py-12";

/** A row in a flush Section's list; put rows in a `divide-y divide-line` list. */
export const rowClass = "flex items-center gap-4 px-5 py-3.5";
/** The padded part of a flush Section that holds a form or a note. */
export const cardPadClass = "p-5";

export const inputClass =
  "w-full rounded-lg border border-line bg-card px-3 py-2.5 text-sm outline-none transition-[border-color,box-shadow] focus:border-forest focus:ring-[3px] focus:ring-forest/10";
export const labelClass = "mb-1.5 block text-muted";
export const primaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-forest px-4 py-2.5 text-sm font-medium leading-none text-paper transition hover:bg-forest-2 active:scale-[0.98] disabled:opacity-50";
export const secondaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-card px-4 py-2.5 text-sm font-medium leading-none shadow-[inset_0_0_0_1px_var(--line)] transition hover:bg-paper active:scale-[0.98] disabled:opacity-50";
/** A small status tag: Live, ElevenLabs, Browser voice. `on` is the forest-tinted one. */
export function badgeClass(on: boolean) {
  return on
    ? "rounded-md bg-forest-soft px-2 py-1 text-xs font-medium leading-none text-forest"
    : "rounded-md bg-panel px-2 py-1 text-xs font-medium leading-none text-muted";
}
