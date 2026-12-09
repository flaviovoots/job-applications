import express from "express";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { errorHandler } from "../src/http/errors.js";
import { createLogger, httpLoggerOptions } from "../src/http/logger.js";
import { writeGuard } from "../src/http/security.js";

const appOrigin = "http://localhost:5173";

const app = express();
app.use(pinoHttp(httpLoggerOptions(createLogger({ level: "silent" }))));
app.use(writeGuard(appOrigin));
app.all(["/", "/auth/mobile/google"], (_req, res) => {
  res.status(204).end();
});
app.use(errorHandler);

const requestId = expect.stringMatching(/^[0-9a-f-]{36}$/);
const forbidden = { error: "Forbidden", requestId };

describe("writeGuard", () => {
  it("refuses a form-encoded POST with 415", async () => {
    const res = await request(app)
      .post("/")
      .set("Origin", appOrigin)
      .type("form")
      .send("a=1");

    expect(res.status).toBe(415);
    expect(res.body).toEqual({ error: "Send JSON", requestId });
  });

  it("refuses a POST from a foreign Origin with 403", async () => {
    const res = await request(app)
      .post("/")
      .set("Origin", "https://evil.example.com")
      .send({});

    expect(res.status).toBe(403);
    expect(res.body).toEqual(forbidden);
  });

  it.each(["post", "delete"] as const)(
    "refuses a %s with no Origin with 403",
    async (method) => {
      const res = await request(app)[method]("/").send({});

      expect(res.status).toBe(403);
      expect(res.body).toEqual(forbidden);
    },
  );

  it("lets a GET with no Origin through", async () => {
    const res = await request(app).get("/");

    expect(res.status).toBe(204);
  });
});

// Phone requests have no Origin.
describe("writeGuard's skips for the phone", () => {
  it.each(["post", "delete"] as const)(
    "lets a %s with a Bearer token and no Origin through",
    async (method) => {
      const res = await request(app)
        [method]("/")
        .set("Authorization", "Bearer x")
        .send({});

      expect(res.status).toBe(204);
    },
  );

  it("still refuses a form-encoded POST with a Bearer token with 415", async () => {
    const res = await request(app)
      .post("/")
      .set("Authorization", "Bearer x")
      .type("form")
      .send("a=1");

    expect(res.status).toBe(415);
    expect(res.body).toEqual({ error: "Send JSON", requestId });
  });

  it("lets a JSON POST to /auth/mobile/google with no Origin through", async () => {
    const res = await request(app).post("/auth/mobile/google").send({});

    expect(res.status).toBe(204);
  });

  it("still refuses a form-encoded POST to /auth/mobile/google with 415", async () => {
    const res = await request(app)
      .post("/auth/mobile/google")
      .type("form")
      .send("a=1");

    expect(res.status).toBe(415);
    expect(res.body).toEqual({ error: "Send JSON", requestId });
  });

  it.each([
    ["a cookie", "Cookie", "sid=abc"],
    ["Authorization: Basic", "Authorization", "Basic x"],
  ])(
    "still refuses a POST with %s and no Origin with 403",
    async (_, name, value) => {
      const res = await request(app).post("/").set(name, value).send({});

      expect(res.status).toBe(403);
      expect(res.body).toEqual(forbidden);
    },
  );

  it("still refuses the web sign-in, /auth/google, with no Origin with 403", async () => {
    const res = await request(app).post("/auth/google").send({});

    expect(res.status).toBe(403);
    expect(res.body).toEqual(forbidden);
  });
});
