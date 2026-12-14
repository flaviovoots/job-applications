import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import type { TrashedDetail } from "../../../shared/api.js";
import { ApiError, apiFetch } from "../api";
import ApplicationFields from "../components/ApplicationFields";
import Timeline from "../components/Timeline";
import { purgeMessage } from "../../../shared/confirmText.js";
import { localDay } from "../../../shared/dates.js";
import NotFoundPage from "./NotFoundPage";

const button = "rounded border border-gray-300 px-3 py-1 disabled:opacity-50";

// Read-only: enough to choose between Restore and Delete forever, so no
// notes, Edit link or quick status.
function TrashedApplication({ application }: { application: TrashedDetail }) {
  const { id } = application;
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // After either action the application has left Trash. ['trash', id] goes
  // first: invalidating ['trash'] also matches it, and loading it again
  // would give a 404 now.
  function leftTrash() {
    queryClient.removeQueries({ queryKey: ["trash", id] });
    void queryClient.invalidateQueries({ queryKey: ["trash"] });
    void queryClient.invalidateQueries({ queryKey: ["applications"] });
  }

  const restore = useMutation({
    mutationFn: () =>
      apiFetch<void>(`/api/trash/${id}/restore`, { method: "POST" }),
    onSuccess: () => {
      leftTrash();
      void queryClient.invalidateQueries({ queryKey: ["application", id] });
      void navigate(`/applications/${id}`);
    },
  });
  const purge = useMutation({
    mutationFn: () => apiFetch<void>(`/api/trash/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      leftTrash();
      void navigate("/trash");
    },
  });
  const pending = restore.isPending || purge.isPending;
  const error = restore.error ?? purge.error;

  // Each clears the other's failure, as on a Trash row.
  function onRestore() {
    purge.reset();
    restore.mutate();
  }

  function onPurge() {
    if (!window.confirm(purgeMessage(application))) return;
    restore.reset();
    purge.mutate();
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold wrap-anywhere">
          {application.company}
        </h1>
        <p className="text-gray-700 wrap-anywhere">{application.role}</p>
        <p className="mt-1 text-sm text-gray-600">
          In Trash since {localDay(application.deletedAt)}.
        </p>
      </div>
      <ApplicationFields application={application} />
      <Timeline history={application.statusHistory} />
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={onRestore}
          disabled={pending}
          className={button}
        >
          Restore
        </button>
        <button
          type="button"
          onClick={onPurge}
          disabled={pending}
          className={button}
        >
          Delete forever
        </button>
        {error && (
          <p role="alert" className="text-red-700">
            {error.message}
          </p>
        )}
      </div>
    </div>
  );
}

export default function TrashDetailPage() {
  const { id } = useParams() as { id: string };
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ["trash", id],
    queryFn: () => apiFetch<TrashedDetail>(`/api/trash/${id}`),
  });

  // Data first, as on the detail page: a failed refetch keeps the page.
  if (data) return <TrashedApplication application={data} />;
  if (error instanceof ApiError && error.status === 404) {
    return <NotFoundPage />;
  }
  if (error) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert">{error.message}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className={button}
        >
          Try again
        </button>
      </div>
    );
  }
  return <p>Loading…</p>;
}
