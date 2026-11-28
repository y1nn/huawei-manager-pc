import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Cloud,
  Gamepad2,
  Gauge,
  Globe,
  Info,
  Play,
  RefreshCw,
  Router,
  Server,
  Shield,
  Square,
  Trash2,
  Wifi,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AuthGate } from '../components/AuthGate';
import {
  useConnection,
  useTelemetrySlice,
  toast,
} from '../core/state/appStore';
import { usePollingScopes } from '../core/state/PollingCoordinator';
import { formatBytes, formatSpeed, formatTime } from '../utils/dataFormat';
import {
  assessNetworkQuality,
  executeSpeedTest,
  getPingTargets,
  pingTarget,
  summarizePingStats,
  type PingSample,
  type PingStats,
  type PingTarget,
  type PingTargetCategory,
  type SpeedTestState,
} from '../utils/pingDiagnostics';

type SpeedUnit = 'Mbps' | 'MB/s';

interface RawTrafficPoint {
  time: string;
  dlBps: number;
  ulBps: number;
}

const MAX_PING_SAMPLES = 30;
const MAX_TRAFFIC_POINTS = 35;
const PING_CONCURRENCY = 4;
const PING_CYCLE_INTERVAL_MS = 3000;

const INITIAL_SPEED_TEST: SpeedTestState = {
  ok: false,
  isDemo: false,
  stage: 'idle',
  progress: 0,
  ping: null,
  jitter: 0,
  downloadSpeed: 0,
  uploadSpeed: 0,
  instantSpeed: 0,
  peakDownload: 0,
  peakUpload: 0,
  bytesDownloaded: 0,
  bytesUploaded: 0,
  elapsedTime: 0,
};

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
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

function getTargetIcon(iconType: PingTarget['iconType']) {
  switch (iconType) {
    case 'router':
      return <Router size={15} className="text-cyan-400" />;
    case 'gamepad':
      return <Gamepad2 size={15} className="text-violet-400" />;
    case 'cloudflare':
      return <Cloud size={15} className="text-amber-400" />;
    case 'shield':
      return <Shield size={15} className="text-emerald-400" />;
    case 'zap':
      return <Zap size={15} className="text-sky-400" />;
    case 'google':
    case 'globe':
    default:
      return <Globe size={15} className="text-blue-400" />;
  }
}

interface TrafficChartProps {
  points: RawTrafficPoint[];
  unit: SpeedUnit;
}

const TrafficChart = React.memo(function TrafficChart({ points, unit }: TrafficChartProps) {
  const chartData = useMemo(() => {
    const divisor = unit === 'Mbps' ? 1_000_000 / 8 : 1_048_576;
    return points.map((pt) => ({
      time: pt.time,
      dl: Math.round((pt.dlBps / divisor) * 100) / 100,
      ul: Math.round((pt.ulBps / divisor) * 100) / 100,
    }));
  }, [points, unit]);

  if (chartData.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-slate-500">
        بانتظار قراءات حركة البيانات من الراوتر...
      </div>
    );
  }

  return (
    <div className="h-56 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id="diagDlGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="diagUlGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#a855f7" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
          <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} minTickGap={24} />
          <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0f172a',
              borderColor: '#334155',
              borderRadius: '0.75rem',
              fontSize: '12px',
            }}
            formatter={(value: unknown, name: unknown) => [
              `${value} ${unit}`,
              name === 'dl' ? 'التحميل (DL)' : 'الرفع (UL)',
            ]}
          />
          <Area
            type="monotone"
            dataKey="dl"
            stroke="#06b6d4"
            strokeWidth={2}
            fill="url(#diagDlGrad)"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="ul"
            stroke="#a855f7"
            strokeWidth={2}
            fill="url(#diagUlGrad)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
});

interface PingHistoryChartProps {
  stat: PingStats | null;
}

const PingHistoryChart = React.memo(function PingHistoryChart({ stat }: PingHistoryChartProps) {
  const data = useMemo(() => {
    if (!stat || stat.history.length === 0) return [];
    return stat.history.map((ms, idx) => ({
      idx: `#${idx + 1}`,
      ms,
    }));
  }, [stat]);

  if (!stat || data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500">
        اضغط على "بدء فحص البنق" أو "فحص مرة واحدة" لعرض الرسم البياني للاستجابة
      </div>
    );
  }

  return (
    <div className="h-48 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
          <XAxis dataKey="idx" stroke="#64748b" tick={{ fontSize: 10 }} />
          <YAxis stroke="#64748b" tick={{ fontSize: 10 }} unit="ms" />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0f172a',
              borderColor: '#334155',
              borderRadius: '0.75rem',
              fontSize: '12px',
            }}
            formatter={(value: unknown) => [`${value} ms`, 'زمن الاستجابة']}
          />
          <Bar
            dataKey="ms"
            fill={stat.color || '#06b6d4'}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
});

