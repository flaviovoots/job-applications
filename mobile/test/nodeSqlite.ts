/// <reference types="node" />
// Only the tests run on Node; the app itself has React Native's types.
import { DatabaseSync } from "node:sqlite";

import type { Db } from "../src/db/adapter";

/**
 * A new in-memory database behind the app's Db interface, for tests: the same
 * SQL the phone runs through expo-sqlite, on Node's built-in SQLite.
 */
export function openNodeDb(): Db {
  const db = new DatabaseSync(":memory:");

  const nodeDb: Db = {
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params = []) {
      db.prepare(sql).run(...params);
    },
    async all<T>(sql: string, params: Parameters<Db["all"]>[1] = []) {
      // node:sqlite gives objects without a prototype; the app's rows are
      // plain objects, as expo-sqlite gives them.
      return db
        .prepare(sql)
        .all(...params)
        .map((row) => ({ ...row }) as T);
    },
    async transaction(fn) {
      db.exec("BEGIN");
      try {
        const result = await fn(nodeDb);
        db.exec("COMMIT");
        return result;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
  return nodeDb;
}
