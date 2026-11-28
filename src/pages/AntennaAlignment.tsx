import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Volume2,
  VolumeX,
  Compass,
  Radio,
  Award,
  RotateCcw,
  Target,
  ExternalLink,
  Bookmark,
  Loader2,
  Check,
  AlertCircle,
  Play,
} from 'lucide-react';
import AuthGate from '../components/AuthGate';
import CircularGauge from '../components/CircularGauge';
import {
  getActiveRouterClient,
  toast,
  useConnection,
  useTelemetrySlice,
} from '../core/state/appStore';
import { pollingCoordinator, usePollingScopes } from '../core/state/PollingCoordinator';
import type { AntennaTypeCode } from '../api/types';
import { calcAntennaAlignmentScore, calcSignalQuality } from '../utils/signalCalc';
import { decodeEarfcn, decodeTowerCell } from '../utils/bandInfo';
import { ipHunterService, useIpHunter } from '../utils/ipHunterService';

const ANTENNA_MODES: Array<{ code: AntennaTypeCode; label: string; desc: string }> = [
  { code: 0, label: 'تلقائي (Auto)', desc: 'يختار الراوتر الهوائي تلقائياً' },
  { code: 1, label: 'داخلي (Internal)', desc: 'الهوائي المدمج داخل الراوتر' },
  { code: 2, label: 'خارجي (External)', desc: 'منافذ SMA الخلفية للهوائي الخارجي' },
];

