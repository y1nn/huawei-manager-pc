import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Cable,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Gamepad2,
  Laptop,
  Loader2,
  RefreshCw,
  RotateCcw,
  Router,
  Save,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tv,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { ConnectedDevice, MacFilterSettings, WlanBandSettings, WlanSettings } from '../api/types';
import { AuthGate } from '../components/AuthGate';
import {
  getActiveRouterClient,
  toast,
  useConnection,
} from '../core/state/appStore';
import { isRouterError } from '../core/transport/RouterTransport';
import { normalizeMac, setCustomDeviceName } from '../utils/macVendors';
import { safeCopyText } from '../utils/safeCopy';

type WifiTab = 'devices' | 'settings';

const CHANNELS_24 = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13'];
const CHANNELS_5 = [
  '0',
  '36',
  '40',
  '44',
  '48',
  '52',
  '56',
  '60',
  '64',
  '100',
  '104',
  '108',
  '112',
  '116',
  '132',
  '136',
  '140',
  '149',
  '153',
  '157',
  '161',
  '165',
];

const AUTH_MODES: Array<{ value: string; label: string }> = [
  { value: 'WPA2-PSK', label: 'WPA2-PSK (الأفضل والأكثر أماناً)' },
  { value: 'WPA/WPA2-PSK', label: 'WPA/WPA2-PSK (توافقية عالية)' },
  { value: 'OPEN', label: 'مفتوحة بدون كلمة مرور (OPEN)' },
];

const BANDWIDTHS_24 = [
  { value: '20/40', label: 'تلقائي (20/40 MHz)' },
  { value: '20', label: '20 MHz (استقرار أعلى)' },
  { value: '40', label: '40 MHz (سرعة أعلى)' },
];

const BANDWIDTHS_5 = [
  { value: '20/40/80', label: 'تلقائي (20/40/80 MHz)' },
  { value: '20', label: '20 MHz' },
  { value: '40', label: '40 MHz' },
  { value: '80', label: '80 MHz (أعلى سرعة لـ 5GHz)' },
];

const DEVICES_POLL_INTERVAL_MS = 8000;

interface RtlSwitchProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
}

