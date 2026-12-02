import { describe, expect, it } from "vitest";
import { buildSummary } from "../test/responses";
import { STATUSES } from "../../../shared/fields.js";
import {
  filterApplications,
  listSearch,
  readListQuery,
  searchApplications,
  sortApplications,
  toggleSort,
} from "./listView";

const ids = (list: { id: string }[]) => list.map((row) => row.id);

describe("searchApplications", () => {
  const list = [
    buildSummary({ id: "sp", company: "São Paulo Tech", location: "Lisbon" }),
    buildSummary({ id: "acme", company: "Acme", role: "Designer" }),
    buildSummary({
      id: "globex",
      company: "Globex",
      role: "Analyst",
      location: "Porto",
    }),
  ];

  it("ignores accents: sao finds São", () => {
    expect(ids(searchApplications(list, "sao"))).toEqual(["sp"]);
  });

  it("ignores case: ACME finds Acme", () => {
    expect(ids(searchApplications(list, "ACME"))).toEqual(["acme"]);
  });

  it("matches the role and the location", () => {
    expect(ids(searchApplications(list, "analyst"))).toEqual(["globex"]);
    expect(ids(searchApplications(list, "porto"))).toEqual(["globex"]);
  });

  it("searches a row with no location on its company and role", () => {
    expect(ids(searchApplications(list, "designer"))).toEqual(["acme"]);
  });

  it("keeps every row, in the given order, for a blank query", () => {
    expect(ids(searchApplications(list, "  "))).toEqual([
      "sp",
      "acme",
      "globex",
    ]);
  });
});

describe("filterApplications", () => {
  // One row per status, each with its status as its id.
  const list = STATUSES.map((status) => buildSummary({ id: status, status }));

  it("keeps every row for all", () => {
    expect(ids(filterApplications(list, "all"))).toEqual([...STATUSES]);
  });

  it("keeps only saved, applied and interviewing for open", () => {
    expect(ids(filterApplications(list, "open"))).toEqual([
      "saved",
      "applied",
      "interviewing",
    ]);
  });

  it("keeps only offer, rejected, withdrawn and no response for closed", () => {
    expect(ids(filterApplications(list, "closed"))).toEqual([
      "offer",
      "rejected",
      "withdrawn",
      "no_response",
    ]);
  });

  it("keeps only that status for one status", () => {
    expect(ids(filterApplications(list, "offer"))).toEqual(["offer"]);
  });
});

describe("sortApplications", () => {
  it("puts rows with no applied date first, then newest applied first", () => {
    const list = [
      buildSummary({ id: "older", appliedDate: "2026-10-01" }),
      buildSummary({ id: "none", appliedDate: null }),
      buildSummary({ id: "newer", appliedDate: "2026-11-10" }),
    ];
    expect(ids(sortApplications(list))).toEqual(["none", "newer", "older"]);
  });

  it("breaks a tie between empty dates by created date, newest first", () => {
    const list = [
      buildSummary({ id: "a", createdAt: "2026-11-01T10:00:00.000Z" }),
      buildSummary({ id: "b", createdAt: "2026-11-03T10:00:00.000Z" }),
    ];
    expect(ids(sortApplications(list))).toEqual(["b", "a"]);
  });

  it("breaks a tie between equal dates by created date, newest first", () => {
    const list = [
      buildSummary({
        id: "a",
        appliedDate: "2026-11-10",
        createdAt: "2026-11-10T08:00:00.000Z",
      }),
      buildSummary({
        id: "b",
        appliedDate: "2026-11-10",
        createdAt: "2026-11-10T09:00:00.000Z",
      }),
    ];
    expect(ids(sortApplications(list))).toEqual(["b", "a"]);
  });

  it("returns a new array and leaves the input alone", () => {
    const list = [
      buildSummary({ id: "older", appliedDate: "2026-10-01" }),
      buildSummary({ id: "newer", appliedDate: "2026-11-10" }),
    ];
    const sorted = sortApplications(list);
    expect(sorted).not.toBe(list);
    expect(ids(list)).toEqual(["older", "newer"]);
  });
});

