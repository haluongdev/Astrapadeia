import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canInitiateStudentVipCheckout,
  canShowDevOtpPreview,
  resolveServerVipStatus,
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
