import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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
