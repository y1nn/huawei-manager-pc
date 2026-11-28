import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Radio,
  RefreshCw,
  Copy,
  Check,
  Layers,
  Zap,
  ShieldCheck,
  RotateCcw,
  X,
  Info,
  Loader2,
  Filter,
} from 'lucide-react';
import AuthGate from '../components/AuthGate';
import {
  getActiveRouterClient,
  toast,
  useConnection,
  useTelemetrySlice,
} from '../core/state/appStore';
import { pollingCoordinator, usePollingScopes } from '../core/state/PollingCoordinator';
import {
  LTE_BANDS,
  combineBandHexes,
  decodeLteBand,
  extractBandsFromHex,
  isAutoLteBandHex,
} from '../utils/bandInfo';
import { safeCopyText } from '../utils/safeCopy';

type NetModeOption = '03' | '00_AUTO' | '00_NSA' | '00_SA' | '00_DUAL';

interface LockedBandProfile {
  isLocked: boolean;
  selectedBands: string[];
  primaryBandHex: string; // 'auto' or band hexValue
  netModeType: NetModeOption;
  hexValue: string;
  decodedBands: string;
  lockedAt: string;
}

function getProfileStorageKey(mode: string, host: string): string {
  return `hmanager_locked_bands_v2:${mode}:${host}`;
}

function readScopedProfile(mode: string, host: string): LockedBandProfile | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getProfileStorageKey(mode, host));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LockedBandProfile;
    if (parsed && Array.isArray(parsed.selectedBands) && typeof parsed.hexValue === 'string') {
      return parsed;
    }
  } catch {
    // Ignore malformed storage
  }
  return null;
}

function saveScopedProfile(mode: string, host: string, profile: LockedBandProfile | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const key = getProfileStorageKey(mode, host);
    if (profile) {
      localStorage.setItem(key, JSON.stringify(profile));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore quota errors
  }
}

