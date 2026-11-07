import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  MonitorSmartphone,
  Radio,
  Activity,
  RefreshCw,
  RotateCcw,
  WifiOff,
  Wifi,
  AlertTriangle,
  PlayCircle,
  Lock,
  ShieldCheck,
  Zap,
  SlidersHorizontal,
  X,
  Target,
} from 'lucide-react';
import { useApp } from '../App';
import CircularGauge from '../components/CircularGauge';
import NotificationBanner, { type NotificationType } from '../components/NotificationBanner';
import IpHunterModal from '../components/IpHunterModal';
import { formatBytes, formatSpeed, formatTime, formatDuration } from '../utils/dataFormat';
import { getNetworkTypeLabel, getNetworkGeneration, getNetworkColor, calcSignalBars } from '../utils/signalCalc';
import { getCarrierInfo } from '../utils/bandInfo';
import { ipHunterService, type IpHunterState, type IpHunterConfig } from '../utils/ipHunterService';
import type { SignalInfo, TrafficStats, ConnectionStatus, DeviceInfo, MonthlyTraffic } from '../api/types';

export default function Dashboard() {
  const { api, host, isConnected, setIsConnected, isDemo, setIsDemo, isLoggedIn } = useApp();
  const [signal, setSignal] = useState<SignalInfo | null>(null);
  const [traffic, setTraffic] = useState<TrafficStats | null>(null);
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [monthly, setMonthly] = useState<MonthlyTraffic | null>(null);
  const [carrierName, setCarrierName] = useState('STC');
  const [carrierFlag, setCarrierFlag] = useState('🇸🇦');
  const [wanIp, setWanIp] = useState('192.168.8.1');
  const [selectedMode, setSelectedMode] = useState('00');
  const [showSpeedTest, setShowSpeedTest] = useState(false);
  const [isCheckingReal, setIsCheckingReal] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);

  // Granular action loading states
  const [activeModeTarget, setActiveModeTarget] = useState<string | null>(null);
  const [isRefreshingIp, setIsRefreshingIp] = useState(false);
  const [isTogglingData, setIsTogglingData] = useState<boolean | null>(null); // true = connecting, false = disconnecting
  const [showRebootModal, setShowRebootModal] = useState(false);
  const [isRebooting, setIsRebooting] = useState(false);

  // IP Subnet & Tower Hunter State
  const [showIpHunterModal, setShowIpHunterModal] = useState(false);
  const [hunterState, setHunterState] = useState<IpHunterState>(ipHunterService.getState());
  const [hunterConfig, setHunterConfig] = useState<IpHunterConfig>(ipHunterService.getConfig());

  useEffect(() => {
    const unsub = ipHunterService.subscribe(s => {
      setHunterState(s);
      setHunterConfig(ipHunterService.getConfig());
    });
    return unsub;
  }, []);

  // Toast notification state
  const [notification, setNotification] = useState<{
    message: string;
    type: NotificationType;
    title?: string;
  } | null>(null);

  const isMountedRef = useRef(true);
  const isFetchingRef = useRef(false);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeTimeoutsRef = useRef<number[]>([]);

  const registerTimeout = useCallback((fn: () => void | Promise<void>, delay: number) => {
    const id = window.setTimeout(async () => {
      activeTimeoutsRef.current = activeTimeoutsRef.current.filter(t => t !== id);
      if (isMountedRef.current) {
        try {
          await fn();
        } catch (e) {
          console.error('SafeTimeout execution error:', e);
        }
      }
    }, delay);
    activeTimeoutsRef.current.push(id);
    return id;
  }, []);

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
      activeTimeoutsRef.current.forEach(t => clearTimeout(t));
      activeTimeoutsRef.current = [];
    };
  }, []);

  // Clear mock data immediately when switching to real mode
  useEffect(() => {
    if (!isDemo) {
      setSignal(null);
      setTraffic(null);
      setStatus(null);
      setDevice(null);
      setMonthly(null);
      setIsConnected(false);
      setIsCheckingReal(true);
      setAuthRequired(false);
    }
  }, [isDemo, setIsConnected]);

  const fetchData = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      const statusData = await api.getStatus().catch(() => null);
      if (!isMountedRef.current) return;
      if (statusData) {
        setStatus(statusData);
        setIsConnected(true);
        setIsCheckingReal(false);
      }

      try {
        const signalData = await api.getSignal();
        if (!isMountedRef.current) return;
        setSignal(signalData);
        setAuthRequired(false);
        ipHunterService.checkTowerWatchdog(signalData, api);
        if (signalData.plmn) {
          const carrier = getCarrierInfo(signalData.plmn);
          if (carrier && isMountedRef.current) {
            setCarrierName(carrier.name);
            setCarrierFlag(carrier.flag);
          }
        }
      } catch (err: any) {
        if (!isMountedRef.current) return;
        if (err.message === 'AUTH_REQUIRED' || err.code === '100003') {
          setAuthRequired(true);
        }
      }

      const trafficData = await api.getTrafficStats().catch(() => null);
      if (isMountedRef.current && trafficData) {
        setTraffic(trafficData);
      }
    } catch {
      if (!isMountedRef.current) return;
      if (!isDemo) {
        setIsConnected(false);
        setIsCheckingReal(false);
        setSignal(null);
        setTraffic(null);
        setStatus(null);
      }
    } finally {
      isFetchingRef.current = false;
    }
  }, [api, isDemo, setIsConnected]);

  useEffect(() => {
    api.getDeviceInfo().then(d => {
      if (isMountedRef.current) {
        setDevice(d);
        if (d.wanIpAddress) {
          setWanIp(d.wanIpAddress);
          ipHunterService.checkIpWatchdog(d.wanIpAddress, api);
        }
      }
    }).catch(() => {});

    api.getMonthlyStats().then(m => {
      if (isMountedRef.current) setMonthly(m);
    }).catch(() => {});
  }, [api, isDemo]);

  useEffect(() => {
    fetchData();
    const id = setInterval(fetchData, isDemo ? 1000 : 2500);
    return () => clearInterval(id);
  }, [fetchData, isDemo]);

  const netGen = status ? getNetworkGeneration(status.currentNetworkType) : '5G';
  const netLabel = status ? getNetworkTypeLabel(status.currentNetworkType) : 'NR(5G)';
  const netColor = getNetworkColor(netGen);
  const bars = status ? calcSignalBars(status.signalStrength) : 5;

  const handleSetMode = async (mode: string, label: string) => {
    setActiveModeTarget(mode);
    showToast(`جاري تغيير نمط الشبكة إلى (${label})...`, 'loading', 'نمط الشبكة', 0);

    try {
      const ok = await api.setNetMode(mode, '3FFFFFFF', '7FFFFFFFFFFFFFFF');
      if (!isMountedRef.current) return;
      if (ok) {
        setSelectedMode(mode);
        showToast(`✅ تم تطبيق نمط الشبكة بنجاح: ${label}`, 'success', 'اكتمل التغيير');
        registerTimeout(() => fetchData(), 1000);
      } else {
        showToast('❌ تعذر تغيير نمط الشبكة. قد يتطلب الراوتر تسجيل الدخول كمسؤول.', 'error');
      }
    } catch {
      if (isMountedRef.current) {
        showToast('❌ خطأ في الاتصال بالراوتر أثناء تغيير النمط', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setActiveModeTarget(null);
      }
    }
  };

  const handleRefreshIp = async () => {
    setIsRefreshingIp(true);
    showToast('جاري إرسال أمر تجديد عنوان IP (Network Re-register)...', 'loading', 'تجديد الاتصال', 0);

    try {
      await api.refreshIp();
      if (!isMountedRef.current) return;
      showToast('✅ تم إرسال أمر تجديد الـ IP. جاري تحديث بيانات الاتصال...', 'success');

      registerTimeout(async () => {
        if (!isMountedRef.current) return;
        try {
          await fetchData();
          if (!isMountedRef.current) return;
          const d = await api.getDeviceInfo().catch(() => null);
          if (d && isMountedRef.current) {
            setDevice(d);
            if (d.wanIpAddress) {
              setWanIp(d.wanIpAddress);
              ipHunterService.checkIpWatchdog(d.wanIpAddress, api);
            }
          }
        } catch {
          // Handled safely
        }
      }, 2500);
    } catch {
      if (isMountedRef.current) {
        showToast('❌ تعذر تجديد عنوان الـ IP', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsRefreshingIp(false);
      }
    }
  };

  const handleConfirmReboot = async () => {
    setIsRebooting(true);
    try {
      await api.controlDevice('reboot');
      showToast('✅ تم إرسال أمر إعادة التشغيل بنجاح. سيعود الراوتر للعمل خلال دقيقة.', 'success', 'إعادة التشغيل', 6000);
      setShowRebootModal(false);
    } catch {
      showToast('❌ خطأ أثناء إرسال أمر إعادة التشغيل للراوتر', 'error');
    } finally {
      setIsRebooting(false);
    }
  };

  const handleToggleData = async (enable: boolean) => {
    setIsTogglingData(enable);
    showToast(enable ? 'جاري إعادة الاتصال بالبيانات...' : 'جاري قطع اتصال البيانات...', 'loading', 'بيانات الشريحة', 0);

    try {
      await api.toggleData(enable);
      if (!isMountedRef.current) return;
      showToast(enable ? '✅ تم إعادة الاتصال بالبيانات بنجاح' : '✅ تم فصل اتصال البيانات بنجاح', 'success');
      registerTimeout(() => fetchData(), 1200);
    } catch {
      if (isMountedRef.current) {
        showToast('❌ تعذر تغيير حالة اتصال البيانات', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsTogglingData(null);
      }
    }
  };

  // Real Mode Disconnected State
  if (!isDemo && !isConnected) {
    return (
      <div className="animate-fade-in max-w-2xl mx-auto py-10 px-4 text-center">
        <div className="cyber-card p-6 sm:p-8 relative">
          <div className="w-16 h-16 bg-rose-950/80 border border-rose-500/50 rounded-2xl flex items-center justify-center mx-auto mb-4 text-rose-400 shadow-lg shadow-rose-950/50">
            {isCheckingReal ? (
              <RefreshCw className="animate-spin" size={32} />
            ) : (
              <AlertTriangle size={32} />
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-bold text-gray-100 mb-2">
            {isCheckingReal ? 'جاري فحص الاتصال براوتر هواوي...' : 'غير متصل براوتر هواوي'}
          </h2>

          <div className="inline-block px-3 py-1 bg-[#0b1324] rounded-lg border border-slate-700 text-xs font-mono text-cyan-400 mb-5" dir="ltr">
            http://{host}/
          </div>

          <div className="bg-[#0b1324] rounded-xl p-4 sm:p-5 text-xs text-gray-300 mb-6 text-right space-y-2.5 border border-slate-700/60 leading-relaxed">
            <div className="font-bold text-amber-400 flex items-center gap-1.5 mb-1 text-sm">
              <AlertTriangle size={16} />
              <span>أسباب محتملة لعدم الاتصال:</span>
            </div>
            <p>• جهاز الكمبيوتر الخاص بك متصل بشبكة Wi-Fi لراوتر آخر، بينما راوتر هواوي يعمل عادةً على <code className="text-cyan-300 font-mono">192.168.8.1</code>.</p>
            <p>• لتشغيل الوضع الحقيقي: اتصل بشبكة راوتر هواوي (عبر Wi-Fi أو سلك إيثرنت LAN) ثم اضغط "إعادة فحص الاتصال".</p>
            <p>• أو يمكنك تشغيل <b>وضع التجربة والمحاكاة (Demo)</b> في أي وقت لاستكشاف كافة الواجهات والترددات والسرعات.</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => setIsDemo(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold rounded-xl shadow-lg shadow-amber-950/50 text-xs transition-all active:scale-95"
            >
              <PlayCircle size={16} /> تفعيل وضع التجربة (Demo)
            </button>

            <button
              onClick={() => {
                setIsCheckingReal(true);
                fetchData();
              }}
              disabled={isCheckingReal}
              className="flex items-center gap-2 px-5 py-2.5 bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white font-bold rounded-xl shadow text-xs transition-all active:scale-95"
            >
              <RefreshCw size={14} className={isCheckingReal ? 'animate-spin' : ''} />
              <span>إعادة فحص الاتصال</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-5 max-w-7xl mx-auto">
      {/* Toast Notification Banner */}
      {notification && (
        <NotificationBanner
          message={notification.message}
          type={notification.type}
          title={notification.title}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Reboot Confirmation Modal */}
      {showRebootModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-[#334155] rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <div className="w-12 h-12 bg-amber-950/80 border border-amber-500/50 rounded-xl flex items-center justify-center mx-auto mb-3 text-amber-400">
              <RotateCcw size={24} />
            </div>
            <h3 className="text-base font-bold text-gray-100 text-center mb-2">
              تأكيد إعادة تشغيل الراوتر
            </h3>
            <p className="text-xs text-gray-300 text-center mb-5 leading-relaxed">
              هل أنت متأكد من إعادة تشغيل راوتر هواوي؟ سيتم قطع الاتصال بالإنترنت لمدة دقيقة تقريباً حتى اكتمال الإقلاع.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowRebootModal(false)}
                disabled={isRebooting}
                className="flex-1 py-2.5 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmReboot}
                disabled={isRebooting}
                className="flex-1 py-2.5 bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-all shadow flex items-center justify-center gap-1.5"
              >
                {isRebooting ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>جاري التنفيذ...</span>
                  </>
                ) : (
                  <span>نعم، أعد التشغيل</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IP Subnet Hunter & Tower Keeper Modal */}
      <IpHunterModal
        isOpen={showIpHunterModal}
        onClose={() => setShowIpHunterModal(false)}
        api={api}
        currentWanIp={wanIp}
        signal={signal}
        onIpChanged={(newIp) => setWanIp(newIp)}
      />

      {/* Speedtest Modal */}
      {showSpeedTest && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-5 animate-fade-in">
          <div className="bg-[#162032] border border-[#334155] rounded-2xl w-full max-w-3xl h-[520px] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-3.5 border-b border-[#334155] flex justify-between items-center bg-[#0e1626]">
              <span className="text-xs sm:text-sm font-bold text-cyan-400 flex items-center gap-2">
                <Activity size={16} /> فحص السرعة الحية للإنترنت (Fast.com)
              </span>
              <button
                onClick={() => setShowSpeedTest(false)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>
            <iframe
              src="https://fast.com"
              className="flex-1 w-full border-0 bg-white"
              title="speedtest"
            />
          </div>
        </div>
      )}

      {/* Auth Required Banner for Real Routers */}
      {!isDemo && (!isLoggedIn || authRequired) && (
        <div className="bg-gradient-to-r from-amber-950/90 to-amber-900/60 border border-amber-500/60 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xl animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Lock size={20} />
            </div>
            <div>
              <h4 className="text-xs sm:text-sm font-bold text-amber-200">الراوتر يتطلب تسجيل الدخول المسبق</h4>
              <p className="text-[11px] sm:text-xs text-amber-300/80 mt-0.5">
                تتطلب راوترات هواوي تسجيل الدخول المسبق لعرض قراءات الإشارة الدقيقة (RSRP / SINR) وتفاصيل البرج والترددات.
              </p>
            </div>
          </div>
          <Link
            to="/system"
            className="px-4 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs transition-all shadow shrink-0 flex items-center gap-1.5"
          >
            <ShieldCheck size={16} /> تسجيل الدخول الآن
          </Link>
        </div>
      )}

      {/* Quick Network Mode & Actions Toolbar */}
      <div className="cyber-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        {/* Network Mode Switches */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <span className="text-xs font-bold text-gray-400 ml-1 flex items-center gap-1">
            <SlidersHorizontal size={14} /> النمط:
          </span>
          {[
            { id: '00', label: 'تلقائي' },
            { id: '08', label: '5G' },
            { id: '03', label: '4G' },
            { id: '02', label: '3G' },
            { id: '01', label: '2G' },
          ].map(m => {
            const isLoading = activeModeTarget === m.id;
            const isSelected = selectedMode === m.id;
            return (
              <button
                key={m.id}
                disabled={activeModeTarget !== null}
                onClick={() => handleSetMode(m.id, m.label)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-cyan-600/90 border-cyan-400 text-white shadow-cyan-900/40 shadow-sm'
                    : 'bg-[#0b1324] border-slate-700 text-gray-300 hover:bg-[#1e293b]'
                } ${activeModeTarget !== null ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                {isLoading && <RefreshCw size={12} className="animate-spin text-cyan-300" />}
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            to="/diagnostics"
            className="px-3 py-1.5 bg-gradient-to-r from-cyan-950/90 to-indigo-950/80 hover:from-cyan-900 hover:to-indigo-900 border border-cyan-500/50 text-cyan-300 rounded-xl text-xs font-bold transition-all shadow flex items-center gap-1.5"
            title="فتح فحص السرعة والـ Ping المتقدم"
          >
            <Zap size={13} className="text-cyan-400" />
            <span>فحص السرعة والـ Ping</span>
          </Link>
          <button
            onClick={() => handleToggleData(false)}
            disabled={isTogglingData !== null}
            className="px-3 py-1.5 bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-300 rounded-xl text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1"
            title="قطع الاتصال بالإنترنت"
          >
            {isTogglingData === false ? (
              <RefreshCw size={13} className="animate-spin" />
            ) : (
              <WifiOff size={13} />
            )}
            <span>قطع البيانات</span>
          </button>
          <button
            onClick={() => handleToggleData(true)}
            disabled={isTogglingData !== null}
            className="px-3 py-1.5 bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1"
            title="إعادة الاتصال بالإنترنت"
          >
            {isTogglingData === true ? (
              <RefreshCw size={13} className="animate-spin" />
            ) : (
              <Wifi size={13} />
            )}
            <span>اتصال</span>
          </button>
          <button
            onClick={() => setShowRebootModal(true)}
            className="px-3 py-1.5 bg-amber-950/70 hover:bg-amber-900 border border-amber-500/40 text-amber-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
            title="إعادة تشغيل الراوتر"
          >
            <RotateCcw size={13} />
            <span>إعادة تشغيل</span>
          </button>
          <Link
            to="/wifi"
            className="px-3 py-1.5 bg-blue-950/70 hover:bg-blue-900 border border-blue-500/40 text-blue-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
            title="إدارة شبكات الواي فاي وحظر الأجهزة المتصلة"
          >
            <Wifi size={13} />
            <span>الواي فاي والأجهزة</span>
          </Link>
          <Link
            to="/automation"
            className="px-3 py-1.5 bg-purple-950/70 hover:bg-purple-900 border border-purple-500/40 text-purple-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
            title="جدولة إعادة التشغيل اليومية وتجديد الـ IP التلقائي"
          >
            <Zap size={13} />
            <span>الأتمتة والمهام</span>
          </Link>
        </div>
      </div>

      {/* Row 1: Status, Speed, Data Usage */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Connection Status Card */}
        <div className="cyber-card p-5 relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-gray-400">حالة الاتصال والشبكة</h3>
              <span className="text-2xl drop-shadow">{carrierFlag}</span>
            </div>

            <div className="flex items-center gap-4 mb-3">
              <div className="flex items-end gap-1.5 h-12 bg-[#0b1324] px-2.5 py-1.5 rounded-xl border border-slate-700/60">
                {[1, 2, 3, 4, 5].map(i => (
                  <div
                    key={i}
                    className={`w-2.5 rounded-xs transition-all duration-300 ${
                      i <= bars ? '' : 'opacity-20'
                    }`}
                    style={{
                      height: `${i * 7 + 6}px`,
                      backgroundColor: i <= bars ? (bars >= 4 ? '#22c55e' : bars >= 2 ? '#eab308' : '#ef4444') : '#334155'
                    }}
                  />
                ))}
              </div>

              <div>
                <div className="text-3xl font-black tracking-tight" style={{ color: netColor }}>
                  {netGen}
                </div>
                <div className="text-xs text-gray-400 font-medium">{netLabel}</div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-700/50 pt-2.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-gray-400">مزود الخدمة:</span>
              <span className="text-cyan-300 font-black text-sm">{carrierName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-400">الموديل:</span>
              <span className="text-gray-200 font-mono text-[11px]" dir="ltr">
                {device?.deviceName || 'Huawei 5G CPE'}
              </span>
            </div>
          </div>
        </div>

        {/* Live Traffic Card */}
        <div className="cyber-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-gray-400">السرعة اللحظية</h3>
              <Link
                to="/diagnostics"
                className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1.5 bg-cyan-950/60 px-2.5 py-1 rounded-lg border border-cyan-500/40 transition-all hover:bg-cyan-900/60"
                title="فتح شاشة الفحص المتقدم واختبار السرعة والـ Ping"
              >
                <span>فحص السرعة والـ Ping</span>
                <Activity size={13} className="animate-pulse" />
              </Link>
            </div>

            <div className="space-y-2.5">
              <div className="bg-[#0b1324] rounded-xl p-3 flex items-center justify-between border border-slate-700/60">
                <div className="flex items-center gap-2 text-emerald-400">
                  <ArrowDown size={18} />
                  <span className="text-xs font-bold">تحميل (Download)</span>
                </div>
                <span
                  className="text-xl font-mono font-black text-emerald-400"
                  dir="ltr"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {traffic ? formatSpeed(traffic.currentDownloadRate) : '0 B/s'}
                </span>
              </div>

              <div className="bg-[#0b1324] rounded-xl p-3 flex items-center justify-between border border-slate-700/60">
                <div className="flex items-center gap-2 text-cyan-400">
                  <ArrowUp size={18} />
                  <span className="text-xs font-bold">رفع (Upload)</span>
                </div>
                <span
                  className="text-xl font-mono font-black text-cyan-400"
                  dir="ltr"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {traffic ? formatSpeed(traffic.currentUploadRate) : '0 B/s'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-700/50 text-gray-400">
            <span className="flex items-center gap-1.5">
              <Clock size={13} className="text-cyan-400" /> مدة الاتصال:
            </span>
            <span className="font-mono text-gray-200 font-bold" dir="ltr">
              {traffic ? formatTime(traffic.currentConnectTime) : '00:00:00'}
            </span>
          </div>
        </div>

        {/* Data Usage & WAN IP Card */}
        <div className="cyber-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-gray-400">استهلاك البيانات</h3>
              <MonitorSmartphone className="text-cyan-400" size={18} />
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-700/40">
                <span className="text-gray-400">الجلسة الحالية:</span>
                <span className="font-mono text-cyan-300 font-bold" dir="ltr">
                  {traffic ? formatBytes(traffic.currentDownload + traffic.currentUpload) : '0 B'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-700/40">
                <span className="text-gray-400">الاستهلاك الشهري:</span>
                <span className="font-mono text-amber-400 font-bold" dir="ltr">
                  {monthly ? formatBytes(monthly.currentMonthDownload + monthly.currentMonthUpload) : '0 B'}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-gray-400">إجمالي وقت الاتصال:</span>
                <span className="font-mono text-gray-300" dir="ltr">
                  {traffic ? formatDuration(traffic.totalConnectTime) : '00:00:00'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-700/50 bg-[#0b1324] -mx-2 -mb-2 p-2.5 rounded-xl flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-gray-500 font-mono">WAN IPv4</span>
                {hunterConfig.autoGuardEnabled && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 font-mono font-bold" title="حارس النطاق مفعل">
                    🔒 {hunterConfig.preferredSubnet}*
                  </span>
                )}
                {hunterConfig.towerGuardEnabled && hunterState.isTowerDeviated && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-500/40 text-amber-300 font-bold animate-pulse" title="الراوتر انتقل لبرج آخر">
                    ⚠️ تغير البرج
                  </span>
                )}
              </div>
              <div className="text-xs font-mono font-black text-emerald-400" dir="ltr">{wanIp}</div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setShowIpHunterModal(true)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 border rounded-xl text-xs font-bold transition-all shadow-sm ${
                  hunterState.status === 'hunting'
                    ? 'bg-cyan-950/90 border-cyan-400 text-cyan-300 animate-pulse'
                    : hunterState.isTowerDeviated
                    ? 'bg-amber-950/70 border-amber-500/50 text-amber-300'
                    : 'bg-[#162032] hover:bg-[#1e2c45] border-slate-700 text-gray-300'
                }`}
                title="تثبيت نطاق الـ IP والبرج المفضل"
              >
                <Target size={13} className={hunterState.status === 'hunting' ? 'animate-spin text-cyan-400' : 'text-cyan-400'} />
                <span>
                  {hunterState.status === 'hunting'
                    ? `جاري البحث (${hunterState.currentAttempt})...`
                    : 'تثبيت النطاق'}
                </span>
              </button>

              <button
                onClick={handleRefreshIp}
                disabled={isRefreshingIp || hunterState.status === 'hunting'}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-900/50 hover:bg-cyan-800 disabled:opacity-50 border border-cyan-500/40 rounded-xl text-xs font-bold text-cyan-300 transition-all shadow-sm"
                title="تجديد عنوان WAN للحصول على مسار أسرع"
              >
                <RefreshCw size={12} className={isRefreshingIp ? 'animate-spin' : ''} />
                <span>{isRefreshingIp ? 'جاري التجديد...' : 'تجديد IP'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Signal Metrics Circular Gauges */}
      <div>
        <h3 className="text-xs font-bold text-cyan-400 mb-3 flex items-center gap-1.5">
          <Radio size={16} /> قراءات الإشارة اللحظية (Live Signal Metrics)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {signal && (
            <>
              <CircularGauge label="RSRP" subtitle="قوة الإشارة" value={signal.rsrp} type="rsrp" unit="dBm" size={145} />
              <CircularGauge label="RSRQ" subtitle="جودة الإشارة" value={signal.rsrq} type="rsrq" unit="dB" size={145} />
              <CircularGauge label="SINR" subtitle="النقاء والتشويش" value={signal.sinr} type="sinr" unit="dB" size={145} />
              <CircularGauge label="RSSI" subtitle="الإشارة الإجمالية" value={signal.rssi} type="rssi" unit="dBm" size={145} />
            </>
          )}
        </div>
      </div>

      {/* Row 3: Advanced Modulation & Carrier Engineering Card */}
      <div className="cyber-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-slate-700/60 pb-3">
          <div className="flex items-center gap-2">
            <Zap className="text-amber-400" size={18} />
            <h3 className="text-xs sm:text-sm font-bold text-gray-200">هندسة الإشارة والتضمين الرقمي (QAM & Modulation)</h3>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-950 border border-cyan-800 text-cyan-300 font-mono font-bold">
              HiLink Carrier Metrics
            </span>
          </div>
          {device?.bootTime && (
            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-mono">
              <Clock size={13} className="text-cyan-400" />
              <span>مدة تشغيل الراوتر:</span>
              <span className="text-cyan-300 font-bold" dir="ltr">{device.bootTime}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-xs">
          {/* QAM 0 */}
          <div className="bg-[#0b1324] rounded-xl p-3 border border-slate-700/60 text-center flex flex-col justify-between">
            <span className="text-[11px] text-gray-400">تضمين التنزيل 0 (QAM)</span>
            <div className="my-2">
              <span
                className={`inline-block px-3 py-1 rounded-lg text-xs font-black font-mono border ${
                  signal?.qam0 === '256QAM'
                    ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500/50 shadow-emerald-950 shadow-sm'
                    : signal?.qam0 === '64QAM'
                    ? 'bg-amber-950/80 text-amber-300 border-amber-500/50'
                    : signal?.qam0 === '16QAM'
                    ? 'bg-yellow-950/80 text-yellow-400 border-yellow-500/50'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
                dir="ltr"
              >
                {signal?.qam0 || '-'}
              </span>
            </div>
            <span className="text-[10px] text-gray-500 font-mono" dir="ltr">MCS: {signal?.dlMcs0 || '-'}</span>
          </div>

          {/* QAM 1 */}
          <div className="bg-[#0b1324] rounded-xl p-3 border border-slate-700/60 text-center flex flex-col justify-between">
            <span className="text-[11px] text-gray-400">تضمين التنزيل 1 (QAM)</span>
            <div className="my-2">
              <span
                className={`inline-block px-3 py-1 rounded-lg text-xs font-black font-mono border ${
                  signal?.qam1 === '256QAM'
                    ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500/50 shadow-emerald-950 shadow-sm'
                    : signal?.qam1 === '64QAM'
                    ? 'bg-amber-950/80 text-amber-300 border-amber-500/50'
                    : signal?.qam1 === '16QAM'
                    ? 'bg-yellow-950/80 text-yellow-400 border-yellow-500/50'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
                dir="ltr"
              >
                {signal?.qam1 || '-'}
              </span>
            </div>
            <span className="text-[10px] text-gray-500 font-mono" dir="ltr">MCS: {signal?.dlMcs1 || '-'}</span>
          </div>

          {/* UL MCS */}
          <div className="bg-[#0b1324] rounded-xl p-3 border border-slate-700/60 text-center flex flex-col justify-between">
            <span className="text-[11px] text-gray-400">تضمين الرفع (UL MCS)</span>
            <div className="my-2 text-lg font-mono font-black text-cyan-300" dir="ltr">
              {signal?.ulMcs ? `⇑ ${signal.ulMcs}` : '-'}
            </div>
            <span className="text-[10px] text-gray-500 font-mono" dir="ltr">TBS: {signal?.ulTbs || '-'}</span>
          </div>

          {/* CQI */}
          <div className="bg-[#0b1324] rounded-xl p-3 border border-slate-700/60 text-center flex flex-col justify-between">
            <span className="text-[11px] text-gray-400">جودة القناة (CQI)</span>
            <div className="my-2 text-base font-mono font-black text-emerald-400" dir="ltr">
              {signal?.cqi0 ? `${signal.cqi0} / ${signal.cqi1 || signal.cqi0}` : '-'}
            </div>
            <span className="text-[10px] text-gray-500">Channel Quality</span>
          </div>

          {/* Carrier Frequency */}
          <div className="bg-[#0b1324] rounded-xl p-3 border border-slate-700/60 text-center flex flex-col justify-between">
            <span className="text-[11px] text-gray-400">تردد الناقل (Carrier)</span>
            <div className="my-2 text-xs font-mono font-bold text-cyan-300 leading-tight" dir="ltr">
              {signal?.dlFreqMhz ? (
                <>
                  <div>DL: {signal.dlFreqMhz.includes('MHz') ? signal.dlFreqMhz : `${signal.dlFreqMhz} MHz`}</div>
                  {signal.ulFreqMhz && (
                    <div className="text-[10px] text-gray-400">UL: {signal.ulFreqMhz.includes('MHz') ? signal.ulFreqMhz : `${signal.ulFreqMhz} MHz`}</div>
                  )}
                </>
              ) : (
                <span className="text-gray-400">{signal?.band ? `Band ${signal.band}` : '-'}</span>
              )}
            </div>
            <span className="text-[10px] text-gray-500 font-mono" dir="ltr">{signal?.dlBandwidth || '20 MHz'}</span>
          </div>

          {/* TX Power */}
          <div className="bg-[#0b1324] rounded-xl p-3 border border-slate-700/60 text-center flex flex-col justify-between">
            <span className="text-[11px] text-gray-400">قوة بث الراوتر (TX Power)</span>
            <div className="my-2 text-sm font-mono font-black text-amber-300" dir="ltr">
              {signal?.txpower ? `${signal.txpower} dBm` : '-'}
            </div>
            <span className="text-[10px] text-gray-500 truncate" title={signal?.txPowerDetail}>
              {signal?.txPowerDetail || 'Uplink Power'}
            </span>
          </div>
        </div>

        {/* 5G NR Extended Strip if 5G detected */}
        {(signal?.nrRsrp !== undefined || signal?.nrBand) && (
          <div className="mt-3.5 pt-3 border-t border-slate-700/60 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="flex items-center justify-between bg-[#0b1324] rounded-xl px-3 py-2 border border-purple-500/30">
              <span className="text-purple-300 font-bold">5G Band:</span>
              <span className="font-mono text-purple-200 font-black" dir="ltr">{signal.nrBand || 'N78'}</span>
            </div>
            <div className="flex items-center justify-between bg-[#0b1324] rounded-xl px-3 py-2 border border-purple-500/30">
              <span className="text-purple-300 font-bold">5G RSRP:</span>
              <span className="font-mono text-purple-200 font-black" dir="ltr">{signal.nrRsrp ? `${signal.nrRsrp} dBm` : '-'}</span>
            </div>
            <div className="flex items-center justify-between bg-[#0b1324] rounded-xl px-3 py-2 border border-purple-500/30">
              <span className="text-purple-300 font-bold">5G SINR:</span>
              <span className="font-mono text-purple-200 font-black" dir="ltr">{signal.nrSinr ? `${signal.nrSinr} dB` : '-'}</span>
            </div>
            <div className="flex items-center justify-between bg-[#0b1324] rounded-xl px-3 py-2 border border-purple-500/30">
              <span className="text-purple-300 font-bold">5G BW:</span>
              <span className="font-mono text-purple-200 font-black" dir="ltr">{signal.nrDlBw || '100 MHz'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Row 4: Tower & Device Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Tower Info */}
        <div className="cyber-card p-5">
          <div className="flex items-center justify-between mb-3 border-b border-slate-700/60 pb-2.5">
            <h3 className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
              <Radio className="text-cyan-400" size={16} /> معلومات البرج والخلية (Tower Info)
            </h3>
            <span className="text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800 px-2 py-0.5 rounded-lg font-mono font-bold">
              eNodeB Calculator
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {[
              { label: 'PCI (رقم البرج)', value: signal?.pci },
              { label: 'Cell ID (رقم الخلية)', value: signal?.cellId },
              { label: 'eNBID / Cell', value: signal?.enodebId ? `${signal.enodebId} / ${signal.shortCellId}` : '-' },
              { label: 'TAC / LAC', value: signal?.tac || signal?.lac },
              { label: 'التردد الحالي (Band)', value: signal?.band ? (signal.dlFreqMhz ? `B${signal.band} (${signal.dlFreqMhz.includes('MHz') ? signal.dlFreqMhz : `${signal.dlFreqMhz} MHz`})` : `B${signal.band}`) : '-' },
              { label: 'EARFCN', value: signal?.arfcn },
              { label: 'عرض القناة (DL BW)', value: signal?.dlBandwidth || '20 MHz' },
              { label: 'عرض الرفع (UL BW)', value: signal?.ulBandwidth || '20 MHz' },
            ].map(item => (
              <div key={item.label} className="flex justify-between bg-[#0b1324] rounded-xl px-3 py-2 border border-slate-700/50">
                <span className="text-gray-400">{item.label}</span>
                <span className="font-mono text-cyan-300 font-black" dir="ltr">{item.value || '-'}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Device Specs */}
        <div className="cyber-card p-5">
          <div className="flex items-center justify-between mb-3 border-b border-slate-700/60 pb-2.5">
            <h3 className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
              <MonitorSmartphone className="text-cyan-400" size={16} /> بيانات الجهاز والبرمجية
            </h3>
          </div>

          <div className="space-y-1.5 text-xs">
            {device ? [
              { label: 'الموديل', value: device.deviceName },
              { label: 'IMEI', value: device.imei },
              { label: 'IMSI', value: device.imsi },
              { label: 'ICCID', value: device.iccid },
              { label: 'Software Version', value: device.softwareVersion },
              { label: 'Web UI Version', value: device.webUIVersion },
              { label: 'LAN MAC', value: device.macAddress1 },
            ].map(item => (
              <div key={item.label} className="flex justify-between bg-[#0b1324] rounded-xl px-3 py-1.5 border border-slate-700/50">
                <span className="text-gray-400">{item.label}</span>
                <span className="font-mono text-gray-200 text-[11px] font-bold" dir="ltr">{item.value || '-'}</span>
              </div>
            )) : (
              <div className="text-gray-500 text-center py-4 flex items-center justify-center gap-2">
                <RefreshCw size={14} className="animate-spin text-cyan-400" />
                <span>جاري تحميل بيانات الجهاز...</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
