import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ChangeEvent, type FormEvent } from "react";
import type {
  ApplicationDetail,
  ApplicationInput,
} from "../../../shared/api.js";
import {
  STATUSES,
  STATUS_LABELS,
  type Status,
} from "../../../shared/fields.js";
import { ApiError, apiFetch } from "../api";
import { nextAppliedDate } from "../../../shared/appliedDateRule.js";
import { todayLocal } from "../../../shared/dates.js";

type StatusChange = Partial<Pick<ApplicationInput, "status" | "appliedDate">>;

// What the two controls hold; "" is no date.
type Choice = { status: Status; appliedDate: string };

function differ(a: Choice, b: Choice): boolean {
  return a.status !== b.status || a.appliedDate !== b.appliedDate;
}

const controlClass = "rounded border border-gray-300 px-2 py-1";

// The detail page's status select and applied date, saved on their own. A
// change to the two stored values starts it again, and any other change, such
// as a new note, leaves a choice not yet saved alone.
export default function QuickStatus({
  application,
}: {
  application: ApplicationDetail;
}) {
  const stored: Choice = {
    status: application.status,
    appliedDate: application.appliedDate ?? "",
  };
  const [choice, setChoice] = useState(stored);
  const [lastStored, setLastStored] = useState(stored);
  // The choice last sent, until the stored values change.
  const [sent, setSent] = useState<Choice | null>(null);
  const queryClient = useQueryClient();

  if (differ(stored, lastStored)) {
    setLastStored(stored);
    setSent(null);
    // A choice made while a save was out is newer than the save that just
    // landed, so it stays, to be saved next.
    if (sent === null || !differ(choice, sent)) setChoice(stored);
  }

  // A failed save keeps the chosen values; the user saves again.
  const save = useMutation({
    mutationFn: (change: StatusChange) =>
      apiFetch<ApplicationDetail>(`/api/applications/${application.id}`, {
        method: "PATCH",
        body: change,
      }),
    // The save stays pending until the page shows it: a second one would
    // compare its choice with the old values.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      return queryClient.invalidateQueries({
        queryKey: ["application", application.id],
      });
    },
  });

  // Only what differs from the stored values goes in the PATCH.
  const change: StatusChange = {};
  if (choice.status !== stored.status) change.status = choice.status;
  if (choice.appliedDate !== stored.appliedDate) {
    change.appliedDate = choice.appliedDate;
  }
  const changed = differ(choice, stored);

  // An error is about the choice sent, so it goes with it.
  const error = sent && save.error;
  const fieldMessages = error instanceof ApiError ? error.fields : undefined;
  const otherError = error && !fieldMessages ? error.message : null;

  // The applied date rule, as in the create form.
  function onStatusChange(e: ChangeEvent<HTMLSelectElement>) {
    const status = e.target.value as Status;
    const today = todayLocal();
    setChoice((current) => ({
      status,
      appliedDate: nextAppliedDate(status, current.appliedDate, today),
    }));
  }

  function onDateChange(e: ChangeEvent<HTMLInputElement>) {
    const appliedDate = e.target.value;
    setChoice((current) => ({ ...current, appliedDate }));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!changed || save.isPending) return;
    setSent(choice);
    save.mutate(change);
  }

  // A field message is its control's description.
  function describedBy(name: "status" | "appliedDate", id: string) {
    const message = fieldMessages?.[name];
    return {
      "aria-invalid": message ? true : undefined,
      "aria-describedby": message ? `${id}-error` : undefined,
    };
  }

  function message(name: "status" | "appliedDate", id: string) {
    const text = fieldMessages?.[name];
    return (
      text && (
        <p id={`${id}-error`} className="text-sm text-red-700">
          {text}
        </p>
      )
    );
  }

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="flex flex-wrap items-start gap-4"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="quick-status" className="font-medium">
          Status
        </label>
        <select
          id="quick-status"
          value={choice.status}
          onChange={onStatusChange}
          className={controlClass}
          {...describedBy("status", "quick-status")}
        >
          {STATUSES.map((option) => (
            <option key={option} value={option}>
              {STATUS_LABELS[option]}
            </option>
          ))}
        </select>
        {message("status", "quick-status")}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="quick-applied-date" className="font-medium">
          Applied date
        </label>
        <input
          id="quick-applied-date"
          type="date"
          value={choice.appliedDate}
          onChange={onDateChange}
          className={controlClass}
          {...describedBy("appliedDate", "quick-applied-date")}
        />
        {message("appliedDate", "quick-applied-date")}
      </div>
      <div className="flex flex-wrap items-center gap-4 self-end">
        <button
          type="submit"
          disabled={!changed || save.isPending}
          className="rounded bg-gray-900 px-4 py-1 text-white disabled:opacity-50"
        >
          Save status
        </button>
        {otherError && (
          <p role="alert" className="text-red-700">
            {otherError}
          </p>
        )}
      </div>
    </form>
  );
}
