import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Activity,
  Wifi,
  ArrowDown,
  ArrowUp,
  Gauge,
  Zap,
  Play,
  Square,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Server,
  Globe,
  ShieldCheck,
  Gamepad2,
  Tv,
  PhoneCall,
  Plus,
  Trash2,
  Sparkles,
  Search,
  Trophy,
  Swords,
  Flame,
} from 'lucide-react';
import { useApp } from '../App';
import { formatBytes, formatSpeed } from '../utils/dataFormat';
import {
  DEFAULT_PING_TARGETS,
  pingSingleTarget,
  summarizePingStats,
  executeSpeedTest,
  assessNetworkQuality,
  type PingTarget,
  type PingSample,
  type PingStats,
  type SpeedTestState,
  type NetworkQualityAssessment,
} from '../utils/pingDiagnostics';

interface TrafficChartPoint {
  time: string;
  downloadRate: number; // in current unit (Mbps or MB/s)
  uploadRate: number;
  rawDownload: number; // bytes/sec
  rawUpload: number; // bytes/sec
}

// Visual Speed Tachometer Gauge Component
function SpeedGauge({
  speed,
  maxSpeed = 300,
  stage,
  progress,
}: {
  speed: number;
  maxSpeed?: number;
  stage: string;
  progress: number;
}) {
  const size = 260;
  const strokeWidth = 16;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = radius * 2 * Math.PI;

  // Tachometer sweep from 145 deg to 395 deg (250 degrees sweep)
  const arcLength = circumference * 0.72;
  const clampedSpeed = Math.max(0, Math.min(maxSpeed, speed));
  const percent = clampedSpeed / maxSpeed;
  const strokeDashoffset = arcLength - arcLength * percent;

  // Color changes based on current speed
  let activeColor = '#06b6d4'; // Cyan default
  if (speed > 150) activeColor = '#10b981'; // Emerald
  else if (speed > 75) activeColor = '#06b6d4'; // Cyan
  else if (speed > 25) activeColor = '#3b82f6'; // Blue
  else if (speed > 5) activeColor = '#8b5cf6'; // Purple
  else activeColor = '#64748b'; // Slate

  return (
    <div className="relative flex flex-col items-center justify-center">
      {/* Background radial glow */}
      <div
        className="absolute w-44 h-44 rounded-full blur-3xl opacity-25 pointer-events-none transition-all duration-500"
        style={{ backgroundColor: activeColor }}
      />

      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          className="transform -rotate-[130deg]"
          viewBox={`0 0 ${size} ${size}`}
        >
          <defs>
            <linearGradient id="speedMeterGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="50%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
            <filter id="gaugeGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Outer subtle tick circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius + 8}
            stroke="#1e293b"
            strokeWidth={1.5}
            fill="transparent"
            strokeDasharray="3 6"
          />

          {/* Background Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#0b1324"
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />

          {/* Active Progress Arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="url(#speedMeterGradient)"
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-200 ease-out"
            filter="url(#gaugeGlow)"
          />
        </svg>

        {/* Center Readout Content */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none pointer-events-none">
          <span className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">
            {stage === 'download' ? 'سرعة التنزيل' : stage === 'upload' ? 'سرعة الرفع' : 'السرعة اللحظية'}
          </span>
          <div
            className="text-4xl sm:text-5xl font-mono font-black text-white tracking-tight drop-shadow-md"
            style={{ direction: 'ltr', fontVariantNumeric: 'tabular-nums' }}
          >
            {speed > 0 ? speed.toFixed(1) : '0.0'}
          </div>
          <div className="flex items-center gap-1 mt-1">
            <span className="text-xs font-mono font-bold text-cyan-400 tracking-wider">
              Mbps
            </span>
            <span className="text-[10px] text-gray-400">
              (ميجابت/ث)
            </span>
          </div>

          {/* Small progress badge */}
          {stage !== 'idle' && stage !== 'completed' && (
            <div className="mt-2 text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-300">
              {progress}%
            </div>
          )}
        </div>
      </div>

      {/* Dynamic Scale Markers */}
      <div className="w-56 flex justify-between items-center text-[10px] font-mono text-gray-400 -mt-4 px-2">
        <span>0</span>
        <span>75</span>
        <span>150</span>
        <span>225</span>
        <span>300+</span>
      </div>
    </div>
  );
}

export default function Diagnostics() {
  const { api, host, isDemo, setIsDemo } = useApp();

  // Custom Targets state
  const [customTargets, setCustomTargets] = useState<PingTarget[]>([]);

  // Compute full target list (default targets with dynamic gateway IP + custom targets)
  const targets = useMemo<PingTarget[]>(() => {
    const base = DEFAULT_PING_TARGETS.map(t =>
      t.id === 'gateway' ? { ...t, ip: host } : t
    );
    return [...base, ...customTargets];
  }, [host, customTargets]);

  // Ping sampling & monitoring state
  const [samplesMap, setSamplesMap] = useState<Record<string, PingSample[]>>({});
  const [isPingMonitoring, setIsPingMonitoring] = useState(true);
  const [pingIntervalMs, setPingIntervalMs] = useState(2000);
  const [isPingingOnce, setIsPingingOnce] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'all' | 'gaming' | 'frankfurt' | 'dns' | 'custom'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Custom Target Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTargetName, setNewTargetName] = useState('');
  const [newTargetIp, setNewTargetIp] = useState('');
  const [targetError, setTargetError] = useState('');

  // Interactive Speed Test state
  const [speedState, setSpeedState] = useState<SpeedTestState>({
    stage: 'idle',
    progress: 0,
    ping: 0,
    jitter: 0,
    downloadSpeed: 0,
    uploadSpeed: 0,
    instantSpeed: 0,
    peakDownload: 0,
    peakUpload: 0,
    bytesDownloaded: 0,
    bytesUploaded: 0,
    elapsedTime: 0,
  });
  const speedTestAbortRef = useRef<AbortController | null>(null);

  // Live Bandwidth Traffic Chart state
  const [trafficHistory, setTrafficHistory] = useState<TrafficChartPoint[]>([]);
  const [trafficUnit, setTrafficUnit] = useState<'mbps' | 'mbs'>('mbps');
  const [isTrafficPaused, setIsTrafficPaused] = useState(false);
  const [sessionPeakDownload, setSessionPeakDownload] = useState(0);
  const [sessionPeakUpload, setSessionPeakUpload] = useState(0);
  const [totalDownloadedSession, setTotalDownloadedSession] = useState(0);
  const [totalUploadedSession, setTotalUploadedSession] = useState(0);

  const isMountedRef = useRef(true);
  const isPingingRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (speedTestAbortRef.current) {
        speedTestAbortRef.current.abort();
      }
    };
  }, []);

  // Ping single target and update sample window
  const performPingForTarget = useCallback(
    async (target: PingTarget) => {
      const latency = await pingSingleTarget(target, isDemo, host);
      if (!isMountedRef.current) return;

      const sample: PingSample = {
        timestamp: Date.now(),
        latency,
        success: latency !== null,
      };

      setSamplesMap(prev => {
        const existing = prev[target.id] || [];
        const next = [...existing, sample].slice(-40); // keep last 40 samples
        return { ...prev, [target.id]: next };
      });
    },
    [isDemo, host]
  );

  // Ping all active targets
  const pingAllTargets = useCallback(async () => {
    if (isPingingRef.current) return;
    isPingingRef.current = true;
    try {
      await Promise.all(targets.map(t => performPingForTarget(t)));
    } finally {
      isPingingRef.current = false;
    }
  }, [targets, performPingForTarget]);

  // Periodic Ping Monitor Effect
  useEffect(() => {
    if (!isPingMonitoring) return;

    // Initial ping
    pingAllTargets();

    const intervalId = setInterval(() => {
      if (isMountedRef.current) {
        pingAllTargets();
      }
    }, pingIntervalMs);

    return () => clearInterval(intervalId);
  }, [isPingMonitoring, pingIntervalMs, pingAllTargets]);

  // Manual Ping Once action
  const handlePingOnce = async () => {
    setIsPingingOnce(true);
    await pingAllTargets();
    if (isMountedRef.current) {
      setIsPingingOnce(false);
    }
  };

  // Reset all ping records
  const handleResetPingHistory = () => {
    setSamplesMap({});
  };

  // Add Custom Target
  const handleAddTarget = () => {
    const name = newTargetName.trim();
    const ip = newTargetIp.trim();
    if (!name || !ip) {
      setTargetError('يرجى ملء جميع الحقول المطلوبة');
      return;
    }
    const newTarget: PingTarget = {
      id: `custom_${Date.now()}`,
      name,
      ip,
      category: 'custom',
      description: `خادم مخصص (${ip})`,
      iconType: 'globe',
    };
    setCustomTargets(prev => [...prev, newTarget]);
    setShowAddModal(false);
    setNewTargetName('');
    setNewTargetIp('');
    setTargetError('');
  };

  // Remove custom target
  const handleRemoveTarget = (id: string) => {
    setCustomTargets(prev => prev.filter(t => t.id !== id));
    setSamplesMap(prev => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  // Speed Test Handlers
  const handleStartSpeedTest = async () => {
    if (speedState.stage === 'download' || speedState.stage === 'upload' || speedState.stage === 'ping') {
      return;
    }

    speedTestAbortRef.current = new AbortController();
    try {
      await executeSpeedTest(
        (updated: SpeedTestState) => {
          if (isMountedRef.current) {
            setSpeedState(updated);
          }
        },
        isDemo,
        speedTestAbortRef.current.signal
      );
    } catch (e) {
      console.error('Speed test error:', e);
    }
  };

  const handleStopSpeedTest = () => {
    if (speedTestAbortRef.current) {
      speedTestAbortRef.current.abort();
      speedTestAbortRef.current = null;
    }
    setSpeedState(prev => ({
      ...prev,
      stage: 'idle',
      progress: 0,
      instantSpeed: 0,
    }));
  };

  // Periodic Traffic Stats Polling for Live Chart
  useEffect(() => {
    const fetchTraffic = async () => {
      if (isTrafficPaused) return;

      try {
        let dlRateBytes = 0;
        let ulRateBytes = 0;

        if (isDemo) {
          // Dynamic realistic simulation
          const now = Date.now() / 1000;
          const baseDl = 18000000; // ~18 MB/s
          const baseUl = 4500000;  // ~4.5 MB/s
          const variation = Math.sin(now * 1.5) * 6000000 + (Math.random() - 0.5) * 4000000;
          dlRateBytes = Math.max(1000000, Math.round(baseDl + variation));
          ulRateBytes = Math.max(400000, Math.round(baseUl + variation * 0.25));
        } else {
          // Real mode from router
          const stats = await api.getTrafficStats().catch(() => null);
          if (stats) {
            dlRateBytes = stats.currentDownloadRate || 0;
            ulRateBytes = stats.currentUploadRate || 0;
            if (stats.currentDownload) setTotalDownloadedSession(stats.currentDownload);
            if (stats.currentUpload) setTotalUploadedSession(stats.currentUpload);
          }
        }

        if (!isMountedRef.current) return;

        // Convert to display units
        const dlVal =
          trafficUnit === 'mbps'
            ? Math.round(((dlRateBytes * 8) / 1000000) * 10) / 10
            : Math.round((dlRateBytes / (1024 * 1024)) * 10) / 10;

        const ulVal =
          trafficUnit === 'mbps'
            ? Math.round(((ulRateBytes * 8) / 1000000) * 10) / 10
            : Math.round((ulRateBytes / (1024 * 1024)) * 10) / 10;

        setSessionPeakDownload(prev => Math.max(prev, dlRateBytes));
        setSessionPeakUpload(prev => Math.max(prev, ulRateBytes));

        const now = new Date();
        const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now
          .getMinutes()
          .toString()
          .padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;

        const point: TrafficChartPoint = {
          time: timeStr,
          downloadRate: dlVal,
          uploadRate: ulVal,
          rawDownload: dlRateBytes,
          rawUpload: ulRateBytes,
        };

        setTrafficHistory(prev => [...prev.slice(-35), point]);
      } catch (err) {
        console.error('Traffic poll error:', err);
      }
    };

    fetchTraffic();
    const interval = setInterval(fetchTraffic, isDemo ? 1000 : 1500);
    return () => clearInterval(interval);
  }, [api, isDemo, isTrafficPaused, trafficUnit]);

  // Compute stats for each target
  const targetStats: PingStats[] = targets.map(t => {
    const samples = samplesMap[t.id] || [];
    return summarizePingStats(t, samples);
  });

  // Global aggregates across all targets
  const allValidLatencies = targetStats
    .filter(s => s.currentLatency !== null)
    .map(s => s.currentLatency as number);

  const avgOverallPing =
    allValidLatencies.length > 0
      ? Math.round(
          (allValidLatencies.reduce((a, b) => a + b, 0) / allValidLatencies.length) * 10
        ) / 10
      : 0;

  const avgOverallJitter =
    targetStats.length > 0
      ? Math.round(
          (targetStats.reduce((acc, t) => acc + t.jitter, 0) / targetStats.length) * 10
        ) / 10
      : 0;

  const totalSentGlobal = targetStats.reduce((acc, t) => acc + t.totalSent, 0);
  const totalReceivedGlobal = targetStats.reduce((acc, t) => acc + t.totalReceived, 0);
  const globalPacketLoss =
    totalSentGlobal > 0
      ? Math.round(
          (Math.max(0, totalSentGlobal - totalReceivedGlobal) / totalSentGlobal) * 1000
        ) / 10
      : 0;

  // Assess connection quality
  const assessment: NetworkQualityAssessment = assessNetworkQuality(
    avgOverallPing || 20,
    avgOverallJitter || 1.5,
    globalPacketLoss,
    speedState.downloadSpeed
  );

  // Filtered target stats based on active category and search query
  const filteredStats = useMemo(() => {
    return targetStats.filter(stat => {
      // 1. Category filter
      if (activeCategory === 'gaming' && stat.category !== 'gaming') return false;
      if (activeCategory === 'dns' && stat.category !== 'dns') return false;
      if (activeCategory === 'custom' && stat.category !== 'custom') return false;
      if (activeCategory === 'frankfurt') {
        const isFrankfurt =
          stat.region?.includes('فرانكفورت') ||
          stat.region?.includes('ألمانيا') ||
          stat.targetName.includes('فرانكفورت');
        if (!isFrankfurt) return false;
      }

      // 2. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesName = stat.targetName.toLowerCase().includes(q);
        const matchesIp = stat.targetIp.toLowerCase().includes(q);
        const matchesGame = stat.gameTitle?.toLowerCase().includes(q) || false;
        const matchesRegion = stat.region?.toLowerCase().includes(q) || false;
        if (!matchesName && !matchesIp && !matchesGame && !matchesRegion) return false;
      }

      return true;
    });
  }, [targetStats, activeCategory, searchQuery]);

  // Gaming Performance Overview stats
  const gamingOverview = useMemo(() => {
    const list = targetStats.filter(s => s.category === 'gaming');
    const valid = list
      .filter(s => s.currentLatency !== null)
      .map(s => s.currentLatency as number);
    const bestPing = valid.length > 0 ? Math.min(...valid) : null;
    const bestTarget = list.find(s => s.currentLatency === bestPing);

    const frankfurtServers = list.filter(
      s =>
        s.region?.includes('فرانكفورت') ||
        s.region?.includes('ألمانيا') ||
        s.targetName.includes('فرانكفورت')
    );
    const validFrankfurt = frankfurtServers
      .filter(s => s.currentLatency !== null)
      .map(s => s.currentLatency as number);
    const bestFrankfurtPing = validFrankfurt.length > 0 ? Math.min(...validFrankfurt) : null;
    const bestFrankfurtTarget = frankfurtServers.find(s => s.currentLatency === bestFrankfurtPing);

    const londonServers = list.filter(
      s =>
        s.region?.includes('لندن') ||
        s.region?.includes('بريطانيا') ||
        s.targetName.includes('لندن')
    );
    const validLondon = londonServers
      .filter(s => s.currentLatency !== null)
      .map(s => s.currentLatency as number);
    const bestLondonPing = validLondon.length > 0 ? Math.min(...validLondon) : null;
    const bestLondonTarget = londonServers.find(s => s.currentLatency === bestLondonPing);

    return {
      totalCount: list.length,
      bestPing,
      bestServerName: bestTarget?.targetName || 'بانتظار الفحص',
      bestGame: bestTarget?.gameTitle || '',
      bestFrankfurtPing,
      bestFrankfurtServerName: bestFrankfurtTarget?.targetName || 'بانتظار الفحص',
      bestLondonPing,
      bestLondonServerName: bestLondonTarget?.targetName || 'بانتظار الفحص',
    };
  }, [targetStats]);

  // Counts for Category Badges
  const counts = useMemo(() => {
    const gaming = targetStats.filter(s => s.category === 'gaming').length;
    const dns = targetStats.filter(s => s.category === 'dns').length;
    const custom = targetStats.filter(s => s.category === 'custom').length;
    const frankfurt = targetStats.filter(
      s =>
        s.region?.includes('فرانكفورت') ||
        s.region?.includes('ألمانيا') ||
        s.targetName.includes('فرانكفورت')
    ).length;
    return { all: targetStats.length, gaming, dns, custom, frankfurt };
  }, [targetStats]);

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Add Custom Target Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-[#334155] rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <h3 className="text-base font-bold text-cyan-400 mb-2 flex items-center gap-2">
              <Plus size={18} /> إضافة خادم مخصص لفحص الـ Ping
            </h3>
            <p className="text-xs text-gray-400 mb-4">
              أدخل اسم وعنوان IP أو نطاق الخادم (مثال: سيرفر لعبة أو خادم DNS خاص)
            </p>

            <div className="space-y-3 mb-4">
              <div>
                <label className="text-xs text-gray-300 font-bold block mb-1">
                  اسم الخادم أو الخدمة:
                </label>
                <input
                  type="text"
                  value={newTargetName}
                  onChange={e => setNewTargetName(e.target.value)}
                  placeholder="مثال: Quad9 DNS أو سيرفر الرياض"
                  className="w-full bg-[#0b1324] border border-[#334155] rounded-xl px-3.5 py-2.5 text-sm text-gray-200 outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs text-gray-300 font-bold block mb-1">
                  عنوان IP أو النطاق:
                </label>
                <input
                  type="text"
                  value={newTargetIp}
                  onChange={e => setNewTargetIp(e.target.value)}
                  placeholder="9.9.9.9 أو ping.example.com"
                  dir="ltr"
                  className="w-full bg-[#0b1324] border border-[#334155] rounded-xl px-3.5 py-2.5 text-sm font-mono text-cyan-300 outline-none focus:border-cyan-500"
                />
              </div>

              {targetError && (
                <p className="text-xs text-rose-400 font-bold">{targetError}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-700/50">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleAddTarget}
                className="px-5 py-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 rounded-xl text-xs font-bold text-white shadow-lg shadow-cyan-900/40 transition-all flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} /> إضافة الخادم
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#162032] border border-[#334155]/70 rounded-2xl p-5 shadow-xl relative overflow-hidden">
        <div className="absolute -top-12 -left-12 w-48 h-48 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-cyan-950/80 border border-cyan-500/40 rounded-xl text-cyan-400 shadow-md">
              <Gauge size={24} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                تشخيص الشبكة والسرعة
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-cyan-950/70 border border-cyan-500/40 text-cyan-300">
                  Network Diagnostics
                </span>
              </h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-1">
                فحص فوري ودقيق لزمن الاستجابة (Ping)، الـ Jitter، نسبة فقدان الحزم، واختبار السرعة التفاعلي
              </p>
            </div>
          </div>
        </div>

        {/* Header Badges & Actions */}
        <div className="flex flex-wrap items-center gap-2 relative z-10">
          {/* Mode Pill */}
          <button
            onClick={() => setIsDemo(!isDemo)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              isDemo
                ? 'bg-amber-950/70 border-amber-500/60 text-amber-300'
                : 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
            }`}
            title="تبديل وضع التشغيل"
          >
            {isDemo ? <Sparkles size={14} /> : <ShieldCheck size={14} />}
            <span>{isDemo ? 'وضع التجربة (Demo)' : 'فحص حقيقي للشبكة'}</span>
          </button>

          {/* Gateway IP Pill */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0b1324] border border-slate-700/80 rounded-xl text-xs font-mono text-cyan-300">
            <Server size={14} className="text-gray-400" />
            <span dir="ltr">{host}</span>
          </div>
        </div>
      </div>

      {/* Network Health Assessment Summary Card */}
      <div className="cyber-card p-5 border-cyan-500/20">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-5">
          {/* Left: Grade and Description */}
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-cyan-950/90 to-slate-900 border-2 border-cyan-400/50 shadow-lg shadow-cyan-950/50 shrink-0">
              <span className="text-xs text-cyan-300 font-bold">التقييم</span>
              <span className="text-3xl font-black text-white font-mono tracking-wider">
                {assessment.grade}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-gray-100">
                  {assessment.title}
                </h2>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-cyan-900/40 text-cyan-300 border border-cyan-700/50">
                  {assessment.score}/100
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-1 max-w-xl">
                {assessment.description}
              </p>
            </div>
          </div>

          {/* Right: Key Connection Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t lg:border-t-0 lg:border-r border-slate-700/60 pt-4 lg:pt-0 lg:pr-5">
            <div className="bg-[#0b1324] border border-slate-800 rounded-xl p-3 text-center">
              <span className="text-[11px] text-gray-400 block font-bold">متوسط الـ Ping</span>
              <div className="text-lg font-mono font-black text-cyan-300 mt-0.5" dir="ltr">
                {avgOverallPing > 0 ? `${avgOverallPing} ms` : '-'}
              </div>
            </div>

            <div className="bg-[#0b1324] border border-slate-800 rounded-xl p-3 text-center">
              <span className="text-[11px] text-gray-400 block font-bold">التذبذب (Jitter)</span>
              <div className="text-lg font-mono font-black text-emerald-400 mt-0.5" dir="ltr">
                {avgOverallJitter > 0 ? `${avgOverallJitter} ms` : '-'}
              </div>
            </div>

            <div className="bg-[#0b1324] border border-slate-800 rounded-xl p-3 text-center">
              <span className="text-[11px] text-gray-400 block font-bold">فقد الحزم (Loss)</span>
              <div
                className={`text-lg font-mono font-black mt-0.5 ${
                  globalPacketLoss === 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
                dir="ltr"
              >
                {globalPacketLoss.toFixed(1)}%
              </div>
            </div>

            <div className="bg-[#0b1324] border border-slate-800 rounded-xl p-3 text-center">
              <span className="text-[11px] text-gray-400 block font-bold">الخوادم النشطة</span>
              <div className="text-lg font-mono font-black text-purple-300 mt-0.5" dir="ltr">
                {targetStats.filter(t => t.currentLatency !== null).length}/{targets.length}
              </div>
            </div>
          </div>
        </div>

        {/* Readiness Badges */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 mt-4 pt-4 border-t border-slate-800">
          <div className="flex items-center gap-2 p-2 rounded-xl bg-[#0e1626] border border-slate-800/80">
            <Gamepad2 size={16} className={assessment.gamingStatus.ok ? 'text-emerald-400' : 'text-amber-400'} />
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-gray-200 block truncate">ألعاب الأونلاين</span>
              <span className="text-[10px] text-gray-400 block truncate">{assessment.gamingStatus.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 p-2 rounded-xl bg-[#0e1626] border border-slate-800/80">
            <Tv size={16} className={assessment.streamingStatus.ok ? 'text-emerald-400' : 'text-amber-400'} />
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-gray-200 block truncate">بث الفيديو 4K</span>
              <span className="text-[10px] text-gray-400 block truncate">{assessment.streamingStatus.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 p-2 rounded-xl bg-[#0e1626] border border-slate-800/80">
            <PhoneCall size={16} className={assessment.voiceStatus.ok ? 'text-emerald-400' : 'text-amber-400'} />
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-gray-200 block truncate">المكالمات والـ VoIP</span>
              <span className="text-[10px] text-gray-400 block truncate">{assessment.voiceStatus.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 p-2 rounded-xl bg-[#0e1626] border border-slate-800/80">
            <Globe size={16} className={assessment.browsingStatus.ok ? 'text-emerald-400' : 'text-amber-400'} />
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-gray-200 block truncate">تصفح المواقع</span>
              <span className="text-[10px] text-gray-400 block truncate">{assessment.browsingStatus.label}</span>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 1: LIVE PING CARDS */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-gray-100 flex items-center gap-2">
              <Activity className="text-cyan-400" size={19} />
              فحص زمن الاستجابة والـ Ping المباشر
            </h2>
            <p className="text-xs text-gray-400">
              متابعة حية ودقيقة لخوادم الألعاب الأوروبية (فرانكفورت، لندن، أمستردام، باريس)، وخوادم DNS والشبكة
            </p>
          </div>

          {/* Controls Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Frequency Selector */}
            <div className="flex items-center bg-[#0b1324] border border-slate-700 rounded-xl p-0.5 text-xs">
              <button
                onClick={() => setPingIntervalMs(1000)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  pingIntervalMs === 1000 ? 'bg-cyan-600 text-white shadow-sm' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                1ث
              </button>
              <button
                onClick={() => setPingIntervalMs(2000)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  pingIntervalMs === 2000 ? 'bg-cyan-600 text-white shadow-sm' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                2ث
              </button>
              <button
                onClick={() => setPingIntervalMs(3000)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  pingIntervalMs === 3000 ? 'bg-cyan-600 text-white shadow-sm' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                3ث
              </button>
            </div>

            {/* Toggle Monitor */}
            <button
              onClick={() => setIsPingMonitoring(!isPingMonitoring)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                isPingMonitoring
                  ? 'bg-cyan-950/80 border-cyan-500/60 text-cyan-300'
                  : 'bg-[#0b1324] border-slate-700 text-gray-400 hover:bg-[#1e293b]'
              }`}
            >
              {isPingMonitoring ? <Square size={13} /> : <Play size={13} />}
              <span>{isPingMonitoring ? 'إيقاف المراقبة' : 'بدء المراقبة'}</span>
            </button>

            {/* Ping Once */}
            <button
              onClick={handlePingOnce}
              disabled={isPingingOnce}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-slate-700 text-gray-300 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
              title="فحص فوري الآن"
            >
              <RefreshCw size={13} className={isPingingOnce ? 'animate-spin' : ''} />
              <span>فحص الآن</span>
            </button>

            {/* Reset History */}
            <button
              onClick={handleResetPingHistory}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-slate-700 text-gray-300 rounded-xl text-xs font-bold transition-colors"
              title="تفريغ السجلات"
            >
              <RotateCcw size={13} />
              <span>تفريغ</span>
            </button>

            {/* Add Target */}
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 rounded-xl text-xs font-bold transition-colors"
              title="إضافة خادم مخصص"
            >
              <Plus size={14} />
              <span>إضافة خادم</span>
            </button>
          </div>
        </div>

        {/* Specialized Gaming Performance Overview Banner */}
        <div className="bg-gradient-to-r from-purple-950/70 via-indigo-950/60 to-cyan-950/70 border border-purple-500/30 rounded-2xl p-4 shadow-xl flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-purple-600/20 border border-purple-400/40 flex items-center justify-center text-purple-300 shrink-0 shadow-lg shadow-purple-950/50">
              <Trophy size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-gray-100 flex items-center gap-1.5">
                  <Gamepad2 size={16} className="text-purple-400" />
                  أداء خوادم الألعاب الأوروبية (European Gaming Ping)
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-900/50 border border-purple-400/40 text-purple-300">
                  {gamingOverview.totalCount} سيرفر ألعاب في أوروبا
                </span>
              </div>
              <p className="text-xs text-gray-300/80 mt-0.5">
                قياس مباشر ودقيق لزمن الاستجابة الحقيقي (RTT) إلى خوادم ألعاب أوروبا (فرانكفورت، لندن، أمستردام، باريس، إيرلندا)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-end">
            {/* Best Gaming Ping Badge */}
            <div className="bg-[#0b1324]/80 border border-purple-500/40 rounded-xl px-3.5 py-2 text-center shrink-0">
              <span className="text-[10px] text-gray-400 block font-bold">أفضل بينك ألعاب</span>
              <div className="text-base font-mono font-black text-emerald-400 flex items-center justify-center gap-1" dir="ltr">
                <span>{gamingOverview.bestPing !== null ? `${gamingOverview.bestPing} ms` : '-'}</span>
                {gamingOverview.bestPing !== null && gamingOverview.bestPing < 120 && (
                  <Flame size={14} className="text-emerald-400" />
                )}
              </div>
            </div>

            {/* Best Frankfurt Server */}
            <div className="bg-[#0b1324]/80 border border-slate-700/80 rounded-xl px-3.5 py-2 text-center shrink-0">
              <span className="text-[10px] text-gray-400 block font-bold">خوادم فرانكفورت 🇩🇪</span>
              <div className="text-base font-mono font-black text-cyan-300" dir="ltr">
                {gamingOverview.bestFrankfurtPing !== null ? `${gamingOverview.bestFrankfurtPing} ms` : '-'}
              </div>
            </div>

            {/* Best London Server */}
            <div className="bg-[#0b1324]/80 border border-slate-700/80 rounded-xl px-3.5 py-2 text-center shrink-0">
              <span className="text-[10px] text-gray-400 block font-bold">خوادم لندن 🇬🇧</span>
              <div className="text-base font-mono font-black text-amber-300" dir="ltr">
                {gamingOverview.bestLondonPing !== null ? `${gamingOverview.bestLondonPing} ms` : '-'}
              </div>
            </div>
          </div>
        </div>

        {/* Categories & Filter Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 bg-[#0e1626] border border-slate-800 p-1 rounded-xl overflow-x-auto text-xs font-bold scrollbar-none">
            <button
              onClick={() => setActiveCategory('all')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shrink-0 ${
                activeCategory === 'all'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-slate-800/60'
              }`}
            >
              <span>🌟 الكل</span>
              <span className="text-[10px] opacity-80 font-mono">({counts.all})</span>
            </button>

            <button
              onClick={() => setActiveCategory('gaming')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shrink-0 ${
                activeCategory === 'gaming'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-slate-800/60'
              }`}
            >
              <Gamepad2 size={13} />
              <span>🎮 سيرفرات ألعاب أوروبا</span>
              <span className="text-[10px] opacity-80 font-mono">({counts.gaming})</span>
            </button>

            <button
              onClick={() => setActiveCategory('frankfurt')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shrink-0 ${
                activeCategory === 'frankfurt'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-slate-800/60'
              }`}
            >
              <span>🇩🇪 خوادم فرانكفورت</span>
              <span className="text-[10px] opacity-80 font-mono">({counts.frankfurt})</span>
            </button>

            <button
              onClick={() => setActiveCategory('dns')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shrink-0 ${
                activeCategory === 'dns'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-slate-800/60'
              }`}
            >
              <span>🌐 DNS والشبكة</span>
              <span className="text-[10px] opacity-80 font-mono">({counts.dns})</span>
            </button>

            {counts.custom > 0 && (
              <button
                onClick={() => setActiveCategory('custom')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shrink-0 ${
                  activeCategory === 'custom'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-slate-800/60'
                }`}
              >
                <span>⚙️ مخصص</span>
                <span className="text-[10px] opacity-80 font-mono">({counts.custom})</span>
              </button>
            )}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute right-3 top-3 text-gray-500 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="بحث عن لعبة أو سيرفر..."
              className="w-full bg-[#0b1324] border border-slate-700/80 rounded-xl pr-9 pl-3.5 py-1.5 text-xs text-gray-200 outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {/* Target Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStats.map(stat => {
            const target = targets.find(t => t.id === stat.targetId);
            const isCustom = stat.category === 'custom';
            const isGaming = stat.category === 'gaming';

            return (
              <div
                key={stat.targetId}
                className={`cyber-card p-4 flex flex-col justify-between relative overflow-hidden group transition-all ${
                  isGaming
                    ? 'border-purple-500/30 hover:border-purple-400/70 hover:shadow-purple-950/30'
                    : 'border-slate-700/60 hover:border-cyan-500/50'
                }`}
              >
                {/* Background glow matching quality color */}
                <div
                  className="absolute -top-10 -right-10 w-28 h-28 rounded-full blur-2xl opacity-15 pointer-events-none transition-all duration-500"
                  style={{ backgroundColor: stat.color }}
                />

                {/* Card Header */}
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`p-2 rounded-xl border ${
                          isGaming
                            ? 'bg-purple-950/60 border-purple-500/50 text-purple-300'
                            : stat.targetId === 'gateway'
                            ? 'bg-cyan-950/60 border-cyan-500/50 text-cyan-300'
                            : 'bg-[#0b1324] border-slate-700 text-cyan-400'
                        }`}
                      >
                        {isGaming ? (
                          <Gamepad2 size={18} />
                        ) : target?.iconType === 'router' ? (
                          <Wifi size={18} />
                        ) : target?.iconType === 'cloudflare' ? (
                          <Zap size={18} />
                        ) : target?.iconType === 'shield' ? (
                          <ShieldCheck size={18} />
                        ) : (
                          <Server size={18} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-gray-100 flex items-center gap-1.5 truncate">
                          {stat.targetName}
                        </h3>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] font-mono text-cyan-400/80 block" dir="ltr">
                            {stat.targetIp}
                          </span>
                          {stat.region && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-gray-400 border border-slate-700/60 shrink-0">
                              {stat.region}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Delete Custom Target */}
                    {isCustom && (
                      <button
                        onClick={() => handleRemoveTarget(stat.targetId)}
                        className="text-gray-500 hover:text-rose-400 p-1 rounded-lg hover:bg-slate-800 transition-colors"
                        title="حذف هذا الخادم"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>

                  {/* Subtitle / Game Title Badge */}
                  {stat.gameTitle && (
                    <div className="mb-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-950/70 border border-purple-500/40 text-purple-300">
                        <Swords size={11} /> {stat.gameTitle}
                      </span>
                    </div>
                  )}

                  {/* Latency Big Readout */}
                  <div className="my-2.5 flex items-baseline justify-between border-y border-slate-800/80 py-2.5">
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase font-bold block">
                        زمن الاستجابة الحالي
                      </span>
                      <div className="flex items-baseline gap-1 mt-0.5">
                        <span
                          className="text-3xl font-mono font-black tracking-tight"
                          style={{ color: stat.color, direction: 'ltr' }}
                        >
                          {stat.currentLatency !== null ? stat.currentLatency : '-'}
                        </span>
                        <span className="text-xs font-mono font-bold text-gray-400">ms</span>
                      </div>
                    </div>

                    {/* Quality Pill */}
                    <div className="text-left">
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full border shadow-sm inline-flex items-center gap-1"
                        style={{
                          color: stat.color,
                          borderColor: stat.color + '55',
                          backgroundColor: stat.color + '15',
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full animate-pulse"
                          style={{ backgroundColor: stat.color }}
                        />
                        {stat.qualityLabel}
                      </span>
                    </div>
                  </div>

                  {/* Sparkline History Bars */}
                  <div className="mb-3">
                    <div className="flex items-center justify-between text-[10px] text-gray-400 mb-1">
                      <span>سجل الـ Ping (آخر 20 حزمة)</span>
                      <span dir="ltr">{stat.history.length} عينة</span>
                    </div>
                    <div
                      style={{ direction: 'ltr' }}
                      className="h-10 bg-[#0b1324] border border-slate-800/80 rounded-xl p-1 flex items-end gap-1 overflow-hidden"
                    >
                      {stat.history.length === 0 ? (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-gray-600 font-mono">
                          بانتظار البيانات...
                        </div>
                      ) : (
                        stat.history.map((val, idx) => {
                          const maxVal = Math.max(50, ...stat.history);
                          const barHeight = Math.max(12, Math.min(100, (val / maxVal) * 100));
                          let barColor = '#10b981'; // Green
                          if (val > 80) barColor = '#ef4444';
                          else if (val > 40) barColor = '#f59e0b';
                          else if (val > 20) barColor = '#06b6d4';

                          return (
                            <div
                              key={idx}
                              className="flex-1 rounded-sm transition-all duration-300 hover:opacity-80"
                              style={{
                                height: `${barHeight}%`,
                                backgroundColor: barColor,
                              }}
                              title={`${val} ms`}
                            />
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Footer: Detailed Jitter & Packet Loss Metrics */}
                <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-800 text-center font-mono">
                  <div className="bg-[#0e1626] rounded-lg p-1.5">
                    <span className="text-[9px] text-gray-400 block font-sans">المتوسط</span>
                    <span className="text-xs font-bold text-gray-200" dir="ltr">
                      {stat.avgLatency > 0 ? `${stat.avgLatency}m` : '-'}
                    </span>
                  </div>

                  <div className="bg-[#0e1626] rounded-lg p-1.5">
                    <span className="text-[9px] text-gray-400 block font-sans">الأقل/الأعلى</span>
                    <span className="text-[10px] font-bold text-gray-300 block truncate" dir="ltr">
                      {stat.minLatency}/{stat.maxLatency}
                    </span>
                  </div>

                  <div className="bg-[#0e1626] rounded-lg p-1.5">
                    <span className="text-[9px] text-gray-400 block font-sans">Jitter</span>
                    <span className="text-xs font-bold text-cyan-400" dir="ltr">
                      {stat.jitter}ms
                    </span>
                  </div>

                  <div className="bg-[#0e1626] rounded-lg p-1.5">
                    <span className="text-[9px] text-gray-400 block font-sans">فقد الحزم</span>
                    <span
                      className={`text-xs font-bold ${
                        stat.packetLoss === 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                      dir="ltr"
                    >
                      {stat.packetLoss}%
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {filteredStats.length === 0 && (
          <div className="cyber-card p-12 text-center text-gray-400 space-y-2">
            <Gamepad2 size={36} className="mx-auto opacity-30 text-purple-400" />
            <p className="text-sm font-bold text-gray-200">لم يتم العثور على أي خادم مطابق للبحث</p>
            <p className="text-xs text-gray-500">جرب البحث بكلمة أخرى أو اختر تبويب "الكل"</p>
          </div>
        )}
      </div>

      {/* SECTION 2: INTERACTIVE SPEED TEST & SPEED GAUGE */}
      <div className="cyber-card p-5 sm:p-6 border-cyan-500/30">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-8">
          {/* Left: Speed Tachometer Gauge */}
          <div className="w-full lg:w-1/2 flex flex-col items-center justify-center">
            <SpeedGauge
              speed={speedState.instantSpeed}
              maxSpeed={300}
              stage={speedState.stage}
              progress={speedState.progress}
            />

            {/* Test Action Buttons */}
            <div className="mt-4 flex items-center gap-3">
              {speedState.stage === 'idle' || speedState.stage === 'completed' || speedState.stage === 'error' ? (
                <button
                  type="button"
                  onClick={handleStartSpeedTest}
                  className="px-6 py-2.5 bg-gradient-to-r from-cyan-500 via-teal-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-cyan-900/40 transition-all flex items-center gap-2 transform hover:scale-105 active:scale-95"
                >
                  <Zap size={17} className="animate-pulse" />
                  <span>
                    {speedState.stage === 'completed' ? 'إعادة اختبار السرعة' : 'ابدأ فحص السرعة الآن'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopSpeedTest}
                  className="px-6 py-2.5 bg-rose-600/80 hover:bg-rose-600 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-rose-950/40 transition-all flex items-center gap-2"
                >
                  <Square size={16} />
                  <span>إلغاء الفحص</span>
                </button>
              )}
            </div>

            {/* Active Stage Caption */}
            <div className="mt-3 text-xs text-gray-400 flex items-center gap-1.5 font-bold">
              {speedState.stage === 'ping' && (
                <span className="text-cyan-400 animate-pulse flex items-center gap-1.5">
                  <Activity size={14} /> جاري قياس زمن الاستجابة والـ Jitter...
                </span>
              )}
              {speedState.stage === 'download' && (
                <span className="text-cyan-400 animate-pulse flex items-center gap-1.5">
                  <ArrowDown size={14} /> جاري فحص سرعة التنزيل (Download Stream)...
                </span>
              )}
              {speedState.stage === 'upload' && (
                <span className="text-emerald-400 animate-pulse flex items-center gap-1.5">
                  <ArrowUp size={14} /> جاري فحص سرعة الرفع (Upload Stream)...
                </span>
              )}
              {speedState.stage === 'completed' && (
                <span className="text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 size={15} /> تم اكتمال اختبار السرعة بنجاح!
                </span>
              )}
              {speedState.stage === 'error' && (
                <span className="text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle size={15} /> {speedState.error || 'تعذر استكمال الفحص'}
                </span>
              )}
              {speedState.stage === 'idle' && (
                <span>اضغط للبدء بقياس سرعة التحميل والرفع وزمن الاستجابة الحقيقي</span>
              )}
            </div>
          </div>

          {/* Right: Detailed Speed Metrics Grid & Status */}
          <div className="w-full lg:w-1/2 flex flex-col justify-between space-y-4">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-gray-100 flex items-center gap-2">
                <Gauge className="text-cyan-400" size={20} />
                نتائج فحص السرعة وجودة الاتصال
              </h3>
              <p className="text-xs text-gray-400 mt-1">
                قياس مباشر يعتمد على خوادم الاتصال فائقة السرعة مع حساب دقيق لمعدل النقل
              </p>
            </div>

            {/* Results Grid */}
            <div className="grid grid-cols-2 gap-3">
              {/* Download Card */}
              <div className="bg-[#0b1324] border border-cyan-800/40 rounded-2xl p-4 relative overflow-hidden">
                <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                  <span className="flex items-center gap-1 font-bold text-cyan-300">
                    <ArrowDown size={14} /> سرعة التنزيل
                  </span>
                  <span className="text-[10px] text-gray-400">Download</span>
                </div>
                <div className="flex items-baseline gap-1 my-1">
                  <span
                    className="text-3xl font-mono font-black text-cyan-400 tracking-tight"
                    dir="ltr"
                  >
                    {speedState.downloadSpeed > 0 ? speedState.downloadSpeed.toFixed(1) : '-'}
                  </span>
                  <span className="text-xs font-mono font-bold text-gray-400">Mbps</span>
                </div>
                <div className="text-[11px] text-gray-400 font-mono mt-1 flex justify-between">
                  <span>الذروة (Peak):</span>
                  <span className="text-cyan-300 font-bold" dir="ltr">
                    {speedState.peakDownload > 0 ? `${speedState.peakDownload.toFixed(1)} Mbps` : '-'}
                  </span>
                </div>
              </div>

              {/* Upload Card */}
              <div className="bg-[#0b1324] border border-emerald-800/40 rounded-2xl p-4 relative overflow-hidden">
                <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                  <span className="flex items-center gap-1 font-bold text-emerald-300">
                    <ArrowUp size={14} /> سرعة الرفع
                  </span>
                  <span className="text-[10px] text-gray-400">Upload</span>
                </div>
                <div className="flex items-baseline gap-1 my-1">
                  <span
                    className="text-3xl font-mono font-black text-emerald-400 tracking-tight"
                    dir="ltr"
                  >
                    {speedState.uploadSpeed > 0 ? speedState.uploadSpeed.toFixed(1) : '-'}
                  </span>
                  <span className="text-xs font-mono font-bold text-gray-400">Mbps</span>
                </div>
                <div className="text-[11px] text-gray-400 font-mono mt-1 flex justify-between">
                  <span>الذروة (Peak):</span>
                  <span className="text-emerald-300 font-bold" dir="ltr">
                    {speedState.peakUpload > 0 ? `${speedState.peakUpload.toFixed(1)} Mbps` : '-'}
                  </span>
                </div>
              </div>

              {/* Ping Result */}
              <div className="bg-[#0b1324] border border-slate-800 rounded-2xl p-3.5">
                <span className="text-[11px] text-gray-400 font-bold block mb-1">
                  زمن الاستجابة (Ping)
                </span>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-mono font-black text-white" dir="ltr">
                    {speedState.ping > 0 ? speedState.ping : '-'}
                  </span>
                  <span className="text-xs font-mono font-bold text-gray-400">ms</span>
                </div>
                <span className="text-[10px] text-gray-400 mt-1 block">
                  وقت الوصول لأقرب خادم
                </span>
              </div>

              {/* Jitter Result */}
              <div className="bg-[#0b1324] border border-slate-800 rounded-2xl p-3.5">
                <span className="text-[11px] text-gray-400 font-bold block mb-1">
                  تذبذب الإشارة (Jitter)
                </span>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-mono font-black text-emerald-400" dir="ltr">
                    {speedState.jitter > 0 ? speedState.jitter : '-'}
                  </span>
                  <span className="text-xs font-mono font-bold text-gray-400">ms</span>
                </div>
                <span className="text-[10px] text-gray-400 mt-1 block">
                  استقرار تدفق البيانات
                </span>
              </div>
            </div>

            {/* Test Progress Linear Bar */}
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs font-mono text-gray-400">
                <span>تقدم الفحص الشامل</span>
                <span dir="ltr">{speedState.progress}%</span>
              </div>
              <div className="w-full h-2.5 bg-[#0b1324] border border-slate-800 rounded-full overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-teal-400 to-emerald-400 transition-all duration-300 shadow-sm shadow-cyan-500/50"
                  style={{ width: `${speedState.progress}%` }}
                />
              </div>
            </div>

            {/* Transferred Data Counter */}
            {(speedState.bytesDownloaded > 0 || speedState.bytesUploaded > 0) && (
              <div className="p-3 bg-[#0e1626] border border-slate-800/80 rounded-xl flex items-center justify-between text-xs text-gray-300 font-mono">
                <span>إجمالي البيانات المنقولة أثناء الفحص:</span>
                <span className="text-cyan-300 font-bold" dir="ltr">
                  {formatBytes(speedState.bytesDownloaded + speedState.bytesUploaded)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 3: LIVE TRAFFIC BANDWIDTH CHART */}
      <div className="cyber-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 border-b border-slate-700/60 pb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-gray-100 flex items-center gap-2">
              <Activity className="text-cyan-400" size={19} />
              رسم بياني حي لسرعة استهلاك البيانات اللحظية (Live Traffic Bandwidth)
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              مراقبة تدفق بيانات التنزيل والرفع المباشرة لراوتر هواوي ثانية بثانية
            </p>
          </div>

          {/* Unit Toggle and Chart Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Unit Switch: Mbps vs MB/s */}
            <div className="flex items-center bg-[#0b1324] border border-slate-700 rounded-xl p-0.5 text-xs font-mono font-bold">
              <button
                type="button"
                onClick={() => setTrafficUnit('mbps')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  trafficUnit === 'mbps'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Mbps (ميجابت)
              </button>
              <button
                type="button"
                onClick={() => setTrafficUnit('mbs')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  trafficUnit === 'mbs'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                MB/s (ميجابايت)
              </button>
            </div>

            {/* Pause/Resume Live Chart */}
            <button
              type="button"
              onClick={() => setIsTrafficPaused(!isTrafficPaused)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                isTrafficPaused
                  ? 'bg-amber-950/70 border-amber-500/60 text-amber-300'
                  : 'bg-[#0b1324] border-slate-700 text-gray-300 hover:bg-[#1e293b]'
              }`}
            >
              {isTrafficPaused ? <Play size={13} /> : <Square size={13} />}
              <span>{isTrafficPaused ? 'استئناف' : 'إيقاف مؤقت'}</span>
            </button>

            {/* Clear Chart History */}
            <button
              type="button"
              onClick={() => setTrafficHistory([])}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0b1324] hover:bg-[#1e293b] border border-slate-700 text-gray-300 rounded-xl text-xs font-bold transition-colors"
              title="تفريغ الرسم"
            >
              <RotateCcw size={13} />
              <span>تفريغ</span>
            </button>
          </div>
        </div>

        {/* Live Traffic Summary Badges Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {/* Current Download Rate */}
          <div className="bg-[#0b1324] border border-cyan-800/40 rounded-xl p-3 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-gray-400 block font-bold">تنزيل لحظي</span>
              <div className="text-base sm:text-lg font-mono font-black text-cyan-400 mt-0.5" dir="ltr">
                {trafficHistory.length > 0
                  ? `${trafficHistory[trafficHistory.length - 1].downloadRate} ${trafficUnit === 'mbps' ? 'Mbps' : 'MB/s'}`
                  : '0.0'}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-cyan-950/80 border border-cyan-500/30 text-cyan-400">
              <ArrowDown size={18} />
            </div>
          </div>

          {/* Current Upload Rate */}
          <div className="bg-[#0b1324] border border-emerald-800/40 rounded-xl p-3 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-gray-400 block font-bold">رفع لحظي</span>
              <div className="text-base sm:text-lg font-mono font-black text-emerald-400 mt-0.5" dir="ltr">
                {trafficHistory.length > 0
                  ? `${trafficHistory[trafficHistory.length - 1].uploadRate} ${trafficUnit === 'mbps' ? 'Mbps' : 'MB/s'}`
                  : '0.0'}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-emerald-950/80 border border-emerald-500/30 text-emerald-400">
              <ArrowUp size={18} />
            </div>
          </div>

          {/* Peak Download */}
          <div className="bg-[#0b1324] border border-slate-800 rounded-xl p-3">
            <span className="text-[11px] text-gray-400 block font-bold">أعلى سرعة تنزيل (Peak)</span>
            <div className="text-base sm:text-lg font-mono font-black text-cyan-300 mt-0.5" dir="ltr">
              {formatSpeed(sessionPeakDownload, trafficUnit === 'mbps')}
            </div>
          </div>

          {/* Peak Upload */}
          <div className="bg-[#0b1324] border border-slate-800 rounded-xl p-3">
            <span className="text-[11px] text-gray-400 block font-bold">أعلى سرعة رفع (Peak)</span>
            <div className="text-base sm:text-lg font-mono font-black text-emerald-300 mt-0.5" dir="ltr">
              {formatSpeed(sessionPeakUpload, trafficUnit === 'mbps')}
            </div>
          </div>
        </div>

        {/* Recharts Area Chart Viewport */}
        <div style={{ direction: 'ltr' }} className="w-full">
          <ResponsiveContainer width="100%" height={320}>
            <AreaChart data={trafficHistory} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="downloadTrafficGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="uploadTrafficGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="time" stroke="#475569" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis
                stroke="#475569"
                domain={['auto', 'auto']}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                unit={trafficUnit === 'mbps' ? ' Mb' : ' MB'}
              />

              <Tooltip
                contentStyle={{
                  backgroundColor: '#162032',
                  borderColor: '#334155',
                  borderRadius: '12px',
                  color: '#f8fafc',
                  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
                }}
                labelStyle={{ color: '#94a3b8', fontSize: '11px', direction: 'ltr' }}
                itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                formatter={(val: any, name: any) => [
                  `${val} ${trafficUnit === 'mbps' ? 'Mbps' : 'MB/s'}`,
                  name === 'downloadRate' ? 'سرعة التحميل (Download)' : 'سرعة الرفع (Upload)',
                ]}
              />

              <Area
                type="monotone"
                dataKey="downloadRate"
                name="downloadRate"
                stroke="#06b6d4"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#downloadTrafficGrad)"
                isAnimationActive={false}
              />

              <Area
                type="monotone"
                dataKey="uploadRate"
                name="uploadRate"
                stroke="#10b981"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#uploadTrafficGrad)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Chart Legend Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-800 text-xs">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400/50" />
              <span className="font-bold text-gray-200">سرعة التحميل (Download)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" />
              <span className="font-bold text-gray-200">سرعة الرفع (Upload)</span>
            </div>
          </div>

          {/* Session Total Transferred */}
          {(totalDownloadedSession > 0 || totalUploadedSession > 0) && (
            <div className="text-gray-400 font-mono text-[11px]">
              استهلاك الجلسة الحالية: تنزيل {formatBytes(totalDownloadedSession)} | رفع{' '}
              {formatBytes(totalUploadedSession)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
