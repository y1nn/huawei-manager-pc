import { useState, useEffect, useMemo } from 'react';
import {
  RotateCcw,
  RefreshCw,
  Clock,
  Play,
  Square,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Zap,
  Calendar,
  Sliders,
  Copy,
  Check,
  FileSpreadsheet,
  Radio,
  Signal,
  ArrowRightLeft,
  Target,
} from 'lucide-react';
import { useApp } from '../App';
import {
  automationService,
  type AutomationState,
  type ScheduleRepeatType,
} from '../utils/automationService';
import NotificationBanner, { type NotificationType } from '../components/NotificationBanner';
import IpHunterModal from '../components/IpHunterModal';
import { ipHunterService, type IpHunterConfig } from '../utils/ipHunterService';

export default function Automation() {
  const { api, isDemo } = useApp();

  // الحالة المشتركة لخدمة الأتمتة
  const [state, setState] = useState<AutomationState>(() => automationService.getState());

  // IP Hunter & Tower Guard Modal State
  const [showIpHunterModal, setShowIpHunterModal] = useState(false);
  const [hunterConfig, setHunterConfig] = useState<IpHunterConfig>(() => ipHunterService.getConfig());

  useEffect(() => {
    const unsub = ipHunterService.subscribe(() => {
      setHunterConfig(ipHunterService.getConfig());
    });
    return unsub;
  }, []);

  // إشعارات وتنبيهات الصفحة
  const [notification, setNotification] = useState<{
    message: string;
    type: NotificationType;
    title?: string;
  } | null>(null);

  // حالات النوافذ المنبثقة للتأكيد
  const [showRebootModal, setShowRebootModal] = useState(false);
  const [showClearSignalModal, setShowClearSignalModal] = useState(false);
  const [showClearIpModal, setShowClearIpModal] = useState(false);

  // حالات الأزرار التفاعلية
  const [copiedIp, setCopiedIp] = useState(false);
  const [isRefreshingWan, setIsRefreshingWan] = useState(false);

  // الاشتراك في خدمة الأتمتة الخلفية
  useEffect(() => {
    const unsubscribe = automationService.subscribe(() => {
      setState(automationService.getState());
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const showToast = (message: string, type: NotificationType = 'info', title?: string, duration = 4000) => {
    setNotification({ message, type, title });
    if (duration > 0) {
      setTimeout(() => {
        setNotification(null);
      }, duration);
    }
  };

  // نسخ عنوان الـ WAN IP
  const handleCopyIp = () => {
    if (state.currentWanIp && state.currentWanIp !== '---') {
      navigator.clipboard.writeText(state.currentWanIp);
      setCopiedIp(true);
      showToast('تم نسخ عنوان IP إلى الحافظة', 'success', 'نسخ');
      setTimeout(() => setCopiedIp(false), 2000);
    }
  };

  // تحديث عنوان الـ WAN IP يدوياً
  const handleRefreshWan = async () => {
    setIsRefreshingWan(true);
    await automationService.refreshWanIp();
    setIsRefreshingWan(false);
    showToast('تم فحص وتحديث عنوان IP', 'info');
  };

  // تنفيذ إعادة التشغيل الفوري
  const handleExecuteReboot = async () => {
    setShowRebootModal(false);
    showToast('جاري إرسال أمر إعادة تشغيل الراوتر...', 'loading', 'إعادة التشغيل', 6000);
    const ok = await automationService.triggerManualReboot();
    if (ok) {
      showToast('تم إرسال أمر إعادة التشغيل بنجاح. سيعود الراوتر للعمل خلال دقيقة تقريباً.', 'success', 'اكتمل الأمر', 8000);
    } else {
      showToast('تعذر إرسال أمر إعادة التشغيل، تأكد من الاتصال بالراوتر', 'error', 'خطأ');
    }
  };

  // تنفيذ تجديد الـ IP الفوري
  const handleExecuteIpRenew = async () => {
    showToast('جاري تجديد عنوان الـ IP والتفاوض مع البرج...', 'loading', 'تجديد الـ IP', 0);
    const res = await automationService.renewIp('manual');
    if (res.success) {
      showToast(`تم تجديد الـ IP بنجاح! العنوان الجديد: ${res.newIp}`, 'success', 'نجاح التجديد', 5000);
    } else {
      showToast('فشل تجديد الـ IP، يرجى المحاولة مرة أخرى أو التأكد من إشارة البرج', 'error', 'فشل التجديد', 5000);
    }
  };

  // تصدير ملف الـ CSV لمسح الإشارة
  const handleExportCsv = () => {
    const ok = automationService.exportSignalLogsCsv();
    if (ok) {
      showToast('تم تصدير سجل الإشارة إلى ملف CSV بنجاح', 'success', 'تصدير البيانات');
    } else {
      showToast('لا توجد عينات مسجلة حالياً لتصديرها. قم ببدء التسجيل أولاً.', 'warning', 'تنبيه');
    }
  };

  // مسح سجل الإشارة
  const handleClearSignalLogs = () => {
    automationService.clearSignalLogs();
    setShowClearSignalModal(false);
    showToast('تم مسح سجل بيانات الإشارة بالكامل', 'info');
  };

  // مسح سجل تجديد الـ IP
  const handleClearIpLogs = () => {
    automationService.clearIpRenewalLogs();
    setShowClearIpModal(false);
    showToast('تم مسح سجل تجديد الـ IP بالكامل', 'info');
  };

  // أيام الأسبوع المخصصة
  const DAYS_LIST = [
    { id: 0, label: 'الأحد' },
    { id: 1, label: 'الإثنين' },
    { id: 2, label: 'الثلاثاء' },
    { id: 3, label: 'الأربعاء' },
    { id: 4, label: 'الخميس' },
    { id: 5, label: 'الجمعة' },
    { id: 6, label: 'السبت' },
  ];

  const handleToggleDay = (dayId: number) => {
    const current = state.rebootConfig.selectedDays || [];
    let updated: number[];
    if (current.includes(dayId)) {
      if (current.length <= 1) {
        showToast('يجب اختيار يوم واحد على الأقل للجدولة المخصصة', 'warning');
        return;
      }
      updated = current.filter(d => d !== dayId);
    } else {
      updated = [...current, dayId].sort();
    }
    automationService.updateRebootConfig({ selectedDays: updated });
  };

  // تفكيك الوقت الحالي إلى ساعة ودقيقة
  const [currentHour, currentMinute] = useMemo(() => {
    const parts = state.rebootConfig.time.split(':');
    return [parts[0] || '04', parts[1] || '00'];
  }, [state.rebootConfig.time]);

  // دالة تحديد لون الـ RSRP
  const getRsrpColor = (val: number) => {
    if (val >= -85) return 'text-emerald-400 font-bold';
    if (val >= -100) return 'text-amber-400 font-bold';
    return 'text-rose-400 font-bold';
  };

  // دالة تحديد لون الـ SINR
  const getSinrColor = (val: number) => {
    if (val >= 15) return 'text-emerald-400 font-bold';
    if (val >= 5) return 'text-amber-400 font-bold';
    return 'text-rose-400 font-bold';
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto animate-fade-in text-slate-100">
      {/* شريط الإشعارات العلوي */}
      {notification && (
        <NotificationBanner
          message={notification.message}
          type={notification.type}
          title={notification.title}
          onClose={() => setNotification(null)}
        />
      )}

      {/* الرأس والتعريف بالصفحة */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#334155]/60 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-cyan-500/20 to-teal-500/20 border border-cyan-500/40 rounded-xl text-cyan-400 shadow-lg shadow-cyan-950/40">
              <Zap className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-teal-300 to-emerald-400 tracking-tight">
                الأتمتة والمهام الذكية (Automation & Scheduler)
              </h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-1">
                جدولة إعادة التشغيل اليومية، تجديد الـ IP التلقائي، ومسجل المسح الميداني للأبراج والإشارة
              </p>
            </div>
          </div>
        </div>

        {/* وضع المحاكاة إن وجد */}
        {isDemo && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-cyan-950/60 border border-cyan-500/40 rounded-xl text-xs text-cyan-300 font-semibold self-start md:self-auto shadow-sm">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            وضع المحاكاة التفاعلي (Demo Mode) نشط
          </div>
        )}
      </div>

      {/* شريط المؤشرات الحية السريعة (Telemetry Bar) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* بطاقة التشغيل القادم */}
        <div className="bg-[#162032] border border-[#334155] rounded-2xl p-4 shadow-xl relative overflow-hidden group hover:border-cyan-500/50 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-gray-400 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-cyan-400" />
              التشغيل التلقائي القادم
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                state.rebootConfig.enabled
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-gray-700/50 text-gray-400 border border-gray-600/30'
              }`}
            >
              {state.rebootConfig.enabled ? 'مفعل' : 'معطل'}
            </span>
          </div>
          <div className="text-2xl font-black font-mono text-cyan-300 tracking-wider" dir="ltr">
            {state.nextRebootCountdown}
          </div>
          <div className="text-[11px] text-gray-400 mt-1 truncate">
            {state.nextRebootDate || 'الجدولة متوقفة حالياً'}
          </div>
        </div>

        {/* بطاقة عنوان الـ WAN IP */}
        <div className="bg-[#162032] border border-[#334155] rounded-2xl p-4 shadow-xl relative overflow-hidden group hover:border-cyan-500/50 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-gray-400 flex items-center gap-1.5">
              <ArrowRightLeft className="w-4 h-4 text-teal-400" />
              عنوان WAN IP الحالي
            </span>
            <button
              onClick={handleRefreshWan}
              disabled={isRefreshingWan}
              className="text-gray-400 hover:text-cyan-300 p-1 rounded-lg hover:bg-slate-800 transition-colors"
              title="تحديث عنوان IP"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingWan ? 'animate-spin text-cyan-400' : ''}`} />
            </button>
          </div>
          <div className="flex items-center justify-between">
            <div className="text-xl sm:text-2xl font-black font-mono text-teal-300 tracking-wide select-all" dir="ltr">
              {state.currentWanIp}
            </div>
            <button
              onClick={handleCopyIp}
              className="text-gray-400 hover:text-white p-1.5 bg-[#0b1324] border border-[#334155] rounded-lg transition-colors hover:border-cyan-500"
              title="نسخ الـ IP"
            >
              {copiedIp ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="text-[11px] text-gray-400 mt-1">
            {state.isRenewingIp ? (
              <span className="text-amber-400 font-bold animate-pulse">جاري تجديد الـ IP الآن...</span>
            ) : (
              'عنوان شبكة المودم الخارجي'
            )}
          </div>
        </div>

        {/* بطاقة زمن الاستجابة Ping */}
        <div className="bg-[#162032] border border-[#334155] rounded-2xl p-4 shadow-xl relative overflow-hidden group hover:border-cyan-500/50 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-gray-400 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-amber-400" />
              زمن الاستجابة (Latency)
            </span>
            <div className="flex items-center gap-1">
              <span
                className={`w-2 h-2 rounded-full ${
                  state.currentPing > 0 && state.currentPing < 80
                    ? 'bg-emerald-400 animate-pulse'
                    : state.currentPing >= 80 && state.currentPing < 150
                    ? 'bg-amber-400'
                    : 'bg-rose-500'
                }`}
              />
              <span className="text-[10px] text-gray-400 font-mono">Ping</span>
            </div>
          </div>
          <div className="text-2xl font-black font-mono tracking-wider flex items-baseline gap-1" dir="ltr">
            <span
              className={
                state.currentPing < 0
                  ? 'text-rose-400'
                  : state.currentPing < 60
                  ? 'text-emerald-400'
                  : state.currentPing < 120
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }
            >
              {state.currentPing > 0 ? state.currentPing : '---'}
            </span>
            <span className="text-xs text-gray-400 font-normal">ms</span>
          </div>
          <div className="text-[11px] text-gray-400 mt-1">
            {state.currentPing > 0 && state.currentPing <= 60
              ? 'استجابة ممتازة وسريعة'
              : state.currentPing > 60 && state.currentPing <= 120
              ? 'استجابة متوسطة ومقبولة'
              : state.currentPing > 120
              ? 'ارتفاع في البنج (بطء ملحوظ)'
              : 'جاري فحص الاتصال...'}
          </div>
        </div>

        {/* بطاقة مسجل الإشارة الميداني */}
        <div className="bg-[#162032] border border-[#334155] rounded-2xl p-4 shadow-xl relative overflow-hidden group hover:border-cyan-500/50 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-gray-400 flex items-center gap-1.5">
              <Signal className="w-4 h-4 text-purple-400" />
              المسح الميداني (Field Survey)
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                state.isRecordingSignal
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 animate-pulse'
                  : 'bg-gray-700/50 text-gray-400 border border-gray-600/30'
              }`}
            >
              {state.isRecordingSignal ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                  REC تسجيل
                </>
              ) : (
                'متوقف'
              )}
            </span>
          </div>
          <div className="text-2xl font-black font-mono text-purple-300 tracking-wider" dir="ltr">
            {state.signalSampleCount}{' '}
            <span className="text-xs font-sans text-gray-400 font-normal">عينة مسجلة</span>
          </div>
          <div className="text-[11px] text-gray-400 mt-1">
            معدل الفاصل: كل {state.signalLoggerConfig.intervalSec} ثوانٍ
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* القسم 1: بطاقة جدولة إعادة التشغيل اليومية (Daily Reboot) */}
      {/* ======================================================== */}
      <div className="bg-[#162032] border border-[#334155] rounded-2xl p-5 sm:p-6 shadow-2xl relative">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#334155]/60 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-cyan-500/20 text-cyan-400 rounded-xl border border-cyan-500/30">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                جدولة إعادة التشغيل التلقائي للراوتر (Scheduled Auto-Reboot)
              </h2>
              <p className="text-xs text-gray-400">
                إعادة تشغيل الراوتر بانتظام لتفريغ الذاكرة المؤقتة (Cache) وتجديد الاتصال بالبرج تلقائياً
              </p>
            </div>
          </div>

          {/* مفتاح التفعيل/التعطيل */}
          <div className="flex items-center gap-3 self-end sm:self-auto">
            <span className="text-xs font-bold text-gray-300">
              {state.rebootConfig.enabled ? 'الجدولة مفعلة' : 'الجدولة معطلة'}
            </span>
            <button
              type="button"
              onClick={() => {
                const nextState = !state.rebootConfig.enabled;
                automationService.updateRebootConfig({ enabled: nextState });
                showToast(nextState ? 'تم تفعيل جدولة إعادة التشغيل التلقائي' : 'تم تعطيل جدولة إعادة التشغيل', 'info');
              }}
              className={`w-12 h-6.5 rounded-full transition-colors relative focus:outline-none p-0.5 border ${
                state.rebootConfig.enabled
                  ? 'bg-gradient-to-r from-cyan-600 to-teal-500 border-cyan-400'
                  : 'bg-slate-800 border-slate-700'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform shadow-md ${
                  state.rebootConfig.enabled ? 'translate-x-0' : '-translate-x-5.5'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* الجانب الأيمن: إعدادات الوقت والتكرار */}
          <div className="lg:col-span-7 space-y-4">
            {/* اختيار الوقت */}
            <div>
              <label className="block text-xs font-bold text-gray-300 mb-2 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                وقت إعادة التشغيل اليومي (صيغة 24 ساعة):
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 bg-[#0b1324] border border-[#334155] rounded-xl px-3 py-2">
                  <span className="text-xs text-gray-400">الساعة:</span>
                  <select
                    value={currentHour}
                    onChange={e => {
                      const newTime = `${e.target.value.padStart(2, '0')}:${currentMinute}`;
                      automationService.updateRebootConfig({ time: newTime });
                    }}
                    className="bg-transparent text-cyan-300 font-mono font-bold text-base outline-none cursor-pointer"
                  >
                    {Array.from({ length: 24 }).map((_, i) => {
                      const val = i.toString().padStart(2, '0');
                      return (
                        <option key={val} value={val} className="bg-[#162032] text-white">
                          {val} ({i === 0 ? '12 منتصف الليل' : i < 12 ? `${i} ص` : i === 12 ? '12 ظهراً' : `${i - 12} م`})
                        </option>
                      );
                    })}
                  </select>

                  <span className="text-cyan-400 font-bold">:</span>

                  <span className="text-xs text-gray-400">الدقيقة:</span>
                  <select
                    value={currentMinute}
                    onChange={e => {
                      const newTime = `${currentHour}:${e.target.value.padStart(2, '0')}`;
                      automationService.updateRebootConfig({ time: newTime });
                    }}
                    className="bg-transparent text-cyan-300 font-mono font-bold text-base outline-none cursor-pointer"
                  >
                    {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map(val => (
                      <option key={val} value={val} className="bg-[#162032] text-white">
                        {val}
                      </option>
                    ))}
                  </select>
                </div>

                {/* أزرار الأوقات الشائعة مسبقة الضبط */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '04:00 AM (الفجر)', time: '04:00' },
                    { label: '05:00 AM', time: '05:00' },
                    { label: '03:30 AM', time: '03:30' },
                    { label: '01:00 AM', time: '01:00' },
                  ].map(preset => (
                    <button
                      key={preset.time}
                      type="button"
                      onClick={() => automationService.updateRebootConfig({ time: preset.time })}
                      className={`text-xs px-2.5 py-1.5 rounded-lg border font-mono transition-all ${
                        state.rebootConfig.time === preset.time
                          ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200 font-bold'
                          : 'bg-[#0b1324] border-[#334155] text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* نمط التكرار */}
            <div>
              <label className="block text-xs font-bold text-gray-300 mb-2 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                تكرار الجدولة:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'daily' as ScheduleRepeatType, label: 'يومياً (Daily)' },
                  { id: 'workdays' as ScheduleRepeatType, label: 'أيام العمل (الأحد - الخميس)' },
                  { id: 'weekends' as ScheduleRepeatType, label: 'عطلة الأسبوع (الجمعة والسبت)' },
                  { id: 'custom' as ScheduleRepeatType, label: 'أيام مخصصة...' },
                ].map(r => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => automationService.updateRebootConfig({ repeat: r.id })}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition-all text-center ${
                      state.rebootConfig.repeat === r.id
                        ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200 shadow-md shadow-cyan-950/40'
                        : 'bg-[#0b1324] border-[#334155] text-gray-400 hover:bg-[#131d33] hover:text-gray-200'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* محدد الأيام المخصصة إذا اختار Custom */}
            {state.rebootConfig.repeat === 'custom' && (
              <div className="p-3 bg-[#0b1324] border border-[#334155] rounded-xl space-y-2 animate-fade-in">
                <span className="text-xs text-gray-300 font-bold block">حدد أيام إعادة التشغيل:</span>
                <div className="flex flex-wrap gap-2">
                  {DAYS_LIST.map(d => {
                    const isSelected = state.rebootConfig.selectedDays.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleToggleDay(d.id)}
                        className={`text-xs px-3 py-1.5 rounded-lg border font-bold transition-all ${
                          isSelected
                            ? 'bg-teal-600/40 border-teal-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-gray-400 hover:text-white'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* الجانب الأيسر: العداد التنازلي وزر التشغيل الفوري */}
          <div className="lg:col-span-5 flex flex-col justify-between bg-[#0b1324] border border-[#334155] rounded-2xl p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-400">العداد التنازلي لإعادة التشغيل:</span>
                <span className="text-[11px] text-cyan-400 font-mono font-bold">
                  {state.rebootConfig.time}
                </span>
              </div>

              <div className="bg-[#162032] border border-[#334155] rounded-xl p-3 text-center shadow-inner">
                <div className="text-3xl sm:text-4xl font-black font-mono text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-teal-300 tracking-widest" dir="ltr">
                  {state.nextRebootCountdown}
                </div>
                <div className="text-[11px] text-gray-400 mt-1.5">
                  {state.nextRebootDate || 'الجدولة متوقفة'}
                </div>
              </div>

              <div className="space-y-1 text-xs text-gray-400">
                <div className="flex justify-between">
                  <span>آخر إعادة تشغيل مسجلة:</span>
                  <span className="text-gray-300 font-mono" dir="ltr">
                    {state.rebootConfig.lastRebootTime || 'لم يتم التسجيل بعد'}
                  </span>
                </div>
              </div>
            </div>

            {/* زر إعادة التشغيل الفوري */}
            <div className="pt-4 border-t border-slate-700/50 mt-4">
              <button
                type="button"
                onClick={() => setShowRebootModal(true)}
                disabled={state.isRebooting}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-amber-600/90 to-rose-600/90 hover:from-amber-500 hover:to-rose-500 rounded-xl text-xs sm:text-sm font-bold text-white shadow-lg shadow-amber-950/40 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <RotateCcw className={`w-4 h-4 ${state.isRebooting ? 'animate-spin' : ''}`} />
                {state.isRebooting ? 'جاري إعادة التشغيل الآن...' : 'إعادة تشغيل الراوتر الآن (فوري)'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* القسم 2: بطاقة تجديد الـ IP التلقائي (Smart Auto IP Refresh) */}
      {/* ======================================================== */}
      <div className="bg-[#162032] border border-[#334155] rounded-2xl p-5 sm:p-6 shadow-2xl relative">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#334155]/60 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-teal-500/20 text-teal-400 rounded-xl border border-teal-500/30">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                نظام تجديد الـ IP الذكي (Smart IP Renewal Engine)
              </h2>
              <p className="text-xs text-gray-400">
                إجبار البرج وشبكة الاتصال على تجديد جلسة البيانات ومنح الراوتر WAN IP جديد لتحسين السرعة والبنج
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            <span className="text-xs font-bold text-gray-300">
              {state.ipRenewalConfig.enabled ? 'المراقبة التلقائية مفعلة' : 'المراقبة معطلة'}
            </span>
            <button
              type="button"
              onClick={() => {
                const nextState = !state.ipRenewalConfig.enabled;
                automationService.updateIpRenewalConfig({ enabled: nextState });
                showToast(nextState ? 'تم تفعيل المراقبة وتجديد الـ IP التلقائي' : 'تم تعطيل التجديد التلقائي', 'info');
              }}
              className={`w-12 h-6.5 rounded-full transition-colors relative focus:outline-none p-0.5 border ${
                state.ipRenewalConfig.enabled
                  ? 'bg-gradient-to-r from-teal-600 to-emerald-500 border-teal-400'
                  : 'bg-slate-800 border-slate-700'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform shadow-md ${
                  state.ipRenewalConfig.enabled ? 'translate-x-0' : '-translate-x-5.5'
                }`}
              />
            </button>
          </div>
        </div>

        {/* شروط التجديد التلقائي */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          {/* شرط 1: ارتفاع البنج */}
          <div className="bg-[#0b1324] border border-[#334155] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-gray-200 flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.ipRenewalConfig.triggerOnHighPing}
                  onChange={e => automationService.updateIpRenewalConfig({ triggerOnHighPing: e.target.checked })}
                  className="rounded text-cyan-500 focus:ring-0 bg-slate-900 border-slate-700 w-4 h-4 cursor-pointer"
                />
                ارتفاع زمن الاستجابة (Ping)
              </label>
              <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-mono">
                &gt; {state.ipRenewalConfig.pingThresholdMs}ms
              </span>
            </div>
            <p className="text-[11px] text-gray-400">
              تجديد الاتصال إذا زاد البنج عن الحد لمدة {state.ipRenewalConfig.highPingDurationSec} ثانية متواصلة
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span className="text-[10px] text-gray-400 whitespace-nowrap">الحد الأقصى:</span>
              <input
                type="range"
                min="80"
                max="300"
                step="10"
                value={state.ipRenewalConfig.pingThresholdMs}
                onChange={e => automationService.updateIpRenewalConfig({ pingThresholdMs: parseInt(e.target.value, 10) })}
                className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <span className="text-xs font-mono font-bold text-cyan-300 min-w-10">
                {state.ipRenewalConfig.pingThresholdMs}ms
              </span>
            </div>
          </div>

          {/* شرط 2: انقطاع الاتصال */}
          <div className="bg-[#0b1324] border border-[#334155] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-gray-200 flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.ipRenewalConfig.triggerOnDisconnect}
                  onChange={e => automationService.updateIpRenewalConfig({ triggerOnDisconnect: e.target.checked })}
                  className="rounded text-cyan-500 focus:ring-0 bg-slate-900 border-slate-700 w-4 h-4 cursor-pointer"
                />
                انقطاع الاتصال التلقائي
              </label>
              <span className="text-[10px] bg-rose-500/20 text-rose-300 px-2 py-0.5 rounded">
                تلقائي
              </span>
            </div>
            <p className="text-[11px] text-gray-400">
              إعادة تهيئة اتصال الشريحة والـ PDP فور انقطاع الإنترنت أو فقدان استجابة المودم
            </p>
            <div className="text-[11px] text-teal-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              يعالج مشكلة تعليق اتصال البرج
            </div>
          </div>

          {/* شرط 3: فترة التهدئة Cooldown */}
          <div className="bg-[#0b1324] border border-[#334155] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-teal-400" />
                فترة التهدئة (Cooldown)
              </span>
              <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded font-mono">
                {state.ipRenewalConfig.cooldownMinutes} دقائق
              </span>
            </div>
            <p className="text-[11px] text-gray-400">
              الحد الأدنى الفاصل بين محاولات التجديد لمنع الدخول في حلقة إعادة اتصال متكررة
            </p>
            <div className="flex items-center justify-between gap-2 pt-1">
              <select
                value={state.ipRenewalConfig.cooldownMinutes}
                onChange={e => automationService.updateIpRenewalConfig({ cooldownMinutes: parseInt(e.target.value, 10) })}
                className="w-full bg-[#162032] border border-[#334155] rounded-lg px-2.5 py-1 text-xs text-cyan-300 font-bold outline-none cursor-pointer"
              >
                <option value={2}>دقيقتان (2 دقيقة)</option>
                <option value={3}>3 دقائق</option>
                <option value={5}>5 دقائق (موصى به)</option>
                <option value={10}>10 دقائق</option>
                <option value={15}>15 دقيقة</option>
              </select>
            </div>
          </div>
        </div>

        {/* تثبيت نطاق الـ IP وحارس البرج المفضل */}
        <div className="bg-gradient-to-r from-purple-950/40 via-indigo-950/30 to-[#0b1324] border border-purple-500/30 rounded-xl p-4 mb-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-900/50 border border-purple-500/40 rounded-xl text-purple-300">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-gray-100">
                  تثبيت نطاق الـ IP وحارس البرج المفضل
                </h3>
                {hunterConfig.autoGuardEnabled && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 font-mono font-bold">
                    🔒 {hunterConfig.preferredSubnet}*
                  </span>
                )}
                {hunterConfig.towerGuardEnabled && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-950/80 border border-purple-500/40 text-purple-300 font-bold">
                    🗼 حارس البرج مفعل
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                تثبيت المودم على نطاق الـ IP السريع للألعاب، ومراقبة البرج المعتمد والعودة التلقائية إليه
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowIpHunterModal(true)}
            className="w-full md:w-auto px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow flex items-center justify-center gap-2"
          >
            <Target size={14} />
            <span>تخصيص النطاق والبرج (IP & Tower Lock)</span>
          </button>
        </div>

        {/* شريط الإجراء الفوري وحالة التهدئة */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-[#0b1324] border border-[#334155] rounded-xl mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-cyan-950/80 border border-cyan-800 rounded-lg text-cyan-400">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-gray-200">
                عنوان الـ IP الحالي: <span className="font-mono text-cyan-300 text-sm select-all" dir="ltr">{state.currentWanIp}</span>
              </div>
              <div className="text-[11px] text-gray-400 mt-0.5">
                {state.cooldownRemainingSec > 0 ? (
                  <span className="text-amber-400">
                    متبقي على إتاحة التجديد التلقائي: {Math.floor(state.cooldownRemainingSec / 60)} دقيقة و {state.cooldownRemainingSec % 60} ثانية
                  </span>
                ) : (
                  <span className="text-emerald-400">محرك التجديد التلقائي جاهز ونشط</span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExecuteIpRenew}
            disabled={state.isRenewingIp}
            className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 rounded-xl text-xs font-bold text-white shadow-lg shadow-teal-950/40 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${state.isRenewingIp ? 'animate-spin' : ''}`} />
            {state.isRenewingIp ? 'جاري تجديد الـ IP الآن...' : 'تجديد الـ IP الآن (فوري)'}
          </button>
        </div>

        {/* جدول سجل تجديد الـ IP التاريخي */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs sm:text-sm font-bold text-gray-300 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-teal-400" />
              سجل عمليات تجديد الـ IP السابقة ({state.ipRenewalLogs.length})
            </h3>
            {state.ipRenewalLogs.length > 0 && (
              <button
                type="button"
                onClick={() => setShowClearIpModal(true)}
                className="text-[11px] text-rose-400 hover:text-rose-300 flex items-center gap-1 px-2.5 py-1 bg-rose-950/30 border border-rose-800/40 rounded-lg transition-colors"
              >
                <Trash2 className="w-3 h-3" />
                مسح السجل
              </button>
            )}
          </div>

          {state.ipRenewalLogs.length === 0 ? (
            <div className="text-center py-8 bg-[#0b1324] border border-[#334155]/60 rounded-xl text-gray-500 text-xs">
              لم يتم تسجيل أي عمليات تجديد للـ IP حتى الآن. يمكنك الضغط على "تجديد الـ IP الآن" لاختبار النظام.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#334155]">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0b1324] text-gray-400 font-bold border-b border-[#334155]">
                  <tr>
                    <th className="p-3">الوقت والتاريخ</th>
                    <th className="p-3">الـ IP السابق</th>
                    <th className="p-3">الـ IP الجديد</th>
                    <th className="p-3">سبب التجديد</th>
                    <th className="p-3">الحالة</th>
                    <th className="p-3">المدة المستغرقة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#334155]/50 bg-[#162032]">
                  {state.ipRenewalLogs.slice(0, 10).map(log => (
                    <tr key={log.id} className="hover:bg-[#1e293b]/50 transition-colors">
                      <td className="p-3 text-gray-300 whitespace-nowrap font-mono">
                        {log.timeFormatted} <span className="text-[10px] text-gray-500">({log.dateFormatted})</span>
                      </td>
                      <td className="p-3 font-mono text-gray-400 whitespace-nowrap" dir="ltr">
                        {log.oldIp}
                      </td>
                      <td className="p-3 font-mono font-bold text-teal-300 whitespace-nowrap" dir="ltr">
                        {log.newIp}
                      </td>
                      <td className="p-3 text-gray-300 max-w-[200px] truncate" title={log.reasonText}>
                        {log.reasonText}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            log.success
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          }`}
                        >
                          {log.success ? 'ناجح' : 'فشل'}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-gray-400 whitespace-nowrap" dir="ltr">
                        {log.durationMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* القسم 3: مسجل بيانات الإشارة والأبراج (Signal & Field Survey Logger) */}
      {/* ======================================================== */}
      <div className="bg-[#162032] border border-[#334155] rounded-2xl p-5 sm:p-6 shadow-2xl relative">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#334155]/60 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-500/20 text-purple-400 rounded-xl border border-purple-500/30">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                مسجل بيانات الإشارة والأبراج الميداني (Field Survey Logger)
              </h2>
              <p className="text-xs text-gray-400">
                تسجيل حي لمعايير الإشارة (RSRP, SINR, RSRQ, Cell ID, Band, EARFCN) مع تصدير مباشر لملفات Excel/CSV
              </p>
            </div>
          </div>

          {/* أزرار التحكم بالتسجيل والتصدير */}
          <div className="flex flex-wrap items-center gap-2">
            {/* زر بدء / إيقاف التسجيل */}
            <button
              type="button"
              onClick={() => {
                if (state.isRecordingSignal) {
                  automationService.stopSignalLogging();
                  showToast('تم إيقاف تسجيل الإشارة', 'info');
                } else {
                  automationService.startSignalLogging();
                  showToast('تم بدء تسجيل الإشارة دورياً', 'success');
                }
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-md ${
                state.isRecordingSignal
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-950/40 animate-pulse'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/40'
              }`}
            >
              {state.isRecordingSignal ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" /> إيقاف التسجيل (REC)
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" /> بدء التسجيل (REC)
                </>
              )}
            </button>

            {/* زر التصدير CSV */}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={state.signalSampleCount === 0}
              className="px-3.5 py-2 bg-[#0b1324] hover:bg-[#131d33] border border-cyan-800/80 hover:border-cyan-500 rounded-xl text-xs font-bold text-cyan-300 transition-all flex items-center gap-1.5 disabled:opacity-40"
              title="تصدير السجل بتنسيق Excel CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              تصدير CSV
            </button>

            {/* زر مسح السجل */}
            {state.signalSampleCount > 0 && (
              <button
                type="button"
                onClick={() => setShowClearSignalModal(true)}
                className="p-2 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-800/50 rounded-xl text-rose-400 transition-colors"
                title="مسح السجل بالكامل"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* شريط الإعدادات ومعدل التسجيل */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 bg-[#0b1324] border border-[#334155] rounded-xl mb-4">
          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-400 font-bold">معدل الفاصل الزمني للتسجيل:</span>
            <div className="flex gap-1.5">
              {[
                { sec: 2, label: '2 ثوانٍ' },
                { sec: 5, label: '5 ثوانٍ (افتراضي)' },
                { sec: 10, label: '10 ثوانٍ' },
                { sec: 30, label: '30 ثانية' },
                { sec: 60, label: 'دقيقة' },
              ].map(opt => (
                <button
                  key={opt.sec}
                  type="button"
                  onClick={() => automationService.updateSignalLoggerConfig({ intervalSec: opt.sec })}
                  className={`text-xs px-2.5 py-1 rounded-lg border font-mono transition-all ${
                    state.signalLoggerConfig.intervalSec === opt.sec
                      ? 'bg-purple-600/40 border-purple-400 text-purple-200 font-bold shadow-sm'
                      : 'bg-[#162032] border-[#334155] text-gray-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-gray-400">إجمالي العينات:</span>
            <span className="font-mono font-bold text-purple-300 text-sm bg-purple-950/60 border border-purple-800/60 px-2.5 py-0.5 rounded-lg">
              {state.signalSampleCount}
            </span>
          </div>
        </div>

        {/* جدول العينات المسجلة الحية */}
        {state.recentSignalLogs.length === 0 ? (
          <div className="text-center py-10 bg-[#0b1324] border border-[#334155]/60 rounded-xl space-y-2">
            <Radio className="w-8 h-8 text-gray-600 mx-auto" />
            <p className="text-xs text-gray-400 font-medium">
              لم يتم تسجيل أي عينات إشارة بعد.
            </p>
            <p className="text-[11px] text-gray-500">
              اضغط على زر <span className="text-emerald-400 font-bold">"بدء التسجيل (REC)"</span> للبدء في تدوين بيانات الأبراج ومسح التغطية.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-[11px] text-gray-400 flex items-center justify-between">
              <span>عرض أحدث 20 عينة مسجلة (الترتيب من الأحدث للأقدم):</span>
              <span className="text-purple-400 font-mono">يتم حفظ حتى 2000 عينة في الذاكرة</span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#334155]">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0b1324] text-gray-400 font-bold border-b border-[#334155]">
                  <tr>
                    <th className="p-2.5">الوقت</th>
                    <th className="p-2.5">الشبكة</th>
                    <th className="p-2.5">التردد (Band)</th>
                    <th className="p-2.5">EARFCN</th>
                    <th className="p-2.5">الخلية (Cell ID)</th>
                    <th className="p-2.5">البرج (eNodeB)</th>
                    <th className="p-2.5">PCI</th>
                    <th className="p-2.5">RSRP</th>
                    <th className="p-2.5">SINR</th>
                    <th className="p-2.5">RSRQ</th>
                    <th className="p-2.5">RSSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#334155]/50 bg-[#162032]">
                  {state.recentSignalLogs.map(log => (
                    <tr key={log.id} className="hover:bg-[#1e293b]/50 transition-colors">
                      <td className="p-2.5 font-mono text-gray-300 whitespace-nowrap" dir="ltr">
                        {log.timeFormatted}
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-950 border border-cyan-800 text-cyan-300">
                          {log.networkType}
                        </span>
                      </td>
                      <td className="p-2.5 font-mono font-bold text-gray-200 whitespace-nowrap">
                        {log.band}
                      </td>
                      <td className="p-2.5 font-mono text-gray-400 whitespace-nowrap" dir="ltr">
                        {log.earfcn}
                      </td>
                      <td className="p-2.5 font-mono text-teal-300 whitespace-nowrap" dir="ltr">
                        {log.cellId}
                      </td>
                      <td className="p-2.5 font-mono text-gray-300 whitespace-nowrap" dir="ltr">
                        {log.enodebId}
                      </td>
                      <td className="p-2.5 font-mono text-purple-300 whitespace-nowrap" dir="ltr">
                        {log.pci}
                      </td>
                      <td className={`p-2.5 font-mono whitespace-nowrap ${getRsrpColor(log.rsrp)}`} dir="ltr">
                        {log.rsrp} dBm
                      </td>
                      <td className={`p-2.5 font-mono whitespace-nowrap ${getSinrColor(log.sinr)}`} dir="ltr">
                        {log.sinr} dB
                      </td>
                      <td className="p-2.5 font-mono text-gray-400 whitespace-nowrap" dir="ltr">
                        {log.rsrq} dB
                      </td>
                      <td className="p-2.5 font-mono text-gray-400 whitespace-nowrap" dir="ltr">
                        {log.rssi} dBm
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* النوافذ المنبثقة للتأكيد (Modals) */}
      {/* ======================================================== */}

      {/* نافذة تثبيت نطاق الـ IP والبرج المفضل */}
      <IpHunterModal
        isOpen={showIpHunterModal}
        onClose={() => setShowIpHunterModal(false)}
        api={api}
        currentWanIp={state.currentWanIp}
        signal={null}
        onIpChanged={(newIp) => {
          automationService.getState().currentWanIp = newIp;
        }}
      />

      {/* نافذة تأكيد إعادة التشغيل الفوري */}
      {showRebootModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-[#334155] rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <div className="w-12 h-12 bg-amber-500/20 border border-amber-500/30 text-amber-400 rounded-2xl flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-white mb-2">
              تأكيد إعادة تشغيل الراوتر فوراً؟
            </h3>
            <p className="text-xs text-gray-300 leading-relaxed mb-6">
              سيتم إرسال أمر إعادة التشغيل للراوتر فوراً. سينقطع الاتصال بالإنترنت لمدة تتراوح بين 60 إلى 90 ثانية حتى يكتمل إقلاع الجهاز واستقرار الشبكة.
            </p>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowRebootModal(false)}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300 transition-colors"
              >
                إلغاء الأمر
              </button>
              <button
                type="button"
                onClick={handleExecuteReboot}
                className="px-5 py-2 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 rounded-xl text-xs font-bold text-white shadow-lg shadow-amber-950/40 transition-all flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                تأكيد إعادة التشغيل الآن
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة تأكيد مسح سجل الإشارة */}
      {showClearSignalModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-[#334155] rounded-2xl p-6 w-full max-w-sm shadow-2xl relative">
            <h3 className="text-base font-bold text-white mb-2 flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-400" />
              مسح سجل المسح الميداني
            </h3>
            <p className="text-xs text-gray-300 mb-5">
              هل أنت متأكد من مسح جميع عينات الإشارة المسجلة ({state.signalSampleCount} عينة)؟ لا يمكن التراجع عن هذا الإجراء بعد الحذف.
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClearSignalModal(false)}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleClearSignalLogs}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 rounded-xl text-xs font-bold text-white transition-colors"
              >
                نعم، مسح السجل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة تأكيد مسح سجل تجديد الـ IP */}
      {showClearIpModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-[#334155] rounded-2xl p-6 w-full max-w-sm shadow-2xl relative">
            <h3 className="text-base font-bold text-white mb-2 flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-400" />
              مسح سجل تجديد الـ IP
            </h3>
            <p className="text-xs text-gray-300 mb-5">
              هل أنت متأكد من رغبتك في مسح سجل عمليات تجديد الـ IP السابقة؟
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClearIpModal(false)}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleClearIpLogs}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 rounded-xl text-xs font-bold text-white transition-colors"
              >
                نعم، مسح السجل
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
