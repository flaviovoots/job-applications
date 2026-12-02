import type { Status } from "../../../shared/fields.js";

// Each status's badge colors. Every class string is written out in full, so
// Tailwind's scan of the source finds it; a status missing here fails the
// type check.
export const STATUS_BADGES: Record<Status, string> = {
  saved: "bg-slate-100 text-slate-800",
  applied: "bg-blue-100 text-blue-800",
  interviewing: "bg-amber-100 text-amber-900",
  offer: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
  withdrawn: "bg-zinc-200 text-zinc-700",
  no_response: "bg-purple-100 text-purple-800",
};
