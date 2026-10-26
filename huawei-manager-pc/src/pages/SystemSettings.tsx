import { useState, useEffect, useCallback, useRef } from 'react';
import { useApp } from '../App';
import type { DeviceInfo, ConnectedDevice } from '../api/types';
import NotificationBanner, { type NotificationType } from '../components/NotificationBanner';
import {
  RotateCcw,
  Power,
  WifiOff,
  Wifi,
  Save,
  Users,
  ShieldCheck,
  LogOut,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff,
  RefreshCw,
  Cpu,
  Server,
  AlertTriangle,
  Check,
} from 'lucide-react';

export default function SystemSettings() {
  const { api, host, setHost, isDemo, isLoggedIn, setIsLoggedIn, currentUser, setCurrentUser, checkAuth } = useApp();
  const [hostInput, setHostInput] = useState(host);
  const [username, setUsername] = useState(() => localStorage.getItem('hmanager_remember_user') || 'admin');
  const [password, setPassword] = useState(() => localStorage.getItem('hmanager_remember_pass') || '');
  const [rememberMe, setRememberMe] = useState(() => localStorage.getItem('hmanager_remember') === 'true');
  const [showPassword, setShowPassword] = useState(false);

  // Loading states
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(false);
  const [isSavingHost, setIsSavingHost] = useState(false);
  const [isSavingAntenna, setIsSavingAntenna] = useState(false);
  const [isRefreshingDevices, setIsRefreshingDevices] = useState(false);
  const [isExecutingControl, setIsExecutingControl] = useState(false);

  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [antennaType, setAntennaType] = useState('0');
  const [confirmAction, setConfirmAction] = useState<'reboot' | 'shutdown' | null>(null);
  const [devices, setDevices] = useState<ConnectedDevice[]>([]);

  const [notification, setNotification] = useState<{
    message: string;
    type: NotificationType;
    title?: string;
  } | null>(null);

  const isMountedRef = useRef(true);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string, type: NotificationType = 'info', title?: string, duration = 4000) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setNotification({ message, type, title });
    if (duration > 0) {
      toastTimeoutRef.current = setTimeout(() => {
        if (isMountedRef.current) setNotification(null);
      }, duration);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  const loadData = useCallback(() => {
    api.getDeviceInfo().then(d => {
      if (isMountedRef.current) setDevice(d);
    }).catch(() => {});

    api.getAntennaType().then(d => {
      if (isMountedRef.current) setAntennaType(d.type);
    }).catch(() => {});

    api.getConnectedDevices().then(devs => {
      if (isMountedRef.current) setDevices(devs);
    }).catch(() => {});
  }, [api]);

  useEffect(() => {
    loadData();
  }, [loadData, isDemo, isLoggedIn]);

  const handleLogin = async () => {
    if (!password && !isDemo) {
      showToast('الرجاء إدخال كلمة المرور لحساب مدير الراوتر', 'warning', 'حقل مطلوب');
      return;
    }
    setIsLoggingIn(true);
    showToast('جاري الاتصال بالراوتر والتحقق من التوكن والمصادقة...', 'loading', 'تسجيل الدخول', 0);

    try {
      const res = await api.login(username, password);
      if (!isMountedRef.current) return;

      if (res.success) {
        setIsLoggedIn(true);
        setCurrentUser(username);
        localStorage.setItem('hmanager_logged', 'true');
        localStorage.setItem('hmanager_user', username);

        if (rememberMe) {
          localStorage.setItem('hmanager_remember', 'true');
          localStorage.setItem('hmanager_remember_user', username);
          localStorage.setItem('hmanager_remember_pass', password);
        } else {
          localStorage.removeItem('hmanager_remember');
          localStorage.removeItem('hmanager_remember_user');
          localStorage.removeItem('hmanager_remember_pass');
        }

        showToast(res.message, 'success', 'تمت المصادقة بنجاح');
        loadData();
      } else {
        showToast(res.message, 'error', 'فشل تسجيل الدخول');
      }
    } catch {
      if (isMountedRef.current) {
        showToast(`تعذر الاتصال بـ http://${host}/ - تأكد من الاتصال بشبكة الراوتر`, 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoggingIn(false);
      }
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    showToast('جاري إنهاء الجلسة وتسجيل الخروج من الراوتر...', 'loading', 'تسجيل الخروج', 0);

    try {
      await api.logout();
      if (!isMountedRef.current) return;
      setIsLoggedIn(false);
      localStorage.removeItem('hmanager_logged');
      showToast('تم تسجيل الخروج بنجاح وإنهاء جلسة الراوتر', 'success');
    } catch {
      if (isMountedRef.current) {
        setIsLoggedIn(false);
        showToast('تم إنهاء الجلسة محلياً', 'info');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoggingOut(false);
      }
    }
  };

  const handleVerifySession = async () => {
    setIsCheckingSession(true);
    showToast('جاري فحص حالة الجلسة ومطابقة التوكن مع الراوتر...', 'loading', 'فحص الجلسة', 0);

    try {
      const valid = await checkAuth();
      if (!isMountedRef.current) return;
      if (valid) {
        showToast('الجلسة نشطة وموثقة بنجاح مع الراوتر', 'success', 'جلسة صالحة');
      } else {
        showToast('الجلسة منتهية أو غير موثقة، يرجى تسجيل الدخول مجدداً', 'warning', 'جلسة منتهية');
      }
    } catch {
      if (isMountedRef.current) {
        showToast('خطأ أثناء التحقق من الجلسة', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsCheckingSession(false);
      }
    }
  };

  const handleHostChange = async () => {
    const trimmed = hostInput.trim();
    if (!trimmed) {
      showToast('الرجاء إدخال عنوان IP صالح للراوتر', 'warning');
      return;
    }
    setIsSavingHost(true);
    setHost(trimmed);
    showToast(`تم حفظ عنوان الراوتر الجديد: http://${trimmed}/`, 'success', 'حفظ العنوان');
    setTimeout(() => {
      if (isMountedRef.current) setIsSavingHost(false);
    }, 1000);
  };

  const handleControl = async (action: 'reboot' | 'shutdown') => {
    setIsExecutingControl(true);
    setConfirmAction(null);
    showToast(
      action === 'reboot' ? 'جاري إرسال أمر إعادة التشغيل للراوتر...' : 'جاري إرسال أمر إيقاف التشغيل...',
      'loading',
      'تنفيذ الأمر',
      0
    );

    try {
      await api.controlDevice(action);
      if (!isMountedRef.current) return;
      showToast(
        action === 'reboot'
          ? 'تم إرسال أمر إعادة التشغيل بنجاح. سيعود الراوتر للعمل خلال دقيقة.'
          : 'تم إرسال أمر إيقاف التشغيل بنجاح.',
        'success'
      );
    } catch {
      if (isMountedRef.current) {
        showToast('خطأ أثناء إرسال أمر التحكم للراوتر', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsExecutingControl(false);
      }
    }
  };

  const handleToggleData = async (enable: boolean) => {
    showToast(enable ? 'جاري إعادة الاتصال بالبيانات...' : 'جاري قطع اتصال البيانات...', 'loading', undefined, 0);
    try {
      await api.toggleData(enable);
      if (!isMountedRef.current) return;
      showToast(enable ? 'تم إعادة اتصال البيانات بنجاح' : 'تم قطع اتصال البيانات بنجاح', 'success');
    } catch {
      if (isMountedRef.current) {
        showToast('تعذر تغيير حالة اتصال البيانات', 'error');
      }
    }
  };

  const handleSaveAntenna = async () => {
    setIsSavingAntenna(true);
    showToast('جاري حفظ إعدادات الهوائي...', 'loading', undefined, 0);
    try {
      const ok = await api.setAntennaType(antennaType);
      if (!isMountedRef.current) return;
      if (ok) {
        showToast('تم حفظ إعدادات الهوائي بنجاح', 'success');
      } else {
        showToast('لم يتم تطبيق النمط (قد لا يدعم الراوتر التبديل اليدوي)', 'warning');
      }
    } catch {
      if (isMountedRef.current) {
        showToast('خطأ في الاتصال بالراوتر أثناء حفظ الهوائي', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsSavingAntenna(false);
      }
    }
  };

  const handleRefreshDevices = async () => {
    setIsRefreshingDevices(true);
    showToast('جاري تحديث قائمة الأجهزة المتصلة بالراوتر...', 'loading', undefined, 0);
    try {
      const devs = await api.getConnectedDevices();
      if (!isMountedRef.current) return;
      setDevices(devs);
      showToast(`تم تحديث قائمة الأجهزة بنجاح (${devs.length} جهاز متصل)`, 'success');
    } catch {
      if (isMountedRef.current) {
        showToast('تعذر جلب قائمة الأجهزة المتصلة من الراوتر', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsRefreshingDevices(false);
      }
    }
  };

  return (
    <div className="animate-fade-in space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-cyan-400 flex items-center gap-2">
            <Server size={22} /> إعدادات النظام وإدارة الحساب والراوتر
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            تسجيل الدخول، إدارة الأجهزة المتصلة، التحكم بطاقة الراوتر، وتكوين منافذ الهوائي
          </p>
        </div>

        <div className={`px-3.5 py-1.5 rounded-full text-xs font-bold border flex items-center gap-2 shadow-sm ${
          isLoggedIn
            ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
            : 'bg-amber-950/80 border-amber-500/60 text-amber-300'
        }`}>
          <span className={`w-2 h-2 rounded-full ${isLoggedIn ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
          <span>{isLoggedIn ? `مسجل الدخول كمسؤول (${currentUser})` : 'غير مسجل الدخول (زائر)'}</span>
        </div>
      </div>

      {/* Toast Notification Banner */}
      {notification && (
        <NotificationBanner
          message={notification.message}
          type={notification.type}
          title={notification.title}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Confirmation Dialog */}
      {confirmAction && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] rounded-2xl p-6 border border-[#334155] max-w-sm w-full shadow-2xl">
            <div className="w-12 h-12 bg-rose-950/80 border border-rose-500/50 rounded-xl flex items-center justify-center mx-auto mb-3 text-rose-400">
              <AlertTriangle size={24} />
            </div>
            <h3 className="text-base font-bold text-gray-100 text-center mb-2">
              {confirmAction === 'reboot' ? 'إعادة تشغيل الراوتر؟' : 'إيقاف تشغيل الراوتر؟'}
            </h3>
            <p className="text-gray-300 mb-6 text-xs text-center leading-relaxed">
              هل أنت متأكد من تنفيذ هذا الإجراء؟ سيتم فصل اتصال جميع الأجهزة بالشبكة مؤقتاً.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmAction(null)}
                disabled={isExecutingControl}
                className="flex-1 py-2.5 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-gray-300 text-xs font-bold transition-colors"
              >
                إلغاء
              </button>
              <button
                onClick={() => handleControl(confirmAction)}
                disabled={isExecutingControl}
                className="flex-1 py-2.5 bg-rose-700 hover:bg-rose-600 disabled:opacity-50 rounded-xl text-white text-xs font-bold transition-all shadow flex items-center justify-center gap-1.5"
              >
                {isExecutingControl ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>جاري التنفيذ...</span>
                  </>
                ) : (
                  <span>تأكيد التنفيذ</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Authentication Card (Active Session or Login Form) */}
        <div className="cyber-card p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-slate-700/60 pb-3">
              <h3 className="text-sm text-gray-200 font-bold flex items-center gap-2">
                <Lock className="text-cyan-400" size={18} />
                <span>{isLoggedIn ? 'حالة الحساب والجلسة الموثقة' : 'تسجيل الدخول إلى الراوتر'}</span>
              </h3>
              <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-mono font-black ${
                isLoggedIn
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-600'
                  : 'bg-amber-950 text-amber-300 border border-amber-600'
              }`}>
                {isLoggedIn ? 'AUTHENTICATED' : 'GUEST / LOCKED'}
              </span>
            </div>

            {isLoggedIn ? (
              /* Logged-In Profile View */
              <div className="space-y-4 animate-fade-in">
                <div className="bg-[#0b1324] rounded-2xl p-4 border border-slate-700/60 flex items-center gap-4">
                  <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-cyan-600 to-teal-400 flex items-center justify-center text-white text-xl font-black shadow-lg shadow-cyan-900/40 shrink-0">
                    {currentUser.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-gray-100">{currentUser}</span>
                      <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded-md font-bold">
                        مدير الراوتر (Admin)
                      </span>
                    </div>
                    <div className="text-[11px] text-cyan-400/80 font-mono mt-0.5" dir="ltr">
                      http://{host}/
                    </div>
                    <div className="text-[11px] text-emerald-400 font-medium flex items-center gap-1 mt-1">
                      <CheckCircle2 size={13} /> الجلسة نشطة وموثقة (Session Active)
                    </div>
                  </div>
                </div>

                <div className="bg-[#0b1324]/70 rounded-xl p-3.5 border border-slate-700/50 text-xs text-gray-300 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">صلاحية تثبيت ودمج الترددات:</span>
                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                      <Check size={13} /> مفعلة ومتاحة
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">صلاحية إدارة الأجهزة وقراءة الـ SMS:</span>
                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                      <Check size={13} /> مفعلة ومتاحة
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              /* Login Form View */
              <div className="space-y-3.5 animate-fade-in">
                <div>
                  <label className="text-xs text-gray-300 block mb-1.5 font-bold">عنوان الراوتر (Router IP)</label>
                  <div className="flex gap-2">
                    <input
                      value={hostInput}
                      onChange={e => setHostInput(e.target.value)}
                      className="flex-1 bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-mono text-cyan-300 outline-none focus:border-cyan-500"
                      placeholder="192.168.8.1"
                      dir="ltr"
                    />
                    <button
                      onClick={handleHostChange}
                      disabled={isSavingHost}
                      className="px-4 py-2.5 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-cyan-300 text-xs font-bold transition-colors flex items-center gap-1"
                    >
                      {isSavingHost ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                      <span>حفظ</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-gray-300 block mb-1.5 font-bold">اسم المستخدم</label>
                  <input
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-gray-100 outline-none focus:border-cyan-500 font-mono"
                    placeholder="admin"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="text-xs text-gray-300 block mb-1.5 font-bold">كلمة المرور</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-gray-100 outline-none focus:border-cyan-500 pl-9 font-mono"
                      placeholder="••••••••"
                      dir="ltr"
                      onKeyDown={e => e.key === 'Enter' && !isLoggingIn && handleLogin()}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute left-3 top-2.5 text-gray-400 hover:text-gray-200"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="rememberMe"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    className="rounded border-slate-700 text-cyan-600 focus:ring-0 bg-[#0b1324] cursor-pointer"
                  />
                  <label htmlFor="rememberMe" className="text-xs text-gray-300 cursor-pointer font-medium">
                    تذكر بيانات الدخول على هذا الجهاز
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Card Action Buttons */}
          <div className="mt-5 pt-3.5 border-t border-slate-700/60">
            {isLoggedIn ? (
              <div className="flex gap-2">
                <button
                  onClick={handleVerifySession}
                  disabled={isCheckingSession}
                  className="flex-1 py-2.5 bg-[#0b1324] hover:bg-[#1e293b] border border-slate-700 rounded-xl text-cyan-300 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw size={13} className={isCheckingSession ? 'animate-spin' : ''} />
                  <span>فحص الجلسة</span>
                </button>
                <button
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="px-5 py-2.5 bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 rounded-xl text-rose-300 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <LogOut size={13} className={isLoggingOut ? 'animate-spin' : ''} />
                  <span>تسجيل الخروج</span>
                </button>
              </div>
            ) : (
              <button
                onClick={handleLogin}
                disabled={isLoggingIn}
                className="w-full py-3 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 disabled:opacity-50 text-white font-black rounded-xl transition-all shadow-lg shadow-cyan-900/40 text-xs flex items-center justify-center gap-2 active:scale-95"
              >
                {isLoggingIn ? (
                  <>
                    <RefreshCw className="animate-spin" size={15} />
                    <span>جاري التحقق والمصادقة...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={16} />
                    <span>تسجيل الدخول إلى الراوتر</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Device Control Card */}
        <div className="cyber-card p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-sm text-gray-200 font-bold mb-4 border-b border-slate-700/60 pb-3 flex items-center gap-2">
              <Cpu className="text-cyan-400" size={18} />
              <span>أوامر التحكم بالطاقة والشبكة</span>
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setConfirmAction('reboot')}
                className="flex items-center justify-center gap-1.5 px-3 py-3.5 bg-amber-950/40 hover:bg-amber-900/60 border border-amber-500/40 rounded-xl text-amber-300 font-bold text-xs transition-colors shadow-xs"
              >
                <RotateCcw size={15} /> إعادة التشغيل
              </button>
              <button
                onClick={() => setConfirmAction('shutdown')}
                className="flex items-center justify-center gap-1.5 px-3 py-3.5 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/40 rounded-xl text-rose-300 font-bold text-xs transition-colors shadow-xs"
              >
                <Power size={15} /> إيقاف التشغيل
              </button>
              <button
                onClick={() => handleToggleData(false)}
                className="flex items-center justify-center gap-1.5 px-3 py-3.5 bg-[#0b1324] hover:bg-[#1e293b] border border-slate-700 rounded-xl text-gray-300 font-bold text-xs transition-colors"
              >
                <WifiOff size={15} /> قطع البيانات
              </button>
              <button
                onClick={() => handleToggleData(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-3.5 bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-500/40 rounded-xl text-emerald-300 font-bold text-xs transition-colors"
              >
                <Wifi size={15} /> إعادة الاتصال
              </button>
            </div>

            {/* Antenna Settings */}
            <div className="mt-5 border-t border-slate-700/60 pt-4">
              <label className="text-xs text-gray-300 block mb-2 font-bold">
                إعدادات الهوائي (MIMO Antenna Configuration)
              </label>
              <div className="flex gap-2">
                <select
                  value={antennaType}
                  onChange={e => setAntennaType(e.target.value)}
                  className="flex-1 bg-[#0b1324] border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-gray-100 outline-none focus:border-cyan-500"
                >
                  <option value="0">تلقائي (Auto Detect)</option>
                  <option value="2">داخلي مدمج (Internal)</option>
                  <option value="1">خارجي ميمو (External)</option>
                  <option value="3">مختلط (Mixed 1/2)</option>
                </select>
                <button
                  onClick={handleSaveAntenna}
                  disabled={isSavingAntenna}
                  className="px-5 py-2.5 bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 rounded-xl text-white text-xs font-bold transition-colors flex items-center gap-1.5"
                >
                  {isSavingAntenna ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
                  <span>حفظ</span>
                </button>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-gray-400 mt-4 pt-3 border-t border-slate-700/60 leading-relaxed">
            * تنبيه: معظم أوامر التحكم بالطاقة والهوائي تتطلب تسجيل الدخول المسبق كمسؤول لحماية الراوتر.
          </div>
        </div>
      </div>

      {/* Connected Devices Table */}
      <div className="cyber-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Users className="text-cyan-400" size={18} />
            <h3 className="text-xs sm:text-sm text-gray-200 font-bold">
              الأجهزة المتصلة بالراوتر ({devices.length})
            </h3>
          </div>
          <button
            onClick={handleRefreshDevices}
            disabled={isRefreshingDevices}
            className="flex items-center gap-1.5 text-xs text-cyan-300 hover:text-cyan-200 font-bold bg-[#0b1324] px-3.5 py-2 rounded-xl border border-slate-700 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={13} className={isRefreshingDevices ? 'animate-spin' : ''} />
            <span>تحديث القائمة</span>
          </button>
        </div>

        {devices.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-slate-700/60 bg-[#0b1324]/50">
                  <th className="text-right py-3 px-3.5">#</th>
                  <th className="text-right py-3 px-3.5">اسم الجهاز</th>
                  <th className="text-right py-3 px-3.5">عنوان IP</th>
                  <th className="text-right py-3 px-3.5">عنوان MAC</th>
                  <th className="text-right py-3 px-3.5">نوع الاتصال</th>
                  <th className="text-right py-3 px-3.5">مدة الاتصال</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {devices.map((d, i) => (
                  <tr key={d.macAddress + i} className="hover:bg-[#1e293b]/50 transition-colors">
                    <td className="py-3 px-3.5 text-gray-500 font-mono" dir="ltr">{i + 1}</td>
                    <td className="py-3 px-3.5 text-gray-100 font-bold">{d.hostName || 'غير معروف'}</td>
                    <td className="py-3 px-3.5 font-mono font-bold text-cyan-300" dir="ltr">{d.ipAddress}</td>
                    <td className="py-3 px-3.5 font-mono text-gray-400" dir="ltr">{d.macAddress}</td>
                    <td className="py-3 px-3.5">
                      <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-black ${
                        d.associatedSsid === 'LAN'
                          ? 'bg-blue-950 text-blue-300 border border-blue-800'
                          : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      }`}>
                        {d.associatedSsid || 'Wi-Fi'}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 font-mono text-gray-400" dir="ltr">{d.associatedTime || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-gray-400 text-center py-8 text-xs bg-[#0b1324] rounded-2xl border border-slate-700/60 flex flex-col items-center justify-center space-y-2">
            <Users size={32} className="opacity-30" />
            <span>{isLoggedIn ? 'لا توجد أجهزة متصلة بالراوتر حالياً' : 'قم بتسجيل الدخول لعرض قائمة الأجهزة المتصلة'}</span>
          </div>
        )}
      </div>

      {/* Full Device Specifications */}
      <div className="cyber-card p-5">
        <h3 className="text-xs sm:text-sm text-gray-200 font-bold mb-4 border-b border-slate-700/60 pb-3 flex items-center gap-2">
          <Server className="text-cyan-400" size={17} />
          <span>بيانات ومعلومات العتاد والبرمجية (Device Specifications)</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {device ? Object.entries({
            'اسم الموديل': device.deviceName,
            'الرقم التسلسلي (Serial)': device.serialNumber,
            'رقم IMEI': device.imei,
            'رقم IMSI': device.imsi,
            'رقم الشريحة ICCID': device.iccid,
            'إصدار العتاد (Hardware)': device.hardwareVersion,
            'إصدار السوفتوير (Software)': device.softwareVersion,
            'إصدار واجهة الويب (Web UI)': device.webUIVersion,
            'الماك أدرس LAN 1': device.macAddress1,
            'الماك أدرس LAN 2': device.macAddress2,
            'الماك أدرس Wi-Fi 2.4GHz': device.wifiMac0,
            'الماك أدرس Wi-Fi 5GHz': device.wifiMac1,
            'وضع الدعم (Support Mode)': device.supportMode,
            'عائلة المنتج': device.productFamily,
          }).filter(([, v]) => v).map(([key, value]) => (
            <div key={key} className="flex justify-between items-center bg-[#0b1324] rounded-xl px-4 py-3 border border-slate-700/50">
              <span className="text-gray-400 font-medium">{key}</span>
              <span className="font-mono text-cyan-300 font-black text-[11px]" dir="ltr">{value}</span>
            </div>
          )) : (
            <div className="text-gray-500 text-center py-6 col-span-2 text-xs flex items-center justify-center gap-2">
              <RefreshCw size={14} className="animate-spin text-cyan-400" />
              <span>جاري تحميل بيانات العتاد والبرمجية...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