function RtlSwitch({ checked, disabled, onChange, ariaLabel }: RtlSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      dir="ltr"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? 'bg-cyan-500' : 'bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

function normalizeAuthMode(raw: string): string {
  const upper = (raw || '').trim().toUpperCase();
  if (!upper) return 'WPA2-PSK';
  if (upper.includes('OPEN') || upper === 'NONE') return 'OPEN';
  if (upper.includes('WPA/WPA2') || upper.includes('MIX')) return 'WPA/WPA2-PSK';
  return 'WPA2-PSK';
}

function DeviceIcon({ type }: { type?: ConnectedDevice['deviceType'] }) {
  switch (type) {
    case 'mobile':
      return <Smartphone size={17} className="text-cyan-400" />;
    case 'pc':
      return <Laptop size={17} className="text-sky-400" />;
    case 'tv':
      return <Tv size={17} className="text-purple-400" />;
    case 'console':
      return <Gamepad2 size={17} className="text-emerald-400" />;
    case 'router':
      return <Router size={17} className="text-amber-400" />;
    default:
      return <Wifi size={17} className="text-slate-400" />;
  }
}

export default function WifiSecurity() {
  const connection = useConnection();
  const isReady = connection.mode === 'demo' || connection.phase === 'AUTHENTICATED';

  const [activeTab, setActiveTab] = useState<WifiTab>('devices');

  // Connected devices + MAC Filter state
  const [devices, setDevices] = useState<ConnectedDevice[]>([]);
  const [macFilter, setMacFilter] = useState<MacFilterSettings>({ policy: 0, macList: [] });
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [busyMac, setBusyMac] = useState<string | null>(null);

  // Inline device rename state
  const [editingMac, setEditingMac] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState('');

  // WLAN Settings state (fetched ONCE on mount or manual refresh — NEVER overwritten by timer!)
  const [serverWlan, setServerWlan] = useState<WlanSettings | null>(null);
  const [form24, setForm24] = useState<WlanBandSettings | null>(null);
  const [form5, setForm5] = useState<WlanBandSettings | null>(null);
  const [dirty24, setDirty24] = useState(false);
  const [dirty5, setDirty5] = useState(false);
  const [wlanLoading, setWlanLoading] = useState(false);
  const [wlanError, setWlanError] = useState<string | null>(null);
  const [savingBand, setSavingBand] = useState<'2.4GHz' | '5GHz' | null>(null);
  const [showPass24, setShowPass24] = useState(false);
  const [showPass5, setShowPass5] = useState(false);

  const isMutatingRef = useRef(false);
  const devicesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const devicesAbortRef = useRef<AbortController | null>(null);
  const wlanAbortRef = useRef<AbortController | null>(null);

  const fetchDevicesAndFilter = useCallback(async (showSpinner = false) => {
    if (!isReady) return;
    devicesAbortRef.current?.abort();
    const controller = new AbortController();
    devicesAbortRef.current = controller;

    if (showSpinner) setDevicesLoading(true);
    setDevicesError(null);

    try {
      const client = getActiveRouterClient();
      const [devs, filter] = await Promise.all([
        client.getConnectedDevices(controller.signal),
        client.getMacFilter(controller.signal).catch((err) => {
          if (isRouterError(err) && (err.code === 'UNSUPPORTED' || err.code === 'HILINK_ERROR')) {
            return { policy: 0 as const, macList: [] };
          }
          throw err;
        }),
      ]);
      if (controller.signal.aborted) return;
      setDevices(devs);
      setMacFilter(filter);
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = isRouterError(err) ? err.message : 'تعذر جلب قائمة الأجهزة المتصلة';
      setDevicesError(msg);
    } finally {
      if (!controller.signal.aborted) {
        setDevicesLoading(false);
      }
    }
  }, [isReady]);

  // Non-overlapping 8s setTimeout poll for Devices + MAC Filter (pauses while hidden or mutating)
  useEffect(() => {
    if (!isReady || activeTab !== 'devices') {
      if (devicesTimerRef.current) {
        clearTimeout(devicesTimerRef.current);
        devicesTimerRef.current = null;
      }
      devicesAbortRef.current?.abort();
      return;
    }

    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      devicesTimerRef.current = setTimeout(() => {
        void runCycle();
      }, DEVICES_POLL_INTERVAL_MS);
    };

    const runCycle = async () => {
      if (cancelled) return;
      if (
        (typeof document !== 'undefined' && document.visibilityState === 'hidden') ||
        isMutatingRef.current
      ) {
        scheduleNext();
        return;
      }
      await fetchDevicesAndFilter(false);
      scheduleNext();
    };

    const handleVisibility = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        !cancelled &&
        !isMutatingRef.current
      ) {
        if (devicesTimerRef.current) {
          clearTimeout(devicesTimerRef.current);
          devicesTimerRef.current = null;
        }
        void runCycle();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    const startTimer = setTimeout(() => {
      void fetchDevicesAndFilter(true).then(() => {
        scheduleNext();
      });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(startTimer);
      if (devicesTimerRef.current) {
        clearTimeout(devicesTimerRef.current);
        devicesTimerRef.current = null;
      }
      devicesAbortRef.current?.abort();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [isReady, activeTab, connection.mode, connection.routerHost, fetchDevicesAndFilter]);

  // Fetch WLAN Settings ONCE on mount / mode change / manual Refresh (NEVER on timer!)
  const fetchWlanSettings = useCallback(
    async (forceOverwrite = false) => {
      if (!isReady) return;
      wlanAbortRef.current?.abort();
      const controller = new AbortController();
      wlanAbortRef.current = controller;

      setWlanLoading(true);
      setWlanError(null);

      try {
        const data = await getActiveRouterClient().getWlanSettings(controller.signal);
        if (controller.signal.aborted) return;

        const normalized: WlanSettings = {
          wifi24: data.wifi24
            ? {
                ...data.wifi24,
                authMode: normalizeAuthMode(data.wifi24.authMode),
                channel: data.wifi24.autoChannel ? '0' : data.wifi24.channel || '0',
                bandwidth: data.wifi24.bandwidth || '20/40',
              }
            : null,
          wifi5: data.wifi5
            ? {
                ...data.wifi5,
                authMode: normalizeAuthMode(data.wifi5.authMode),
                channel: data.wifi5.autoChannel ? '0' : data.wifi5.channel || '0',
                bandwidth: data.wifi5.bandwidth || '20/40/80',
              }
            : null,
          guestWifi: data.guestWifi ?? null,
        };

        setServerWlan(normalized);
        if (forceOverwrite || !dirty24) {
          setForm24(normalized.wifi24 ? { ...normalized.wifi24 } : null);
          setDirty24(false);
        }
        if (forceOverwrite || !dirty5) {
          setForm5(normalized.wifi5 ? { ...normalized.wifi5 } : null);
          setDirty5(false);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = isRouterError(err) ? err.message : 'تعذر قراءة إعدادات الواي فاي من الراوتر';
        setWlanError(msg);
      } finally {
        if (!controller.signal.aborted) {
          setWlanLoading(false);
        }
      }
    },
    [isReady, dirty24, dirty5]
  );

  // Trigger initial WLAN fetch once when session becomes ready (or mode/host changes)
  const initialWlanLoadedKeyRef = useRef<string>('');
  useEffect(() => {
    const key = `${connection.mode}|${connection.routerHost}|${isReady}`;
    if (!isReady) {
      initialWlanLoadedKeyRef.current = '';
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    if (initialWlanLoadedKeyRef.current !== key) {
      initialWlanLoadedKeyRef.current = key;
      timer = setTimeout(() => {
        void fetchWlanSettings(true);
      }, 0);
    }
    return () => {
      if (timer) clearTimeout(timer);
      wlanAbortRef.current?.abort();
    };
  }, [isReady, connection.mode, connection.routerHost, fetchWlanSettings]);

  const handleBlockDevice = async (mac: string, label: string) => {
    const norm = normalizeMac(mac);
    if (!norm || busyMac) return;
    setBusyMac(norm);
    isMutatingRef.current = true;
    try {
      const res = await getActiveRouterClient().blockDevice(norm);
      if (res.ok) {
        toast.success('تم حظر الجهاز', `تمت إضافة ${label} (${norm}) إلى قائمة الحظر`);
        await fetchDevicesAndFilter(false);
      } else {
        toast.error('فشل حظر الجهاز', res.error || 'رفض الراوتر حظر هذا العنوان');
      }
    } finally {
      isMutatingRef.current = false;
      setBusyMac(null);
    }
  };

  const handleUnblockDevice = async (mac: string) => {
    const norm = normalizeMac(mac);
    if (!norm || busyMac) return;
    setBusyMac(norm);
    isMutatingRef.current = true;
    try {
      const res = await getActiveRouterClient().unblockDevice(norm);
      if (res.ok) {
        toast.success('تم إلغاء الحظر', `تمت إزالة ${norm} من قائمة الحظر`);
        await fetchDevicesAndFilter(false);
      } else {
        toast.error('فشل إلغاء الحظر', res.error || 'رفض الراوتر تحديث قائمة الحظر');
      }
    } finally {
      isMutatingRef.current = false;
      setBusyMac(null);
    }
  };

  const handleStartRename = (dev: ConnectedDevice) => {
    setEditingMac(dev.macAddress);
    setEditNameValue(dev.customName || dev.hostName || '');
  };

  const handleSaveRename = (mac: string) => {
    setCustomDeviceName(mac, editNameValue);
    setDevices((prev) =>
      prev.map((d) =>
        normalizeMac(d.macAddress) === normalizeMac(mac)
          ? { ...d, customName: editNameValue.trim() || undefined }
          : d
      )
    );
    setEditingMac(null);
    toast.success('تم حفظ اسم الجهاز');
  };

  const handleCopy = async (text: string, label: string) => {
    const ok = await safeCopyText(text);
    if (ok) {
      toast.success(`تم نسخ ${label}`);
    } else {
      toast.error('تعذر النسخ إلى الحافظة');
    }
  };

  const updateBandForm = (
    band: '2.4GHz' | '5GHz',
    patch: Partial<WlanBandSettings>
  ) => {
    if (band === '2.4GHz') {
      setForm24((prev) => (prev ? { ...prev, ...patch } : prev));
      setDirty24(true);
    } else {
      setForm5((prev) => (prev ? { ...prev, ...patch } : prev));
      setDirty5(true);
    }
  };

  const handleResetBand = (band: '2.4GHz' | '5GHz') => {
    if (!serverWlan) return;
    if (band === '2.4GHz') {
      setForm24(serverWlan.wifi24 ? { ...serverWlan.wifi24 } : null);
      setDirty24(false);
    } else {
      setForm5(serverWlan.wifi5 ? { ...serverWlan.wifi5 } : null);
      setDirty5(false);
    }
  };

  const handleSaveBand = async (band: '2.4GHz' | '5GHz') => {
    const form = band === '2.4GHz' ? form24 : form5;
    if (!form || savingBand) return;

    const cleanSsid = form.ssid.trim();
    if (!cleanSsid) {
      toast.error('اسم الشبكة مطلوب', 'يرجى إدخال اسم شبكة Wi-Fi (SSID) صالح');
      return;
    }

    if (form.authMode !== 'OPEN' && form.wpaPsk.length < 8) {
      toast.error('كلمة المرور قصيرة', 'يجب أن تحتوي كلمة مرور WPA2 على 8 أحرف على الأقل');
      return;
    }

    setSavingBand(band);
    try {
      const payload: Partial<WlanBandSettings> = {
        enabled: form.enabled,
        ssid: cleanSsid,
        hideSsid: form.hideSsid,
        channel: form.channel,
        autoChannel: form.channel === '0',
        bandwidth: form.bandwidth,
        authMode: form.authMode,
        wpaEncryption: form.authMode === 'OPEN' ? 'NONE' : 'AES',
        wpaPsk: form.authMode === 'OPEN' ? '' : form.wpaPsk,
        isolated: form.isolated,
      };

      const res = await getActiveRouterClient().saveWlanBand(band, payload);
      if (res.ok) {
        toast.success(
          `تم حفظ إعدادات ${band}`,
          'سيتم إعادة تشغيل شبكة الواي فاي لثوانٍ وقد ينقطع اتصال الأجهزة مؤقتاً.'
        );
        if (band === '2.4GHz') {
          setDirty24(false);
          setServerWlan((prev) => (prev ? { ...prev, wifi24: { ...form, ssid: cleanSsid } } : prev));
        } else {
          setDirty5(false);
          setServerWlan((prev) => (prev ? { ...prev, wifi5: { ...form, ssid: cleanSsid } } : prev));
        }
      } else {
        toast.error(`فشل حفظ إعدادات ${band}`, res.error || 'رفض الراوتر حفظ الإعدادات');
      }
    } finally {
      setSavingBand(null);
    }
  };

  const blockedMacSet = useMemo(
    () => new Set(macFilter.macList.map((m) => normalizeMac(m))),
    [macFilter.macList]
  );

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter(
      (d) =>
        (d.customName || '').toLowerCase().includes(q) ||
        (d.hostName || '').toLowerCase().includes(q) ||
        (d.ipAddress || '').toLowerCase().includes(q) ||
        (d.macAddress || '').toLowerCase().includes(q) ||
        (d.vendor || '').toLowerCase().includes(q)
    );
  }, [devices, searchQuery]);

  const policyLabel =
    macFilter.policy === 2
      ? 'قائمة الحظر مفعّلة (Blacklist)'
      : macFilter.policy === 1
        ? 'القائمة البيضاء مفعّلة (Whitelist)'
        : 'فلترة MAC معطّلة';

  const renderBandForm = (
    band: '2.4GHz' | '5GHz',
    form: WlanBandSettings,
    isDirty: boolean,
    showPass: boolean,
    setShowPass: (v: boolean) => void
  ) => {
    const channels = band === '2.4GHz' ? CHANNELS_24 : CHANNELS_5;
    const bandwidths = band === '2.4GHz' ? BANDWIDTHS_24 : BANDWIDTHS_5;
    const isSaving = savingBand === band;

    return (
      <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                band === '5GHz'
                  ? 'bg-purple-500/15 border-purple-500/30 text-purple-300'
                  : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
              }`}
            >
              <Wifi size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-white">
                  شبكة Wi-Fi {band}
                </h3>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 border border-amber-500/40 text-amber-300">
                    تعديلات غير محفوظة
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {band === '2.4GHz'
                  ? 'مدى تغطية أوسع وتوافقية مع جميع الأجهزة'
                  : 'سرعة أعلى وتداخل أقل للألعاب والبث القريب'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs font-bold text-slate-300">
              {form.enabled ? 'مفعّلة' : 'معطّلة'}
            </span>
            <RtlSwitch
              checked={form.enabled}
              disabled={isSaving}
              ariaLabel={`تفعيل شبكة ${band}`}
              onChange={(checked) => updateBandForm(band, { enabled: checked })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* SSID */}
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1.5">
              اسم الشبكة (SSID)
            </label>
            <input
              type="text"
              value={form.ssid}
              disabled={isSaving}
              onChange={(e) => updateBandForm(band, { ssid: e.target.value })}
              placeholder="اسم شبكة الواي فاي"
              dir="ltr"
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            />
          </div>

          {/* Security Mode (Real HiLink modes only) */}
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1.5">
              نوع التشفير والأمان
            </label>
            <select
              value={form.authMode}
              disabled={isSaving}
              onChange={(e) => updateBandForm(band, { authMode: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              {AUTH_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Password */}
          <div className="md:col-span-2">
            <label className="text-xs font-bold text-slate-300 block mb-1.5">
              كلمة مرور الواي فاي
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={form.authMode === 'OPEN' ? '' : form.wpaPsk}
                  disabled={isSaving || form.authMode === 'OPEN'}
                  onChange={(e) => updateBandForm(band, { wpaPsk: e.target.value })}
                  placeholder={
                    form.authMode === 'OPEN'
                      ? 'الشبكة مفتوحة بدون كلمة مرور'
                      : '8 أحرف على الأقل'
                  }
                  dir="ltr"
                  className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-500 disabled:opacity-50 rounded-xl px-3.5 py-2.5 pl-10 text-sm text-white font-mono outline-none"
                />
                <button
                  type="button"
                  disabled={form.authMode === 'OPEN'}
                  onClick={() => setShowPass(!showPass)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white disabled:opacity-30"
                  aria-label="إظهار أو إخفاء كلمة المرور"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              <button
                type="button"
                disabled={form.authMode === 'OPEN' || !form.wpaPsk}
                onClick={() => void handleCopy(form.wpaPsk, 'كلمة مرور الواي فاي')}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 flex items-center gap-1.5 text-xs font-bold"
                title="نسخ كلمة المرور"
              >
                <Copy size={14} />
                <span className="hidden sm:inline">نسخ</span>
              </button>
            </div>
          </div>

          {/* Channel */}
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1.5">
              القناة اللاسلكية (Channel)
            </label>
            <select
              value={form.channel}
              disabled={isSaving}
              onChange={(e) =>
                updateBandForm(band, {
                  channel: e.target.value,
                  autoChannel: e.target.value === '0',
                })
              }
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              {channels.map((ch) => (
                <option key={ch} value={ch}>
                  {ch === '0' ? 'تلقائي (Auto)' : `القناة ${ch}`}
                </option>
              ))}
            </select>
          </div>

          {/* Bandwidth */}
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1.5">
              عرض النطاق (Bandwidth)
            </label>
            <select
              value={form.bandwidth}
              disabled={isSaving}
              onChange={(e) => updateBandForm(band, { bandwidth: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              {bandwidths.map((bw) => (
                <option key={bw.value} value={bw.value}>
                  {bw.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-3">
            <div>
              <span className="text-xs font-bold text-slate-200 block">إخفاء اسم الشبكة</span>
              <span className="text-[10px] text-slate-500">عدم بث الـ SSID للعامة</span>
            </div>
            <RtlSwitch
              checked={form.hideSsid}
              disabled={isSaving}
              ariaLabel={`إخفاء شبكة ${band}`}
              onChange={(checked) => updateBandForm(band, { hideSsid: checked })}
            />
          </div>

          <div className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-3">
            <div>
              <span className="text-xs font-bold text-slate-200 block">عزل الأجهزة (AP Isolation)</span>
              <span className="text-[10px] text-slate-500">منع اتصال الأجهزة المتصلة ببعضها</span>
            </div>
            <RtlSwitch
              checked={Boolean(form.isolated)}
              disabled={isSaving}
              ariaLabel={`عزل أجهزة ${band}`}
              onChange={(checked) => updateBandForm(band, { isolated: checked })}
            />
          </div>
        </div>

        {/* Disconnect warning & Save bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-800">
          <div className="flex items-center gap-2 text-[11px] text-amber-300/90">
            <AlertTriangle size={14} className="shrink-0 text-amber-400" />
            <span>حفظ إعدادات الواي فاي سيعيد تشغيل الشبكة لثوانٍ وقد ينقطع اتصال الأجهزة مؤقتاً.</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDirty && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleResetBand(band)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1.5"
              >
                <RotateCcw size={13} />
                <span>تراجع</span>
              </button>
            )}
            <button
              type="button"
              disabled={isSaving || !isDirty}
              onClick={() => void handleSaveBand(band)}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{isSaving ? 'جاري الحفظ...' : `حفظ ${band}`}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <AuthGate requireAuth={true} title="أمان الواي فاي والأجهزة">
      <div className="space-y-6 animate-fade-in">
        {/* Header + Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-black text-white flex items-center gap-2.5">
              <Shield className="text-cyan-400" size={22} />
              <span>أمان الواي فاي والأجهزة المتصلة</span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              مراقبة الأجهزة المتصلة بالشبكة، حظر عناوين MAC، وإعدادات شبكات Wi-Fi الحقيقية
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('devices')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
                activeTab === 'devices'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldCheck size={14} />
              <span>الأجهزة وحظر MAC ({devices.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
                activeTab === 'settings'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wifi size={14} />
              <span>إعدادات Wi-Fi</span>
              {(dirty24 || dirty5) && (
                <span className="w-2 h-2 rounded-full bg-amber-400" />
              )}
            </button>
          </div>
        </div>

        {/* TAB 1: Connected Devices & MAC Filter */}
        {activeTab === 'devices' && (
          <div className="space-y-5">
            {/* Search & Refresh Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بالاسم أو عنوان IP أو MAC أو الشركة المصنعة..."
                  className="w-full bg-slate-900/90 border border-slate-800 focus:border-cyan-500 rounded-xl pr-10 pl-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => void fetchDevicesAndFilter(true)}
                disabled={devicesLoading}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold flex items-center justify-center gap-2"
              >
                <RefreshCw size={14} className={devicesLoading ? 'animate-spin' : ''} />
                <span>تحديث القائمة</span>
              </button>
            </div>

            {devicesError && (
              <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs text-rose-200">
                <div className="flex items-center gap-2">
                  <ShieldAlert size={16} className="text-rose-400 shrink-0" />
                  <span>{devicesError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchDevicesAndFilter(true)}
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
                >
                  إعادة المحاولة
                </button>
              </div>
            )}

            {/* Active Devices List */}
            <div className="bg-slate-900/85 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-black text-white">
                  الأجهزة المتصلة حالياً ({filteredDevices.length})
                </h2>
                <span className="text-[11px] text-slate-500">تحديث تلقائي كل 8 ثوانٍ</span>
              </div>

              {devicesLoading && devices.length === 0 ? (
                <div className="p-10 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                  <Loader2 size={22} className="animate-spin text-cyan-400" />
                  <span>جاري جلب الأجهزة المتصلة من الراوتر...</span>
                </div>
              ) : filteredDevices.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  {devices.length === 0
                    ? 'لا توجد أجهزة متصلة مسجلة حالياً.'
                    : 'لا توجد نتائج تطابق عبارة البحث.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {filteredDevices.map((dev) => {
                    const normMac = normalizeMac(dev.macAddress);
                    const isBlocked = blockedMacSet.has(normMac);
                    const isBusy = busyMac === normMac;
                    const isEditing = editingMac === dev.macAddress;
                    const displayName = dev.customName || dev.hostName || 'جهاز غير معروف';

                    return (
                      <div
                        key={dev.macAddress}
                        className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0">
                            {dev.connectionType === 'LAN' ? (
                              <Cable size={17} className="text-amber-400" />
                            ) : (
                              <DeviceIcon type={dev.deviceType} />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <div className="flex items-center gap-1.5 max-w-xs">
                                <input
                                  type="text"
                                  value={editNameValue}
                                  onChange={(e) => setEditNameValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveRename(dev.macAddress);
                                    if (e.key === 'Escape') setEditingMac(null);
                                  }}
                                  autoFocus
                                  placeholder="اسم مخصص للجهاز"
                                  className="flex-1 bg-slate-950 border border-cyan-500 rounded-lg px-2.5 py-1 text-xs text-white outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveRename(dev.macAddress)}
                                  className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
                                  title="حفظ"
                                >
                                  <Check size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingMac(null)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                                  title="إلغاء"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-white truncate">
                                  {displayName}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                    dev.connectionType === '5GHz'
                                      ? 'bg-purple-500/15 border-purple-500/30 text-purple-300'
                                      : dev.connectionType === 'LAN'
                                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                        : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                                  }`}
                                >
                                  {dev.connectionType || 'Wi-Fi'}
                                </span>
                                {dev.isRandomizedMac && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400">
                                    MAC خاص
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-400">
                              <span className="font-mono data-ltr text-cyan-300">
                                {dev.ipAddress || '—'}
                              </span>
                              <span className="font-mono data-ltr text-slate-400">
                                {normMac}
                              </span>
                              {dev.vendor && (
                                <span className="text-slate-500">{dev.vendor}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                          <button
                            type="button"
                            onClick={() => handleStartRename(dev)}
                            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                            title="تسمية الجهاز"
                          >
                            <Edit3 size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleCopy(normMac, 'عنوان MAC')}
                            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                            title="نسخ عنوان MAC"
                          >
                            <Copy size={14} />
                          </button>

                          {isBlocked ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUnblockDevice(normMac)}
                              className="px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <ShieldCheck size={13} />
                              )}
                              <span>إلغاء الحظر</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleBlockDevice(normMac, displayName)}
                              className="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Ban size={13} />
                              )}
                              <span>حظر</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Blocked MAC List */}
            <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-white flex items-center gap-2">
                    <Ban size={16} className="text-rose-400" />
                    <span>قائمة عناوين MAC المحظورة ({macFilter.macList.length}/10)</span>
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">{policyLabel}</p>
                </div>
              </div>

              {macFilter.macList.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  لا توجد أجهزة محظورة حالياً في فلتر MAC الخاص بالراوتر.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {macFilter.macList.map((mac) => {
                    const norm = normalizeMac(mac);
                    const isBusy = busyMac === norm;
                    return (
                      <div
                        key={norm}
                        className="flex items-center justify-between gap-2 bg-slate-950/70 border border-rose-500/25 rounded-xl px-3.5 py-2.5"
                      >
                        <span className="text-xs font-mono font-bold text-rose-200 data-ltr">
                          {norm}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUnblockDevice(norm)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-emerald-600/30 hover:text-emerald-200 text-slate-300 text-[11px] font-bold flex items-center gap-1 disabled:opacity-50 transition-colors"
                        >
                          {isBusy && <Loader2 size={12} className="animate-spin" />}
                          <span>فك الحظر</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: Wi-Fi Settings (2.4GHz / 5GHz) */}
        {activeTab === 'settings' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/85 border border-slate-800 rounded-2xl px-4 py-3">
              <p className="text-xs text-slate-400">
                يتم تحميل إعدادات الواي فاي يدوياً لضمان عدم مسح التعديلات أثناء الكتابة.
              </p>
              <button
                type="button"
                disabled={wlanLoading}
                onClick={() => void fetchWlanSettings(true)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw size={14} className={wlanLoading ? 'animate-spin' : ''} />
                <span>إعادة تحميل من الراوتر</span>
              </button>
            </div>

            {wlanError && (
              <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-rose-200">
                <div className="flex items-center gap-2">
                  <WifiOff size={16} className="text-rose-400 shrink-0" />
                  <span>{wlanError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchWlanSettings(true)}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
                >
                  إعادة المحاولة
                </button>
              </div>
            )}

            {wlanLoading && !form24 && !form5 ? (
              <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 size={24} className="animate-spin text-cyan-400" />
                <span>جاري قراءة إعدادات شبكات Wi-Fi من الراوتر...</span>
              </div>
            ) : (
              <div className="space-y-5">
                {form24 &&
                  renderBandForm('2.4GHz', form24, dirty24, showPass24, setShowPass24)}

                {form5 ? (
                  renderBandForm('5GHz', form5, dirty5, showPass5, setShowPass5)
                ) : (
                  form24 && (
                    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 text-xs text-slate-400 flex items-center gap-2">
                      <Wifi size={15} className="text-slate-500 shrink-0" />
                      <span>
                        لم يبلّغ الراوتر عن شبكة 5GHz مستقلة (يدعم هذا الجهاز نطاق 2.4GHz فقط أو تم دمج النطاقين).
                      </span>
                    </div>
                  )
                )}

                {!wlanLoading && !wlanError && !form24 && !form5 && (
                  <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
                    لم يتم العثور على إعدادات Wi-Fi متاحة للعرض.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </AuthGate>
  );
}
