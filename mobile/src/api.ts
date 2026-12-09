import type { ApiErrorBody } from "../../shared/api.js";
import { getConfig } from "./config";

/** The server answered with an error status and its JSON error body. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * The app never answered: the network failed, the timeout passed, or
 * something else answered (Render's loading page, a proxy's error page).
 */
export class NetworkError extends Error {
  constructor(cause?: unknown) {
    super("Couldn't reach the server.", { cause });
    this.name = "NetworkError";
  }
}

/** Long enough for Render's free plan to wake the server. */
export const TIMEOUT_MS = 90_000;

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string;
}

export async function apiFetch<T>(
  path: string,
  { method = "GET", body, token }: ApiFetchOptions = {},
): Promise<T> {
  const { apiUrl } = getConfig();

  // POST and PATCH always carry JSON, so the write guard never answers 415.
  const sendsBody =
    body !== undefined || method === "POST" || method === "PATCH";
  const headers: Record<string, string> = {};
  if (sendsBody) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let res: Response;
    try {
      res = await fetch(`${apiUrl}${path}`, {
        method,
        headers,
        body: sendsBody ? JSON.stringify(body ?? {}) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      throw new NetworkError(err);
    }

    if (res.status === 204) return undefined as T;

    const isJson =
      res.headers.get("Content-Type")?.startsWith("application/json") ?? false;
    if (!isJson) throw new NetworkError();

    let data: unknown;
    try {
      data = await res.json();
    } catch (err) {
      throw new NetworkError(err);
    }

    if (!res.ok) {
      const { error } = data as ApiErrorBody;
      throw new ApiError(res.status, error);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}
