import type { Paginated } from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export interface RequestOptions {
  token?: string | null;
  organizationId?: number | string | null;
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
}

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

function describeError(payload: unknown, fallback: string): string {
  if (typeof payload === "string" && payload.trim()) return payload;
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (typeof record.detail === "string") return record.detail;
    const messages = Object.entries(record).flatMap(([field, value]) => {
      if (Array.isArray(value)) return value.map((item) => `${field}: ${String(item)}`);
      if (typeof value === "string") return [`${field}: ${value}`];
      return [];
    });
    if (messages.length) return messages.join(" · ");
  }
  return fallback;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = path.startsWith("http")
    ? path
    : `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  const isApiRequest = path.includes("/api/");
  if (isApiRequest && !path.endsWith("/token/login/") && !options.token) {
    throw new ApiError("You are not signed in. Please sign in again.", 401, null);
  }

  const headers = new Headers({ Accept: "application/json" });
  if (options.token) headers.set("Authorization", `Token ${options.token}`);
  if (options.organizationId !== undefined && options.organizationId !== null) {
    headers.set("X-Organization-ID", String(options.organizationId));
  }
  if (options.body !== undefined) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError("Cannot reach the inventory API. Check the API URL and server status.", 0, null);
  }

  const raw = await response.text();
  let payload: unknown = null;
  if (raw) {
    try { payload = JSON.parse(raw); }
    catch { payload = raw; }
  }

  if (!response.ok) {
    throw new ApiError(
      describeError(payload, `Request failed (${response.status})`),
      response.status,
      payload,
    );
  }
  return payload as T;
}

export async function apiList<T>(
  path: string,
  token: string,
  organizationId?: number | string | null,
): Promise<T[]> {
  if (!token) throw new ApiError("You are not signed in. Please sign in again.", 401, null);
  const rows: T[] = [];
  let nextUrl: string | null = path;
  let pageCount = 0;
  const trustedOrigin = new URL(API_BASE).origin;

  while (nextUrl) {
    if (++pageCount > 100) throw new Error("The API returned too many pages.");
    const requestUrl = new URL(nextUrl, API_BASE);
    if (requestUrl.origin !== trustedOrigin) {
      throw new Error("The API returned a pagination link outside the configured API origin. Request blocked.");
    }
    if (!requestUrl.searchParams.has("page")) requestUrl.searchParams.set("page", String(pageCount));
    const payload = await apiRequest<Paginated<T> | T[]>(requestUrl.toString(), { token, organizationId });

    if (Array.isArray(payload)) {
      rows.push(...payload);
      break;
    }
    if (!payload || !Array.isArray(payload.results)) {
      throw new Error("The API returned an unexpected list response.");
    }
    rows.push(...payload.results);
    nextUrl = payload.next;
  }
  return rows;
}

export async function login(username: string, password: string): Promise<string> {
  const result = await apiRequest<{ auth_token: string }>("/api/v1/token/login/", {
    method: "POST",
    body: { username, password },
  });
  if (!result?.auth_token) throw new Error("The login response did not contain an authentication token.");
  return result.auth_token;
}

export function createRequestContext(token: string, organizationId: number) {
  if (!token || !Number.isInteger(organizationId) || organizationId <= 0) {
    throw new Error("A valid authentication token and organization are required.");
  }
  return {
    token,
    organizationId,
    get: <T,>(path: string) => apiRequest<T>(path, { token, organizationId }),
    post: <T,>(path: string, body: unknown) =>
      apiRequest<T>(path, { token, organizationId, method: "POST", body }),
    patch: <T,>(path: string, body: unknown) =>
      apiRequest<T>(path, { token, organizationId, method: "PATCH", body }),
  };
}
