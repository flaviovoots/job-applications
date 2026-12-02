import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes, useLocation, useNavigationType } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../queryClient";
import { renderWithProviders } from "../test/render";
import {
  buildSummary,
  buildTrashSummary,
  jsonResponse,
} from "../test/responses";
import ListPage from "./ListPage";

const unsorted = [
  buildSummary({
    id: "older",
    company: "Globex",
    role: "Designer",
    status: "applied",
    appliedDate: "2026-10-01",
  }),
  buildSummary({ id: "none", company: "Acme", role: "Engineer" }),
  buildSummary({
    id: "newer",
    company: "Initech",
    role: "Analyst",
    status: "no_response",
    appliedDate: "2026-11-10",
    location: "Lisbon",
    workMode: "onsite",
  }),
];

// The table's body rows, without the header row.
function bodyRows() {
  return screen.getAllByRole<HTMLTableRowElement>("row").slice(1);
}

function button(name: string) {
  return screen.getByRole("button", { name });
}

// Trash mode with one row, Acme – Engineer, once it shows. Each test queues
// the answers after the list's.
async function renderTrashRow() {
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(jsonResponse(200, [buildTrashSummary()]));
  renderWithProviders(<ListPage mode="trash" />);
  await screen.findByText("Acme");
  return fetchSpy;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ListPage", () => {
  it("shows the heading and a link to the create form", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(jsonResponse(200, []));

    renderWithProviders(<ListPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Applications" }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "New application" })
        .getAttribute("href"),
    ).toBe("/applications/new");
    await screen.findByText(/No job applications yet/);
  });

  it("shows the rows in the default order with their labels", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, unsorted),
    );

    renderWithProviders(<ListPage />);

    await screen.findByText("Acme");
    const rows = bodyRows();
    expect(rows.map((row) => row.cells[0].textContent)).toEqual([
      "Acme",
      "Initech",
      "Globex",
    ]);
    expect(within(rows[0]).getByText("Engineer")).toBeTruthy();
    expect(within(rows[0]).getByText("Saved")).toBeTruthy();
    expect(within(rows[1]).getByText("No response")).toBeTruthy();
    expect(within(rows[1]).getByText("Lisbon")).toBeTruthy();
    expect(within(rows[1]).getByText("Nov 10, 2026")).toBeTruthy();
    expect(within(rows[1]).getByText("On-site")).toBeTruthy();
  });

  it("shows each row's status as a badge", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, unsorted),
    );

    renderWithProviders(<ListPage />);

    await screen.findByText("Acme");
    const status = within(bodyRows()[1]).getByText("No response");
    expect(status.className).toContain("bg-purple-100");
  });

  // The link's hit area stretches over the row in CSS, which jsdom doesn't
  // lay out; S4a.1 checks that in a browser.
  it("gives each row one link, in the company cell, to its detail page", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, unsorted),
    );

    renderWithProviders(<ListPage />);

    await screen.findByText("Acme");
    for (const row of bodyRows()) {
      const links = within(row).getAllByRole("link");
      expect(links).toHaveLength(1);
      expect(row.cells[0].contains(links[0])).toBe(true);
      expect(links[0].textContent).toBe(row.cells[0].textContent);
    }
    expect(
      bodyRows().map((row) =>
        within(row).getByRole("link").getAttribute("href"),
      ),
    ).toEqual([
      "/applications/none",
      "/applications/newer",
      "/applications/older",
    ]);
  });

  it("shows the empty state when there are no applications", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(jsonResponse(200, []));

    renderWithProviders(<ListPage />);

    expect(
      await screen.findByText(
        "No job applications yet. Add one to get started.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows Loading… while the list loads", () => {
    vi.spyOn(globalThis, "fetch").mockReturnValueOnce(new Promise(() => {}));

    renderWithProviders(<ListPage />);

    expect(screen.getByText("Loading…")).toBeTruthy();
  });

  it("shows the error and loads again on Try again", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse(500, { error: "Something went wrong", requestId: "r" }),
      )
      .mockResolvedValueOnce(jsonResponse(200, unsorted));

    renderWithProviders(<ListPage />);

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Something went wrong",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Acme")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ListPage search, filter and sort", () => {
  // Three rows hold "sao" once accents are stripped; Saoirse is closed.
  const searchable = [
    buildSummary({ id: "sp", company: "São Paulo Tech" }),
    buildSummary({
      id: "sb",
      company: "Sao Bento Bank",
      status: "applied",
      appliedDate: "2026-11-01",
    }),
    buildSummary({ id: "sr", company: "Saoirse Ltd", status: "rejected" }),
    buildSummary({ id: "acme", company: "Acme", status: "interviewing" }),
  ];

  // Next to the list: how the last navigation happened and the query it
  // left, as text.
  function Probe() {
    const type = useNavigationType();
    const { search } = useLocation();
    return <p>{`${type} ${search}`}</p>;
  }

  async function renderAt(url = "/") {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, searchable),
    );
    renderWithProviders(
      <>
        <ListPage />
        <Probe />
      </>,
      { url },
    );
    await screen.findByRole("searchbox", { name: "Search" });
  }

  function companies() {
    return bodyRows().map((row) => row.cells[0].textContent);
  }

  it("shows the rows the URL query lets through, in its order, with the controls set to it", async () => {
    await renderAt("/?q=sao&status=open&sort=company&dir=desc");

    expect(bodyRows().map((row) => row.cells[0].textContent)).toEqual([
      "São Paulo Tech",
      "Sao Bento Bank",
    ]);
    expect(
      screen.getByRole<HTMLInputElement>("searchbox", { name: "Search" }).value,
    ).toBe("sao");
    expect(
      screen.getByRole<HTMLSelectElement>("combobox", {
        name: "Status filter",
      }).value,
    ).toBe("open");
    const headers = ["Company", "Role", "Status", "Applied"].map((name) =>
      screen.getByRole("columnheader", { name }).getAttribute("aria-sort"),
    );
    expect(headers).toEqual(["descending", null, null, null]);
  });

  it("shows the no-match text, with the toolbar, when no row matches", async () => {
    await renderAt("/?q=zzz");

    expect(
      screen.getByText("No applications match your filters."),
    ).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen.getByRole("combobox", { name: "Status filter" }),
    ).toBeTruthy();
  });

  it("searches as the user types, replacing the history entry", async () => {
    await renderAt();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), {
      target: { value: "acme" },
    });

    expect(companies()).toEqual(["Acme"]);
    expect(screen.getByText("REPLACE ?q=acme")).toBeTruthy();
  });

  it("filters on the chosen status", async () => {
    await renderAt();

    fireEvent.change(screen.getByRole("combobox", { name: "Status filter" }), {
      target: { value: "closed" },
    });

    expect(companies()).toEqual(["Saoirse Ltd"]);
    expect(screen.getByText("REPLACE ?status=closed")).toBeTruthy();
  });

  it("sorts by company A to Z, then Z to A on the next click", async () => {
    await renderAt();
    const company = screen.getByRole("button", { name: "Company" });

    fireEvent.click(company);

    const aToZ = ["Acme", "Sao Bento Bank", "São Paulo Tech", "Saoirse Ltd"];
    expect(companies()).toEqual(aToZ);
    expect(screen.getByText("REPLACE ?sort=company&dir=asc")).toBeTruthy();

    fireEvent.click(company);

    expect(companies()).toEqual(aToZ.toReversed());
    expect(screen.getByText("REPLACE ?sort=company&dir=desc")).toBeTruthy();
  });

  it("sorts by applied date newest first on the first click", async () => {
    await renderAt();

    fireEvent.click(screen.getByRole("button", { name: "Applied" }));

    expect(screen.getByText("REPLACE ?sort=appliedDate&dir=desc")).toBeTruthy();
    expect(
      screen
        .getByRole("columnheader", { name: "Applied" })
        .getAttribute("aria-sort"),
    ).toBe("descending");
  });

  it("reads no query in trash mode, which has no toolbar", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, [
        buildTrashSummary({ id: "a", company: "Acme" }),
        buildTrashSummary({ id: "g", company: "Globex" }),
      ]),
    );

    renderWithProviders(<ListPage mode="trash" />, { url: "/?q=zzz" });

    await screen.findByText("Acme");
    expect(bodyRows()).toHaveLength(2);
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});

