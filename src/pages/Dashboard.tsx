import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Radio,
  Wifi,
  Clock,
  Globe,
  RefreshCw,
  Power,
  Crosshair,
  Copy,
  Check,
  ExternalLink,
  Sliders,
  Gauge,
  Activity,
  Signal,
  AlertTriangle,
  Database,
  Loader2,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import AuthGate from '../components/AuthGate';
import CircularGauge from '../components/CircularGauge';
import IpHunterModal from '../components/IpHunterModal';
import PreGameCheckCard from '../components/PreGameCheckCard';
import {
  getActiveRouterClient,
  toast,
  useConnection,
  useTelemetry,
} from '../core/state/appStore';
import { pollingCoordinator, usePollingScopes } from '../core/state/PollingCoordinator';
import {
  decodeEarfcn,
  decodeLteBand,
  decodeTowerCell,
  getCarrierInfo,
} from '../utils/bandInfo';
import {
  calcSignalBars,
  getNetworkTypeInfo,
} from '../utils/signalCalc';
import { formatBytes, formatDuration, formatSpeed, speedToColor } from '../utils/dataFormat';
import { safeCopyText } from '../utils/safeCopy';

export default function Dashboard() {
  usePollingScopes(['core', 'signal', 'traffic'], 2500);

  const { capabilities, routerHost, mode } = useConnection();
  const {
    status,
    signal,
    deviceInfo,
    traffic,
    monthly,
    plmn,
    wanIp,
    dataEnabled,
    netMode,
  } = useTelemetry();

  const [speedInBits, setSpeedInBits] = useState(true);
  const [ipHunterOpen, setIpHunterOpen] = useState(false);
  const [copiedIp, setCopiedIp] = useState(false);
  const [confirmReboot, setConfirmReboot] = useState(false);

  // Per-button loading states
  const [isTogglingData, setIsTogglingData] = useState(false);
  const [isRefreshingIp, setIsRefreshingIp] = useState(false);
  const [isRebooting, setIsRebooting] = useState(false);
  const [switchingNetMode, setSwitchingNetMode] = useState<string | null>(null);

  const netTypeCode = status?.currentNetworkTypeEx || status?.currentNetworkType;
  const networkInfo = useMemo(() => getNetworkTypeInfo(netTypeCode), [netTypeCode]);
  const signalBars = useMemo(() => calcSignalBars(status?.signalStrength), [status?.signalStrength]);

  const carrierInfo = useMemo(
    () => getCarrierInfo(plmn?.numeric || signal?.plmn || ''),
    [plmn?.numeric, signal?.plmn]
  );

  const carrierDisplay =
    carrierInfo?.name || plmn?.fullName || plmn?.shortName || '—';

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

  const earfcnInfo = useMemo(() => {
    if (!signal?.arfcn) return null;
    return decodeEarfcn(signal.arfcn);
  }, [signal?.arfcn]);

  const effectiveWanIp = wanIp || deviceInfo?.wanIpAddress || '';
  const activeLteBandLabel = netMode?.lteBand
    ? decodeLteBand(netMode.lteBand, capabilities?.supported4gHex)
    : '—';

  const connectionStatusText =
    status == null
      ? '—'
      : status.connectionStatus === 901
        ? 'متصل بالإنترنت'
        : status.connectionStatus === 900
          ? 'جاري الاتصال...'
          : status.connectionStatus === 902
            ? 'بيانات متوقفة'
            : status.connectionStatus === 903
              ? 'جاري قطع الاتصال...'
              : `حالة ${status.connectionStatus}`;

  const handleToggleData = async () => {
    if (dataEnabled === null || isTogglingData) return;
    const nextEnable = !dataEnabled;
    setIsTogglingData(true);
    try {
      const ok = await getActiveRouterClient().toggleData(nextEnable);
      if (ok) {
        toast.success(
          nextEnable ? 'تم تفعيل بيانات الشريحة' : 'تم إيقاف بيانات الشريحة',
          nextEnable ? 'جاري إعادة الاتصال بالشبكة الخلوية.' : 'تم فصل اتصال البيانات.'
        );
        pollingCoordinator.triggerNow();
      } else {
        toast.error('فشل تغيير حالة البيانات', 'رفض الراوتر الأمر أو انتهت الجلسة.');
      }
    } catch (err) {
      toast.error(
        'خطأ أثناء تبديل البيانات',
        err instanceof Error ? err.message : 'تعذر التواصل مع الراوتر.'
      );
    } finally {
      setIsTogglingData(false);
    }
  };

  const handleRefreshIp = async () => {
    if (isRefreshingIp) return;
    setIsRefreshingIp(true);
    try {
      const res = await getActiveRouterClient().refreshDataConnection();
      if (res.ok) {
        toast.success('تم تجديد جلسة البيانات', 'سيظهر عنوان WAN IP الجديد خلال لحظات.');
        pollingCoordinator.triggerNow();
      } else {
        toast.error('فشل تجديد عنوان الـ IP', res.error || 'تعذر إعادة تشغيل البيانات.');
      }
    } catch (err) {
      toast.error(
        'خطأ أثناء تجديد الـ IP',
        err instanceof Error ? err.message : 'تعذر التواصل مع الراوتر.'
      );
    } finally {
      setIsRefreshingIp(false);
    }
  };

  const handleQuickNetMode = async (
    targetKey: string,
    modeCode: string,
    label: string,
    netOption?: string
  ) => {
    if (switchingNetMode) return;
    setSwitchingNetMode(targetKey);
    try {
      const preservedNetworkBand = netMode?.networkBand || '3FFFFFFF';
      const preservedLteBand =
        netMode?.lteBand || capabilities?.supported4gHex || '7FFFFFFFFFFFFFFF';

      const ok = await getActiveRouterClient().setNetMode(
        modeCode,
        preservedNetworkBand,
        preservedLteBand,
        netOption
      );

      if (ok) {
        toast.success(
          `تم التحويل إلى ${label}`,
          `تم الحفاظ على إعداد ترددات 4G: ${decodeLteBand(preservedLteBand, capabilities?.supported4gHex)}`
        );
        pollingCoordinator.triggerNow();
      } else {
        toast.error('فشل تغيير نمط الشبكة', 'رفض الراوتر الأمر أو الموديل لا يدعم هذا النمط.');
      }
    } catch (err) {
      toast.error(
        'خطأ في تغيير نمط الشبكة',
        err instanceof Error ? err.message : 'تعذر التواصل مع الراوتر.'
      );
    } finally {
      setSwitchingNetMode(null);
    }
  };

  const handleReboot = async () => {
    if (isRebooting) return;
    setIsRebooting(true);
    try {
      const res = await getActiveRouterClient().reboot();
      setConfirmReboot(false);
      if (res.ok) {
        toast.warning(
          'جاري إعادة تشغيل الراوتر',
          'سينقطع الاتصال لمدة 45–90 ثانية حتى يعود الراوتر للعمل.'
        );
      } else {
        toast.error('فشل إرسال أمر إعادة التشغيل', res.error || 'تحقق من صلاحية الجلسة.');
      }
    } catch (err) {
      toast.error(
        'خطأ أثناء إعادة التشغيل',
        err instanceof Error ? err.message : 'تعذر التواصل مع الراوتر.'
      );
    } finally {
      setIsRebooting(false);
    }
  };

  const handleCopyIp = async () => {
    if (!effectiveWanIp) return;
    const ok = await safeCopyText(effectiveWanIp);
    if (ok) {
      setCopiedIp(true);
      toast.success('تم نسخ عنوان WAN IP', effectiveWanIp);
      setTimeout(() => setCopiedIp(false), 1800);
    }
  };

  const dlRate = traffic?.currentDownloadRate ?? 0;
  const ulRate = traffic?.currentUploadRate ?? 0;

  // Build capability-driven network mode choices (5G shown ONLY when supports5G === true)
  const quickModes: Array<{
    key: string;
    label: string;
    modeCode: string;
    netOption?: string;
    active: boolean;
  }> = [
    {
      key: 'auto',
      label: capabilities?.supports5G ? 'تلقائي (5G/4G/3G)' : 'تلقائي (4G/3G)',
      modeCode: '00',
      active: netMode?.networkMode === '00' && !netMode?.networkOption,
    },
    ...(capabilities?.supports5G
      ? [
          {
            key: '5g_dual',
            label: '5G + 4G (NSA/SA)',
            modeCode: '00',
            netOption: '2',
            active: netMode?.networkMode === '00' && netMode?.networkOption === '2',
          },
        ]
      : []),
    {
      key: '4g',
      label: '4G LTE فقط',
      modeCode: '03',
      active: netMode?.networkMode === '03',
    },
    {
      key: '3g',
      label: '3G فقط',
      modeCode: '02',
      active: netMode?.networkMode === '02',
    },
  ];

  return (
    <AuthGate title="لوحة التحكم">
      <div className="space-y-4 sm:space-y-5 animate-fade-in">
        {/* Top Hero Telemetry Summary Bar */}
        <section className="cyber-card p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Carrier & Network Identity */}
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-cyan-950/80 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                <Signal size={24} />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-black text-slate-50 truncate">
                    {carrierInfo?.flag ? `${carrierInfo.flag} ` : ''}
                    {carrierDisplay}
                  </h2>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-xs font-black border"
                    style={{
                      color: networkInfo.color,
                      borderColor: `${networkInfo.color}55`,
                      backgroundColor: `${networkInfo.color}1a`,
                    }}
                  >
                    {networkInfo.label}
                  </span>
                  {signal?.band && (
                    <span
                      dir="ltr"
                      className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-800 border border-slate-600/70 text-cyan-300"
                    >
                      B{signal.band}
                      {signal.dlBandwidth ? ` · ${signal.dlBandwidth}` : ''}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                  <span>
                    الموديل:{' '}
                    <strong className="text-slate-200 font-mono" dir="ltr">
                      {deviceInfo?.deviceName || capabilities?.modelName || '—'}
                    </strong>
                  </span>
                  <span>
                    الحالة:{' '}
                    <strong
                      className={
                        status?.connectionStatus === 901
                          ? 'text-emerald-400'
                          : status
                            ? 'text-amber-400'
                            : 'text-slate-400'
                      }
                    >
                      {connectionStatusText}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    الأبراج:
                    <span className="inline-flex items-end gap-0.5 h-3.5 ms-1" aria-label={`${signalBars} من 5`}>
                      {[1, 2, 3, 4, 5].map((bar) => (
                        <span
                          key={bar}
                          className={`w-1 rounded-xs ${
                            bar <= signalBars ? 'bg-cyan-400' : 'bg-slate-700'
                          }`}
                          style={{ height: `${bar * 20}%` }}
                        />
                      ))}
                    </span>
                    <span dir="ltr" className="font-mono text-[11px] text-slate-300 tabular-nums">
                      {status ? `${signalBars}/5` : '—'}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Router Controls */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleToggleData()}
                disabled={dataEnabled === null || isTogglingData}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                  dataEnabled
                    ? 'bg-emerald-950/75 hover:bg-emerald-900/75 border-emerald-500/45 text-emerald-300'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600/70 text-slate-200'
                }`}
              >
                {isTogglingData ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : dataEnabled ? (
                  <ToggleRight size={16} />
                ) : (
                  <ToggleLeft size={16} />
                )}
                <span>
                  {dataEnabled === null
                    ? 'البيانات: —'
                    : dataEnabled
                      ? 'البيانات: مفعلة'
                      : 'البيانات: متوقفة'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleRefreshIp()}
                disabled={isRefreshingIp}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-cyan-950/75 hover:bg-cyan-900/75 border border-cyan-500/45 text-cyan-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={14} className={isRefreshingIp ? 'animate-spin' : ''} />
                <span>تجديد IP</span>
              </button>

              <button
                type="button"
                onClick={() => setIpHunterOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-950/75 hover:bg-indigo-900/75 border border-indigo-500/45 text-indigo-300 transition-colors cursor-pointer"
              >
                <Crosshair size={14} />
                <span>صائد الـ IP</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmReboot(true)}
                disabled={isRebooting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-950/70 hover:bg-rose-900/70 border border-rose-500/45 text-rose-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Power size={14} />
                <span>إعادة تشغيل</span>
              </button>
            </div>
          </div>

          {/* Inline Reboot Confirmation */}
          {confirmReboot && (
            <div className="mt-4 p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-rose-100">
                <AlertTriangle size={16} className="text-rose-400 shrink-0" />
                <span>
                  هل تريد فعلاً إعادة تشغيل الراوتر ({routerHost})؟ سينقطع الإنترنت مؤقتاً.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmReboot(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => void handleReboot()}
                  disabled={isRebooting}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isRebooting && <Loader2 size={13} className="animate-spin" />}
                  تأكيد إعادة التشغيل
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Pre-Game Quick Check Card */}
        <PreGameCheckCard onOpenIpHunter={() => setIpHunterOpen(true)} />

        {/* Primary 4 RF Gauges */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <CircularGauge
            label="RSRP"
            subtitle="قوة الإشارة المرجعية"
            value={signal?.rsrp}
            type="rsrp"
            unit="dBm"
          />
          <CircularGauge
            label="SINR"
            subtitle="نقاء الإشارة للتشويش"
            value={signal?.sinr}
            type="sinr"
            unit="dB"
          />
          <CircularGauge
            label="RSRQ"
            subtitle="جودة الإشارة المستقبلة"
            value={signal?.rsrq}
            type="rsrq"
            unit="dB"
          />
          <CircularGauge
            label="RSSI"
            subtitle="إجمالي طاقة الاستقبال"
            value={signal?.rssi}
            type="rssi"
            unit="dBm"
          />
        </section>

        {/* Live Speed + Traffic + Quick Network Mode */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Live Speed & Consumption (7 cols) */}
          <div className="lg:col-span-7 cyber-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity size={17} className="text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  سرعة الاتصال واستهلاك البيانات
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSpeedInBits((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg bg-[#0b1120] border border-slate-700/70 text-[11px] font-mono font-bold text-cyan-300 hover:border-cyan-500/50 transition-colors cursor-pointer"
              >
                الوحدة: {speedInBits ? 'Mbps' : 'MB/s'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-700/60">
                <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                  <ArrowDown size={14} className="text-emerald-400" />
                  <span>سرعة التحميل</span>
                </div>
                <div
                  dir="ltr"
                  className="text-xl sm:text-2xl font-mono font-black tabular-nums text-left"
                  style={{ color: traffic ? speedToColor(dlRate) : '#94a3b8' }}
                >
                  {traffic ? formatSpeed(dlRate, speedInBits) : '—'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-700/60">
                <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                  <ArrowUp size={14} className="text-cyan-400" />
                  <span>سرعة الرفع</span>
                </div>
                <div
                  dir="ltr"
                  className="text-xl sm:text-2xl font-mono font-black tabular-nums text-left"
                  style={{ color: traffic ? speedToColor(ulRate) : '#94a3b8' }}
                >
                  {traffic ? formatSpeed(ulRate, speedInBits) : '—'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">بيانات الجلسة</span>
                <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums block text-left">
                  {traffic ? formatBytes(traffic.currentDownload + traffic.currentUpload) : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">استهلاك الشهر</span>
                <span dir="ltr" className="font-mono font-bold text-cyan-300 tabular-nums block text-left">
                  {monthly
                    ? formatBytes(monthly.currentMonthDownload + monthly.currentMonthUpload)
                    : traffic
                      ? formatBytes(traffic.totalDownload + traffic.totalUpload)
                      : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 flex items-center gap-1 mb-0.5">
                  <Clock size={11} /> مدة الجلسة
                </span>
                <span dir="ltr" className="font-mono font-bold text-slate-100 tabular-nums block text-left">
                  {traffic ? formatDuration(traffic.currentConnectTime) : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 flex items-center gap-1 mb-0.5">
                  <Wifi size={11} /> أجهزة Wi-Fi
                </span>
                <span dir="ltr" className="font-mono font-bold text-emerald-300 tabular-nums block text-left">
                  {status ? `${status.currentWifiUser}` : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Network Mode & Shortcuts (5 cols) */}
          <div className="lg:col-span-5 cyber-card p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sliders size={16} className="text-cyan-400" />
                  <h3 className="text-sm font-bold text-slate-100">تبديل نمط الشبكة السريع</h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  {capabilities?.supports5G ? 'يدعم 5G' : '4G LTE'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {quickModes.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    disabled={switchingNetMode !== null}
                    onClick={() =>
                      void handleQuickNetMode(m.key, m.modeCode, m.label, m.netOption)
                    }
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                      m.active
                        ? 'bg-cyan-950/85 border-cyan-500/60 text-cyan-300'
                        : 'bg-[#0b1120] border-slate-700/70 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {switchingNetMode === m.key && (
                      <Loader2 size={13} className="animate-spin shrink-0" />
                    )}
                    <span className="truncate">{m.label}</span>
                  </button>
                ))}
              </div>

              <div className="p-2.5 rounded-xl bg-[#0b1120] border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between gap-2">
                <span>قناع ترددات 4G الحالي:</span>
                <span dir="ltr" className="font-mono font-bold text-slate-200 truncate">
                  {activeLteBandLabel}
                </span>
              </div>
            </div>

            {/* Clean Navigation Shortcuts (Replaces removed fast.com iframe) */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
              <Link
                to="/bands"
                className="py-2.5 px-3 rounded-xl bg-[#0b1120] hover:bg-[#1a263d] border border-slate-700/70 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Radio size={14} className="text-cyan-400" />
                قفل ودمج الترددات
              </Link>
              <Link
                to="/diagnostics"
                className="py-2.5 px-3 rounded-xl bg-[#0b1120] hover:bg-[#1a263d] border border-slate-700/70 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Gauge size={14} className="text-emerald-400" />
                فحص البنق والسرعة
              </Link>
            </div>
          </div>
        </section>

        {/* Honest Tower Card & WAN IP / DNS Details */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Tower Card (7 cols) */}
          <div className="lg:col-span-7 cyber-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio size={17} className="text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  معلومات البرج الخلوي (3GPP)
                </h3>
              </div>
              {tower && tower.enodebId > 0 && (
                <a
                  href={tower.cellMapperUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-400 hover:text-cyan-300"
                >
                  <span>CellMapper</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">eNodeB ID</span>
                <span dir="ltr" className="font-mono font-black text-slate-100 tabular-nums block text-left">
                  {tower && tower.enodebId > 0 ? tower.enodebId : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">Sector ID</span>
                <span dir="ltr" className="font-mono font-black text-cyan-300 tabular-nums block text-left">
                  {tower && tower.eci > 0 ? tower.sectorId : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">PCI</span>
                <span dir="ltr" className="font-mono font-black text-slate-100 tabular-nums block text-left">
                  {tower && tower.pci !== null ? tower.pci : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">Cell ID</span>
                <span dir="ltr" className="font-mono font-bold text-slate-200 tabular-nums block text-left truncate">
                  {signal?.cellId || '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">EARFCN</span>
                <span dir="ltr" className="font-mono font-bold text-slate-200 tabular-nums block text-left">
                  {signal?.arfcn || '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">تردد التحميل</span>
                <span dir="ltr" className="font-mono font-bold text-emerald-300 tabular-nums block text-left">
                  {earfcnInfo
                    ? `${earfcnInfo.dlFreqMhz} MHz`
                    : signal?.dlFreqMhz
                      ? /mhz/i.test(String(signal.dlFreqMhz))
                        ? String(signal.dlFreqMhz).replace(/\s*mhz/i, ' MHz').trim()
                        : `${signal.dlFreqMhz} MHz`
                      : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">عرض النطاق (DL/UL)</span>
                <span dir="ltr" className="font-mono font-bold text-slate-200 tabular-nums block text-left">
                  {signal?.dlBandwidth || signal?.ulBandwidth
                    ? `${signal.dlBandwidth || '—'} / ${signal.ulBandwidth || '—'}`
                    : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">TAC / PLMN</span>
                <span dir="ltr" className="font-mono font-bold text-slate-200 tabular-nums block text-left truncate">
                  {signal?.tac || '—'} · {plmn?.numeric || signal?.plmn || '—'}
                </span>
              </div>
            </div>
          </div>

          {/* WAN IP & Network Identity (5 cols) */}
          <div className="lg:col-span-5 cyber-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe size={17} className="text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-100">عنوان الإنترنت (WAN IP)</h3>
              </div>
              <button
                type="button"
                onClick={() => setIpHunterOpen(true)}
                className="text-xs font-bold text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Crosshair size={13} />
                فتح الصائد
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-700/70 flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] text-slate-400 block">WAN IPv4</span>
                <span dir="ltr" className="text-lg font-mono font-black text-slate-50 tabular-nums">
                  {effectiveWanIp || '—'}
                </span>
              </div>
              {effectiveWanIp && (
                <button
                  type="button"
                  onClick={() => void handleCopyIp()}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedIp ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                  {copiedIp ? 'تم' : 'نسخ'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">DNS الأساسي</span>
                <span dir="ltr" className="font-mono font-bold text-slate-200 block text-left truncate">
                  {status?.primaryDns || deviceInfo?.primaryDns || '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                <span className="text-[11px] text-slate-400 block mb-0.5">DNS الثانوي</span>
                <span dir="ltr" className="font-mono font-bold text-slate-200 block text-left truncate">
                  {status?.secondaryDns || deviceInfo?.secondaryDns || '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800 col-span-2 flex items-center justify-between">
                <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                  <Database size={12} /> عنوان الإدارة المحلي ({mode === 'demo' ? 'تجريبي' : 'حقيقي'})
                </span>
                <span dir="ltr" className="font-mono font-bold text-cyan-300">
                  {routerHost}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <IpHunterModal
        isOpen={ipHunterOpen}
        onClose={() => setIpHunterOpen(false)}
        currentIp={effectiveWanIp}
        signal={signal}
        plmn={plmn}
      />
    </AuthGate>
  );
}
