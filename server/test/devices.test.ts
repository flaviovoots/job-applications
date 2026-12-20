import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MobileDevice, hashToken, makeToken } from "../src/auth/devices.js";
import { connectTestDb, disconnectTestDb } from "./helpers.js";

describe("makeToken", () => {
  it("gives jat_ and 43 base64url characters (32 random bytes)", () => {
    expect(makeToken()).toMatch(/^jat_[A-Za-z0-9_-]{43}$/);
  });

  it("gives a different token on each call", () => {
    expect(makeToken()).not.toBe(makeToken());
  });
});

describe("hashToken", () => {
  it("gives the token's SHA-256 in hex", () => {
    // The standard SHA-256 test vector for "abc".
    expect(hashToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("MobileDevice", () => {
  beforeAll(async () => {
    await connectTestDb();
    await MobileDevice.init();
  });

  afterAll(disconnectTestDb);

  beforeEach(async () => {
    await MobileDevice.deleteMany({});
  });

  function device(id: string, tokenHash: string) {
    const now = new Date();
    return {
      _id: id,
      userId: "sub-alice@example.com",
      email: "alice@example.com",
      deviceName: "Pixel 9 Pro XL",
      tokenHash,
      lastSeenAt: now,
      expiresAt: now,
    };
  }

  it("lives in mobiledevices, keyed by the phone's device id", async () => {
    const id = "0b9c3f5e-6a1d-4c2b-9e8f-7a6b5c4d3e2f";
    await MobileDevice.create(device(id, hashToken("one")));

    const stored = await MobileDevice.collection.findOne({});
    expect(MobileDevice.collection.collectionName).toBe("mobiledevices");
    expect(stored?._id).toBe(id);
  });

  it("starts lastAppliedSeq at 0 and refused empty, and sets createdAt", async () => {
    const created = await MobileDevice.create(
      device("device-1", hashToken("one")),
    );

    expect(created.lastAppliedSeq).toBe(0);
    expect(created.refused).toHaveLength(0);
    expect(created.createdAt).toBeInstanceOf(Date);
  });

  it("keeps a refused result as the sync gave it", async () => {
    const result = {
      seq: 3,
      outcome: "rejected",
      error: "Check the fields",
      fields: { company: "Required" },
    };
    await MobileDevice.create({
      ...device("device-1", hashToken("one")),
      refused: [result, { seq: 4, outcome: "notFound" }],
    });

    const stored = await MobileDevice.collection.findOne({});
    expect(stored?.refused).toEqual([result, { seq: 4, outcome: "notFound" }]);
  });

  // A device signed in before refused existed has no such field.
  it("reads a document without refused as an empty list", async () => {
    await MobileDevice.collection.insertOne(
      device("device-1", hashToken("one")) as never,
    );

    const found = await MobileDevice.findById("device-1");
    expect(found?.refused).toHaveLength(0);
  });

  it("has a unique index on tokenHash", async () => {
    const indexes = await MobileDevice.collection.listIndexes().toArray();

    expect(indexes).toContainEqual(
      expect.objectContaining({ key: { tokenHash: 1 }, unique: true }),
    );
    await MobileDevice.create(device("device-1", hashToken("same")));
    await expect(
      MobileDevice.create(device("device-2", hashToken("same"))),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("has a TTL index that removes a document at its expiresAt", async () => {
    const indexes = await MobileDevice.collection.listIndexes().toArray();

    expect(indexes).toContainEqual(
      expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }),
    );
  });
});
