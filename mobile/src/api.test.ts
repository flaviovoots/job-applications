import { ApiError, apiFetch, NetworkError } from "./api";
import { getConfig } from "./config";

jest.mock("./config");

const API = "http://192.168.1.20:3000";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function mockFetch(response: Response) {
  return jest.spyOn(globalThis, "fetch").mockResolvedValue(response);
}

beforeEach(() => {
  jest.mocked(getConfig).mockReturnValue({
    apiUrl: API,
    googleClientId: "1234-abc.apps.googleusercontent.com",
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("apiFetch", () => {
  it("sends a GET to the API's address and returns the parsed body", async () => {
    const fetchSpy = mockFetch(jsonResponse(200, { email: "a@example.com" }));

    await expect(apiFetch("/api/me")).resolves.toEqual({
      email: "a@example.com",
    });
    expect(fetchSpy).toHaveBeenCalledWith(`${API}/api/me`, {
      method: "GET",
      headers: {},
      body: undefined,
      signal: expect.any(AbortSignal),
    });
  });

  it("sends the token as a bearer token", async () => {
    const fetchSpy = mockFetch(jsonResponse(200, { email: "a@example.com" }));

    await apiFetch("/api/me", { token: "tok-1" });

    expect(fetchSpy).toHaveBeenCalledWith(
      `${API}/api/me`,
      expect.objectContaining({ headers: { Authorization: "Bearer tok-1" } }),
    );
  });

  it("sends a POST's body as JSON", async () => {
    const fetchSpy = mockFetch(jsonResponse(200, { token: "tok-1" }));

    await apiFetch("/auth/mobile/google", {
      method: "POST",
      body: { idToken: "id-1" },
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      `${API}/auth/mobile/google`,
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"idToken":"id-1"}',
      }),
    );
  });

  // The write guard answers 415 to a POST without JSON.
  it("sends {} on a POST without a body", async () => {
    const fetchSpy = mockFetch(new Response(null, { status: 204 }));

    await apiFetch("/auth/mobile/logout", { method: "POST", token: "tok-1" });

    expect(fetchSpy).toHaveBeenCalledWith(
      `${API}/auth/mobile/logout`,
      expect.objectContaining({
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer tok-1",
        },
        body: "{}",
      }),
    );
  });

  it("resolves a 204 to undefined", async () => {
    mockFetch(new Response(null, { status: 204 }));

    await expect(
      apiFetch("/auth/mobile/logout", { method: "POST" }),
    ).resolves.toBeUndefined();
  });

  it.each([
    [401, "Sign in again"],
    [403, "Forbidden"],
    [500, "Something went wrong"],
  ])(
    "throws an ApiError with the status and the server's message on a %i",
    async (status, error) => {
      mockFetch(jsonResponse(status, { error, requestId: "req-1" }));

      const failure = apiFetch("/api/me", { token: "tok-1" });

      await expect(failure).rejects.toBeInstanceOf(ApiError);
      await expect(failure).rejects.toMatchObject({ status, message: error });
    },
  );

  it("throws a NetworkError when the request fails", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new TypeError("Network request failed"));

    await expect(apiFetch("/api/me")).rejects.toBeInstanceOf(NetworkError);
  });

  // Render's loading page or a proxy's error page: the app never answered.
  it.each([200, 502])(
    "throws a NetworkError on an HTML answer with status %i",
    async (status) => {
      mockFetch(
        new Response("<!doctype html><p>Loading</p>", {
          status,
          headers: { "Content-Type": "text/html" },
        }),
      );

      await expect(apiFetch("/api/me")).rejects.toBeInstanceOf(NetworkError);
    },
  );

  it("throws a NetworkError when a JSON answer doesn't parse", async () => {
    mockFetch(
      new Response("{not json", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(apiFetch("/api/me")).rejects.toBeInstanceOf(NetworkError);
  });

  // Render's free plan can take close to a minute to wake the server.
  it("gives up after 90 seconds with a NetworkError", async () => {
    jest.useFakeTimers();
    jest.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );

    let settled = false;
    const failure = apiFetch("/api/me").finally(() => {
      settled = true;
    });
    failure.catch(() => {});

    await jest.advanceTimersByTimeAsync(89_999);
    expect(settled).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    await expect(failure).rejects.toBeInstanceOf(NetworkError);
  });

  it("clears its timer once the answer arrives", async () => {
    jest.useFakeTimers();
    mockFetch(jsonResponse(200, { email: "a@example.com" }));

    await apiFetch("/api/me");

    expect(jest.getTimerCount()).toBe(0);
  });

  it("lets a missing variable's error through, without a request", async () => {
    const missing = new Error("Missing EXPO_PUBLIC_API_URL");
    jest.mocked(getConfig).mockImplementation(() => {
      throw missing;
    });
    const fetchSpy = jest.spyOn(globalThis, "fetch");

    await expect(apiFetch("/api/me")).rejects.toBe(missing);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
