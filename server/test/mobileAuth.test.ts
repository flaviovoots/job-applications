import mongoose from "mongoose";
import request from "supertest";
import type { Express } from "express";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { Application } from "../src/applications/model.js";
import { MobileDevice, hashToken } from "../src/auth/devices.js";
import type { Config } from "../src/config.js";
import { createLogger } from "../src/http/logger.js";
import {
  buildInput,
  captureStream,
  connectTestDb,
  disconnectTestDb,
  makeTestApp,
  signIn,
  testConfig,
} from "./helpers.js";

// Requests go out as the phone sends them: JSON, with no Origin and no cookie.

let app: Express;
let config: Config;

beforeAll(async () => {
  await connectTestDb();
  await MobileDevice.init();
});

afterAll(disconnectTestDb);

beforeEach(async () => {
  await MobileDevice.deleteMany({});
  await Application.deleteMany({});
  await sessions().deleteMany({});
  ({ app, config } = makeTestApp());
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

  const refused = { seq: 5, outcome: "notFound" };

  it("on the same phone and account, replaces the hash and keeps lastAppliedSeq and refused", async () => {
    const first = await mobileSignIn(signInBody("alice@example.com"));
    await MobileDevice.updateOne(
      { _id: deviceId },
      { lastAppliedSeq: 5, refused: [refused] },
    );

    const second = await mobileSignIn(signInBody("alice@example.com"));

    expect(second.status).toBe(200);
    expect(second.body.token).not.toBe(first.body.token);
    expect(await MobileDevice.countDocuments()).toBe(1);
    expect(await MobileDevice.findById(deviceId).lean()).toMatchObject({
      tokenHash: hashToken(second.body.token),
      lastAppliedSeq: 5,
      refused: [refused],
    });
  });

  it("on the same phone with another account, replaces the document", async () => {
    await mobileSignIn(signInBody("alice@example.com"));
    await MobileDevice.updateOne(
      { _id: deviceId },
      { lastAppliedSeq: 5, refused: [refused] },
    );

    const res = await mobileSignIn(signInBody("bob@example.com"));

    expect(res.status).toBe(200);
    expect(await MobileDevice.countDocuments()).toBe(1);
    expect(await MobileDevice.findById(deviceId).lean()).toMatchObject({
      userId: "sub-bob@example.com",
      email: "bob@example.com",
      tokenHash: hashToken(res.body.token),
      lastAppliedSeq: 0,
      refused: [],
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

  it("never logs the token or the email, at sign-in or on its use", async () => {
    const res = await mobileSignIn(signInBody("alice@example.com"));
    const token: string = res.body.token;

    await request(app).get("/api/me").set("Authorization", `Bearer ${token}`);

    expect(entries()).toContainEqual(
      expect.objectContaining({
        req: expect.objectContaining({ url: "/api/me" }),
      }),
    );
    expect(lines.join("")).not.toContain(token);
    expect(lines.join("")).not.toContain("@example.com");
  });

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

async function phoneToken(email: string): Promise<string> {
  const res = await mobileSignIn(signInBody(email));
  expect(res.status).toBe(200);
  return res.body.token;
}

function bearer(token: string): string {
  return `Bearer ${token}`;
}

describe("bearer tokens on /api", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("signs in GET /api/me by the token", async () => {
    const token = await phoneToken("alice@example.com");

    const res = await request(app)
      .get("/api/me")
      .set("Authorization", bearer(token));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email: "alice@example.com" });
  });

  it.each(["/api/applications", "/api/export"])(
    "answers GET %s with the token",
    async (path) => {
      const token = await phoneToken("alice@example.com");

      const res = await request(app)
        .get(path)
        .set("Authorization", bearer(token));

      expect(res.status).toBe(200);
    },
  );

  it("creates an application from a POST with the token and no Origin", async () => {
    const token = await phoneToken("alice@example.com");

    const res = await request(app)
      .post("/api/applications")
      .set("Authorization", bearer(token))
      .send(buildInput({ company: "Phone Co" }));

    expect(res.status).toBe(201);
    expect(
      await Application.countDocuments({
        userId: "sub-alice@example.com",
        company: "Phone Co",
      }),
    ).toBe(1);
  });

  it.each([
    ["a wrong token", "Bearer jat_wrong"],
    ["Bearer with nothing after it", "Bearer"],
    ["a Basic header", "Basic x"],
    ["an empty header", ""],
  ])(
    "refuses %s with 401, even with a valid cookie",
    async (_, authorization) => {
      const agent = request.agent(app);
      await signIn(agent, "alice@example.com");
      expect((await agent.get("/api/me")).status).toBe(200);

      const res = await agent
        .get("/api/me")
        .set("Authorization", authorization);

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Not signed in", requestId });
    },
  );

  it("refuses a token replaced by a later sign-in on the same phone", async () => {
    const first = await phoneToken("alice@example.com");
    const second = await phoneToken("alice@example.com");

    const old = await request(app)
      .get("/api/me")
      .set("Authorization", bearer(first));
    const current = await request(app)
      .get("/api/me")
      .set("Authorization", bearer(second));

    expect(old.status).toBe(401);
    expect(current.status).toBe(200);
  });

  it("refuses the first account's token once another signs in on the phone", async () => {
    const alice = await phoneToken("alice@example.com");
    await phoneToken("bob@example.com");

    const res = await request(app)
      .get("/api/me")
      .set("Authorization", bearer(alice));

    expect(res.status).toBe(401);
  });

  it("refuses the token and deletes the device once the email leaves the allowlist", async () => {
    const token = await phoneToken("alice@example.com");

    config.allowedEmails.delete("alice@example.com");
    const res = await request(app)
      .get("/api/me")
      .set("Authorization", bearer(token));

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Not signed in", requestId });
    expect(await MobileDevice.countDocuments()).toBe(0);
  });

  it("refuses a token past its expiresAt that the TTL index hasn't removed yet", async () => {
    const token = await phoneToken("alice@example.com");
    await MobileDevice.updateOne(
      { _id: deviceId },
      { expiresAt: new Date(Date.now() - 1000) },
    );

    const res = await request(app)
      .get("/api/me")
      .set("Authorization", bearer(token));

    expect(res.status).toBe(401);
  });

  it("moves lastSeenAt and expiresAt only once lastSeenAt is over an hour old", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const signedInAt = new Date("2026-12-09T12:00:00.000Z");
    vi.setSystemTime(signedInAt);
    const token = await phoneToken("alice@example.com");
    const me = () =>
      request(app).get("/api/me").set("Authorization", bearer(token));

    vi.setSystemTime(new Date("2026-12-09T13:00:00.000Z"));
    expect((await me()).status).toBe(200);
    expect(await MobileDevice.findById(deviceId)).toMatchObject({
      lastSeenAt: signedInAt,
      expiresAt: new Date(signedInAt.getTime() + ninetyDays),
    });

    const later = new Date("2026-12-09T13:00:01.000Z");
    vi.setSystemTime(later);
    expect((await me()).status).toBe(200);
    expect(await MobileDevice.findById(deviceId)).toMatchObject({
      lastSeenAt: later,
      expiresAt: new Date(later.getTime() + ninetyDays),
    });
  });
});

describe("POST /auth/mobile/logout", () => {
  const appOrigin = testConfig().appOrigin;

  function logout(token: string) {
    return request(app)
      .post("/auth/mobile/logout")
      .set("Authorization", bearer(token))
      .send({});
  }

  it("deletes the device, after which the token gives 401", async () => {
    const token = await phoneToken("alice@example.com");

    const res = await logout(token);

    expect(res.status).toBe(204);
    expect(await MobileDevice.countDocuments()).toBe(0);
    const after = await request(app)
      .get("/api/me")
      .set("Authorization", bearer(token));
    expect(after.status).toBe(401);
  });

  it("leaves the account's other phones signed in", async () => {
    const token = await phoneToken("alice@example.com");
    const otherPhone = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
    const other = await mobileSignIn(
      signInBody("alice@example.com", { deviceId: otherPhone }),
    );

    await logout(token);

    const res = await request(app)
      .get("/api/me")
      .set("Authorization", bearer(other.body.token));
    expect(res.status).toBe(200);
    expect(await MobileDevice.findById(otherPhone)).not.toBeNull();
  });

  it("gives 401 with no token", async () => {
    const res = await request(app)
      .post("/auth/mobile/logout")
      .set("Origin", appOrigin)
      .send({});

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Not signed in", requestId });
  });

  it("gives 401 to a web session's cookie, and keeps the session", async () => {
    const agent = request.agent(app);
    await signIn(agent, "alice@example.com");

    const res = await agent.post("/auth/mobile/logout").send({});

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Not signed in", requestId });
    expect((await agent.get("/api/me")).status).toBe(200);
  });
});
