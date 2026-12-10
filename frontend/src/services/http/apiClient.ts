/**
 * Single HTTP client for the Astrapeidia backend.
 *
 * - One place for base URL, credentials, JSON handling and error normalisation.
 * - Every feature service (auth, cms, admin, ...) is built on top of this client;
 *   components never call `fetch` directly.
 */
export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? window.location.origin
    : 'http://localhost:4000');

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isUnauthorized(error: unknown): boolean {
  return isApiError(error) && error.status === 401;
}

type QueryValue = string | number | boolean | undefined | null;
/** Accepts plain records and typed filter objects (no index signature required). */
type Query = Record<string, QueryValue> | object;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** JSON-serialised body. */
  body?: unknown;
  /** Query-string parameters; `undefined`/`null` entries are skipped. */
  query?: Query;
  headers?: Record<string, string>;
  cache?: RequestCache;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: Query): string {
  const url = new URL(path, API_BASE_URL);
  if (query) {
    for (const [key, value] of Object.entries(query as Record<string, QueryValue>)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

async function parseJsonSafe(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

/** Performs a JSON request and returns the parsed payload, throwing ApiError on non-2xx. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, headers = {}, cache, signal } = options;

  const response = await fetch(buildUrl(path, query), {
    method,
    credentials: 'include',
    cache,
    signal,
    headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    throw new ApiError(payload.message || payload.error || `HTTP ${response.status}`, response.status, payload.code, payload.details);
  }
  return payload as T;
}

/** Downloads a binary/text resource (e.g. CSV export) as a Blob. */
export async function requestBlob(path: string, options: Pick<RequestOptions, 'query' | 'signal'> = {}): Promise<Blob> {
  const response = await fetch(buildUrl(path, options.query), { credentials: 'include', signal: options.signal });
  if (!response.ok) throw new ApiError(`HTTP ${response.status}`, response.status);
  return response.blob();
}

type ScopedOptions = Omit<RequestOptions, 'method' | 'body'>;

/** Creates a client bound to a path prefix (e.g. `/api/admin`). */
export function createScopedClient(prefix: string) {
  const join = (path: string) => `${prefix}${path}`;
  return {
    get: <T>(path: string, options?: ScopedOptions) => request<T>(join(path), { ...options, method: 'GET' }),
    post: <T>(path: string, body?: unknown, options?: ScopedOptions) => request<T>(join(path), { ...options, method: 'POST', body: body ?? {} }),
    put: <T>(path: string, body?: unknown, options?: ScopedOptions) => request<T>(join(path), { ...options, method: 'PUT', body }),
    patch: <T>(path: string, body?: unknown, options?: ScopedOptions) => request<T>(join(path), { ...options, method: 'PATCH', body }),
    delete: <T>(path: string, options?: ScopedOptions) => request<T>(join(path), { ...options, method: 'DELETE' }),
    blob: (path: string, options?: Pick<RequestOptions, 'query' | 'signal'>) => requestBlob(join(path), options),
  };
}

export type ScopedClient = ReturnType<typeof createScopedClient>;
