import { Router } from "express";
import { HttpError } from "../http/errors.js";
import * as repo from "./repo.js";

// Mounted on /api/trash after requireAuth, so req.user is always set. Its
// routes use only repo's trashed() functions, so an active id is a 404 here,
// as a trashed one is under /api/applications.
export function trashRouter(): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    res.json(await repo.listTrashed(req.user!.id));
  });

  router.get("/:id", async (req, res) => {
    const doc = await repo.getTrashed(req.user!.id, req.params.id);
    if (doc === null) throw new HttpError(404, "Not found");
    res.json(doc);
  });

  router.post("/:id/restore", async (req, res) => {
    const result = await repo.restore(req.user!.id, req.params.id);
    if (result.matchedCount === 0) throw new HttpError(404, "Not found");
    res.status(204).end();
  });

  router.delete("/:id", async (req, res) => {
    const doc = await repo.purge(req.user!.id, req.params.id);
    if (doc === null) throw new HttpError(404, "Not found");
    // Every stored note, deleted ones included: the purge removes them all.
    req.log.info({ notes: doc.notes.length }, "application.purged");
    res.status(204).end();
  });

  return router;
}
