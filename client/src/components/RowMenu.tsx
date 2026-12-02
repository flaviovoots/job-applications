import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef } from "react";
import { useNavigate } from "react-router";
import type { ApplicationSummary } from "../../../shared/api.js";
import { apiFetch } from "../api";

const item =
  "w-full rounded px-3 py-1 text-left whitespace-nowrap hover:bg-gray-100 disabled:opacity-50";

// A desktop shortcut to a list row's actions, opened by a right-click or
// Shift+F10 on the row's link. It is a popover="auto", which the browser
// closes on Escape and on a click outside, and a plain list of buttons,
// without role="menu", which would need arrow-key handling. x and y are
// where it opens, in window coordinates.
export default function RowMenu({
  row,
  x,
  y,
  onClose,
}: {
  row: ApplicationSummary;
  x: number;
  y: number;
  onClose: () => void;
}) {
  const { id } = row;
  const menuRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // As on the detail page, with no confirmation, but the page stays on the
  // list, which loads again without the row.
  const trash = useMutation({
    mutationFn: () =>
      apiFetch<void>(`/api/applications/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["application", id] });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["trash"] });
      onClose();
    },
  });

  // Before the first paint: show it, move it back inside the window if it
  // runs past the right or bottom edge, then focus View, which can take
  // focus only once the menu shows.
  useLayoutEffect(() => {
    const menu = menuRef.current!;
    menu.showPopover();
    const { width, height } = menu.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    menu.style.left = `${Math.max(0, Math.min(x, clientWidth - width))}px`;
    menu.style.top = `${Math.max(0, Math.min(y, clientHeight - height))}px`;
    viewRef.current!.focus();
  }, [x, y]);

  return (
    // A popover's default style centers it, so inset and margin are reset
    // and the effect sets left and top.
    <div
      ref={menuRef}
      popover="auto"
      onToggle={(e) => {
        if (e.newState === "closed") onClose();
      }}
      className="inset-auto m-0 rounded border border-gray-300 bg-white p-1 text-sm shadow-lg"
    >
      <ul aria-label={`Actions for ${row.company}`}>
        <li>
          <button
            ref={viewRef}
            type="button"
            onClick={() => void navigate(`/applications/${id}`)}
            className={item}
          >
            View
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={() => void navigate(`/applications/${id}/edit`)}
            className={item}
          >
            Edit
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={() => void navigate(`/applications/${id}#notes`)}
            className={item}
          >
            Notes
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={() => trash.mutate()}
            disabled={trash.isPending}
            className={item}
          >
            Move to Trash
          </button>
        </li>
      </ul>
      {trash.error && (
        <p role="alert" className="max-w-56 px-3 py-1 text-red-700">
          {trash.error.message}
        </p>
      )}
    </div>
  );
}
