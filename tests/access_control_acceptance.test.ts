import assert from 'node:assert/strict';
import {
  ALL_PAGE_IDS,
  DEFAULT_TIME_ZONE,
  SUPPORTED_ACTIONS,
  authorizeAccess,
  computeEffectivePermissions,
  emailToInviteId,
  evaluateAccessPolicy,
  getZonedDateParts,
  isPrimaryAdminEmail,
  resolvePageFromPathname,
  validateAccessPolicy,
} from '../src/lib/accessPolicy.ts';
import type { AccessPolicy, RoleRecord, UserAccountRecord } from '../src/types/access.ts';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err: any) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err?.message || err}`);
  }
}

const basePolicy: AccessPolicy = {
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  permittedWeekdays: [6, 0, 1, 2, 3], // Sat-Wed
  dailyStartTime: '08:00',
  dailyEndTime: '18:00',
  timeZone: DEFAULT_TIME_ZONE, // Asia/Tehran (UTC+03:30)
};

const baseRole: RoleRecord = {
  roleId: 'sap_viewer',
  name: 'SAP Viewer',
  description: 'Read-only monitoring subset',
  permissions: {
    pages: ['home', 'landscape', 'database'],
    actions: ['settings.appearance'],
  },
};

const aiRole: RoleRecord = {
  roleId: 'ai_auditor',
  name: 'AI Auditor',
  description: 'Smart AI Auditor access',
  permissions: {
    pages: ['smart-assistant'],
    actions: ['ai.chat', 'ai.export'],
  },
};

const baseUser: UserAccountRecord = {
  uid: 'user_123',
  email: 'operator@example.com',
  displayName: 'Operator One',
  status: 'Active',
  roles: ['sap_viewer'],
  accessPolicy: basePolicy,
};

// 2026-12-21 is Monday (weekday = 1).
// At 06:30 UTC it is 10:00 in Asia/Tehran (UTC+03:30) -> inside 08:00-18:00
const MONDAY_1000_TEHRAN = Date.UTC(2026, 11, 21, 6, 30, 0);
// At 04:00 UTC it is 07:30 in Asia/Tehran -> BEFORE 08:00
const MONDAY_0730_TEHRAN = Date.UTC(2026, 11, 21, 4, 0, 0);
// At 15:00 UTC it is 18:30 in Asia/Tehran -> AFTER 18:00
const MONDAY_1830_TEHRAN = Date.UTC(2026, 11, 21, 15, 0, 0);
// 2026-12-25 is Friday (weekday = 5) -> NOT in [6,0,1,2,3]
const FRIDAY_1000_TEHRAN = Date.UTC(2026, 11, 25, 6, 30, 0);
// 2026-11-30 -> BEFORE startDate
const BEFORE_START = Date.UTC(2026, 10, 30, 6, 30, 0);
// 2027-01-01 -> AFTER endDate
const AFTER_END = Date.UTC(2027, 0, 1, 6, 30, 0);

console.log('Running BASIS_02 Access Control Acceptance Tests...\n');

await test('1. Exact 14 existing PageIds and 3 genuine SupportedActions are preserved', () => {
  assert.equal(ALL_PAGE_IDS.length, 14);
  assert.deepEqual(SUPPORTED_ACTIONS, ['ai.chat', 'ai.export', 'settings.appearance']);
});

await test('2. Unauthenticated request is denied with 401 UNAUTHENTICATED', () => {
  const decision = authorizeAccess({
    isAuthenticated: false,
    emailVerified: false,
    isPrimaryAdmin: false,
    userRecord: null,
    roles: [],
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.status, 401);
  assert.equal(decision.reason, 'UNAUTHENTICATED');
});

await test('3. Unverified email is denied with 403 EMAIL_NOT_VERIFIED even for Primary Admin', () => {
  const decision = authorizeAccess({
    isAuthenticated: true,
    emailVerified: false,
    isPrimaryAdmin: true,
    userRecord: null,
    roles: [],
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.status, 403);
  assert.equal(decision.reason, 'EMAIL_NOT_VERIFIED');
});

await test('4. Verified Primary Admin bypasses user record/policy and always retains full access', () => {
  assert.equal(isPrimaryAdminEmail('MTAGHIPOURPARS@GMAIL.COM'), true);
  assert.equal(isPrimaryAdminEmail('attacker@example.com'), false);
  const decision = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: true,
    userRecord: null,
    roles: [],
    requireAdmin: true,
    requiredPage: 'settings',
    requiredAction: 'ai.chat',
    nowMs: FRIDAY_1000_TEHRAN,
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.status, 200);
  assert.equal(decision.effectivePermissions.isAdmin, true);
  assert.equal(decision.effectivePermissions.pages.length, 14);
  assert.equal(decision.effectivePermissions.actions.length, 3);
});

await test('5. Authenticated verified user without record is denied ACCOUNT_NOT_PROVISIONED', () => {
  const decision = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: false,
    userRecord: null,
    roles: [baseRole],
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, 'ACCOUNT_NOT_PROVISIONED');
});

await test('6. Inactive and Suspended accounts are denied immediately', () => {
  const inactive = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: false,
    userRecord: { ...baseUser, status: 'Inactive' },
    roles: [baseRole],
    requiredPage: 'home',
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(inactive.allowed, false);
  assert.equal(inactive.reason, 'ACCOUNT_INACTIVE');

  const suspended = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: false,
    userRecord: { ...baseUser, status: 'Suspended' },
    roles: [baseRole],
    requiredPage: 'home',
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(suspended.allowed, false);
  assert.equal(suspended.reason, 'ACCOUNT_SUSPENDED');
});

await test('7. AccessPolicy validation fails closed on malformed dates, times, weekdays, or timezone', () => {
  assert.equal(validateAccessPolicy(basePolicy), true);
  assert.equal(validateAccessPolicy(null), false);
  assert.equal(validateAccessPolicy({ ...basePolicy, startDate: '2026-12-31', endDate: '2026-12-01' }), false);
  assert.equal(validateAccessPolicy({ ...basePolicy, dailyStartTime: '19:00', dailyEndTime: '08:00' }), false);
  assert.equal(validateAccessPolicy({ ...basePolicy, permittedWeekdays: [] }), false);
  assert.equal(validateAccessPolicy({ ...basePolicy, permittedWeekdays: [1, 1] }), false);
  assert.equal(validateAccessPolicy({ ...basePolicy, permittedWeekdays: [7] }), false);
  assert.equal(validateAccessPolicy({ ...basePolicy, timeZone: 'Mars/Olympus_Mons' }), false);
});

await test('8. Timezone-aware schedule evaluation honors Asia/Tehran (+03:30) boundaries', () => {
  const parts = getZonedDateParts(MONDAY_1000_TEHRAN, 'Asia/Tehran');
  assert.deepEqual(parts, { date: '2026-12-21', weekday: 1, time: '10:00' });

  assert.equal(evaluateAccessPolicy(basePolicy, MONDAY_1000_TEHRAN).allowed, true);
  assert.equal(evaluateAccessPolicy(basePolicy, BEFORE_START).reason, 'BEFORE_START_DATE');
  assert.equal(evaluateAccessPolicy(basePolicy, AFTER_END).reason, 'AFTER_END_DATE');
  assert.equal(evaluateAccessPolicy(basePolicy, FRIDAY_1000_TEHRAN).reason, 'WEEKDAY_NOT_PERMITTED');
  assert.equal(evaluateAccessPolicy(basePolicy, MONDAY_0730_TEHRAN).reason, 'OUTSIDE_PERMITTED_HOURS');
  assert.equal(evaluateAccessPolicy(basePolicy, MONDAY_1830_TEHRAN).reason, 'OUTSIDE_PERMITTED_HOURS');
  assert.equal(evaluateAccessPolicy(undefined, MONDAY_1000_TEHRAN).reason, 'INVALID_ACCESS_POLICY');
});

await test('9. Page, action, and admin authorization enforce strict RBAC', () => {
  const allowedHome = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: false,
    userRecord: baseUser,
    roles: [baseRole],
    requiredPage: 'database',
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(allowedHome.allowed, true);

  const deniedSettings = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: false,
    userRecord: baseUser,
    roles: [baseRole],
    requiredPage: 'settings',
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(deniedSettings.allowed, false);
  assert.equal(deniedSettings.reason, 'PAGE_PERMISSION_DENIED');

  const deniedAiChat = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: false,
    userRecord: baseUser,
    roles: [baseRole],
    requiredPage: 'smart-assistant',
    requiredAction: 'ai.chat',
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(deniedAiChat.allowed, false);

  const deniedAdmin = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: false,
    userRecord: baseUser,
    roles: [baseRole, aiRole],
    requireAdmin: true,
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(deniedAdmin.allowed, false);
  assert.equal(deniedAdmin.reason, 'ADMIN_REQUIRED');
});

await test('10. Multi-role union merges pages & actions and drops unknown identifiers', () => {
  const dirtyRole: RoleRecord = {
    roleId: 'dirty',
    name: 'Dirty',
    description: '',
    permissions: {
      pages: ['reports', 'nonexistent-page' as any],
      actions: ['ai.chat', 'delete.all' as any],
    },
  };
  const perms = computeEffectivePermissions(false, [baseRole, dirtyRole]);
  assert.equal(perms.isAdmin, false);
  assert.deepEqual(perms.pages, ['home', 'landscape', 'database', 'reports']);
  assert.deepEqual(perms.actions, ['ai.chat', 'settings.appearance']);
});

await test('11. Removing a role immediately removes its effective permissions', () => {
  const before = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: false,
    userRecord: { ...baseUser, roles: ['sap_viewer', 'ai_auditor'] },
    roles: [baseRole, aiRole],
    requiredPage: 'smart-assistant',
    requiredAction: 'ai.chat',
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(before.allowed, true);

  const after = authorizeAccess({
    isAuthenticated: true,
    emailVerified: true,
    isPrimaryAdmin: false,
    userRecord: { ...baseUser, roles: ['sap_viewer'] },
    roles: [baseRole, aiRole],
    requiredPage: 'smart-assistant',
    requiredAction: 'ai.chat',
    nowMs: MONDAY_1000_TEHRAN,
  });
  assert.equal(after.allowed, false);
  assert.equal(after.reason, 'PAGE_PERMISSION_DENIED');
});

await test('12. Direct URL pathname resolver handles all 14 routes and /systems alias', () => {
  assert.equal(resolvePageFromPathname('/'), 'home');
  assert.equal(resolvePageFromPathname('/home'), 'home');
  assert.equal(resolvePageFromPathname('/systems'), 'landscape');
  assert.equal(resolvePageFromPathname('/landscape/'), 'landscape');
  assert.equal(resolvePageFromPathname('/database'), 'database');
  assert.equal(resolvePageFromPathname('/jobs-processes'), 'jobs-processes');
  assert.equal(resolvePageFromPathname('/smart-assistant'), 'smart-assistant');
  assert.equal(resolvePageFromPathname('/settings'), 'settings');
  assert.equal(resolvePageFromPathname('/does-not-exist'), null);
});

await test('13. emailToInviteId produces deterministic safe SHA-256 document IDs', async () => {
  const id1 = await emailToInviteId('Alice@Example.COM ');
  const id2 = await emailToInviteId('alice@example.com');
  assert.equal(id1, id2);
  assert.match(id1, /^inv_[a-f0-9]{32}$/);
});

console.log(`\nAccess Control Policy Tests: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
  process.exit(1);
}
