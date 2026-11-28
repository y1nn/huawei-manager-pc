import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  Router,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  RefreshCw,
  FlaskConical,
  Radio,
  AlertCircle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { connectionStore, toast, useConnection } from '../core/state/appStore';

export interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LoginModal({ isOpen, onClose }: LoginModalProps): React.ReactElement | null {
  const { mode, phase, routerHost, capabilities, lastError } = useConnection();

  const [hostInput, setHostInput] = useState(routerHost);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setHostInput(routerHost);
      setErrorMsg(null);
      setPassword('');
    }
  }, [isOpen, routerHost]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const applyHostIfChanged = (): string => {
    const trimmed = hostInput.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (trimmed && trimmed !== routerHost) {
      connectionStore.setHost(trimmed);
      return trimmed;
    }
    return routerHost;
  };

  const handleConnectHost = async () => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const target = applyHostIfChanged();
      if (mode === 'demo') {
        connectionStore.setMode('live');
      } else {
        await connectionStore.connectAndVerify();
      }
      toast.info('جاري فحص الاتصال', `عنوان الراوتر: ${target}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!password) {
      setErrorMsg('يرجى إدخال كلمة مرور المدير.');
      return;
    }

    setIsLoading(true);
    try {
      const targetHost = applyHostIfChanged();
      if (mode === 'demo') {
        connectionStore.setMode('live');
      }
      const res = await connectionStore.login(username.trim() || 'admin', password);
      if (res.success) {
        setPassword('');
        toast.success('تم تسجيل الدخول بنجاح', `الراوتر ${targetHost}`);
        onClose();
      } else {
        setErrorMsg(res.message || 'فشل تسجيل الدخول. تحقق من كلمة المرور.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر الاتصال بالراوتر.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsLoading(true);
    try {
      await connectionStore.logout();
      toast.info('تم تسجيل الخروج', 'تم إنهاء جلسة الراوتر بنجاح.');
      onClose();
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleMode = () => {
    const next = mode === 'demo' ? 'live' : 'demo';
    connectionStore.setMode(next);
    toast.info(
      next === 'demo' ? 'تم التحويل للوضع التجريبي' : 'تم التحويل للوضع الحقيقي',
      next === 'demo' ? 'يتم عرض بيانات محاكاة لراوتر B525s-65a.' : `محاولة الاتصال بالراوتر ${routerHost}`
    );
    if (next === 'demo') {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#131c2e] border border-slate-700/80 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/60 bg-[#0f172a]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-950 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <Router size={18} />
            </div>
            <div>
              <h3 id="login-modal-title" className="text-sm font-bold text-slate-100">
                الاتصال وتسجيل الدخول
              </h3>
              <p className="text-[11px] text-slate-400">إدارة عنوان الراوتر وجلسة HiLink</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Current Status Summary */}
          <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-700/60 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {phase === 'AUTHENTICATED' ? (
                <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
              ) : phase === 'DEMO' ? (
                <FlaskConical size={16} className="text-amber-400 shrink-0" />
              ) : (
                <Lock size={16} className="text-cyan-400 shrink-0" />
              )}
              <span className="font-bold text-slate-200 truncate">
                {phase === 'AUTHENTICATED'
                  ? `متصل · ${capabilities?.modelName || routerHost}`
                  : phase === 'DEMO'
                    ? 'وضع تجريبي (Demo)'
                    : phase === 'OFFLINE'
                      ? 'غير متصل بالراوتر'
                      : 'بانتظار تسجيل الدخول'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleMode}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors shrink-0 cursor-pointer ${
                mode === 'demo'
                  ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/70'
                  : 'bg-amber-950/70 border-amber-500/40 text-amber-300 hover:bg-amber-900/70'
              }`}
            >
              {mode === 'demo' ? 'الوضع الحقيقي' : 'تجريبي Demo'}
            </button>
          </div>

          {(errorMsg || (phase !== 'AUTHENTICATED' && phase !== 'DEMO' && lastError)) && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/45 text-xs text-rose-200 flex items-start gap-2"
            >
              <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg || lastError}</span>
            </div>
          )}

          {/* Router Host */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              عنوان IP الراوتر
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={hostInput}
                onChange={(e) => setHostInput(e.target.value)}
                placeholder="192.168.8.1"
                className="flex-1 px-3 py-2 rounded-xl bg-[#0b1120] border border-slate-700/80 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100 text-left"
              />
              <button
                type="button"
                onClick={() => void handleConnectHost()}
                disabled={isLoading}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/70 text-xs font-bold text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
                فحص
              </button>
            </div>
          </div>

          {phase === 'AUTHENTICATED' ? (
            <div className="pt-2 space-y-2.5">
              <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2">
                <Radio size={15} className="text-emerald-400 shrink-0" />
                <span>أنت مسجل الدخول حالياً وتم التحقق من الجلسة.</span>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={isLoading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-950/70 hover:bg-rose-900/70 border border-rose-500/45 text-rose-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <LogOut size={15} />
                تسجيل الخروج من الراوتر
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-3 pt-1" autoComplete="off">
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
                  className="w-full px-3 py-2 rounded-xl bg-[#0b1120] border border-slate-700/80 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100 text-left"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  كلمة مرور الراوتر
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full ps-10 pe-3 py-2 rounded-xl bg-[#0b1120] border border-slate-700/80 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100 text-left"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'إخفاء' : 'إظهار'}
                    className="absolute start-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <LogIn size={16} />
                )}
                {isLoading ? 'جاري التحقق...' : 'تسجيل الدخول'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default LoginModal;
