import type { Db } from "./adapter";

// Step 1 brings a new database to version 1, step 2 brings version 1 to 2,
// and so on. Phones have already run the steps of a released version, so a
// schema change adds a step and never edits an earlier one.
const STEPS = [
  // server_copies.doc is a SyncApplication as JSON.
  `CREATE TABLE server_copies (id TEXT PRIMARY KEY, doc TEXT NOT NULL);
   CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
];

/**
 * Brings the database to the newest version, keeping its rows: runs each step
 * after its `user_version`, in order. A step and its version change commit
 * together, so a failed step leaves the version before it, and the next start
 * tries that step again. Tests pass their own `steps`.
 */
export async function migrate(db: Db, steps: string[] = STEPS): Promise<void> {
  const [{ user_version: current }] = await db.all<{ user_version: number }>(
    "PRAGMA user_version",
  );
  for (let version = current + 1; version <= steps.length; version++) {
    await db.transaction(async (tx) => {
      await tx.exec(steps[version - 1]);
      // A PRAGMA takes no `?` parameters.
      await tx.exec(`PRAGMA user_version = ${version}`);
    });
  }
}
