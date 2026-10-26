import { useState, useEffect, useCallback, useRef } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useApp } from '../App';
import SignalGauge from '../components/SignalGauge';
import type { SignalInfo } from '../api/types';
import { getNetworkGeneration } from '../utils/signalCalc';
import {
  AlertTriangle,
  PlayCircle,
  Activity,
  Radio,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';

interface ChartPoint {
  time: string;
  rsrp: number;
  rsrq: number;
  sinr: number;
}

export default function SignalDetails() {
  const { api, host, isConnected, isDemo, setIsDemo } = useApp();
  const [signal, setSignal] = useState<SignalInfo | null>(null);
  const [netType, setNetType] = useState(1011);
  const [history, setHistory] = useState<ChartPoint[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const counterRef = useRef(0);
  const isMountedRef = useRef(true);
  const isFetchingRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Clear data when switching to real
  useEffect(() => {
    if (!isDemo) {
      setSignal(null);
      setHistory([]);
    }
  }, [isDemo]);

  const fetchSignal = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    try {
      const [sig, status] = await Promise.all([
        api.getSignal(),
        api.getStatus(),
      ]);
      if (!isMountedRef.current) return;

      setSignal(sig);
      setNetType(status.currentNetworkType);

      if (!isPaused) {
        counterRef.current++;
        const time = counterRef.current.toString();
        setHistory(prev => {
          const next = [...prev, { time, rsrp: sig.rsrp, rsrq: sig.rsrq, sinr: sig.sinr }];
          return next.slice(-60);
        });
      }
    } catch {
      if (!isMountedRef.current) return;
      if (!isDemo) {
        setSignal(null);
      }
    } finally {
      isFetchingRef.current = false;
    }
  }, [api, isDemo, isPaused]);

  useEffect(() => {
    fetchSignal();
    const id = setInterval(fetchSignal, isDemo ? 1000 : 2500);
    return () => clearInterval(id);
  }, [fetchSignal, isDemo]);

  const gen = getNetworkGeneration(netType);

  if (!isDemo && !isConnected) {
    return (
      <div className="animate-fade-in max-w-xl mx-auto py-16 px-4 text-center">
        <div className="cyber-card p-8">
          <div className="w-16 h-16 bg-rose-950/80 border border-rose-500/50 rounded-2xl flex items-center justify-center mx-auto mb-4 text-rose-400">
            <AlertTriangle size={30} />
          </div>
          <h2 className="text-xl font-bold text-gray-100 mb-2">تفاصيل الإشارة غير متاحة</h2>
          <p className="text-xs text-gray-400 mb-5 leading-relaxed">
            تعذر الاتصال براوتر هواوي على <code className="text-cyan-300 font-mono" dir="ltr">http://{host}/</code>. اتصل بشبكة الراوتر عبر Wi-Fi أو سلك LAN أو شغّل وضع التجربة.
          </p>
          <button
            onClick={() => setIsDemo(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold rounded-xl shadow-lg shadow-amber-950/50 text-xs transition-all"
          >
            <PlayCircle size={16} /> تفعيل وضع التجربة (Demo)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-cyan-400 flex items-center gap-2">
            <Activity size={22} /> تفاصيل ومقاييس الإشارة اللحظية (Signal RF Monitor)
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            مراقبة حية لجودة وقوة وتذبذب إشارة الشبكة مع رسم بياني مستمر
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs px-3 py-1.5 bg-cyan-950 border border-cyan-700 text-cyan-300 rounded-full font-bold flex items-center gap-1.5">
            <Radio size={14} />
            <span>{gen || 'LTE'} Signal Monitor</span>
          </span>
        </div>
      </div>

      {/* Signal Gauges Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {signal && (
          <>
            <SignalGauge label="RSSI (الإشارة الإجمالية)" value={signal.rssi} type="rssi" />
            {(gen === '4G' || gen === '4G+' || gen === '5G') && (
              <>
                <SignalGauge label="RSRP (قوة التقاط الإشارة)" value={signal.rsrp} type="rsrp" />
                <SignalGauge label="RSRQ (جودة الإشارة)" value={signal.rsrq} type="rsrq" unit="dB" />
                <SignalGauge label="SINR (نقاء الإشارة والتشويش)" value={signal.sinr} type="sinr" unit="dB" />
              </>
            )}
            {gen === '3G' && (
              <>
                <SignalGauge label="RSCP (قوة استقبال 3G)" value={signal.rscp} type="rscp" />
                <SignalGauge label="ECIO (نسبة الطاقة للتشويش)" value={signal.ecio} type="ecio" unit="dB" />
              </>
            )}
          </>
        )}
      </div>

      {/* 5G NR Extended Gauges if active */}
      {signal && (signal.nrRsrp !== undefined || signal.nrSinr !== undefined) && (
        <div className="cyber-card p-4">
          <h3 className="text-xs font-bold text-purple-400 mb-3 flex items-center gap-2">
            <Radio size={15} /> قراءات الجيل الخامس الإضافية (5G NR Secondary Carrier)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-[#0b1324] rounded-xl p-3 border border-purple-500/30 flex justify-between items-center">
              <span className="text-xs text-purple-300 font-bold">5G RSRP</span>
              <span className="font-mono text-purple-200 font-black text-base" dir="ltr">
                {signal.nrRsrp ? `${signal.nrRsrp} dBm` : '-'}
              </span>
            </div>
            <div className="bg-[#0b1324] rounded-xl p-3 border border-purple-500/30 flex justify-between items-center">
              <span className="text-xs text-purple-300 font-bold">5G SINR</span>
              <span className="font-mono text-purple-200 font-black text-base" dir="ltr">
                {signal.nrSinr ? `${signal.nrSinr} dB` : '-'}
              </span>
            </div>
            <div className="bg-[#0b1324] rounded-xl p-3 border border-purple-500/30 flex justify-between items-center">
              <span className="text-xs text-purple-300 font-bold">تردد وعرض 5G</span>
              <span className="font-mono text-purple-200 font-black text-base" dir="ltr">
                {signal.nrBand || 'N78'} ({signal.nrDlBw || '100 MHz'})
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Live Chart Section */}
      <div className="cyber-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 border-b border-slate-700/60 pb-3">
          <div>
            <h3 className="text-xs sm:text-sm text-gray-200 font-bold flex items-center gap-2">
              <Activity className="text-cyan-400" size={17} />
              رسم بياني حي لمستوى وتذبذب الإشارة (Live RF History)
            </h3>
            <span className="text-[11px] text-gray-400">
              يتم تحديث الرسم كل {isDemo ? '1 ثانية' : '2.5 ثانية'} (آخر 60 نقطة زمنية)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsPaused(!isPaused)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                isPaused
                  ? 'bg-amber-950/70 border-amber-500/60 text-amber-300'
                  : 'bg-[#0b1324] border-slate-700 text-gray-300 hover:bg-[#1e293b]'
              }`}
            >
              {isPaused ? <Play size={13} /> : <Pause size={13} />}
              <span>{isPaused ? 'استئناف الرسم' : 'إيقاف مؤقت'}</span>
            </button>

            <button
              onClick={() => setHistory([])}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-slate-700 text-gray-300 rounded-xl text-xs font-bold transition-colors"
              title="تفريغ سجل الرسم البياني"
            >
              <RotateCcw size={13} />
              <span>تفريغ</span>
            </button>
          </div>
        </div>

        {/* Chart Viewport - strictly LTR for continuous timeline */}
        <div style={{ direction: 'ltr' }} className="w-full">
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="time" stroke="#475569" tick={false} />
              <YAxis stroke="#475569" domain={['auto', 'auto']} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#162032',
                  borderColor: '#334155',
                  borderRadius: '12px',
                  color: '#f8fafc',
                  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
                }}
                labelStyle={{ color: '#94a3b8', fontSize: '11px' }}
                itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
              />
              <Legend
                wrapperStyle={{ paddingTop: '10px' }}
                formatter={value => <span style={{ color: '#cbd5e1', fontSize: '12px', fontWeight: 'bold' }}>{value}</span>}
              />
              <Line
                type="monotone"
                dataKey="rsrp"
                name="RSRP (قوة الإشارة)"
                stroke="#22c55e"
                dot={false}
                strokeWidth={2.5}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="rsrq"
                name="RSRQ (جودة الإشارة)"
                stroke="#eab308"
                dot={false}
                strokeWidth={2}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="sinr"
                name="SINR (التشويش والنقاء)"
                stroke="#06b6d4"
                dot={false}
                strokeWidth={2.5}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tower Details Table */}
      {signal && (
        <div className="cyber-card p-5">
          <h3 className="text-xs sm:text-sm text-gray-300 font-bold mb-4 flex items-center gap-2 border-b border-slate-700/60 pb-3">
            <Radio className="text-cyan-400" size={17} /> معلومات البرج والموقع الجغرافي التفصيلي
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            {[
              { label: 'PCI (معرف البرج)', value: signal.pci },
              { label: 'Cell ID (رقم الخلية)', value: signal.cellId },
              { label: 'eNBID / Cell', value: `${signal.enodebId} / ${signal.shortCellId}` },
              { label: 'TAC / LAC', value: signal.tac || signal.lac },
              { label: 'PLMN (كود المشغل)', value: signal.plmn },
              { label: 'التردد (Band)', value: signal.band ? (signal.dlFreqMhz ? `Band ${signal.band} (${signal.dlFreqMhz})` : `Band ${signal.band}`) : '-' },
              { label: 'ARFCN (رقم القناة)', value: signal.arfcn },
              { label: 'عرض القناة (DL / UL)', value: `${signal.dlBandwidth || '-'}/${signal.ulBandwidth || '-'} MHz` },
            ].map(item => (
              <div key={item.label} className="bg-[#0b1324] rounded-xl px-4 py-3 border border-slate-700/60">
                <div className="text-gray-400 text-xs mb-1">{item.label}</div>
                <div className="font-mono text-cyan-300 font-black text-sm" dir="ltr">
                  {item.value || '-'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
