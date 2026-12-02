import type { ApplicationSummary } from "../../../shared/api.js";
import {
  CLOSED_STATUSES,
  OPEN_STATUSES,
  STATUSES,
  type Status,
} from "../../../shared/fields.js";

// Lower case with accents stripped, so "São" and "sao" compare equal.
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// The rows whose company, role or location holds q, ignoring case and
// accents, in the given order. An empty needle is in every string, so a
// blank q keeps every row.
export function searchApplications(
  list: readonly ApplicationSummary[],
  q: string,
): ApplicationSummary[] {
  const needle = normalizeText(q.trim());
  return list.filter((row) =>
    [row.company, row.role, row.location].some(
      (value) => value !== null && normalizeText(value).includes(needle),
    ),
  );
}

// Every status, the open ones (saved, applied, interviewing), the closed ones
// (offer, rejected, withdrawn, no response) or one status.
export type StatusFilter = "all" | "open" | "closed" | Status;

function matchesFilter(status: Status, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "open") return OPEN_STATUSES.includes(status);
  if (filter === "closed") return CLOSED_STATUSES.includes(status);
  return status === filter;
}

// The rows whose status the filter takes, in the given order.
export function filterApplications(
  list: readonly ApplicationSummary[],
  filter: StatusFilter,
): ApplicationSummary[] {
  return list.filter((row) => matchesFilter(row.status, filter));
}

// The sortable columns, and which way. asc is A to Z for company and role,
// the enum order for status and oldest first for applied date; desc is the
// reverse.
const SORT_KEYS = ["company", "role", "status", "appliedDate"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
const SORT_DIRS = ["asc", "desc"] as const;
export type SortDir = (typeof SORT_DIRS)[number];
export interface Sort {
  key: SortKey;
  dir: SortDir;
}

// Text order ignoring case and accents. The locale is fixed, so the order
// doesn't depend on the machine's.
export function compareText(a: string, b: string): number {
  return a.localeCompare(b, "en", { sensitivity: "base" });
}

// Oldest first for two strings that sort as text: YYYY-MM-DD dates and the
// server's ISO timestamps.
function oldestFirst(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// a before b in key's asc order. Two empty applied dates tie; one empty
// date never gets here (see sortApplications).
function ascending(
  key: SortKey,
  a: ApplicationSummary,
  b: ApplicationSummary,
): number {
  switch (key) {
    case "company":
      return compareText(a.company, b.company);
    case "role":
      return compareText(a.role, b.role);
    case "status":
      return STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status);
    case "appliedDate":
      return oldestFirst(a.appliedDate ?? "", b.appliedDate ?? "");
  }
}

// The default order (no sort) is applied date, newest first: no applied date
// first (still to apply), then the newest.
const DEFAULT_SORT: Sort = { key: "appliedDate", dir: "desc" };

// Rows with no applied date stay at the top in both directions when sorting
// by applied date, and ties go by created date, newest first, in both
// directions.
export function sortApplications(
  list: readonly ApplicationSummary[],
  sort: Sort | null = null,
): ApplicationSummary[] {
  const { key, dir } = sort ?? DEFAULT_SORT;
  const sign = dir === "asc" ? 1 : -1;
  return list.toSorted((a, b) => {
    if (key === "appliedDate" && a.appliedDate !== b.appliedDate) {
      if (a.appliedDate === null) return -1;
      if (b.appliedDate === null) return 1;
    }
    return sign * ascending(key, a, b) || oldestFirst(b.createdAt, a.createdAt);
  });
}

// The list's search, filter and sort, as the URL query holds them:
// ?q=&status=&sort=&dir=.
export interface ListQuery {
  q: string;
  status: StatusFilter;
  sort: Sort | null;
}

const FILTERS: readonly StatusFilter[] = ["all", "open", "closed", ...STATUSES];

function isOneOf<T extends string>(
  values: readonly T[],
  value: string | null,
): value is T {
  return value !== null && (values as readonly string[]).includes(value);
}

// A header's first click: newest first for applied date, A to Z otherwise.
function firstDir(key: SortKey): SortDir {
  return key === "appliedDate" ? "desc" : "asc";
}

// Each missing or invalid value falls back to its default: no search, every
// status, the default order, and a sort's first-click direction.
export function readListQuery(params: URLSearchParams): ListQuery {
  const status = params.get("status");
  const key = params.get("sort");
  const dir = params.get("dir");
  return {
    q: params.get("q") ?? "",
    status: isOneOf(FILTERS, status) ? status : "all",
    sort: isOneOf(SORT_KEYS, key)
      ? { key, dir: isOneOf(SORT_DIRS, dir) ? dir : firstDir(key) }
      : null,
  };
}

// The URL query for a list query, without the defaults, so the plain list
// stays at /.
export function listSearch({ q, status, sort }: ListQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (q !== "") params.set("q", q);
  if (status !== "all") params.set("status", status);
  if (sort) {
    params.set("sort", sort.key);
    params.set("dir", sort.dir);
  }
  return params;
}

// A click on key's header: the sorted column reverses, and any other column
// starts at its first-click direction.
export function toggleSort(sort: Sort | null, key: SortKey): Sort {
  if (sort?.key === key) {
    return { key, dir: sort.dir === "asc" ? "desc" : "asc" };
  }
  return { key, dir: firstDir(key) };
}
