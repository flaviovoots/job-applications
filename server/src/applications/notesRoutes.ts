import { type Request, Router } from "express";
import { LIMITS, MESSAGES } from "../../../shared/fields.js";
import { HttpError } from "../http/errors.js";
import * as repo from "./repo.js";

type NotesRequest = Request<{ id: string }>;
type NoteRequest = Request<{ id: string; noteId: string }>;

// The trimmed body of { body }, checked with normalizeInput's messages; the
// limit counts the trimmed text.
function readNoteBody(body: unknown): string {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(400, "Invalid request body");
  }

  const fields: Record<string, string> = {};
  for (const key of Object.keys(body)) {
    if (key !== "body") fields[key] = MESSAGES.notAllowed;
  }
  const raw: unknown = (body as { body?: unknown }).body;
  const text = typeof raw === "string" ? raw.trim() : "";
  if (raw !== undefined && raw !== null && typeof raw !== "string") {
    fields.body = MESSAGES.notText;
  } else if (text === "") {
    fields.body = MESSAGES.required;
  } else if (text.length > LIMITS.note) {
    fields.body = MESSAGES.tooLong(LIMITS.note);
  }

  if (Object.keys(fields).length > 0) {
    throw new HttpError(400, MESSAGES.checkFields, fields);
  }
  return text;
}

// Mounted on /api/applications/:id/notes after requireAuth, so req.user is
// always set; mergeParams gives the application's id as req.params.id.
export function notesRouter(): Router {
  const router = Router({ mergeParams: true });

  router.post("/", async (req: NotesRequest, res) => {
    const body = readNoteBody(req.body);
    const note = await repo.addNote(req.user!.id, req.params.id, body);
    if (note === null) throw new HttpError(404, "Not found");
    res.status(201).json(note);
  });

  router.patch("/:noteId", async (req: NoteRequest, res) => {
    const body = readNoteBody(req.body);
    const { id, noteId } = req.params;
    const note = await repo.editNote(req.user!.id, id, noteId, body);
    if (note === null) throw new HttpError(404, "Not found");
    res.json(note);
  });

  router.delete("/:noteId", async (req: NoteRequest, res) => {
    const { id, noteId } = req.params;
    const deleted = await repo.deleteNote(req.user!.id, id, noteId);
    if (!deleted) throw new HttpError(404, "Not found");
    res.status(204).end();
  });

  return router;
}