describe("sortApplications by a column", () => {
  // acme in lower case sorts first only when case is ignored.
  const list = [
    buildSummary({
      id: "b",
      company: "Globex",
      role: "Analyst",
      status: "offer",
      appliedDate: "2026-10-01",
    }),
    buildSummary({
      id: "c",
      company: "Initech",
      role: "Engineer",
      status: "saved",
    }),
    buildSummary({
      id: "a",
      company: "acme",
      role: "Designer",
      status: "applied",
      appliedDate: "2026-11-10",
    }),
  ];

  it.each([
    ["company", "asc", ["a", "b", "c"]],
    ["company", "desc", ["c", "b", "a"]],
    ["role", "asc", ["b", "a", "c"]],
    ["role", "desc", ["c", "a", "b"]],
    ["status", "asc", ["c", "a", "b"]],
    ["status", "desc", ["b", "a", "c"]],
    ["appliedDate", "asc", ["c", "b", "a"]],
    ["appliedDate", "desc", ["c", "a", "b"]],
  ] as const)("sorts by %s %s", (key, dir, expected) => {
    expect(ids(sortApplications(list, { key, dir }))).toEqual(expected);
  });

  it("ties Ácme with acme and breaks the tie by created date, newest first, both ways", () => {
    const tied = [
      buildSummary({
        id: "old",
        company: "Ácme",
        createdAt: "2026-11-01T10:00:00.000Z",
      }),
      buildSummary({
        id: "new",
        company: "acme",
        createdAt: "2026-11-02T10:00:00.000Z",
      }),
    ];
    for (const dir of ["asc", "desc"] as const) {
      expect(ids(sortApplications(tied, { key: "company", dir }))).toEqual([
        "new",
        "old",
      ]);
    }
  });

  it("keeps rows with no applied date on top, newest created first, both ways", () => {
    const dated = [
      buildSummary({ id: "dated", appliedDate: "2026-11-10" }),
      buildSummary({ id: "none-old", createdAt: "2026-11-01T10:00:00.000Z" }),
      buildSummary({ id: "none-new", createdAt: "2026-11-02T10:00:00.000Z" }),
    ];
    for (const dir of ["asc", "desc"] as const) {
      expect(ids(sortApplications(dated, { key: "appliedDate", dir }))).toEqual(
        ["none-new", "none-old", "dated"],
      );
    }
  });
});

describe("readListQuery", () => {
  const read = (search: string) => readListQuery(new URLSearchParams(search));

  it("reads a full query as written", () => {
    expect(read("?q=sao&status=open&sort=company&dir=desc")).toEqual({
      q: "sao",
      status: "open",
      sort: { key: "company", dir: "desc" },
    });
    expect(read("?status=no_response").status).toBe("no_response");
  });

  it("gives the defaults for an empty query", () => {
    expect(read("")).toEqual({ q: "", status: "all", sort: null });
  });

  it("falls back to the default for each invalid value", () => {
    expect(read("?status=nope").status).toBe("all");
    expect(read("?sort=salary").sort).toBeNull();
    expect(read("?sort=company&dir=up").sort).toEqual({
      key: "company",
      dir: "asc",
    });
    expect(read("?sort=appliedDate").sort).toEqual({
      key: "appliedDate",
      dir: "desc",
    });
  });
});

describe("listSearch", () => {
  it("leaves out the defaults", () => {
    expect(listSearch({ q: "", status: "all", sort: null }).toString()).toBe(
      "",
    );
  });

  it("writes back a full query as it was read", () => {
    const search = "q=sao&status=open&sort=company&dir=desc";
    expect(
      listSearch(readListQuery(new URLSearchParams(search))).toString(),
    ).toBe(search);
  });
});

describe("toggleSort", () => {
  it("starts company at asc, then reverses it on each click", () => {
    const first = toggleSort(null, "company");
    const second = toggleSort(first, "company");
    expect([first, second, toggleSort(second, "company")]).toEqual([
      { key: "company", dir: "asc" },
      { key: "company", dir: "desc" },
      { key: "company", dir: "asc" },
    ]);
  });

  it("starts applied date at desc, newest first", () => {
    expect(toggleSort(null, "appliedDate")).toEqual({
      key: "appliedDate",
      dir: "desc",
    });
  });

  it("starts a new key at its first-click direction", () => {
    expect(toggleSort({ key: "company", dir: "desc" }, "role")).toEqual({
      key: "role",
      dir: "asc",
    });
    expect(toggleSort({ key: "company", dir: "asc" }, "appliedDate")).toEqual({
      key: "appliedDate",
      dir: "desc",
    });
  });
});
