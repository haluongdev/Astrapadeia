import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRiskyActionSummary,
  computePermissionDiff,
  formatAuditTarget,
  isAbortError,
  resolveQtvActiveNavKey,
  resolveRbacAccountLookupMode,
  shortenUuid,
} from './qtvPhase4Helpers';

test('resolveQtvActiveNavKey stays 100% synced across shared screenIds and sub-tabs', () => {
  assert.equal(resolveQtvActiveNavKey('home'), 'overview');
  assert.equal(resolveQtvActiveNavKey('admin-overview', {}), 'overview');
  assert.equal(resolveQtvActiveNavKey('admin-overview', { tab: 'overview' }), 'overview');
  assert.equal(resolveQtvActiveNavKey('admin-overview', { tab: 'accounts' }), 'accounts');
  assert.equal(resolveQtvActiveNavKey('admin-overview', { tab: 'ai_observability' }), 'ai_observability');
  assert.equal(resolveQtvActiveNavKey('admin-roles', {}), 'roles');
  assert.equal(resolveQtvActiveNavKey('admin-config-audit', {}), 'config');
  assert.equal(resolveQtvActiveNavKey('admin-config-audit', { tab: 'config' }), 'config');
  assert.equal(resolveQtvActiveNavKey('admin-config-audit', { tab: 'audit' }), 'audit');
  assert.equal(resolveQtvActiveNavKey('admin-config-audit', { tab: 'revenue' }), 'revenue');
  assert.equal(resolveQtvActiveNavKey('profile-settings'), 'profile-settings');
  assert.equal(resolveQtvActiveNavKey('system-flow'), 'system-flow');
});

test('computePermissionDiff computes added, removed, unchanged, and no-op cleanly', () => {
  const same = computePermissionDiff(['cms.lessons', 'cms.rag'], ['cms.rag', 'cms.lessons', 'cms.rag']);
  assert.deepEqual(same, {
    added: [],
    removed: [],
    unchangedCount: 2,
    hasChanges: false,
  });

  const changed = computePermissionDiff(
    ['cms.lessons', 'cms.questions', 'cms.rag'],
    ['cms.lessons', 'cms.grading', 'feedback.manage']
  );
  assert.deepEqual(changed, {
    added: ['cms.grading', 'feedback.manage'],
    removed: ['cms.questions', 'cms.rag'],
    unchangedCount: 1,
    hasChanges: true,
  });
});

test('formatAuditTarget hides raw 36-char UUID clutter while keeping business keys clear', () => {
  const uuid = '12345678-aaaa-4bbb-8ccc-1234567890ef';
  assert.equal(shortenUuid(uuid), '12345678…90ef');

  assert.equal(
    formatAuditTarget({ target_id: uuid, details: { accountEmail: 'hs@astrapeidia.vn' } }),
    'hs@astrapeidia.vn (12345678…90ef)'
  );
  assert.equal(
    formatAuditTarget({ target_id: uuid, details: { planName: 'Gói PRE 30 ngày' } }),
    'Gói PRE 30 ngày (12345678…90ef)'
  );
  assert.equal(formatAuditTarget({ target_id: uuid, details: {} }), '12345678…90ef');
  assert.equal(
    formatAuditTarget({ target_id: 'free_ai_daily_limit', details: { old: 10, new: 15 } }),
    'free_ai_daily_limit'
  );
  assert.equal(
    formatAuditTarget({ target_id: 'SUB_ABC123', details: { accountEmail: 'vip@astrapeidia.vn' } }),
    'SUB_ABC123 · vip@astrapeidia.vn'
  );
  assert.equal(formatAuditTarget({ target_id: null, details: {} }), '—');
});

test('isAbortError distinguishes AbortController aborts from real network or API errors', () => {
  assert.equal(isAbortError(Object.assign(new Error('Aborted'), { name: 'AbortError' })), true);
  assert.equal(isAbortError(new DOMException('signal aborted', 'AbortError')), true);
  assert.equal(isAbortError(new Error('Network failure')), false);
  assert.equal(isAbortError(new TypeError('Failed to fetch')), false);
  assert.equal(isAbortError(null), false);
});

test('resolveRbacAccountLookupMode respects admin.accounts vs rbac.manage without triggering 403', () => {
  assert.equal(
    resolveRbacAccountLookupMode({ permissions: ['admin.accounts', 'rbac.manage'] }),
    'accounts_api'
  );
  assert.equal(
    resolveRbacAccountLookupMode({ permissions: ['rbac.manage'] }),
    'rbac_assignments'
  );
  assert.equal(
    resolveRbacAccountLookupMode({ permissions: ['system.stats'] }),
    'manual_only'
  );
});

test('buildRiskyActionSummary creates clear confirmation copy for all 4 high-risk actions without leaking API keys', () => {
  const rbacDiff = buildRiskyActionSummary({
    type: 'rbac_permissions',
    roleId: 'qtnd',
    addedCount: 2,
    removedCount: 1,
    affectedAccounts: 4,
  });
  assert.ok(rbacDiff.warning.includes('+2'));
  assert.ok(rbacDiff.warning.includes('-1'));
  assert.ok(rbacDiff.warning.includes('4 tài khoản'));

  const assign = buildRiskyActionSummary({
    type: 'rbac_assignment',
    mode: 'replace',
    targetRole: 'qtnd',
    accountLabel: 'Nguyễn Văn A (a@astrapeidia.vn)',
  });
  assert.ok(assign.warning.includes('thu hồi ngay lập tức'));

  const ai = buildRiskyActionSummary({
    type: 'ai_provider',
    currentProvider: 'gemini',
    nextProvider: 'openai',
    nextModel: 'gpt-4o-mini',
    hasNewApiKey: true,
  });
  assert.ok(ai.warning.includes('openai'));
  assert.ok(ai.warning.includes('gpt-4o-mini'));
  assert.ok(ai.warning.includes('API Key mới'));

  const disablePlan = buildRiskyActionSummary({
    type: 'disable_vip_plan',
    planName: 'Gói PRE 90 ngày',
    priceVnd: 199000,
    durationDays: 90,
  });
  assert.ok(disablePlan.title.includes('Gói PRE 90 ngày'));
  assert.ok(disablePlan.warning.includes('thuê bao đã kích hoạt trước đó vẫn giữ nguyên'));
});
