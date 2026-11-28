import React, { useState, useEffect } from 'react';
import {
  WifiOff,
  Lock,
  RefreshCw,
  Eye,
  EyeOff,
  FlaskConical,
  Router,
  AlertCircle,
  Loader2,
  LogIn,
} from 'lucide-react';
import { connectionStore, toast, useConnection } from '../core/state/appStore';

export interface AuthGateProps {
  requireAuth?: boolean; // default true
  title?: string;
  children: React.ReactNode;
}

function formatAuthError(code?: string, fallback?: string | null): string {
  if (code === '108006' || code === 'WRONG_CREDENTIALS') {
    return 'اسم المستخدم أو كلمة المرور غير صحيحة. تأكد من بيانات الدخول للراوتر.';
  }
  if (code === '108007' || code === 'LOCKED_OUT') {
    return 'تم قفل تسجيل الدخول مؤقتاً بسبب محاولات خاطئة متكررة. انتظر 3 دقائق ثم حاول مجدداً.';
  }
  if (code === 'TIMEOUT') {
    return 'انتهت مهلة الاتصال بالراوتر. تأكد من اتصالك بشبكة الراوتر (Wi-Fi أو LAN).';
  }
  if (code === 'OFFLINE') {
    return 'تعذر الوصول إلى عنوان الراوتر. تحقق من عنوان IP والشبكة.';
  }
  return fallback || 'فشل تسجيل الدخول إلى الراوتر.';
}

