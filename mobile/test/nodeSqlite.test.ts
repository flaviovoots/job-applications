import { openNodeDb } from "./nodeSqlite";

const CREATE = "CREATE TABLE items (id TEXT PRIMARY KEY, n INTEGER, note TEXT)";
const INSERT = "INSERT INTO items (id, n, note) VALUES (?, ?, ?)";

describe("the node:sqlite adapter", () => {
  it("gives back rows written with run, as plain objects, binding by position", async () => {
    const db = openNodeDb();
    await db.exec(CREATE);
    await db.run(INSERT, ["a", 1, null]);
    await db.run(INSERT, ["b", 2, "two"]);

    const rows = await db.all(
      "SELECT * FROM items WHERE n >= ? ORDER BY id",
      [1],
    );

    expect(rows).toStrictEqual([
      { id: "a", n: 1, note: null },
      { id: "b", n: 2, note: "two" },
    ]);
  });

  it("commits a transaction whose function resolves, giving its result", async () => {
    const db = openNodeDb();
    await db.exec(CREATE);

    const result = await db.transaction(async (tx) => {
      await tx.run(INSERT, ["a", 1, null]);
      return "done";
    });

    expect(result).toBe("done");
    expect(await db.all("SELECT id FROM items")).toEqual([{ id: "a" }]);
  });

  it("rolls back what a throwing function wrote, and passes its error on", async () => {
    const db = openNodeDb();
    await db.exec(CREATE);

    await expect(
      db.transaction(async (tx) => {
        await tx.run(INSERT, ["a", 1, null]);
        await tx.run(INSERT, ["b", 2, null]);
        throw new Error("Write failed");
      }),
    ).rejects.toThrow("Write failed");

    expect(await db.all("SELECT id FROM items")).toEqual([]);
  });
});
