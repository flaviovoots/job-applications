import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "./adapter";
import { migrate, STEPS } from "./schema";

async function version(db: Db): Promise<number> {
  const [row] = await db.all<{ user_version: number }>("PRAGMA user_version");
  return row.user_version;
}

// The app's tables, without SQLite's own (sqlite_sequence, for AUTOINCREMENT).
async function tables(db: Db): Promise<string[]> {
  const rows = await db.all<{ name: string }>(
    `SELECT name FROM sqlite_master
     WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
  );
  return rows.map((row) => row.name);
}

type Column = { name: string; type: string; notnull: number; pk: number };

async function columns(db: Db, table: string): Promise<Column[]> {
  const rows = await db.all<Column>(`PRAGMA table_info(${table})`);
  return rows.map(({ name, type, notnull, pk }) => ({
    name,
    type,
    notnull,
    pk,
  }));
}

// Whether the table's key is AUTOINCREMENT, so a deleted row's number is
// never given again.
async function autoincrement(db: Db, table: string): Promise<boolean> {
  const [row] = await db.all<{ sql: string }>(
    "SELECT sql FROM sqlite_master WHERE name = ?",
    [table],
  );
  return /AUTOINCREMENT/i.test(row.sql);
}

describe("migrate", () => {
  it("brings a new database to version 2, with its four tables", async () => {
    const db = openNodeDb();

    await migrate(db);

    expect(await version(db)).toBe(2);
    expect(await tables(db)).toEqual([
      "meta",
      "outbox",
      "server_copies",
      "sync_problems",
    ]);
  });

  it("creates the queue and the problems as the design describes them", async () => {
    const db = openNodeDb();

    await migrate(db);

    const key = { name: "", type: "INTEGER", notnull: 0, pk: 1 };
    const text = (name: string) => ({ name, type: "TEXT", notnull: 1, pk: 0 });
    expect(await columns(db, "outbox")).toEqual([
      { ...key, name: "seq" },
      text("app_id"),
      text("op"),
    ]);
    expect(await columns(db, "sync_problems")).toEqual([
      { ...key, name: "id" },
      text("app_id"),
      text("op"),
      text("outcome"),
      text("message"),
      text("at"),
      text("application"),
    ]);
    expect(await autoincrement(db, "outbox")).toBe(true);
    expect(await autoincrement(db, "sync_problems")).toBe(true);
  });

  it("brings Stage M2's database to version 2, keeping its copies and meta", async () => {
    const db = openNodeDb();
    await migrate(db, STEPS.slice(0, 1));
    await db.run("INSERT INTO server_copies (id, doc) VALUES (?, ?)", [
      "a",
      "{}",
    ]);
    await db.run("INSERT INTO meta (key, value) VALUES (?, ?)", [
      "email",
      "a@example.com",
    ]);

    await migrate(db);

    expect(await version(db)).toBe(2);
    expect(await tables(db)).toEqual([
      "meta",
      "outbox",
      "server_copies",
      "sync_problems",
    ]);
    expect(await db.all("SELECT * FROM server_copies")).toEqual([
      { id: "a", doc: "{}" },
    ]);
    expect(await db.all("SELECT * FROM meta")).toEqual([
      { key: "email", value: "a@example.com" },
    ]);
  });

  it("changes nothing in a database already up to date", async () => {
    const db = openNodeDb();
    await migrate(db);
    await db.run("INSERT INTO server_copies (id, doc) VALUES (?, ?)", [
      "a",
      "{}",
    ]);

    await migrate(db);

    expect(await version(db)).toBe(2);
    expect(await db.all("SELECT * FROM server_copies")).toEqual([
      { id: "a", doc: "{}" },
    ]);
  });

  it("runs only the steps after the database's version, keeping its rows", async () => {
    const db = openNodeDb();
    const first = "CREATE TABLE one (id TEXT)";
    await migrate(db, [first]);
    await db.run("INSERT INTO one (id) VALUES (?)", ["a"]);

    await migrate(db, [first, "CREATE TABLE two (id TEXT)"]);

    expect(await version(db)).toBe(2);
    expect(await tables(db)).toEqual(["one", "two"]);
    expect(await db.all("SELECT * FROM one")).toEqual([{ id: "a" }]);
  });

  it("stays at the last version that worked when a step fails", async () => {
    const db = openNodeDb();

    await expect(
      migrate(db, [
        "CREATE TABLE one (id TEXT)",
        "CREATE TABLE two (id TEXT); INSERT INTO missing VALUES (1)",
      ]),
    ).rejects.toThrow("no such table: missing");

    expect(await version(db)).toBe(1);
    expect(await tables(db)).toEqual(["one"]);
  });
});
