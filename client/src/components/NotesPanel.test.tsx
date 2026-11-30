import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Note } from "../../../shared/api.js";
import { MESSAGES } from "../../../shared/fields.js";
import { queryClient } from "../queryClient";
import { renderWithProviders } from "../test/render";
import { buildNote, jsonResponse } from "../test/responses";
import NotesPanel from "./NotesPanel";

function newNote() {
  return screen.getByLabelText("New note") as HTMLTextAreaElement;
}

function typeNote(value: string) {
  fireEvent.change(newNote(), { target: { value } });
}

function editNote() {
  return screen.getByLabelText("Edit note") as HTMLTextAreaElement;
}

function typeEdit(value: string) {
  fireEvent.change(editNote(), { target: { value } });
}

function button(name: string) {
  return screen.getByRole("button", { name });
}

function addButton() {
  return button("Add note");
}

// The text of the element a textarea's aria-describedby points at.
function messageUnder(textarea: HTMLTextAreaElement) {
  const id = textarea.getAttribute("aria-describedby");
  return id === null ? null : document.getElementById(id)?.textContent;
}

// Each test queues its fetch answers.
function renderPanel(notes: Note[] = []) {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  renderWithProviders(<NotesPanel applicationId="app-1" notes={notes} />);
  return fetchSpy;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("NotesPanel", () => {
  it("says so when there are no notes", () => {
    renderPanel();

    expect(screen.getByText("No notes yet.")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  // Oldest first, which the server never sends, so a sort in the panel would
  // show. 15:00 UTC on 2026-11-20 is 10:00 in New York.
  it("lists the notes in the order given, and marks only the edited one", () => {
    renderPanel([
      buildNote({
        id: "note-1",
        body: "Called the recruiter",
        createdAt: "2026-11-10T14:00:00.000Z",
        editedAt: "2026-11-11T14:00:00.000Z",
      }),
      buildNote({
        id: "note-2",
        body: "Sent the take-home",
        createdAt: "2026-11-20T15:00:00.000Z",
      }),
    ]);

    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("Called the recruiter")).toBeTruthy();
    expect(within(items[0]).getByText("Nov 10, 2026, 9:00 AM")).toBeTruthy();
    expect(within(items[0]).getByText("edited")).toBeTruthy();
    expect(within(items[1]).getByText("Sent the take-home")).toBeTruthy();
    expect(within(items[1]).getByText("Nov 20, 2026, 10:00 AM")).toBeTruthy();
    expect(within(items[1]).queryByText("edited")).toBeNull();
    for (const item of items) {
      expect(within(item).getByRole("button", { name: "Edit" })).toBeTruthy();
      expect(within(item).getByRole("button", { name: "Delete" })).toBeTruthy();
    }
  });

  it("counts the draft's characters against the note limit", () => {
    renderPanel();

    typeNote("Hello");

    expect(screen.getByText("5 / 2,000")).toBeTruthy();
  });

  it("posts the draft, then clears it and invalidates the list and this application", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const fetchSpy = renderPanel();
    fetchSpy.mockResolvedValueOnce(jsonResponse(201, buildNote()));
    typeNote("Called the recruiter");

    fireEvent.click(addButton());

    await waitFor(() => expect(newNote().value).toBe(""));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [path, init] = fetchSpy.mock.calls[0];
    expect(path).toBe("/api/applications/app-1/notes");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual({
      body: "Called the recruiter",
    });
    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["applications"] });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["application", "app-1"],
    });
  });

  it("shows the body's field message under the textarea and keeps the text", async () => {
    const fetchSpy = renderPanel();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(400, {
        error: MESSAGES.checkFields,
        fields: { body: MESSAGES.tooLong(2000) },
        requestId: "req-1",
      }),
    );
    typeNote("x".repeat(2001));

    fireEvent.click(addButton());

    await waitFor(() =>
      expect(messageUnder(newNote())).toBe("At most 2,000 characters"),
    );
    expect(newNote().getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(newNote().value).toBe("x".repeat(2001));
  });

  it("shows any other error next to Add and keeps the text", async () => {
    const fetchSpy = renderPanel();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(500, { error: "Something went wrong", requestId: "req-1" }),
    );
    typeNote("Called the recruiter");

    fireEvent.click(addButton());

    const alert = await within(addButton().parentElement!).findByRole("alert");
    expect(alert.textContent).toBe("Something went wrong");
    expect(messageUnder(newNote())).toBeNull();
    expect(newNote().value).toBe("Called the recruiter");
  });

  it("disables Add while the POST is pending", async () => {
    const fetchSpy = renderPanel();
    fetchSpy.mockReturnValueOnce(new Promise(() => {}));
    typeNote("Called the recruiter");

    fireEvent.click(addButton());
    await waitFor(() => expect(addButton()).toHaveProperty("disabled", true));
    fireEvent.click(addButton());

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

describe("NotesPanel, editing a note", () => {
  // buildNote()'s "Called the recruiter", open in the editor.
  function openEditor() {
    const fetchSpy = renderPanel([buildNote()]);
    fireEvent.click(button("Edit"));
    return fetchSpy;
  }

  // The note's text as a paragraph. The textarea holds the same text, so
  // the selector leaves it out.
  function shownBody() {
    return screen.queryByText("Called the recruiter", { selector: "p" });
  }

  it("swaps the note's text for a textarea holding its body, with a counter, Save and Cancel", () => {
    openEditor();

    expect(editNote().value).toBe("Called the recruiter");
    expect(shownBody()).toBeNull();
    expect(screen.getByText("20 / 2,000")).toBeTruthy();
    expect(button("Save")).toBeTruthy();
    expect(button("Cancel")).toBeTruthy();
  });

  it("sends a PATCH with the body, then closes and invalidates the list and this application", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const fetchSpy = openEditor();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(
        200,
        buildNote({
          body: "Called the hiring manager",
          editedAt: "2026-11-02T12:00:00.000Z",
        }),
      ),
    );
    typeEdit("Called the hiring manager");

    fireEvent.click(button("Save"));

    await waitFor(() =>
      expect(screen.queryByLabelText("Edit note")).toBeNull(),
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [path, init] = fetchSpy.mock.calls[0];
    expect(path).toBe("/api/applications/app-1/notes/note-1");
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(init?.body as string)).toEqual({
      body: "Called the hiring manager",
    });
    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["applications"] });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["application", "app-1"],
    });
  });

  it("sends nothing and closes when the trimmed text equals the stored body", () => {
    const fetchSpy = openEditor();
    typeEdit("  Called the recruiter \n");

    fireEvent.click(button("Save"));

    expect(screen.queryByLabelText("Edit note")).toBeNull();
    expect(shownBody()).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("closes on Cancel with no request, and the next Edit starts from the stored body", () => {
    const fetchSpy = openEditor();
    typeEdit("Half-typed change");

    fireEvent.click(button("Cancel"));

    expect(screen.queryByLabelText("Edit note")).toBeNull();
    expect(shownBody()).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.click(button("Edit"));

    expect(editNote().value).toBe("Called the recruiter");
  });

  it("shows a 400's message under the textarea and keeps the text", async () => {
    const fetchSpy = openEditor();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(400, {
        error: MESSAGES.checkFields,
        fields: { body: MESSAGES.required },
        requestId: "req-1",
      }),
    );
    typeEdit("   ");

    fireEvent.click(button("Save"));

    await waitFor(() => expect(messageUnder(editNote())).toBe("Required"));
    expect(editNote().getAttribute("aria-invalid")).toBe("true");
    expect(messageUnder(newNote())).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(editNote().value).toBe("   ");
  });

  it("shows any other error next to Save and keeps the text", async () => {
    const fetchSpy = openEditor();
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(404, { error: "Not found", requestId: "req-1" }),
    );
    typeEdit("Called the hiring manager");

    fireEvent.click(button("Save"));

    const alert = await within(button("Save").parentElement!).findByRole(
      "alert",
    );
    expect(alert.textContent).toBe("Not found");
    expect(messageUnder(editNote())).toBeNull();
    expect(editNote().value).toBe("Called the hiring manager");
  });

  it("disables Save while the PATCH is pending", async () => {
    const fetchSpy = openEditor();
    fetchSpy.mockReturnValueOnce(new Promise(() => {}));
    typeEdit("Called the hiring manager");

    fireEvent.click(button("Save"));
    await waitFor(() =>
      expect(button("Save")).toHaveProperty("disabled", true),
    );
    fireEvent.click(button("Save"));

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

describe("NotesPanel, deleting a note", () => {
  const question = "Delete this note? It disappears from the app.";

  it("asks first, and a cancelled confirm sends nothing", () => {
    const fetchSpy = renderPanel([buildNote()]);
    vi.mocked(window.confirm).mockReturnValue(false);

    fireEvent.click(button("Delete"));

    expect(window.confirm).toHaveBeenCalledWith(question);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends a DELETE once confirmed, and invalidates the list and this application", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const fetchSpy = renderPanel([buildNote()]);
    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 204 }));

    fireEvent.click(button("Delete"));

    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2));
    expect(window.confirm).toHaveBeenCalledWith(question);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [path, init] = fetchSpy.mock.calls[0];
    expect(path).toBe("/api/applications/app-1/notes/note-1");
    expect(init?.method).toBe("DELETE");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["applications"] });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["application", "app-1"],
    });
  });

  it("disables Delete while the DELETE is pending", async () => {
    const fetchSpy = renderPanel([buildNote()]);
    fetchSpy.mockReturnValueOnce(new Promise(() => {}));

    fireEvent.click(button("Delete"));
    await waitFor(() =>
      expect(button("Delete")).toHaveProperty("disabled", true),
    );
    fireEvent.click(button("Delete"));

    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("shows a failure next to Delete and keeps the note", async () => {
    const fetchSpy = renderPanel([buildNote()]);
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(404, { error: "Not found", requestId: "req-1" }),
    );

    fireEvent.click(button("Delete"));

    const alert = await within(button("Delete").parentElement!).findByRole(
      "alert",
    );
    expect(alert.textContent).toBe("Not found");
    expect(
      screen.getByText("Called the recruiter", { selector: "p" }),
    ).toBeTruthy();
  });
});
