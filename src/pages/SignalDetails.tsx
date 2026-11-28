import { memo, useState, useEffect, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Pause,
  Play,
  Radio,
  Cpu,
  Copy,
  Check,
  Database,
  Download,
  ExternalLink,
  History,
  Info,
  Layers,
  Loader2,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wifi,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import AuthGate from '../components/AuthGate';
import SignalGauge from '../components/SignalGauge';
import { toast, useConnection, useTelemetry } from '../core/state/appStore';
import { usePollingScopes } from '../core/state/PollingCoordinator';
import {
  telemetryDb,
  type HourlyBucket,
  type TelemetryRecord,
} from '../core/storage/telemetryDb';
import type { SignalHistoryPoint } from '../api/types';
import {
  analyzeMcs,
  decodeEarfcn,
  decodeTowerCell,
} from '../utils/bandInfo';
import { getNetworkTypeInfo } from '../utils/signalCalc';
import { safeCopyText } from '../utils/safeCopy';

interface ChartPoint {
  time: string;
  rsrp: number | null;
  rssi: number | null;
  sinr: number | null;
  rsrq: number | null;
}

interface HistoricalChartPoint {
  time: string;
  rsrp: number | null;
  sinr: number | null;
  euPingMs: number | null;
}

function formatClock(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatHourMin(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatBandBadge(band: string | null): string {
  if (!band) return '—';
  const clean = band.trim();
  if (!clean) return '—';
  return /^[bBnN]\d/.test(clean) ? clean.toUpperCase() : `B${clean}`;
}

function mapHistoryToChartPoints(history: SignalHistoryPoint[]): ChartPoint[] {
  return history.map((pt) => ({
    time: formatClock(pt.timestamp),
    rsrp: pt.rsrp < 0 && pt.rsrp >= -156 ? pt.rsrp : null,
    rssi: pt.rssi < 0 && pt.rssi >= -140 ? pt.rssi : null,
    sinr: Number.isFinite(pt.sinr) && pt.sinr >= -30 && pt.sinr <= 50 ? pt.sinr : null,
    rsrq: pt.rsrq < 0 && pt.rsrq >= -30 ? pt.rsrq : null,
  }));
}

function mapTelemetryRecordsToChartPoints(records: TelemetryRecord[]): HistoricalChartPoint[] {
  return records.map((rec) => ({
    time: formatHourMin(rec.timestamp),
    rsrp: rec.rsrp !== null && rec.rsrp < 0 && rec.rsrp >= -156 ? rec.rsrp : null,
    sinr: rec.sinr !== null && Number.isFinite(rec.sinr) ? rec.sinr : null,
    euPingMs:
      rec.euPingMs !== undefined && rec.euPingMs !== null && Number.isFinite(rec.euPingMs)
        ? rec.euPingMs
        : null,
  }));
}

const SignalPowerChart = memo(function SignalPowerChart({ data }: { data: ChartPoint[] }) {
  return (
    <div className="cyber-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs sm:text-sm font-bold text-slate-100">
          مخطط قوة الإشارة (RSRP & RSSI — dBm)
        </h3>
        <span className="text-[11px] font-mono text-slate-400">المحور: dBm</span>
      </div>
      <div className="h-56 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              dataKey="time"
              stroke="#64748b"
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              minTickGap={24}
            />
            <YAxis
              stroke="#64748b"
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              domain={['auto', 'auto']}
              unit=" dBm"
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderRadius: '10px',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            <Line
              type="monotone"
              dataKey="rsrp"
              name="RSRP (dBm)"
              stroke="#06b6d4"
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="rssi"
              name="RSSI (dBm)"
              stroke="#f59e0b"
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
});

const SignalQualityChart = memo(function SignalQualityChart({ data }: { data: ChartPoint[] }) {
  return (
    <div className="cyber-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs sm:text-sm font-bold text-slate-100">
          مخطط نقاء وجودة الإشارة (SINR & RSRQ — dB)
        </h3>
        <span className="text-[11px] font-mono text-slate-400">المحور: dB</span>
      </div>
      <div className="h-56 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              dataKey="time"
              stroke="#64748b"
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              minTickGap={24}
            />
            <YAxis
              stroke="#64748b"
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              domain={['auto', 'auto']}
              unit=" dB"
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderRadius: '10px',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            <Line
              type="monotone"
              dataKey="sinr"
              name="SINR (dB)"
              stroke="#10b981"
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="rsrq"
              name="RSRQ (dB)"
              stroke="#a855f7"
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
});

const HistoricalTrendChart = memo(function HistoricalTrendChart({
  data,
  hasEuPing,
  windowHours,
}: {
  data: HistoricalChartPoint[];
  hasEuPing: boolean;
  windowHours: 1 | 6 | 24;
}) {
  return (
    <div className="cyber-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-xs sm:text-sm font-bold text-slate-100">
            الاتجاه التاريخي للإشارة {hasEuPing ? 'وبنق فرانكفورت ' : ''}(آخر{' '}
            {windowHours === 1 ? 'ساعة' : windowHours === 6 ? '6 ساعات' : '24 ساعة'})
          </h3>
          <p className="text-[11px] text-slate-400">
            RSRP (dBm) على المحور الأيسر · SINR (dB)
            {hasEuPing ? ' و EU Ping (ms)' : ''} على المحور الأيمن
          </p>
        </div>
        <span dir="ltr" className="text-[11px] font-mono text-slate-400 tabular-nums data-ltr">
          {data.length} samples
        </span>
      </div>

      {data.length === 0 ? (
        <div className="h-56 rounded-xl bg-[#0b1120] border border-dashed border-slate-800 flex flex-col items-center justify-center text-center px-4 gap-2">
          <Database size={22} className="text-slate-600" />
          <p className="text-xs font-bold text-slate-300">
            لا توجد عينات محفوظة خلال هذه الفترة الزمنية بعد
          </p>
          <p className="text-[11px] text-slate-500 max-w-md">
            يتم تسجيل قراءات الإشارة الحقيقية تلقائياً كل 30 ثانية في IndexedDB أثناء اتصالك بالراوتر
            الحقيقي (تُحفظ حتى 24 ساعة).
          </p>
        </div>
      ) : (
        <div className="h-64 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis
                dataKey="time"
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                minTickGap={26}
              />
              <YAxis
                yAxisId="power"
                stroke="#06b6d4"
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                domain={['auto', 'auto']}
                unit=" dBm"
              />
              <YAxis
                yAxisId="quality"
                orientation="right"
                stroke="#10b981"
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                domain={['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Line
                yAxisId="power"
                type="monotone"
                dataKey="rsrp"
                name="RSRP (dBm)"
                stroke="#06b6d4"
                strokeWidth={2}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
              <Line
                yAxisId="quality"
                type="monotone"
                dataKey="sinr"
                name="SINR (dB)"
                stroke="#10b981"
                strokeWidth={2}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
              {hasEuPing && (
                <Line
                  yAxisId="quality"
                  type="monotone"
                  dataKey="euPingMs"
                  name="EU Ping (ms)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
});

const WINDOW_OPTIONS: Array<{ hours: 1 | 6 | 24; label: string }> = [
  { hours: 1, label: 'آخر ساعة (1h)' },
  { hours: 6, label: 'آخر 6 ساعات (6h)' },
  { hours: 24, label: 'آخر 24 ساعة (24h)' },
];

export default function SignalDetails() {
  // Stable scope subscription — Pause/Resume NEVER restarts polling!
  usePollingScopes(['signal', 'core'], 2500);

  const { capabilities, routerHost, mode } = useConnection();
  const { signal, status, plmn, signalHistory } = useTelemetry();

  const [activeTab, setActiveTab] = useState<'live' | 'history'>('live');
  const [isPaused, setIsPaused] = useState(false);
  const [frozenHistory, setFrozenHistory] = useState<SignalHistoryPoint[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // 24h Historical Telemetry (IndexedDB) state
  const [windowHours, setWindowHours] = useState<1 | 6 | 24>(24);
  const [historyRecords, setHistoryRecords] = useState<TelemetryRecord[]>([]);
  const [hourlyBuckets, setHourlyBuckets] = useState<HourlyBucket[]>([]);
  const [totalStored24h, setTotalStored24h] = useState<number>(0);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [isClearingHistory, setIsClearingHistory] = useState(false);
  const [historyReloadTick, setHistoryReloadTick] = useState(0);

  useEffect(() => {
    if (!isPaused) {
      setFrozenHistory(signalHistory);
    }
  }, [isPaused, signalHistory]);

  useEffect(() => {
    if (activeTab !== 'history') return;
    let cancelled = false;
    setIsLoadingHistory(true);

    void Promise.all([
      telemetryDb.getHistory(routerHost, windowHours),
      telemetryDb.getHourlySummary(routerHost),
      telemetryDb.getCount(routerHost),
    ])
      .then(([records, buckets, count]) => {
        if (cancelled) return;
        setHistoryRecords(records);
        setHourlyBuckets(buckets);
        setTotalStored24h(count);
      })
      .catch(() => {
        if (cancelled) return;
        toast.error('تعذر قراءة السجل التاريخي', 'حدث خطأ أثناء تحميل بيانات IndexedDB.');
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingHistory(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, routerHost, windowHours, historyReloadTick]);

  const activeHistory = isPaused ? frozenHistory : signalHistory;
  const chartData = useMemo(() => mapHistoryToChartPoints(activeHistory), [activeHistory]);

  const historicalChartData = useMemo(
    () => mapTelemetryRecordsToChartPoints(historyRecords),
    [historyRecords]
  );
  const hasHistoricalEuPing = useMemo(
    () => historicalChartData.some((pt) => pt.euPingMs !== null),
    [historicalChartData]
  );

  const peakStats = useMemo(() => {
    const sinrBuckets = hourlyBuckets.filter((b) => b.avgSinr !== null);
    let bestHour: HourlyBucket | null = null;
    let worstHour: HourlyBucket | null = null;

    for (const bucket of sinrBuckets) {
      if (bestHour === null || (bucket.avgSinr ?? -999) > (bestHour.avgSinr ?? -999)) {
        bestHour = bucket;
      }
      if (worstHour === null || (bucket.avgSinr ?? 999) < (worstHour.avgSinr ?? 999)) {
        worstHour = bucket;
      }
    }

    const pingBuckets = hourlyBuckets.filter((b) => b.avgEuPingMs !== null);
    const avgEuPingMs =
      pingBuckets.length > 0
        ? Math.round(
            (pingBuckets.reduce((acc, b) => acc + (b.avgEuPingMs ?? 0), 0) / pingBuckets.length) *
              10
          ) / 10
        : null;

    return {
      bestHour,
      worstHour,
      avgEuPingMs,
    };
  }, [hourlyBuckets]);

  const netTypeCode = status?.currentNetworkTypeEx || status?.currentNetworkType;
  const networkInfo = useMemo(() => getNetworkTypeInfo(netTypeCode), [netTypeCode]);

  const maxDlMod = capabilities?.maxDlModulation ?? '64QAM';

  const dlMcs0 = useMemo(
    () => (signal?.dlMcs0 ? analyzeMcs(signal.dlMcs0, 'dl', maxDlMod) : null),
    [signal?.dlMcs0, maxDlMod]
  );
  const dlMcs1 = useMemo(
    () => (signal?.dlMcs1 ? analyzeMcs(signal.dlMcs1, 'dl', maxDlMod) : null),
    [signal?.dlMcs1, maxDlMod]
  );
  const ulMcs = useMemo(
    () => (signal?.ulMcs ? analyzeMcs(signal.ulMcs, 'ul', maxDlMod) : null),
    [signal?.ulMcs, maxDlMod]
  );

  const earfcnInfo = useMemo(
    () => (signal?.arfcn ? decodeEarfcn(signal.arfcn) : null),
    [signal?.arfcn]
  );

  const tower = useMemo(() => {
    if (!signal?.cellId) return null;
    return decodeTowerCell(
      signal.cellId,
      signal.pci,
      signal.tac,
      plmn?.numeric || signal.plmn,
      networkInfo.generation === '5G'
    );
  }, [signal?.cellId, signal?.pci, signal?.tac, signal?.plmn, plmn?.numeric, networkInfo.generation]);

  const showNrSection = Boolean(
    capabilities?.supports5G &&
      signal &&
      (signal.nrBand || signal.nrRsrp !== undefined || signal.nrSinr !== undefined)
  );

  const handleCopy = async (key: string, val: string) => {
    if (!val) return;
    const ok = await safeCopyText(val);
    if (ok) {
      setCopiedKey(key);
      toast.success('تم النسخ', val);
      setTimeout(() => setCopiedKey(null), 1600);
    }
  };

  const handleExportHistoryCsv = async () => {
    if (isExportingCsv) return;
    setIsExportingCsv(true);
    try {
      const res = await telemetryDb.exportHistoryCsv(routerHost, windowHours);
      if (res.ok) {
        toast.success(
          'تم تصدير السجل التاريخي بنجاح',
          `تم تصدير ${res.count} عينة (آخر ${windowHours} ساعة) بصيغة CSV.`
        );
      } else {
        toast.warning('تعذر تصدير CSV', res.error || 'لا توجد عينات كافية في هذه الفترة.');
      }
    } catch (err) {
      toast.error(
        'خطأ أثناء التصدير',
        err instanceof Error ? err.message : 'تعذر تصدير ملف CSV.'
      );
    } finally {
      setIsExportingCsv(false);
    }
  };

  const handleClearHistory = async () => {
    if (isClearingHistory) return;
    setIsClearingHistory(true);
    try {
      await telemetryDb.clearHistory(routerHost);
      setConfirmClearHistory(false);
      setHistoryRecords([]);
      setHourlyBuckets([]);
      setTotalStored24h(0);
      toast.success('تم مسح السجل التاريخي', `تم حذف جميع عينات الراوتر ${routerHost}.`);
    } catch (err) {
      toast.error(
        'تعذر مسح السجل',
        err instanceof Error ? err.message : 'حدث خطأ أثناء حذف البيانات.'
      );
    } finally {
      setIsClearingHistory(false);
    }
  };

  return (
    <AuthGate title="تفاصيل الإشارة RF">
      <div className="space-y-4 sm:space-y-5 animate-fade-in">
        {/* Top Tab Switcher: Live vs 24h IndexedDB History */}
        <section className="cyber-card p-2 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
              activeTab === 'live'
                ? 'bg-cyan-950/90 border-cyan-500/50 text-cyan-300'
                : 'bg-[#0b1120] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity size={16} />
            <span>المراقبة الحية (Live)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'bg-cyan-950/90 border-cyan-500/50 text-cyan-300'
                : 'bg-[#0b1120] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <History size={16} />
            <span>السجل التاريخي (24 ساعة — IndexedDB)</span>
          </button>
        </section>

        {activeTab === 'live' ? (
          <>
            {/* Header Bar */}
            <section className="cyber-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-cyan-950 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                  <Activity size={22} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-100">
                      تحليل الإشارة الراديوية (RF)
                    </h2>
                    <span
                      className="text-xs font-black px-2.5 py-0.5 rounded-full border"
                      style={{
                        color: networkInfo.color,
                        borderColor: `${networkInfo.color}55`,
                        backgroundColor: `${networkInfo.color}18`,
                      }}
                    >
                      {networkInfo.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    أقصى تضمين مدعوم للهاردوير:{' '}
                    <strong dir="ltr" className="font-mono text-cyan-300">
                      {maxDlMod}
                    </strong>
                    {' · '}عدد عينات المخطط:{' '}
                    <strong dir="ltr" className="font-mono text-slate-200 tabular-nums">
                      {chartData.length}
                    </strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPaused((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
                  isPaused
                    ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600/70 text-slate-200'
                }`}
              >
                {isPaused ? <Play size={14} /> : <Pause size={14} />}
                <span>{isPaused ? 'استئناف تحديث المخطط' : 'إيقاف مؤقت للمخطط'}</span>
              </button>
            </section>

            {/* Linear Signal Gauges */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <SignalGauge label="RSRP (قوة الإشارة)" value={signal?.rsrp} type="rsrp" unit="dBm" />
              <SignalGauge label="SINR (نقاء الإشارة)" value={signal?.sinr} type="sinr" unit="dB" />
              <SignalGauge label="RSRQ (جودة الاستقبال)" value={signal?.rsrq} type="rsrq" unit="dB" />
              <SignalGauge label="RSSI (الطاقة الكلية)" value={signal?.rssi} type="rssi" unit="dBm" />
            </section>

            {/* Paired Separate-Axis Memoized Charts */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <SignalPowerChart data={chartData} />
              <SignalQualityChart data={chartData} />
            </section>

            {/* Hardware-Accurate MCS / QAM Analysis */}
            <section className="cyber-card p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu size={17} className="text-cyan-400" />
                  <h3 className="text-sm font-bold text-slate-100">
                    تحليل التضمين والترميز (MCS / QAM — {maxDlMod})
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  {maxDlMod === '64QAM'
                    ? 'جدول 3GPP TS 36.213 — 64QAM (متوافق مع Cat 6 / B525s-65a)'
                    : 'جدول 3GPP TS 36.213 — 256QAM'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  { title: 'مسار التحميل 0 (DL MCS 0)', data: dlMcs0, cqi: signal?.cqi0 },
                  { title: 'مسار التحميل 1 (DL MCS 1)', data: dlMcs1, cqi: signal?.cqi1 },
                  { title: 'مسار الرفع (UL MCS)', data: ulMcs, cqi: undefined },
                ].map((row) => (
                  <div
                    key={row.title}
                    className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-300">{row.title}</span>
                      {row.data && row.data.mcs >= 0 ? (
                        <span
                          className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md border ${row.data.badgeClass}`}
                        >
                          {row.data.qam}
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-slate-500">—</span>
                      )}
                    </div>

                    {row.data && row.data.mcs >= 0 ? (
                      <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                        <div>
                          <span className="text-slate-500 block">MCS / TBS</span>
                          <span dir="ltr" className="font-mono font-bold text-slate-200 tabular-nums">
                            {row.data.mcs} / {row.data.tbsIndex >= 0 ? row.data.tbsIndex : 'Retx'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">كفاءة الطيف</span>
                          <span dir="ltr" className="font-mono font-bold text-cyan-300 tabular-nums">
                            {row.data.spectralEfficiency > 0
                              ? `${row.data.spectralEfficiency} bps/Hz`
                              : 'إعادة إرسال'}
                          </span>
                        </div>
                        {row.cqi && (
                          <div className="col-span-2">
                            <span className="text-slate-500">CQI: </span>
                            <span dir="ltr" className="font-mono font-bold text-emerald-300">
                              {row.cqi}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500">لا تتوفر قراءة MCS حالياً</div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Conditional 5G NR Section (ONLY when router actually supports 5G & reports NR data) */}
            {showNrSection && signal && (
              <section className="cyber-card p-4 sm:p-5 border-purple-500/35 space-y-3">
                <div className="flex items-center gap-2">
                  <Layers size={17} className="text-purple-400" />
                  <h3 className="text-sm font-bold text-purple-200">بيانات الجيل الخامس 5G NR</h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">5G Band</span>
                    <span dir="ltr" className="font-mono font-bold text-purple-300">
                      {signal.nrBand || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">NR RSRP</span>
                    <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                      {signal.nrRsrp !== undefined ? `${signal.nrRsrp} dBm` : '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">NR SINR</span>
                    <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                      {signal.nrSinr !== undefined ? `${signal.nrSinr} dB` : '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">NR RSRQ</span>
                    <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums">
                      {signal.nrRsrq !== undefined ? `${signal.nrRsrq} dB` : '—'}
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* Complete Technical RF & Cell Parameters */}
            <section className="cyber-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio size={17} className="text-cyan-400" />
                  <h3 className="text-sm font-bold text-slate-100">
                    المعاملات التقنية للخلية والتردد
                  </h3>
                </div>
                {tower && tower.enodebId > 0 && (
                  <a
                    href={tower.cellMapperUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-cyan-400 hover:text-cyan-300"
                  >
                    فتح في CellMapper
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
                {[
                  {
                    key: 'cellId',
                    label: 'Cell ID (Decimal)',
                    value: signal?.cellId || '—',
                    copyable: Boolean(signal?.cellId),
                  },
                  {
                    key: 'enodeb',
                    label: 'eNodeB ID',
                    value: tower && tower.enodebId > 0 ? String(tower.enodebId) : '—',
                    copyable: Boolean(tower && tower.enodebId > 0),
                  },
                  {
                    key: 'sector',
                    label: 'Sector ID',
                    value: tower && tower.eci > 0 ? String(tower.sectorId) : '—',
                  },
                  {
                    key: 'pci',
                    label: 'PCI (PSS / SSS)',
                    value:
                      tower && tower.pci !== null
                        ? `${tower.pci} (${tower.pss} / ${tower.sss})`
                        : '—',
                  },
                  {
                    key: 'band',
                    label: 'التردد (Band)',
                    value: signal?.band
                      ? `B${signal.band}${earfcnInfo ? ` · ${earfcnInfo.duplex}` : ''}`
                      : '—',
                  },
                  {
                    key: 'earfcn',
                    label: 'EARFCN',
                    value: signal?.arfcn || '—',
                  },
                  {
                    key: 'dlFreq',
                    label: 'تردد التحميل / الرفع',
                    value: earfcnInfo
                      ? `${earfcnInfo.dlFreqMhz}${earfcnInfo.ulFreqMhz ? ` / ${earfcnInfo.ulFreqMhz}` : ''} MHz`
                      : signal?.dlFreqMhz
                        ? /mhz/i.test(String(signal.dlFreqMhz))
                          ? String(signal.dlFreqMhz).replace(/\s*mhz\s*/i, ' MHz').trim()
                          : `${signal.dlFreqMhz} MHz`
                        : '—',
                  },
                  {
                    key: 'bw',
                    label: 'عرض النطاق (DL / UL)',
                    value:
                      signal?.dlBandwidth || signal?.ulBandwidth
                        ? `${signal.dlBandwidth || '—'} / ${signal.ulBandwidth || '—'}`
                        : '—',
                  },
                  {
                    key: 'txpower',
                    label: 'طاقة الإرسال (TX Power)',
                    value:
                      signal?.txPowerDetail ||
                      (signal && Number.isFinite(signal.txpower) && signal.txpower !== 0
                        ? `${signal.txpower} dBm`
                        : '—'),
                  },
                  {
                    key: 'tac',
                    label: 'TAC / LAC',
                    value: signal?.tac || signal?.lac || '—',
                  },
                  {
                    key: 'plmn',
                    label: 'PLMN (MCC-MNC)',
                    value: plmn?.numeric || signal?.plmn || '—',
                  },
                  {
                    key: 'netCode',
                    label: 'كود الشبكة (TypeEx)',
                    value:
                      netTypeCode !== undefined ? `${netTypeCode} (${networkInfo.label})` : '—',
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="p-3 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col justify-between gap-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] text-slate-400">{item.label}</span>
                      {item.copyable && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(item.key, item.value)}
                          aria-label={`نسخ ${item.label}`}
                          className="text-slate-500 hover:text-cyan-300 cursor-pointer"
                        >
                          {copiedKey === item.key ? (
                            <Check size={12} className="text-emerald-400" />
                          ) : (
                            <Copy size={12} />
                          )}
                        </button>
                      )}
                    </div>
                    <span
                      dir="ltr"
                      className="font-mono font-bold text-slate-100 tabular-nums text-left truncate"
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : (
          /* 24-Hour Historical Telemetry View (IndexedDB) */
          <>
            {/* Demo Mode Isolation Notice */}
            {mode === 'demo' && (
              <div className="p-3.5 rounded-2xl bg-amber-950/50 border border-amber-500/40 flex items-start gap-2.5 text-xs text-amber-200">
                <Info size={16} className="text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-amber-300 block">
                    الوضع التجريبي معزول عن قاعدة البيانات التاريخية
                  </span>
                  <span className="text-[11px] text-amber-200/85">
                    قاعدة IndexedDB تسجّل قراءات الراوتر الحقيقي بعد تسجيل الدخول فقط (لا يتم خلط
                    بيانات المحاكاة مع السجل التاريخي أبداً).
                  </span>
                </div>
              </div>
            )}

            {/* Controls Bar */}
            <section className="cyber-card p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Window Selector Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {WINDOW_OPTIONS.map((opt) => (
                    <button
                      key={opt.hours}
                      type="button"
                      onClick={() => setWindowHours(opt.hours)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        windowHours === opt.hours
                          ? 'bg-cyan-950/90 border-cyan-500/55 text-cyan-300'
                          : 'bg-[#0b1120] border-slate-700/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <span className="text-[11px] text-slate-400 px-1">
                    الراوتر:{' '}
                    <strong dir="ltr" className="font-mono text-slate-200 data-ltr">
                      {routerHost}
                    </strong>
                  </span>
                </div>

                {/* Action Buttons: Refresh, Export CSV, Clear */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isLoadingHistory}
                    onClick={() => setHistoryReloadTick((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/70 text-slate-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={isLoadingHistory ? 'animate-spin' : ''} />
                    <span>تحديث</span>
                  </button>

                  <button
                    type="button"
                    disabled={isExportingCsv || historyRecords.length === 0}
                    onClick={() => void handleExportHistoryCsv()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    {isExportingCsv ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Download size={13} />
                    )}
                    <span>تصدير CSV ({historyRecords.length})</span>
                  </button>

                  <button
                    type="button"
                    disabled={totalStored24h === 0 || isClearingHistory}
                    onClick={() => setConfirmClearHistory(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900/70 border border-rose-500/45 disabled:opacity-45 text-rose-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>مسح السجل</span>
                  </button>
                </div>
              </div>

              {/* Confirmed Clear Banner */}
              {confirmClearHistory && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs text-rose-100">
                    <AlertTriangle size={15} className="text-rose-400 shrink-0" />
                    <span>
                      هل تريد حذف جميع العينات المحفوظة للراوتر{' '}
                      <strong dir="ltr" className="font-mono">
                        {routerHost}
                      </strong>{' '}
                      ({totalStored24h} عينة) نهائياً؟
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={isClearingHistory}
                      onClick={() => void handleClearHistory()}
                      className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isClearingHistory && <Loader2 size={12} className="animate-spin" />}
                      تأكيد المسح
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Isolated Memoized Recharts Historical Trend Chart */}
            <HistoricalTrendChart
              data={historicalChartData}
              hasEuPing={hasHistoricalEuPing}
              windowHours={windowHours}
            />

            {/* Peak Hours & Stability Analysis */}
            <section className="cyber-card p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock size={17} className="text-cyan-400" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-100">
                      تحليل أوقات الذروة والاستقرار (آخر 24 ساعة)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      مقارنة متوسط نقاء الإشارة (SINR) والتردد السائد لكل ساعة من اليوم
                    </p>
                  </div>
                </div>
                {isLoadingHistory && <Loader2 size={15} className="animate-spin text-cyan-400" />}
              </div>

              {/* 4 Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1 mb-1">
                    <Database size={12} className="text-cyan-400" />
                    إجمالي العينات (24h)
                  </span>
                  <span
                    dir="ltr"
                    className="text-lg font-mono font-black text-slate-100 tabular-nums block text-left data-ltr"
                  >
                    {totalStored24h}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-emerald-500/30">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1 mb-1">
                    <TrendingUp size={12} className="text-emerald-400" />
                    أفضل ساعة (أعلى SINR)
                  </span>
                  <span
                    dir="ltr"
                    className="text-base font-mono font-black text-emerald-300 tabular-nums block text-left data-ltr"
                  >
                    {peakStats.bestHour
                      ? `${peakStats.bestHour.label} · ${peakStats.bestHour.avgSinr} dB`
                      : '—'}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-rose-500/30">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1 mb-1">
                    <TrendingDown size={12} className="text-rose-400" />
                    أكثر ساعة ازدحاماً (أقل SINR)
                  </span>
                  <span
                    dir="ltr"
                    className="text-base font-mono font-black text-rose-300 tabular-nums block text-left data-ltr"
                  >
                    {peakStats.worstHour
                      ? `${peakStats.worstHour.label} · ${peakStats.worstHour.avgSinr} dB`
                      : '—'}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-amber-500/30">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1 mb-1">
                    <Wifi size={12} className="text-amber-400" />
                    متوسط بنق فرانكفورت
                  </span>
                  <span
                    dir="ltr"
                    className="text-base font-mono font-black text-amber-300 tabular-nums block text-left data-ltr"
                  >
                    {peakStats.avgEuPingMs !== null ? `${peakStats.avgEuPingMs} ms` : '—'}
                  </span>
                </div>
              </div>

              {/* Hourly Breakdown Table with Mini-Bars & Dominant Band */}
              {hourlyBuckets.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 text-center text-xs text-slate-500">
                  سيظهر جدول تحليل الساعات تلقائياً بمجرد تراكم عينات حقيقية من الراوتر.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-xs text-right">
                    <thead className="bg-[#0b1120] text-slate-400 text-[11px]">
                      <tr>
                        <th className="px-3 py-2.5">الساعة</th>
                        <th className="px-3 py-2.5">التردد السائد</th>
                        <th className="px-3 py-2.5">متوسط SINR</th>
                        <th className="px-3 py-2.5 hidden sm:table-cell">مؤشر النقاء</th>
                        <th className="px-3 py-2.5">متوسط RSRP</th>
                        <th className="px-3 py-2.5">بنق أوروبا</th>
                        <th className="px-3 py-2.5">العينات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 bg-[#0b1120]/50">
                      {hourlyBuckets.map((bucket) => {
                        const sinrPct =
                          bucket.avgSinr !== null
                            ? Math.max(4, Math.min(100, ((bucket.avgSinr + 5) / 35) * 100))
                            : 0;
                        const sinrBarColor =
                          bucket.avgSinr === null
                            ? 'bg-slate-700'
                            : bucket.avgSinr >= 15
                              ? 'bg-emerald-500'
                              : bucket.avgSinr >= 8
                                ? 'bg-cyan-500'
                                : bucket.avgSinr >= 3
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500';
                        const isBest = peakStats.bestHour?.hour === bucket.hour;
                        const isWorst =
                          peakStats.worstHour?.hour === bucket.hour &&
                          hourlyBuckets.length > 1;

                        return (
                          <tr key={bucket.hour} className="hover:bg-slate-800/35">
                            <td className="px-3 py-2.5 font-mono font-bold text-slate-200 whitespace-nowrap">
                              <span dir="ltr" className="data-ltr">
                                {bucket.label}
                              </span>
                              {isBest && (
                                <span className="ms-1.5 px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[10px] font-sans">
                                  الأفضل
                                </span>
                              )}
                              {isWorst && (
                                <span className="ms-1.5 px-1.5 py-0.5 rounded bg-rose-950 border border-rose-500/40 text-rose-300 text-[10px] font-sans">
                                  ذروة
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              {bucket.dominantBand ? (
                                <span
                                  dir="ltr"
                                  className="px-2 py-0.5 rounded-md bg-cyan-950/70 border border-cyan-500/35 font-mono font-bold text-cyan-300 text-[11px] data-ltr"
                                >
                                  {formatBandBadge(bucket.dominantBand)}
                                </span>
                              ) : (
                                <span className="text-slate-500">—</span>
                              )}
                            </td>
                            <td
                              dir="ltr"
                              className="px-3 py-2.5 font-mono font-bold text-emerald-300 tabular-nums data-ltr"
                            >
                              {bucket.avgSinr !== null ? `${bucket.avgSinr} dB` : '—'}
                            </td>
                            <td className="px-3 py-2.5 hidden sm:table-cell w-36">
                              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${sinrBarColor}`}
                                  style={{ width: `${sinrPct}%` }}
                                />
                              </div>
                            </td>
                            <td
                              dir="ltr"
                              className="px-3 py-2.5 font-mono font-bold text-cyan-300 tabular-nums data-ltr"
                            >
                              {bucket.avgRsrp !== null ? `${bucket.avgRsrp} dBm` : '—'}
                            </td>
                            <td
                              dir="ltr"
                              className="px-3 py-2.5 font-mono font-bold text-amber-300 tabular-nums data-ltr"
                            >
                              {bucket.avgEuPingMs !== null ? `${bucket.avgEuPingMs} ms` : '—'}
                            </td>
                            <td
                              dir="ltr"
                              className="px-3 py-2.5 font-mono text-slate-400 tabular-nums data-ltr"
                            >
                              {bucket.sampleCount}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AuthGate>
  );
}