describe("ListPage in trash mode", () => {
  it("shows the deleted date in local time", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, [
        buildTrashSummary({ deletedAt: "2026-11-15T04:30:00.000Z" }),
      ]),
    );

    renderWithProviders(<ListPage mode="trash" />);

    await screen.findByText("Acme");
    // 04:30 UTC on the 15th is 23:30 on the 14th in New York.
    expect(within(bodyRows()[0]).getByText("Nov 14, 2026")).toBeTruthy();
  });

  it("shows each row's status as a badge", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, [buildTrashSummary({ status: "applied" })]),
    );

    renderWithProviders(<ListPage mode="trash" />);

    await screen.findByText("Acme");
    const status = within(bodyRows()[0]).getByText("Applied");
    expect(status.className).toContain("bg-blue-100");
  });

  // The default sort would put Acme, with no applied date, first.
  it("shows the rows in the order given, each linking to its Trash page", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, [
        buildTrashSummary({
          id: "later",
          company: "Globex",
          appliedDate: "2026-10-01",
        }),
        buildTrashSummary({ id: "earlier", company: "Acme" }),
      ]),
    );

    renderWithProviders(<ListPage mode="trash" />);

    await screen.findByText("Globex");
    expect(fetchSpy.mock.calls[0][0]).toBe("/api/trash");
    expect(bodyRows().map((row) => row.cells[0].textContent)).toEqual([
      "Globex",
      "Acme",
    ]);
    expect(
      bodyRows().map((row) =>
        within(row).getByRole("link").getAttribute("href"),
      ),
    ).toEqual(["/trash/later", "/trash/earlier"]);
  });

  it("shows the Trash heading and the empty text when there are none", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(jsonResponse(200, []));

    renderWithProviders(<ListPage mode="trash" />);

    expect(await screen.findByText("Trash is empty.")).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 1, name: "Trash" }),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "New application" })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("restores a row with a POST, invalidates Trash and the list, and stays", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const fetchSpy = await renderTrashRow();
    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse(200, []));

    fireEvent.click(button("Restore"));

    expect(await screen.findByText("Trash is empty.")).toBeTruthy();
    const [path, init] = fetchSpy.mock.calls[1];
    expect(path).toBe("/api/trash/app-1/restore");
    expect(init?.method).toBe("POST");
    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["trash"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["applications"] });
  });

  it("asks before Delete forever, and a cancelled confirm sends nothing", async () => {
    const fetchSpy = await renderTrashRow();
    vi.mocked(window.confirm).mockReturnValue(false);

    fireEvent.click(button("Delete forever"));

    expect(window.confirm).toHaveBeenCalledWith(
      `Delete "Acme – Engineer" forever? This can't be undone.`,
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("deletes a row forever once confirmed, invalidates Trash and the list, and stays", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const fetchSpy = await renderTrashRow();
    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse(200, []));

    fireEvent.click(button("Delete forever"));

    expect(await screen.findByText("Trash is empty.")).toBeTruthy();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    const [path, init] = fetchSpy.mock.calls[1];
    expect(path).toBe("/api/trash/app-1");
    expect(init?.method).toBe("DELETE");
    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["trash"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["applications"] });
  });

  it("disables both buttons while a Restore is pending", async () => {
    const fetchSpy = await renderTrashRow();
    fetchSpy.mockReturnValueOnce(new Promise(() => {}));

    fireEvent.click(button("Restore"));

    await waitFor(() =>
      expect(button("Restore")).toHaveProperty("disabled", true),
    );
    expect(button("Delete forever")).toHaveProperty("disabled", true);
  });

  it("shows a failed request's message in the row", async () => {
    const fetchSpy = await renderTrashRow();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(500, { error: "Something went wrong", requestId: "req-1" }),
    );

    fireEvent.click(button("Restore"));

    const alert = await within(bodyRows()[0]).findByRole("alert");
    expect(alert.textContent).toBe("Something went wrong");
    expect(button("Restore")).toHaveProperty("disabled", false);
  });
});

