import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';

const GoogleMark: React.FC = () => (
  <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

const ArchMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M4 19V11.5C4 7.08172 7.58172 3.5 12 3.5C16.4183 3.5 20 7.08172 20 11.5V19"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M7.5 19V12.2C7.5 9.60426 9.51472 7.5 12 7.5C14.4853 7.5 16.5 9.60426 16.5 12.2V19"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      opacity="0.7"
    />
    <path
      d="M3 19H21"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

export const LoginPage: React.FC = () => {
  const { loginWithEmail, loginWithGoogle, sendPasswordReset } = useAuth();
  const { locale, toggleLocale } = useApp();
  const isFa = locale === 'fa';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (isFa) {
      if (hour >= 5 && hour < 12) return 'صبح بخیر';
      if (hour >= 12 && hour < 17) return 'روز بخیر';
      if (hour >= 17 && hour < 21) return 'عصر بخیر';
      return 'شب بخیر';
    }
    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 17) return 'Good afternoon';
    if (hour >= 17 && hour < 21) return 'Good evening';
    return 'Welcome back';
  }, [isFa]);

  const mapAuthError = (err: any): string => {
    const code = err?.code || '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return isFa
        ? 'ایمیل یا رمز عبور با اطلاعات ثبت‌شده مطابقت نداشت. اگر با Google وارد می‌شوید یا هنوز رمزی نساخته‌اید، از دکمه Google یا لینک تنظیم رمز عبور استفاده کنید.'
        : 'That email or password didn’t match our records. If you sign in with Google or haven’t set a password yet, use Google below or choose "Set or reset password".';
    }
    if (code === 'auth/too-many-requests') {
      return isFa
        ? 'تعداد تلاش‌ها کمی زیاد شده است. لطفاً چند دقیقه صبر کنید و دوباره امتحان کنید.'
        : 'Too many attempts in a short time. Please pause for a few minutes and try again.';
    }
    if (code === 'auth/operation-not-allowed') {
      return isFa
        ? 'ورود با ایمیل و رمز عبور هنوز فعال نشده است. لطفاً فعلاً با حساب Google وارد شوید یا به مدیر سامانه اطلاع دهید تا آن را در تنظیمات ورود فعال کند.'
        : 'Email and password sign-in isn’t turned on yet. Please use Google below or ask your administrator to enable Email/Password in Authentication settings.';
    }
    if (code === 'auth/user-disabled') {
      return isFa
        ? 'این حساب در حال حاضر غیرفعال است. برای راهنمایی با مدیر سامانه تماس بگیرید.'
        : 'This account is currently paused. Please reach out to your workspace administrator for help.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return isFa
        ? 'پنجره ورود قبل از پایان کار بسته شد. هر زمان آماده بودید دوباره تلاش کنید.'
        : 'The sign-in window closed before finishing. Whenever you’re ready, feel free to try again.';
    }
    return isFa
      ? 'متأسفانه نتوانستیم شما را وارد کنیم. لطفاً اطلاعات را بررسی کنید و دوباره تلاش کنید.'
      : 'We couldn’t sign you in just now. Please double-check your details and try again.';
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg(
        isFa
          ? 'لطفاً نشانی ایمیل و رمز عبور خود را وارد کنید.'
          : 'Please enter both your email address and password.'
      );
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
          ? 'ابتدا ایمیل خود را وارد کنید تا لینک تنظیم یا بازیابی رمز عبور را برایتان بفرستیم.'
          : 'Enter your email address first so we know where to send your password link.'
      );
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordReset(email);
      setInfoMsg(
        isFa
          ? 'اگر حسابی با ایمیل و رمز عبور برای این نشانی وجود داشته باشد، یک لینک تنظیم یا بازیابی ارسال شده است. لطفاً صندوق ورودی و پوشه Spam را بررسی کنید.'
          : 'If an email and password account exists for this address, we’ve sent a link. Check your inbox and spam folder in a moment.'
      );
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/invalid-email') {
        setErrorMsg(
          isFa
            ? 'نشانی ایمیل واردشده درست به نظر نمی‌رسد. لطفاً دوباره بررسی کنید.'
            : 'That doesn’t look like a valid email address. Please check for typos.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(mapAuthError(err));
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg(mapAuthError(err));
      } else {
        setInfoMsg(
          isFa
            ? 'اگر حسابی با ایمیل و رمز عبور برای این نشانی وجود داشته باشد، یک لینک تنظیم یا بازیابی ارسال شده است.'
            : 'If an email and password account exists for this address, we’ve sent a link.'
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

  const isBusy = submitting || googleLoading || resetLoading;
  const SubmitArrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className={`min-h-screen bg-[#f4f0e8] text-[#142033] flex flex-col justify-between px-5 sm:px-8 lg:px-12 py-6 sm:py-8 ${
        isFa ? '' : 'login-sans-en'
      }`}
    >
      <header className="w-full max-w-[1400px] mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-[#142033]">
          <div className="w-9 h-9 rounded-full bg-[#142236] flex items-center justify-center text-[#f5d398]">
            <ArchMark className="w-4 h-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">
            {isFa ? 'مرکز عملیات Basis' : 'Basis Operations'}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleLocale}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/75 hover:bg-white border border-[#ded7cb] hover:border-[#cac0b0] text-xs font-medium text-[#2c384a] shadow-[0_1px_2px_rgba(20,32,51,0.04)] transition-all duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#c99652]/35"
        >
          <Globe className="w-3.5 h-3.5 text-[#9a6b2e]" />
          <span>{isFa ? 'English' : 'فارسی'}</span>
        </button>
      </header>

      <main className="w-full max-w-[400px] mx-auto my-auto py-10">
        <div className="login-reveal-delay-1 space-y-7">
          <div className="space-y-2.5">
            <p className="text-sm font-medium text-[#8e6228]">
              {isFa ? `${greeting}، خوش آمدید` : `${greeting} — welcome back`}
            </p>
              <h2
                className={`text-[#142033] tracking-tight leading-[1.18] ${
                  isFa
                    ? 'text-[28px] sm:text-[32px] font-bold'
                    : 'login-display-en text-[34px] sm:text-[40px] font-medium'
                }`}
              >
                {isFa ? 'ورود به فضای کاری' : 'Sign in to continue'}
              </h2>
              <p className="text-[15px] text-[#525d6d] leading-relaxed">
                {isFa
                  ? 'با ایمیل کاری و رمز عبور وارد شوید یا با حساب Google خود ادامه دهید.'
                  : 'Use your work email and password, or step right in with Google.'}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-[#fdf2f2] border border-[#f0c7c7] text-[#842029] text-sm leading-relaxed flex items-start gap-3"
              >
                <AlertCircle className="w-4 h-4 text-[#c23a46] shrink-0 mt-1" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div
                role="status"
                aria-live="polite"
                className="p-4 rounded-2xl bg-[#eef8f3] border border-[#badec9] text-[#1c5638] text-sm leading-relaxed flex items-start gap-3"
              >
                <CheckCircle2 className="w-4 h-4 text-[#237a4e] shrink-0 mt-1" />
                <span>{infoMsg}</span>
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-5" noValidate>
              <div className="space-y-2 group">
                <label
                  htmlFor="login-email"
                  className="block text-[13px] font-semibold text-[#2b3749]"
                >
                  {isFa ? 'ایمیل کاری' : 'Work email'}
                </label>
                <div className="relative">
                  <Mail
                    className="absolute inset-y-0 start-4 my-auto w-[18px] h-[18px] text-[#838b96] group-focus-within:text-[#9a6b2e] transition-colors duration-150 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full h-12 bg-white border border-[#dcd5c9] hover:border-[#c3b9a9] focus:border-[#1c304b] focus:ring-4 focus:ring-[#c99652]/18 rounded-xl ps-11 pe-4 text-[15px] text-[#142033] placeholder-[#8f96a0] shadow-[0_1px_2px_rgba(20,32,51,0.03)] transition-all duration-150 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2 group">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-[13px] font-semibold text-[#2b3749]"
                  >
                    {isFa ? 'رمز عبور' : 'Password'}
                  </label>
                  <button
                    type="button"
                    onClick={() => void handlePasswordReset()}
                    disabled={isBusy}
                    className="text-[13px] font-medium text-[#8a5c22] hover:text-[#664112] transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:underline"
                  >
                    {resetLoading
                      ? isFa
                        ? 'در حال ارسال لینک...'
                        : 'Sending link...'
                      : isFa
                      ? 'تنظیم یا بازیابی رمز؟'
                      : 'Set or reset password?'}
                  </button>
                </div>
                <div className="relative">
                  <Lock
                    className="absolute inset-y-0 start-4 my-auto w-[18px] h-[18px] text-[#838b96] group-focus-within:text-[#9a6b2e] transition-colors duration-150 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isFa ? 'رمز عبور خود را وارد کنید' : 'Enter your password'}
                    className="w-full h-12 bg-white border border-[#dcd5c9] hover:border-[#c3b9a9] focus:border-[#1c304b] focus:ring-4 focus:ring-[#c99652]/18 rounded-xl ps-11 pe-12 text-[15px] text-[#142033] placeholder-[#8f96a0] shadow-[0_1px_2px_rgba(20,32,51,0.03)] transition-all duration-150 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? isFa
                          ? 'مخفی کردن رمز عبور'
                          : 'Hide password'
                        : isFa
                        ? 'نمایش رمز عبور'
                        : 'Show password'
                    }
                    className="absolute inset-y-0 end-0 w-11 flex items-center justify-center text-[#778190] hover:text-[#142033] transition-colors duration-150 cursor-pointer focus:outline-none"
                  >
                    {showPassword ? (
                      <EyeOff className="w-[18px] h-[18px]" />
                    ) : (
                      <Eye className="w-[18px] h-[18px]" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="group w-full h-12 rounded-xl bg-[#142236] hover:bg-[#1e324d] active:scale-[0.99] text-[#faf8f4] text-[15px] font-semibold flex items-center justify-center gap-2 shadow-[0_12px_26px_-12px_rgba(20,34,54,0.65)] transition-[background-color,transform,opacity,box-shadow] duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#142236] focus:ring-offset-2 focus:ring-offset-[#f4f0e8]"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#f5d398]" />
                ) : (
                  <>
                    <span>{isFa ? 'ورود به محیط کار' : 'Sign in'}</span>
                    <SubmitArrow
                      className={`w-4 h-4 text-[#f5d398] transition-transform duration-150 ${
                        isFa
                          ? 'group-hover:-translate-x-0.5'
                          : 'group-hover:translate-x-0.5'
                      }`}
                    />
                  </>
                )}
              </button>
            </form>

            <div className="relative flex items-center" aria-hidden="true">
              <div className="flex-1 border-t border-[#dcd5c9]" />
              <span className="px-4 text-xs font-medium text-[#6f675b]">
                {isFa ? 'یا ادامه با' : 'or'}
              </span>
              <div className="flex-1 border-t border-[#dcd5c9]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isBusy}
              className="w-full h-12 rounded-xl bg-white hover:bg-[#fcfbf8] active:scale-[0.99] border border-[#dad2c5] hover:border-[#c3b9a9] text-[#1f2c3f] text-[15px] font-medium flex items-center justify-center gap-3 shadow-[0_2px_6px_-2px_rgba(20,32,51,0.06)] transition-[background-color,border-color,transform,opacity] duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#c99652]/35 focus:ring-offset-2 focus:ring-offset-[#f4f0e8]"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#142236]" />
              ) : (
                <GoogleMark />
              )}
              <span>{isFa ? 'ادامه با حساب Google' : 'Continue with Google'}</span>
            </button>
        </div>
      </main>
    </div>
  );
};
