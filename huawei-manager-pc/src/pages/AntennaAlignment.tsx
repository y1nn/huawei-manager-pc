import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../App';
import CircularGauge from '../components/CircularGauge';
import NotificationBanner, { type NotificationType } from '../components/NotificationBanner';
import {
  Volume2,
  VolumeX,
  Compass,
  Radio,
  Award,
  Cpu,
  RefreshCw,
  RotateCcw,
  Check,
  Target,
  Sparkles,
  ExternalLink,
  Info,
  Lock,
} from 'lucide-react';
import type { SignalInfo } from '../api/types';
import { calcAntennaAlignmentScore } from '../utils/signalCalc';
import { decodeTowerCell } from '../utils/bandInfo';
import { ipHunterService } from '../utils/ipHunterService';

export default function AntennaAlignment() {
  const { api } = useApp();
  const [signal, setSignal] = useState<SignalInfo | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [peakSinr, setPeakSinr] = useState<number>(-99);
  const [peakRsrp, setPeakRsrp] = useState<number>(-140);
  const [peakScore, setPeakScore] = useState<number>(0);
  const [newPeakFlash, setNewPeakFlash] = useState(false);
  const [antennaInfo, setAntennaInfo] = useState<{ port1: string; port2: string; status: string; type: string }>({
    port1: 'Internal',
    port2: 'Internal',
    status: 'Internal',
    type: '0',
  });
  const [selectedAntMode, setSelectedAntMode] = useState('0');
  const [isSavingAntenna, setIsSavingAntenna] = useState(false);
  const [preferredTower, setPreferredTower] = useState(ipHunterService.getConfig().preferredTower);

  useEffect(() => {
    const unsub = ipHunterService.subscribe(s => {
      setPreferredTower(s.preferredTower);
    });
    return unsub;
  }, []);

  const [notification, setNotification] = useState<{
    message: string;
    type: NotificationType;
    title?: string;
  } | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const nextBeepTimeRef = useRef<number>(0);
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
      // Clean up audio context to prevent audio leaks
      if (audioCtxRef.current) {
        try {
          if (audioCtxRef.current.state !== 'closed') {
            audioCtxRef.current.close().catch(() => {});
          }
        } catch { /* ignore */ }
        audioCtxRef.current = null;
      }
    };
  }, []);

  const fetchAntenna = useCallback(async () => {
    try {
      const data = await api.getAntennaType();
      if (!isMountedRef.current) return;
      setAntennaInfo(data);
      setSelectedAntMode(data.type || '0');
    } catch {
      /* ignore */
    }
  }, [api]);

  useEffect(() => {
    fetchAntenna();
  }, [fetchAntenna]);

  const handleSaveAntenna = async () => {
    setIsSavingAntenna(true);
    showToast('جاري تغيير منفذ الهوائي وإرسال الأمر للراوتر...', 'loading', 'منافذ الهوائي', 0);

    try {
      const ok = await api.setAntennaType(selectedAntMode);
      if (!isMountedRef.current) return;
      if (ok) {
        showToast('تم تطبيق وحفظ نمط الهوائي بنجاح', 'success', 'اكتمل التغيير');
        fetchAntenna();
      } else {
        showToast('لم يتم حفظ الهوائي (قد لا يدعم الموديل التبديل البرمجي للمنافذ)', 'warning');
      }
    } catch {
      if (isMountedRef.current) {
        showToast('خطأ في الاتصال بالراوتر أثناء تغيير منفذ الهوائي', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsSavingAntenna(false);
      }
    }
  };

  // توليد نغمة احتفالية عند تحقيق رقم قياسي جديد
  const playNewPeakChime = useCallback(() => {
    if (!soundEnabled) return;
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc2.frequency.setValueAtTime(1320, ctx.currentTime + 0.08); // E6

      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(ctx.currentTime);
      osc1.stop(ctx.currentTime + 0.09);
      osc2.start(ctx.currentTime + 0.08);
      osc2.stop(ctx.currentTime + 0.29);
    } catch { /* ignore */ }
  }, [soundEnabled]);

  // نغمة التوجيه الراديوي المتسارعة
  const playBeep = useCallback((sinr: number, _rsrp: number) => {
    if (!soundEnabled) return;

    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      // حساب التردد الصوتي بناءً على SINR و RSRP
      const clampedSinr = Math.max(-10, Math.min(30, sinr));
      const freq = 400 + ((clampedSinr + 10) / 40) * 850;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      gain.gain.setValueAtTime(0.09, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch {
      /* ignore audio error */
    }
  }, [soundEnabled]);

  const testAudioTone = () => {
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.21);
      showToast('🔊 نغمة تجريبية تعمل بنجاح. مستوى الصوت مضبوط.', 'info', undefined, 2000);
    } catch {
      showToast('تعذر تشغيل الصوت في المتصفح', 'warning');
    }
  };

  const fetchFastSignal = useCallback(async () => {
    try {
      const sig = await api.getSignal();
      if (!isMountedRef.current) return;
      if (sig) {
        setSignal(sig);

        // حساب مؤشر التوجيه
        const alignment = calcAntennaAlignmentScore(sig.sinr, sig.rsrp);

        // Safe functional state peak updates with new peak audio detection
        let isNewPeak = false;
        setPeakSinr(prev => {
          if (sig.sinr > prev && prev !== -99) {
            isNewPeak = true;
            return sig.sinr;
          }
          return Math.max(prev, sig.sinr);
        });

        if (sig.rsrp !== 0) {
          setPeakRsrp(prev => {
            if (sig.rsrp > prev && prev !== -140) {
              isNewPeak = true;
              return sig.rsrp;
            }
            return Math.max(prev, sig.rsrp);
          });
        }

        setPeakScore(prev => Math.max(prev, alignment.score));

        if (isNewPeak) {
          setNewPeakFlash(true);
          playNewPeakChime();
          setTimeout(() => setNewPeakFlash(false), 800);
        }

        // Trigger audio beep with interval based on alignment score
        const now = Date.now();
        // معدل النبضات يتسارع من 900ms عند الإشارة الضعيفة إلى 110ms عند البؤرة المثالية
        const interval = Math.max(110, Math.round(950 - alignment.score * 8.4));
        if (now - nextBeepTimeRef.current > interval) {
          nextBeepTimeRef.current = now;
          playBeep(sig.sinr, sig.rsrp);
        }
      }
    } catch {
      /* ignore */
    }
  }, [api, playBeep, playNewPeakChime]);

  useEffect(() => {
    fetchFastSignal();
    const timer = setInterval(fetchFastSignal, 450); // fast polling for antenna aiming
    return () => clearInterval(timer);
  }, [fetchFastSignal]);

  const resetPeaks = () => {
    setPeakSinr(-99);
    setPeakRsrp(-140);
    setPeakScore(0);
    showToast('تم تصفير الأرقام القياسية المسجلة', 'info', undefined, 2000);
  };

  // تفكيك البرج والخلية هندسياً
  const towerDetails = signal ? decodeTowerCell(signal.cellId, signal.pci, signal.tac, signal.plmn) : null;
  const alignmentScore = signal ? calcAntennaAlignmentScore(signal.sinr, signal.rsrp) : null;

  return (
    <div className="animate-fade-in space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-cyan-400 flex items-center gap-2">
            <Compass size={22} /> أداة توجيه ووزن الأنتينا الخارجية (MIMO Antenna Alignment)
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            تحديث فائق السرعة مع نغمات صوتية إرشادية ذكية لتوجيه الهوائي نحو أفضل برج دون النظر للشاشة
          </p>
        </div>

        {/* Sound Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={testAudioTone}
            className="px-3 py-2 bg-[#162032] hover:bg-slate-800 border border-slate-700 text-gray-300 text-xs font-bold rounded-xl transition-all"
            title="فحص مكبر الصوت وتجربة النغمة"
          >
            تجربة الصوت
          </button>

          <button
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              showToast(
                next ? 'تم تشغيل المنبه الصوتي. استمع لحدة النغمة أثناء توجيه الهوائي.' : 'تم إيقاف المنبه الصوتي.',
                next ? 'success' : 'info',
                undefined,
                2500
              );
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs shadow-lg transition-all border active:scale-95 ${
              soundEnabled
                ? 'bg-emerald-950/80 border-emerald-400 text-emerald-300 shadow-emerald-950/60 animate-pulse'
                : 'bg-[#162032] border-slate-700 text-gray-300 hover:text-white'
            }`}
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span>{soundEnabled ? '🔊 المنبه الصوتي مفعّل' : '🔇 تشغيل الصوت للتوجيه'}</span>
          </button>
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

      {/* Antenna Alignment Score Banner (AAI) */}
      {alignmentScore && (
        <div className={`p-4 rounded-2xl border transition-all duration-300 ${
          alignmentScore.score >= 80
            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
            : alignmentScore.score >= 60
            ? 'bg-cyan-950/40 border-cyan-500/50 text-cyan-300'
            : alignmentScore.score >= 40
            ? 'bg-amber-950/40 border-amber-500/50 text-amber-300'
            : 'bg-red-950/40 border-red-500/50 text-red-300'
        }`}>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center font-mono font-black text-xl border shadow-lg bg-[#0b1324]" style={{ borderColor: alignmentScore.color, color: alignmentScore.color }}>
                {alignmentScore.score}%
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <Target size={16} style={{ color: alignmentScore.color }} />
                  <span className="font-bold text-sm text-gray-100">
                    مؤشر دقة التوجيه: {alignmentScore.label}
                  </span>
                  {newPeakFlash && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950 animate-bounce flex items-center gap-1">
                      <Sparkles size={11} /> قراءة قياسية جديدة!
                    </span>
                  )}
                </div>
                <div className="text-xs text-gray-300 mt-1 leading-relaxed">
                  {alignmentScore.advice}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono shrink-0">
              <div className="text-center bg-[#0b1324]/80 px-3 py-1.5 rounded-lg border border-slate-700/60">
                <span className="text-gray-400 block text-[10px]">نقاء SINR (60%)</span>
                <span className="font-bold text-emerald-400">{alignmentScore.sinrPct}%</span>
              </div>
              <div className="text-center bg-[#0b1324]/80 px-3 py-1.5 rounded-lg border border-slate-700/60">
                <span className="text-gray-400 block text-[10px]">قوة RSRP (40%)</span>
                <span className="font-bold text-cyan-400">{alignmentScore.rsrpPct}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Audio Tip Banner */}
      <div className="cyber-card p-4 flex items-center gap-3.5 text-xs text-gray-300 border-cyan-800/40">
        <Radio className="text-cyan-400 shrink-0" size={22} />
        <div className="leading-relaxed">
          <b className="text-cyan-300">كيف ترشدك النغمات الصوتية على السطح؟</b> تصدر الأداة نغمات متسارعة وذات حدة صوتية أعلى كلما اقتربت من بؤرة البرج المثالية (ارتفاع SINR وانخفاض RSRP)، وعند تحطيم الرقم القياسي يصدر رنين احتفالي مزدوج ينبهك للتوقف وتثبيت الهوائي فوراً!
        </div>
      </div>

      {/* Primary Gauges & Peak Record */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {signal && (
            <>
              <CircularGauge label="SINR" subtitle="نقاء الإشارة والتشويش" value={signal.sinr} type="sinr" unit="dB" size={155} />
              <CircularGauge label="RSRP" subtitle="قوة استقبال الإشارة" value={signal.rsrp} type="rsrp" unit="dBm" size={155} />
              <CircularGauge label="RSRQ" subtitle="جودة الإشارة الكلية" value={signal.rsrq} type="rsrq" unit="dB" size={155} />
              <CircularGauge label="RSSI" subtitle="مستوى الإشارة المستقبلة" value={signal.rssi} type="rssi" unit="dBm" size={155} />
            </>
          )}
        </div>

        {/* Peak Record Card */}
        <div className="cyber-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-slate-700/60 pb-3">
              <h3 className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                <Award size={18} /> الأرقام القياسية المسجلة (Peak Records)
              </h3>
              <button
                onClick={resetPeaks}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-bold transition-colors"
                title="تصفير الأرقام القياسية"
              >
                <RotateCcw size={12} /> تصفير
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="bg-[#0b1324] p-3.5 rounded-xl border border-slate-700/60">
                <div className="text-gray-400 text-xs mb-1">أعلى نقاء مسجل (Peak SINR):</div>
                <div className="text-2xl font-mono font-black text-emerald-400" dir="ltr">
                  {peakSinr > -50 ? `${peakSinr} dB` : '-'}
                </div>
              </div>

              <div className="bg-[#0b1324] p-3.5 rounded-xl border border-slate-700/60">
                <div className="text-gray-400 text-xs mb-1">أقوى إشارة مسجلة (Peak RSRP):</div>
                <div className="text-2xl font-mono font-black text-cyan-400" dir="ltr">
                  {peakRsrp > -135 ? `${peakRsrp} dBm` : '-'}
                </div>
              </div>

              <div className="bg-[#0b1324] p-3.5 rounded-xl border border-slate-700/60">
                <div className="text-gray-400 text-xs mb-1">أعلى دقة توجيه (Peak Score):</div>
                <div className="text-xl font-mono font-black text-amber-400" dir="ltr">
                  {peakScore > 0 ? `${peakScore}%` : '-'}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-700/60 text-[10px] text-gray-400 leading-relaxed">
            💡 نصيحة مهندس الترددات: حرك الهوائي ببطء شديد بزاوية 5 درجات ثم انتظر ثانيتين حتى يستقر الراوتر ويقفل التضمين الأفضل.
          </div>
        </div>
      </div>

      {/* Advanced Tower Decomposition Card */}
      {towerDetails && signal && (
        <div className="cyber-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 border-b border-slate-700/60 pb-3">
            <div className="flex items-center gap-2">
              <Radio className="text-cyan-400" size={18} />
              <h3 className="text-xs sm:text-sm font-bold text-gray-200">
                بيانات البرج والقطاع المستهدف (Cell & Tower Engineering)
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (signal) {
                    const isPreferred = Boolean(
                      preferredTower &&
                      String(signal.cellId) === String(preferredTower.cellId) &&
                      String(signal.pci) === String(preferredTower.pci)
                    );
                    if (isPreferred) {
                      ipHunterService.clearPreferredTower();
                      showToast('تم إلغاء اعتماد البرج', 'info');
                    } else {
                      ipHunterService.savePreferredTowerFromSignal(signal);
                      showToast('✅ تم اعتماد هذا البرج كبرج رئيسي ومراقبته بنجاح', 'success');
                    }
                  }
                }}
                className={`text-xs px-2.5 py-1 rounded-xl border font-bold flex items-center gap-1.5 transition-all shadow-sm ${
                  preferredTower &&
                  signal &&
                  String(signal.cellId) === String(preferredTower.cellId) &&
                  String(signal.pci) === String(preferredTower.pci)
                    ? 'bg-purple-950/70 border-purple-500/60 text-purple-300'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-gray-300'
                }`}
                title="تثبيت واعتماد هذا البرج ومراقبته"
              >
                <Lock size={12} className="text-purple-400" />
                <span>
                  {preferredTower &&
                  signal &&
                  String(signal.cellId) === String(preferredTower.cellId) &&
                  String(signal.pci) === String(preferredTower.pci)
                    ? 'البرج المعتمد (محفوظ)'
                    : 'اعتماد كبرج رئيسي'}
                </span>
              </button>

              {towerDetails.enodebId > 0 && (
                <a
                  href={towerDetails.cellMapperUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-bold underline"
                >
                  <span>التحقق على خريطة CellMapper</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-[#0b1324] p-3 rounded-xl border border-slate-700/60">
              <div className="text-[10px] text-gray-400 mb-0.5">رقم البرج (eNodeB ID):</div>
              <div className="font-mono text-cyan-300 font-bold text-sm">
                {towerDetails.enodebId > 0 ? `${towerDetails.enodebId} (${towerDetails.enodebHex})` : '-'}
              </div>
            </div>

            <div className="bg-[#0b1324] p-3 rounded-xl border border-slate-700/60">
              <div className="text-[10px] text-gray-400 mb-0.5">رقم القطاع (Sector ID):</div>
              <div className="font-mono text-emerald-400 font-bold text-sm">
                {towerDetails.sectorId >= 0 && towerDetails.eci > 0 ? `${towerDetails.sectorId} (${towerDetails.sectorHex})` : '-'}
              </div>
            </div>

            <div className="bg-[#0b1324] p-3 rounded-xl border border-slate-700/60">
              <div className="text-[10px] text-gray-400 mb-0.5">معرف الخلية الكامل (ECI):</div>
              <div className="font-mono text-gray-200 font-bold text-sm">
                {towerDetails.eci > 0 ? `${towerDetails.eci}` : signal.cellId || '-'}
              </div>
            </div>

            <div className="bg-[#0b1324] p-3 rounded-xl border border-slate-700/60">
              <div className="text-[10px] text-gray-400 mb-0.5">معرف البرج الفيزيائي (PCI):</div>
              <div className="font-mono text-amber-300 font-bold text-sm">
                {towerDetails.pci > 0 ? `${towerDetails.pci} (PSS ${towerDetails.pss} / SSS ${towerDetails.sss})` : signal.pci || '-'}
              </div>
            </div>
          </div>

          <div className="mt-3 bg-[#0b1324] p-3 rounded-xl border border-slate-700/60 flex flex-wrap items-center justify-between text-xs text-gray-300 gap-2">
            <div>
              <span className="text-gray-400">توجيه القطاع التقريبي: </span>
              <span className="font-bold text-cyan-300">{towerDetails.sectorOrientation}</span>
            </div>
            {towerDetails.crsInterferenceWarning && (
              <div className="text-[11px] text-amber-400 flex items-center gap-1 font-bold">
                <Info size={13} /> تنبيه: قناة التزامن PSS=0 قد تتأثر بتداخل CRS إذا وجد برج مجاور بنفس التردد
              </div>
            )}
          </div>
        </div>
      )}

      {/* Antenna Ports & Switch Hardware Card */}
      <div className="cyber-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 border-b border-slate-700/60 pb-3">
          <div className="flex items-center gap-2">
            <Cpu className="text-cyan-400" size={18} />
            <h3 className="text-xs sm:text-sm font-bold text-gray-200">التحكم في منافذ الهوائي المادية (Antenna Hardware Control)</h3>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Port 1 */}
          <div className="bg-[#0b1324] p-3.5 rounded-xl border border-slate-700/60 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-gray-400">المدخل الأول (Port 1):</div>
              <div className="text-xs font-bold text-gray-200 mt-0.5">SMA Port 1</div>
            </div>
            <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
              antennaInfo.port1 === 'External'
                ? 'bg-amber-950/80 text-amber-300 border-amber-500/50'
                : 'bg-cyan-950/80 text-cyan-300 border-cyan-500/50'
            }`}>
              {antennaInfo.port1 === 'External' ? 'خارجي (External)' : 'داخلي (Internal)'}
            </span>
          </div>

          {/* Port 2 */}
          <div className="bg-[#0b1324] p-3.5 rounded-xl border border-slate-700/60 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-gray-400">المدخل الثاني (Port 2):</div>
              <div className="text-xs font-bold text-gray-200 mt-0.5">SMA Port 2</div>
            </div>
            <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
              antennaInfo.port2 === 'External'
                ? 'bg-amber-950/80 text-amber-300 border-amber-500/50'
                : 'bg-cyan-950/80 text-cyan-300 border-cyan-500/50'
            }`}>
              {antennaInfo.port2 === 'External' ? 'خارجي (External)' : 'داخلي (Internal)'}
            </span>
          </div>

          {/* Switcher */}
          <div className="bg-[#0b1324] p-3.5 rounded-xl border border-slate-700/60 flex items-center gap-2">
            <select
              value={selectedAntMode}
              onChange={e => setSelectedAntMode(e.target.value)}
              className="flex-1 bg-[#162032] border border-slate-700 rounded-xl px-3 py-2 text-xs text-cyan-300 font-bold focus:outline-none"
            >
              <option value="0">تلقائي (Automatic)</option>
              <option value="1">خارجي فقط (External)</option>
              <option value="2">داخلي فقط (Internal)</option>
              <option value="3">مختلط (Mixed / MIMO)</option>
            </select>
            <button
              onClick={handleSaveAntenna}
              disabled={isSavingAntenna}
              className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-all shadow shrink-0 flex items-center gap-1.5"
            >
              {isSavingAntenna ? (
                <RefreshCw size={13} className="animate-spin" />
              ) : (
                <Check size={13} />
              )}
              <span>تطبيق</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
