import {
  applyOp,
  type Op,
  type SyncApplication,
} from "../../../shared/sync.js";
import type { Db } from "../db/adapter";
import type { NewOp } from "./outbox";

// What the screens show: each server copy with its queued operations
// replayed on it, in seq order. It's computed at each read and never stored,
// so a sync's new copy and a change still waiting both show.

// The copies, then the queued operations in seq order, from one statement:
// a sync that commits between two reads could show a copy without the
// change it carried, or with that change twice.
const ALL = `
  SELECT 'copy' AS kind, id AS app_id, doc AS json, 0 AS seq FROM server_copies
  UNION ALL
  SELECT 'op', app_id, op, seq FROM outbox
  ORDER BY seq`;

// The same for one application; both `?`s take its id.
const ONE = `
  SELECT 'copy' AS kind, id AS app_id, doc AS json, 0 AS seq FROM server_copies
  WHERE id = ?
  UNION ALL
  SELECT 'op', app_id, op, seq FROM outbox WHERE app_id = ?
  ORDER BY seq`;

type Row = { kind: "copy" | "op"; app_id: string; json: string; seq: number };

function replay(found: Row[]): Map<string, SyncApplication> {
  const apps = new Map<string, SyncApplication>();
  for (const row of found) {
    if (row.kind === "copy") {
      apps.set(row.app_id, JSON.parse(row.json) as SyncApplication);
      continue;
    }
    const op: Op = { ...(JSON.parse(row.json) as NewOp), seq: row.seq };
    const app = applyOp(apps.get(row.app_id) ?? null, op);
    if (app) apps.set(row.app_id, app);
  }
  return apps;
}

/** Every application the phone shows, active and trashed, in no set order. */
export async function listVisible(db: Db): Promise<SyncApplication[]> {
  return [...replay(await db.all<Row>(ALL)).values()];
}

/** One application as the phone shows it, or null when it holds none. */
export async function getVisible(
  db: Db,
  id: string,
): Promise<SyncApplication | null> {
  return replay(await db.all<Row>(ONE, [id, id])).get(id) ?? null;
}
