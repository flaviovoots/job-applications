import type { Op } from "../../../shared/sync.js";
import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { migrate } from "../db/schema";
import {
  addProblem,
  countProblems,
  dismissProblem,
  listProblems,
  type NewProblem,
} from "./problems";

const nextStep: Op = {
  v: 1,
  seq: 4,
  type: "set",
  appId: "app-1",
  occurredAt: "2026-12-20T09:00:00.000Z",
  field: "nextStep",
  from: null,
  to: "Call back on Monday",
};
const trash: Op = {
  v: 1,
  seq: 5,
  type: "trash",
  appId: "app-2",
  occurredAt: "2026-12-20T09:01:00.000Z",
};

const refusedEdit: NewProblem = {
  op: nextStep,
  outcome: "rejected",
  message: "Next step: At most 1,000 characters",
  application: "Acme – Engineer",
  at: "2026-12-20T09:05:00.000Z",
};
const deletedForever: NewProblem = {
  op: trash,
  outcome: "notFound",
  message: "It was deleted forever on another device.",
  application: "Globex – Analyst",
  at: "2026-12-20T09:05:00.000Z",
};

let db: Db;

beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
});

describe("addProblem and listProblems", () => {
  it("give each problem back whole, newest first, with its id and application id", async () => {
    await addProblem(db, refusedEdit);
    await addProblem(db, deletedForever);

    expect(await listProblems(db)).toEqual([
      { ...deletedForever, id: 2, appId: "app-2" },
      { ...refusedEdit, id: 1, appId: "app-1" },
    ]);
  });

  it("list none when there are none", async () => {
    expect(await listProblems(db)).toEqual([]);
  });
});

describe("dismissProblem and countProblems", () => {
  it("delete only the problem with the id", async () => {
    await addProblem(db, refusedEdit);
    await addProblem(db, deletedForever);

    await dismissProblem(db, 1);

    expect((await listProblems(db)).map((problem) => problem.id)).toEqual([2]);
    expect(await countProblems(db)).toBe(1);
  });

  it("count none when there are none", async () => {
    expect(await countProblems(db)).toBe(0);
  });
});