export default function AntennaAlignment() {
  // Strictly non-overlapping polling via PollingCoordinator (NO unguarded setInterval!)
  usePollingScopes(['signal', 'antenna'], 900);

  const { capabilities } = useConnection();
  const signal = useTelemetrySlice((s) => s.signal);
  const antenna = useTelemetrySlice((s) => s.antenna);
  const plmn = useTelemetrySlice((s) => s.plmn);
  const hunter = useIpHunter();

  const [soundEnabled, setSoundEnabled] = useState(false);
  const [peakSinr, setPeakSinr] = useState<number | null>(null);
  const [peakRsrp, setPeakRsrp] = useState<number | null>(null);
  const [peakScore, setPeakScore] = useState<number>(0);
  const [newPeakFlash, setNewPeakFlash] = useState(false);

  const [selectedAntMode, setSelectedAntMode] = useState<AntennaTypeCode>(0);
  const [isSavingAntenna, setIsSavingAntenna] = useState(false);

  // Refs for clean peak tracking (zero React 19 state-updater mutation bug) & audio cleanup
  const peakSinrRef = useRef<number | null>(null);
  const peakRsrpRef = useRef<number | null>(null);
  const peakScoreRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeOscillatorsRef = useRef<Set<OscillatorNode>>(new Set());
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync selected antenna mode from live telemetry
  useEffect(() => {
    if (antenna && (antenna.type === 0 || antenna.type === 1 || antenna.type === 2)) {
      setSelectedAntMode(antenna.type);
    }
  }, [antenna]);

  // Cleanup AudioContext, active oscillators, and timers on unmount
  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      for (const osc of activeOscillatorsRef.current) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore already stopped oscillators
        }
      }
      activeOscillatorsRef.current.clear();

      if (audioCtxRef.current) {
        try {
          if (audioCtxRef.current.state !== 'closed') {
            void audioCtxRef.current.close();
          }
        } catch {
          // Ignore close error
        }
        audioCtxRef.current = null;
      }
    };
  }, []);

  const ensureAudioContextFromGesture = (): AudioContext | null => {
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  };

  const playTone = (frequency: number, durationSec: number, volume = 0.08, type: OscillatorType = 'sine') => {
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== 'running') return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, ctx.currentTime);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);

      activeOscillatorsRef.current.add(osc);
      osc.onended = () => {
        activeOscillatorsRef.current.delete(osc);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore
        }
      };

      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + durationSec + 0.01);
    } catch {
      // Ignore audio errors
    }
  };

  const handleToggleSound = () => {
    if (!soundEnabled) {
      // Strictly initialize/resume AudioContext inside user click handler (Android WebView compatible!)
      const ctx = ensureAudioContextFromGesture();
      if (!ctx) {
        toast.warning('الصوت غير مدعوم', 'تعذر تهيئة محرك الصوت في هذا المتصفح.');
        return;
      }
      setSoundEnabled(true);
      setTimeout(() => playTone(740, 0.12, 0.09, 'sine'), 20);
      toast.info('تم تفعيل التوجيه الصوتي', 'ترتفع حدة النغمة كلما تحسن نقاء الإشارة (SINR).');
    } else {
      setSoundEnabled(false);
    }
  };

  const handleTestTone = () => {
    const ctx = ensureAudioContextFromGesture();
    if (!ctx) {
      toast.warning('تعذر تشغيل الصوت', 'تحقق من مستوى الصوت في الجهاز.');
      return;
    }
    setTimeout(() => playTone(880, 0.18, 0.1, 'triangle'), 20);
  };

  const alignment = useMemo(
    () =>
      calcAntennaAlignmentScore(
        signal?.sinr,
        signal?.rsrp,
        signal?.rsrq,
        capabilities?.maxDlModulation ?? '64QAM'
      ),
    [signal?.sinr, signal?.rsrp, signal?.rsrq, capabilities?.maxDlModulation]
  );

  // Track peaks safely using refs & emit optional alignment beep on each fresh signal reading
  useEffect(() => {
    if (!signal) return;

    const sinrEval = calcSignalQuality('sinr', signal.sinr);
    const rsrpEval = calcSignalQuality('rsrp', signal.rsrp);
    let achievedNewPeak = false;

    if (sinrEval.valid) {
      if (peakSinrRef.current === null || signal.sinr > peakSinrRef.current) {
        if (peakSinrRef.current !== null) achievedNewPeak = true;
        peakSinrRef.current = signal.sinr;
        setPeakSinr(signal.sinr);
      }
    }

    if (rsrpEval.valid) {
      if (peakRsrpRef.current === null || signal.rsrp > peakRsrpRef.current) {
        if (peakRsrpRef.current !== null) achievedNewPeak = true;
        peakRsrpRef.current = signal.rsrp;
        setPeakRsrp(signal.rsrp);
      }
    }

    if (alignment.valid && alignment.score > peakScoreRef.current) {
      if (peakScoreRef.current > 0) achievedNewPeak = true;
      peakScoreRef.current = alignment.score;
      setPeakScore(alignment.score);
    }

    if (achievedNewPeak) {
      setNewPeakFlash(true);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      flashTimerRef.current = setTimeout(() => setNewPeakFlash(false), 1200);
      if (soundEnabled) {
        playTone(1046, 0.14, 0.1, 'triangle');
      }
    } else if (soundEnabled && sinrEval.valid) {
      const clampedSinr = Math.max(-10, Math.min(30, signal.sinr));
      const freq = 380 + ((clampedSinr + 10) / 40) * 840;
      playTone(freq, 0.1, 0.08, 'sine');
    }
  }, [signal, alignment.score, alignment.valid, soundEnabled]);

  const handleResetPeaks = () => {
    peakSinrRef.current = null;
    peakRsrpRef.current = null;
    peakScoreRef.current = 0;
    setPeakSinr(null);
    setPeakRsrp(null);
    setPeakScore(0);
    setNewPeakFlash(false);
    toast.info('تم تصفير القيم القياسية', 'ابدأ توجيه الهوائي لتسجيل ذروة جديدة.');
  };

  const handleSaveAntenna = async (modeCode: AntennaTypeCode) => {
    if (isSavingAntenna) return;
    setSelectedAntMode(modeCode);
    setIsSavingAntenna(true);
    try {
      const res = await getActiveRouterClient().setAntennaType(modeCode);
      if (res.ok) {
        const label = ANTENNA_MODES.find((m) => m.code === modeCode)?.label || String(modeCode);
        toast.success('تم تغيير منفذ الهوائي', `النمط النشط الآن: ${label}`);
        pollingCoordinator.triggerNow();
      } else {
        toast.error(
          'فشل تغيير منفذ الهوائي',
          res.error || 'قد لا يدعم هذا الموديل تبديل الهوائي برمجياً.'
        );
      }
    } catch (err) {
      toast.error(
        'خطأ أثناء ضبط الهوائي',
        err instanceof Error ? err.message : 'تعذر التواصل مع الراوتر.'
      );
    } finally {
      setIsSavingAntenna(false);
    }
  };

  const tower = useMemo(() => {
    if (!signal?.cellId) return null;
    return decodeTowerCell(
      signal.cellId,
      signal.pci,
      signal.tac,
      plmn?.numeric || signal.plmn,
      signal.networkType === '5G'
    );
  }, [signal?.cellId, signal?.pci, signal?.tac, signal?.plmn, signal?.networkType, plmn?.numeric]);

  const earfcnInfo = useMemo(
    () => (signal?.arfcn ? decodeEarfcn(signal.arfcn) : null),
    [signal?.arfcn]
  );

  const antennaSwitchSupported = capabilities?.supportsAntennaSwitch ?? true;

  return (
    <AuthGate title="توجيه الأنتينا">
      <div className="space-y-4 sm:space-y-5 animate-fade-in">
        {/* Composite Alignment Score & Audio Controls */}
        <section
          className={`cyber-card p-4 sm:p-5 border transition-colors ${
            newPeakFlash ? 'border-emerald-400/80' : ''
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div
                className="w-16 h-16 rounded-2xl border flex flex-col items-center justify-center shrink-0"
                style={{
                  borderColor: `${alignment.color}66`,
                  backgroundColor: `${alignment.color}18`,
                  color: alignment.color,
                }}
              >
                <span dir="ltr" className="text-2xl font-mono font-black leading-none tabular-nums">
                  {alignment.valid ? alignment.score : '—'}
                </span>
                <span className="text-[10px] font-bold opacity-80 mt-0.5">/ 100</span>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Compass size={16} className="text-cyan-400" />
                  <h2 className="text-base font-bold text-slate-100">
                    مؤشر دقة توجيه الهوائي (AAI)
                  </h2>
                  <span
                    className="text-xs font-bold px-2.5 py-0.5 rounded-full border"
                    style={{
                      color: alignment.color,
                      borderColor: `${alignment.color}55`,
                      backgroundColor: `${alignment.color}18`,
                    }}
                  >
                    {alignment.label}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                  {alignment.advice}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleSound}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  soundEnabled
                    ? 'bg-emerald-950/85 border-emerald-500/60 text-emerald-300'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600/70 text-slate-200'
                }`}
              >
                {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                <span>{soundEnabled ? 'الصوت: يعمل' : 'تفعيل التوجيه الصوتي'}</span>
              </button>

              <button
                type="button"
                onClick={handleTestTone}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0b1120] hover:bg-slate-800 border border-slate-700/70 text-xs font-bold text-slate-300 cursor-pointer"
              >
                <Play size={13} />
                اختبار الصوت
              </button>

              <button
                type="button"
                onClick={handleResetPeaks}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0b1120] hover:bg-slate-800 border border-slate-700/70 text-xs font-bold text-slate-300 cursor-pointer"
              >
                <RotateCcw size={13} />
                تصفير الذروة
              </button>
            </div>
          </div>

          {/* Peak Metrics Strip */}
          <div className="grid grid-cols-3 gap-2.5 mt-4 pt-4 border-t border-slate-800">
            <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Award size={12} className="text-emerald-400" />
                أعلى SINR مسجل
              </div>
              <div dir="ltr" className="text-lg font-mono font-black text-emerald-300 tabular-nums text-left mt-0.5">
                {peakSinr !== null ? `${peakSinr} dB` : '—'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Award size={12} className="text-cyan-400" />
                أقوى RSRP مسجل
              </div>
              <div dir="ltr" className="text-lg font-mono font-black text-cyan-300 tabular-nums text-left mt-0.5">
                {peakRsrp !== null ? `${peakRsrp} dBm` : '—'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Target size={12} className="text-amber-400" />
                أعلى مؤشر توجيه
              </div>
              <div dir="ltr" className="text-lg font-mono font-black text-amber-300 tabular-nums text-left mt-0.5">
                {peakScore > 0 ? `${peakScore}%` : '—'}
              </div>
            </div>
          </div>
        </section>

        {/* Live 4 RF Gauges (SINR First for Alignment) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <CircularGauge label="SINR" subtitle="الأهم لتوجيه الهوائي" value={signal?.sinr} type="sinr" unit="dB" />
          <CircularGauge label="RSRP" subtitle="قوة الإشارة" value={signal?.rsrp} type="rsrp" unit="dBm" />
          <CircularGauge label="RSRQ" subtitle="جودة الاستقبال" value={signal?.rsrq} type="rsrq" unit="dB" />
          <CircularGauge label="RSSI" subtitle="الطاقة الكلية" value={signal?.rssi} type="rssi" unit="dBm" />
        </section>

        {/* Antenna Port Mode Selector & 3GPP Tower Identity */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Antenna Port Selector (5 cols) */}
          <div className="lg:col-span-5 cyber-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio size={17} className="text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-100">تبديل منفذ الهوائي</h3>
              </div>
              {antenna?.status && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-cyan-300 font-bold">
                  {antenna.status}
                </span>
              )}
            </div>

            {!antennaSwitchSupported && (
              <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 text-xs text-amber-200 flex items-start gap-2">
                <AlertCircle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                <span>هذا الراوتر لا يعلن عن دعم تبديل منافذ الهوائي برمجياً.</span>
              </div>
            )}

            <div className="space-y-2">
              {ANTENNA_MODES.map((m) => {
                const isSelected = selectedAntMode === m.code;
                return (
                  <button
                    key={m.code}
                    type="button"
                    disabled={!antennaSwitchSupported || isSavingAntenna}
                    onClick={() => void handleSaveAntenna(m.code)}
                    className={`w-full p-3 rounded-xl border text-right flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? 'bg-cyan-950/85 border-cyan-500/60 text-slate-50'
                        : 'bg-[#0b1120] border-slate-800 hover:border-slate-600 text-slate-300'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold">{m.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{m.desc}</div>
                    </div>
                    <div className="shrink-0">
                      {isSavingAntenna && isSelected ? (
                        <Loader2 size={16} className="text-cyan-400 animate-spin" />
                      ) : isSelected ? (
                        <Check size={16} className="text-cyan-400" />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {(antenna?.port1 || antenna?.port2) && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 text-xs">
                <div className="p-2.5 rounded-xl bg-[#0b1120] border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">المنفذ 1</span>
                  <span className="font-bold text-slate-200">{antenna.port1 || '—'}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#0b1120] border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">المنفذ 2</span>
                  <span className="font-bold text-slate-200">{antenna.port2 || '—'}</span>
                </div>
              </div>
            )}
          </div>

          {/* 3GPP Tower Info Card (7 cols) */}
          <div className="lg:col-span-7 cyber-card p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target size={17} className="text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-100">هوية البرج الخلوي المستهدف</h3>
              </div>
              <div className="flex items-center gap-2">
                {signal?.cellId && (
                  <button
                    type="button"
                    onClick={() => ipHunterService.savePreferredTower(signal, plmn?.numeric)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-950/75 hover:bg-emerald-900/75 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 cursor-pointer"
                  >
                    <Bookmark size={12} />
                    {hunter.preferredTower?.cellId === signal.cellId
                      ? 'برج مرجعي محفوظ'
                      : 'حفظ كبرج مرجعي'}
                  </button>
                )}
                {tower && tower.enodebId > 0 && (
                  <a
                    href={tower.cellMapperUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-cyan-300"
                  >
                    CellMapper
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[10px] text-slate-400 block">eNodeB ID</span>
                <span dir="ltr" className="font-mono font-black text-slate-100 tabular-nums block text-left">
                  {tower && tower.enodebId > 0 ? tower.enodebId : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Sector ID</span>
                <span dir="ltr" className="font-mono font-black text-cyan-300 tabular-nums block text-left">
                  {tower && tower.eci > 0 ? tower.sectorId : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[10px] text-slate-400 block">PCI (PSS / SSS)</span>
                <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums block text-left">
                  {tower && tower.pci !== null
                    ? `${tower.pci} (${tower.pss}/${tower.sss})`
                    : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[10px] text-slate-400 block">التردد (Band)</span>
                <span dir="ltr" className="font-mono font-bold text-emerald-300 block text-left">
                  {signal?.band ? `B${signal.band}` : '—'}
                  {earfcnInfo ? ` (${earfcnInfo.duplex})` : ''}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[10px] text-slate-400 block">EARFCN / التردد</span>
                <span dir="ltr" className="font-mono font-bold text-slate-200 tabular-nums block text-left">
                  {signal?.arfcn || '—'}
                  {earfcnInfo ? ` · ${earfcnInfo.dlFreqMhz} MHz` : ''}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Cell ID (Decimal)</span>
                <span dir="ltr" className="font-mono font-bold text-slate-200 tabular-nums block text-left truncate">
                  {signal?.cellId || '—'}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </AuthGate>
  );
}
