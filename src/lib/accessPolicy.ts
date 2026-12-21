import type { PageId } from '../types/index.ts';
import type {
  AccessPolicy,
  AuthorizationDecision,
  EffectivePermissions,
  RoleRecord,
  SupportedAction,
  UserAccountRecord,
} from '../types/access.ts';

export const DEFAULT_TIME_ZONE = 'Asia/Tehran';

// Authoritative bootstrapped Primary Admin identity (never stores passwords or secrets)
export const BOOTSTRAPPED_PRIMARY_ADMIN_EMAIL = 'mtaghipourpars@gmail.com';

// Exact 14 existing PageId entries from src/types/index.ts
export const ALL_PAGE_IDS: readonly PageId[] = [
  'home',
  'landscape',
  'performance',
  'jobs-processes',
  'database',
  'security',
  'alerts-events',
  'interfaces-connectivity',
  'transports',
  'backup-recovery',
  'system-operations',
  'reports',
  'settings',
  'smart-assistant',
];

const PAGE_ID_SET = new Set<string>(ALL_PAGE_IDS);

// Only actions that genuinely exist in the current BASIS_02 application
export const SUPPORTED_ACTIONS: readonly SupportedAction[] = [
  'ai.chat',
  'ai.export',
  'settings.appearance',
];

const ACTION_SET = new Set<string>(SUPPORTED_ACTIONS);

export const ACTION_METADATA: Record<
  SupportedAction,
  { labelEn: string; labelFa: string; pageId: PageId }
> = {
  'ai.chat': {
    labelEn: 'Run Smart AI Auditor queries',
    labelFa: 'اجرای پرس‌وجو در دستیار هوشمند',
    pageId: 'smart-assistant',
  },
  'ai.export': {
    labelEn: 'Export Smart AI Auditor report',
    labelFa: 'خروجی گزارش دستیار هوشمند',
    pageId: 'smart-assistant',
  },
  'settings.appearance': {
    labelEn: 'Change local display preferences',
    labelFa: 'تغییر ترجیحات ظاهری محلی',
    pageId: 'settings',
  },
};

export const PAGE_METADATA: Record<PageId, { route: string; labelEn: string; labelFa: string }> = {
  home: { route: '/', labelEn: 'Home', labelFa: 'خانه' },
  landscape: { route: '/landscape', labelEn: 'Landscape & Availability', labelFa: 'چشم‌انداز و دسترسی‌پذیری' },
  performance: { route: '/performance', labelEn: 'Performance', labelFa: 'کارایی و بار کاری' },
  'jobs-processes': { route: '/jobs-processes', labelEn: 'Jobs & Processes', labelFa: 'کارها و پردازش‌ها' },
  database: { route: '/database', labelEn: 'Database & Storage', labelFa: 'پایگاه داده و ذخیره‌سازی' },
  security: { route: '/security', labelEn: 'Security & Authorization', labelFa: 'امنیت و مجوزها' },
  'alerts-events': { route: '/alerts-events', labelEn: 'Logs & Dumps', labelFa: 'لاگ‌ها و خطاها' },
  'interfaces-connectivity': { route: '/interfaces-connectivity', labelEn: 'Interfaces & Connectivity', labelFa: 'رابط‌ها و ارتباطات' },
  transports: { route: '/transports', labelEn: 'Transports & Changes', labelFa: 'انتقالات و تغییرات' },
  'backup-recovery': { route: '/backup-recovery', labelEn: 'Backup & Recovery', labelFa: 'پشتیبان‌گیری و بازیابی' },
  'system-operations': { route: '/system-operations', labelEn: 'System Operations', labelFa: 'عملیات سیستم' },
  reports: { route: '/reports', labelEn: 'Reports', labelFa: 'گزارش‌ها' },
  settings: { route: '/settings', labelEn: 'Settings', labelFa: 'تنظیمات' },
  'smart-assistant': { route: '/smart-assistant', labelEn: 'Smart AI Auditor', labelFa: 'دستیار هوشمند' },
};

