import React, { useEffect, useState } from 'react';
import { ShieldAlert, LogOut, RefreshCw, MailCheck, Globe, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { describeDenialReason } from '../../lib/accessPolicy';
import type { AuthorizationDenialReason } from '../../types/access';

interface AccessDeniedViewProps {
  reason: AuthorizationDenialReason;
  onGoHome?: () => void;
  showPageBackOnly?: boolean;
}

export const AccessDeniedView: React.FC<AccessDeniedViewProps> = ({
  reason,
  onGoHome,
  showPageBackOnly = false,
}) => {
  const { firebaseUser, logout, refreshAuthorization, resendVerification } = useAuth();
  const { locale, toggleLocale } = useApp();
  const isFa = locale === 'fa';
  const [resent, setResent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSec]);

  const handleResend = async () => {
    if (cooldownSec > 0) return;
    setBusy(true);
    setErrorMsg(null);
    setResent(false);
    try {
      await resendVerification();
      setResent(true);
      setCooldownSec(60);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/too-many-requests') {
        setCooldownSec(60);
        setErrorMsg(
          isFa
            ? 'درخواست‌های ارسال ایمیل تأیید بیش از حد مجاز بوده است. لطفاً چند دقیقه صبر کنید و صندوق ورودی و Spam خود را بررسی نمایید.'
            : 'Too many verification email requests were sent. Please wait a few minutes before retrying, and check your inbox and spam folder.'
        );
      } else {
        setErrorMsg(
          isFa
            ? `ارسال مجدد ایمیل تأیید ناموفق بود (${code || 'خطای شبکه'}).`
            : `Could not resend verification email (${code || 'network error'}).`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await refreshAuthorization();
    } catch {
      setErrorMsg(
        isFa
          ? 'بررسی مجدد وضعیت دسترسی ناموفق بود. لطفاً دوباره تلاش کنید.'
          : 'Could not re-check access status. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const card = (
    <div className="w-full max-w-lg bg-[#0b1727] border border-[#1b2b40] rounded-2xl p-6 space-y-5 shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-950/80 border border-rose-800/80 flex items-center justify-center text-rose-400">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              {isFa ? 'دسترسی محدود شده است' : 'Access Denied'}
            </h2>
            <p className="text-[11px] text-[#7890a8] font-mono">{reason}</p>
          </div>
        </div>
        {!showPageBackOnly && (
          <button
            type="button"
            onClick={toggleLocale}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0e1b2e] border border-[#1b2c44] text-[11px] text-cyan-300 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isFa ? 'EN' : 'فارسی'}</span>
          </button>
        )}
      </div>

      <p className="text-xs text-[#d9e6f3] leading-relaxed">
        {describeDenialReason(reason, locale)}
      </p>

      {firebaseUser?.email && (
        <div className="p-3 rounded-lg bg-[#091322] border border-[#1b2b40] text-[11px] text-[#91a6bc]">
          {isFa ? 'حساب فعلی:' : 'Signed in as:'}{' '}
          <strong className="text-white font-mono">{firebaseUser.email}</strong>
        </div>
      )}

      {resent && (
        <div className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-800/60 text-emerald-200 text-xs">
          {isFa
            ? 'لینک تأیید ایمیل دوباره ارسال شد. پس از تأیید، روی بررسی مجدد کلیک کنید.'
            : 'Verification email sent. After verifying, click Re-check Access.'}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-amber-950/60 border border-amber-800/70 text-amber-200 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {showPageBackOnly && onGoHome && (
          <button
            type="button"
            onClick={onGoHome}
            className="px-3.5 py-2 rounded-lg bg-[#0070f2] hover:bg-[#005bb5] text-white text-xs font-semibold cursor-pointer"
          >
            {isFa ? 'بازگشت به صفحه مجاز' : 'Go to permitted page'}
          </button>
        )}

        {reason === 'EMAIL_NOT_VERIFIED' && (
          <button
            type="button"
            disabled={busy || cooldownSec > 0}
            onClick={() => void handleResend()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-700 text-cyan-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <MailCheck className="w-3.5 h-3.5" />
            <span>
              {cooldownSec > 0
                ? isFa
                  ? `ارسال مجدد (${cooldownSec} ثانیه)`
                  : `Resend (${cooldownSec}s)`
                : isFa
                ? 'ارسال مجدد تأیید ایمیل'
                : 'Resend Verification'}
            </span>
          </button>
        )}

        {!showPageBackOnly && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={handleRefresh}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14263a] hover:bg-[#1c3856] border border-[#263a50] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>{isFa ? 'بررسی مجدد دسترسی' : 'Re-check Access'}</span>
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-950/70 hover:bg-rose-900/70 border border-rose-800/70 text-rose-200 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isFa ? 'خروج' : 'Sign Out'}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );

  if (showPageBackOnly) {
    return <div className="flex items-center justify-center py-12 px-4">{card}</div>;
  }

  return (
    <div className="min-h-screen bg-[#070e17] text-[#e2ecf8] flex items-center justify-center p-4">
      {card}
    </div>
  );
};
