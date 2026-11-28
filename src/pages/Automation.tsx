import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  Play,
  Power,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Square,
  Target,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate';
import { IpHunterModal } from '../components/IpHunterModal';
import {
  getLiveRouterClient,
  telemetryStore,
  toast,
  useConnection,
  useTelemetry,
} from '../core/state/appStore';
import { usePollingScopes } from '../core/state/PollingCoordinator';
import {
  HuaweiNet,
  isNativeAndroid,
  type BackgroundGuardStatus,
} from '../core/transport/nativeNet';
import {
  automationService,
  useAutomation,
  type ScheduleRepeatType,
} from '../utils/automationService';
import { useIpHunter } from '../utils/ipHunterService';

const DAYS_OF_WEEK: Array<{ id: number; label: string }> = [
  { id: 0, label: 'الأحد' },
  { id: 1, label: 'الإثنين' },
  { id: 2, label: 'الثلاثاء' },
  { id: 3, label: 'الأربعاء' },
  { id: 4, label: 'الخميس' },
  { id: 5, label: 'الجمعة' },
  { id: 6, label: 'السبت' },
];

const REPEAT_OPTIONS: Array<{ value: ScheduleRepeatType; label: string }> = [
  { value: 'daily', label: 'يومياً' },
  { value: 'workdays', label: 'أيام العمل (أحد - خميس)' },
  { value: 'weekends', label: 'عطلة الأسبوع (جمعة - سبت)' },
  { value: 'custom', label: 'أيام مخصصة' },
];

const LOGGER_INTERVALS = [2, 5, 10, 30, 60];
const BG_GUARD_INTERVALS = [15, 30, 60] as const;

function parseOptionalInt(raw: string | undefined, minValue: number): number | undefined {
  if (!raw || !raw.trim()) return undefined;
  const num = Number(raw.trim());
  if (!Number.isFinite(num)) return undefined;
  const truncated = Math.trunc(num);
  return truncated >= minValue ? truncated : undefined;
}

function formatBgTime(ts: number | null): string {
  if (!ts || !Number.isFinite(ts)) return '—';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

interface RtlSwitchProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
}

