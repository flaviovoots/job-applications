import { getRandomBytes } from "expo-crypto";

import { buildApplication } from "../../../shared/testData.js";
import {
  dismissNotice,
  editApplication,
  type FieldConflict,
  type FormValues,
  moveToTrash,
  newApplication,
  takeOtherValue,
  toFormValues,
} from "./edits";

jest.mock("expo-crypto", () => ({ getRandomBytes: jest.fn() }));

const NOW = new Date("2026-12-20T09:00:00.000Z");
const AT = NOW.toISOString();

// A filled-in form for a new application: company and role, the rest empty
// or as the form starts.
const typed: FormValues = {
  company: "Globex",
  role: "Analyst",
  status: "saved",
  appliedDate: "",
  jobUrl: "",
  location: "",
  salaryRange: "",
  workMode: "",
  nextStep: "",
  jobDescription: "",
  coverLetter: "",
};

// Opened on the phone: Acme, Engineer, in Porto, saved since November.
const opened = buildApplication({
  id: "app-1",
  location: "Porto",
  jobDescription: "Duties:\n• Build things",
  statusHistory: [{ status: "saved", changedAt: "2026-11-01T12:00:00.000Z" }],
});

describe("toFormValues", () => {
  it('gives each field as text, an empty one as ""', () => {
    expect(toFormValues(opened)).toEqual({
      company: "Acme",
      role: "Engineer",
      status: "saved",
      appliedDate: "",
      jobUrl: "",
      location: "Porto",
      salaryRange: "",
      workMode: "",
      nextStep: "",
      jobDescription: "Duties:\n• Build things",
      coverLetter: "",
    });
  });
});

describe("newApplication", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    jest
      .mocked(getRandomBytes)
      .mockReturnValue(Uint8Array.from([0, 1, 10, 15, 16, 171, 205, 255]));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("gives one create with the checked fields, at the phone's time", () => {
    expect(
      newApplication(
        { ...typed, company: " Globex ", workMode: "hybrid" },
        NOW,
      ),
    ).toEqual({
      ok: true,
      ops: [
        {
          v: 1,
          type: "create",
          appId: "6b27991000010a0f10abcdff",
          occurredAt: AT,
          fields: {
            company: "Globex",
            role: "Analyst",
            status: "saved",
            appliedDate: null,
            jobUrl: null,
            location: null,
            salaryRange: null,
            workMode: "hybrid",
            nextStep: null,
            jobDescription: null,
            coverLetter: null,
          },
        },
      ],
    });
  });

  it("gives the field messages and no operation when a field is bad", () => {
    expect(
      newApplication({ ...typed, company: " ", jobUrl: "globex.example" }, NOW),
    ).toEqual({
      ok: false,
      errors: {
        company: "Required",
        jobUrl: "Must start with http:// or https://",
      },
    });
  });
});

describe("editApplication", () => {
  it("queues nothing when no checked value changed", () => {
    // Spaces added at the ends are trimmed away.
    expect(
      editApplication(
        opened,
        { ...toFormValues(opened), location: "Porto ", role: " Engineer" },
        NOW,
      ),
    ).toEqual({ ok: true, ops: [] });
  });

  it("gives a set per changed field, from the value the form opened with", () => {
    // A sync may have brought another location since the form opened: the
    // server then records a conflict instead of overwriting it unseen.
    expect(
      editApplication(
        opened,
        {
          ...toFormValues(opened),
          location: "Lisbon",
          appliedDate: "2026-12-19",
          jobDescription: "",
        },
        NOW,
      ),
    ).toEqual({
      ok: true,
      ops: [
        {
          v: 1,
          type: "set",
          appId: "app-1",
          occurredAt: AT,
          field: "appliedDate",
          from: null,
          to: "2026-12-19",
        },
        {
          v: 1,
          type: "set",
          appId: "app-1",
          occurredAt: AT,
          field: "location",
          from: "Porto",
          to: "Lisbon",
        },
        {
          v: 1,
          type: "set",
          appId: "app-1",
          occurredAt: AT,
          field: "jobDescription",
          from: "Duties:\n• Build things",
          to: null,
        },
      ],
    });
  });

  it("queues nothing when one field is bad, and gives its message", () => {
    expect(
      editApplication(
        opened,
        {
          ...toFormValues(opened),
          location: "Lisbon",
          appliedDate: "2026-12-22",
        },
        NOW,
      ),
    ).toEqual({ ok: false, errors: { appliedDate: "Can't be in the future" } });
  });

  it("gives a status change at the phone's time", () => {
    expect(
      editApplication(
        opened,
        { ...toFormValues(opened), status: "applied" },
        NOW,
      ),
    ).toEqual({
      ok: true,
      ops: [
        {
          v: 1,
          type: "status",
          appId: "app-1",
          occurredAt: AT,
          to: "applied",
        },
      ],
    });
  });

  // Otherwise the change would go before the newest entry, and the status
  // shown would stay the old one.
  it("stamps a status a millisecond after the newest entry when the phone's clock is behind it", () => {
    const fromWeb = buildApplication({
      id: "app-1",
      status: "interviewing",
      statusHistory: [
        { status: "saved", changedAt: "2026-11-01T12:00:00.000Z" },
        { status: "interviewing", changedAt: "2026-12-20T09:00:05.000Z" },
      ],
    });

    const edit = editApplication(
      fromWeb,
      { ...toFormValues(fromWeb), status: "offer" },
      NOW,
    );

    expect(edit).toMatchObject({
      ok: true,
      ops: [{ type: "status", occurredAt: "2026-12-20T09:00:05.001Z" }],
    });
  });
});

describe("takeOtherValue", () => {
  it("gives a set to the other value, from the one shown, and drops the conflict", () => {
    const conflict: FieldConflict = {
      id: "conflict-1",
      field: "location",
      kept: "Porto",
      other: "Lisbon",
      at: "2026-12-19T12:00:00.000Z",
    };

    expect(takeOtherValue(opened, conflict, NOW)).toEqual([
      {
        v: 1,
        type: "set",
        appId: "app-1",
        occurredAt: AT,
        field: "location",
        from: "Porto",
        to: "Lisbon",
      },
      {
        v: 1,
        type: "dismissConflict",
        appId: "app-1",
        occurredAt: AT,
        conflictId: "conflict-1",
      },
    ]);
  });

  it("clears the field when the other value is empty", () => {
    const conflict: FieldConflict = {
      id: "conflict-2",
      field: "location",
      kept: "Porto",
      other: null,
      at: "2026-12-19T12:00:00.000Z",
    };

    expect(takeOtherValue(opened, conflict, NOW)[0]).toMatchObject({
      field: "location",
      from: "Porto",
      to: null,
    });
  });
});

describe("dismissNotice", () => {
  it("drops the conflict and changes no field", () => {
    const conflict: FieldConflict = {
      id: "conflict-1",
      field: "location",
      kept: "Porto",
      other: "Lisbon",
      at: "2026-12-19T12:00:00.000Z",
    };

    expect(dismissNotice(opened, conflict, NOW)).toEqual([
      {
        v: 1,
        type: "dismissConflict",
        appId: "app-1",
        occurredAt: AT,
        conflictId: "conflict-1",
      },
    ]);
  });
});

describe("moveToTrash", () => {
  it("gives one trash at the phone's time", () => {
    expect(moveToTrash(opened, NOW)).toEqual([
      { v: 1, type: "trash", appId: "app-1", occurredAt: AT },
    ]);
  });
});
