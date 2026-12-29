/**
 * Single HTTP client for the Astrapeidia backend.
 *
 * - One place for base URL, credentials, JSON/FormData handling and error normalisation.
 * - Every feature service (auth, cms, lessonCms, admin, ...) is built on top of this client;
 *   components never call `fetch` directly.
 */
const envBaseUrl =
  typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string | undefined> }).env
    ? (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL
    : undefined;

export const API_BASE_URL: string =
  envBaseUrl ||
  (typeof window !== 'undefined'
    ? window.location.hostname === '127.0.0.1'
      ? 'http://127.0.0.1:4000'
      : window.location.hostname === 'localhost'
        ? 'http://localhost:4000'
        : window.location.origin
    : 'http://localhost:4000');

/**
 * Resolves a backend-relative URL (such as `/api/media/questions/{filename}`)
 * against `API_BASE_URL` so media loads consistently in both Dev and Production,
 * while preserving external `https://` URLs as-is.
 */
export function resolveApiUrl(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) {
    return new URL(trimmed, API_BASE_URL).toString();
  }
  return trimmed;
}

const DEFAULT_STATUS_MESSAGES: Record<number, string> = {
  400: 'Dữ liệu gửi lên không hợp lệ.',
  401: 'Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy tài nguyên yêu cầu.',
  408: 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.',
  409: 'Dữ liệu xung đột hoặc đang được sử dụng. Hãy tải lại trước khi thử lại.',
  413: 'Tệp tải lên vượt quá giới hạn dung lượng cho phép của máy chủ.',
  422: 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường thông tin.',
  503: 'Dịch vụ lưu trữ hoặc máy chủ tạm thời không khả dụng. Vui lòng thử lại sau.',
};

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

export function isForbidden(error: unknown): boolean {
  return isApiError(error) && error.status === 403;
}

export function isNotFound(error: unknown): boolean {
  return isApiError(error) && error.status === 404;
}

export function isConflict(error: unknown): boolean {
  return isApiError(error) && error.status === 409;
}

export function isValidationError(error: unknown): boolean {
  return isApiError(error) && (error.status === 422 || (error.status === 400 && error.code === 'VALIDATION_ERROR'));
}

export function isServiceUnavailable(error: unknown): boolean {
  return isApiError(error) && error.status === 503;
}

