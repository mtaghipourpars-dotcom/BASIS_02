import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  ShieldCheck,
  CalendarClock,
  ScrollText,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Ban,
  PlayCircle,
  PauseCircle,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  ACTION_METADATA,
  ALL_PAGE_IDS,
  DEFAULT_TIME_ZONE,
  PAGE_METADATA,
  SUPPORTED_ACTIONS,
  WEEKDAY_OPTIONS,
  createDefaultAccessPolicy,
  getZonedDateParts,
} from '../../lib/accessPolicy';
import {
  createOrInviteUser,
  deleteInvite,
  deleteRoleIfUnassigned,
  listActivityLogs,
  listAdminAuditLogs,
  listInvites,
  listRoles,
  listUsers,
  saveRole,
  setUserRoles,
  setUserStatus,
  updateUserAccessPolicy,
  updateUserBasicInfo,
} from '../../services/accessService';
import type {
  AccessPolicy,
  AccountStatus,
  ActivityLogRecord,
  AdminAuditLogRecord,
  RoleRecord,
  SupportedAction,
  UserAccountRecord,
  UserInviteRecord,
} from '../../types/access';
import type { PageId } from '../../types';

type AdminTab = 'users' | 'roles' | 'schedule' | 'logs';

export const AdminAccessSection: React.FC = () => {
  const { locale } = useApp();
  const { isPrimaryAdmin, serverTimeIso } = useAuth();
  const isFa = locale === 'fa';

  const [tab, setTab] = useState<AdminTab>('users');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [users, setUsers] = useState<UserAccountRecord[]>([]);
  const [invites, setInvites] = useState<UserInviteRecord[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);

  // User Create / Invite state
  const [showUserForm, setShowUserForm] = useState(false);
  const [userFormMode, setUserFormMode] = useState<'invite' | 'email-password'>('email-password');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newStatus, setNewStatus] = useState<AccountStatus>('Active');
  const [newUserRoles, setNewUserRoles] = useState<string[]>([]);
  const [newPolicy, setNewPolicy] = useState<AccessPolicy>(createDefaultAccessPolicy(30));

  // Edit User modal/inline state
  const [editingUser, setEditingUser] = useState<UserAccountRecord | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUserRoles, setEditUserRoles] = useState<string[]>([]);

  // Role editor state
  const [editingRole, setEditingRole] = useState<RoleRecord | null>(null);
  const [showRoleForm, setShowRoleForm] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePages, setRolePages] = useState<PageId[]>(['home']);
  const [roleActions, setRoleActions] = useState<SupportedAction[]>([]);

  // Access Schedule editor state
  const [scheduleUserId, setScheduleUserId] = useState<string>('');
  const [scheduleDraft, setScheduleDraft] = useState<AccessPolicy>(createDefaultAccessPolicy(30));

  // Log viewer filters
  const [logMode, setLogMode] = useState<'activity' | 'audit'>('activity');
  const [logUserFilter, setLogUserFilter] = useState('');
  const [logEventFilter, setLogEventFilter] = useState('ALL');
  const [logDateFilter, setLogDateFilter] = useState('');

  const showMessage = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
    if (type === 'ok') {
      setTimeout(() => setToast((curr) => (curr?.msg === msg ? null : curr)), 5000);
    }
  };

  const loadAll = useCallback(async () => {
    if (!isPrimaryAdmin) return;
    setLoading(true);
    try {
      const [u, inv, r, act, aud] = await Promise.all([
        listUsers(),
        listInvites(),
        listRoles(),
        listActivityLogs(100),
        listAdminAuditLogs(100),
      ]);
      setUsers(u);
      setInvites(inv.filter((i) => !i.claimed));
      setRoles(r);
      setActivityLogs(act);
      setAuditLogs(aud);
      if (u.length > 0 && !scheduleUserId) {
        setScheduleUserId(u[0].uid);
        setScheduleDraft(u[0].accessPolicy || createDefaultAccessPolicy(30));
      }
    } catch (err: any) {
      showMessage('err', err?.message || (isFa ? 'خطا در بارگذاری داده‌ها' : 'Failed to load admin records.'));
    } finally {
      setLoading(false);
    }
  }, [isPrimaryAdmin, isFa, scheduleUserId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedScheduleUser = useMemo(
    () => users.find((u) => u.uid === scheduleUserId) || null,
    [users, scheduleUserId]
  );

  useEffect(() => {
    if (selectedScheduleUser?.accessPolicy) {
      setScheduleDraft({
        ...selectedScheduleUser.accessPolicy,
        permittedWeekdays: [...selectedScheduleUser.accessPolicy.permittedWeekdays],
      });
    }
  }, [selectedScheduleUser]);

  if (!isPrimaryAdmin) {
    return null;
  }

  const toggleItem = <T,>(arr: T[], item: T): T[] =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await createOrInviteUser({
        mode: userFormMode,
        email: newEmail,
        displayName: newName,
        tempPassword: userFormMode === 'email-password' ? newPassword : undefined,
        status: newStatus,
        roles: newUserRoles,
        accessPolicy: newPolicy,
      });
      setShowUserForm(false);
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      setNewUserRoles([]);
      setNewStatus('Active');
      if (res.kind === 'user') {
        if (res.verificationSent) {
          showMessage(
            'ok',
            isFa
              ? 'کاربر ایجاد شد و ایمیل تأیید ارسال گردید.'
              : 'User account created and verification email sent.'
          );
        } else {
          showMessage(
            'err',
            isFa
              ? `حساب کاربری ایجاد شد، اما ارسال ایمیل تأیید ناموفق بود (${res.verificationError || 'خطای نامشخص'}).`
              : `Account created, but verification email failed to send (${res.verificationError || 'unknown error'}).`
          );
        }
      } else {
        showMessage(
          'ok',
          isFa
            ? 'دعوت‌نامه پیش‌مجاز ثبت شد (ایمیلی ارسال نمی‌شود؛ کاربر باید با Google یا حساب تأییدشده وارد شود).'
            : 'Pre-authorized invite saved (no email is sent; user must sign in with Google or a verified account).'
        );
      }
      await loadAll();
    } catch (err: any) {
      const msg = String(err?.message || err);
      if (msg.includes('operation-not-allowed')) {
        showMessage(
          'err',
          isFa
            ? 'روش Email/Password در Firebase Console فعال نیست. از حالت دعوت‌نامه پیش‌مجاز استفاده کنید یا Email/Password را فعال نمایید.'
            : 'Email/Password sign-in is disabled in Firebase Console. Use Pre-authorized Invite mode or enable Email/Password in Firebase Console.'
        );
      } else {
        showMessage('err', msg);
      }
    }
  };

  const handleSaveUserEdit = async () => {
    if (!editingUser) return;
    try {
      if (editDisplayName.trim() !== editingUser.displayName) {
        await updateUserBasicInfo(editingUser, { displayName: editDisplayName });
      }
      const prev = [...editingUser.roles].sort().join(',');
      const next = [...editUserRoles].sort().join(',');
      if (prev !== next) {
        await setUserRoles(editingUser, editUserRoles);
      }
      setEditingUser(null);
      showMessage('ok', isFa ? 'اطلاعات کاربر به‌روزرسانی شد.' : 'User updated successfully.');
      await loadAll();
    } catch (err: any) {
      showMessage('err', err?.message || 'Failed to update user.');
    }
  };

  const handleStatusChange = async (user: UserAccountRecord, status: AccountStatus) => {
    try {
      await setUserStatus(user, status);
      showMessage('ok', `${user.email} → ${status}`);
      await loadAll();
    } catch (err: any) {
      showMessage('err', err?.message || 'Failed to update status.');
    }
  };

  const openNewRole = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDesc('');
    setRolePages(['home']);
    setRoleActions([]);
    setShowRoleForm(true);
  };

  const openEditRole = (role: RoleRecord) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDesc(role.description);
    setRolePages([...role.permissions.pages]);
    setRoleActions([...role.permissions.actions]);
    setShowRoleForm(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveRole({
        existing: editingRole,
        name: roleName,
        description: roleDesc,
        pages: rolePages,
        actions: roleActions,
      });
      setShowRoleForm(false);
      setEditingRole(null);
      showMessage('ok', isFa ? 'نقش با موفقیت ذخیره شد.' : 'Role saved successfully.');
      await loadAll();
    } catch (err: any) {
      showMessage('err', err?.message || 'Failed to save role.');
    }
  };

  const handleDeleteRole = async (role: RoleRecord) => {
    try {
      await deleteRoleIfUnassigned(role);
      showMessage('ok', isFa ? 'نقش حذف شد.' : `Role "${role.name}" deleted.`);
      await loadAll();
    } catch (err: any) {
      showMessage('err', err?.message || 'Failed to delete role.');
    }
  };

  const handleSaveSchedule = async () => {
    if (!selectedScheduleUser) return;
    try {
      await updateUserAccessPolicy(selectedScheduleUser, scheduleDraft);
      showMessage(
        'ok',
        isFa ? 'برنامه زمانی دسترسی ذخیره شد.' : 'Access schedule saved successfully.'
      );
      await loadAll();
    } catch (err: any) {
      showMessage('err', err?.message || 'Failed to save access schedule.');
    }
  };

  const handleExtendDays = (days: number) => {
    const baseMs = Date.parse(`${scheduleDraft.endDate}T12:00:00Z`);
    const safeMs = Number.isFinite(baseMs) ? baseMs : Date.now();
    const nextParts = getZonedDateParts(safeMs + days * 86400000, scheduleDraft.timeZone || DEFAULT_TIME_ZONE);
    if (nextParts) {
      setScheduleDraft((p) => ({ ...p, endDate: nextParts.date }));
    }
  };

  const filteredActivityLogs = activityLogs.filter((l) => {
    if (logUserFilter && !`${l.userEmail} ${l.userId}`.toLowerCase().includes(logUserFilter.toLowerCase())) {
      return false;
    }
    if (logEventFilter !== 'ALL' && l.eventType !== logEventFilter) return false;
    if (logDateFilter && !(l.timestamp || '').startsWith(logDateFilter)) return false;
    return true;
  });

  const filteredAuditLogs = auditLogs.filter((l) => {
    if (
      logUserFilter &&
      !`${l.adminEmail} ${l.targetId}`.toLowerCase().includes(logUserFilter.toLowerCase())
    ) {
      return false;
    }
    if (logEventFilter !== 'ALL' && l.action !== logEventFilter) return false;
    if (logDateFilter && !(l.timestamp || '').startsWith(logDateFilter)) return false;
    return true;
  });

  const statusBadge = (status: AccountStatus) => {
    const cls =
      status === 'Active'
        ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
        : status === 'Suspended'
        ? 'bg-rose-950 text-rose-300 border-rose-800'
        : 'bg-slate-900 text-slate-300 border-slate-700';
    return (
      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${cls}`}>
        {status}
      </span>
    );
  };

  return (
    <div className="bg-[#101f31] border border-[#263a50] rounded-xl p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#263a50]/70">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
            <span>
              {isFa
                ? 'مدیریت کاربران و دسترسی‌ها (مخصوص مدیر اصلی)'
                : 'User Administration & Access Management (Primary Admin)'}
            </span>
          </h2>
          <p className="text-[11px] text-[#91a6bc] mt-0.5">
            {isFa
              ? 'زمان مرجع سرور:'
              : 'Authoritative server time:'}{' '}
            <span className="font-mono text-cyan-300">
              {serverTimeIso ? new Date(serverTimeIso).toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : '—'}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0b1928] hover:bg-[#14263a] border border-[#2a4158] text-[11px] text-[#d9e6f3] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {toast && (
        <div
          className={`p-2.5 rounded-lg text-xs flex items-center justify-between gap-2 border ${
            toast.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-200'
              : 'bg-rose-950/60 border-rose-800 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="break-words">{toast.msg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-75 hover:opacity-100 cursor-pointer shrink-0"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'users', icon: Users, en: 'Users', fa: 'کاربران' },
            { id: 'roles', icon: ShieldCheck, en: 'Roles & Permissions', fa: 'نقش‌ها و مجوزها' },
            { id: 'schedule', icon: CalendarClock, en: 'Access Schedule', fa: 'زمان‌بندی دسترسی' },
            { id: 'logs', icon: ScrollText, en: 'Activity Logs', fa: 'لاگ فعالیت و ممیزی' },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0070f2] border-[#0070f2] text-white'
                  : 'bg-[#0b1928] border-[#263a50] text-[#91a6bc] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{isFa ? item.fa : item.en}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: USERS */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#91a6bc]">
              {isFa
                ? `${users.length} کاربر فعال/ثبت‌شده · ${invites.length} دعوت‌نامه در انتظار`
                : `${users.length} provisioned user(s) · ${invites.length} pending invite(s)`}
            </span>
            <button
              type="button"
              onClick={() => {
                setNewPolicy(createDefaultAccessPolicy(30));
                setShowUserForm(!showUserForm);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0070f2] hover:bg-[#005bb5] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن / دعوت کاربر' : 'Create / Invite User'}</span>
            </button>
          </div>

          {showUserForm && (
            <form
              onSubmit={handleCreateUser}
              className="p-4 rounded-xl bg-[#0b1928] border border-[#2a4158] space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-white">
                  {isFa ? 'ایجاد حساب کاربری جدید' : 'Provision New User Account'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowUserForm(false)}
                  className="text-[#91a6bc] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setUserFormMode('email-password')}
                  className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                    userFormMode === 'email-password'
                      ? 'bg-cyan-950 border-cyan-500 text-cyan-200'
                      : 'bg-[#091322] border-[#263a50] text-[#91a6bc]'
                  }`}
                >
                  {isFa ? 'ایجاد مستقیم ایمیل/رمز عبور' : 'Create Email/Password Account'}
                </button>
                <button
                  type="button"
                  onClick={() => setUserFormMode('invite')}
                  className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                    userFormMode === 'invite'
                      ? 'bg-cyan-950 border-cyan-500 text-cyan-200'
                      : 'bg-[#091322] border-[#263a50] text-[#91a6bc]'
                  }`}
                >
                  {isFa
                    ? 'دعوت‌نامه پیش‌مجاز (بدون ارسال ایمیل · فقط ورود Google)'
                    : 'Pre-authorized Invite (No email sent · Google Sign-In)'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'نام کامل' : 'Full Name'}</label>
                  <input
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'ایمیل' : 'Email'}</label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'وضعیت' : 'Status'}</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as AccountStatus)}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              {userFormMode === 'email-password' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#91a6bc] mb-1">
                      {isFa ? 'رمز عبور موقت (حداقل ۸ کاراکتر)' : 'Temporary Password (min 8 chars)'}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                    />
                  </div>
                  <div className="text-[11px] text-[#7890a8] flex items-end pb-1">
                    {isFa
                      ? 'رمز عبور فقط به Firebase Auth ارسال می‌شود و در Firestore ذخیره نمی‌گردد.'
                      : 'Sent solely to Firebase Auth; never stored in Firestore.'}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[#91a6bc] mb-1">{isFa ? 'نقش‌های اختصاص‌یافته' : 'Assigned Roles'}</label>
                {roles.length === 0 ? (
                  <p className="text-[11px] text-amber-300">
                    {isFa
                      ? 'ابتدا حداقل یک نقش در تب «نقش‌ها و مجوزها» بسازید.'
                      : 'No roles created yet. Create a role in the Roles & Permissions tab first.'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {roles.map((r) => (
                      <label
                        key={r.roleId}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#091322] border border-[#263a50] cursor-pointer text-[11px]"
                      >
                        <input
                          type="checkbox"
                          checked={newUserRoles.includes(r.roleId)}
                          onChange={() => setNewUserRoles((prev) => toggleItem(prev, r.roleId))}
                        />
                        <span className="text-white">{r.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'تاریخ شروع' : 'Start Date'}</label>
                  <input
                    type="date"
                    required
                    value={newPolicy.startDate}
                    onChange={(e) => setNewPolicy((p) => ({ ...p, startDate: e.target.value }))}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'تاریخ پایان' : 'End Date'}</label>
                  <input
                    type="date"
                    required
                    value={newPolicy.endDate}
                    onChange={(e) => setNewPolicy((p) => ({ ...p, endDate: e.target.value }))}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'ساعت شروع' : 'Daily Start'}</label>
                  <input
                    type="time"
                    required
                    value={newPolicy.dailyStartTime}
                    onChange={(e) => setNewPolicy((p) => ({ ...p, dailyStartTime: e.target.value }))}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'ساعت پایان' : 'Daily End'}</label>
                  <input
                    type="time"
                    required
                    value={newPolicy.dailyEndTime}
                    onChange={(e) => setNewPolicy((p) => ({ ...p, dailyEndTime: e.target.value }))}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowUserForm(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#14263a] text-[#91a6bc] text-xs cursor-pointer"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-[#0070f2] hover:bg-[#005bb5] text-white text-xs font-semibold cursor-pointer"
                >
                  {isFa ? 'ذخیره کاربر' : 'Save User'}
                </button>
              </div>
            </form>
          )}

          {/* Provisioned Users Table */}
          <div className="overflow-x-auto border border-[#1d3047] rounded-lg">
            <table className="w-full text-xs border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-[#091322] border-b border-[#1d3047] text-[#7892ad] text-[11px]">
                  <th className="py-2 px-3 text-start">{isFa ? 'نام و ایمیل' : 'User'}</th>
                  <th className="py-2 px-3 text-start">{isFa ? 'وضعیت' : 'Status'}</th>
                  <th className="py-2 px-3 text-start">{isFa ? 'نقش‌ها' : 'Roles'}</th>
                  <th className="py-2 px-3 text-start">{isFa ? 'بازه اعتبار' : 'Validity'}</th>
                  <th className="py-2 px-3 text-start">{isFa ? 'آخرین ورود' : 'Last Login'}</th>
                  <th className="py-2 px-3 text-end">{isFa ? 'عملیات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#152438]">
                {users.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-4 px-3 text-center text-[#627a94]">
                      {isFa ? 'هنوز کاربری ثبت نشده است.' : 'No provisioned users yet.'}
                    </td>
                  </tr>
                )}
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-[#0e1d30]">
                    <td className="py-2 px-3">
                      <div className="font-semibold text-white">{u.displayName}</div>
                      <div className="text-[11px] text-[#7890a8] font-mono">{u.email}</div>
                    </td>
                    <td className="py-2 px-3">{statusBadge(u.status)}</td>
                    <td className="py-2 px-3">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.length === 0 ? (
                          <span className="text-[#627a94] text-[11px]">—</span>
                        ) : (
                          u.roles.map((rid) => {
                            const rName = roles.find((r) => r.roleId === rid)?.name || rid;
                            return (
                              <span
                                key={rid}
                                className="px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-800/70 text-cyan-200 text-[10px]"
                              >
                                {rName}
                              </span>
                            );
                          })
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[#d9e6f3]">
                      {u.accessPolicy?.startDate} → {u.accessPolicy?.endDate}
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[#91a6bc]">
                      {u.lastLoginAt ? u.lastLoginAt.slice(0, 16).replace('T', ' ') : '—'}
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title={isFa ? 'ویرایش' : 'Edit'}
                          onClick={() => {
                            setEditingUser(u);
                            setEditDisplayName(u.displayName);
                            setEditUserRoles([...u.roles]);
                          }}
                          className="p-1.5 rounded bg-[#14263a] hover:bg-[#1c3856] text-cyan-300 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {u.status !== 'Active' && (
                          <button
                            type="button"
                            title="Activate"
                            onClick={() => void handleStatusChange(u, 'Active')}
                            className="p-1.5 rounded bg-emerald-950 hover:bg-emerald-900 text-emerald-300 cursor-pointer"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {u.status === 'Active' && (
                          <button
                            type="button"
                            title="Deactivate"
                            onClick={() => void handleStatusChange(u, 'Inactive')}
                            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {u.status !== 'Suspended' && (
                          <button
                            type="button"
                            title="Suspend"
                            onClick={() => void handleStatusChange(u, 'Suspended')}
                            className="p-1.5 rounded bg-rose-950 hover:bg-rose-900 text-rose-300 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pending Invites */}
          {invites.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#91a6bc]">
                {isFa ? 'دعوت‌نامه‌های پیش‌مجاز در انتظار ورود' : 'Pending Pre-Authorized Invites'}
              </h3>
              <div className="space-y-1.5">
                {invites.map((inv) => (
                  <div
                    key={inv.inviteId}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[#0b1928] border border-[#1d3047] text-xs"
                  >
                    <div>
                      <span className="font-semibold text-white">{inv.displayName}</span>
                      <span className="mx-2 text-[#5e7794]">·</span>
                      <span className="font-mono text-cyan-300 text-[11px]">{inv.email}</span>
                      <span className="mx-2 text-[#5e7794]">·</span>
                      <span className="text-[11px] text-[#91a6bc]">
                        {inv.accessPolicy.startDate} → {inv.accessPolicy.endDate}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteInvite(inv)
                          .then(() => {
                            showMessage('ok', `Invite removed for ${inv.email}`);
                            return loadAll();
                          })
                          .catch((e: any) => showMessage('err', e?.message || 'Delete failed'))
                      }
                      className="p-1 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 cursor-pointer"
                      title="Delete invite"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Inline Edit User Modal */}
          {editingUser && (
            <div className="p-4 rounded-xl bg-[#0b1928] border border-cyan-600/60 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-white">
                  {isFa ? 'ویرایش کاربر:' : 'Edit User:'} {editingUser.email}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="text-[#91a6bc] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-[#91a6bc] mb-1">{isFa ? 'نام کامل' : 'Full Name'}</label>
                <input
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full max-w-sm bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                />
              </div>
              <div>
                <label className="block text-[#91a6bc] mb-1">{isFa ? 'نقش‌ها' : 'Assigned Roles'}</label>
                <div className="flex flex-wrap gap-2">
                  {roles.map((r) => (
                    <label
                      key={r.roleId}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#091322] border border-[#263a50] cursor-pointer text-[11px]"
                    >
                      <input
                        type="checkbox"
                        checked={editUserRoles.includes(r.roleId)}
                        onChange={() => setEditUserRoles((prev) => toggleItem(prev, r.roleId))}
                      />
                      <span className="text-white">{r.name}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-3 py-1.5 rounded-lg bg-[#14263a] text-[#91a6bc] cursor-pointer"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveUserEdit()}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0070f2] text-white font-semibold cursor-pointer"
                >
                  {isFa ? 'ذخیره تغییرات' : 'Save Changes'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ROLES & PERMISSIONS */}
      {tab === 'roles' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#91a6bc]">
              {isFa
                ? `${roles.length} نقش تعریف‌شده`
                : `${roles.length} dynamic role(s)`}
            </span>
            <button
              type="button"
              onClick={openNewRole}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0070f2] hover:bg-[#005bb5] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'نقش جدید' : 'Create Role'}</span>
            </button>
          </div>

          {showRoleForm && (
            <form
              onSubmit={handleSaveRole}
              className="p-4 rounded-xl bg-[#0b1928] border border-[#2a4158] space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-white">
                  {editingRole
                    ? isFa
                      ? `ویرایش نقش: ${editingRole.name}`
                      : `Edit Role: ${editingRole.name}`
                    : isFa
                    ? 'ایجاد نقش جدید'
                    : 'Create Role'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRoleForm(false)}
                  className="text-[#91a6bc] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'نام نقش' : 'Role Name'}</label>
                  <input
                    required
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder={isFa ? 'مثلاً: ناظر عملیات' : 'e.g., Basis Viewer'}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'توضیحات' : 'Description'}</label>
                  <input
                    value={roleDesc}
                    onChange={(e) => setRoleDesc(e.target.value)}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#91a6bc] mb-1.5">
                  {isFa ? 'صفحات مجاز (۱۴ شناسه PageId موجود)' : 'Permitted Pages (existing PageId entries)'}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {ALL_PAGE_IDS.map((pid) => (
                    <label
                      key={pid}
                      className="flex items-center gap-1.5 p-2 rounded bg-[#091322] border border-[#263a50] cursor-pointer text-[11px]"
                    >
                      <input
                        type="checkbox"
                        checked={rolePages.includes(pid)}
                        onChange={() => setRolePages((prev) => toggleItem(prev, pid))}
                      />
                      <span className="truncate text-white">
                        {isFa ? PAGE_METADATA[pid].labelFa : PAGE_METADATA[pid].labelEn}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[#91a6bc] mb-1.5">
                  {isFa ? 'عملیات پشتیبانی‌شده مجاز' : 'Supported Action Permissions'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {SUPPORTED_ACTIONS.map((act) => (
                    <label
                      key={act}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#091322] border border-[#263a50] cursor-pointer text-[11px]"
                    >
                      <input
                        type="checkbox"
                        checked={roleActions.includes(act)}
                        onChange={() => setRoleActions((prev) => toggleItem(prev, act))}
                      />
                      <span className="text-white">
                        {isFa ? ACTION_METADATA[act].labelFa : ACTION_METADATA[act].labelEn}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRoleForm(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#14263a] text-[#91a6bc] cursor-pointer"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-[#0070f2] text-white font-semibold cursor-pointer"
                >
                  {isFa ? 'ذخیره نقش' : 'Save Role'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {roles.map((r) => (
              <div
                key={r.roleId}
                className="p-3.5 rounded-xl bg-[#0b1928] border border-[#1d3047] space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-white">{r.name}</div>
                    <div className="text-[11px] text-[#7890a8] font-mono">{r.roleId}</div>
                    {r.description && <p className="text-[11px] text-[#91a6bc] mt-1">{r.description}</p>}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditRole(r)}
                      className="p-1.5 rounded bg-[#14263a] hover:bg-[#1c3856] text-cyan-300 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRole(r)}
                      className="p-1.5 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {r.permissions.pages.map((p) => (
                    <span
                      key={p}
                      className="px-1.5 py-0.5 rounded bg-[#091322] border border-[#263a50] text-[10px] text-[#d9e6f3] font-mono"
                    >
                      {p}
                    </span>
                  ))}
                </div>
                {r.permissions.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {r.permissions.actions.map((a) => (
                      <span
                        key={a}
                        className="px-1.5 py-0.5 rounded bg-cyan-950/60 border border-cyan-800/70 text-[10px] text-cyan-200 font-mono"
                      >
                        {a}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: ACCESS SCHEDULE */}
      {tab === 'schedule' && (
        <div className="space-y-4 text-xs">
          {users.length === 0 ? (
            <p className="text-[#7890a8]">
              {isFa
                ? 'کاربری برای تنظیم برنامه زمانی وجود ندارد.'
                : 'No provisioned users available for schedule configuration.'}
            </p>
          ) : (
            <div className="p-4 rounded-xl bg-[#0b1928] border border-[#1d3047] space-y-4">
              <div>
                <label className="block text-[#91a6bc] mb-1">{isFa ? 'انتخاب کاربر' : 'Select User'}</label>
                <select
                  value={scheduleUserId}
                  onChange={(e) => setScheduleUserId(e.target.value)}
                  className="w-full max-w-md bg-[#091322] border border-[#2a4158] rounded-lg py-2 px-3 text-white"
                >
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.email}) — {u.status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'تاریخ شروع' : 'Start Date'}</label>
                  <input
                    type="date"
                    value={scheduleDraft.startDate}
                    onChange={(e) => setScheduleDraft((p) => ({ ...p, startDate: e.target.value }))}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'تاریخ پایان' : 'End Date'}</label>
                  <input
                    type="date"
                    value={scheduleDraft.endDate}
                    onChange={(e) => setScheduleDraft((p) => ({ ...p, endDate: e.target.value }))}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'منطقه زمانی' : 'Time Zone'}</label>
                  <input
                    value={scheduleDraft.timeZone}
                    onChange={(e) => setScheduleDraft((p) => ({ ...p, timeZone: e.target.value }))}
                    placeholder={DEFAULT_TIME_ZONE}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'ساعت شروع روزانه' : 'Daily Start Time'}</label>
                  <input
                    type="time"
                    value={scheduleDraft.dailyStartTime}
                    onChange={(e) => setScheduleDraft((p) => ({ ...p, dailyStartTime: e.target.value }))}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#91a6bc] mb-1">{isFa ? 'ساعت پایان روزانه' : 'Daily End Time'}</label>
                  <input
                    type="time"
                    value={scheduleDraft.dailyEndTime}
                    onChange={(e) => setScheduleDraft((p) => ({ ...p, dailyEndTime: e.target.value }))}
                    className="w-full bg-[#091322] border border-[#2a4158] rounded-lg py-1.5 px-2.5 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#91a6bc] mb-1.5">{isFa ? 'روزهای مجاز هفته' : 'Permitted Weekdays'}</label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAY_OPTIONS.map((w) => (
                    <label
                      key={w.value}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#091322] border border-[#263a50] cursor-pointer text-[11px]"
                    >
                      <input
                        type="checkbox"
                        checked={scheduleDraft.permittedWeekdays.includes(w.value)}
                        onChange={() =>
                          setScheduleDraft((p) => ({
                            ...p,
                            permittedWeekdays: toggleItem(p.permittedWeekdays, w.value),
                          }))
                        }
                      />
                      <span className="text-white">{isFa ? w.shortFa : w.shortEn}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleExtendDays(30)}
                    className="px-3 py-1.5 rounded-lg bg-[#14263a] hover:bg-[#1c3856] border border-[#263a50] text-cyan-200 cursor-pointer"
                  >
                    {isFa ? '+۳۰ روز تمدید' : 'Extend +30 days'}
                  </button>
                  {selectedScheduleUser && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(selectedScheduleUser, 'Suspended')}
                      className="px-3 py-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 border border-rose-800 text-rose-200 cursor-pointer"
                    >
                      {isFa ? 'تعلیق دسترسی' : 'Suspend Access'}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleSaveSchedule()}
                  className="px-4 py-1.5 rounded-lg bg-[#0070f2] hover:bg-[#005bb5] text-white font-semibold cursor-pointer"
                >
                  {isFa ? 'ذخیره برنامه زمانی' : 'Save Schedule'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ACTIVITY & AUDIT LOGS */}
      {tab === 'logs' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setLogMode('activity');
                  setLogEventFilter('ALL');
                }}
                className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                  logMode === 'activity'
                    ? 'bg-cyan-950 border-cyan-500 text-cyan-200'
                    : 'bg-[#0b1928] border-[#263a50] text-[#91a6bc]'
                }`}
              >
                {isFa ? `لاگ فعالیت کاربران (${activityLogs.length})` : `User Activity (${activityLogs.length})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogMode('audit');
                  setLogEventFilter('ALL');
                }}
                className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                  logMode === 'audit'
                    ? 'bg-cyan-950 border-cyan-500 text-cyan-200'
                    : 'bg-[#0b1928] border-[#263a50] text-[#91a6bc]'
                }`}
              >
                {isFa ? `لاگ ممیزی مدیریتی (${auditLogs.length})` : `Admin Audit Trail (${auditLogs.length})`}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={logUserFilter}
                onChange={(e) => setLogUserFilter(e.target.value)}
                placeholder={isFa ? 'فیلتر کاربر...' : 'Filter user/email...'}
                className="bg-[#091322] border border-[#2a4158] rounded-lg py-1 px-2.5 text-[11px] text-white"
              />
              <input
                type="date"
                value={logDateFilter}
                onChange={(e) => setLogDateFilter(e.target.value)}
                className="bg-[#091322] border border-[#2a4158] rounded-lg py-1 px-2 text-[11px] text-white"
              />
              <select
                value={logEventFilter}
                onChange={(e) => setLogEventFilter(e.target.value)}
                className="bg-[#091322] border border-[#2a4158] rounded-lg py-1 px-2 text-[11px] text-white"
              >
                <option value="ALL">{isFa ? 'همه رویدادها' : 'All events'}</option>
                {logMode === 'activity'
                  ? Array.from(new Set(activityLogs.map((l) => l.eventType))).map((ev) => (
                      <option key={ev} value={ev}>
                        {ev}
                      </option>
                    ))
                  : Array.from(new Set(auditLogs.map((l) => l.action))).map((act) => (
                      <option key={act} value={act}>
                        {act}
                      </option>
                    ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#1d3047] rounded-lg max-h-[360px] overflow-y-auto">
            <table className="w-full text-[11px] border-collapse min-w-[680px]">
              <thead className="sticky top-0 bg-[#091322] border-b border-[#1d3047] text-[#7892ad]">
                <tr>
                  <th className="py-2 px-3 text-start">{isFa ? 'تاریخ / زمان' : 'Date / Time'}</th>
                  <th className="py-2 px-3 text-start">{isFa ? 'کاربر / مدیر' : 'User / Admin'}</th>
                  <th className="py-2 px-3 text-start">{isFa ? 'رویداد / عملیات' : 'Event / Action'}</th>
                  <th className="py-2 px-3 text-start">{isFa ? 'نتیجه / هدف' : 'Result / Target'}</th>
                  <th className="py-2 px-3 text-start">{isFa ? 'شرح / تغییرات' : 'Description / Before → After'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#152438]">
                {logMode === 'activity' &&
                  filteredActivityLogs.map((l) => (
                    <tr key={l.logId} className="hover:bg-[#0e1d30]">
                      <td className="py-2 px-3 font-mono text-[#91a6bc] whitespace-nowrap">
                        {l.timestamp ? l.timestamp.slice(0, 19).replace('T', ' ') : '—'}
                      </td>
                      <td className="py-2 px-3 font-mono text-white">{l.userEmail || l.userId}</td>
                      <td className="py-2 px-3 font-mono text-cyan-300">{l.eventType}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] border ${
                            l.result === 'SUCCESS'
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                              : l.result === 'DENIED'
                              ? 'bg-amber-950 text-amber-300 border-amber-800'
                              : 'bg-rose-950 text-rose-300 border-rose-800'
                          }`}
                        >
                          {l.result}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-[#d9e6f3]">{l.description}</td>
                    </tr>
                  ))}
                {logMode === 'audit' &&
                  filteredAuditLogs.map((l) => (
                    <tr key={l.logId} className="hover:bg-[#0e1d30]">
                      <td className="py-2 px-3 font-mono text-[#91a6bc] whitespace-nowrap">
                        {l.timestamp ? l.timestamp.slice(0, 19).replace('T', ' ') : '—'}
                      </td>
                      <td className="py-2 px-3 font-mono text-white">{l.adminEmail}</td>
                      <td className="py-2 px-3 font-mono text-cyan-300">{l.action}</td>
                      <td className="py-2 px-3 font-mono text-[#d9e6f3]">
                        {l.targetType}:{l.targetId}
                      </td>
                      <td className="py-2 px-3 font-mono text-[10px] text-[#91a6bc] max-w-xs truncate">
                        {l.before ? JSON.stringify(l.before) : 'null'} →{' '}
                        {l.after ? JSON.stringify(l.after) : 'null'}
                      </td>
                    </tr>
                  ))}
                {((logMode === 'activity' && filteredActivityLogs.length === 0) ||
                  (logMode === 'audit' && filteredAuditLogs.length === 0)) && (
                  <tr>
                    <td colSpan={5} className="py-4 px-3 text-center text-[#627a94]">
                      {isFa ? 'رکوردی یافت نشد.' : 'No matching log entries.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
