import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";

import type { Db } from "./adapter";
import { migrate } from "./schema";

// A write waits up to 5 seconds for another connection's to end, instead of
// failing at once with "database is locked". Each connection sets its own.
const BUSY_TIMEOUT = "PRAGMA busy_timeout = 5000";

/** Opens the phone's database, brought to the newest schema version. */
export async function openDatabase(): Promise<Db> {
  const database = await openDatabaseAsync("jobs.db");
  await database.execAsync(BUSY_TIMEOUT);
  // With a write-ahead log, the screens can read while a sync commits; with
  // the default journal, a read in progress makes that commit fail.
  await database.execAsync("PRAGMA journal_mode = WAL");

  const db: Db = {
    ...statements(database),
    async transaction<T>(fn: (tx: Db) => Promise<T>) {
      let result: T | undefined;
      // Runs on a connection of its own, so writes made outside `fn`
      // meanwhile can't end up inside the transaction.
      await database.withExclusiveTransactionAsync(async (txn) => {
        await txn.execAsync(BUSY_TIMEOUT);
        result = await fn({
          ...statements(txn),
          transaction: () =>
            Promise.reject(new Error("Already in a transaction")),
        });
      });
      return result as T;
    },
  };
  await migrate(db);
  return db;
}

/** The Db calls that run one statement or script, on the given connection. */
function statements(
  connection: SQLiteDatabase,
): Pick<Db, "exec" | "run" | "all"> {
  return {
    exec: (sql) => connection.execAsync(sql),
    async run(sql, params = []) {
      await connection.runAsync(sql, params);
    },
    all: (sql, params = []) => connection.getAllAsync(sql, params),
  };
}
