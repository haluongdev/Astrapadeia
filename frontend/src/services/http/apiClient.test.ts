import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  API_BASE_URL,
  ApiError,
  formatApiError,
  isConflict,
  isForbidden,
  isNotFound,
  isServiceUnavailable,
  isUnauthorized,
  isValidationError,
  request,
  requestBlob,
  resolveApiUrl,
  setUnauthorizedHandler,
  shouldNotifyUnauthorized,
  type UnauthorizedEvent,
} from './apiClient';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  setUnauthorizedHandler(null);
});

describe('G3.1 apiClient — JSON, FormData, credentials & error normalisation', () => {
  it('sends JSON payload with Content-Type: application/json and credentials: include', async () => {
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const result = await request<{ ok: boolean }>('/api/cms/assets', {
      method: 'POST',
      body: { source: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' },
      query: { page: 2, skipped: undefined, alsoSkipped: null },
    });

    assert.equal(result.ok, true);
    assert.match(capturedUrl, /\/api\/cms\/assets\?page=2$/);
    assert.equal(capturedInit?.credentials, 'include');
    assert.equal((capturedInit?.headers as Record<string, string>)['Content-Type'], 'application/json');
    assert.equal(capturedInit?.body, JSON.stringify({ source: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' }));
  });

  it('sends FormData without forcing Content-Type and preserves credentials: include', async () => {
    let capturedInit: RequestInit | undefined;

    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedInit = init;
      return new Response(JSON.stringify({ asset: { id: 'a1' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const form = new FormData();
    form.set('source', 'upload');
    form.set('ten_tai_nguyen', 'Bai giang PDF');
    form.set('file', new Blob(['%PDF-1.4\n'], { type: 'application/pdf' }), 'sample.pdf');

    const result = await request<{ asset: { id: string } }>('/api/cms/assets', {
      method: 'POST',
      body: form,
      headers: { 'Content-Type': 'application/json', 'X-Custom-Header': 'keep-me' },
    });

    assert.equal(result.asset.id, 'a1');
    assert.equal(capturedInit?.credentials, 'include');
    assert.ok(capturedInit?.body instanceof FormData);
    const hdrs = capturedInit?.headers as Record<string, string>;
    assert.equal(hdrs['Content-Type'], undefined);
    assert.equal(hdrs['content-type'], undefined);
    assert.equal(hdrs['X-Custom-Header'], 'keep-me');
  });

  it('normalizes 401, 403, 404, 409, 422, and 503 HTTP errors with structured code and details', async () => {
    const cases: Array<{
      status: number;
      payload: Record<string, unknown>;
      check: (err: unknown) => boolean;
    }> = [
      { status: 401, payload: { error: 'Phiên đăng nhập đã hết hạn', code: 'UNAUTHORIZED' }, check: isUnauthorized },
      { status: 403, payload: { error: 'Không có quyền', code: 'FORBIDDEN' }, check: isForbidden },
      { status: 404, payload: { error: 'Không tìm thấy tài nguyên', code: 'NOT_FOUND' }, check: isNotFound },
      { status: 409, payload: { error: 'Tài nguyên đang được sử dụng', code: 'ASSET_IN_USE' }, check: isConflict },
      {
        status: 422,
        payload: {
          error: 'Dữ liệu không hợp lệ',
          code: 'VALIDATION_ERROR',
          details: { ten_tai_nguyen: ['Bắt buộc nhập tên tài nguyên.'] },
        },
        check: isValidationError,
      },
      { status: 503, payload: { error: 'Dịch vụ lưu trữ không khả dụng', code: 'STORAGE_UNAVAILABLE' }, check: isServiceUnavailable },
    ];

    for (const tc of cases) {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify(tc.payload), {
          status: tc.status,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;

      await assert.rejects(
        () => request('/api/cms/assets'),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, tc.status);
          assert.equal(err.code, tc.payload.code);
          assert.equal(tc.check(err), true);
          const text = formatApiError(err);
          assert.ok(text.includes(String(tc.payload.error)));
          return true;
        },
      );
    }
  });

  it('aborts with 408 REQUEST_TIMEOUT when timeoutMs is exceeded', async () => {
    globalThis.fetch = ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      })) as typeof fetch;

    await assert.rejects(
      () => request('/api/cms/assets', { timeoutMs: 25 }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 408);
        assert.equal(err.code, 'REQUEST_TIMEOUT');
        return true;
      },
    );
  });

  it('resolves backend-relative media URLs against API_BASE_URL while preserving external HTTPS URLs', () => {
    const internal = '/api/media/questions/550e8400-e29b-41d4-a716-446655440000.png';
    assert.equal(resolveApiUrl(internal), new URL(internal, API_BASE_URL).toString());
    assert.equal(resolveApiUrl('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png');
    assert.equal(resolveApiUrl('   '), '');
  });

  it('notifies global unauthorized handler on protected 401 responses while excluding public auth paths and opt-outs', async () => {
    // Path exclusion guard
    assert.equal(shouldNotifyUnauthorized('/api/auth/login'), false);
    assert.equal(shouldNotifyUnauthorized('/api/auth/register'), false);
    assert.equal(shouldNotifyUnauthorized('/api/auth/activate'), false);
    assert.equal(shouldNotifyUnauthorized('/api/auth/forgot-password'), false);
    assert.equal(shouldNotifyUnauthorized('/api/auth/reset-password'), false);
    assert.equal(shouldNotifyUnauthorized('/api/cms/lessons', true), false);
    assert.equal(shouldNotifyUnauthorized('/api/cms/lessons'), true);
    assert.equal(shouldNotifyUnauthorized('/api/admin/sys/overview?page=1'), true);

    const events: UnauthorizedEvent[] = [];
    const dispose = setUnauthorizedHandler((ev) => events.push(ev));

    try {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: 'Phiên bị thu hồi', code: 'UNAUTHORIZED' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;

      // Protected endpoint triggers handler
      await assert.rejects(() => request('/api/cms/lessons'));
      assert.equal(events.length, 1);
      assert.equal(events[0].path, '/api/cms/lessons');
      assert.equal(events[0].status, 401);

      // Blob endpoint also triggers handler on 401
      await assert.rejects(() => requestBlob('/api/admin/sys/audit.csv'));
      assert.equal(events.length, 2);

      // Public auth endpoint 401 (e.g. wrong password) NEVER triggers global logout handler
      await assert.rejects(() => request('/api/auth/login', { method: 'POST', body: {} }));
      assert.equal(events.length, 2);

      // Explicit skipUnauthorizedHandler opt-out (e.g. silent /api/auth/me probe) does not trigger handler
      await assert.rejects(() => request('/api/auth/me', { skipUnauthorizedHandler: true }));
      assert.equal(events.length, 2);

      // 403 Forbidden and 503 Service Unavailable NEVER trigger 401 handler
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: 'Không có quyền', code: 'FORBIDDEN' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;
      await assert.rejects(() => request('/api/cms/lessons'));
      assert.equal(events.length, 2);
    } finally {
      dispose();
    }
  });
});
