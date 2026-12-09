import mongoose from "mongoose";
import request from "supertest";
import type { Express } from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MobileDevice, hashToken } from "../src/auth/devices.js";
import { createLogger } from "../src/http/logger.js";
import {
  captureStream,
  connectTestDb,
  disconnectTestDb,
  makeTestApp,
} from "./helpers.js";

// Requests go out as the phone sends them: JSON, with no Origin and no cookie.

let app: Express;

beforeAll(async () => {
  await connectTestDb();
  await MobileDevice.init();
});

afterAll(disconnectTestDb);

beforeEach(async () => {
  await MobileDevice.deleteMany({});
  await sessions().deleteMany({});
  ({ app } = makeTestApp());
});

const requestId = expect.stringMatching(/^[0-9a-f-]{36}$/);
const deviceId = "0b9c3f5e-6a1d-4c2b-9e8f-7a6b5c4d3e2f";
const ninetyDays = 90 * 24 * 60 * 60 * 1000;

function sessions() {
  return mongoose.connection.getClient().db().collection("sessions");
}

function mobileSignIn(body: Record<string, unknown>) {
  return request(app).post("/auth/mobile/google").send(body);
}

function signInBody(email: string, overrides: Record<string, unknown> = {}) {
  return {
    idToken: `valid:${email}`,
    deviceId,
    deviceName: "Pixel 9 Pro XL",
    ...overrides,
  };
}

describe("POST /auth/mobile/google", () => {
  it("gives a token and the email, with no cookie and no session", async () => {
    const res = await mobileSignIn(signInBody("alice@example.com"));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      token: expect.stringMatching(/^jat_[A-Za-z0-9_-]{43}$/),
      email: "alice@example.com",
    });
    expect(res.get("Set-Cookie")).toBeUndefined();
    expect(await sessions().countDocuments()).toBe(0);
  });

  it("stores the device with the token's hash, never the token", async () => {
    const res = await mobileSignIn(signInBody("alice@example.com"));
    const token: string = res.body.token;

    const stored = await MobileDevice.findById(deviceId).lean();
    expect(stored).toMatchObject({
      userId: "sub-alice@example.com",
      email: "alice@example.com",
      deviceName: "Pixel 9 Pro XL",
      tokenHash: hashToken(token),
      lastAppliedSeq: 0,
    });
    expect(JSON.stringify(stored)).not.toContain(token);
  });

  it("sets expiresAt 90 days after lastSeenAt", async () => {
    await mobileSignIn(signInBody("alice@example.com"));

    const stored = await MobileDevice.findById(deviceId);
    expect(stored!.expiresAt.getTime() - stored!.lastSeenAt.getTime()).toBe(
      ninetyDays,
    );
  });

  it.each([
    {
      name: "a missing idToken",
      body: signInBody("alice@example.com", { idToken: undefined }),
      status: 400,
      error: "Missing credential",
    },
    {
      name: "an empty idToken",
      body: signInBody("alice@example.com", { idToken: "" }),
      status: 400,
      error: "Missing credential",
    },
    {
      name: "a bad ID token",
      body: signInBody("alice@example.com", { idToken: "not-a-token" }),
      status: 401,
      error: "Invalid sign-in token",
    },
    {
      name: "an unverified email",
      body: signInBody("alice@example.com", {
        idToken: "unverified:alice@example.com",
      }),
      status: 403,
      error: "Not allowed",
    },
    {
      name: "an unlisted account",
      body: signInBody("carol@example.com"),
      status: 403,
      error: "Not allowed",
    },
    {
      name: "a missing deviceId",
      body: signInBody("alice@example.com", { deviceId: undefined }),
      status: 400,
      error: "Invalid device",
    },
    {
      name: "a deviceId that isn't a UUID",
      body: signInBody("alice@example.com", { deviceId: "phone-1" }),
      status: 400,
      error: "Invalid device",
    },
    {
      name: "a missing deviceName",
      body: signInBody("alice@example.com", { deviceName: undefined }),
      status: 400,
      error: "Invalid device",
    },
    {
      name: "a blank deviceName",
      body: signInBody("alice@example.com", { deviceName: "  " }),
      status: 400,
      error: "Invalid device",
    },
    {
      name: "a deviceName over 100 characters",
      body: signInBody("alice@example.com", { deviceName: "x".repeat(101) }),
      status: 400,
      error: "Invalid device",
    },
    {
      name: "a deviceName that isn't a string",
      body: signInBody("alice@example.com", { deviceName: 9 }),
      status: 400,
      error: "Invalid device",
    },
  ])(
    "refuses $name with $status, storing nothing",
    async ({ body, status, error }) => {
      const res = await mobileSignIn(body);

      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error, requestId });
      expect(res.get("Set-Cookie")).toBeUndefined();
      expect(await MobileDevice.countDocuments()).toBe(0);
      expect(await sessions().countDocuments()).toBe(0);
    },
  );

  it("accepts a deviceName of 100 characters", async () => {
    const res = await mobileSignIn(
      signInBody("alice@example.com", { deviceName: "x".repeat(100) }),
    );

    expect(res.status).toBe(200);
  });

  it("on the same phone and account, replaces the hash and keeps lastAppliedSeq", async () => {
    const first = await mobileSignIn(signInBody("alice@example.com"));
    await MobileDevice.updateOne({ _id: deviceId }, { lastAppliedSeq: 5 });

    const second = await mobileSignIn(signInBody("alice@example.com"));

    expect(second.status).toBe(200);
    expect(second.body.token).not.toBe(first.body.token);
    expect(await MobileDevice.countDocuments()).toBe(1);
    expect(await MobileDevice.findById(deviceId)).toMatchObject({
      tokenHash: hashToken(second.body.token),
      lastAppliedSeq: 5,
    });
  });

  it("on the same phone with another account, replaces the document", async () => {
    await mobileSignIn(signInBody("alice@example.com"));
    await MobileDevice.updateOne({ _id: deviceId }, { lastAppliedSeq: 5 });

    const res = await mobileSignIn(signInBody("bob@example.com"));

    expect(res.status).toBe(200);
    expect(await MobileDevice.countDocuments()).toBe(1);
    expect(await MobileDevice.findById(deviceId)).toMatchObject({
      userId: "sub-bob@example.com",
      email: "bob@example.com",
      tokenHash: hashToken(res.body.token),
      lastAppliedSeq: 0,
    });
  });
});

describe("mobile sign-in logs", () => {
  let lines: string[];

  beforeEach(() => {
    const capture = captureStream();
    lines = capture.lines;
    ({ app } = makeTestApp({
      logger: createLogger({ destination: capture.stream }),
    }));
  });

  function entries(): unknown[] {
    return lines.map((line) => JSON.parse(line));
  }

  it("logs auth.signin, with no email in any line", async () => {
    await mobileSignIn(signInBody("alice@example.com"));

    expect(entries()).toContainEqual(
      expect.objectContaining({ msg: "auth.signin" }),
    );
    expect(lines.join("")).not.toContain("@example.com");
  });

  it.each([
    { idToken: "unverified:alice@example.com", reason: "email_unverified" },
    { idToken: "valid:carol@example.com", reason: "not_allowed" },
  ])(
    "logs auth.refused with reason $reason, with no email in any line",
    async ({ idToken, reason }) => {
      await mobileSignIn(signInBody("alice@example.com", { idToken }));

      expect(entries()).toContainEqual(
        expect.objectContaining({ msg: "auth.refused", reason }),
      );
      expect(lines.join("")).not.toContain("@example.com");
    },
  );
});
