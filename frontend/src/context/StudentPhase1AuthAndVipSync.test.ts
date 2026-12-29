import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '../services/http/apiClient';
import {
  canInitiateStudentVipCheckout,
  canRunVisibilityRevalidate,
  canShowDevOtpPreview,
  resolveServerVipStatus,
  shouldClearSessionOnRevalidateError,
  shouldHandleSessionUnauthorized,
} from './session/useServerSession';

test('resolveServerVipStatus uses server payload exclusively and auto-downgrades expired or revoked VIP to free', () => {
  const now = Date.parse('2026-12-27T00:00:00.000Z');

  // Active VIP from dang_ky_pre
  assert.deepEqual(
    resolveServerVipStatus(
      { role: 'student', vipTier: 'vip', vipExpiresAt: '2027-01-26T00:00:00.000Z' },
      now
    ),
    {
      vipTier: 'vip',
      vipExpiresAt: '2027-01-26T00:00:00.000Z',
    }
  );

  // Expired VIP -> automatically downgraded to free
  assert.deepEqual(
    resolveServerVipStatus(
      { role: 'student', vipTier: 'vip', vipExpiresAt: '2026-12-26T23:59:59.000Z' },
      now
    ),
    {
      vipTier: 'free',
      vipExpiresAt: undefined,
    }
  );

  // Revoked / Free from server -> free (never trusts localStorage)
  assert.deepEqual(
    resolveServerVipStatus(
      { role: 'student', vipTier: 'free', vipExpiresAt: null },
      now
    ),
    {
      vipTier: 'free',
      vipExpiresAt: undefined,
    }
  );

  // QTND / QTV always resolve vipTier='free' (strict role separation)
  assert.deepEqual(
    resolveServerVipStatus(
      { role: 'qtnd', vipTier: 'vip', vipExpiresAt: '2027-12-27T00:00:00.000Z' },
      now
    ),
    {
      vipTier: 'free',
      vipExpiresAt: undefined,
    }
  );
  assert.deepEqual(
    resolveServerVipStatus(
      { role: 'qtv', vipTier: 'vip', vipExpiresAt: '2027-12-27T00:00:00.000Z' },
      now
    ),
    {
      vipTier: 'free',
      vipExpiresAt: undefined,
    }
  );
});

test('canShowDevOtpPreview shows OTP preview strictly on localhost in DEV mode with valid 6-digit code', () => {
  assert.equal(canShowDevOtpPreview(true, 'localhost', '123456'), true);
  assert.equal(canShowDevOtpPreview(true, '127.0.0.1', '012345'), true);

  // Must be hidden outside DEV or on non-local hostnames
  assert.equal(canShowDevOtpPreview(false, 'localhost', '123456'), false);
  assert.equal(canShowDevOtpPreview(true, 'astrapeidia.edu.vn', '123456'), false);
  assert.equal(canShowDevOtpPreview(true, 'localhost', null), false);
  assert.equal(canShowDevOtpPreview(true, 'localhost', 'abc'), false);
});

test('canInitiateStudentVipCheckout blocks Guest and staff roles from initiating student VIP checkout', () => {
  assert.equal(canInitiateStudentVipCheckout({ id: 'guest', role: 'guest' }), false);
  assert.equal(canInitiateStudentVipCheckout({ id: 'u-qtnd', role: 'qtnd' }), false);
  assert.equal(canInitiateStudentVipCheckout({ id: 'u-qtv', role: 'qtv' }), false);
  assert.equal(
    canInitiateStudentVipCheckout({ id: '550e8400-e29b-41d4-a716-446655440000', role: 'student' }),
    true
  );
});

test('shouldHandleSessionUnauthorized prevents Guest and auth-screen redirect loops and deduplicates concurrent 401s', () => {
  // 1. Guest on any public or protected screen must NEVER trigger session cleanup or redirect loop
  assert.deepEqual(
    shouldHandleSessionUnauthorized({
      user: { id: 'guest', role: 'guest' },
      activeScreenId: 'home',
      alreadyHandling: false,
    }),
    { clearSession: false, redirectToLogin: false }
  );
  assert.deepEqual(
    shouldHandleSessionUnauthorized({
      user: { id: 'guest', role: 'guest' },
      activeScreenId: 'lessons',
      alreadyHandling: false,
    }),
    { clearSession: false, redirectToLogin: false }
  );

  // 2. Logged-in QTND/QTV/Student on workspace screen clears session and redirects once to auth-login
  assert.deepEqual(
    shouldHandleSessionUnauthorized({
      user: { id: 'acc-qtnd-1', role: 'qtnd' },
      activeScreenId: 'cms-lessons',
      alreadyHandling: false,
    }),
    { clearSession: true, redirectToLogin: true }
  );

  // 3. Concurrent 401 storm while already handling is deduplicated (no repeated navigation)
  assert.deepEqual(
    shouldHandleSessionUnauthorized({
      user: { id: 'acc-qtnd-1', role: 'qtnd' },
      activeScreenId: 'cms-lessons',
      alreadyHandling: true,
    }),
    { clearSession: false, redirectToLogin: false }
  );

  // 4. Logged-in user already standing on auth screens clears local session without triggering redirect loop
  for (const authScreen of ['auth-login', 'auth-register', 'auth-otp', 'auth-forgot'] as const) {
    assert.deepEqual(
      shouldHandleSessionUnauthorized({
        user: { id: 'acc-qtv-1', role: 'qtv' },
        activeScreenId: authScreen,
        alreadyHandling: false,
      }),
      { clearSession: true, redirectToLogin: false }
    );
  }
});

test('shouldClearSessionOnRevalidateError logs out ONLY on explicit 401 Unauthorized, never on network/timeout/5xx/403', () => {
  assert.equal(shouldClearSessionOnRevalidateError(new ApiError('Unauthorized', 401, 'UNAUTHORIZED')), true);

  // Transient network outage, request timeout (408), server 5xx, or 403 Forbidden must NEVER sign user out
  assert.equal(shouldClearSessionOnRevalidateError(new TypeError('Failed to fetch')), false);
  assert.equal(shouldClearSessionOnRevalidateError(new ApiError('Timeout', 408, 'REQUEST_TIMEOUT')), false);
  assert.equal(shouldClearSessionOnRevalidateError(new ApiError('Server Error', 500)), false);
  assert.equal(shouldClearSessionOnRevalidateError(new ApiError('Service Unavailable', 503)), false);
  assert.equal(shouldClearSessionOnRevalidateError(new ApiError('Forbidden', 403, 'FORBIDDEN')), false);
  assert.equal(shouldClearSessionOnRevalidateError(null), false);
});

test('canRunVisibilityRevalidate enforces visible state, authenticated user, and cooldown window', () => {
  const loggedIn = { id: 'acc-qtnd-1', role: 'qtnd' as const };
  const guest = { id: 'guest', role: 'guest' as const };

  assert.equal(
    canRunVisibilityRevalidate({ visibilityState: 'hidden', user: loggedIn, lastCheckAtMs: 0, nowMs: 60_000 }),
    false
  );
  assert.equal(
    canRunVisibilityRevalidate({ visibilityState: 'visible', user: guest, lastCheckAtMs: 0, nowMs: 60_000 }),
    false
  );
  assert.equal(
    canRunVisibilityRevalidate({ visibilityState: 'visible', user: loggedIn, lastCheckAtMs: 50_000, nowMs: 60_000 }),
    false
  );
  assert.equal(
    canRunVisibilityRevalidate({ visibilityState: 'visible', user: loggedIn, lastCheckAtMs: 40_000, nowMs: 60_000 }),
    true
  );
});
