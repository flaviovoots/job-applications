import type { Op, OpOutcome } from "../../../shared/sync.js";
import type { Db } from "../db/adapter";

// The changes the server refused, kept with the text that was typed until
// the user dismisses them on the Sync problems screen.

/** A refused change, as the Sync problems screen shows it. */
export type SyncProblem = {
  id: number;
  appId: string;
  /** The operation as it was sent. */
  op: Op;
  outcome: Extract<OpOutcome, "rejected" | "notFound">;
  /** Why it was refused, for the user. */
  message: string;
  /** The company and role the phone showed, as "Acme – Engineer". */
  application: string;
  /** When the phone got the answer. */
  at: string;
};

/** A problem before it's stored: the table gives its id. */
export type NewProblem = Omit<SyncProblem, "id" | "appId">;

/** Stores the problem; its application id is the operation's. */
export async function addProblem(db: Db, problem: NewProblem): Promise<void> {
  const { op, outcome, message, application, at } = problem;
  await db.run(
    `INSERT INTO sync_problems (app_id, op, outcome, message, at, application)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [op.appId, JSON.stringify(op), outcome, message, at, application],
  );
}

type Row = Omit<SyncProblem, "appId" | "op"> & { app_id: string; op: string };

/** Every open problem, the newest first. */
export async function listProblems(db: Db): Promise<SyncProblem[]> {
  const rows = await db.all<Row>(
    `SELECT id, app_id, op, outcome, message, at, application
     FROM sync_problems ORDER BY id DESC`,
  );
  return rows.map(({ app_id, op, ...rest }) => ({
    ...rest,
    appId: app_id,
    op: JSON.parse(op) as Op,
  }));
}

/** Deletes the problem; an unknown id is skipped. */
export async function dismissProblem(db: Db, id: number): Promise<void> {
  await db.run("DELETE FROM sync_problems WHERE id = ?", [id]);
}

/** How many problems are open. */
export async function countProblems(db: Db): Promise<number> {
  const [row] = await db.all<{ n: number }>(
    "SELECT COUNT(*) AS n FROM sync_problems",
  );
  return row.n;
}
