import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Gamepad2,
  Globe,
  Loader2,
  MinusCircle,
  Radio,
  Signal,
  SlidersHorizontal,
  Square,
  Wifi,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  getPreGameConfig,
  runPreGameCheck,
  savePreGameConfig,
  type PreGameCheckConfig,
  type PreGameCheckItem,
  type PreGameCheckResult,
  type PreGameItemStatus,
} from '../utils/preGameCheck';

export interface PreGameCheckCardProps {
  onOpenIpHunter: () => void;
}

const ITEM_META: Record<
  PreGameItemStatus,
  {
    badge: string;
    cardClass: string;
    badgeClass: string;
    icon: typeof CheckCircle2;
    iconClass: string;
  }
> = {
  pass: {
    badge: 'ممتاز',
    cardClass: 'bg-[#0b1120] border-emerald-500/35',
    badgeClass: 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300',
    icon: CheckCircle2,
    iconClass: 'text-emerald-400',
  },
  warn: {
    badge: 'ملاحظة',
    cardClass: 'bg-[#0b1120] border-amber-500/40',
    badgeClass: 'bg-amber-950/80 border-amber-500/45 text-amber-300',
    icon: AlertTriangle,
    iconClass: 'text-amber-400',
  },
  fail: {
    badge: 'غير مطابق',
    cardClass: 'bg-[#0b1120] border-rose-500/45',
    badgeClass: 'bg-rose-950/80 border-rose-500/45 text-rose-300',
    icon: XCircle,
    iconClass: 'text-rose-400',
  },
  skipped: {
    badge: 'غير مضبوط',
    cardClass: 'bg-[#0b1120] border-slate-700/70',
    badgeClass: 'bg-slate-800 border-slate-700 text-slate-300',
    icon: MinusCircle,
    iconClass: 'text-slate-400',
  },
};

function formatCheckTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export default function PreGameCheckCard({ onOpenIpHunter }: PreGameCheckCardProps) {
  const [config, setConfig] = useState<PreGameCheckConfig>(() => getPreGameConfig());
  const [pingInput, setPingInput] = useState<string>(() =>
    String(getPreGameConfig().maxFrankfurtPingMs)
  );
  const [showThresholdEdit, setShowThresholdEdit] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<PreGameCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const commitThreshold = (rawValue: string): PreGameCheckConfig => {
    const parsed = Number(rawValue);
    const saved = savePreGameConfig({
      maxFrankfurtPingMs: Number.isFinite(parsed) ? parsed : config.maxFrankfurtPingMs,
    });
    setConfig(saved);
    setPingInput(String(saved.maxFrankfurtPingMs));
    return saved;
  };

  const handleRunCheck = async () => {
    if (isRunning) {
      abortRef.current?.abort();
      abortRef.current = null;
      setIsRunning(false);
      return;
    }

    const activeConfig = commitThreshold(pingInput);
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setError(null);

    try {
      const checkResult = await runPreGameCheck(activeConfig, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setResult(checkResult);
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      setError(err instanceof Error ? err.message : 'تعذر إكمال فحص جاهزية اللعب.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsRunning(false);
      }
    }
  };

  const verdictMeta =
    result?.verdict === 'ready'
      ? {
          label: 'جاهز للعب ✅',
          boxClass: 'bg-emerald-950/65 border-emerald-500/45 text-emerald-100',
          titleClass: 'text-emerald-300',
        }
      : result?.verdict === 'warning'
        ? {
            label: 'جاهز مع ملاحظات ⚠️',
            boxClass: 'bg-amber-950/65 border-amber-500/45 text-amber-100',
            titleClass: 'text-amber-300',
          }
        : {
            label: 'غير جاهز للعب ❌',
            boxClass: 'bg-rose-950/65 border-rose-500/45 text-rose-100',
            titleClass: 'text-rose-300',
          };

  const tiles: Array<{
    key: 'ip' | 'tower' | 'rf' | 'euPing';
    item: PreGameCheckItem;
    tileIcon: typeof Globe;
  }> = result
    ? [
        { key: 'ip', item: result.checks.ip, tileIcon: Globe },
        { key: 'tower', item: result.checks.tower, tileIcon: Radio },
        { key: 'rf', item: result.checks.rf, tileIcon: Signal },
        { key: 'euPing', item: result.checks.euPing, tileIcon: Wifi },
      ]
    : [];

  return (
    <section className="cyber-card p-4 sm:p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-indigo-950/85 border border-indigo-500/40 flex items-center justify-center text-indigo-300 shrink-0">
            <Gamepad2 size={22} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-black text-slate-100">
                فحص جاهزية اللعب السريع
              </h3>
              <button
                type="button"
                onClick={() => setShowThresholdEdit((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0b1120] hover:bg-slate-800 border border-slate-700/80 text-[11px] font-bold text-slate-300 transition-colors cursor-pointer"
                title="تعديل الحد الأقصى المقبول لبنق فرانكفورت"
              >
                <SlidersHorizontal size={11} className="text-cyan-400" />
                <span>حد البنق:</span>
                <span dir="ltr" className="font-mono text-cyan-300 data-ltr">
                  ≤ {config.maxFrankfurtPingMs} ms
                </span>
              </button>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              يفحص النطاق + البرج + الإشارة + بنق فرانكفورت خلال ثانيتين
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {showThresholdEdit && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitThreshold(pingInput);
                setShowThresholdEdit(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0b1120] border border-cyan-500/40"
            >
              <label
                htmlFor="pregame-max-ping-input"
                className="text-[11px] font-bold text-slate-300 whitespace-nowrap"
              >
                حد فرانكفورت (ms):
              </label>
              <input
                id="pregame-max-ping-input"
                type="number"
                min={20}
                max={500}
                step={5}
                dir="ltr"
                value={pingInput}
                disabled={isRunning}
                onChange={(e) => setPingInput(e.target.value)}
                onBlur={() => commitThreshold(pingInput)}
                className="w-16 px-2 py-0.5 rounded-lg bg-[#131c2e] border border-slate-700 focus:border-cyan-500 text-xs font-mono font-bold text-cyan-300 text-center outline-none"
              />
              <button
                type="submit"
                className="px-2 py-0.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-[11px] font-bold text-white cursor-pointer"
              >
                حفظ
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={() => void handleRunCheck()}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-colors cursor-pointer ${
              isRunning
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-cyan-600 hover:bg-cyan-500 text-white'
            }`}
          >
            {isRunning ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                <span>جاري الفحص...</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-800/80 text-[10px]">
                  <Square size={10} />
                  إلغاء
                </span>
              </>
            ) : (
              <>
                <Zap size={15} />
                <span>فحص الجاهزية الآن</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Honest Error Banner */}
      {error && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/45 flex items-center gap-2 text-xs text-rose-200">
          <XCircle size={15} className="text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Results View */}
      {result && (
        <div className="space-y-3.5">
          {/* Verdict Banner */}
          <div
            className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${verdictMeta.boxClass}`}
          >
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-sm sm:text-base font-black ${verdictMeta.titleClass}`}>
                  {verdictMeta.label}
                </span>
                {result.isDemo && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-950 border border-amber-500/50 text-amber-300 text-[10px] font-bold">
                    وضع تجريبي (Demo)
                  </span>
                )}
                <span
                  dir="ltr"
                  className="text-[11px] font-mono opacity-75 tabular-nums data-ltr"
                >
                  {formatCheckTime(result.timestamp)}
                </span>
              </div>
              <p className="text-xs opacity-90 leading-relaxed">{result.summary}</p>
            </div>

            {/* Direct 1-click corrective actions */}
            {(result.checks.ip.status === 'fail' || result.checks.rf.status === 'fail') && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {result.checks.ip.status === 'fail' && (
                  <button
                    type="button"
                    onClick={onOpenIpHunter}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Crosshair size={14} />
                    <span>صيد IP الآن</span>
                  </button>
                )}
                {result.checks.rf.status === 'fail' && (
                  <Link
                    to="/bands"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors"
                  >
                    <Radio size={14} />
                    <span>فحص الترددات</span>
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* 4 Compact Status Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {tiles.map(({ key, item, tileIcon: TileIcon }) => {
              const meta = ITEM_META[item.status];
              const StatusIcon = meta.icon;
              return (
                <div
                  key={key}
                  className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${meta.cardClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300 truncate">
                      <TileIcon size={13} className="text-cyan-400 shrink-0" />
                      <span className="truncate">{item.title}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${meta.badgeClass}`}
                    >
                      <StatusIcon size={11} className={meta.iconClass} />
                      <span>{meta.badge}</span>
                    </span>
                  </div>

                  <div
                    dir="ltr"
                    className="font-mono text-xs font-black text-slate-100 tabular-nums text-left truncate data-ltr"
                    title={item.value}
                  >
                    {item.value}
                  </div>

                  <p className="text-[11px] text-slate-400 leading-relaxed">{item.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