export const WEEKDAY_OPTIONS: Array<{ value: number; shortEn: string; shortFa: string }> = [
  { value: 6, shortEn: 'Sat', shortFa: 'شنبه' },
  { value: 0, shortEn: 'Sun', shortFa: 'یک‌شنبه' },
  { value: 1, shortEn: 'Mon', shortFa: 'دوشنبه' },
  { value: 2, shortEn: 'Tue', shortFa: 'سه‌شنبه' },
  { value: 3, shortEn: 'Wed', shortFa: 'چهارشنبه' },
  { value: 4, shortEn: 'Thu', shortFa: 'پنج‌شنبه' },
  { value: 5, shortEn: 'Fri', shortFa: 'جمعه' },
];

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidSafeId(id: string): boolean {
  return typeof id === 'string' && SAFE_ID_RE.test(id);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isPrimaryAdminEmail(email: string | undefined | null, configuredAdminEmail?: string): boolean {
  if (!email) return false;
  const target = normalizeEmail(configuredAdminEmail || BOOTSTRAPPED_PRIMARY_ADMIN_EMAIL);
  return normalizeEmail(email) === target;
}

export function isValidTimeZone(tz: string): boolean {
  if (typeof tz !== 'string' || tz.length < 1 || tz.length > 64) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function resolvePageFromPathname(pathname: string): PageId | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/home') return 'home';
  if (clean === '/systems') return 'landscape';
  const entry = (Object.entries(PAGE_METADATA) as Array<[PageId, { route: string }]>).find(
    ([, meta]) => meta.route === clean
  );
  return entry ? entry[0] : null;
}

export function createDefaultAccessPolicy(daysValid = 30): AccessPolicy {
  const now = Date.now();
  const start = getZonedDateParts(now, DEFAULT_TIME_ZONE);
  const end = getZonedDateParts(now + daysValid * 86400000, DEFAULT_TIME_ZONE);
  return {
    startDate: start ? start.date : '2026-01-01',
    endDate: end ? end.date : '2027-01-01',
    permittedWeekdays: [6, 0, 1, 2, 3], // Sat-Wed (standard Iran work week)
    dailyStartTime: '08:00',
    dailyEndTime: '18:00',
    timeZone: DEFAULT_TIME_ZONE,
  };
}

export function validateAccessPolicy(policy: unknown): policy is AccessPolicy {
  if (!policy || typeof policy !== 'object') return false;
  const p = policy as Partial<AccessPolicy>;
  if (typeof p.startDate !== 'string' || !DATE_RE.test(p.startDate)) return false;
  if (typeof p.endDate !== 'string' || !DATE_RE.test(p.endDate)) return false;
  if (p.startDate > p.endDate) return false;
  if (typeof p.dailyStartTime !== 'string' || !TIME_RE.test(p.dailyStartTime)) return false;
  if (typeof p.dailyEndTime !== 'string' || !TIME_RE.test(p.dailyEndTime)) return false;
  if (p.dailyStartTime > p.dailyEndTime) return false;
  if (!Array.isArray(p.permittedWeekdays) || p.permittedWeekdays.length < 1 || p.permittedWeekdays.length > 7) {
    return false;
  }
  const seen = new Set<number>();
  for (const d of p.permittedWeekdays) {
    if (typeof d !== 'number' || !Number.isInteger(d) || d < 0 || d > 6 || seen.has(d)) {
      return false;
    }
    seen.add(d);
  }
  if (typeof p.timeZone !== 'string' || !isValidTimeZone(p.timeZone)) return false;
  return true;
}

export interface ZonedDateParts {
  date: string; // YYYY-MM-DD
  weekday: number; // 0..6
  time: string; // HH:mm
}

export function getZonedDateParts(nowMs: number, timeZone: string): ZonedDateParts | null {
  if (!Number.isFinite(nowMs) || !isValidTimeZone(timeZone)) return null;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(new Date(nowMs));
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  const year = map.year;
  const month = map.month;
  const day = map.day;
  const weekday = WEEKDAY_MAP[map.weekday];
  const rawHour = map.hour === '24' ? '00' : map.hour;
  const minute = map.minute;
  if (!year || !month || !day || weekday === undefined || !rawHour || !minute) {
    return null;
  }
  return {
    date: `${year}-${month}-${day}`,
    weekday,
    time: `${rawHour.padStart(2, '0')}:${minute.padStart(2, '0')}`,
  };
}

export function evaluateAccessPolicy(
  policy: AccessPolicy | null | undefined,
  nowMs: number
): { allowed: boolean; reason: 'OK' | 'INVALID_ACCESS_POLICY' | 'BEFORE_START_DATE' | 'AFTER_END_DATE' | 'WEEKDAY_NOT_PERMITTED' | 'OUTSIDE_PERMITTED_HOURS' } {
  if (!validateAccessPolicy(policy)) {
    return { allowed: false, reason: 'INVALID_ACCESS_POLICY' };
  }
  const zoned = getZonedDateParts(nowMs, policy.timeZone);
  if (!zoned) {
    return { allowed: false, reason: 'INVALID_ACCESS_POLICY' };
  }
  if (zoned.date < policy.startDate) {
    return { allowed: false, reason: 'BEFORE_START_DATE' };
  }
  if (zoned.date > policy.endDate) {
    return { allowed: false, reason: 'AFTER_END_DATE' };
  }
  if (!policy.permittedWeekdays.includes(zoned.weekday)) {
    return { allowed: false, reason: 'WEEKDAY_NOT_PERMITTED' };
  }
  if (zoned.time < policy.dailyStartTime || zoned.time > policy.dailyEndTime) {
    return { allowed: false, reason: 'OUTSIDE_PERMITTED_HOURS' };
  }
  return { allowed: true, reason: 'OK' };
}

export function computeEffectivePermissions(
  isPrimaryAdmin: boolean,
  roles: RoleRecord[]
): EffectivePermissions {
  if (isPrimaryAdmin) {
    return {
      isAdmin: true,
      pages: [...ALL_PAGE_IDS],
      actions: [...SUPPORTED_ACTIONS],
    };
  }
  const pageSet = new Set<PageId>();
  const actionSet = new Set<SupportedAction>();
  for (const role of roles) {
    if (!role || !role.permissions) continue;
    if (Array.isArray(role.permissions.pages)) {
      for (const p of role.permissions.pages) {
        if (PAGE_ID_SET.has(p)) {
          pageSet.add(p as PageId);
        }
      }
    }
    if (Array.isArray(role.permissions.actions)) {
      for (const a of role.permissions.actions) {
        if (ACTION_SET.has(a)) {
          actionSet.add(a as SupportedAction);
        }
      }
    }
  }
  return {
    isAdmin: false,
    pages: ALL_PAGE_IDS.filter((p) => pageSet.has(p)),
    actions: SUPPORTED_ACTIONS.filter((a) => actionSet.has(a)),
  };
}

export interface AuthorizeAccessInput {
  isAuthenticated: boolean;
  emailVerified: boolean;
  isPrimaryAdmin: boolean;
  userRecord: UserAccountRecord | null;
  roles: RoleRecord[];
  requiredPage?: PageId;
  requiredAction?: SupportedAction;
  requireAdmin?: boolean;
  nowMs: number;
}

export function authorizeAccess(input: AuthorizeAccessInput): AuthorizationDecision {
  const emptyPerms: EffectivePermissions = { isAdmin: false, pages: [], actions: [] };

  if (!input.isAuthenticated) {
    return { allowed: false, status: 401, reason: 'UNAUTHENTICATED', effectivePermissions: emptyPerms };
  }

  if (!input.emailVerified) {
    return { allowed: false, status: 403, reason: 'EMAIL_NOT_VERIFIED', effectivePermissions: emptyPerms };
  }

  // Primary Admin always retains access to all pages and admin operations (never locked out)
  if (input.isPrimaryAdmin) {
    return {
      allowed: true,
      status: 200,
      reason: 'OK',
      effectivePermissions: computeEffectivePermissions(true, []),
    };
  }

  if (!input.userRecord) {
    return { allowed: false, status: 403, reason: 'ACCOUNT_NOT_PROVISIONED', effectivePermissions: emptyPerms };
  }

  if (input.userRecord.status === 'Inactive') {
    return { allowed: false, status: 403, reason: 'ACCOUNT_INACTIVE', effectivePermissions: emptyPerms };
  }

  if (input.userRecord.status === 'Suspended') {
    return { allowed: false, status: 403, reason: 'ACCOUNT_SUSPENDED', effectivePermissions: emptyPerms };
  }

  if (input.userRecord.status !== 'Active') {
    return { allowed: false, status: 403, reason: 'ACCOUNT_INACTIVE', effectivePermissions: emptyPerms };
  }

  const scheduleCheck = evaluateAccessPolicy(input.userRecord.accessPolicy, input.nowMs);
  if (!scheduleCheck.allowed) {
    return { allowed: false, status: 403, reason: scheduleCheck.reason, effectivePermissions: emptyPerms };
  }

  const assignedRoleSet = new Set(Array.isArray(input.userRecord.roles) ? input.userRecord.roles : []);
  const matchingRoles = input.roles.filter((r) => r && assignedRoleSet.has(r.roleId));
  const effectivePermissions = computeEffectivePermissions(false, matchingRoles);

  if (input.requireAdmin) {
    return { allowed: false, status: 403, reason: 'ADMIN_REQUIRED', effectivePermissions };
  }

  if (input.requiredPage && !effectivePermissions.pages.includes(input.requiredPage)) {
    return { allowed: false, status: 403, reason: 'PAGE_PERMISSION_DENIED', effectivePermissions };
  }

  if (input.requiredAction && !effectivePermissions.actions.includes(input.requiredAction)) {
    return { allowed: false, status: 403, reason: 'ACTION_PERMISSION_DENIED', effectivePermissions };
  }

  return {
    allowed: true,
    status: 200,
    reason: 'OK',
    effectivePermissions,
  };
}

export function slugifyRoleId(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return base || `role_${Date.now().toString(36)}`;
}

export async function emailToInviteId(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `inv_${hex.slice(0, 32)}`;
}

export function generateLogId(prefix = 'log'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function describeDenialReason(reason: string, locale: 'en' | 'fa'): string {
  const map: Record<string, { en: string; fa: string }> = {
    UNAUTHENTICATED: {
      en: 'Please sign in to access BASIS_02.',
      fa: 'لطفاً برای دسترسی به BASIS_02 وارد شوید.',
    },
    EMAIL_NOT_VERIFIED: {
      en: 'Your email address is not verified. Please click the verification link in your inbox and sign in again.',
      fa: 'نشانی ایمیل شما تأیید نشده است. لطفاً لینک تأیید ایمیل خود را باز کرده و دوباره وارد شوید.',
    },
    ACCOUNT_NOT_PROVISIONED: {
      en: 'Your account has not been provisioned by the Primary Admin. Public registration is disabled.',
      fa: 'حساب شما توسط مدیر اصلی ایجاد یا مجاز نشده است. ثبت‌نام عمومی غیرفعال است.',
    },
    ACCOUNT_INACTIVE: {
      en: 'Your account is inactive. Contact the Primary Admin.',
      fa: 'حساب کاربری شما غیرفعال است. با مدیر اصلی تماس بگیرید.',
    },
    ACCOUNT_SUSPENDED: {
      en: 'Your account is suspended. Contact the Primary Admin.',
      fa: 'حساب کاربری شما معلق شده است. با مدیر اصلی تماس بگیرید.',
    },
    INVALID_ACCESS_POLICY: {
      en: 'Access denied: access schedule policy is missing or invalid.',
      fa: 'دسترسی رد شد: سیاست زمان‌بندی دسترسی وجود ندارد یا نامعتبر است.',
    },
    BEFORE_START_DATE: {
      en: 'Access denied: your access start date has not begun yet.',
      fa: 'دسترسی رد شد: تاریخ شروع دسترسی شما هنوز فرا نرسیده است.',
    },
    AFTER_END_DATE: {
      en: 'Access denied: your access validity period has expired.',
      fa: 'دسترسی رد شد: بازه اعتبار دسترسی شما به پایان رسیده است.',
    },
    WEEKDAY_NOT_PERMITTED: {
      en: 'Access denied: access is not permitted on this weekday.',
      fa: 'دسترسی رد شد: در این روز از هفته مجاز به دسترسی نیستید.',
    },
    OUTSIDE_PERMITTED_HOURS: {
      en: 'Access denied: outside your permitted daily access hours.',
      fa: 'دسترسی رد شد: خارج از ساعات مجاز دسترسی روزانه هستید.',
    },
    ADMIN_REQUIRED: {
      en: 'Primary Admin privileges are required.',
      fa: 'این بخش نیازمند دسترسی مدیر اصلی است.',
    },
    PAGE_PERMISSION_DENIED: {
      en: 'You do not have permission to access this page.',
      fa: 'شما مجوز دسترسی به این صفحه را ندارید.',
    },
    ACTION_PERMISSION_DENIED: {
      en: 'You do not have permission to perform this action.',
      fa: 'شما مجوز انجام این عملیات را ندارید.',
    },
  };
  return map[reason]?.[locale] ?? (locale === 'fa' ? 'دسترسی غیرمجاز.' : 'Access denied.');
}
