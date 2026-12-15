/** A value SQLite binds to a `?` placeholder. */
export type SqlValue = string | number | null;

/**
 * The SQL calls the app makes. expo-sqlite implements it on the phone and
 * node:sqlite in the tests, so both run the same statements.
 */
export interface Db {
  /** Runs statements without parameters, one or several (schema, PRAGMA). */
  exec(sql: string): Promise<void>;
  /** Runs one statement, binding `params` to its `?`s by position. */
  run(sql: string, params?: SqlValue[]): Promise<void>;
  /** Runs one query and gives its rows as plain objects. */
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /**
   * Runs `fn` in a transaction: commits when it resolves, rolls back and
   * rethrows when it throws. Inside, `fn` uses the `Db` it is handed, never
   * the outer one: expo-sqlite runs an exclusive transaction on its own
   * connection.
   */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}
