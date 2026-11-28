import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FlaskConical,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  Plus,
  Power,
  PowerOff,
  Radio,
  RefreshCw,
  Router,
  Save,
  Settings,
  Shield,
  Signal,
  Trash2,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import type { ConnectionPhase } from '../api/types';
import {
  connectionStore,
  getActiveRouterClient,
  telemetryStore,
  toast,
  useConnection,
  useTelemetry,
} from '../core/state/appStore';
import {
  routerProfilesStore,
  useRouterProfiles,
  type RouterProfile,
} from '../core/state/routerProfiles';
import { usePollingScopes } from '../core/state/PollingCoordinator';
import { isNativeAndroid } from '../core/transport/nativeNet';
import { parseBandFromHex } from '../utils/bandInfo';
import { promptInstall, usePwaInstall } from '../utils/pwaInstall';
import { safeCopyText } from '../utils/safeCopy';

const PRESET_HOSTS = ['192.168.8.1', '192.168.1.1', '192.168.100.1'];

const PHASE_META: Record<
  ConnectionPhase,
  { label: string; colorClass: string }
> = {
  AUTHENTICATED: {
    label: 'متصل ومسجل الدخول',
    colorClass: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
  },
  DEMO: {
    label: 'الوضع التجريبي المعزول (Demo)',
    colorClass: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  },
  UNAUTHENTICATED: {
    label: 'يتطلب تسجيل الدخول',
    colorClass: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  },
  CONNECTING: {
    label: 'جاري فحص الاتصال...',
    colorClass: 'bg-sky-500/15 border-sky-500/40 text-sky-300',
  },
  OFFLINE: {
    label: 'غير متصل بالراوتر',
    colorClass: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
  },
  IDLE: {
    label: 'في الانتظار',
    colorClass: 'bg-slate-800 border-slate-700 text-slate-300',
  },
};

type DangerAction = 'reboot' | 'shutdown' | 'clearTraffic' | null;

