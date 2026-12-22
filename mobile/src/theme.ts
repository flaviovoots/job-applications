import type { Status } from "../../shared/fields.js";

// The screens' spacing and colors, in one place.

export const SPACING = {
  small: 8,
  medium: 16,
  large: 24,
} as const;

export const TEXT_COLORS = {
  normal: "#111827",
  muted: "#4b5563",
  link: "#1d4ed8",
  error: "#b91c1c",
} as const;

// White, as on the web: on the navigation's default gray, the Saved badge
// would hardly show.
export const BACKGROUND = "#ffffff";
export const BORDER = "#d1d5db";

// A conflict's notice, amber like nothing else on the page.
export const NOTICE_COLORS = {
  backgroundColor: "#fffbeb",
  borderColor: "#fcd34d",
} as const;

// Each status's badge colors: the hex values of the web's Tailwind colors in
// client/src/lib/badges.ts. A status missing here fails the type check.
export const STATUS_BADGES: Record<
  Status,
  { color: string; backgroundColor: string }
> = {
  saved: { color: "#1d293d", backgroundColor: "#f1f5f9" },
  applied: { color: "#193cb8", backgroundColor: "#dbeafe" },
  interviewing: { color: "#7b3306", backgroundColor: "#fef3c6" },
  offer: { color: "#016630", backgroundColor: "#dcfce7" },
  rejected: { color: "#9f0712", backgroundColor: "#ffe2e2" },
  withdrawn: { color: "#3f3f46", backgroundColor: "#e4e4e7" },
  no_response: { color: "#6e11b0", backgroundColor: "#f3e8ff" },
};
