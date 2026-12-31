/**
 * The app's shared sizing, spacing and type, as Tailwind class strings.
 *
 * Use these in place of retyping the classes, so a size changes in one place.
 * Each value is a complete class list: Tailwind finds the classes by reading
 * this file, so never build one up from parts (`gap-${n}`).
 *
 * To add to one, keep it first and write only the extra classes after it:
 *   className={`${UI_TEXT.caption} mt-0.5`}
 * To override part of one, go through `cn()` so the later class wins.
 *
 * Colours that mean a status live in `lib/ui/tone`, not here.
 */

/** Type roles. Sizes: 14px body, 12px secondary, 11px caption, 10px micro. */
export const UI_TEXT = {
  body: "text-sm text-foreground",
  bodyMuted: "text-sm text-muted-foreground",
  bodyStrong: "text-sm font-medium text-foreground",
  emphasis: "text-sm font-semibold text-foreground",
  /** A number in a summary or detail list. */
  figure: "text-sm tabular-nums text-foreground",
  meta: "text-xs text-muted-foreground",
  label: "text-xs font-medium text-foreground",
  labelMuted: "text-xs font-medium text-muted-foreground",
  number: "text-xs tabular-nums text-foreground",
  numberMuted: "text-xs tabular-nums text-muted-foreground",
  caption: "text-xs text-muted-foreground",
  micro: "text-xs text-muted-foreground",
  error: "text-xs text-destructive",
  errorCaption: "text-xs text-destructive",
} as const;

/** Vertical stacks, tightest first. */
export const UI_STACK = {
  /** A value over its caption. */
  xxs: "flex flex-col gap-0.5",
  xs: "flex flex-col gap-1",
  /** A label over its field or value. */
  field: "flex flex-col gap-1.5",
  sm: "flex flex-col gap-2",
  md: "flex flex-col gap-3",
  /** The parts of one card. */
  card: "flex flex-col gap-4",
  /** The cards of one tab or page. */
  page: "flex flex-col gap-5",
} as const;

/** Horizontal rows. */
export const UI_ROW = {
  tight: "flex items-center gap-1",
  icon: "flex items-center gap-1.5",
  default: "flex items-center gap-2",
  /** Buttons that may wrap. */
  actions: "flex flex-wrap items-center gap-2",
  between: "flex items-center justify-between",
  split: "flex items-center justify-between gap-4",
  /** Cancel and confirm. */
  footer: "flex justify-end gap-2",
  divider: "divide-border/40",
} as const;

export const UI_GRID = {
  pair: "grid grid-cols-2 gap-2",
  form: "grid grid-cols-2 gap-3",
} as const;

export const UI_ICON = {
  xs: "size-3",
  sm: "size-3.5",
  md: "size-4",
  mdMuted: "size-4 text-muted-foreground",
  smMuted: "size-3.5 text-muted-foreground",
  /** Beside the first line of wrapping text. */
  lead: "size-3.5 mt-0.5 shrink-0",
} as const;

/** Dialog widths, for `DialogContent`. */
export const UI_DIALOG = {
  md: "max-w-md!",
  lg: "max-w-lg!",
  /** Full width on a phone, wider from `sm:`. */
  xl: "sm:max-w-xl!",
  /** A tall form: the body scrolls, the header and footer stay put. */
  scrolling: "sm:max-w-md! flex! max-h-[85vh] flex-col! overflow-hidden",
  scrollingLg: "sm:max-w-lg! flex! max-h-[85vh] flex-col! overflow-hidden",
  scrollingXl: "sm:max-w-xl! flex! max-h-[85vh] flex-col! overflow-hidden",
  /** The part of a scrolling dialog between its header and footer. */
  scrollBody: "min-h-0 flex-1 overflow-y-auto custom-scroll",
} as const;

export const UI_TABLE = {
  headerRow: "hover:bg-transparent border-none!",
  head: "h-10 px-3 text-xs font-medium text-muted-foreground",
  headCompact: "h-9 px-3 text-xs font-medium text-muted-foreground",
  body: "divide-y divide-border/20",
  cell: "px-3 py-3",
  cellCompact: "px-3 py-2.5",
} as const;

/** Flat blocks that group related figures or notes inside a dialog or sheet. */
export const UI_PANEL = {
  summary: "rounded-sm bg-muted/40 px-3 py-2.5",
  note: "flex items-start gap-2 rounded-sm bg-muted/40 px-3 py-2 text-xs text-muted-foreground",
} as const;

export const UI_FEEDBACK = {
  errorBanner:
    "flex items-start gap-2 rounded-sm bg-destructive/10 px-3 py-2 text-xs text-destructive",
} as const;
