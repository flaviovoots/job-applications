import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { ApplicationSummary, TrashSummary } from "../../../shared/api.js";
import { WORK_MODE_LABELS } from "../../../shared/fields.js";
import { apiFetch } from "../api";
import StatusBadge from "../components/StatusBadge";
import { purgeMessage } from "../lib/confirmText";
import { displayDay, localDay } from "../lib/dates";
import { sortApplications } from "../lib/listView";

// Shown from Tailwind's sm breakpoint up; below it, company, role and status
// fit a phone without sideways scrolling.
const wide = "hidden sm:table-cell";

// The row's one link. Its ::after box covers the row (the <tr> is relative),
// so a tap anywhere on the row opens the detail page and Tab stops once per
// row. The focus ring is drawn on that box, around the whole row.
const rowLink =
  "after:absolute after:inset-0 after:outline-blue-600 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2";

function Table({ list }: { list: ApplicationSummary[] }) {
  return (
    <table className="w-full text-left text-sm wrap-anywhere">
      <thead className="border-b border-gray-300">
        <tr>
          <th className="py-2 pr-3">Company</th>
          <th className="py-2 pr-3">Role</th>
          <th className="py-2 pr-3">Status</th>
          <th className={`${wide} py-2 pr-3`}>Location</th>
          <th className={`${wide} py-2 pr-3`}>Applied</th>
          <th className={`${wide} py-2`}>Work mode</th>
        </tr>
      </thead>
      <tbody>
        {sortApplications(list).map((row) => (
          <tr
            key={row.id}
            className="relative border-b border-gray-200 hover:bg-gray-50"
          >
            <td className="py-2 pr-3 font-medium">
              <Link to={`/applications/${row.id}`} className={rowLink}>
                {row.company}
              </Link>
            </td>
            <td className="py-2 pr-3">{row.role}</td>
            <td className="py-2 pr-3">
              <StatusBadge status={row.status} />
            </td>
            <td className={`${wide} py-2 pr-3`}>{row.location}</td>
            <td className={`${wide} py-2 pr-3`}>
              {row.appliedDate && displayDay(row.appliedDate)}
            </td>
            <td className={`${wide} py-2`}>
              {row.workMode && WORK_MODE_LABELS[row.workMode]}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// The buttons are relative, so they sit above the link's stretched box and
// take their own taps.
const rowButton =
  "relative rounded border border-gray-300 px-2 py-1 whitespace-nowrap disabled:opacity-50";

function TrashRow({ row }: { row: TrashSummary }) {
  const queryClient = useQueryClient();

  // Both stay on /trash; the row goes once ['trash'] loads again.
  function onSuccess() {
    void queryClient.invalidateQueries({ queryKey: ["trash"] });
    void queryClient.invalidateQueries({ queryKey: ["applications"] });
  }

  const restore = useMutation({
    mutationFn: () =>
      apiFetch<void>(`/api/trash/${row.id}/restore`, { method: "POST" }),
    onSuccess,
  });
  const purge = useMutation({
    mutationFn: () =>
      apiFetch<void>(`/api/trash/${row.id}`, { method: "DELETE" }),
    onSuccess,
  });
  const pending = restore.isPending || purge.isPending;
  const error = restore.error ?? purge.error;

  // Each clears the other's failure, so the row shows the latest one.
  function onRestore() {
    purge.reset();
    restore.mutate();
  }

  function onPurge() {
    if (!window.confirm(purgeMessage(row))) return;
    restore.reset();
    purge.mutate();
  }

  return (
    <tr className="relative border-b border-gray-200 hover:bg-gray-50">
      <td className="py-2 pr-3 font-medium">
        <Link to={`/trash/${row.id}`} className={rowLink}>
          {row.company}
        </Link>
      </td>
      <td className="py-2 pr-3">{row.role}</td>
      <td className="py-2 pr-3">
        <StatusBadge status={row.status} />
      </td>
      <td className={`${wide} py-2 pr-3`}>{localDay(row.deletedAt)}</td>
      <td className="py-2">
        {/* Stacked on a phone, side by side from sm up. */}
        <div className="flex flex-col items-start gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onRestore}
            disabled={pending}
            className={rowButton}
          >
            Restore
          </button>
          <button
            type="button"
            onClick={onPurge}
            disabled={pending}
            className={rowButton}
          >
            Delete forever
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-1 text-red-700">
            {error.message}
          </p>
        )}
      </td>
    </tr>
  );
}

// Rows in the order the server sends them: newest deletedAt first.
function TrashTable({ list }: { list: TrashSummary[] }) {
  return (
    <table className="w-full text-left text-sm wrap-anywhere">
      <thead className="border-b border-gray-300">
        <tr>
          <th className="py-2 pr-3">Company</th>
          <th className="py-2 pr-3">Role</th>
          <th className="py-2 pr-3">Status</th>
          <th className={`${wide} py-2 pr-3`}>Deleted</th>
          <th className="py-2">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {list.map((row) => (
          <TrashRow key={row.id} row={row} />
        ))}
      </tbody>
    </table>
  );
}

// What goes under the heading: the table once rows have loaded, the empty
// text when there are none, or the loading or failure state.
function ListBody<T>({
  query,
  empty,
  table,
}: {
  query: UseQueryResult<T[]>;
  empty: string;
  table: (list: T[]) => ReactNode;
}) {
  const { data, error, refetch, isFetching } = query;

  // Data first, as in App: a failed refetch keeps the rows on screen.
  if (data) return data.length > 0 ? table(data) : <p>{empty}</p>;
  if (error) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert">{error.message}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="rounded border border-gray-300 px-3 py-1 disabled:opacity-50"
        >
          Try again
        </button>
      </div>
    );
  }
  return <p>Loading…</p>;
}

function ActiveList() {
  const query = useQuery({
    queryKey: ["applications"],
    queryFn: () => apiFetch<ApplicationSummary[]>("/api/applications"),
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Applications</h1>
        <Link
          to="/applications/new"
          className="rounded bg-gray-900 px-3 py-1 text-sm text-white"
        >
          New application
        </Link>
      </div>
      <ListBody
        query={query}
        empty="No job applications yet. Add one to get started."
        table={(list) => <Table list={list} />}
      />
    </div>
  );
}

function TrashList() {
  const query = useQuery({
    queryKey: ["trash"],
    queryFn: () => apiFetch<TrashSummary[]>("/api/trash"),
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Trash</h1>
      <ListBody
        query={query}
        empty="Trash is empty."
        table={(list) => <TrashTable list={list} />}
      />
    </div>
  );
}

export default function ListPage({
  mode = "active",
}: {
  mode?: "active" | "trash";
}) {
  return mode === "trash" ? <TrashList /> : <ActiveList />;
}