describe("ListPage row menu", () => {
  // Each test queues the answers after the list's.
  async function renderList() {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse(200, unsorted));
    renderWithProviders(<ListPage />);
    await screen.findByText("Initech");
    return fetchSpy;
  }

  // Any page but the list shows its path and hash.
  function PathProbe() {
    const { pathname, hash } = useLocation();
    return <p>{`${pathname}${hash}`}</p>;
  }

  // Initech's menu, open.
  function openMenu() {
    fireEvent.contextMenu(rowLink("Initech"), { clientX: 100, clientY: 200 });
  }

  function rowLink(company: string) {
    return screen.getByRole("link", { name: company });
  }

  function menuFor(company: string) {
    return screen.queryByRole("list", { name: `Actions for ${company}` });
  }

  // The element showPopover() was called on: the open menu's popover.
  function shownPopover() {
    return vi.mocked(HTMLElement.prototype.showPopover).mock
      .contexts[0] as HTMLElement;
  }

  it("opens on a right-click, with four buttons and focus on View", async () => {
    await renderList();

    const notPrevented = fireEvent.contextMenu(rowLink("Initech"), {
      clientX: 100,
      clientY: 200,
    });

    expect(notPrevented).toBe(false);
    expect(HTMLElement.prototype.showPopover).toHaveBeenCalledTimes(1);
    expect(shownPopover().getAttribute("popover")).toBe("auto");
    const items = within(menuFor("Initech")!).getAllByRole("button");
    expect(items.map((item) => item.textContent)).toEqual([
      "View",
      "Edit",
      "Notes",
      "Move to Trash",
    ]);
    expect(document.activeElement).toBe(items[0]);
  });

  it("goes when the browser closes it, and focus goes back to the row's link", async () => {
    await renderList();
    fireEvent.contextMenu(rowLink("Initech"), { clientX: 100, clientY: 200 });

    // What a browser fires once Escape or a click outside closes the menu.
    fireEvent(
      shownPopover(),
      Object.assign(new Event("toggle"), {
        oldState: "open",
        newState: "closed",
      }),
    );

    expect(menuFor("Initech")).toBeNull();
    expect(document.activeElement).toBe(rowLink("Initech"));
  });

  it("opens no menu on a Trash row, leaving the browser's own", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, [buildTrashSummary()]),
    );
    renderWithProviders(<ListPage mode="trash" />);
    await screen.findByText("Acme");

    const notPrevented = fireEvent.contextMenu(
      screen.getByRole("link", { name: "Acme" }),
    );

    expect(notPrevented).toBe(true);
    expect(HTMLElement.prototype.showPopover).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "View" })).toBeNull();
  });

  it.each([
    ["View", "/applications/newer"],
    ["Edit", "/applications/newer/edit"],
    ["Notes", "/applications/newer#notes"],
  ])("%s goes to %s", async (name, path) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, unsorted),
    );
    renderWithProviders(
      <Routes>
        <Route path="/" element={<ListPage />} />
        <Route path="*" element={<PathProbe />} />
      </Routes>,
    );
    await screen.findByText("Initech");
    openMenu();

    fireEvent.click(screen.getByRole("button", { name }));

    expect(screen.getByText(path)).toBeTruthy();
  });

  it("moves the row to Trash as the detail page does, closes, and stays on the list", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const remove = vi.spyOn(queryClient, "removeQueries");
    const fetchSpy = await renderList();
    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        jsonResponse(
          200,
          unsorted.filter((row) => row.id !== "newer"),
        ),
      );
    openMenu();

    fireEvent.click(screen.getByRole("button", { name: "Move to Trash" }));

    await waitFor(() => expect(screen.queryByText("Initech")).toBeNull());
    const [path, init] = fetchSpy.mock.calls[1];
    expect(path).toBe("/api/applications/newer");
    expect(init?.method).toBe("DELETE");
    expect(remove).toHaveBeenCalledWith({
      queryKey: ["application", "newer"],
    });
    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["applications"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["trash"] });
    expect(menuFor("Initech")).toBeNull();
    expect(
      screen.getByRole("heading", { level: 1, name: "Applications" }),
    ).toBeTruthy();
  });

  it("disables Move to Trash while it is pending", async () => {
    const fetchSpy = await renderList();
    fetchSpy.mockReturnValueOnce(new Promise(() => {}));
    openMenu();

    fireEvent.click(screen.getByRole("button", { name: "Move to Trash" }));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Move to Trash" }),
      ).toHaveProperty("disabled", true),
    );
  });

  it("shows a failed Move to Trash in the menu", async () => {
    const fetchSpy = await renderList();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(500, { error: "Something went wrong", requestId: "req-1" }),
    );
    openMenu();

    fireEvent.click(screen.getByRole("button", { name: "Move to Trash" }));

    const alert = await within(shownPopover()).findByRole("alert");
    expect(alert.textContent).toBe("Something went wrong");
    expect(
      screen.getByRole("button", { name: "Move to Trash" }),
    ).toHaveProperty("disabled", false);
  });
});