function RtlSwitch({ checked, disabled, onChange, ariaLabel }: RtlSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      dir="ltr"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? 'bg-cyan-500' : 'bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export default function Automation() {
  // Keep live core + signal telemetry flowing so IpHunterModal & Field Signal Logger have real data
  usePollingScopes(['core', 'signal'], 3000);

  const { mode, routerHost } = useConnection();
  const telemetry = useTelemetry();
  const auto = useAutomation();
  const hunter = useIpHunter();
  const isAndroidNative = isNativeAndroid();

  const [showIpHunter, setShowIpHunter] = useState(false);
  const [confirmReboot, setConfirmReboot] = useState(false);
  const [isProbingNow, setIsProbingNow] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  // Android Native Background Guard state
  const [bgStatus, setBgStatus] = useState<BackgroundGuardStatus | null>(null);
  const [bgIntervalSec, setBgIntervalSec] = useState<number>(15);
  const [isLoadingBgStatus, setIsLoadingBgStatus] = useState(false);
  const [isTogglingBgGuard, setIsTogglingBgGuard] = useState(false);

  const refreshBgGuardStatus = useCallback(async () => {
    if (!isAndroidNative) return;
    setIsLoadingBgStatus(true);
    try {
      const statusRes = await HuaweiNet.getBackgroundGuardStatus();
      setBgStatus(statusRes);
    } catch {
      // Ignore if native bridge is temporarily unavailable
    } finally {
      setIsLoadingBgStatus(false);
    }
  }, [isAndroidNative]);

  // Ensure automation service lifecycle is active (idempotent) & load Android Background Guard status
  useEffect(() => {
    automationService.start();
    if (isAndroidNative) {
      void refreshBgGuardStatus();
    }
  }, [isAndroidNative, refreshBgGuardStatus]);

  const currentWanIp = telemetry.wanIp || auto.currentWanIp || '';

  const handleToggleDay = (dayId: number) => {
    const exists = auto.rebootConfig.selectedDays.includes(dayId);
    const nextDays = exists
      ? auto.rebootConfig.selectedDays.filter((d) => d !== dayId)
      : [...auto.rebootConfig.selectedDays, dayId].sort((a, b) => a - b);
    automationService.updateRebootConfig({ selectedDays: nextDays });
  };

  const handleManualReboot = async () => {
    setConfirmReboot(false);
    await automationService.triggerManualReboot();
  };

  const handleProbeNow = async () => {
    if (isProbingNow) return;
    setIsProbingNow(true);
    try {
      const ms = await automationService.runInternetHealthProbe();
      if (ms !== null) {
        toast.success('نتيجة فحص البنق', `زمن الاستجابة إلى ${auto.ipRenewalConfig.probeHost}: ${ms} ms`);
      } else {
        toast.warning('تعذر الوصول لخادم الفحص', 'لم يستجب خادم 1.1.1.1:443 — تحقق من اتصال الإنترنت.');
      }
    } finally {
      setIsProbingNow(false);
    }
  };

  const handleManualRenewIp = async () => {
    await automationService.renewIp('manual');
  };

  const handleExportCsv = async () => {
    if (isExportingCsv) return;
    setIsExportingCsv(true);
    try {
      await automationService.exportSignalLogsCsv();
    } finally {
      setIsExportingCsv(false);
    }
  };

  const handleClearSignalLogs = () => {
    automationService.clearSignalLogs();
    toast.info('تم مسح سجل قياسات الإشارة');
  };

  const handleToggleBackgroundGuard = async () => {
    if (!isAndroidNative || isTogglingBgGuard) return;

    if (bgStatus?.running) {
      setIsTogglingBgGuard(true);
      try {
        const res = await HuaweiNet.stopBackgroundGuard();
        if (res.ok) {
          toast.success('تم إيقاف المراقبة في الخلفية', 'توقفت خدمة أندرويد بنجاح.');
        } else {
          toast.error('تعذر إيقاف الخدمة', res.error || 'حدث خطأ أثناء إيقاف الخدمة.');
        }
        await refreshBgGuardStatus();
      } catch (err) {
        toast.error(
          'تعذر إيقاف المراقبة في الخلفية',
          err instanceof Error ? err.message : 'خطأ غير متوقع.'
        );
      } finally {
        setIsTogglingBgGuard(false);
      }
      return;
    }

    if (mode === 'demo') {
      toast.warning('متاح فقط في الوضع الحقيقي', 'انتقل للوضع الحقيقي لتشغيل المراقبة في الخلفية.');
      return;
    }

    setIsTogglingBgGuard(true);
    try {
      const targetSubnet = (hunter.config.preferredSubnet || '').trim();
      const preferredEnodeb = parseOptionalInt(hunter.preferredTower?.enodebId, 1);
      const preferredPci = parseOptionalInt(hunter.preferredTower?.pci, 0);

      const res = await HuaweiNet.startBackgroundGuard({
        routerHost,
        cookie: getLiveRouterClient().getSessionCookie() || undefined,
        targetSubnet: targetSubnet || undefined,
        preferredEnodeb,
        preferredPci,
        intervalSec: bgIntervalSec,
      });

      if (res.ok) {
        toast.success(
          'تم تشغيل المراقبة في الخلفية',
          `خدمة أندرويد تراقب الراوتر ${routerHost} كل ${bgIntervalSec} ثانية.`
        );
      } else if (res.error === 'NOTIFICATION_PERMISSION_REQUIRED') {
        toast.error(
          'إذن الإشعارات مطلوب',
          'يرجى الموافقة على إذن الإشعارات في أندرويد لتشغيل خدمة المراقبة في الخلفية.'
        );
      } else {
        toast.error('فشل تشغيل المراقبة في الخلفية', res.error || 'تعذر بدء خدمة أندرويد.');
      }
      await refreshBgGuardStatus();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('NOTIFICATION_PERMISSION_REQUIRED')) {
        toast.error(
          'إذن الإشعارات مطلوب',
          'يرجى الموافقة على إذن الإشعارات في أندرويد لتشغيل خدمة المراقبة في الخلفية.'
        );
      } else {
        toast.error('فشل تشغيل المراقبة في الخلفية', msg || 'تعذر بدء خدمة أندرويد.');
      }
    } finally {
      setIsTogglingBgGuard(false);
    }
  };

  const customDaysInvalid =
    auto.rebootConfig.repeat === 'custom' && auto.rebootConfig.selectedDays.length === 0;

  return (
    <AuthGate requireAuth={true} title="الأتمتة والجدولة">
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Zap className="text-cyan-400" size={22} />
            <span>الأتمتة والجدولة ومراقبة المسار</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            جدولة إعادة التشغيل، التجديد الذكي للـ IP بناءً على فحص TCP حقيقي، صائد النطاق، خدمة المراقبة في الخلفية، ومسجل الإشارة الميداني
          </p>
        </div>

        {/* Honest Transparency Banner */}
        <div className="bg-sky-950/40 border border-sky-500/30 rounded-2xl p-4 flex items-start gap-3 text-xs text-sky-200">
          <Info size={18} className="text-sky-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold text-sky-300">
              المؤقتات تعمل محلياً أثناء فتح التطبيق
            </p>
            <p className="text-[11px] text-sky-200/85 leading-relaxed">
              تعمل قواعد الجدولة وإعادة التشغيل وتجديد الـ IP داخل هذا التطبيق فقط ما دام مفتوحاً ومتصلاً بالراوتر (لا يتم حفظها كـ Cron Job داخل نظام الراوتر). جميع الخيارات معطلة افتراضياً لحماية اتصالك.
            </p>
          </div>
        </div>

        {/* Grid: Scheduled Reboot + Smart IP Renewal */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 1. Scheduled Reboot */}
          <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <Clock size={18} />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-white">إعادة التشغيل المجدولة</h2>
                    <p className="text-[11px] text-slate-400">إعادة تشغيل تلقائية في الوقت المحدد</p>
                  </div>
                </div>
                <RtlSwitch
                  checked={auto.rebootConfig.enabled}
                  ariaLabel="تفعيل إعادة التشغيل المجدولة"
                  onChange={(checked) => automationService.updateRebootConfig({ enabled: checked })}
                />
              </div>

              {/* Countdown Status */}
              <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] text-slate-500 block">الوقت المتبقي للتشغيل القادم</span>
                  <span className="text-lg font-black font-mono text-amber-300 data-ltr mt-0.5 block">
                    {auto.nextRebootCountdown}
                  </span>
                  {auto.nextRebootDate && (
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {auto.nextRebootDate}
                    </span>
                  )}
                </div>
                {auto.rebootConfig.lastRebootTime && (
                  <div className="text-left">
                    <span className="text-[10px] text-slate-500 block">آخر إعادة تشغيل</span>
                    <span className="text-[11px] text-slate-300 font-bold">
                      {auto.rebootConfig.lastRebootTime}
                    </span>
                  </div>
                )}
              </div>

              {/* Time & Repeat Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1.5">
                    وقت إعادة التشغيل
                  </label>
                  <input
                    type="time"
                    value={auto.rebootConfig.time}
                    onChange={(e) => automationService.updateRebootConfig({ time: e.target.value })}
                    dir="ltr"
                    className="w-full bg-[#0b1120] border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-sm text-white font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1.5">
                    نمط التكرار
                  </label>
                  <select
                    value={auto.rebootConfig.repeat}
                    onChange={(e) =>
                      automationService.updateRebootConfig({
                        repeat: e.target.value as ScheduleRepeatType,
                      })
                    }
                    className="w-full bg-[#0b1120] border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  >
                    {REPEAT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Custom Days Picker */}
              {auto.rebootConfig.repeat === 'custom' && (
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-300 block">اختر الأيام:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {DAYS_OF_WEEK.map((day) => {
                      const active = auto.rebootConfig.selectedDays.includes(day.id);
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => handleToggleDay(day.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                              : 'bg-[#0b1120] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                  {customDaysInvalid && (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-lg px-3 py-2">
                      <AlertTriangle size={14} className="shrink-0" />
                      <span>يرجى اختيار يوم واحد على الأقل لتفعيل الجدولة المخصصة.</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Manual Reboot with Confirmation */}
            <div className="pt-3 border-t border-slate-800">
              {confirmReboot ? (
                <div className="bg-rose-950/45 border border-rose-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-rose-200">
                    تأكيد إعادة تشغيل الراوتر الآن؟ سينقطع الإنترنت ~60 ثانية.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReboot(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={auto.isRebooting}
                      onClick={() => void handleManualReboot()}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      نعم، أعد التشغيل
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={auto.isRebooting}
                  onClick={() => setConfirmReboot(true)}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-rose-600/25 hover:border-rose-500/40 hover:text-rose-200 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {auto.isRebooting ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Power size={14} />
                  )}
                  <span>{auto.isRebooting ? 'جاري إعادة التشغيل...' : 'إعادة تشغيل الراوتر يدوياً'}</span>
                </button>
              )}
            </div>
          </div>

          {/* 2. Smart IP Renewal (Honest Real TCP Ping Only — NO fake triggerOnLowSpeed) */}
          <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                    <RefreshCw size={18} />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-white">التجديد الذكي للـ IP</h2>
                    <p className="text-[11px] text-slate-400">
                      يعتمد على فحص TCP حقيقي ({auto.ipRenewalConfig.probeHost}:{auto.ipRenewalConfig.probePort})
                    </p>
                  </div>
                </div>
                <RtlSwitch
                  checked={auto.ipRenewalConfig.enabled}
                  ariaLabel="تفعيل التجديد الذكي للـ IP"
                  onChange={(checked) => automationService.updateIpRenewalConfig({ enabled: checked })}
                />
              </div>

              {/* Live Health Readout */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
                  <span className="text-[10px] text-slate-500 block">WAN IP الحالي</span>
                  <span className="text-xs font-mono font-black text-emerald-300 data-ltr mt-1 block">
                    {currentWanIp || '—'}
                  </span>
                </div>
                <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
                  <span className="text-[10px] text-slate-500 block">بنق الإنترنت (1.1.1.1)</span>
                  <span className="text-xs font-mono font-black text-cyan-300 data-ltr mt-1 block">
                    {auto.currentPing !== null ? `${auto.currentPing} ms` : 'لم يُفحص بعد'}
                  </span>
                </div>
              </div>

              {/* Triggers */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between bg-[#0b1120] border border-slate-800 rounded-xl px-3.5 py-2.5">
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">
                      تجديد عند ارتفاع البنق الفعلي
                    </span>
                    <span className="text-[10px] text-slate-500">
                      عند تجاوز العتبة لفترة مستمرة
                    </span>
                  </div>
                  <RtlSwitch
                    checked={auto.ipRenewalConfig.triggerOnHighPing}
                    ariaLabel="تجديد عند ارتفاع البنق"
                    onChange={(checked) =>
                      automationService.updateIpRenewalConfig({ triggerOnHighPing: checked })
                    }
                  />
                </div>

                {auto.ipRenewalConfig.triggerOnHighPing && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        عتبة البنق (ms)
                      </label>
                      <input
                        type="number"
                        min={40}
                        max={2000}
                        step={10}
                        value={auto.ipRenewalConfig.pingThresholdMs}
                        onChange={(e) =>
                          automationService.updateIpRenewalConfig({
                            pingThresholdMs: Number(e.target.value) || 160,
                          })
                        }
                        dir="ltr"
                        className="w-full bg-[#0b1120] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        المدة المستمرة (ثانية)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={600}
                        step={10}
                        value={auto.ipRenewalConfig.highPingDurationSec}
                        onChange={(e) =>
                          automationService.updateIpRenewalConfig({
                            highPingDurationSec: Number(e.target.value) || 30,
                          })
                        }
                        dir="ltr"
                        className="w-full bg-[#0b1120] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between bg-[#0b1120] border border-slate-800 rounded-xl px-3.5 py-2.5">
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">
                      تجديد عند انقطاع الإنترنت الفعلي
                    </span>
                    <span className="text-[10px] text-slate-500">
                      بعد فشل محاولتي فحص TCP متتاليتين
                    </span>
                  </div>
                  <RtlSwitch
                    checked={auto.ipRenewalConfig.triggerOnDisconnect}
                    ariaLabel="تجديد عند انقطاع الإنترنت"
                    onChange={(checked) =>
                      automationService.updateIpRenewalConfig({ triggerOnDisconnect: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-3 bg-[#0b1120] border border-slate-800 rounded-xl px-3.5 py-2.5">
                  <span className="text-xs font-bold text-slate-300">
                    فترة التهدئة بين التجديدات (دقائق)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={auto.ipRenewalConfig.cooldownMinutes}
                    onChange={(e) =>
                      automationService.updateIpRenewalConfig({
                        cooldownMinutes: Number(e.target.value) || 5,
                      })
                    }
                    dir="ltr"
                    className="w-20 bg-[#131c2e] border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-center text-white font-mono outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Manual Actions */}
            <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-800">
              <button
                type="button"
                disabled={isProbingNow}
                onClick={() => void handleProbeNow()}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isProbingNow ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Activity size={14} className="text-cyan-400" />
                )}
                <span>فحص البنق الآن</span>
              </button>

              <button
                type="button"
                disabled={auto.isRenewingIp}
                onClick={() => void handleManualRenewIp()}
                className="py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={14} className={auto.isRenewingIp ? 'animate-spin' : ''} />
                <span>{auto.isRenewingIp ? 'جاري التجديد...' : 'تجديد الـ IP الآن'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3. IP Subnet Hunter & Tower Handover Summary Card */}
        <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-300">
                <Target size={20} />
              </div>
              <div>
                <h2 className="text-sm font-black text-white">
                  صائد نطاق الـ IP ومراقب تغيير البرج
                </h2>
                <p className="text-[11px] text-slate-400">
                  تثبيت نطاق IP محدد ومراقبة تغيّر البرج الخلوي (تنبيه فوري بدون قطع اتصال وهمي)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIpHunter(true)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all self-start sm:self-auto cursor-pointer"
            >
              <Target size={15} />
              <span>فتح صائد الـ IP ومراقب البرج</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
              <span className="text-[10px] text-slate-500 block">النطاق المستهدف</span>
              <span className="text-sm font-mono font-black text-cyan-300 data-ltr mt-1 block">
                {hunter.config.preferredSubnet || '—'}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                الحالة: {hunter.statusLabel}
              </span>
            </div>

            <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
              <span className="text-[10px] text-slate-500 block">حارس النطاق التلقائي</span>
              <div className="flex items-center gap-1.5 mt-1">
                {hunter.config.autoGuardEnabled ? (
                  <ShieldCheck size={15} className="text-emerald-400" />
                ) : (
                  <ShieldAlert size={15} className="text-slate-500" />
                )}
                <span
                  className={`text-xs font-bold ${
                    hunter.config.autoGuardEnabled ? 'text-emerald-300' : 'text-slate-400'
                  }`}
                >
                  {hunter.config.autoGuardEnabled ? 'مفعّل' : 'معطّل'}
                </span>
              </div>
              <span className="text-[10px] text-slate-500 mt-0.5 block data-ltr">
                IP: {currentWanIp || '—'}
              </span>
            </div>

            <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
              <span className="text-[10px] text-slate-500 block">البرج المرجعي المحفوظ</span>
              {hunter.preferredTower ? (
                <>
                  <span className="text-xs font-mono font-bold text-purple-300 data-ltr mt-1 block">
                    eNB {hunter.preferredTower.enodebId || '—'} / Sec{' '}
                    {hunter.preferredTower.sectorId || '—'}
                  </span>
                  <span className="text-[10px] text-slate-400 data-ltr block mt-0.5">
                    PCI: {hunter.preferredTower.pci || '—'} | Band:{' '}
                    {hunter.preferredTower.band ? `B${hunter.preferredTower.band}` : '—'}
                  </span>
                </>
              ) : (
                <span className="text-xs text-slate-500 mt-1 block">لم يُحفظ برج مرجعي</span>
              )}
            </div>

            <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
              <span className="text-[10px] text-slate-500 block">حالات تبديل البرج (Handover)</span>
              <div className="flex items-center gap-2 mt-1">
                <Radio
                  size={15}
                  className={hunter.towerChanged ? 'text-amber-400 animate-pulse' : 'text-slate-400'}
                />
                <span className="text-sm font-black text-white data-ltr">
                  {hunter.handoverHistory.length}
                </span>
                {hunter.towerChanged && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                    تغيّر البرج!
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                {hunter.config.towerMonitorEnabled ? 'المراقبة نشطة' : 'المراقبة متوقفة'}
              </span>
            </div>
          </div>
        </div>

        {/* 3.5 Android Native Background Guard Card */}
        <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300 shrink-0">
                {isAndroidNative ? <BellRing size={20} /> : <Smartphone size={20} />}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-black text-white">
                    المراقبة في الخلفية (خدمة أندرويد الأصلية)
                  </h2>
                  {isAndroidNative && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        bgStatus?.running
                          ? 'bg-emerald-950/80 border-emerald-500/45 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      {bgStatus?.running ? 'نشطة في الخلفية' : 'متوقفة'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  {isAndroidNative
                    ? 'خدمة أندرويد أصلية تراقب البرج المرجعي ونطاق WAN IP وتنبهك فوراً حتى مع إغلاق الشاشة'
                    : 'متوفرة داخل تطبيق أندرويد الأصلي للمراقبة المستمرة مع شاشة القفل'}
                </p>
              </div>
            </div>

            {isAndroidNative && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center gap-1 bg-[#0b1120] border border-slate-800 rounded-xl p-1">
                  {BG_GUARD_INTERVALS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={bgStatus?.running || isTogglingBgGuard}
                      onClick={() => setBgIntervalSec(sec)}
                      dir="ltr"
                      className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                        bgIntervalSec === sec
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={isLoadingBgStatus}
                  onClick={() => void refreshBgGuardStatus()}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer disabled:opacity-50"
                  title="تحديث الحالة"
                  aria-label="تحديث حالة خدمة الخلفية"
                >
                  <RefreshCw size={14} className={isLoadingBgStatus ? 'animate-spin' : ''} />
                </button>

                <button
                  type="button"
                  disabled={isTogglingBgGuard || (!bgStatus?.running && mode === 'demo')}
                  onClick={() => void handleToggleBackgroundGuard()}
                  className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                    bgStatus?.running
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  }`}
                >
                  {isTogglingBgGuard ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : bgStatus?.running ? (
                    <Square size={14} />
                  ) : (
                    <Play size={14} />
                  )}
                  <span>
                    {bgStatus?.running ? 'إيقاف المراقبة في الخلفية' : 'بدء المراقبة في الخلفية'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {isAndroidNative ? (
            <div className="space-y-3">
              {mode === 'demo' && (
                <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
                  <Info size={15} className="text-amber-400 shrink-0" />
                  <span>
                    <strong>متاح فقط في الوضع الحقيقي:</strong> انتقل إلى الوضع الحقيقي لتشغيل
                    خدمة المراقبة في الخلفية على الراوتر الفعلي.
                  </span>
                </div>
              )}

              {bgStatus?.lastError && (
                <div className="p-3 rounded-xl bg-rose-950/55 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle size={15} className="text-rose-400 shrink-0" />
                  <span>{bgStatus.lastError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
                  <span className="text-[10px] text-slate-500 block">آخر برج تم فحصه (eNodeB)</span>
                  <span dir="ltr" className="text-sm font-mono font-black text-slate-100 data-ltr mt-1 block">
                    {bgStatus?.lastEnodeb ?? '—'}
                  </span>
                  <span dir="ltr" className="text-[10px] font-mono text-slate-400 data-ltr block mt-0.5">
                    PCI: {bgStatus?.lastPci ?? '—'}
                  </span>
                </div>

                <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
                  <span className="text-[10px] text-slate-500 block">آخر WAN IP في الخلفية</span>
                  <span dir="ltr" className="text-sm font-mono font-black text-cyan-300 data-ltr mt-1 block truncate">
                    {bgStatus?.lastWanIp || '—'}
                  </span>
                  <span dir="ltr" className="text-[10px] font-mono text-slate-400 data-ltr block mt-0.5 truncate">
                    النطاق: {bgStatus?.targetSubnet || hunter.config.preferredSubnet || '—'}
                  </span>
                </div>

                <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
                  <span className="text-[10px] text-slate-500 block">عدد التنبيهات المرسلة</span>
                  <span dir="ltr" className="text-sm font-mono font-black text-amber-300 data-ltr mt-1 block">
                    {bgStatus?.alertCount ?? 0}
                  </span>
                  <span className="text-[10px] text-slate-500 block mt-0.5">
                    تغيّر البرج أو الـ IP أو انقطاع الجلسة
                  </span>
                </div>

                <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3">
                  <span className="text-[10px] text-slate-500 block">آخر فحص في الخلفية</span>
                  <span dir="ltr" className="text-sm font-mono font-black text-emerald-300 data-ltr mt-1 block">
                    {formatBgTime(bgStatus?.lastCheckAt ?? null)}
                  </span>
                  <span dir="ltr" className="text-[10px] font-mono text-slate-400 data-ltr block mt-0.5 truncate">
                    {bgStatus?.routerHost || routerHost}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 text-xs text-slate-400 flex items-start gap-2.5">
              <Info size={16} className="text-slate-500 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                تعمل المراقبة المستمرة في الخلفية على مدار الساعة (24/7) حتى مع قفل الشاشة عبر خدمة
                أندرويد الأصلية داخل حزمة{' '}
                <strong dir="ltr" className="font-mono text-slate-200">
                  HuaweiManagerPro.apk
                </strong>
                . في نسخة الويب تبقى المراقبة نشطة طوال فترة فتح المتصفح.
              </p>
            </div>
          )}
        </div>

        {/* 4. Field Signal Logger (CSV Export works on Android & Web) */}
        <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <FileSpreadsheet size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-black text-white">مسجل الإشارة الميداني (CSV)</h2>
                  {auto.isRecordingSignal && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 border border-rose-500/40 text-rose-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                      يسجل الآن
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  تسجيل قراءات RSRP / SINR / RSRQ / eNodeB / PCI بحد أقصى 1,000 عينة مع تصدير CSV
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={auto.signalLoggerConfig.intervalSec}
                onChange={(e) =>
                  automationService.updateSignalLoggerConfig({
                    intervalSec: Number(e.target.value) || 5,
                  })
                }
                className="bg-[#0b1120] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none"
                aria-label="الفاصل الزمني للتسجيل"
              >
                {LOGGER_INTERVALS.map((sec) => (
                  <option key={sec} value={sec}>
                    كل {sec} ثوانٍ
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() =>
                  auto.isRecordingSignal
                    ? automationService.stopSignalLogging()
                    : automationService.startSignalLogging()
                }
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  auto.isRecordingSignal
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {auto.isRecordingSignal ? <Square size={13} /> : <Play size={13} />}
                <span>{auto.isRecordingSignal ? 'إيقاف التسجيل' : 'بدء التسجيل'}</span>
              </button>

              <button
                type="button"
                disabled={auto.signalSampleCount === 0 || isExportingCsv}
                onClick={() => void handleExportCsv()}
                className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isExportingCsv ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                <span>تصدير CSV ({auto.signalSampleCount})</span>
              </button>

              <button
                type="button"
                disabled={auto.signalSampleCount === 0}
                onClick={handleClearSignalLogs}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 cursor-pointer"
                title="مسح سجل الإشارة"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>

          {/* Sample Count Progress */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>عدد العينات المحفوظة</span>
              <span className="font-mono data-ltr">
                {auto.signalSampleCount} / {auto.signalLoggerConfig.maxRecords}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    (auto.signalSampleCount / Math.max(1, auto.signalLoggerConfig.maxRecords)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>

          {auto.recentSignalLogs.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-xs text-right">
                <thead className="bg-[#0b1120] text-slate-400 text-[11px]">
                  <tr>
                    <th className="px-3 py-2">الوقت</th>
                    <th className="px-3 py-2">التردد</th>
                    <th className="px-3 py-2">eNodeB / PCI</th>
                    <th className="px-3 py-2">RSRP</th>
                    <th className="px-3 py-2">SINR</th>
                    <th className="px-3 py-2">RSRQ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-[#0b1120]/40">
                  {auto.recentSignalLogs.slice(0, 8).map((row) => (
                    <tr key={row.id} className="hover:bg-slate-800/30">
                      <td className="px-3 py-2 font-mono data-ltr text-slate-300">
                        {row.timeFormatted}
                      </td>
                      <td className="px-3 py-2 font-mono data-ltr text-cyan-300">{row.band}</td>
                      <td className="px-3 py-2 font-mono data-ltr text-slate-300">
                        {row.enodebId} / {row.pci}
                      </td>
                      <td className="px-3 py-2 font-mono data-ltr text-emerald-300">
                        {row.rsrp !== null ? `${row.rsrp} dBm` : '—'}
                      </td>
                      <td className="px-3 py-2 font-mono data-ltr text-amber-300">
                        {row.sinr !== null ? `${row.sinr} dB` : '—'}
                      </td>
                      <td className="px-3 py-2 font-mono data-ltr text-slate-300">
                        {row.rsrq !== null ? `${row.rsrq} dB` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 5. IP Renewal History Table */}
        <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-white">
              سجل عمليات تجديد الـ IP ({auto.ipRenewalLogs.length})
            </h2>
            {auto.ipRenewalLogs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  automationService.clearIpRenewalLogs();
                  toast.info('تم مسح سجل تجديد الـ IP');
                }}
                className="text-xs text-slate-400 hover:text-rose-400 font-bold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={13} />
                <span>مسح السجل</span>
              </button>
            )}
          </div>

          {auto.ipRenewalLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              لم يتم تنفيذ أي عمليات تجديد IP بعد.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-xs text-right">
                <thead className="bg-[#0b1120] text-slate-400 text-[11px]">
                  <tr>
                    <th className="px-3 py-2">الحالة</th>
                    <th className="px-3 py-2">الوقت</th>
                    <th className="px-3 py-2">الـ IP السابق</th>
                    <th className="px-3 py-2">الـ IP الجديد</th>
                    <th className="px-3 py-2">السبب</th>
                    <th className="px-3 py-2">المدة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-[#0b1120]/40">
                  {auto.ipRenewalLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/30">
                      <td className="px-3 py-2">
                        {log.success ? (
                          <CheckCircle2 size={14} className="text-emerald-400" />
                        ) : (
                          <XCircle size={14} className="text-rose-400" />
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono data-ltr text-slate-400">
                        {log.timeFormatted}
                      </td>
                      <td className="px-3 py-2 font-mono data-ltr text-slate-400">{log.oldIp}</td>
                      <td className="px-3 py-2 font-mono data-ltr text-emerald-300 font-bold">
                        {log.newIp}
                      </td>
                      <td className="px-3 py-2 text-slate-300">{log.reasonText}</td>
                      <td className="px-3 py-2 font-mono data-ltr text-slate-400">
                        {(log.durationMs / 1000).toFixed(1)}s
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Real IP Hunter Modal with LIVE signal, wanIp, and plmn */}
      <IpHunterModal
        isOpen={showIpHunter}
        onClose={() => setShowIpHunter(false)}
        currentIp={currentWanIp}
        signal={telemetry.signal}
        plmn={telemetry.plmn}
        onIpChanged={(newIp) => {
          if (newIp) {
            telemetryStore.patch({ wanIp: newIp });
          }
        }}
      />
    </AuthGate>
  );
}