export function formatApiError(error: unknown, fallback = 'Không thể thực hiện thao tác.'): string {
  if (isApiError(error)) {
    if (error.details && typeof error.details === 'object') {
      const detailText = Object.values(error.details as Record<string, unknown>)
        .flat()
        .map((v) => String(v))
        .filter(Boolean)
        .join(' ');
      if (detailText) return `${error.message}: ${detailText}`;
    }
    return error.message || DEFAULT_STATUS_MESSAGES[error.status] || fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

type QueryValue = string | number | boolean | undefined | null;
/** Accepts plain records and typed filter objects (no index signature required). */
type Query = Record<string, QueryValue> | object;

export interface UnauthorizedEvent {
  path: string;
  status: 401;
  code?: string;
  message: string;
}

export type UnauthorizedHandler = (event: UnauthorizedEvent) => void;

const AUTH_401_EXCLUDED_PATHS = new Set<string>([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/activate',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/resend-otp',
  '/api/auth/logout',
  '/api/auth/dev-otp',
]);

let globalUnauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Registers a single app-level handler invoked when any non-auth API request returns HTTP 401.
 * Returns a disposer function suitable for React `useEffect` cleanup.
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): () => void {
  globalUnauthorizedHandler = handler;
  return () => {
    if (globalUnauthorizedHandler === handler) {
      globalUnauthorizedHandler = null;
    }
  };
}

/**
 * Determines whether a 401 response for `path` should notify the global session-expiration handler.
 * Public auth endpoints (login/register/activate/reset/otp) and explicit opt-outs are excluded.
 */
export function shouldNotifyUnauthorized(path: string, skipUnauthorizedHandler?: boolean): boolean {
  if (skipUnauthorizedHandler) return false;
  let pathname = path.trim();
  try {
    pathname = new URL(pathname, API_BASE_URL).pathname;
  } catch {
    pathname = pathname.split('?')[0] ?? pathname;
  }
  return !AUTH_401_EXCLUDED_PATHS.has(pathname);
}

function notifyUnauthorized(path: string, error: ApiError, skipUnauthorizedHandler?: boolean): void {
  if (error.status !== 401 || !globalUnauthorizedHandler) return;
  if (!shouldNotifyUnauthorized(path, skipUnauthorizedHandler)) return;
  try {
    globalUnauthorizedHandler({
      path,
      status: 401,
      code: error.code,
      message: error.message,
    });
  } catch {
    // Handler failures must never mask the original ApiError.
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** JSON-serialised payload or FormData for multipart/form-data upload. */
  body?: unknown;
  /** Query-string parameters; `undefined`/`null` entries are skipped. */
  query?: Query;
  headers?: Record<string, string>;
  cache?: RequestCache;
  signal?: AbortSignal;
  /** Optional request timeout in milliseconds. */
  timeoutMs?: number;
  /** Opt out of notifying the global 401 unauthorized handler (e.g. silent guest session probe). */
  skipUnauthorizedHandler?: boolean;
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

function stripContentTypeHeader(headers: Record<string, string>): Record<string, string> {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== 'content-type') {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

async function parseJsonSafe(response: Response): Promise<Record<string, unknown>> {
  try {
    const data = await response.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Performs a JSON or multipart FormData request and returns parsed JSON, throwing ApiError on non-2xx. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, headers = {}, cache, signal, timeoutMs, skipUnauthorizedHandler } = options;

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const requestHeaders =
    body === undefined
      ? headers
      : isFormData
        ? stripContentTypeHeader(headers)
        : { 'Content-Type': 'application/json', ...headers };

  const requestBody: BodyInit | undefined =
    body === undefined ? undefined : isFormData ? body : JSON.stringify(body);

  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onExternalAbort: (() => void) | undefined;
  let timedOut = false;
  let effectiveSignal = signal;

  if (typeof timeoutMs === 'number' && timeoutMs > 0) {
    controller = new AbortController();
    effectiveSignal = controller.signal;
    if (signal) {
      if (signal.aborted) {
        controller.abort();
      } else {
        onExternalAbort = () => controller?.abort();
        signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }
    timer = setTimeout(() => {
      timedOut = true;
      controller?.abort();
    }, timeoutMs);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      credentials: 'include',
      cache,
      signal: effectiveSignal,
      headers: requestHeaders,
      body: requestBody,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError(DEFAULT_STATUS_MESSAGES[408], 408, 'REQUEST_TIMEOUT');
    }
    throw err;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (signal && onExternalAbort) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    const rawMsg =
      (typeof payload.message === 'string' && payload.message) ||
      (typeof payload.error === 'string' && payload.error) ||
      DEFAULT_STATUS_MESSAGES[response.status] ||
      `HTTP ${response.status}`;
    const apiError = new ApiError(
      rawMsg,
      response.status,
      typeof payload.code === 'string' ? payload.code : undefined,
      payload.details,
    );
    notifyUnauthorized(path, apiError, skipUnauthorizedHandler);
    throw apiError;
  }
  return payload as T;
}

/** Downloads a binary/text resource (e.g. CSV export) as a Blob. */
export async function requestBlob(
  path: string,
  options: Pick<RequestOptions, 'query' | 'signal' | 'skipUnauthorizedHandler'> = {},
): Promise<Blob> {
  const response = await fetch(buildUrl(path, options.query), { credentials: 'include', signal: options.signal });
  if (!response.ok) {
    const payload = await parseJsonSafe(response);
    const msg =
      (typeof payload.message === 'string' && payload.message) ||
      (typeof payload.error === 'string' && payload.error) ||
      DEFAULT_STATUS_MESSAGES[response.status] ||
      `HTTP ${response.status}`;
    const apiError = new ApiError(
      msg,
      response.status,
      typeof payload.code === 'string' ? payload.code : undefined,
      payload.details,
    );
    notifyUnauthorized(path, apiError, options.skipUnauthorizedHandler);
    throw apiError;
  }
  return response.blob();
}

function dispatchRawSseFrame(rawFrame: string, onEvent: (event: string, data: string) => void): void {
  let eventName = 'message';
  const dataLines: string[] = [];
  for (const line of rawFrame.split('\n')) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim() || 'message';
    } else if (line.startsWith('data:')) {
      const val = line.slice(5);
      dataLines.push(val.startsWith(' ') ? val.slice(1) : val);
    }
  }
  if (dataLines.length > 0) {
    onEvent(eventName, dataLines.join('\n'));
  }
}

/**
 * Performs a POST request expecting a `text/event-stream` (SSE) response, parsing complete frames
 * incrementally with `ReadableStream` + `TextDecoder` while throwing `ApiError` for non-2xx responses.
 */
export async function requestSse(
  path: string,
  options: Pick<RequestOptions, 'body' | 'query' | 'headers' | 'signal' | 'skipUnauthorizedHandler'>,
  onEvent: (event: string, data: string) => void,
): Promise<void> {
  const { body, query, headers = {}, signal, skipUnauthorizedHandler } = options;
  const response = await fetch(buildUrl(path, query), {
    method: 'POST',
    credentials: 'include',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...headers,
    },
    body: JSON.stringify(body ?? {}),
  });

  if (!response.ok) {
    const payload = await parseJsonSafe(response);
    const msg =
      (typeof payload.message === 'string' && payload.message) ||
      (typeof payload.error === 'string' && payload.error) ||
      DEFAULT_STATUS_MESSAGES[response.status] ||
      `HTTP ${response.status}`;
    const apiError = new ApiError(
      msg,
      response.status,
      typeof payload.code === 'string' ? payload.code : undefined,
      payload.details,
    );
    notifyUnauthorized(path, apiError, skipUnauthorizedHandler);
    throw apiError;
  }

  if (!response.body) {
    throw new ApiError('Trình duyệt không hỗ trợ luồng SSE.', 502, 'SSE_UNSUPPORTED');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const flushCompleteFrames = (flushTrailing: boolean) => {
    buffer = buffer.replace(/\r\n/g, '\n');
    let sepIdx = buffer.indexOf('\n\n');
    while (sepIdx !== -1) {
      const rawFrame = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);
      dispatchRawSseFrame(rawFrame, onEvent);
      sepIdx = buffer.indexOf('\n\n');
    }
    if (flushTrailing && buffer.trim()) {
      const trailing = buffer;
      buffer = '';
      dispatchRawSseFrame(trailing, onEvent);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        buffer += decoder.decode(value, { stream: true });
        flushCompleteFrames(false);
      }
    }
    buffer += decoder.decode();
    flushCompleteFrames(true);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore release errors after abort
    }
  }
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
    streamPost: (
      path: string,
      body: unknown,
      onEvent: (event: string, data: string) => void,
      options?: Pick<RequestOptions, 'query' | 'headers' | 'signal'>,
    ) => requestSse(join(path), { ...options, body: body ?? {} }, onEvent),
  };
}

export type ScopedClient = ReturnType<typeof createScopedClient>;
