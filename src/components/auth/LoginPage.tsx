import React, { useState } from 'react';
import { Globe, Lock, Mail, ShieldCheck, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';

export const LoginPage: React.FC = () => {
  const { loginWithEmail, loginWithGoogle, sendPasswordReset } = useAuth();
  const { locale, toggleLocale } = useApp();
  const isFa = locale === 'fa';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const mapAuthError = (err: any): string => {
    const code = err?.code || '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return isFa
        ? 'ایمیل یا رمز عبور نامعتبر است. اگر حساب شما با Google ایجاد شده یا هنوز رمز عبور ندارد، از گزینه ورود با Google استفاده کنید یا روی «بازیابی / تنظیم رمز عبور» بزنید.'
        : 'Invalid email or password. If this account uses Google Sign-In or has no password set yet, use Google Sign-In below or click "Forgot / Set password?".';
    }
    if (code === 'auth/too-many-requests') {
      return isFa
        ? 'تعداد تلاش‌ها زیاد بوده است. لطفاً کمی بعد دوباره تلاش کنید.'
        : 'Too many failed attempts. Please try again later.';
    }
    if (code === 'auth/operation-not-allowed') {
      return isFa
        ? 'روش ورود با ایمیل/رمز عبور هنوز در کنسول Firebase فعال نشده است. لطفاً از گزینه ورود با Google استفاده کنید یا Email/Password را در Firebase Console فعال نمایید.'
        : 'Email/Password sign-in is not yet enabled in the Firebase Console. Use Google Sign-In below or enable Email/Password under Authentication > Sign-in method.';
    }
    if (code === 'auth/user-disabled') {
      return isFa
        ? 'این حساب غیرفعال شده است.'
        : 'This account has been disabled.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return isFa ? 'پنجره ورود بسته شد.' : 'Sign-in window was closed.';
    }
    return isFa
      ? 'خطا در احراز هویت. لطفاً دوباره تلاش کنید.'
      : 'Authentication failed. Please check your credentials and try again.';
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg(isFa ? 'ایمیل و رمز عبور الزامی است.' : 'Email and password are required.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg(
        isFa
          ? 'ابتدا نشانی ایمیل خود را وارد کنید تا لینک تنظیم/بازیابی رمز عبور ارسال شود.'
          : 'Enter your email address first to receive a password setup/reset link.'
      );
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordReset(email);
      setInfoMsg(
        isFa
          ? 'در صورت وجود حساب ایمیل/رمز عبور برای این نشانی، لینک بازیابی یا تنظیم رمز عبور ارسال شد. صندوق ورودی و Spam را بررسی کنید.'
          : 'If an Email/Password account exists for this address, a reset link has been sent. Please check your inbox and spam folder.'
      );
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/invalid-email') {
        setErrorMsg(isFa ? 'نشانی ایمیل معتبر نیست.' : 'Please enter a valid email address.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(mapAuthError(err));
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg(mapAuthError(err));
      } else {
        // Neutral response to prevent account enumeration
        setInfoMsg(
          isFa
            ? 'در صورت وجود حساب ایمیل/رمز عبور برای این نشانی، لینک بازیابی یا تنظیم رمز عبور ارسال شد.'
            : 'If an Email/Password account exists for this address, a reset link has been sent.'
        );
      }
    } finally {
      setResetLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070e17] text-[#e2ecf8] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#0b1727] border border-[#1b2b40] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-7 rounded bg-[#0070f2] flex items-center justify-center text-white font-black text-xs tracking-wider shadow-inner">
              SAP
            </div>
            <div>
              <h1 className="text-base font-bold text-white leading-tight">
                {isFa ? 'مرکز کنترل عملیات Basis' : 'Basis Operations Cockpit'}
              </h1>
              <p className="text-[11px] text-[#7890a8]">
                {isFa ? 'ورود کنترل‌شده به سیستم · BASIS_02' : 'BASIS_02 · Controlled Access'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleLocale}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0e1b2e] hover:bg-[#162740] border border-[#1b2c44] text-[11px] font-semibold text-cyan-300 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isFa ? 'EN' : 'فارسی'}</span>
          </button>
        </div>

        <div className="p-3 rounded-xl bg-[#091322] border border-[#1b2b40] flex items-center gap-2.5 text-xs text-[#91a6bc]">
          <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            {isFa
              ? 'دسترسی صرفاً برای کاربران مجاز تعریف‌شده توسط مدیر اصلی. ثبت‌نام عمومی غیرفعال است.'
              : 'Access is restricted to accounts provisioned by the Primary Admin. Public registration is disabled.'}
          </span>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/80 text-rose-200 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-800/70 text-emerald-200 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#91a6bc] mb-1.5">
              {isFa ? 'نشانی ایمیل' : 'Email Address'}
            </label>
            <div className="relative">
              <Mail className="absolute inset-y-0 start-3 my-auto w-4 h-4 text-[#5e7794] pointer-events-none" />
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full bg-[#091322] border border-[#1b2b40] focus:border-cyan-500 rounded-lg py-2 ps-9 pe-3 text-xs text-white placeholder-[#5e7794] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-[#91a6bc]">
                {isFa ? 'رمز عبور' : 'Password'}
              </label>
              <button
                type="button"
                onClick={() => void handlePasswordReset()}
                disabled={resetLoading || submitting || googleLoading}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                {resetLoading
                  ? isFa
                    ? 'در حال ارسال...'
                    : 'Sending...'
                  : isFa
                  ? 'بازیابی / تنظیم رمز عبور؟'
                  : 'Forgot / Set password?'}
              </button>
            </div>
            <div className="relative">
              <Lock className="absolute inset-y-0 start-3 my-auto w-4 h-4 text-[#5e7794] pointer-events-none" />
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#091322] border border-[#1b2b40] focus:border-cyan-500 rounded-lg py-2 ps-9 pe-3 text-xs text-white placeholder-[#5e7794] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || googleLoading || resetLoading}
            className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#0066cc] to-[#0080ff] hover:from-[#005bb5] hover:to-[#0073e6] text-white text-xs font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-blue-950/50"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isFa ? 'ورود به سیستم' : 'Sign In'}</span>
          </button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="flex-1 border-t border-[#1b2b40]" />
          <span className="px-3 text-[10px] uppercase tracking-wider text-[#627a94]">
            {isFa ? 'یا' : 'or'}
          </span>
          <div className="flex-1 border-t border-[#1b2b40]" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={submitting || googleLoading}
          className="w-full py-2.5 rounded-lg bg-[#0e1b2e] hover:bg-[#162740] border border-[#263a50] text-[#e2ecf8] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
        >
          {googleLoading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>
            {isFa ? 'ورود با حساب مجاز Google' : 'Sign in with authorized Google account'}
          </span>
        </button>

        <p className="text-[11px] text-[#627a94] text-center">
          {isFa
            ? 'اطلاعات ورود توسط Firebase Authentication بررسی می‌شود. رمز عبور در پایگاه داده ذخیره نمی‌شود.'
            : 'Credentials are verified by Firebase Authentication. Passwords are never stored in Firestore.'}
        </p>
      </div>
    </div>
  );
};