export default function SystemSettings() {
  const connection = useConnection();
  const telemetry = useTelemetry();
  const profilesState = useRouterProfiles();
  const pwa = usePwaInstall();
  const isAndroidNative = isNativeAndroid();

  usePollingScopes(['core', 'traffic'], 5000);

  // Router host input strictly synced with connection.routerHost
  const [hostInput, setHostInput] = useState(connection.routerHost);
  const [syncedHost, setSyncedHost] = useState(connection.routerHost);
  if (syncedHost !== connection.routerHost) {
    setSyncedHost(connection.routerHost);
    setHostInput(connection.routerHost);
  }
  const [isVerifying, setIsVerifying] = useState(false);

  // Multi-Router Profiles UI state (ZERO password fields!)
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileHost, setNewProfileHost] = useState('');
  const [newProfileNotes, setNewProfileNotes] = useState('');
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editHost, setEditHost] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [confirmDeleteProfileId, setConfirmDeleteProfileId] = useState<string | null>(null);

  // Desktop PWA install state
  const [isInstallingPwa, setIsInstallingPwa] = useState(false);

  // Login form state strictly in-memory (ZERO localStorage password storage!)
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Power & Data controls state
  const [isTogglingData, setIsTogglingData] = useState(false);
  const [confirmAction, setConfirmAction] = useState<DangerAction>(null);
  const [runningDanger, setRunningDanger] = useState<DangerAction>(null);

  const canControl =
    connection.mode === 'demo' || connection.phase === 'AUTHENTICATED';

  const handleSaveHost = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = hostInput.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (!cleaned) {
      toast.error('عنوان الراوتر غير صالح', 'يرجى إدخال عنوان IP صحيح مثل 192.168.8.1');
      return;
    }
    connectionStore.setHost(cleaned);
    toast.info('تم تحديث عنوان الراوتر', `العنوان الحالي: ${cleaned} — جاري إعادة فحص الاتصال...`);
  };

  const handleAddProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const res = routerProfilesStore.addProfile({
      name: newProfileName,
      host: newProfileHost,
      notes: newProfileNotes,
    });
    if (!res.ok) {
      toast.error('تعذر إضافة ملف الراوتر', res.error);
      return;
    }
    setNewProfileName('');
    setNewProfileHost('');
    setNewProfileNotes('');
    toast.success(
      'تم حفظ ملف الراوتر',
      res.profile ? `${res.profile.name} (${res.profile.host})` : undefined
    );
  };

  const handleStartEditProfile = (profile: RouterProfile) => {
    setConfirmDeleteProfileId(null);
    setEditingProfileId(profile.id);
    setEditName(profile.name);
    setEditHost(profile.host);
    setEditNotes(profile.notes || '');
  };

  const handleSaveEditProfile = (id: string) => {
    const res = routerProfilesStore.updateProfile(id, {
      name: editName,
      host: editHost,
      notes: editNotes,
    });
    if (!res.ok) {
      toast.error('تعذر تحديث ملف الراوتر', res.error);
      return;
    }
    setEditingProfileId(null);
    toast.success('تم تحديث ملف الراوتر بنجاح');
  };

  const handleSwitchProfile = (profile: RouterProfile) => {
    const res = routerProfilesStore.switchToProfile(profile.id);
    if (!res.ok) {
      toast.error('تعذر التبديل للراوتر', res.error);
      return;
    }
    toast.success(
      `تم التبديل إلى ${profile.name}`,
      `جاري الاتصال بالعنوان ${profile.host}`
    );
  };

  const handleDeleteProfile = (profile: RouterProfile) => {
    const res = routerProfilesStore.deleteProfile(profile.id);
    if (!res.ok) {
      toast.error('تعذر حذف ملف الراوتر', res.error);
      return;
    }
    setConfirmDeleteProfileId(null);
    if (editingProfileId === profile.id) {
      setEditingProfileId(null);
    }
    toast.info('تم حذف ملف الراوتر', `${profile.name} (${profile.host})`);
  };

  const handleInstallPwa = async () => {
    if (isInstallingPwa) return;
    setIsInstallingPwa(true);
    try {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        toast.success('تم تثبيت التطبيق بنجاح', 'يمكنك الآن فتح Huawei Manager Pro من سطح المكتب.');
      } else if (outcome === 'dismissed') {
        toast.info('تم إلغاء التثبيت', 'يمكنك التثبيت في أي وقت من هذه الصفحة أو شريط المتصفح.');
      } else {
        toast.warning(
          'نافذة التثبيت غير متاحة حالياً',
          'استخدم أيقونة التثبيت في شريط العنوان في Chrome أو Edge.'
        );
      }
    } finally {
      setIsInstallingPwa(false);
    }
  };

  const handleVerifyConnection = async () => {
    if (isVerifying) return;
    setIsVerifying(true);
    try {
      const nextPhase = await connectionStore.connectAndVerify();
      if (nextPhase === 'AUTHENTICATED') {
        toast.success('الراوتر متصل وجلسة الدخول صالحة');
      } else if (nextPhase === 'UNAUTHENTICATED') {
        toast.warning('الراوتر متاح على الشبكة', 'يرجى تسجيل الدخول بحساب المدير.');
      } else if (nextPhase === 'DEMO') {
        toast.info('التطبيق يعمل حالياً في الوضع التجريبي المعزول');
      } else {
        toast.error('تعذر الوصول إلى الراوتر', connectionStore.getSnapshot().lastError || undefined);
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    if (!password) {
      toast.warning('يرجى إدخال كلمة مرور الراوتر');
      return;
    }
    setIsLoggingIn(true);
    try {
      const res = await connectionStore.login(username.trim() || 'admin', password);
      if (res.success) {
        setPassword('');
        toast.success('تم تسجيل الدخول بنجاح', res.message);
      } else {
        toast.error('فشل تسجيل الدخول', res.message);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await connectionStore.logout();
      toast.success('تم تسجيل الخروج', 'تم إنهاء جلسة الراوتر ومسح بيانات الجلسة المحلية.');
    } catch {
      toast.warning('تم إنهاء الجلسة محلياً', 'تعذر تأكيد الخروج من الراوتر ولكن تم مسح الجلسة.');
    } finally {
      setIsLoggingOut(false);
    }
  };

  const handleToggleMobileData = async (enable: boolean) => {
    if (!canControl || isTogglingData) return;
    setIsTogglingData(true);
    try {
      const ok = await getActiveRouterClient().toggleData(enable);
      if (ok) {
        telemetryStore.patch({ dataEnabled: enable });
        toast.success(enable ? 'تم تشغيل بيانات الجوال' : 'تم إيقاف بيانات الجوال');
      } else {
        toast.error('تعذر تغيير حالة بيانات الجوال', 'رفض الراوتر تنفيذ الأمر.');
      }
    } catch (err) {
      toast.error(
        'خطأ في تغيير بيانات الجوال',
        err instanceof Error ? err.message : 'تعذر الاتصال بالراوتر'
      );
    } finally {
      setIsTogglingData(false);
    }
  };

  const handleExecuteDanger = async (action: Exclude<DangerAction, null>) => {
    if (!canControl || runningDanger) return;
    setConfirmAction(null);
    setRunningDanger(action);

    try {
      const client = getActiveRouterClient();
      if (action === 'reboot') {
        const res = await client.reboot();
        if (res.ok) {
          toast.success('تم إرسال أمر إعادة التشغيل', 'سيعود الراوتر للعمل خلال دقيقة تقريباً.');
        } else {
          toast.error('فشلت إعادة التشغيل', res.error || 'رفض الراوتر الطلب');
        }
      } else if (action === 'shutdown') {
        const res = await client.shutdown();
        if (res.ok) {
          toast.success('تم إرسال أمر إيقاف التشغيل', 'سيتم إطفاء الراوتر الآن.');
        } else {
          toast.error('فشل إيقاف التشغيل', res.error || 'رفض الراوتر الطلب');
        }
      } else if (action === 'clearTraffic') {
        const res = await client.clearTrafficStats();
        if (res.ok) {
          toast.success('تم تصفير عدادات استهلاك البيانات بنجاح');
        } else {
          toast.error('فشل تصفير الإحصائيات', res.error || 'رفض الراوتر الطلب');
        }
      }
    } finally {
      setRunningDanger(null);
    }
  };

  const handleCopy = async (value: string, label: string) => {
    if (!value || value === '—') return;
    const ok = await safeCopyText(value);
    if (ok) {
      toast.success(`تم نسخ ${label}`);
    } else {
      toast.error('تعذر النسخ إلى الحافظة');
    }
  };

  const supportedBandsList = useMemo(() => {
    const hex = connection.capabilities?.supported4gHex;
    if (!hex) return [];
    return parseBandFromHex(hex);
  }, [connection.capabilities?.supported4gHex]);

  const info = canControl ? telemetry.deviceInfo : null;
  const caps = canControl ? connection.capabilities : null;
  const phaseMeta = PHASE_META[connection.phase];

  const deviceSpecs: Array<{ label: string; value: string; mono?: boolean; copyable?: boolean }> = [
    { label: 'طراز الجهاز', value: info?.deviceName || caps?.modelName || '—' },
    { label: 'عائلة المنتج', value: info?.productFamily || '—' },
    { label: 'إصدار العتاد (Hardware)', value: info?.hardwareVersion || '—', mono: true },
    { label: 'إصدار النظام (Firmware)', value: info?.softwareVersion || '—', mono: true },
    { label: 'إصدار الواجهة (WebUI)', value: info?.webUIVersion || '—', mono: true },
    { label: 'IMEI', value: info?.imei || '—', mono: true, copyable: true },
    { label: 'IMSI', value: info?.imsi || '—', mono: true, copyable: true },
    { label: 'الرقم التسلسلي', value: info?.serialNumber || '—', mono: true, copyable: true },
    { label: 'WAN IP الحالي', value: telemetry.wanIp || info?.wanIpAddress || '—', mono: true, copyable: true },
    { label: 'MAC الرئيسي', value: info?.macAddress1 || '—', mono: true, copyable: true },
    { label: 'Wi-Fi MAC (2.4GHz)', value: info?.wifiMac0 || '—', mono: true, copyable: true },
    { label: 'Wi-Fi MAC (5GHz)', value: info?.wifiMac1 || '—', mono: true, copyable: true },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Settings className="text-cyan-400" size={22} />
            <span>إعدادات النظام والاتصال بالراوتر</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            ضبط عنوان الراوتر، ملفات التعريف المتعددة، تبديل الوضع الحقيقي والتجريبي، تسجيل الدخول الآمن، والتحكم بالطاقة
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold self-start ${phaseMeta.colorClass}`}
        >
          <span className="w-2 h-2 rounded-full bg-current" />
          <span>{phaseMeta.label}</span>
        </span>
      </div>

      {/* Row 1: Mode Switcher + Router Host */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Mode Switcher Card */}
        <div className="lg:col-span-6 bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <FlaskConical size={18} />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">وضع التشغيل (عزل تام)</h2>
              <p className="text-[11px] text-slate-400">
                لا تختلط بيانات التجربة أبداً مع بيانات الراوتر الحقيقي
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => connectionStore.setMode('live')}
              className={`p-3.5 rounded-xl border text-right transition-all space-y-1.5 cursor-pointer ${
                connection.mode === 'live'
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                  : 'bg-[#0b1120] border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-black flex items-center gap-1.5">
                  <Router size={15} className="text-emerald-400" />
                  <span>الوضع الحقيقي (Live)</span>
                </span>
                {connection.mode === 'live' && (
                  <CheckCircle2 size={15} className="text-emerald-400" />
                )}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                اتصال مباشر مع راوتر Huawei HiLink دون أي بيانات وهمية أو احتياطية.
              </p>
            </button>

            <button
              type="button"
              onClick={() => connectionStore.setMode('demo')}
              className={`p-3.5 rounded-xl border text-right transition-all space-y-1.5 cursor-pointer ${
                connection.mode === 'demo'
                  ? 'bg-amber-500/15 border-amber-500/50 text-white'
                  : 'bg-[#0b1120] border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-black flex items-center gap-1.5">
                  <FlaskConical size={15} className="text-amber-400" />
                  <span>الوضع التجريبي (Demo)</span>
                </span>
                {connection.mode === 'demo' && (
                  <CheckCircle2 size={15} className="text-amber-400" />
                )}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                محاكاة معزولة لراوتر Huawei B525s-65a بدون أي اتصال شبكي لاستعراض المزايا.
              </p>
            </button>
          </div>
        </div>

        {/* Router Host Settings Card */}
        <div className="lg:col-span-6 bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Globe size={18} />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">عنوان الراوتر (Router IP)</h2>
              <p className="text-[11px] text-slate-400">
                تغيير العنوان يعيد تهيئة الجلسة ويتحقق من الراوتر الجديد تلقائياً
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveHost} className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={hostInput}
                onChange={(e) => setHostInput(e.target.value)}
                placeholder="192.168.8.1"
                dir="ltr"
                className="flex-1 bg-[#0b1120] border border-slate-700 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-cyan-300 outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Save size={14} />
                <span>حفظ</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500">عناوين شائعة:</span>
                {PRESET_HOSTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setHostInput(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors data-ltr cursor-pointer ${
                      hostInput === preset
                        ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                        : 'bg-[#0b1120] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isVerifying}
                onClick={() => void handleVerifyConnection()}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={13} className={isVerifying ? 'animate-spin' : ''} />
                <span>فحص الاتصال الآن</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Row 1.5: Multi-Router Profiles (ZERO passwords stored!) */}
      <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
              <Router size={18} />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">
                ملفات تعريف الراوترات (Multi-Router Profiles)
              </h2>
              <p className="text-[11px] text-slate-400">
                احفظ عناوين عدة راوترات (المنزل، الاستراحة، المكتب) وبدّل بينها بضغطة واحدة — بدون حفظ
                أي كلمات مرور
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#0b1120] border border-slate-800 text-[11px] font-mono font-bold text-slate-300">
            {profilesState.profiles.length} راوتر محفوظ
          </span>
        </div>

        {/* Saved Profiles List */}
        <div className="space-y-2.5">
          {profilesState.profiles.map((profile) => {
            const isActive = profile.id === profilesState.activeProfileId;
            const isEditing = editingProfileId === profile.id;
            const isDeleting = confirmDeleteProfileId === profile.id;

            return (
              <div
                key={profile.id}
                className={`p-3.5 rounded-xl border transition-colors ${
                  isActive
                    ? 'bg-cyan-950/30 border-cyan-500/45'
                    : 'bg-[#0b1120] border-slate-800'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">
                          اسم الراوتر
                        </label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="مثال: راوتر المنزل"
                          className="w-full bg-[#131c2e] border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">
                          عنوان IP / المضيف
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={editHost}
                          onChange={(e) => setEditHost(e.target.value)}
                          placeholder="192.168.8.1"
                          className="w-full bg-[#131c2e] border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs font-mono text-cyan-300 outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">
                          ملاحظة (اختياري)
                        </label>
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="مثال: شريحة STC — B3+B28"
                          className="w-full bg-[#131c2e] border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingProfileId(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X size={13} />
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEditProfile(profile.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check size={13} />
                        حفظ التعديلات
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-black text-slate-100">
                          {profile.name}
                        </span>
                        <span
                          dir="ltr"
                          className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700/80 font-mono font-bold text-cyan-300 text-[11px] data-ltr"
                        >
                          {profile.host}
                        </span>
                        {profile.lastModel && (
                          <span
                            dir="ltr"
                            className="px-2 py-0.5 rounded-md bg-indigo-950/75 border border-indigo-500/40 font-mono font-bold text-indigo-300 text-[10px] data-ltr"
                          >
                            {profile.lastModel}
                          </span>
                        )}
                        {isActive && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/45 text-emerald-300 text-[10px] font-bold">
                            <CheckCircle2 size={11} />
                            نشط حالياً
                          </span>
                        )}
                      </div>
                      {profile.notes && (
                        <p className="text-[11px] text-slate-400">{profile.notes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => handleSwitchProfile(profile)}
                          className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <ArrowLeftRight size={13} />
                          <span>تبديل</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleStartEditProfile(profile)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        title="تعديل الملف"
                      >
                        <Edit3 size={13} />
                        <span>تعديل</span>
                      </button>

                      {isDeleting ? (
                        <div className="inline-flex items-center gap-1 bg-rose-950/70 border border-rose-500/45 rounded-xl px-2 py-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteProfile(profile)}
                            className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                          >
                            تأكيد الحذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProfileId(null)}
                            className="px-1.5 py-0.5 rounded-lg text-slate-300 hover:text-white text-[11px] cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={profilesState.profiles.length <= 1}
                          onClick={() => setConfirmDeleteProfileId(profile.id)}
                          className="p-2 rounded-xl bg-slate-800 hover:bg-rose-950/80 hover:text-rose-300 border border-slate-700 disabled:opacity-35 text-slate-400 transition-colors cursor-pointer"
                          title={
                            profilesState.profiles.length <= 1
                              ? 'لا يمكن حذف آخر ملف راوتر متبقٍ'
                              : 'حذف الملف'
                          }
                          aria-label={`حذف ${profile.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add New Profile Form (ZERO password fields!) */}
        <form
          onSubmit={handleAddProfile}
          className="pt-3 border-t border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
        >
          <div className="md:col-span-3">
            <label className="text-[11px] font-bold text-slate-300 block mb-1">
              اسم الراوتر الجديد
            </label>
            <input
              type="text"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              placeholder="مثال: راوتر المكتب"
              className="w-full bg-[#0b1120] border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="text-[11px] font-bold text-slate-300 block mb-1">
              عنوان IP / المضيف
            </label>
            <input
              type="text"
              dir="ltr"
              value={newProfileHost}
              onChange={(e) => setNewProfileHost(e.target.value)}
              placeholder="192.168.1.1"
              className="w-full bg-[#0b1120] border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs font-mono text-cyan-300 outline-none"
            />
          </div>
          <div className="md:col-span-4">
            <label className="text-[11px] font-bold text-slate-300 block mb-1">
              ملاحظات (اختياري)
            </label>
            <input
              type="text"
              value={newProfileNotes}
              onChange={(e) => setNewProfileNotes(e.target.value)}
              placeholder="مثال: Huawei B525 — السطح"
              className="w-full bg-[#0b1120] border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={!newProfileName.trim() || !newProfileHost.trim()}
              className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus size={14} />
              <span>إضافة</span>
            </button>
          </div>
        </form>
      </div>

      {/* Desktop PWA Install Card (Web Only — hidden inside Capacitor Android APK) */}
      {!isAndroidNative && (
        <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
              <Monitor size={19} />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">
                تثبيت التطبيق كبرنامج ويندوز (PWA)
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                {pwa.isInstalled
                  ? 'التطبيق يعمل الآن في نافذة مستقلة مع أيقونة سطح مكتب وتجربة كاملة.'
                  : pwa.canInstall
                    ? 'ثبّت Huawei Manager Pro كبرنامج مستقل على ويندوز للوصول السريع من شريط المهام وسطح المكتب.'
                    : 'يمكنك التثبيت من أيقونة التثبيت في شريط العنوان في متصفح Edge أو Chrome (تثبيت التطبيق / Install App).'}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {pwa.isInstalled ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-950/70 border border-emerald-500/45 text-emerald-300 text-xs font-bold">
                <CheckCircle2 size={14} />
                <span>تم التثبيت كتطبيق مستقل ✅</span>
              </span>
            ) : pwa.canInstall ? (
              <button
                type="button"
                disabled={isInstallingPwa}
                onClick={() => void handleInstallPwa()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-black transition-colors cursor-pointer"
              >
                {isInstallingPwa ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                <span>تثبيت على سطح المكتب الآن</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0b1120] border border-slate-700/80 text-slate-300 text-[11px] font-bold">
                <span>Edge / Chrome · قائمة التثبيت</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Row 2: Live Mode Authentication Card */}
      {connection.mode === 'live' && (
        <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <KeyRound size={18} />
              </div>
              <div>
                <h2 className="text-sm font-black text-white">تسجيل الدخول إلى الراوتر</h2>
                <p className="text-[11px] text-slate-400">
                  كلمة المرور تُستخدم في الذاكرة فقط ولا تُحفظ أبداً في المتصفح (No plaintext storage)
                </p>
              </div>
            </div>

            {connection.phase === 'AUTHENTICATED' && (
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => void handleLogout()}
                className="px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isLoggingOut ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <LogOut size={14} />
                )}
                <span>تسجيل الخروج</span>
              </button>
            )}
          </div>

          {connection.lastError && connection.phase !== 'AUTHENTICATED' && (
            <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 flex items-center gap-2 text-xs text-rose-200">
              <XCircle size={15} className="text-rose-400 shrink-0" />
              <span>{connection.lastError}</span>
            </div>
          )}

          {connection.phase === 'AUTHENTICATED' ? (
            <div className="bg-emerald-950/35 border border-emerald-500/30 rounded-xl p-4 flex items-center gap-3 text-xs text-emerald-200">
              <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
              <div>
                <p className="font-bold text-emerald-300">
                  أنت مسجل الدخول بنجاح على الراوتر ({connection.routerHost})
                </p>
                <p className="text-[11px] text-emerald-200/80 mt-0.5">
                  جميع أدوات التحكم بالإشارة والترددات والواي فاي والرسائل نشطة الآن.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  اسم المستخدم
                </label>
                <input
                  type="text"
                  value={username}
                  disabled={isLoggingIn}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  dir="ltr"
                  className="w-full bg-[#0b1120] border border-slate-700 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>

              <div className="md:col-span-5">
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  كلمة مرور المدير
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    disabled={isLoggingIn}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="أدخل كلمة مرور صفحة الراوتر"
                    dir="ltr"
                    className="w-full bg-[#0b1120] border border-slate-700 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 pl-10 text-sm text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="إظهار أو إخفاء كلمة المرور"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={isLoggingIn || !password}
                  className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {isLoggingIn ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <LogIn size={15} />
                  )}
                  <span>{isLoggingIn ? 'جاري التحقق...' : 'تسجيل الدخول'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Row 3: Power & Mobile Data Controls */}
      <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Power size={18} />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">التحكم بالبيانات والطاقة</h2>
              <p className="text-[11px] text-slate-400">
                أوامر مباشرة للراوتر مع التحقق الفعلي من استجابة التنفيذ
              </p>
            </div>
          </div>

          {!canControl && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 text-[11px] font-bold">
              <Lock size={12} />
              <span>يتطلب تسجيل الدخول</span>
            </span>
          )}
        </div>

        {!canControl ? (
          <div className="bg-[#0b1120] border border-dashed border-slate-800 rounded-xl p-4 text-xs text-slate-400 text-center">
            سجّل الدخول إلى الراوتر أعلاه لتفعيل أزرار التحكم ببيانات الشريحة وإعادة التشغيل.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Mobile Data Toggle */}
            <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Signal
                  size={18}
                  className={
                    telemetry.dataEnabled === true
                      ? 'text-emerald-400'
                      : telemetry.dataEnabled === false
                        ? 'text-rose-400'
                        : 'text-slate-500'
                  }
                />
                <div>
                  <span className="text-xs font-bold text-white block">
                    بيانات الشريحة (Mobile Data)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    الحالة الحالية:{' '}
                    {telemetry.dataEnabled === true
                      ? 'مفعّلة (متصل)'
                      : telemetry.dataEnabled === false
                        ? 'معطّلة'
                        : '—'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isTogglingData || telemetry.dataEnabled === true}
                  onClick={() => void handleToggleMobileData(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 disabled:opacity-40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {isTogglingData && <Loader2 size={13} className="animate-spin" />}
                  <span>تشغيل البيانات</span>
                </button>
                <button
                  type="button"
                  disabled={isTogglingData || telemetry.dataEnabled === false}
                  onClick={() => void handleToggleMobileData(false)}
                  className="px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 disabled:opacity-40 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {isTogglingData && <Loader2 size={13} className="animate-spin" />}
                  <span>إيقاف البيانات</span>
                </button>
              </div>
            </div>

            {/* Confirmation Panel for Destructive Actions */}
            {confirmAction && (
              <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-rose-200">
                  <AlertTriangle size={18} className="text-rose-400 shrink-0" />
                  <span className="font-bold">
                    {confirmAction === 'reboot'
                      ? 'هل أنت متأكد من إعادة تشغيل الراوتر الآن؟'
                      : confirmAction === 'shutdown'
                        ? 'تحذير: سيؤدي إيقاف التشغيل إلى إطفاء الراوتر تماماً وسيتطلب تشغيله يدوياً من الزر!'
                        : 'هل تريد تصفير إحصائيات استهلاك البيانات المخزنة على الراوتر؟'}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExecuteDanger(confirmAction)}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    تأكيد التنفيذ
                  </button>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                disabled={runningDanger !== null}
                onClick={() => setConfirmAction('clearTraffic')}
                className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {runningDanger === 'clearTraffic' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} className="text-amber-400" />
                )}
                <span>تصفير إحصائيات البيانات</span>
              </button>

              <button
                type="button"
                disabled={runningDanger !== null}
                onClick={() => setConfirmAction('reboot')}
                className="py-2.5 px-4 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 disabled:opacity-50 text-amber-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {runningDanger === 'reboot' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Power size={14} />
                )}
                <span>إعادة تشغيل الراوتر</span>
              </button>

              <button
                type="button"
                disabled={runningDanger !== null}
                onClick={() => setConfirmAction('shutdown')}
                className="py-2.5 px-4 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 disabled:opacity-50 text-rose-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {runningDanger === 'shutdown' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <PowerOff size={14} />
                )}
                <span>إيقاف تشغيل الراوتر</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Row 4: Device Information & Detected Capabilities */}
      <div className="bg-[#131c2e] border border-slate-800 rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-300">
              <Cpu size={18} />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">معلومات الجهاز والقدرات المكتشفة</h2>
              <p className="text-[11px] text-slate-400">
                بيانات حقيقية مقروءة مباشرة من الراوتر بعد المصادقة
              </p>
            </div>
          </div>

          {info?.bootTime && (
            <span className="text-[11px] text-slate-400 data-ltr">
              وقت الإقلاع: {info.bootTime}
            </span>
          )}
        </div>

        {/* Capabilities Badges */}
        <div className="flex flex-wrap gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-[#0b1120] border border-slate-800 text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <Radio size={13} className="text-cyan-400" />
            <span>
              {caps ? (caps.supports5G ? 'يدعم 5G NR + 4G' : '4G LTE / 4G+ فقط') : 'الجيل: —'}
            </span>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-[#0b1120] border border-slate-800 text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <Wifi size={13} className="text-purple-400" />
            <span>
              {caps
                ? caps.supportsDualBandWifi
                  ? 'واي فاي ثنائي النطاق (2.4 / 5GHz)'
                  : 'واي فاي 2.4GHz'
                : 'الواي فاي: —'}
            </span>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-[#0b1120] border border-slate-800 text-xs font-bold text-slate-200">
            تعديل الإشارة: {caps ? caps.maxDlModulation : '—'}
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-[#0b1120] border border-slate-800 text-xs font-bold text-slate-200">
            تبديل الهوائي الخارجي: {caps ? (caps.supportsAntennaSwitch ? 'مدعوم' : 'غير مدعوم') : '—'}
          </span>
        </div>

        {/* Device Info Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {deviceSpecs.map((spec) => (
            <div
              key={spec.label}
              className="bg-[#0b1120] border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <span className="text-[10px] text-slate-500 block">{spec.label}</span>
                <span
                  className={`text-xs font-bold text-slate-100 block truncate mt-0.5 ${
                    spec.mono ? 'font-mono data-ltr' : ''
                  }`}
                >
                  {spec.value}
                </span>
              </div>
              {spec.copyable && spec.value !== '—' && (
                <button
                  type="button"
                  onClick={() => void handleCopy(spec.value, spec.label)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-cyan-300 hover:bg-slate-800 shrink-0 cursor-pointer"
                  title={`نسخ ${spec.label}`}
                >
                  <Copy size={13} />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Supported LTE Bands */}
        {supportedBandsList.length > 0 && (
          <div className="pt-2 border-t border-slate-800 space-y-2">
            <span className="text-xs font-bold text-slate-300 block">
              ترددات 4G LTE المدعومة على هذا الراوتر:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {supportedBandsList.map((b) => (
                <span
                  key={b}
                  className="px-2.5 py-1 rounded-lg bg-cyan-950/50 border border-cyan-500/30 text-[11px] font-mono font-bold text-cyan-300 data-ltr"
                >
                  {b}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Shortcut to Connected Devices & Wi-Fi Security (No duplicate list here) */}
      <Link
        to="/wifi"
        className="bg-[#131c2e] hover:bg-slate-800/80 border border-slate-800 hover:border-cyan-500/40 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Shield size={19} />
          </div>
          <div>
            <h3 className="text-sm font-black text-white">الأجهزة المتصلة وأمان الواي فاي</h3>
            <p className="text-[11px] text-slate-400">
              عرض الأجهزة المتصلة بالشبكة، حظر عناوين MAC، وتعديل إعدادات 2.4GHz و 5GHz
            </p>
          </div>
        </div>
        <ArrowLeft size={18} className="text-cyan-400 shrink-0" />
      </Link>
    </div>
  );
}
