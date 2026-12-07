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

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const url = path.startsWith("http") ? path : `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers({ Accept: "application/json" });

  if (options.token) headers.set("Authorization", `Token ${options.token}`);
  if (options.organizationId !== undefined && options.organizationId !== null) {
    headers.set("X-Organization-ID", String(options.organizationId));
  }
  if (options.body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(url, {
    method: options.method || "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const raw = await response.text();
  let payload: unknown = null;
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = raw;
    }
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
  const rows: T[] = [];
  let page = 1;
  let hasNext = true;

  while (hasNext && page <= 100) {
    const separator = path.includes("?") ? "&" : "?";
    const payload = await apiRequest<Paginated<T> | T[]>(
      `${path}${separator}page=${page}`,
      { token, organizationId },
    );
    if (Array.isArray(payload)) {
      rows.push(...payload);
      hasNext = false;
    } else {
      rows.push(...payload.results);
      hasNext = Boolean(payload.next);
    }
    page += 1;
  }
  return rows;
}

export async function login(username: string, password: string): Promise<string> {
  const result = await apiRequest<{ auth_token: string }>("/api/v1/token/login/", {
    method: "POST",
    body: { username, password },
  });
  return result.auth_token;
}

export function createRequestContext(token: string, organizationId: number) {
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
