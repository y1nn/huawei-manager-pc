import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Crosshair,
  Play,
  Square,
  Shield,
  Radio,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Copy,
  Check,
  Bookmark,
  History,
  Info,
  Smartphone,
  RefreshCw,
  Loader2,
  BellRing,
} from 'lucide-react';
import type { PlmnInfo, SignalInfo } from '../api/types';
import {
  getLiveRouterClient,
  toast,
  useConnection,
  useTelemetrySlice,
} from '../core/state/appStore';
import {
  HuaweiNet,
  isNativeAndroid,
  type BackgroundGuardStatus,
} from '../core/transport/nativeNet';
import {
  HUNTER_STATUS_LABELS,
  ipHunterService,
  matchIpSubnet,
  useIpHunter,
  validateSubnetPattern,
} from '../utils/ipHunterService';
import { decodeTowerCell } from '../utils/bandInfo';
import { safeCopyText } from '../utils/safeCopy';

export interface IpHunterModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentIp?: string | null;
  signal?: SignalInfo | null;
  plmn?: PlmnInfo | null;
  onIpChanged?: (newIp: string) => void;
}

const PRESET_TARGETS = ['10.87.*', '10.87.26.*', '10.87.0.0/16', '100.64.*'];
const ATTEMPT_OPTIONS = [
  { value: 5, label: '5 محاولات' },
  { value: 15, label: '15 محاولة' },
  { value: 30, label: '30 محاولة' },
  { value: 0, label: 'غير محدود' },
];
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

