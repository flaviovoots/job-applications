import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { queryClient } from "../queryClient";
import { renderWithProviders } from "../test/render";
import { buildDetail, buildNote, jsonResponse } from "../test/responses";

const email = "alice@example.com";

const application = buildDetail({
  status: "applied",
  appliedDate: "2026-11-10",
  jobUrl: "https://example.com/job",
  salaryRange: "€50k",
  workMode: "remote",
  nextStep: "Call on Tuesday",
  jobDescription: "Skills:\n• A\n• B",
  statusHistory: [
    { status: "saved", changedAt: "2026-11-01T12:00:00.000Z" },
    { status: "applied", changedAt: "2026-11-15T04:30:00.000Z" },
  ],
});

// Each term with the text of the definition after it, in page order.
function definitions() {
  return [...document.querySelectorAll("dt")].map((dt) => [
    dt.textContent,
    dt.nextElementSibling?.textContent,
  ]);
}

function definitionOf(term: string) {
  return screen.getByText(term, { selector: "dt" }).nextElementSibling!;
}

function trashButton() {
  return screen.getByRole("button", { name: "Move to Trash" });
}

function statusSelect() {
  return screen.getByLabelText("Status") as HTMLSelectElement;
}

function chooseStatus(value: string) {
  fireEvent.change(statusSelect(), { target: { value } });
}

function saveButton() {
  return screen.getByRole("button", { name: "Save status" });
}

// GET /api/me answers 200, then the detail's answer. Each test queues the
// answers after those.
async function renderDetail(detail: Response, url = "/applications/app-1") {
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(jsonResponse(200, { email }))
    .mockResolvedValueOnce(detail);
  renderWithProviders(<App />, { url });
  return fetchSpy;
}

async function renderLoaded(url?: string) {
  const fetchSpy = await renderDetail(jsonResponse(200, application), url);
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  return fetchSpy;
}

function notesSection() {
  return screen.getByRole("region", { name: "Notes" });
}