function abortableWait(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(new Error('ABORTED'));
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('ABORTED'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export default function BandLocking() {
  usePollingScopes(['signal'], 3500);

  const { mode, phase, routerHost, capabilities } = useConnection();
  const signal = useTelemetrySlice((s) => s.signal);

  const [lockedProfile, setLockedProfile] = useState<LockedBandProfile | null>(() =>
    readScopedProfile(mode, routerHost)
  );
  const [selectedBands, setSelectedBands] = useState<string[]>(() => {
    const p = readScopedProfile(mode, routerHost);
    return p?.selectedBands ?? [];
  });
  const [primaryBandHex, setPrimaryBandHex] = useState<string>(() => {
    const p = readScopedProfile(mode, routerHost);
    return p?.primaryBandHex ?? 'auto';
  });
  const [netModeType, setNetModeType] = useState<NetModeOption>(() => {
    const p = readScopedProfile(mode, routerHost);
    return p?.netModeType ?? '03';
  });

  const [currentLteBandHex, setCurrentLteBandHex] = useState<string>('');
  const [currentNetModeCode, setCurrentNetModeCode] = useState<string>('');
  const [supported4gHex, setSupported4gHex] = useState<string>('');
  const [supportedBandIds, setSupportedBandIds] = useState<string[]>([]);
  const [onlyShowSupported, setOnlyShowSupported] = useState<boolean>(true);

  const [isLoadingBands, setIsLoadingBands] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [applyingStep, setApplyingStep] = useState('');
  const [copiedHex, setCopiedHex] = useState(false);

  const applyAbortRef = useRef<AbortController | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      applyAbortRef.current?.abort();
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  // Reload scoped profile when mode or routerHost changes (strict Demo vs Live isolation)
  useEffect(() => {
    const scoped = readScopedProfile(mode, routerHost);
    setLockedProfile(scoped);
    setSelectedBands(scoped?.selectedBands ?? []);
    setPrimaryBandHex(scoped?.primaryBandHex ?? 'auto');
    setNetModeType(scoped?.netModeType ?? '03');
    setCurrentLteBandHex('');
    setCurrentNetModeCode('');
    setSupportedBandIds([]);
    setSupported4gHex('');
  }, [mode, routerHost]);

  const effectiveSupportedHex =
    supported4gHex || capabilities?.supported4gHex || '7FFFFFFFFFFFFFFF';

  // Fetch current net-mode + supported bands ONCE on mount / host / mode / auth ready (ZERO selectedBands.length dep!)
  const fetchRouterBandState = useCallback(
    async (syncSelectionIfEmpty: boolean) => {
      if (phase !== 'AUTHENTICATED' && phase !== 'DEMO') return;
      setIsLoadingBands(true);
      try {
        const client = getActiveRouterClient();
        const [netModeRes, supportedRes] = await Promise.all([
          client.getNetMode(),
          client.getSupportedBands().catch(() => null),
        ]);

        if (!isMountedRef.current) return;

        const hwHex =
          supportedRes?.supported4gHex || capabilities?.supported4gHex || '7FFFFFFFFFFFFFFF';

        if (supportedRes) {
          setSupported4gHex(supportedRes.supported4gHex || '');
          const ids =
            supportedRes.supported4gBands && supportedRes.supported4gBands.length > 0
              ? supportedRes.supported4gBands
              : extractBandsFromHex(supportedRes.supported4gHex || '').map((hx) => {
                  const found = LTE_BANDS.find(
                    (b) => b.hexValue.toUpperCase() === hx.toUpperCase()
                  );
                  return found ? found.id : hx;
                });
          setSupportedBandIds(ids);
        }

        if (netModeRes) {
          setCurrentNetModeCode(netModeRes.networkMode || '');
          setCurrentLteBandHex(netModeRes.lteBand || '');

          if (syncSelectionIfEmpty) {
            const scoped = readScopedProfile(mode, routerHost);
            if (!scoped && netModeRes.lteBand && !isAutoLteBandHex(netModeRes.lteBand, hwHex)) {
              const extracted = extractBandsFromHex(netModeRes.lteBand, hwHex);
              if (extracted.length > 0) {
                setSelectedBands(extracted);
              }
            }
          }
        }
      } catch (err) {
        if (isMountedRef.current) {
          toast.error(
            'تعذر قراءة الترددات الحالية',
            err instanceof Error ? err.message : 'تحقق من الاتصال بالراوتر.'
          );
        }
      } finally {
        if (isMountedRef.current) {
          setIsLoadingBands(false);
        }
      }
    },
    [phase, mode, routerHost, capabilities?.supported4gHex]
  );

  useEffect(() => {
    if (phase === 'AUTHENTICATED' || phase === 'DEMO') {
      void fetchRouterBandState(true);
    }
  }, [phase, mode, routerHost, fetchRouterBandState]);

  const supportedSet = useMemo(() => {
    const set = new Set<string>();
    for (const entry of supportedBandIds) {
      const upper = entry.trim().toUpperCase();
      set.add(upper);
      const numOnly = upper.replace(/^B/, '');
      if (numOnly) set.add(`B${numOnly}`);
    }
    // Also derive directly from hardware supported4gHex if supportedBandIds is empty
    if (set.size === 0 && effectiveSupportedHex && !isAutoLteBandHex(effectiveSupportedHex)) {
      for (const hx of extractBandsFromHex(effectiveSupportedHex)) {
        const b = LTE_BANDS.find((item) => item.hexValue.toUpperCase() === hx.toUpperCase());
        if (b) set.add(b.id.toUpperCase());
      }
    }
    return set;
  }, [supportedBandIds, effectiveSupportedHex]);

  const hasHardwareList = supportedSet.size > 0;

  const visibleFddBands = useMemo(() => {
    const allFdd = LTE_BANDS.filter((b) => b.type === 'FDD');
    if (onlyShowSupported && hasHardwareList) {
      const filtered = allFdd.filter((b) => supportedSet.has(b.id.toUpperCase()));
      return filtered.length > 0 ? filtered : allFdd;
    }
    return allFdd;
  }, [onlyShowSupported, hasHardwareList, supportedSet]);

  const visibleTddBands = useMemo(() => {
    const allTdd = LTE_BANDS.filter((b) => b.type === 'TDD');
    if (onlyShowSupported && hasHardwareList) {
      const filtered = allTdd.filter((b) => supportedSet.has(b.id.toUpperCase()));
      return filtered.length > 0 ? filtered : allTdd;
    }
    return allTdd;
  }, [onlyShowSupported, hasHardwareList, supportedSet]);

  const toggleBand = (hexVal: string) => {
    const norm = hexVal.trim().toUpperCase();
    setSelectedBands((prev) => {
      const exists = prev.includes(norm);
      const next = exists ? prev.filter((h) => h !== norm) : [...prev, norm];
      if (exists && primaryBandHex === norm) {
        setPrimaryBandHex('auto');
      }
      return next;
    });
  };

  const combinedHex = useMemo(() => {
    if (selectedBands.length === 0) return '0';
    return combineBandHexes(selectedBands, effectiveSupportedHex);
  }, [selectedBands, effectiveSupportedHex]);

  const selectedBandItems = useMemo(
    () =>
      selectedBands
        .map((hx) => LTE_BANDS.find((b) => b.hexValue.toUpperCase() === hx.toUpperCase()))
        .filter((b): b is (typeof LTE_BANDS)[number] => Boolean(b)),
    [selectedBands]
  );

  const handleCancelApply = () => {
    applyAbortRef.current?.abort();
  };

  const handleApplyBands = async () => {
    if (selectedBands.length === 0 || combinedHex === '0') {
      toast.warning('لم تختر أي تردد', 'يرجى تحديد تردد واحد على الأقل قبل التثبيت.');
      return;
    }

    let modeCode = '03';
    let netOption: string | undefined;
    if (netModeType === '00_AUTO') {
      modeCode = '00';
    } else if (capabilities?.supports5G) {
      if (netModeType === '00_NSA') {
        modeCode = '00';
        netOption = '0';
      } else if (netModeType === '00_SA') {
        modeCode = '00';
        netOption = '1';
      } else if (netModeType === '00_DUAL') {
        modeCode = '00';
        netOption = '2';
      }
    }

    const controller = new AbortController();
    applyAbortRef.current = controller;
    setIsApplying(true);

    const client = getActiveRouterClient();
    const useTwoStageCa =
      selectedBands.length > 1 &&
      primaryBandHex !== 'auto' &&
      selectedBands.includes(primaryBandHex);

    try {
      if (useTwoStageCa) {
        const pccBand = LTE_BANDS.find(
          (b) => b.hexValue.toUpperCase() === primaryBandHex.toUpperCase()
        );
        setApplyingStep(
          `المرحلة 1/2: تثبيت التردد الأساسي (${pccBand?.id || primaryBandHex})...`
        );
        const stage1Ok = await client.setNetMode(modeCode, '3FFFFFFF', primaryBandHex, netOption);
        if (controller.signal.aborted) {
          toast.info('تم إلغاء عملية الدمج', 'توقفت العملية بناءً على طلبك.');
          return;
        }
        if (!stage1Ok) {
          toast.error('فشل تثبيت التردد الأساسي (المرحلة 1)', 'تحقق من دعم الراوتر للتردد.');
          return;
        }

        setApplyingStep('المرحلة 1/2: انتظار استقرار التردد الأساسي (1.8 ثانية)...');
        await abortableWait(1800, controller.signal);

        setApplyingStep(`المرحلة 2/2: تطبيق دمج الترددات الكامل (0x${combinedHex})...`);
      } else {
        setApplyingStep(`جاري تطبيق الترددات المختارة (0x${combinedHex})...`);
      }

      const finalOk = await client.setNetMode(modeCode, '3FFFFFFF', combinedHex, netOption);
      if (controller.signal.aborted || !isMountedRef.current) return;

      if (!finalOk) {
        toast.error(
          'فشل تطبيق الترددات',
          'رفض الراوتر قناع الترددات. تأكد من اختيار ترددات مدعومة من الهاردوير.'
        );
        return;
      }

      const decoded = decodeLteBand(combinedHex, effectiveSupportedHex);
      const profile: LockedBandProfile = {
        isLocked: true,
        selectedBands: [...selectedBands],
        primaryBandHex,
        netModeType,
        hexValue: combinedHex,
        decodedBands: decoded,
        lockedAt: new Date().toLocaleTimeString('ar-IQ', { hour12: false }),
      };

      setLockedProfile(profile);
      saveScopedProfile(mode, routerHost, profile);
      setCurrentLteBandHex(combinedHex);
      setCurrentNetModeCode(modeCode);

      toast.success('تم تثبيت الترددات بنجاح', `${decoded} (0x${combinedHex})`);

      // Confirm actual landed band from router after 2 seconds
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          void fetchRouterBandState(false);
          pollingCoordinator.triggerNow();
        }
      }, 2000);
    } catch (err) {
      if (err instanceof Error && err.message === 'ABORTED') {
        toast.info('تم إلغاء عملية التثبيت', 'تم إيقاف الدمج قبل المرحلة الثانية.');
      } else if (isMountedRef.current) {
        toast.error(
          'خطأ أثناء تثبيت الترددات',
          err instanceof Error ? err.message : 'تعذر الاتصال بالراوتر.'
        );
      }
    } finally {
      if (applyAbortRef.current === controller) {
        applyAbortRef.current = null;
      }
      if (isMountedRef.current) {
        setIsApplying(false);
        setApplyingStep('');
      }
    }
  };

  const handleResetToAuto = async () => {
    if (isResetting || isApplying) return;
    setIsResetting(true);
    try {
      const autoHex = effectiveSupportedHex || '7FFFFFFFFFFFFFFF';
      const ok = await getActiveRouterClient().setNetMode('00', '3FFFFFFF', autoHex);
      if (!isMountedRef.current) return;

      if (ok) {
        setSelectedBands([]);
        setPrimaryBandHex('auto');
        setLockedProfile(null);
        saveScopedProfile(mode, routerHost, null);
        setCurrentLteBandHex(autoHex);
        setCurrentNetModeCode('00');
        toast.success('تمت الاستعادة للوضع التلقائي', 'تم فتح جميع ترددات الراوتر المدعومة.');
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) {
            void fetchRouterBandState(false);
            pollingCoordinator.triggerNow();
          }
        }, 2000);
      } else {
        toast.error('فشل استعادة الوضع التلقائي', 'تحقق من حالة الجلسة والاتصال بالراوتر.');
      }
    } catch (err) {
      toast.error(
        'خطأ أثناء إعادة الضبط',
        err instanceof Error ? err.message : 'تعذر التواصل مع الراوتر.'
      );
    } finally {
      if (isMountedRef.current) {
        setIsResetting(false);
      }
    }
  };

  const handleCopyHex = async () => {
    const val = combinedHex !== '0' ? combinedHex : currentLteBandHex;
    if (!val) return;
    const ok = await safeCopyText(val);
    if (ok) {
      setCopiedHex(true);
      toast.success('تم نسخ كود الترددات', `0x${val}`);
      setTimeout(() => setCopiedHex(false), 1800);
    }
  };

  const renderBandButton = (band: (typeof LTE_BANDS)[number]) => {
    const hexUpper = band.hexValue.toUpperCase();
    const isSelected = selectedBands.includes(hexUpper);
    const isHwSupported = hasHardwareList && supportedSet.has(band.id.toUpperCase());
    const isActiveLive = signal?.band && `B${signal.band}`.toUpperCase() === band.id.toUpperCase();

    return (
      <button
        key={band.id}
        type="button"
        disabled={isApplying || isResetting}
        onClick={() => toggleBand(hexUpper)}
        className={`p-3 rounded-xl border text-right transition-colors cursor-pointer disabled:opacity-50 relative ${
          isSelected
            ? 'bg-cyan-950/90 border-cyan-400/80 text-slate-50'
            : isHwSupported
              ? 'bg-[#0b1120] border-emerald-500/35 hover:border-cyan-500/60 text-slate-200'
              : 'bg-[#0b1120] border-slate-800 hover:border-slate-600 text-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-1 mb-1">
          <span dir="ltr" className="font-mono font-black text-sm text-cyan-300">
            {band.id}
          </span>
          <div className="flex items-center gap-1">
            {isActiveLive && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/40">
                نشط
              </span>
            )}
            {isHwSupported && !isActiveLive && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 border border-emerald-500/25">
                مدعوم
              </span>
            )}
          </div>
        </div>
        <div className="text-[11px] text-slate-400 truncate" dir="ltr">
          {band.frequency.split('(')[0].trim()}
        </div>
        <div className="text-[10px] font-mono text-slate-500 mt-0.5" dir="ltr">
          0x{hexUpper}
        </div>
      </button>
    );
  };

  const currentDecodedLabel = currentLteBandHex
    ? decodeLteBand(currentLteBandHex, effectiveSupportedHex)
    : '—';

  return (
    <AuthGate title="قفل ودمج الترددات (CA)">
      <div className="space-y-4 sm:space-y-5 animate-fade-in">
        {/* Current Active Band & Locked Profile Banner */}
        <section className="cyber-card p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-cyan-950 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                <Radio size={22} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-100">
                  الترددات المفعلة حالياً على الراوتر
                </h2>
                <p className="text-xs text-slate-400">
                  التردد المتصل الآن:{' '}
                  <strong dir="ltr" className="font-mono text-cyan-300">
                    {signal?.band ? `B${signal.band}` : '—'}
                  </strong>
                  {signal?.dlBandwidth ? ` (${signal.dlBandwidth})` : ''}
                  {' · '}قناع الراوتر:{' '}
                  <strong className="text-slate-200">{currentDecodedLabel}</strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchRouterBandState(false)}
                disabled={isLoadingBands || isApplying}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/70 text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={14} className={isLoadingBands ? 'animate-spin' : ''} />
                تحديث من الراوتر
              </button>
              <button
                type="button"
                onClick={() => void handleResetToAuto()}
                disabled={isResetting || isApplying}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-950/75 hover:bg-amber-900/75 border border-amber-500/45 text-xs font-bold text-amber-300 cursor-pointer disabled:opacity-50"
              >
                {isResetting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <RotateCcw size={14} />
                )}
                تلقائي شامل (Auto)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-[#0b1120] border border-slate-800">
              <span className="text-[10px] text-slate-400 block">وضع الشبكة</span>
              <span className="font-bold text-slate-100">
                {currentNetModeCode === '03'
                  ? '4G LTE فقط'
                  : currentNetModeCode === '02'
                    ? '3G فقط'
                    : currentNetModeCode === '00'
                      ? 'تلقائي (Auto)'
                      : currentNetModeCode || '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0b1120] border border-slate-800">
              <span className="text-[10px] text-slate-400 block">قناع LTE الحالي</span>
              <span dir="ltr" className="font-mono font-bold text-cyan-300 block text-left truncate">
                {currentLteBandHex ? `0x${currentLteBandHex}` : '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0b1120] border border-slate-800">
              <span className="text-[10px] text-slate-400 block">RSRP / SINR</span>
              <span dir="ltr" className="font-mono font-bold text-slate-100 block text-left tabular-nums">
                {signal?.rsrp ? `${signal.rsrp} dBm` : '—'} /{' '}
                {signal?.sinr !== undefined && Number.isFinite(signal.sinr)
                  ? `${signal.sinr} dB`
                  : '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0b1120] border border-slate-800">
              <span className="text-[10px] text-slate-400 block">الترددات المدعومة</span>
              <span className="font-bold text-emerald-300">
                {hasHardwareList ? `${supportedSet.size} تردد 4G` : 'كامل قائمة 4G'}
              </span>
            </div>
          </div>

          {lockedProfile?.isLocked && (
            <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-200">
                <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
                <span>
                  آخر تثبيت محفوظ لهذا الراوتر ({routerHost}):{' '}
                  <strong className="text-emerald-300">{lockedProfile.decodedBands}</strong>
                </span>
              </div>
              <span dir="ltr" className="font-mono text-[11px] text-emerald-400/80">
                {lockedProfile.lockedAt} · 0x{lockedProfile.hexValue}
              </span>
            </div>
          )}
        </section>

        {/* Active Apply Progress Banner with Cancel */}
        {isApplying && (
          <section className="p-4 rounded-2xl bg-cyan-950/75 border border-cyan-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Loader2 size={20} className="text-cyan-400 animate-spin shrink-0" />
              <div>
                <div className="text-xs font-bold text-cyan-200">جاري تطبيق الترددات على الراوتر</div>
                <div className="text-xs text-slate-200 mt-0.5">{applyingStep}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelApply}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              <X size={14} />
              إلغاء العملية
            </button>
          </section>
        )}

        {/* Network Mode + CA Primary Carrier + Apply Action */}
        <section className="cyber-card p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Network Mode Selector (5G shown ONLY when capabilities.supports5G === true) */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-200 block">
                نمط الشبكة عند التثبيت
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setNetModeType('03')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    netModeType === '03'
                      ? 'bg-cyan-950/90 border-cyan-500/60 text-cyan-300'
                      : 'bg-[#0b1120] border-slate-700/70 text-slate-300'
                  }`}
                >
                  4G LTE فقط
                </button>
                <button
                  type="button"
                  onClick={() => setNetModeType('00_AUTO')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    netModeType === '00_AUTO'
                      ? 'bg-cyan-950/90 border-cyan-500/60 text-cyan-300'
                      : 'bg-[#0b1120] border-slate-700/70 text-slate-300'
                  }`}
                >
                  تلقائي (Auto)
                </button>
                {capabilities?.supports5G && (
                  <>
                    <button
                      type="button"
                      onClick={() => setNetModeType('00_NSA')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        netModeType === '00_NSA'
                          ? 'bg-purple-950/90 border-purple-500/60 text-purple-300'
                          : 'bg-[#0b1120] border-slate-700/70 text-slate-300'
                      }`}
                    >
                      5G NSA
                    </button>
                    <button
                      type="button"
                      onClick={() => setNetModeType('00_SA')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        netModeType === '00_SA'
                          ? 'bg-purple-950/90 border-purple-500/60 text-purple-300'
                          : 'bg-[#0b1120] border-slate-700/70 text-slate-300'
                      }`}
                    >
                      5G SA
                    </button>
                    <button
                      type="button"
                      onClick={() => setNetModeType('00_DUAL')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        netModeType === '00_DUAL'
                          ? 'bg-purple-950/90 border-purple-500/60 text-purple-300'
                          : 'bg-[#0b1120] border-slate-700/70 text-slate-300'
                      }`}
                    >
                      5G/4G Dual
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Smart Two-Stage CA Primary Band Selector */}
            <div className="space-y-2">
              <label
                htmlFor="pcc-select"
                className="text-xs font-bold text-slate-200 flex items-center gap-1.5"
              >
                <Layers size={14} className="text-cyan-400" />
                التردد الأساسي للدمج (Primary PCC)
              </label>
              <select
                id="pcc-select"
                value={primaryBandHex}
                disabled={selectedBandItems.length < 2 || isApplying}
                onChange={(e) => setPrimaryBandHex(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0b1120] border border-slate-700/80 text-xs font-bold text-slate-100 focus:border-cyan-500 focus:outline-none disabled:opacity-50"
              >
                <option value="auto">تلقائي (تطبيق مباشر بمرحلة واحدة)</option>
                {selectedBandItems.map((b) => (
                  <option key={b.id} value={b.hexValue.toUpperCase()}>
                    تثبيت {b.name} أولاً ثم الدمج (مرحلتين)
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500">
                اختر ترددين فأكثر لتفعيل الدمج الذكي بمرحلتين (PCC ثم CA).
              </p>
            </div>

            {/* Combined Hex Summary & Apply Button */}
            <div className="flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs bg-[#0b1120] border border-slate-800 rounded-xl px-3 py-2">
                <span className="text-slate-400">
                  المحدد ({selectedBands.length}):
                </span>
                <div className="flex items-center gap-2">
                  <span dir="ltr" className="font-mono font-bold text-cyan-300">
                    0x{combinedHex}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyHex()}
                    aria-label="نسخ الكود"
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    {copiedHex ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleApplyBands()}
                disabled={selectedBands.length === 0 || isApplying || isResetting}
                className="w-full py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isApplying ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Zap size={15} />
                )}
                <span>تثبيت الترددات المختارة</span>
              </button>
            </div>
          </div>
        </section>

        {/* Filter Bar for Hardware-Supported Bands */}
        {hasHardwareList && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Info size={14} className="text-cyan-400 shrink-0" />
              <span>تم اكتشاف ترددات 4G المدعومة من هاردوير الراوتر وتمييزها باللون الأخضر.</span>
            </div>
            <button
              type="button"
              onClick={() => setOnlyShowSupported((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#131c2e] border border-slate-700/70 text-xs font-bold text-slate-200 hover:border-cyan-500/50 transition-colors cursor-pointer"
            >
              <Filter size={13} className="text-cyan-400" />
              {onlyShowSupported ? 'عرض جميع ترددات 4G LTE' : 'عرض ترددات الراوتر فقط'}
            </button>
          </div>
        )}

        {/* 4G FDD Bands Grid */}
        <section className="cyber-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-100">
              ترددات 4G LTE — FDD (متناظر: تغطية وثبات عالي)
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              {visibleFddBands.length} تردد
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {visibleFddBands.map(renderBandButton)}
          </div>
        </section>

        {/* 4G TDD Bands Grid */}
        <section className="cyber-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-100">
              ترددات 4G LTE — TDD (سعة وسرعة تحميل عالية)
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              {visibleTddBands.length} تردد
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {visibleTddBands.map(renderBandButton)}
          </div>
        </section>
      </div>
    </AuthGate>
  );
}