export function IpHunterModal({
  isOpen,
  onClose,
  currentIp,
  signal,
  plmn,
  onIpChanged,
}: IpHunterModalProps): React.ReactElement | null {
  const hunter = useIpHunter();
  const { mode, phase, routerHost } = useConnection();
  const liveWanIp = useTelemetrySlice((s) => s.wanIp);
  const liveSignal = useTelemetrySlice((s) => s.signal);
  const livePlmn = useTelemetrySlice((s) => s.plmn);

  const effectiveIp = currentIp ?? liveWanIp ?? hunter.currentWanIp ?? '';
  const effectiveSignal = signal ?? liveSignal;
  const effectivePlmn = plmn ?? livePlmn;
  const isAndroidNative = isNativeAndroid();

  const [activeTab, setActiveTab] = useState<'hunter' | 'tower'>('hunter');
  const [targetInput, setTargetInput] = useState(hunter.config.preferredSubnet || '10.87.*');
  const [maxAttempts, setMaxAttempts] = useState(hunter.config.maxAttempts);
  const [copiedIp, setCopiedIp] = useState(false);

  // Android Native Background Guard state
  const [bgStatus, setBgStatus] = useState<BackgroundGuardStatus | null>(null);
  const [bgIntervalSec, setBgIntervalSec] = useState<number>(15);
  const [isLoadingBgStatus, setIsLoadingBgStatus] = useState(false);
  const [isTogglingBgGuard, setIsTogglingBgGuard] = useState(false);

  // Keep onIpChanged in a ref — ZERO re-subscribe churn
  const onIpChangedRef = useRef(onIpChanged);
  useEffect(() => {
    onIpChangedRef.current = onIpChanged;
  }, [onIpChanged]);

  const lastNotifiedIpRef = useRef<string | null>(hunter.lastMatchedIp);
  useEffect(() => {
    if (
      hunter.status === 'matched' &&
      hunter.lastMatchedIp &&
      hunter.lastMatchedIp !== lastNotifiedIpRef.current
    ) {
      lastNotifiedIpRef.current = hunter.lastMatchedIp;
      onIpChangedRef.current?.(hunter.lastMatchedIp);
    }
  }, [hunter.status, hunter.lastMatchedIp]);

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

  // Sync local input & refresh Android Background Guard status when modal opens
  useEffect(() => {
    if (isOpen) {
      setTargetInput(hunter.config.preferredSubnet || '10.87.*');
      setMaxAttempts(hunter.config.maxAttempts);
      if (isAndroidNative) {
        void refreshBgGuardStatus();
      }
    }
  }, [isOpen, hunter.config.preferredSubnet, hunter.config.maxAttempts, isAndroidNative, refreshBgGuardStatus]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const validation = validateSubnetPattern(targetInput);
  const isCurrentMatched = Boolean(
    effectiveIp && validation.valid && matchIpSubnet(effectiveIp, targetInput)
  );

  const decodedCurrentTower =
    effectiveSignal && effectiveSignal.cellId
      ? decodeTowerCell(
          effectiveSignal.cellId,
          effectiveSignal.pci,
          effectiveSignal.tac,
          effectivePlmn?.numeric || effectiveSignal.plmn
        )
      : null;

  const handleStart = async () => {
    if (!validation.valid) {
      toast.error('نطاق غير صالح', validation.error);
      return;
    }
    ipHunterService.updateConfig({
      preferredSubnet: targetInput.trim(),
      maxAttempts,
    });
    await ipHunterService.startHunting(targetInput.trim(), maxAttempts);
  };

  const handleCancel = () => {
    ipHunterService.cancelHunting();
    toast.info('تم إيقاف الصيد', 'تم إلغاء عملية صيد الـ IP بأمان.');
  };

  const handleToggleWatchdog = () => {
    const next = !hunter.config.autoGuardEnabled;
    if (next && !validation.valid) {
      toast.warning('تحقق من النطاق أولاً', validation.error);
      return;
    }
    if (next && (hunter.status === 'cancelled' || hunter.status === 'failed')) {
      ipHunterService.resetStatus();
    }
    ipHunterService.updateConfig({
      preferredSubnet: targetInput.trim() || hunter.config.preferredSubnet,
      autoGuardEnabled: next,
    });
    toast.info(
      next ? 'تم تفعيل حارس نطاق الـ IP' : 'تم إيقاف حارس نطاق الـ IP',
      next ? 'يعمل في الوضع الحقيقي فقط عند خروج الـ IP عن النطاق المحدد.' : undefined
    );
  };

  const handleCopyIp = async () => {
    if (!effectiveIp) return;
    const ok = await safeCopyText(effectiveIp);
    if (ok) {
      setCopiedIp(true);
      toast.success('تم نسخ عنوان WAN IP', effectiveIp);
      setTimeout(() => setCopiedIp(false), 1800);
    }
  };

  const handleSaveTower = () => {
    if (!effectiveSignal || !effectiveSignal.cellId) {
      toast.warning('لا توجد بيانات برج حالياً', 'انتظر وصول قراءة الإشارة من الراوتر.');
      return;
    }
    ipHunterService.savePreferredTower(effectiveSignal, effectivePlmn?.numeric);
  };

  const handleClearTower = () => {
    ipHunterService.clearPreferredTower();
    toast.info('تم مسح البرج المرجعي', 'تم إيقاف مراقبة تغيّر البرج.');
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
      const targetSubnet = (targetInput.trim() || hunter.config.preferredSubnet || '').trim();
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

  const statusColorClass =
    hunter.status === 'matched'
      ? 'bg-emerald-950/70 border-emerald-500/45 text-emerald-300'
      : hunter.status === 'failed'
        ? 'bg-rose-950/70 border-rose-500/45 text-rose-300'
        : hunter.status === 'cancelled'
          ? 'bg-amber-950/70 border-amber-500/45 text-amber-300'
          : hunter.isHunting
            ? 'bg-cyan-950/70 border-cyan-500/45 text-cyan-300'
            : 'bg-[#0b1120] border-slate-700/70 text-slate-300';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ip-hunter-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#131c2e] border border-slate-700/80 rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden pb-safe">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-700/60 bg-[#0f172a] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-950 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
              <Crosshair size={18} />
            </div>
            <div className="min-w-0">
              <h3 id="ip-hunter-modal-title" className="text-sm sm:text-base font-bold text-slate-100 truncate">
                صائد الـ IP ومراقب البرج
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                تبديل جلسة البيانات بدقة وتنبيه تبديل البرج (Handover)
              </p>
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

        {/* Mode Tabs */}
        <div className="px-4 sm:px-5 pt-3 pb-2 bg-[#0f172a]/50 border-b border-slate-700/50 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('hunter')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              activeTab === 'hunter'
                ? 'bg-cyan-950/80 border-cyan-500/50 text-cyan-300'
                : 'bg-[#0b1120] border-slate-700/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crosshair size={14} />
            صائد نطاق WAN IP
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tower')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              activeTab === 'tower'
                ? 'bg-cyan-950/80 border-cyan-500/50 text-cyan-300'
                : 'bg-[#0b1120] border-slate-700/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio size={14} />
            مراقب البرج (Handover)
            {hunter.towerChanged && (
              <span className="w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'hunter' ? (
            <>
              {/* Live WAN IP & FSM Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-700/70">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-semibold text-slate-400">
                      عنوان WAN IP الحالي
                    </span>
                    {effectiveIp && (
                      <button
                        type="button"
                        onClick={() => void handleCopyIp()}
                        className="text-[11px] text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedIp ? <Check size={12} /> : <Copy size={12} />}
                        {copiedIp ? 'تم النسخ' : 'نسخ'}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      dir="ltr"
                      className="text-lg font-mono font-black text-slate-100 tabular-nums"
                    >
                      {effectiveIp || '—'}
                    </span>
                    {effectiveIp && validation.valid && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          isCurrentMatched
                            ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                            : 'bg-slate-800 border-slate-600/60 text-slate-300'
                        }`}
                      >
                        {isCurrentMatched ? 'مطابق للنطاق' : 'خارج النطاق'}
                      </span>
                    )}
                  </div>
                </div>

                <div className={`p-3.5 rounded-xl border ${statusColorClass}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-semibold opacity-80">حالة الصائد</span>
                    {hunter.currentAttempt > 0 && (
                      <span dir="ltr" className="text-[11px] font-mono font-bold tabular-nums">
                        #{hunter.currentAttempt}
                        {hunter.maxAttempts > 0 ? ` / ${hunter.maxAttempts}` : ''}
                      </span>
                    )}
                  </div>
                  <div className="text-xs sm:text-sm font-bold leading-snug">
                    {HUNTER_STATUS_LABELS[hunter.status]}
                  </div>
                  {hunter.lastError && (
                    <div className="text-[11px] text-rose-300 mt-1 leading-snug">
                      {hunter.lastError}
                    </div>
                  )}
                </div>
              </div>

              {/* Target Input & Presets */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-slate-200">
                  النطاق المستهدف (Wildcard أو CIDR)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={targetInput}
                  disabled={hunter.isHunting}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder="10.87.* أو 10.87.0.0/16"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0b1120] border border-slate-700/80 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100 text-left disabled:opacity-60"
                />
                {!validation.valid && (
                  <p className="text-[11px] text-rose-400">{validation.error}</p>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 ms-1">نطاقات سريعة:</span>
                  {PRESET_TARGETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={hunter.isHunting}
                      onClick={() => setTargetInput(preset)}
                      dir="ltr"
                      className={`px-2.5 py-1 rounded-lg font-mono text-xs border transition-colors cursor-pointer disabled:opacity-50 ${
                        targetInput.trim() === preset
                          ? 'bg-cyan-950/80 border-cyan-500/60 text-cyan-300 font-bold'
                          : 'bg-[#0b1120] border-slate-700/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Attempt Limit Selector */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-slate-200">
                  الحد الأقصى للمحاولات (مع قاطع أمان عند 3 أخطاء متتالية)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ATTEMPT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={hunter.isHunting}
                      onClick={() => setMaxAttempts(opt.value)}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                        maxAttempts === opt.value
                          ? 'bg-cyan-950/80 border-cyan-500/60 text-cyan-300'
                          : 'bg-[#0b1120] border-slate-700/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2.5">
                {hunter.isHunting ? (
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                  >
                    <Square size={15} />
                    إيقاف وإلغاء الصيد
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStart()}
                    disabled={!validation.valid}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Play size={15} />
                    بدء صيد الـ IP
                  </button>
                )}
              </div>

              {/* IP Watchdog Toggle (Bulletproof dir="ltr" switch) */}
              <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-700/70 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                    <Shield size={14} className="text-cyan-400 shrink-0" />
                    حارس نطاق الـ IP التلقائي (Watchdog)
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                    يعيد الصيد تلقائياً إذا تغيّر WAN IP خارج النطاق المستهدف (الوضع الحقيقي فقط
                    {mode === 'demo' ? ' · معطل في الوضع التجريبي' : phase !== 'AUTHENTICATED' ? ' · يتطلب تسجيل الدخول' : ''}).
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hunter.config.autoGuardEnabled}
                  aria-label="تفعيل حارس نطاق الـ IP"
                  dir="ltr"
                  onClick={handleToggleWatchdog}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    hunter.config.autoGuardEnabled
                      ? 'bg-cyan-600 border-cyan-400/60'
                      : 'bg-slate-700 border-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      hunter.config.autoGuardEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Attempt History */}
              {hunter.history.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300 inline-flex items-center gap-1.5">
                      <History size={14} className="text-slate-400" />
                      سجل محاولات الصيد ({hunter.history.length})
                    </span>
                  </div>
                  <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-700/60 bg-[#0b1120] divide-y divide-slate-800/80">
                    {hunter.history.map((item) => (
                      <div
                        key={`${item.attempt}-${item.timestamp}`}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {item.matched ? (
                            <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle size={14} className="text-slate-500 shrink-0" />
                          )}
                          <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                            {item.ip}
                          </span>
                          {item.note && (
                            <span className="text-[11px] text-slate-400 truncate">
                              {item.note}
                            </span>
                          )}
                        </div>
                        <span dir="ltr" className="text-[11px] font-mono text-slate-500 shrink-0">
                          #{item.attempt} · {item.timeFormatted}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Honest Tower Handover Monitor Tab */
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-cyan-950/35 border border-cyan-500/30 text-xs text-cyan-200 flex items-start gap-2">
                <Info size={15} className="text-cyan-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  <strong>مراقبة وتنبيه صادق فقط:</strong> يكتشف النظام انتقال الراوتر إلى برج أو قطاع آخر
                  (بعد 3 قراءات متتالية لمنع التنبيهات الكاذبة) ويسجّل الحدث دون قطع الاتصال أو التبديل الوهمي.
                </span>
              </div>

              {hunter.towerChanged && (
                <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/50 text-xs text-amber-200 flex items-start gap-2.5">
                  <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-amber-300">تنبيه: تغيّر البرج عن البرج المرجعي!</div>
                    <p className="mt-0.5">
                      البرج الحالي يختلف عن البرج الذي قمت بحفظه للمراقبة.
                    </p>
                  </div>
                </div>
              )}

              {/* Current vs Preferred Tower Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-700/70 space-y-2">
                  <div className="text-xs font-bold text-cyan-300">البرج المتصل حالياً</div>
                  {decodedCurrentTower && decodedCurrentTower.eci > 0 ? (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 block">eNodeB</span>
                        <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                          {decodedCurrentTower.enodebId}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Sector</span>
                        <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                          {decodedCurrentTower.sectorId}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">PCI</span>
                        <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                          {decodedCurrentTower.pci !== null ? decodedCurrentTower.pci : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">التردد (Band)</span>
                        <span dir="ltr" className="font-mono font-bold text-cyan-300">
                          {effectiveSignal?.band ? `B${effectiveSignal.band}` : '—'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">لا تتوفر قراءة برج حالياً.</div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-700/70 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-300">البرج المرجعي المحفوظ</span>
                    {hunter.preferredTower?.savedAt && (
                      <span dir="ltr" className="text-[10px] font-mono text-slate-500">
                        {hunter.preferredTower.savedAt}
                      </span>
                    )}
                  </div>
                  {hunter.preferredTower ? (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 block">eNodeB</span>
                        <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                          {hunter.preferredTower.enodebId || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Sector</span>
                        <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                          {hunter.preferredTower.sectorId || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">PCI</span>
                        <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                          {hunter.preferredTower.pci || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">التردد</span>
                        <span dir="ltr" className="font-mono font-bold text-emerald-300">
                          {hunter.preferredTower.band ? `B${hunter.preferredTower.band}` : '—'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">
                      لم يتم حفظ برج مرجعي بعد. اضغط حفظ البرج الحالي لبدء المراقبة.
                    </div>
                  )}
                </div>
              </div>

              {/* Save / Clear Preferred Tower Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSaveTower}
                  disabled={!effectiveSignal?.cellId}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Bookmark size={14} />
                  حفظ البرج الحالي كمرجع
                </button>
                {hunter.preferredTower && (
                  <button
                    type="button"
                    onClick={handleClearTower}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/70 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Trash2 size={14} />
                    مسح المرجع
                  </button>
                )}
              </div>

              {/* Handover Event Log */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">
                    سجل تنبيهات تغيّر البرج ({hunter.handoverHistory.length})
                  </span>
                  {hunter.handoverHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => ipHunterService.clearHandoverHistory()}
                      className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      مسح السجل
                    </button>
                  )}
                </div>

                {hunter.handoverHistory.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-700/60 text-center text-xs text-slate-500">
                    لا توجد أحداث انتقال (Handover) مسجلة حتى الآن.
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-700/60 bg-[#0b1120] divide-y divide-slate-800/80">
                    {hunter.handoverHistory.map((ev) => (
                      <div key={ev.timestamp} className="px-3 py-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-amber-300">انتقال إلى برج آخر</span>
                          <span dir="ltr" className="text-[11px] font-mono text-slate-500">
                            {ev.timeFormatted}
                          </span>
                        </div>
                        <div dir="ltr" className="text-[11px] font-mono text-slate-300 text-left">
                          eNodeB {ev.fromEnodebId || '—'} (PCI {ev.fromPci || '—'}) → eNodeB{' '}
                          {ev.toEnodebId || '—'} (PCI {ev.toPci || '—'})
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Android Native Background Guard Section */}
          <div className="pt-3 border-t border-slate-700/60">
            {isAndroidNative ? (
              <div className="p-3.5 rounded-xl bg-[#0b1120] border border-indigo-500/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BellRing size={15} className="text-indigo-400 shrink-0" />
                    <span className="text-xs font-black text-slate-100 truncate">
                      المراقبة في الخلفية (خدمة أندرويد الأصلية)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        bgStatus?.running
                          ? 'bg-emerald-950/80 border-emerald-500/45 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      {bgStatus?.running ? 'نشطة في الخلفية' : 'متوقفة'}
                    </span>
                    <button
                      type="button"
                      disabled={isLoadingBgStatus}
                      onClick={() => void refreshBgGuardStatus()}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer disabled:opacity-50"
                      aria-label="تحديث حالة المراقبة في الخلفية"
                    >
                      <RefreshCw size={12} className={isLoadingBgStatus ? 'animate-spin' : ''} />
                    </button>
                  </div>
                </div>

                {mode === 'demo' && (
                  <div className="px-3 py-2 rounded-lg bg-amber-950/50 border border-amber-500/35 text-[11px] text-amber-200">
                    متاح فقط في الوضع الحقيقي — أوقف الوضع التجريبي لتشغيل خدمة الخلفية.
                  </div>
                )}

                {bgStatus?.lastError && (
                  <div className="px-3 py-2 rounded-lg bg-rose-950/55 border border-rose-500/40 text-[11px] text-rose-200 flex items-center gap-1.5">
                    <AlertTriangle size={13} className="text-rose-400 shrink-0" />
                    <span className="truncate">{bgStatus.lastError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="p-2 rounded-lg bg-[#131c2e] border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">آخر eNodeB / PCI</span>
                    <span dir="ltr" className="font-mono font-bold text-slate-200 block text-left data-ltr">
                      {bgStatus?.lastEnodeb ?? '—'} / {bgStatus?.lastPci ?? '—'}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-[#131c2e] border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">آخر WAN IP</span>
                    <span dir="ltr" className="font-mono font-bold text-cyan-300 block text-left truncate data-ltr">
                      {bgStatus?.lastWanIp || '—'}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-[#131c2e] border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">التنبيهات</span>
                    <span dir="ltr" className="font-mono font-bold text-amber-300 block text-left data-ltr">
                      {bgStatus?.alertCount ?? 0}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-[#131c2e] border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">آخر فحص</span>
                    <span dir="ltr" className="font-mono font-bold text-slate-300 block text-left data-ltr">
                      {formatBgTime(bgStatus?.lastCheckAt ?? null)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">كل:</span>
                    {BG_GUARD_INTERVALS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={bgStatus?.running || isTogglingBgGuard}
                        onClick={() => setBgIntervalSec(sec)}
                        dir="ltr"
                        className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                          bgIntervalSec === sec
                            ? 'bg-indigo-950/90 border-indigo-500/60 text-indigo-300'
                            : 'bg-[#131c2e] border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={isTogglingBgGuard || (!bgStatus?.running && mode === 'demo')}
                    onClick={() => void handleToggleBackgroundGuard()}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                      bgStatus?.running
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    }`}
                  >
                    {isTogglingBgGuard ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : bgStatus?.running ? (
                      <Square size={13} />
                    ) : (
                      <Play size={13} />
                    )}
                    <span>
                      {bgStatus?.running ? 'إيقاف خدمة الخلفية' : 'تشغيل المراقبة في الخلفية'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800 flex items-start gap-2 text-[11px] text-slate-400">
                <Smartphone size={15} className="text-slate-500 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-300">المراقبة في الخلفية (خدمة أندرويد الأصلية):</strong>{' '}
                  المراقبة المستمرة 24/7 مع شاشة القفل وإشعارات تغيّر البرج/الـ IP تعمل بشكل أصلي داخل
                  تطبيق أندرويد (<span dir="ltr" className="font-mono text-slate-300">HuaweiManagerPro.apk</span>).
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default IpHunterModal;