export function AuthGate({
  requireAuth = true,
  title,
  children,
}: AuthGateProps): React.ReactElement {
  const { phase, routerHost, lastError } = useConnection();

  const [hostInput, setHostInput] = useState(routerHost);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setHostInput(routerHost);
  }, [routerHost]);

  if (!requireAuth || phase === 'DEMO' || phase === 'AUTHENTICATED') {
    return <>{children}</>;
  }

  const handleRetryConnect = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLocalError(null);
    const trimmed = hostInput.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    setIsRetrying(true);
    try {
      if (trimmed && trimmed !== routerHost) {
        connectionStore.setHost(trimmed);
      } else {
        await connectionStore.connectAndVerify();
      }
    } finally {
      setIsRetrying(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const trimmedHost = hostInput.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (trimmedHost && trimmedHost !== routerHost) {
      connectionStore.setHost(trimmedHost);
    }

    if (!password) {
      setLocalError('يرجى إدخال كلمة مرور الراوتر.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await connectionStore.login(username.trim() || 'admin', password);
      if (res.success) {
        setPassword('');
        toast.success('تم تسجيل الدخول بنجاح', `متصل الآن بالراوتر ${trimmedHost || routerHost}`);
      } else {
        const msg = formatAuthError(res.code, res.message);
        setLocalError(msg);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'تعذر إتمام تسجيل الدخول.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEnterDemo = () => {
    connectionStore.setMode('demo');
    toast.info('تم تفعيل الوضع التجريبي (Demo)', 'البيانات المعروضة الآن محاكاة لراوتر B525s-65a.');
  };

  // 1. Connecting / Idle state
  if (phase === 'IDLE' || phase === 'CONNECTING') {
    return (
      <div className="flex items-center justify-center min-h-[380px] p-4 animate-fade-in">
        <div className="cyber-card p-6 sm:p-8 max-w-md w-full text-center">
          <div className="w-14 h-14 rounded-2xl bg-cyan-950/70 border border-cyan-500/35 flex items-center justify-center mx-auto mb-4 text-cyan-400">
            <Loader2 size={28} className="animate-spin" />
          </div>
          {title && <div className="text-xs font-bold text-cyan-400 mb-1">{title}</div>}
          <h2 className="text-base sm:text-lg font-bold text-slate-100 mb-1.5">
            جاري الاتصال بالراوتر...
          </h2>
          <p className="text-xs text-slate-400 mb-5">
            التحقق من حالة الجلسة على العنوان{' '}
            <span dir="ltr" className="font-mono text-cyan-300 font-semibold">
              {routerHost}
            </span>
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleRetryConnect()}
              disabled={isRetrying}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-xs font-bold text-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={isRetrying ? 'animate-spin' : ''} />
              إعادة المحاولة
            </button>
            <button
              type="button"
              onClick={handleEnterDemo}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-950/60 hover:bg-amber-900/60 border border-amber-500/40 text-xs font-bold text-amber-300 transition-colors cursor-pointer"
            >
              <FlaskConical size={14} />
              معاينة بالوضع التجريبي (Demo)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Offline state
  if (phase === 'OFFLINE') {
    return (
      <div className="flex items-center justify-center min-h-[420px] p-4 animate-fade-in">
        <div className="cyber-card p-6 sm:p-7 max-w-md w-full border-rose-500/35">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-950/80 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
              <WifiOff size={24} />
            </div>
            <div className="min-w-0">
              {title && <div className="text-[11px] font-bold text-rose-400">{title}</div>}
              <h2 className="text-base sm:text-lg font-bold text-slate-100">
                الراوتر غير متصل
              </h2>
              <p className="text-xs text-slate-400">
                تعذر الوصول إلى واجهة HiLink على{' '}
                <span dir="ltr" className="font-mono text-slate-200">
                  {routerHost}
                </span>
              </p>
            </div>
          </div>

          {lastError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-950/50 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{lastError}</span>
            </div>
          )}

          <form onSubmit={handleRetryConnect} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                عنوان IP الراوتر
              </label>
              <div className="relative">
                <Router
                  size={15}
                  className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={hostInput}
                  onChange={(e) => setHostInput(e.target.value)}
                  placeholder="192.168.8.1"
                  className="w-full ps-9 pe-3 py-2.5 rounded-xl bg-[#0b1120] border border-slate-700/80 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100 text-left"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isRetrying}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={15} className={isRetrying ? 'animate-spin' : ''} />
              إعادة المحاولة
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-slate-700/50">
            <button
              type="button"
              onClick={handleEnterDemo}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-950/55 hover:bg-amber-900/55 border border-amber-500/40 text-xs font-bold text-amber-300 transition-colors cursor-pointer"
            >
              <FlaskConical size={15} />
              معاينة بالوضع التجريبي (Demo)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Unauthenticated state -> Inline Login Form
  const activeError = localError || lastError;

  return (
    <div className="flex items-center justify-center min-h-[420px] p-4 animate-fade-in">
      <div className="cyber-card p-6 sm:p-7 max-w-md w-full border-cyan-500/35">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-2xl bg-cyan-950/80 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
            <Lock size={22} />
          </div>
          <div className="min-w-0">
            {title && <div className="text-[11px] font-bold text-cyan-400">{title}</div>}
            <h2 className="text-base sm:text-lg font-bold text-slate-100">
              تسجيل الدخول إلى الراوتر
            </h2>
            <p className="text-xs text-slate-400">
              الراوتر{' '}
              <span dir="ltr" className="font-mono text-cyan-300">
                {routerHost}
              </span>{' '}
              يتطلب صلاحية المدير
            </p>
          </div>
        </div>

        {activeError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-rose-950/60 border border-rose-500/45 text-xs text-rose-200 flex items-start gap-2"
          >
            <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{activeError}</span>
          </div>
        )}

        <form onSubmit={handleLoginSubmit} className="space-y-3.5" autoComplete="off">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              عنوان الراوتر (IP)
            </label>
            <input
              type="text"
              dir="ltr"
              value={hostInput}
              onChange={(e) => setHostInput(e.target.value)}
              placeholder="192.168.8.1"
              className="w-full px-3 py-2 rounded-xl bg-[#0b1120] border border-slate-700/80 focus:border-cyan-500 focus:outline-none text-xs font-mono text-slate-200 text-left"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              اسم المستخدم
            </label>
            <input
              type="text"
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className="w-full px-3 py-2.5 rounded-xl bg-[#0b1120] border border-slate-700/80 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100 text-left"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              كلمة المرور
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                className="w-full ps-10 pe-3 py-2.5 rounded-xl bg-[#0b1120] border border-slate-700/80 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100 text-left"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute start-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              تُرسل كلمة المرور مشفرة بـ SHA-256 للراوتر فقط ولا تُحفظ كنص عادي أبداً.
            </p>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSubmitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <LogIn size={16} />
            )}
            {isSubmitting ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-slate-700/50 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleEnterDemo}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-950/55 hover:bg-amber-900/55 border border-amber-500/40 text-xs font-bold text-amber-300 transition-colors cursor-pointer"
          >
            <FlaskConical size={15} />
            معاينة بالوضع التجريبي (Demo)
          </button>
        </div>
      </div>
    </div>
  );
}

export default AuthGate;