export default function Diagnostics() {
  const connection = useConnection();
  const traffic = useTelemetrySlice((s) => s.traffic);
  const signalHistory = useTelemetrySlice((s) => s.signalHistory);

  // Only polls router traffic when authenticated or in demo mode (handled by PollingCoordinator)
  usePollingScopes(['traffic'], 2500);

  const [activeCategory, setActiveCategory] = useState<PingTargetCategory>('eu_cloud');
  const [samplesMap, setSamplesMap] = useState<Record<string, PingSample[]>>({});
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [isSingleProbing, setIsSingleProbing] = useState(false);
  const [selectedTargetId, setSelectedTargetId] = useState<string>('eu_frankfurt_aws');

  const [speedTest, setSpeedTest] = useState<SpeedTestState>(INITIAL_SPEED_TEST);
  const [isSpeedRunning, setIsSpeedRunning] = useState(false);

  const [trafficUnit, setTrafficUnit] = useState<SpeedUnit>('Mbps');

  const pingAbortRef = useRef<AbortController | null>(null);
  const speedAbortRef = useRef<AbortController | null>(null);

  const allTargets = useMemo(
    () => getPingTargets(connection.routerHost),
    [connection.routerHost]
  );

  const categoryTargets = useMemo(
    () => allTargets.filter((t) => t.category === activeCategory),
    [allTargets, activeCategory]
  );

  // Derive raw bytes/sec traffic series from centralized telemetryStore (rescaled cleanly on unit toggle)
  const trafficHistory = useMemo<RawTrafficPoint[]>(() => {
    return signalHistory.slice(-MAX_TRAFFIC_POINTS).map((pt) => ({
      time: new Date(pt.timestamp).toLocaleTimeString('ar-IQ', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      dlBps: Math.max(0, pt.downloadRate || 0),
      ulBps: Math.max(0, pt.uploadRate || 0),
    }));
  }, [signalHistory]);

  // Cancel in-flight speed test & ping probes on unmount
  useEffect(() => {
    return () => {
      pingAbortRef.current?.abort();
      speedAbortRef.current?.abort();
    };
  }, []);

  /**
   * Probes a list of targets with a bounded concurrency worker pool (max 4 concurrent)
   * and commits ALL results in ONE SINGLE setState call.
   */
  const runProbeCycle = useCallback(
    async (targets: PingTarget[], signal: AbortSignal): Promise<void> => {
      if (targets.length === 0 || signal.aborted) return;

      const cycleResults: Array<{ id: string; sample: PingSample }> = [];
      let cursor = 0;

      const worker = async () => {
        while (!signal.aborted) {
          const idx = cursor++;
          if (idx >= targets.length) break;
          const target = targets[idx];
          const res = await pingTarget(target, signal);
          if (signal.aborted) break;
          cycleResults.push({
            id: target.id,
            sample: {
              timestamp: Date.now(),
              latency: res.ok ? res.latencyMs : null,
              success: res.ok && res.latencyMs !== null,
              error: res.error,
            },
          });
        }
      };

      const workerCount = Math.min(PING_CONCURRENCY, targets.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      if (signal.aborted || cycleResults.length === 0) return;

      // Single batched state update per cycle — prevents Recharts/UI re-render storms
      setSamplesMap((prev) => {
        const next = { ...prev };
        for (const item of cycleResults) {
          const existing = next[item.id] ?? [];
          next[item.id] = [...existing.slice(-(MAX_PING_SAMPLES - 1)), item.sample];
        }
        return next;
      });
    },
    []
  );

  // Continuous ping loop — strictly OFF by default, cancelled on Stop / category switch / unmount
  useEffect(() => {
    if (!isMonitoring) return;

    const controller = new AbortController();
    pingAbortRef.current = controller;
    let active = true;

    const loop = async () => {
      while (active && !controller.signal.aborted) {
        await runProbeCycle(categoryTargets, controller.signal);
        if (!active || controller.signal.aborted) break;
        try {
          await abortableSleep(PING_CYCLE_INTERVAL_MS, controller.signal);
        } catch {
          break;
        }
      }
    };

    void loop();

    return () => {
      active = false;
      controller.abort();
      if (pingAbortRef.current === controller) {
        pingAbortRef.current = null;
      }
    };
  }, [isMonitoring, categoryTargets, runProbeCycle]);

  const handleCategorySwitch = (nextCategory: PingTargetCategory) => {
    if (nextCategory === activeCategory) return;
    // Immediately abort any running cycle when switching category
    pingAbortRef.current?.abort();
    setIsSingleProbing(false);
    setActiveCategory(nextCategory);
  };

  const handleToggleMonitor = () => {
    if (isMonitoring) {
      pingAbortRef.current?.abort();
      setIsMonitoring(false);
    } else {
      pingAbortRef.current?.abort();
      setIsSingleProbing(false);
      setIsMonitoring(true);
    }
  };

  const handleSingleProbe = async () => {
    if (isMonitoring || isSingleProbing) return;
    const controller = new AbortController();
    pingAbortRef.current = controller;
    setIsSingleProbing(true);
    try {
      await runProbeCycle(categoryTargets, controller.signal);
    } finally {
      if (pingAbortRef.current === controller) {
        pingAbortRef.current = null;
      }
      setIsSingleProbing(false);
    }
  };

  const handleClearPing = () => {
    setSamplesMap({});
    toast.info('تم تصفير قراءات البنق');
  };

  const handleStartSpeedTest = async () => {
    if (isSpeedRunning) {
      speedAbortRef.current?.abort();
      return;
    }

    const controller = new AbortController();
    speedAbortRef.current = controller;
    setIsSpeedRunning(true);
    setSpeedTest({ ...INITIAL_SPEED_TEST, isDemo: connection.mode === 'demo', stage: 'ping' });

    try {
      const finalState = await executeSpeedTest((progress) => {
        setSpeedTest(progress);
      }, controller.signal);

      if (finalState.ok) {
        toast.success(
          'اكتمل فحص السرعة',
          `التحميل ${finalState.downloadSpeed} Mbps | الرفع ${finalState.uploadSpeed} Mbps`
        );
      } else if (finalState.stage === 'error' && finalState.error) {
        toast.error('فشل فحص السرعة', finalState.error);
      }
    } finally {
      if (speedAbortRef.current === controller) {
        speedAbortRef.current = null;
      }
      setIsSpeedRunning(false);
    }
  };

  const categoryStats = useMemo(
    () => categoryTargets.map((t) => summarizePingStats(t, samplesMap[t.id] ?? [])),
    [categoryTargets, samplesMap]
  );

  const allStats = useMemo(
    () => allTargets.map((t) => summarizePingStats(t, samplesMap[t.id] ?? [])),
    [allTargets, samplesMap]
  );

  const selectedStat = useMemo(
    () => categoryStats.find((s) => s.targetId === selectedTargetId) ?? categoryStats[0] ?? null,
    [categoryStats, selectedTargetId]
  );

  const quality = useMemo(
    () => assessNetworkQuality(allStats, speedTest.ok ? speedTest.downloadSpeed : 0),
    [allStats, speedTest.ok, speedTest.downloadSpeed]
  );

  const categoryTabs: Array<{ id: PingTargetCategory; label: string; count: number }> = useMemo(
    () => [
      {
        id: 'eu_cloud',
        label: 'سيرفرات أوروبا للألعاب والسحابة',
        count: allTargets.filter((t) => t.category === 'eu_cloud').length,
      },
      {
        id: 'mena_dns',
        label: 'الشرق الأوسط و DNS',
        count: allTargets.filter((t) => t.category === 'mena_dns').length,
      },
      {
        id: 'gateway',
        label: 'بوابة الراوتر',
        count: allTargets.filter((t) => t.category === 'gateway').length,
      },
    ],
    [allTargets]
  );

  const isRouterTelemetryAvailable =
    connection.mode === 'demo' || connection.phase === 'AUTHENTICATED';

  const speedStageLabel: Record<SpeedTestState['stage'], string> = {
    idle: 'جاهز للفحص',
    ping: 'جاري قياس زمن الاستجابة (TCP Ping)...',
    download: 'جاري قياس سرعة التحميل...',
    upload: 'جاري قياس سرعة الرفع...',
    completed: 'اكتمل الفحص بنجاح',
    error: 'تعذر إكمال الفحص',
  };

  return (
    <AuthGate requireAuth={false} title="تشخيص الشبكة وفحص السرعة">
      <div className="space-y-6 animate-fade-in">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-black text-white flex items-center gap-2.5">
              <Activity className="text-cyan-400" size={22} />
              <span>تشخيص الشبكة والبنق وسرعة الاتصال</span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              فحص TCP SYN-ACK حقيقي لسيرفرات الألعاب والسحابة وقياس سرعة الإنترنت عبر Cloudflare
            </p>
          </div>

          {!isRouterTelemetryAvailable && (
            <Link
              to="/system"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-950/50 border border-amber-500/30 text-amber-300 text-xs font-bold hover:bg-amber-900/40 transition-colors self-start"
            >
              <Info size={14} className="shrink-0" />
              <span>عداد بيانات الراوتر يتطلب تسجيل الدخول</span>
            </Link>
          )}
        </div>

        {/* Row 1: Honest Network Quality Card + Speed Test Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Honest Network Quality Card */}
          <div className="lg:col-span-5 bg-slate-900/85 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold text-slate-400 block">
                  تقييم جودة الاتصال الفعلي
                </span>
                <h2 className="text-lg font-black text-white mt-0.5">{quality.label}</h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  {quality.description}
                </p>
              </div>
              <div
                className="w-16 h-16 rounded-2xl flex flex-col items-center justify-center shrink-0 border font-black"
                style={{
                  borderColor: `${quality.color}55`,
                  backgroundColor: `${quality.color}18`,
                  color: quality.color,
                }}
              >
                <span className="text-2xl leading-none data-ltr">{quality.grade}</span>
                {quality.score !== null && (
                  <span className="text-[10px] mt-1 opacity-85 data-ltr">{quality.score}/100</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { key: 'الألعاب', item: quality.gamingStatus },
                { key: 'البث', item: quality.streamingStatus },
                { key: 'المكالمات', item: quality.voiceStatus },
                { key: 'التصفح', item: quality.browsingStatus },
              ].map(({ key, item }) => (
                <div
                  key={key}
                  className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] text-slate-400 font-bold">{key}</span>
                    {quality.score === null ? (
                      <span className="w-2 h-2 rounded-full bg-slate-600" />
                    ) : item.ok ? (
                      <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle size={13} className="text-amber-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-200 mt-1 truncate">{item.label}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate data-ltr">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Honest Speed Test Card */}
          <div className="lg:col-span-7 bg-slate-900/85 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <Gauge size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-black text-white">فحص سرعة الإنترنت</h2>
                    {(connection.mode === 'demo' || speedTest.isDemo) && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 border border-amber-500/40 text-amber-300">
                        محاكاة تجريبية (Demo)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">{speedStageLabel[speedTest.stage]}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartSpeedTest}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors ${
                  isSpeedRunning
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                }`}
              >
                {isSpeedRunning ? (
                  <>
                    <Square size={14} />
                    <span>إلغاء الفحص</span>
                  </>
                ) : (
                  <>
                    <Play size={14} />
                    <span>بدء فحص السرعة</span>
                  </>
                )}
              </button>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {isSpeedRunning && speedTest.instantSpeed > 0
                    ? `السرعة اللحظية: ${speedTest.instantSpeed} Mbps`
                    : speedTest.stage === 'completed'
                      ? 'اكتمل القياس بنجاح'
                      : 'Cloudflare Speed Edge'}
                </span>
                <span className="font-mono data-ltr">{speedTest.progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    speedTest.stage === 'error'
                      ? 'bg-rose-500'
                      : speedTest.stage === 'completed'
                        ? 'bg-emerald-500'
                        : 'bg-cyan-500'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, speedTest.progress))}%` }}
                />
              </div>
            </div>

            {/* Honest Error Card when Live Speed Test fails */}
            {speedTest.stage === 'error' && speedTest.error && (
              <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-3 flex items-start gap-2.5 text-xs text-rose-200">
                <XCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-rose-300">فشل قياس السرعة الفعلي</p>
                  <p className="text-[11px] text-rose-200/90 mt-0.5">{speedTest.error}</p>
                </div>
              </div>
            )}

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <ArrowDown size={13} className="text-cyan-400" />
                  التحميل
                </span>
                <p className="text-lg font-black text-cyan-300 mt-1 data-ltr">
                  {speedTest.downloadSpeed > 0 ? speedTest.downloadSpeed.toFixed(1) : '—'}
                  <span className="text-[10px] font-bold text-slate-500 ml-1">Mbps</span>
                </p>
                {speedTest.peakDownload > 0 && (
                  <span className="text-[10px] text-slate-500 data-ltr">
                    ذروة {speedTest.peakDownload.toFixed(1)}
                  </span>
                )}
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <ArrowUp size={13} className="text-purple-400" />
                  الرفع
                </span>
                <p className="text-lg font-black text-purple-300 mt-1 data-ltr">
                  {speedTest.uploadSpeed > 0 ? speedTest.uploadSpeed.toFixed(1) : '—'}
                  <span className="text-[10px] font-bold text-slate-500 ml-1">Mbps</span>
                </p>
                {speedTest.peakUpload > 0 && (
                  <span className="text-[10px] text-slate-500 data-ltr">
                    ذروة {speedTest.peakUpload.toFixed(1)}
                  </span>
                )}
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <span className="text-[11px] text-slate-400 block">البنق (1.1.1.1)</span>
                <p className="text-lg font-black text-emerald-300 mt-1 data-ltr">
                  {speedTest.ping !== null ? speedTest.ping.toFixed(1) : '—'}
                  <span className="text-[10px] font-bold text-slate-500 ml-1">ms</span>
                </p>
                <span className="text-[10px] text-slate-500">TCP 443</span>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <span className="text-[11px] text-slate-400 block">التذبذب (Jitter)</span>
                <p className="text-lg font-black text-amber-300 mt-1 data-ltr">
                  {speedTest.ping !== null ? speedTest.jitter.toFixed(1) : '—'}
                  <span className="text-[10px] font-bold text-slate-500 ml-1">ms</span>
                </p>
                <span className="text-[10px] text-slate-500">ثبات المسار</span>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: Controlled TCP Ping Monitor */}
        <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-white flex items-center gap-2">
                <Server size={18} className="text-cyan-400" />
                <span>مراقب البنق الإقليمي (TCP SYN-ACK)</span>
                {isMonitoring && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    قيد الفحص (كل 3 ثوانٍ)
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                متوقف افتراضياً للحفاظ على استقرار الشبكة — يتم فحص الفئة المحددة فقط بحد أقصى 4 سيرفرات متزامنة
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMonitor}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  isMonitoring
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {isMonitoring ? <Square size={14} /> : <Play size={14} />}
                <span>{isMonitoring ? 'إيقاف الفحص' : 'بدء فحص البنق'}</span>
              </button>

              <button
                type="button"
                onClick={handleSingleProbe}
                disabled={isMonitoring || isSingleProbing}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw size={14} className={isSingleProbing ? 'animate-spin' : ''} />
                <span>فحص مرة واحدة</span>
              </button>

              <button
                type="button"
                onClick={handleClearPing}
                disabled={Object.keys(samplesMap).length === 0}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 transition-colors"
                title="تصفير القراءات"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
            {categoryTabs.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleCategorySwitch(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors border ${
                    active
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-900 text-[10px] font-mono data-ltr">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Targets Grid (lightweight cards without backdrop-blur for 60fps Android scrolling) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {categoryStats.map((stat) => {
              const target = categoryTargets.find((t) => t.id === stat.targetId);
              const isSelected = selectedStat?.targetId === stat.targetId;
              return (
                <button
                  key={stat.targetId}
                  type="button"
                  onClick={() => setSelectedTargetId(stat.targetId)}
                  className={`text-right p-3.5 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-slate-800/90 border-cyan-500/50'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-start gap-1.5">
                        <span className="mt-0.5 shrink-0">{target && getTargetIcon(target.iconType)}</span>
                        <span className="text-xs font-bold text-slate-100 leading-snug break-words">
                          <bdi>{stat.targetName}</bdi>
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 block mt-0.5 truncate data-ltr">
                        {stat.targetHost}:{stat.port}
                      </span>
                    </div>

                    <div className="text-left shrink-0">
                      <span
                        className="text-base font-black data-ltr block leading-none"
                        style={{ color: stat.color }}
                      >
                        {stat.currentLatency !== null
                          ? `${stat.currentLatency} ms`
                          : stat.totalSent > 0
                            ? 'انقطاع'
                            : '—'}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        {stat.qualityLabel}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 mt-3 pt-2.5 border-t border-slate-800/80 text-[10px]">
                    <div>
                      <span className="text-slate-500 block">المتوسط</span>
                      <span className="text-slate-200 font-bold data-ltr">
                        {stat.avgLatency !== null ? `${stat.avgLatency}ms` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">الأدنى</span>
                      <span className="text-emerald-300 font-bold data-ltr">
                        {stat.minLatency !== null ? `${stat.minLatency}ms` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">التذبذب</span>
                      <span className="text-amber-300 font-bold data-ltr">
                        {stat.totalReceived >= 2 ? `${stat.jitter}ms` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">الفقد</span>
                      <span
                        className={`font-bold data-ltr ${
                          stat.packetLoss > 0 ? 'text-rose-400' : 'text-slate-300'
                        }`}
                      >
                        {stat.totalSent > 0 ? `${stat.packetLoss}%` : '—'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Target History Chart */}
          {selectedStat && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-slate-200">
                    سجل استجابة: {selectedStat.targetName}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    المرسل: {selectedStat.totalSent} | المستلم: {selectedStat.totalReceived} | أقصى
                    زمن: {selectedStat.maxLatency !== null ? `${selectedStat.maxLatency} ms` : '—'}
                  </p>
                </div>
                <span
                  className="text-xs font-bold px-2.5 py-1 rounded-lg border"
                  style={{
                    color: selectedStat.color,
                    borderColor: `${selectedStat.color}44`,
                    backgroundColor: `${selectedStat.color}15`,
                  }}
                >
                  {selectedStat.qualityLabel}
                </span>
              </div>
              <PingHistoryChart stat={selectedStat} />
            </div>
          )}
        </div>

        {/* Row 3: Real-time Router Traffic Monitor */}
        <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <Wifi size={18} />
              </div>
              <div>
                <h2 className="text-sm font-black text-white">حركة البيانات اللحظية للراوتر</h2>
                <p className="text-[11px] text-slate-400">
                  تُخزن القراءات بالبايت/ثانية وتُحوّل تلقائياً عند تغيير الوحدة
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1 self-start">
              {(['Mbps', 'MB/s'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setTrafficUnit(unit)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors data-ltr ${
                    trafficUnit === unit
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>

          {!isRouterTelemetryAvailable ? (
            <div className="bg-slate-950/70 border border-dashed border-slate-700 rounded-xl p-6 text-center space-y-2">
              <p className="text-xs font-bold text-slate-300">
                عرض حركة البيانات الحية يتطلب تسجيل الدخول للراوتر
              </p>
              <p className="text-[11px] text-slate-500">
                يمكنك الاستمرار في استخدام فحص البنق وفحص السرعة أعلاه، أو تسجيل الدخول من صفحة إعدادات النظام.
              </p>
              <Link
                to="/system"
                className="inline-flex items-center gap-1.5 mt-1 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors"
              >
                الانتقال لتسجيل الدخول
              </Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <span className="text-[11px] text-slate-400 block">سرعة التحميل الحالية</span>
                  <span className="text-sm font-black text-cyan-300 data-ltr mt-1 block">
                    {traffic
                      ? formatSpeed(traffic.currentDownloadRate, trafficUnit === 'Mbps')
                      : '—'}
                  </span>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <span className="text-[11px] text-slate-400 block">سرعة الرفع الحالية</span>
                  <span className="text-sm font-black text-purple-300 data-ltr mt-1 block">
                    {traffic
                      ? formatSpeed(traffic.currentUploadRate, trafficUnit === 'Mbps')
                      : '—'}
                  </span>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <span className="text-[11px] text-slate-400 block">استهلاك الجلسة الحالية</span>
                  <span className="text-sm font-black text-emerald-300 data-ltr mt-1 block">
                    {traffic
                      ? formatBytes((traffic.currentDownload || 0) + (traffic.currentUpload || 0))
                      : '—'}
                  </span>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <span className="text-[11px] text-slate-400 block">مدة الاتصال</span>
                  <span className="text-sm font-black text-amber-300 data-ltr mt-1 block">
                    {traffic ? formatTime(traffic.currentConnectTime) : '—'}
                  </span>
                </div>
              </div>

              <TrafficChart points={trafficHistory} unit={trafficUnit} />
            </>
          )}
        </div>
      </div>
    </AuthGate>
  );
}
