import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useApp } from '../App';
import { LTE_BANDS, decodeLteBand, extractBandsFromHex } from '../utils/bandInfo';
import NotificationBanner, { type NotificationType } from '../components/NotificationBanner';
import {
  Radio,
  RefreshCw,
  Copy,
  Check,
  Layers,
  Cpu,
  Zap,
  ShieldCheck,
  RotateCcw,
  BookOpen,
  X,
  Info,
} from 'lucide-react';

interface LockedBandProfile {
  isLocked: boolean;
  selectedBands: string[];
  primaryBand: string;
  netModeType: '03' | '00_NSA' | '00_SA' | '00_DUAL' | '00_AUTO';
  hexValue: string;
  decodedBands: string;
  lockedAt: string;
}

export default function BandLocking() {
  const { api } = useApp();

  const [lockedProfile, setLockedProfile] = useState<LockedBandProfile | null>(() => {
    try {
      const saved = localStorage.getItem('hmanager_locked_bands_profile');
      if (saved) return JSON.parse(saved);
    } catch {
      /* ignore */
    }
    return null;
  });

  const [selectedBands, setSelectedBands] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('hmanager_locked_bands_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.selectedBands && parsed.selectedBands.length > 0) {
          return parsed.selectedBands;
        }
      }
    } catch {
      /* ignore */
    }
    return [];
  });

  const [currentLteBand, setCurrentLteBand] = useState('');
  const [supportedBands, setSupportedBands] = useState<string[]>([]);

  const [primaryBand, setPrimaryBand] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('hmanager_locked_bands_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.primaryBand) return parsed.primaryBand;
      }
    } catch {
      /* ignore */
    }
    return '3';
  });

  const [netModeType, setNetModeType] = useState<'03' | '00_NSA' | '00_SA' | '00_DUAL' | '00_AUTO'>(() => {
    try {
      const saved = localStorage.getItem('hmanager_locked_bands_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.netModeType) return parsed.netModeType;
      }
    } catch {
      /* ignore */
    }
    return '03';
  });

  // Loading states
  const [isApplying, setIsApplying] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isCheckingCurrent, setIsCheckingCurrent] = useState(false);
  const [applyingStep, setApplyingStep] = useState<string>('');

  const [notification, setNotification] = useState<{
    message: string;
    type: NotificationType;
    title?: string;
  } | null>(null);

  const [copied, setCopied] = useState(false);
  const [showHelper, setShowHelper] = useState(false);
  const [combineInput, setCombineInput] = useState('');

  const isMountedRef = useRef(true);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string, type: NotificationType = 'info', title?: string, duration = 4500) => {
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
      if (refreshTimeoutRef.current) clearTimeout(refreshTimeoutRef.current);
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  const fddBands = LTE_BANDS.filter(b => b.type === 'FDD');
  const tddBands = LTE_BANDS.filter(b => b.type === 'TDD');
  const nrBands = LTE_BANDS.filter(b => b.type === '5G-NR');

  const refreshCurrentBands = useCallback(async () => {
    setIsCheckingCurrent(true);
    try {
      const data = await api.getNetMode();
      if (!isMountedRef.current) return;
      if (data.lteBand) {
        setCurrentLteBand(data.lteBand);
        // Only populate selected bands on empty selection if user hasn't saved a locked profile
        const saved = localStorage.getItem('hmanager_locked_bands_profile');
        if (!saved && selectedBands.length === 0) {
          const extracted = extractBandsFromHex(data.lteBand);
          if (extracted.length > 0) {
            setSelectedBands(extracted);
          }
        }
      }
    } catch {
      /* ignore */
    } finally {
      if (isMountedRef.current) {
        setIsCheckingCurrent(false);
      }
    }
  }, [api, selectedBands.length]);

  useEffect(() => {
    refreshCurrentBands();

    api.getSupportedBands().then(res => {
      if (isMountedRef.current && res.supported4gBands && res.supported4gBands.length > 0) {
        setSupportedBands(res.supported4gBands);
      }
    }).catch(() => {});
  }, [api, refreshCurrentBands]);

  const toggleBand = (bandHex: string) => {
    setSelectedBands(prev => {
      const cleanHex = bandHex.replace(/^0x/i, '').toUpperCase();
      const exists = prev.some(h => h.replace(/^0x/i, '').toUpperCase() === cleanHex);
      if (exists) {
        return prev.filter(h => h.replace(/^0x/i, '').toUpperCase() !== cleanHex);
      }
      return [...prev, cleanHex];
    });
  };

  const calcDisplay = useMemo(() => {
    if (selectedBands.length === 0) return '0';
    let sum = BigInt(0);
    for (const hex of selectedBands) {
      try {
        sum |= BigInt('0x' + hex.replace(/^0x/i, ''));
      } catch {
        /* ignore */
      }
    }
    return sum.toString(16).toUpperCase();
  }, [selectedBands]);

  const calculateSum = () => calcDisplay;

  const applyBands = async () => {
    const hexValue = calculateSum();
    if (hexValue === '0') {
      showToast('الرجاء اختيار تردد واحد على الأقل قبل إرسال الأمر للراوتر', 'warning', 'تنبيه الاختيار');
      return;
    }

    setIsApplying(true);
    setApplyingStep('جاري تجهيز أمر الترددات...');
    showToast('جاري إرسال وتطبيق الترددات على الراوتر...', 'loading', 'تثبيت الترددات', 0);

    // Determine NetworkMode and networkOption based on user selection
    let mode = '03';
    let netOption: string | undefined = undefined;
    if (netModeType === '00_NSA') {
      mode = '00';
      netOption = '0';
    } else if (netModeType === '00_SA') {
      mode = '00';
      netOption = '1';
    } else if (netModeType === '00_DUAL') {
      mode = '00';
      netOption = '2';
    } else if (netModeType === '00_AUTO') {
      mode = '00';
    }

    const primaryNum = primaryBand && primaryBand !== 'auto' ? parseInt(primaryBand) : null;
    if (primaryNum && selectedBands.length > 1) {
      setApplyingStep(`تثبيت التردد الأساسي (B${primaryNum} PCC)...`);
    }

    try {
      const success = await api.applyCarrierAggregation(
        primaryNum,
        hexValue,
        mode,
        netOption,
        (_step, msg) => {
          if (isMountedRef.current) {
            setApplyingStep(msg);
          }
        }
      );

      if (!isMountedRef.current) return;

      if (success) {
        const decoded = decodeLteBand(hexValue);
        const nowStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const newProfile: LockedBandProfile = {
          isLocked: true,
          selectedBands,
          primaryBand: String(primaryNum || selectedBands[0] || 'auto'),
          netModeType,
          hexValue,
          decodedBands: decoded,
          lockedAt: nowStr,
        };
        setLockedProfile(newProfile);
        try {
          localStorage.setItem('hmanager_locked_bands_profile', JSON.stringify(newProfile));
        } catch { /* ignore */ }

        showToast(
          `تم تثبيت ودمج الترددات بنجاح في الراوتر! التردد: ${decoded} (كود 0x${hexValue})`,
          'success',
          'تم التثبيت بنجاح',
          6000
        );
        setCurrentLteBand(hexValue);

        // Re-query router to confirm actual landed band
        if (refreshTimeoutRef.current) clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = setTimeout(async () => {
          if (isMountedRef.current) {
            try {
              await refreshCurrentBands();
            } catch {
              // Handled safely
            }
          }
        }, 2500);
      } else {
        showToast(
          'فشل في تطبيق الترددات على الراوتر. يرجى التأكد من تسجيل الدخول كمسؤول من صفحة "النظام والحساب" أولاً.',
          'error',
          'فشل التطبيق'
        );
      }
    } catch {
      if (isMountedRef.current) {
        showToast('خطأ في الاتصال بالراوتر أثناء إرسال أمر التردد', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsApplying(false);
        setApplyingStep('');
      }
    }
  };

  const resetBands = async () => {
    setIsResetting(true);
    showToast('جاري إعادة ضبط الترددات إلى الوضع التلقائي الشامل (AUTO)...', 'loading', 'إعادة الضبط', 0);

    try {
      const success = await api.setNetMode('00', '3FFFFFFF', '7FFFFFFFFFFFFFFF');
      if (!isMountedRef.current) return;
      if (success) {
        showToast('تم تفعيل جميع الترددات بنجاح (تلقائي شامل Auto)', 'success', 'اكتمل الضبط');
        setSelectedBands([]);
        setCurrentLteBand('7FFFFFFFFFFFFFFF');
        setLockedProfile(null);
        try {
          localStorage.removeItem('hmanager_locked_bands_profile');
        } catch { /* ignore */ }
      } else {
        showToast('فشل في استعادة الترددات التلقائية. تأكد من تسجيل الدخول كمدير للراوتر.', 'error');
      }
    } catch {
      if (isMountedRef.current) {
        showToast('خطأ في الاتصال بالراوتر أثناء إعادة ضبط الترددات', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsResetting(false);
      }
    }
  };

  const copyCode = () => {
    navigator.clipboard.writeText(`0x${calcDisplay}`);
    setCopied(true);
    showToast('تم نسخ كود الترددات (HEX) إلى الحافظة', 'info', 'تم النسخ', 2000);
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    copyTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current) setCopied(false);
    }, 2000);
  };

  const applyPreset = (bands: string[], label: string, preferredPrimary?: string) => {
    setSelectedBands(bands);
    if (preferredPrimary) {
      setPrimaryBand(preferredPrimary);
    }
    showToast(`تم اختيار توليفة الدمج: ${label}`, 'info', 'توليفة جاهزة', 2500);
  };

  const handleCombineInput = (inputStr = combineInput) => {
    if (!inputStr.trim()) return;
    const clean = inputStr.trim().toUpperCase();
    if (clean === 'AUTO') {
      resetBands();
      return;
    }
    const parts = clean.split('+').map(p => p.replace(/[BN]/gi, '').trim()).filter(Boolean);
    if (parts.length === 0) return;

    let hexSum = BigInt(0);
    const selectedHexes: string[] = [];

    for (const p of parts) {
      const bandNum = parseInt(p);
      if (!isNaN(bandNum) && bandNum > 0 && bandNum <= 90) {
        const bitVal = BigInt(1) << BigInt(bandNum - 1);
        hexSum |= bitVal;
        selectedHexes.push(bitVal.toString(16).toUpperCase());
      }
    }

    if (selectedHexes.length > 0) {
      setSelectedBands(selectedHexes);
      const finalHex = hexSum.toString(16).toUpperCase();
      if (parts[0]) setPrimaryBand(parts[0]);
      showToast(
        `تم توليد كود الترددات: ${parts.map(p => 'B' + p).join(' + ')} (Hex: 0x${finalHex})`,
        'success',
        'توليفة مخصصة'
      );
    }
  };

  return (
    <div className="animate-fade-in space-y-5 max-w-6xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-cyan-400 flex items-center gap-2">
            <Radio size={22} /> أوامر تثبيت ودمج الترددات (Carrier Aggregation & Band Lock)
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            دمج ترددات الجيل الرابع والخامس لزيادة سرعة الإنترنت وتثبيت البرج الأساسي
          </p>
        </div>

        <button
          onClick={() => setShowHelper(!showHelper)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#162032] hover:bg-[#1e293b] border border-slate-700 text-xs font-bold text-cyan-300 rounded-xl transition-colors"
        >
          <BookOpen size={14} />
          <span>{showHelper ? 'إخفاء الشرح' : 'شرح طريقة الدمج والتثبيت'}</span>
        </button>
      </div>

      {/* Helper Documentation Card */}
      {showHelper && (
        <div className="cyber-card p-5 border-cyan-500/40 relative animate-fade-in">
          <button
            onClick={() => setShowHelper(false)}
            className="absolute top-4 left-4 text-gray-400 hover:text-white p-1 rounded-lg"
          >
            <X size={16} />
          </button>
          <h3 className="text-sm font-bold text-cyan-300 mb-2 flex items-center gap-2">
            <Info size={16} /> كيف يعمل نظام تثبيت ودمج الترددات؟
          </h3>
          <div className="text-xs text-gray-300 space-y-2 leading-relaxed">
            <p>
              • <b>التردد الأساسي (Primary Carrier - PCC):</b> هو التردد الرئيسي الذي يتولى تبادل إشارات التحكم وتحديد البرج. يفضل دائماً اختيار التردد ذو العرض الأكبر أو الأقل تشويشاً مثل <b>B3 (1800)</b> أو <b>B1 (2100)</b>.
            </p>
            <p>
              • <b>الترددات الثانوية (Secondary Carriers - SCC):</b> عند تفعيل الدمج (4G+ / CA)، يقوم الراوتر بإضافة قنوات إضافية تلقائياً لرفع سرعة التنزيل عند بدء نقل البيانات.
            </p>
            <p>
              • <b>كود الترددات (LTEBand HEX):</b> يتم حسابه بنظام البتات (Bitmask Hex). تحديد أكثر من تردد يجمع قيمها تلقائياً بالصيغة المقبولة في راوترات هواوي.
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification Banner */}
      {notification && (
        <NotificationBanner
          message={notification.message}
          type={notification.type}
          title={notification.title}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Active Applying Stepper Modal */}
      {isApplying && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="cyber-card p-6 max-w-md w-full border-cyan-500/60 shadow-2xl text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-cyan-950/80 border-2 border-cyan-400 flex items-center justify-center text-cyan-300 shadow-lg shadow-cyan-950/80">
              <RefreshCw size={28} className="animate-spin text-cyan-400" />
            </div>
            <div>
              <h3 className="text-base font-black text-cyan-300">جاري تطبيق وتثبيت الترددات في المودم</h3>
              <p className="text-xs text-gray-300 mt-1.5">{applyingStep || 'جاري إرسال أوامر المودم والتفاوض مع البرج...'}</p>
            </div>
            <div className="space-y-2 text-right text-xs bg-[#0b1324] p-3.5 rounded-xl border border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-gray-400">التردد الأساسي (PCC):</span>
                <span className="font-bold text-emerald-300 font-mono">B{primaryBand}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400">الترددات المحددة:</span>
                <span className="font-bold text-cyan-300">{decodeLteBand(calcDisplay)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400">كود LTEBand HEX:</span>
                <span className="font-mono font-bold text-amber-300" dir="ltr">0x{calcDisplay}</span>
              </div>
            </div>
            <div className="text-[11px] text-gray-400">
              يرجى الانتظار، يقوم الراوتر حالياً بإعادة تشغيل المودم لدمج القنوات (+4G)
            </div>
          </div>
        </div>
      )}

      {/* Active Locked Profile Status Card */}
      {lockedProfile && lockedProfile.isLocked && (
        <div className="bg-gradient-to-r from-emerald-950/90 via-[#0a2328] to-cyan-950/90 border-2 border-emerald-500/70 rounded-2xl p-4 sm:p-5 text-xs shadow-2xl relative overflow-hidden animate-fade-in">
          <div className="absolute top-0 right-0 left-0 h-1.5 bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 animate-pulse" />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-emerald-500/20 border border-emerald-400/50 rounded-2xl text-emerald-300 shrink-0">
                <ShieldCheck size={28} className="animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-emerald-300">حالة تثبيت الترددات: مفعّل ومثبّت (Locked)</span>
                  <span className="px-2.5 py-0.5 bg-emerald-400 text-slate-950 text-[10px] font-black rounded-full shadow">
                    Active CA
                  </span>
                </div>
                <div className="text-gray-200 text-xs mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>التردد الأساسي (PCC): <b className="text-emerald-300 font-mono text-sm">B{lockedProfile.primaryBand}</b></span>
                  <span>الترددات المدمجة: <b className="text-cyan-300 font-mono text-sm">{lockedProfile.decodedBands}</b></span>
                  <span>كود LTEBand: <b className="text-amber-300 font-mono" dir="ltr">0x{lockedProfile.hexValue}</b></span>
                  <span>وقت التثبيت: <b className="text-gray-400">{lockedProfile.lockedAt}</b></span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={applyBands}
                disabled={isApplying}
                className="px-3.5 py-2 bg-emerald-900/60 hover:bg-emerald-800 border border-emerald-500/50 text-emerald-200 rounded-xl font-bold flex items-center gap-1.5 transition-all shadow"
                title="إعادة إرسال أمر التثبيت للراوتر"
              >
                <RefreshCw size={13} className={isApplying ? 'animate-spin' : ''} />
                <span>إعادة تثبيت</span>
              </button>
              <button
                onClick={resetBands}
                disabled={isResetting || isApplying}
                className="px-3.5 py-2 bg-rose-950/60 hover:bg-rose-900 border border-rose-500/50 text-rose-200 rounded-xl font-bold flex items-center gap-1.5 transition-all shadow"
                title="إلغاء التثبيت واستعادة الوضع التلقائي الشامل"
              >
                <RotateCcw size={13} className={isResetting ? 'animate-spin' : ''} />
                <span>إلغاء التثبيت (Auto)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Combine Bar */}
      <div className="cyber-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <Layers size={20} className="text-cyan-400 shrink-0" />
          <div>
            <span className="font-bold text-gray-100">الدمج السريع المباشر بالأرقام (Combine Bands):</span>
            <p className="text-[11px] text-gray-400 mt-0.5">
              اكتب أرقام الترددات مفصولة بـ (+) مثل <code className="text-amber-300 font-mono font-bold" dir="ltr">1+3</code> أو <code className="text-amber-300 font-mono font-bold" dir="ltr">3+28</code> أو <code className="text-amber-300 font-mono font-bold" dir="ltr">1+3+28</code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-1 max-w-sm">
          <input
            type="text"
            value={combineInput}
            onChange={e => setCombineInput(e.target.value)}
            placeholder="مثال: 1+3+28"
            dir="ltr"
            className="flex-1 bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2 text-cyan-300 font-mono font-black text-center text-xs focus:outline-none focus:border-cyan-500"
            onKeyDown={e => e.key === 'Enter' && handleCombineInput()}
          />
          <button
            onClick={() => handleCombineInput()}
            className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white font-bold rounded-xl text-xs transition-all shadow shrink-0 active:scale-95"
          >
            توليد التوليفة
          </button>
        </div>
      </div>

      {/* Current Band Status */}
      <div className="cyber-card p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex gap-4 flex-wrap items-center">
          <div>
            <span className="text-gray-400">التردد النشط حالياً: </span>
            <span className="font-mono font-black text-emerald-400 text-sm mr-1">
              {decodeLteBand(currentLteBand)}
            </span>
          </div>
          <div className="border-r border-slate-700 pr-4">
            <span className="text-gray-400">كود LTEBand: </span>
            <span className="font-mono font-bold text-cyan-400" dir="ltr">0x{currentLteBand || '0'}</span>
          </div>
          {supportedBands.length > 0 && (
            <div className="border-r border-slate-700 pr-4">
              <span className="text-gray-400">ترددات الراوتر المدعومة: </span>
              <span className="font-mono font-bold text-gray-300">
                {supportedBands.join(', ')}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={refreshCurrentBands}
            disabled={isCheckingCurrent}
            className="px-3 py-2 bg-[#0b1324] hover:bg-[#1e293b] border border-slate-700 text-cyan-300 rounded-xl font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50"
            title="تحديث التردد الفعلي المقروء من الراوتر"
          >
            <RefreshCw size={13} className={isCheckingCurrent ? 'animate-spin' : ''} />
            <span>فحص التردد الحالي</span>
          </button>
          <button
            onClick={resetBands}
            disabled={isResetting || isApplying}
            className="px-3.5 py-2 bg-[#0b1324] hover:bg-[#1e293b] border border-slate-700 text-amber-300 rounded-xl font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            <RotateCcw size={13} className={isResetting ? 'animate-spin' : ''} />
            <span>ضبط تلقائي شامل (AUTO)</span>
          </button>
        </div>
      </div>

      {/* Network Mode & 5G Option Selector */}
      <div className="cyber-card p-4 text-xs">
        <div className="font-bold text-gray-200 mb-3 flex items-center gap-2">
          <Zap size={16} className="text-amber-400" />
          <span>اختر نمط الشبكة لتطبيق الترددات (Network Mode):</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            { id: '03', label: '4G LTE فقط (موصى به للدمج)', desc: 'أفضل استقرار وسرعة لدمج 4G+' },
            { id: '00_NSA', label: '4G + 5G NSA (هجين)', desc: 'دمج 4G مع برج 5G النشط' },
            { id: '00_SA', label: '5G SA فقط (مستقل)', desc: 'شبكة 5G المستقلة فقط' },
            { id: '00_DUAL', label: '5G SA + NSA (ثنائي)', desc: 'دعم جميع شبكات 5G' },
          ].map(opt => (
            <button
              key={opt.id}
              onClick={() => setNetModeType(opt.id as any)}
              className={`p-3 rounded-xl border text-right transition-all ${
                netModeType === opt.id
                  ? 'bg-cyan-950/80 border-cyan-400 text-white shadow-cyan-950/50 shadow-md'
                  : 'bg-[#0b1324] border-slate-700 text-gray-400 hover:bg-[#1e293b]'
              }`}
            >
              <div className="font-bold text-cyan-200 text-xs">{opt.label}</div>
              <div className="text-[10px] text-gray-400 mt-1">{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Smart Carrier Aggregation Primary Carrier Selector */}
      {selectedBands.length > 1 && (
        <div className="bg-gradient-to-r from-emerald-950/60 to-cyan-950/60 border border-emerald-500/40 rounded-2xl p-4 text-xs shadow-lg animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Cpu size={20} className="text-emerald-400 shrink-0" />
              <div>
                <span className="font-bold text-emerald-300">التردد الأساسي للدمج (Primary Component Carrier - PCC):</span>
                <p className="text-[11px] text-gray-300 mt-0.5">
                  تحديد التردد الرئيسي يضمن تثبيت الراوتر على أعلى قناة سرعة أولاً، ثم تفعيل القنوات الثانوية تلقائياً.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-gray-300 font-bold">الأساسي:</span>
              <select
                value={primaryBand}
                onChange={e => setPrimaryBand(e.target.value)}
                className="bg-[#0b1324] border border-emerald-500/60 rounded-xl px-3 py-1.5 text-xs text-emerald-300 font-bold font-mono focus:outline-none"
              >
                <option value="auto">تلقائي (اختيار الراوتر)</option>
                {selectedBands.map(hex => {
                  const clean = hex.replace(/^0x/i, '').toUpperCase();
                  const item = LTE_BANDS.find(b => b.hexValue.toUpperCase() === clean);
                  const bandNum = item ? item.id.replace(/[^\d]/g, '') : clean;
                  return (
                    <option key={hex} value={bandNum}>
                      {item ? `${item.name} (${item.frequency})` : `Band ${bandNum}`}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Popular Presets */}
      <div className="cyber-card p-4 space-y-3">
        <h3 className="text-xs font-bold text-gray-300 flex items-center justify-between">
          <span>أشهر توليفات الدمج السريعة المعتمدة للمنطقة العربية (Presets):</span>
          <span className="text-[10px] text-cyan-400 font-mono">1-Click Fast Configuration</span>
        </h3>

        {/* Saudi Arabia Presets */}
        <div>
          <div className="text-[11px] font-bold text-teal-400 mb-1.5 flex items-center gap-1.5">
            <span>🇸🇦 المملكة العربية السعودية (STC / Mobily / Zain):</span>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              onClick={() => applyPreset(['4', '8000000'], 'STC ثنائي (B3+B28)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-cyan-800/80 rounded-xl text-cyan-300 font-bold transition-colors"
            >
              STC: B3 + B28 (1800 + 700)
            </button>
            <button
              onClick={() => applyPreset(['1', '4', '8000000'], 'STC ثلاثي (B1+B3+B28)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-cyan-800/80 rounded-xl text-cyan-300 font-bold transition-colors"
            >
              STC: ثلاثي (B1+B3+B28)
            </button>
            <button
              onClick={() => applyPreset(['4', '40'], 'Mobily (B3+B7)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-cyan-800/80 rounded-xl text-cyan-300 font-bold transition-colors"
            >
              Mobily: B3 + B7 (1800 + 2600)
            </button>
            <button
              onClick={() => applyPreset(['1', '4', '40'], 'Mobily ثلاثي (B1+B3+B7)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-cyan-800/80 rounded-xl text-cyan-300 font-bold transition-colors"
            >
              Mobily: ثلاثي (B1+B3+B7)
            </button>
            <button
              onClick={() => applyPreset(['4', '80'], 'Zain (B3+B8)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-cyan-800/80 rounded-xl text-cyan-300 font-bold transition-colors"
            >
              Zain: B3 + B8 (1800 + 900)
            </button>
            <button
              onClick={() => applyPreset(['8000000000'], 'STC 4G TDD (B40)', '40')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-cyan-800/80 rounded-xl text-amber-300 font-bold transition-colors"
            >
              TDD: B40 (2300 MHz)
            </button>
          </div>
        </div>

        {/* Iraq Presets */}
        <div className="pt-2 border-t border-slate-800">
          <div className="text-[11px] font-bold text-amber-400 mb-1.5 flex items-center gap-1.5">
            <span>🇮🇶 العراق (زين العراق / آسياسيل / كورك):</span>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              onClick={() => applyPreset(['1', '4'], 'زين العراق (Zain IQ B1+B3)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-amber-800/80 rounded-xl text-amber-300 font-bold transition-colors"
            >
              Zain IQ: B1 + B3 (2100 + 1800)
            </button>
            <button
              onClick={() => applyPreset(['4', '40'], 'آسياسيل (Asiacell B3+B7)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-amber-800/80 rounded-xl text-amber-300 font-bold transition-colors"
            >
              Asiacell: B3 + B7 (1800 + 2600)
            </button>
            <button
              onClick={() => applyPreset(['4'], 'كورك تليكوم (Korek B3)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-amber-800/80 rounded-xl text-amber-300 font-bold transition-colors"
            >
              Korek: B3 (1800 MHz)
            </button>
          </div>
        </div>

        {/* Egypt & Gulf Presets */}
        <div className="pt-2 border-t border-slate-800">
          <div className="text-[11px] font-bold text-cyan-400 mb-1.5 flex items-center gap-1.5">
            <span>🇪🇬 مصر ودول الخليج 🇰🇼 🇦🇪 🇶🇦:</span>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              onClick={() => applyPreset(['1', '4'], 'Vodafone / Orange / Etisalat EG (B1+B3)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-cyan-800/80 rounded-xl text-cyan-300 font-bold transition-colors"
            >
              مصر: B1 + B3 (فودافون/أورانج/اتصالات)
            </button>
            <button
              onClick={() => applyPreset(['1', '4', '80000'], 'WE / Vodafone EG (B1+B3+B20)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-cyan-800/80 rounded-xl text-cyan-300 font-bold transition-colors"
            >
              مصر ثلاثي: B1 + B3 + B20
            </button>
            <button
              onClick={() => applyPreset(['1', '4', '40'], 'الخليج ثلاثي (B1+B3+B7)', '3')}
              className="px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-cyan-800/80 rounded-xl text-cyan-300 font-bold transition-colors"
            >
              الكويت والإمارات: B1 + B3 + B7
            </button>
          </div>
        </div>
      </div>

      {/* Hex Calculator Bar */}
      <div className="cyber-card p-4">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <input
              readOnly
              value={calcDisplay ? `0x${calcDisplay}` : '0x0'}
              dir="ltr"
              className="w-full bg-[#0b1324] text-cyan-400 font-mono text-xl font-black px-4 py-3 rounded-xl border border-slate-700 outline-none"
              placeholder="0x0"
            />
            <span className="absolute left-3 top-3.5 text-xs text-gray-500 font-mono">LTEBand HEX</span>
          </div>

          <button
            onClick={copyCode}
            className="flex items-center gap-1.5 px-4 py-3 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-gray-200 text-xs font-bold transition-colors"
            title="نسخ الكود"
          >
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            <span>{copied ? 'تم النسخ' : 'نسخ الكود'}</span>
          </button>

          <button
            onClick={() => setSelectedBands([])}
            className="px-4 py-3 bg-rose-950/60 hover:bg-rose-900 border border-rose-500/40 rounded-xl text-rose-300 text-xs font-bold transition-colors"
          >
            تفريغ
          </button>
        </div>

        {/* Selected Bands Badges */}
        <div className="mt-3.5 flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-gray-400">الترددات المختارة ({selectedBands.length}):</span>
          {selectedBands.map(hex => {
            const clean = hex.replace(/^0x/i, '').toUpperCase();
            const b = LTE_BANDS.find(item => item.hexValue.toUpperCase() === clean);
            const isPrimary = b && b.id.replace(/[^\d]/g, '') === primaryBand;
            return (
              <span
                key={hex}
                onClick={() => toggleBand(hex)}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer transition-colors border flex items-center gap-1.5 ${
                  isPrimary
                    ? 'bg-emerald-950 border-emerald-500 text-emerald-300 shadow'
                    : 'bg-cyan-950 border-cyan-700 text-cyan-300 hover:bg-rose-950 hover:border-rose-600'
                }`}
                title={isPrimary ? 'التردد الأساسي (PCC)' : 'اضغط للحذف'}
              >
                <span>{b ? b.name : `0x${hex}`}</span>
                {isPrimary && (
                  <span className="text-[9px] bg-emerald-500 text-black px-1 rounded font-black">
                    PCC
                  </span>
                )}
                <span className="opacity-60 text-xs">✕</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* FDD Bands Grid */}
      <div className="cyber-card p-5">
        <h3 className="text-xs font-bold text-teal-400 mb-3 bg-teal-950/60 border border-teal-800/60 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <span>ترددات الجيل الرابع - FDD (الأكثر استخداماً)</span>
          <span className="text-[10px] text-gray-400 font-mono">Frequency Division Duplex</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
          {fddBands.map(band => {
            const clean = band.hexValue.toUpperCase();
            const active = selectedBands.some(h => h.replace(/^0x/i, '').toUpperCase() === clean);
            const isHardwareSupported = supportedBands.length === 0 || supportedBands.includes(band.id);
            return (
              <button
                key={band.id}
                onClick={() => toggleBand(band.hexValue)}
                className={`p-2.5 rounded-xl text-xs font-bold transition-all border text-center relative ${
                  active
                    ? 'bg-cyan-600 border-cyan-400 text-white shadow-lg shadow-cyan-900/60 scale-[1.02]'
                    : isHardwareSupported
                    ? 'bg-[#0b1324] border-slate-700 text-gray-300 hover:bg-[#1e293b] hover:text-white'
                    : 'bg-[#070c18] border-slate-800 text-gray-600'
                }`}
              >
                <div className="text-sm font-black flex items-center justify-center gap-1">
                  {band.id}
                  {isHardwareSupported && supportedBands.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="مدعوم في راوترك" />
                  )}
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">{band.frequency}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* TDD Bands Grid */}
      <div className="cyber-card p-5">
        <h3 className="text-xs font-bold text-amber-400 mb-3 bg-amber-950/60 border border-amber-800/60 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <span>ترددات الجيل الرابع - TDD</span>
          <span className="text-[10px] text-gray-400 font-mono">Time Division Duplex</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
          {tddBands.map(band => {
            const clean = band.hexValue.toUpperCase();
            const active = selectedBands.some(h => h.replace(/^0x/i, '').toUpperCase() === clean);
            const isHardwareSupported = supportedBands.length === 0 || supportedBands.includes(band.id);
            return (
              <button
                key={band.id}
                onClick={() => toggleBand(band.hexValue)}
                className={`p-2.5 rounded-xl text-xs font-bold transition-all border text-center relative ${
                  active
                    ? 'bg-amber-600 border-amber-400 text-white shadow-lg shadow-amber-900/60 scale-[1.02]'
                    : isHardwareSupported
                    ? 'bg-[#0b1324] border-slate-700 text-gray-300 hover:bg-[#1e293b] hover:text-white'
                    : 'bg-[#070c18] border-slate-800 text-gray-600'
                }`}
              >
                <div className="text-sm font-black flex items-center justify-center gap-1">
                  {band.id}
                  {isHardwareSupported && supportedBands.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="مدعوم في راوترك" />
                  )}
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">{band.frequency}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5G NR Bands Grid */}
      <div className="cyber-card p-5">
        <h3 className="text-xs font-bold text-purple-400 mb-3 bg-purple-950/60 border border-purple-800/60 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <span>ترددات الجيل الخامس - 5G NR (راوترات 5G CPE Pro / H112 / H122)</span>
          <span className="text-[10px] text-gray-400 font-mono">New Radio Sub-6 / C-Band</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {nrBands.map(band => {
            const clean = band.hexValue.toUpperCase();
            const active = selectedBands.some(h => h.replace(/^0x/i, '').toUpperCase() === clean);
            return (
              <button
                key={band.id}
                onClick={() => toggleBand(band.hexValue)}
                className={`p-2.5 rounded-xl text-xs font-bold transition-all border text-center ${
                  active
                    ? 'bg-purple-700 border-purple-400 text-white shadow-lg shadow-purple-950 scale-[1.02]'
                    : 'bg-[#0b1324] border-slate-700 text-gray-300 hover:bg-[#1e293b]'
                }`}
              >
                <div className="text-sm font-black">{band.id}</div>
                <div className="text-[10px] opacity-80 mt-0.5">{band.frequency}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3 flex-wrap pb-6">
        <button
          onClick={applyBands}
          disabled={isApplying || isResetting}
          className={`flex-1 min-w-[240px] py-4 text-white font-extrabold rounded-xl transition-all shadow-xl text-sm flex items-center justify-center gap-2.5 active:scale-[0.99] ${
            isApplying
              ? 'bg-cyan-800/80 cursor-wait opacity-90'
              : 'bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 shadow-cyan-900/40'
          }`}
        >
          {isApplying ? (
            <>
              <RefreshCw size={20} className="animate-spin text-cyan-300" />
              <span>{applyingStep || 'جاري إرسال وتطبيق الترددات على الراوتر...'}</span>
            </>
          ) : (
            <>
              <ShieldCheck size={20} />
              <span>تطبيق وتثبيت الترددات (تفعيل الدمج المزدوج/الثلاثي)</span>
            </>
          )}
        </button>

        <button
          onClick={resetBands}
          disabled={isApplying || isResetting}
          className="px-6 py-4 bg-[#1e293b] hover:bg-[#334155] text-gray-200 font-bold rounded-xl transition-colors text-sm disabled:opacity-50 flex items-center gap-2"
        >
          <RotateCcw size={16} className={isResetting ? 'animate-spin' : ''} />
          <span>إعادة ضبط تلقائي (Auto)</span>
        </button>
      </div>
    </div>
  );
}
