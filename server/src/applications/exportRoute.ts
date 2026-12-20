import { Router } from "express";
import { formatDay, parseDay } from "../../../shared/dates.js";
import * as repo from "./repo.js";

// The day in the filename: the client's local date when parseDay() accepts
// it, or else the server's UTC date. Either way it is a plain YYYY-MM-DD, so
// nothing from the query reaches the header unchecked.
function fileDay(date: unknown, now: Date): string {
  if (typeof date === "string" && typeof parseDay(date, now) !== "string") {
    return date;
  }
  return formatDay(now);
}

// Mounted on /api/export after requireAuth, so req.user is always set.
export function exportRouter(): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const now = new Date();
    const applications = await repo.exportAll(req.user!.id);
    const filename = `job-applications-${fileDay(req.query.date, now)}.json`;
    // Set by hand: res.attachment() leaves a plain filename unquoted.
    res.set("Content-Disposition", `attachment; filename="${filename}"`);
    res.type("json");
    // Indented, so the file reads in a text editor.
    const file = { exportedAt: now.toISOString(), applications };
    res.send(JSON.stringify(file, null, 2));
  });

  return router;
}