// True when a comes before b in the page.
function isBefore(a: Node, b: Node) {
  return Boolean(
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DetailPage", () => {
  it("shows the fields, with Not set for an empty one, and the timeline", async () => {
    const fetchSpy = await renderLoaded();

    expect(fetchSpy.mock.calls[1][0]).toBe("/api/applications/app-1");
    expect(screen.getByText("Engineer", { selector: "p" })).toBeTruthy();
    expect(definitions()).toEqual([
      ["Status", "Applied"],
      ["Applied date", "Nov 10, 2026"],
      ["Job URL", "https://example.com/job"],
      ["Location", "Not set"],
      ["Salary range", "€50k"],
      ["Work mode", "Remote"],
      ["Next step", "Call on Tuesday"],
      ["Job description", "Skills:\n• A\n• B"],
      ["Cover letter", "Not set"],
    ]);
    expect(definitionOf("Job description").className).toContain(
      "whitespace-pre-wrap",
    );
    expect(definitionOf("Cover letter").className).toContain(
      "whitespace-pre-wrap",
    );

    const jobLink = screen.getByRole("link", {
      name: "https://example.com/job",
    });
    expect(jobLink.getAttribute("href")).toBe("https://example.com/job");
    expect(jobLink.getAttribute("target")).toBe("_blank");
    expect(jobLink.getAttribute("rel")).toBe("noopener noreferrer");

    expect(screen.getByRole("button", { name: "Save status" })).toBeTruthy();
    const timeline = screen
      .getByRole("heading", { level: 2, name: "Timeline" })
      .closest("section")!;
    expect(
      within(timeline)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Saved Nov 1, 2026, 7:00 AM", "Applied Nov 14, 2026, 11:30 PM"]);
    expect(
      screen.getByRole("link", { name: "Edit" }).getAttribute("href"),
    ).toBe("/applications/app-1/edit");
    expect(trashButton()).toHaveProperty("disabled", false);
  });

  it("shows the status as a badge", async () => {
    await renderLoaded();

    const badge = definitionOf("Status").firstElementChild!;
    expect(badge.textContent).toBe("Applied");
    expect(badge.className).toContain("bg-blue-100");
  });

  it("shows the notes section, headed Notes, between the quick status and the timeline", async () => {
    await renderDetail(
      jsonResponse(200, {
        ...application,
        notes: [buildNote({ body: "Called the recruiter" })],
      }),
    );
    await screen.findByRole("heading", { level: 1, name: "Acme" });

    const section = notesSection();
    expect(section.id).toBe("notes");
    expect(
      within(section).getByRole("heading", { level: 2, name: "Notes" }),
    ).toBeTruthy();
    expect(within(section).getByLabelText("New note")).toBeTruthy();
    expect(within(section).getByText("Called the recruiter")).toBeTruthy();
    expect(
      isBefore(screen.getByRole("button", { name: "Save status" }), section),
    ).toBe(true);
    expect(
      isBefore(
        section,
        screen.getByRole("heading", { level: 2, name: "Timeline" }),
      ),
    ).toBe(true);
  });

  it("focuses the notes section at #notes once the detail shows", async () => {
    await renderLoaded("/applications/app-1#notes");

    expect(document.activeElement).toBe(notesSection());
  });

  it("leaves the focus alone without the hash", async () => {
    await renderLoaded();

    expect(document.activeElement).not.toBe(notesSection());
  });

  // The save and the reload after it are two requests, both slow here.
  it("keeps a status chosen while a save is out, to be saved next", async () => {
    const fetchSpy = await renderLoaded();
    let answerPatch = (_: Response) => {};
    let answerReload = (_: Response) => {};
    fetchSpy
      .mockReturnValueOnce(new Promise((resolve) => (answerPatch = resolve)))
      .mockReturnValueOnce(new Promise((resolve) => (answerReload = resolve)));

    chooseStatus("interviewing");
    fireEvent.click(saveButton());
    chooseStatus("offer");
    const interviewing = { ...application, status: "interviewing" };
    answerPatch(jsonResponse(200, interviewing));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(4));

    // Until the page shows the first save, a second one would race with it.
    expect(saveButton()).toHaveProperty("disabled", true);

    answerReload(jsonResponse(200, interviewing));
    await waitFor(() =>
      expect(definitionOf("Status").textContent).toBe("Interviewing"),
    );

    expect(statusSelect().value).toBe("offer");
    await waitFor(() => expect(saveButton()).toHaveProperty("disabled", false));

    const offer = { ...application, status: "offer" };
    fetchSpy
      .mockResolvedValueOnce(jsonResponse(200, offer))
      .mockResolvedValueOnce(jsonResponse(200, offer));
    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(definitionOf("Status").textContent).toBe("Offer"),
    );
    expect(JSON.parse(fetchSpy.mock.calls[4][1]?.body as string)).toEqual({
      status: "offer",
    });
    expect(statusSelect().value).toBe("offer");
    expect(saveButton()).toHaveProperty("disabled", true);
  });

  it("starts the quick status again, with no old error, when the status changes elsewhere", async () => {
    const fetchSpy = await renderLoaded();
    fetchSpy
      .mockResolvedValueOnce(
        jsonResponse(500, {
          error: "Something went wrong",
          requestId: "req-1",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, { ...application, status: "rejected" }),
      );
    chooseStatus("interviewing");
    fireEvent.click(saveButton());
    await screen.findByRole("alert");

    await act(() =>
      queryClient.invalidateQueries({ queryKey: ["application", "app-1"] }),
    );

    await waitFor(() => expect(statusSelect().value).toBe("rejected"));
    expect(saveButton()).toHaveProperty("disabled", true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  // A note change reloads the application, with the same status and date.
  it("keeps a status chosen but not saved when a note is added", async () => {
    const fetchSpy = await renderLoaded();
    fetchSpy
      .mockResolvedValueOnce(jsonResponse(201, buildNote()))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          ...application,
          notes: [buildNote()],
          updatedAt: "2026-11-20T15:00:00.000Z",
        }),
      );
    const status = screen.getByLabelText("Status") as HTMLSelectElement;
    fireEvent.change(status, { target: { value: "interviewing" } });
    fireEvent.change(screen.getByLabelText("New note"), {
      target: { value: "Called the recruiter" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Add note" }));

    await screen.findByText("Called the recruiter", { selector: "p" });
    expect(fetchSpy.mock.calls[3][0]).toBe("/api/applications/app-1");
    expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe(
      "interviewing",
    );
  });

  it("shows Not found on a 404", async () => {
    await renderDetail(
      jsonResponse(404, { error: "Not found", requestId: "req-1" }),
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "Not found" }),
    ).toBeTruthy();
  });

  it("shows another failure's message, and Try again loads it", async () => {
    const fetchSpy = await renderDetail(
      jsonResponse(500, { error: "Something went wrong", requestId: "req-1" }),
    );
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, application));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Something went wrong",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Acme" }),
    ).toBeTruthy();
  });

  it("moves it to Trash and shows the list", async () => {
    const fetchSpy = await renderLoaded();
    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse(200, []));

    fireEvent.click(trashButton());

    await screen.findByRole("heading", { level: 1, name: "Applications" });
    // The heading can show before the list's GET goes out; the empty text
    // shows only once that GET has answered.
    await screen.findByText("No job applications yet. Add one to get started.");
    const [path, init] = fetchSpy.mock.calls[2];
    expect(path).toBe("/api/applications/app-1");
    expect(init?.method).toBe("DELETE");
    // The list's GET is the only request after the DELETE: the removed
    // detail isn't fetched again.
    expect(fetchSpy.mock.calls[3][0]).toBe("/api/applications");
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    expect(queryClient.getQueryData(["application", "app-1"])).toBeUndefined();
  });

  it("invalidates the list and Trash after Move to Trash", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const fetchSpy = await renderLoaded();
    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse(200, []));

    fireEvent.click(trashButton());

    await screen.findByRole("heading", { level: 1, name: "Applications" });
    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["applications"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["trash"] });
  });

  it("sends no second DELETE while the first is pending", async () => {
    const fetchSpy = await renderLoaded();
    fetchSpy.mockReturnValueOnce(new Promise(() => {}));

    fireEvent.click(trashButton());
    await vi.waitFor(() =>
      expect(trashButton()).toHaveProperty("disabled", true),
    );
    fireEvent.click(trashButton());

    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("shows a failed Move to Trash's message and stays", async () => {
    const fetchSpy = await renderLoaded();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(500, { error: "Something went wrong", requestId: "req-1" }),
    );

    fireEvent.click(trashButton());

    const alert = await within(trashButton().parentElement!).findByRole(
      "alert",
    );
    expect(alert.textContent).toBe("Something went wrong");
    expect(
      screen.getByRole("heading", { level: 1, name: "Acme" }),
    ).toBeTruthy();
    expect(trashButton()).toHaveProperty("disabled", false);
  });
});
