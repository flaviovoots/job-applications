import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { queryClient } from "../queryClient";
import { renderWithProviders } from "../test/render";
import {
  buildDetail,
  buildTrashedDetail,
  jsonResponse,
} from "../test/responses";

const email = "alice@example.com";

const application = buildTrashedDetail({
  status: "applied",
  appliedDate: "2026-11-10",
  deletedAt: "2026-11-15T04:30:00.000Z",
  statusHistory: [
    { status: "saved", changedAt: "2026-11-01T12:00:00.000Z" },
    { status: "applied", changedAt: "2026-11-10T12:00:00.000Z" },
  ],
});

function button(name: string) {
  return screen.getByRole("button", { name });
}

function definitionOf(term: string) {
  return screen.getByText(term, { selector: "dt" }).nextElementSibling!;
}

// GET /api/me answers 200, then the trashed application's answer. Each test
// queues the answers after those.
function renderTrashDetail(answer: Response) {
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(jsonResponse(200, { email }))
    .mockResolvedValueOnce(answer);
  renderWithProviders(<App />, { url: "/trash/app-1" });
  return fetchSpy;
}

async function renderLoaded() {
  const fetchSpy = renderTrashDetail(jsonResponse(200, application));
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  return fetchSpy;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TrashDetailPage", () => {
  it("shows the fields, the timeline and the date it went to Trash, read-only", async () => {
    const fetchSpy = await renderLoaded();

    expect(fetchSpy.mock.calls[1][0]).toBe("/api/trash/app-1");
    expect(screen.getByText("Engineer", { selector: "p" })).toBeTruthy();
    // 04:30 UTC on the 15th is 23:30 on the 14th in New York.
    expect(screen.getByText("In Trash since Nov 14, 2026.")).toBeTruthy();
    expect(definitionOf("Status").textContent).toBe("Applied");
    expect(definitionOf("Applied date").textContent).toBe("Nov 10, 2026");
    const timeline = screen
      .getByRole("heading", { level: 2, name: "Timeline" })
      .closest("section")!;
    expect(
      within(timeline)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Saved Nov 1, 2026, 7:00 AM", "Applied Nov 10, 2026, 7:00 AM"]);
    expect(screen.queryByRole("heading", { name: "Notes" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save status" })).toBeNull();
  });

  it("restores it and shows its detail page", async () => {
    const fetchSpy = await renderLoaded();
    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse(200, buildDetail()));

    fireEvent.click(button("Restore"));

    expect(
      await screen.findByRole("button", { name: "Move to Trash" }),
    ).toBeTruthy();
    const [path, init] = fetchSpy.mock.calls[2];
    expect(path).toBe("/api/trash/app-1/restore");
    expect(init?.method).toBe("POST");
    // The detail's GET is the only request after the POST: the removed
    // trashed copy isn't fetched again.
    expect(fetchSpy.mock.calls[3][0]).toBe("/api/applications/app-1");
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    expect(queryClient.getQueryData(["trash", "app-1"])).toBeUndefined();
  });

  it("asks before Delete forever, and a cancelled confirm sends nothing", async () => {
    const fetchSpy = await renderLoaded();
    vi.mocked(window.confirm).mockReturnValue(false);

    fireEvent.click(button("Delete forever"));

    expect(window.confirm).toHaveBeenCalledWith(
      `Delete "Acme – Engineer" forever? This can't be undone.`,
    );
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("deletes it forever once confirmed and shows Trash", async () => {
    const fetchSpy = await renderLoaded();
    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse(200, []));

    fireEvent.click(button("Delete forever"));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Trash" }),
    ).toBeTruthy();
    // The heading shows before the list's GET goes out; its answer is in
    // once the empty text shows.
    await screen.findByText("Trash is empty.");
    const [path, init] = fetchSpy.mock.calls[2];
    expect(path).toBe("/api/trash/app-1");
    expect(init?.method).toBe("DELETE");
    // The Trash list's GET is the only request after the DELETE.
    expect(fetchSpy.mock.calls[3][0]).toBe("/api/trash");
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    expect(queryClient.getQueryData(["trash", "app-1"])).toBeUndefined();
  });

  it("disables both buttons while Delete forever is pending", async () => {
    const fetchSpy = await renderLoaded();
    fetchSpy.mockReturnValueOnce(new Promise(() => {}));

    fireEvent.click(button("Delete forever"));

    await waitFor(() =>
      expect(button("Delete forever")).toHaveProperty("disabled", true),
    );
    expect(button("Restore")).toHaveProperty("disabled", true);
  });

  it("shows a failed request's message next to the buttons and stays", async () => {
    const fetchSpy = await renderLoaded();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(500, { error: "Something went wrong", requestId: "req-1" }),
    );

    fireEvent.click(button("Restore"));

    const alert = await within(button("Restore").parentElement!).findByRole(
      "alert",
    );
    expect(alert.textContent).toBe("Something went wrong");
    expect(
      screen.getByRole("heading", { level: 1, name: "Acme" }),
    ).toBeTruthy();
  });

  it("shows Not found on a 404", async () => {
    renderTrashDetail(
      jsonResponse(404, { error: "Not found", requestId: "req-1" }),
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "Not found" }),
    ).toBeTruthy();
  });
});
