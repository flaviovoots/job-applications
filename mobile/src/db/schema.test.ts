import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "./adapter";
import { migrate } from "./schema";

async function version(db: Db): Promise<number> {
  const [row] = await db.all<{ user_version: number }>("PRAGMA user_version");
  return row.user_version;
}

async function tables(db: Db): Promise<string[]> {
  const rows = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  return rows.map((row) => row.name);
}

describe("migrate", () => {
  it("brings a new database to version 1, with its two tables", async () => {
    const db = openNodeDb();

    await migrate(db);

    expect(await version(db)).toBe(1);
    expect(await tables(db)).toEqual(["meta", "server_copies"]);
  });

  it("changes nothing in a database already up to date", async () => {
    const db = openNodeDb();
    await migrate(db);
    await db.run("INSERT INTO server_copies (id, doc) VALUES (?, ?)", [
      "a",
      "{}",
    ]);

    await migrate(db);

    expect(await version(db)).toBe(1);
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
