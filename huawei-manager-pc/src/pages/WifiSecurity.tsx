import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useApp } from '../App';
import type {
  ConnectedDevice,
  WlanSettings,
  WlanBandSettings,
  GuestWifiSettings,
  BlockedHost,
} from '../api/types';
import NotificationBanner, { type NotificationType } from '../components/NotificationBanner';
import { formatSpeed, speedToColor } from '../utils/dataFormat';
import { setCustomDeviceName } from '../utils/macVendors';
import {
  Wifi,
  ShieldCheck,
  ShieldAlert,
  Smartphone,
  Laptop,
  Tv,
  Gamepad2,
  Cpu,
  Layers,
  Eye,
  EyeOff,
  Save,
  RefreshCw,
  Copy,
  Check,
  Search,
  Plus,
  Edit3,
  AlertTriangle,
  Radio,
  Zap,
  ArrowDown,
  ArrowUp,
  X,
  Filter,
} from 'lucide-react';

export default function WifiSecurity() {
  const { api, isDemo } = useApp();

  // Active Tab: 'devices' | 'wifi-settings' | 'blacklist'
  const [activeTab, setActiveTab] = useState<'devices' | 'wifi-settings' | 'blacklist'>('devices');

  // WLAN settings state
  const [, setWlanSettings] = useState<WlanSettings | null>(null);
  const [wifi24Form, setWifi24Form] = useState<WlanBandSettings | null>(null);
  const [wifi5Form, setWifi5Form] = useState<WlanBandSettings | null>(null);
  const [guestForm, setGuestForm] = useState<GuestWifiSettings | null>(null);

  // Password visibility toggles
  const [showPass24, setShowPass24] = useState(false);
  const [showPass5, setShowPass5] = useState(false);
  const [showPassGuest, setShowPassGuest] = useState(false);

  // Connected Devices & Blacklist state
  const [devices, setDevices] = useState<ConnectedDevice[]>([]);
  const [blockedDevices, setBlockedDevices] = useState<BlockedHost[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | '5GHz' | '2.4GHz' | 'LAN'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Loading and action states
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving24, setIsSaving24] = useState(false);
  const [isSaving5, setIsSaving5] = useState(false);
  const [isSavingGuest, setIsSavingGuest] = useState(false);
  const [blockingMac, setBlockingMac] = useState<string | null>(null);
  const [unblockingMac, setUnblockingMac] = useState<string | null>(null);

  // Modals
  const [deviceToBlock, setDeviceToBlock] = useState<ConnectedDevice | null>(null);
  const [deviceToRename, setDeviceToRename] = useState<ConnectedDevice | null>(null);
  const [newCustomName, setNewCustomName] = useState('');
  const [showAddBlockModal, setShowAddBlockModal] = useState(false);
  const [manualBlockMac, setManualBlockMac] = useState('');
  const [manualBlockName, setManualBlockName] = useState('');
  const [copiedMac, setCopiedMac] = useState<string | null>(null);

  // Notifications
  const [notification, setNotification] = useState<{
    message: string;
    type: NotificationType;
    title?: string;
  } | null>(null);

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
    };
  }, []);

  // Fetch initial data
  const fetchData = useCallback(async (quiet: boolean = false) => {
    if (!quiet) setIsRefreshing(true);
    try {
      const [wlan, devs, blocked] = await Promise.all([
        api.getWlanSettings(),
        api.getConnectedDevices(),
        api.getBlockedDevices(),
      ]);

      if (isMountedRef.current) {
        setWlanSettings(wlan);
        setWifi24Form(JSON.parse(JSON.stringify(wlan.wifi24)));
        setWifi5Form(JSON.parse(JSON.stringify(wlan.wifi5)));
        if (wlan.guestWifi) {
          setGuestForm(JSON.parse(JSON.stringify(wlan.guestWifi)));
        } else {
          setGuestForm({
            enabled: false,
            ssid: 'HUAWEI-GUEST-WIFI',
            wpaPsk: '',
            duration: 4,
            isolate: true,
          });
        }
        setDevices(devs);
        setBlockedDevices(blocked);
      }
    } catch {
      if (isMountedRef.current && !quiet) {
        showToast('تعذر جلب بعض إعدادات الواي فاي من الراوتر', 'warning', 'تنبيه الاتصال');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [api]);

  useEffect(() => {
    fetchData();
    // Poll connected devices every 6 seconds to show dynamic rates
    const interval = setInterval(() => {
      fetchData(true);
    }, 6000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Save 2.4GHz Wi-Fi settings
  const handleSave24 = async () => {
    if (!wifi24Form) return;
    if (wifi24Form.enabled && (!wifi24Form.ssid || wifi24Form.ssid.trim().length === 0)) {
      showToast('اسم شبكة 2.4GHz لا يمكن أن يكون فارغاً', 'warning', 'حقل مطلوب');
      return;
    }
    if (wifi24Form.enabled && wifi24Form.wpaPsk && wifi24Form.wpaPsk.length < 8) {
      showToast('كلمة مرور الواي فاي يجب أن تتكون من 8 أحرف على الأقل', 'warning', 'كلمة سر قصيرة');
      return;
    }

    setIsSaving24(true);
    try {
      const ok = await api.saveWlanBand(0, wifi24Form);
      if (ok) {
        showToast('تم حفظ وتطبيق إعدادات Wi-Fi 2.4GHz بنجاح', 'success', 'تم الحفظ');
        fetchData(true);
      } else {
        showToast('فشل حفظ إعدادات 2.4GHz. تأكد من صلاحية تسجيل الدخول', 'error', 'خطأ بالحفظ');
      }
    } catch {
      showToast('حدث خطأ أثناء إرسال الإعدادات للراوتر', 'error', 'خطأ');
    } finally {
      if (isMountedRef.current) setIsSaving24(false);
    }
  };

  // Save 5GHz Wi-Fi settings
  const handleSave5 = async () => {
    if (!wifi5Form) return;
    if (wifi5Form.enabled && (!wifi5Form.ssid || wifi5Form.ssid.trim().length === 0)) {
      showToast('اسم شبكة 5GHz لا يمكن أن يكون فارغاً', 'warning', 'حقل مطلوب');
      return;
    }
    if (wifi5Form.enabled && wifi5Form.wpaPsk && wifi5Form.wpaPsk.length < 8) {
      showToast('كلمة مرور الواي فاي يجب أن تتكون من 8 أحرف على الأقل', 'warning', 'كلمة سر قصيرة');
      return;
    }

    setIsSaving5(true);
    try {
      const ok = await api.saveWlanBand(1, wifi5Form);
      if (ok) {
        showToast('تم حفظ وتطبيق إعدادات Wi-Fi 5GHz فائقة السرعة بنجاح', 'success', 'تم الحفظ');
        fetchData(true);
      } else {
        showToast('فشل حفظ إعدادات 5GHz. قد لا يدعم الراوتر هذا التردد', 'error', 'خطأ بالحفظ');
      }
    } catch {
      showToast('حدث خطأ أثناء إرسال الإعدادات للراوتر', 'error', 'خطأ');
    } finally {
      if (isMountedRef.current) setIsSaving5(false);
    }
  };

  // Save Guest Wi-Fi settings
  const handleSaveGuest = async () => {
    if (!guestForm) return;
    setIsSavingGuest(true);
    try {
      const ok = await api.saveGuestWifi(guestForm);
      if (ok) {
        showToast('تم تحديث إعدادات شبكة الضيوف (Guest Wi-Fi) بنجاح', 'success', 'تم الحفظ');
        fetchData(true);
      } else {
        showToast('فشل حفظ إعدادات شبكة الضيوف في هذا الموديل', 'error', 'خطأ بالحفظ');
      }
    } catch {
      showToast('حدث خطأ أثناء تطبيق شبكة الضيوف', 'error', 'خطأ');
    } finally {
      if (isMountedRef.current) setIsSavingGuest(false);
    }
  };

  // Block device
  const handleConfirmBlock = async () => {
    if (!deviceToBlock) return;
    const targetMac = deviceToBlock.macAddress;
    const targetName = deviceToBlock.customName || deviceToBlock.hostName;
    setBlockingMac(targetMac);
    try {
      const ok = await api.blockDevice(targetMac, targetName);
      if (ok) {
        showToast(`تم حظر الجهاز (${targetName}) وإدراجه في القائمة السوداء`, 'success', 'تم الحظر');
        setDeviceToBlock(null);
        fetchData(true);
      } else {
        showToast('فشل حظر الجهاز. تأكد من أن حسابك يملك صلاحيات المدير', 'error', 'خطأ بالحظر');
      }
    } catch {
      showToast('تعذر استدعاء أمر الحظر في الراوتر', 'error', 'خطأ');
    } finally {
      if (isMountedRef.current) setBlockingMac(null);
    }
  };

  // Unblock device
  const handleUnblock = async (mac: string) => {
    setUnblockingMac(mac);
    try {
      const ok = await api.unblockDevice(mac);
      if (ok) {
        showToast(`تم فك الحظر عن الجهاز [${mac}] بنجاح`, 'success', 'تم فك الحظر');
        fetchData(true);
      } else {
        showToast('تعذر فك الحظر من الراوتر', 'error', 'خطأ');
      }
    } catch {
      showToast('خطأ أثناء فك الحظر', 'error', 'خطأ');
    } finally {
      if (isMountedRef.current) setUnblockingMac(null);
    }
  };

  // Add manual MAC block
  const handleAddManualBlock = async () => {
    const cleanMac = manualBlockMac.trim().toUpperCase();
    if (!cleanMac || cleanMac.length < 12) {
      showToast('الرجاء إدخال عنوان MAC صالح (مثل: AA:BB:CC:11:22:33)', 'warning', 'عنوان غير صالح');
      return;
    }
    setBlockingMac(cleanMac);
    try {
      const ok = await api.blockDevice(cleanMac, manualBlockName.trim() || 'جهاز محظور يدوياً');
      if (ok) {
        showToast(`تمت إضافة الجهاز [${cleanMac}] إلى القائمة السوداء بنجاح`, 'success', 'تم الحظر');
        setShowAddBlockModal(false);
        setManualBlockMac('');
        setManualBlockName('');
        fetchData(true);
      } else {
        showToast('فشل إضافة الجهاز للحظر في الراوتر', 'error', 'خطأ');
      }
    } catch {
      showToast('خطأ في إرسال أمر الحظر اليدوي', 'error', 'خطأ');
    } finally {
      if (isMountedRef.current) setBlockingMac(null);
    }
  };

  // Save custom device name
  const handleSaveRename = () => {
    if (!deviceToRename) return;
    setCustomDeviceName(deviceToRename.macAddress, newCustomName);
    showToast(`تم حفظ الاسم المخصص (${newCustomName || deviceToRename.hostName}) محلياً`, 'info', 'تم التحديث');
    setDeviceToRename(null);
    fetchData(true);
  };

  // Copy MAC to clipboard
  const handleCopyMac = (mac: string) => {
    navigator.clipboard.writeText(mac);
    setCopiedMac(mac);
    setTimeout(() => {
      if (isMountedRef.current) setCopiedMac(null);
    }, 2000);
  };

  // Filter and search devices
  const filteredDevices = useMemo(() => {
    return devices.filter(d => {
      // Type filter
      if (filterType === '5GHz' && d.connectionType !== '5GHz') return false;
      if (filterType === '2.4GHz' && d.connectionType !== '2.4GHz') return false;
      if (filterType === 'LAN' && d.connectionType !== 'LAN') return false;

      // Query filter
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const matchHost = (d.hostName || '').toLowerCase().includes(q);
      const matchCustom = (d.customName || '').toLowerCase().includes(q);
      const matchIp = (d.ipAddress || '').includes(q);
      const matchMac = (d.macAddress || '').toLowerCase().includes(q);
      const matchVendor = (d.vendor || '').toLowerCase().includes(q);
      return matchHost || matchCustom || matchIp || matchMac || matchVendor;
    });
  }, [devices, filterType, searchQuery]);

  // Aggregate stats
  const totalDownloadSpeed = useMemo(() => {
    return devices.reduce((sum, d) => sum + (d.downloadRate || 0), 0);
  }, [devices]);

  const totalUploadSpeed = useMemo(() => {
    return devices.reduce((sum, d) => sum + (d.uploadRate || 0), 0);
  }, [devices]);

  const count5G = useMemo(() => devices.filter(d => d.connectionType === '5GHz').length, [devices]);
  const count24G = useMemo(() => devices.filter(d => d.connectionType === '2.4GHz').length, [devices]);
  const countLAN = useMemo(() => devices.filter(d => d.connectionType === 'LAN').length, [devices]);

  // Helper for device icon
  const getDeviceIcon = (deviceType?: string) => {
    switch (deviceType) {
      case 'mobile':
        return <Smartphone size={18} className="text-cyan-400 shrink-0" />;
      case 'pc':
        return <Laptop size={18} className="text-blue-400 shrink-0" />;
      case 'tv':
        return <Tv size={18} className="text-purple-400 shrink-0" />;
      case 'console':
        return <Gamepad2 size={18} className="text-amber-400 shrink-0" />;
      case 'iot':
        return <Cpu size={18} className="text-teal-400 shrink-0" />;
      default:
        return <Layers size={18} className="text-gray-400 shrink-0" />;
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Toast Notification */}
      {notification && (
        <NotificationBanner
          message={notification.message}
          type={notification.type}
          title={notification.title}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Top Header Summary */}
      <div className="cyber-card p-5 sm:p-6 bg-gradient-to-r from-[#162032] via-[#121c2d] to-[#0f172a] border border-cyan-500/20 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-teal-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2.5 mb-1.5">
              <div className="p-2 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-400 shadow-md shadow-cyan-950/50">
                <ShieldCheck size={24} />
              </div>
              <h1 className="text-lg sm:text-xl font-black text-transparent bg-clip-text bg-gradient-to-l from-white via-cyan-100 to-cyan-400">
                إدارة أمان الواي فاي والأجهزة المتصلة
              </h1>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed max-w-2xl">
              تحكم كامل في ترددات البث المزدوجة (2.4GHz & 5GHz)، مراقبة الأجهزة المتصلة وكشف الشركات المصنعة، وحظر المتطفلين بنقرة واحدة عبر جدار حماية راوتر هواوي.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => fetchData()}
              disabled={isRefreshing}
              className="px-4 py-2 bg-[#0b1324] hover:bg-[#1a263e] border border-slate-700/80 hover:border-cyan-500/60 rounded-xl text-xs font-bold text-cyan-300 transition-all flex items-center gap-2 shadow-sm disabled:opacity-50"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
              <span>{isRefreshing ? 'جاري الفحص...' : 'تحديث القائمة'}</span>
            </button>

            {isDemo && (
              <span className="px-3 py-1.5 bg-amber-950/60 border border-amber-500/40 rounded-xl text-amber-300 text-xs font-bold">
                وضع المحاكاة التفاعلي (Demo)
              </span>
            )}
          </div>
        </div>

        {/* Live Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mt-5 pt-5 border-t border-slate-800/80">
          <div className="bg-[#0b1324]/80 p-3 rounded-xl border border-slate-800/80">
            <div className="flex items-center justify-between text-gray-400 text-[11px] font-medium mb-1">
              <span>الأجهزة النشطة</span>
              <Smartphone size={13} className="text-cyan-400" />
            </div>
            <div className="text-lg font-black text-cyan-300 font-mono" dir="ltr">
              {devices.length}
            </div>
          </div>

          <div className="bg-[#0b1324]/80 p-3 rounded-xl border border-slate-800/80">
            <div className="flex items-center justify-between text-gray-400 text-[11px] font-medium mb-1">
              <span>استهلاك التحميل</span>
              <ArrowDown size={13} className="text-emerald-400" />
            </div>
            <div className="text-xs font-black text-emerald-400 font-mono truncate" dir="ltr">
              {formatSpeed(totalDownloadSpeed)}
            </div>
          </div>

          <div className="bg-[#0b1324]/80 p-3 rounded-xl border border-slate-800/80">
            <div className="flex items-center justify-between text-gray-400 text-[11px] font-medium mb-1">
              <span>استهلاك الرفع</span>
              <ArrowUp size={13} className="text-blue-400" />
            </div>
            <div className="text-xs font-black text-blue-400 font-mono truncate" dir="ltr">
              {formatSpeed(totalUploadSpeed)}
            </div>
          </div>

          <div className="bg-[#0b1324]/80 p-3 rounded-xl border border-slate-800/80">
            <div className="flex items-center justify-between text-gray-400 text-[11px] font-medium mb-1">
              <span>شبكة 5GHz</span>
              <Zap size={13} className="text-indigo-400" />
            </div>
            <div className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${wifi5Form?.enabled ? 'bg-emerald-400' : 'bg-rose-500'}`} />
              <span>{wifi5Form?.enabled ? `${count5G} جهاز` : 'معطلة'}</span>
            </div>
          </div>

          <div className="bg-[#0b1324]/80 p-3 rounded-xl border border-slate-800/80">
            <div className="flex items-center justify-between text-gray-400 text-[11px] font-medium mb-1">
              <span>شبكة 2.4GHz</span>
              <Radio size={13} className="text-cyan-400" />
            </div>
            <div className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${wifi24Form?.enabled ? 'bg-emerald-400' : 'bg-rose-500'}`} />
              <span>{wifi24Form?.enabled ? `${count24G} جهاز` : 'معطلة'}</span>
            </div>
          </div>

          <div className="bg-[#0b1324]/80 p-3 rounded-xl border border-slate-800/80">
            <div className="flex items-center justify-between text-gray-400 text-[11px] font-medium mb-1">
              <span>المحظورين</span>
              <ShieldAlert size={13} className="text-rose-400" />
            </div>
            <div className="text-lg font-black text-rose-400 font-mono" dir="ltr">
              {blockedDevices.length}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-700/60 pb-3">
        <button
          onClick={() => setActiveTab('devices')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'devices'
              ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-lg shadow-cyan-900/40'
              : 'bg-[#162032] text-gray-300 hover:bg-[#1e293b] border border-slate-700/60'
          }`}
        >
          <Smartphone size={16} />
          <span>الأجهزة المتصلة والمراقبة ({devices.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('wifi-settings')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'wifi-settings'
              ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-lg shadow-cyan-900/40'
              : 'bg-[#162032] text-gray-300 hover:bg-[#1e293b] border border-slate-700/60'
          }`}
        >
          <Wifi size={16} />
          <span>إعدادات ترددات الواي فاي المزدوجة (2.4G & 5G)</span>
        </button>

        <button
          onClick={() => setActiveTab('blacklist')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'blacklist'
              ? 'bg-gradient-to-r from-rose-600 to-red-700 text-white shadow-lg shadow-rose-900/40'
              : 'bg-[#162032] text-gray-300 hover:bg-[#1e293b] border border-slate-700/60'
          }`}
        >
          <ShieldAlert size={16} />
          <span>القائمة السوداء وجدار الحظر ({blockedDevices.length})</span>
        </button>
      </div>

      {/* ================= TAB 1: CONNECTED DEVICES ================= */}
      {activeTab === 'devices' && (
        <div className="space-y-4">
          {/* Search & Filter Toolbar */}
          <div className="cyber-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="ابحث بالاسم، عنوان IP، عنوان MAC، أو الشركة المصنعة..."
                className="w-full bg-[#0b1324] border border-slate-700 rounded-xl pr-10 pl-4 py-2.5 text-xs text-gray-100 placeholder-gray-500 outline-none focus:border-cyan-500 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Type filter buttons */}
              <div className="flex bg-[#0b1324] p-1 rounded-xl border border-slate-700 text-xs font-bold">
                <button
                  onClick={() => setFilterType('all')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterType === 'all' ? 'bg-cyan-600 text-white shadow-xs' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  الكل ({devices.length})
                </button>
                <button
                  onClick={() => setFilterType('5GHz')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterType === '5GHz' ? 'bg-indigo-600 text-white shadow-xs' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  5G ({count5G})
                </button>
                <button
                  onClick={() => setFilterType('2.4GHz')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterType === '2.4GHz' ? 'bg-cyan-600 text-white shadow-xs' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  2.4G ({count24G})
                </button>
                <button
                  onClick={() => setFilterType('LAN')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterType === 'LAN' ? 'bg-emerald-600 text-white shadow-xs' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  LAN ({countLAN})
                </button>
              </div>

              {/* View Switcher */}
              <div className="flex bg-[#0b1324] p-1 rounded-xl border border-slate-700 text-xs">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-lg transition-all ${
                    viewMode === 'grid' ? 'bg-slate-700 text-cyan-300' : 'text-gray-400 hover:text-gray-200'
                  }`}
                  title="عرض البطاقات الشبكية"
                >
                  <Layers size={16} />
                </button>
                <button
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-lg transition-all ${
                    viewMode === 'table' ? 'bg-slate-700 text-cyan-300' : 'text-gray-400 hover:text-gray-200'
                  }`}
                  title="عرض الجدول المفصل"
                >
                  <Filter size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Devices Grid View */}
          {viewMode === 'grid' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredDevices.map((device, index) => {
                const displayName = device.customName || device.hostName || 'جهاز غير معروف';
                const isLAN = device.connectionType === 'LAN';
                const is5G = device.connectionType === '5GHz';

                return (
                  <div
                    key={device.macAddress + index}
                    className="cyber-card p-5 flex flex-col justify-between hover:border-cyan-500/50 transition-all group"
                  >
                    <div>
                      {/* Top Row: Device Name & Connection Badge */}
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="p-2.5 rounded-xl bg-[#0b1324] border border-slate-700/80 group-hover:border-cyan-500/50 transition-colors">
                            {getDeviceIcon(device.deviceType)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h4 className="text-xs sm:text-sm font-bold text-gray-100 truncate" title={displayName}>
                                {displayName}
                              </h4>
                              <button
                                onClick={() => {
                                  setDeviceToRename(device);
                                  setNewCustomName(device.customName || device.hostName);
                                }}
                                className="text-gray-500 hover:text-cyan-300 p-0.5 rounded transition-colors"
                                title="إعادة تسمية الجهاز محلياً"
                              >
                                <Edit3 size={12} />
                              </button>
                            </div>
                            <span className="text-[11px] text-gray-400 block truncate">
                              {device.vendor || 'جهة غير معروفة'}
                              {device.isRandomizedMac && ' (عنوان عشوائي)'}
                            </span>
                          </div>
                        </div>

                        {/* Connection Badge */}
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 border ${
                            isLAN
                              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40'
                              : is5G
                                ? 'bg-indigo-950/80 text-indigo-300 border-indigo-500/40 shadow-xs'
                                : 'bg-cyan-950/80 text-cyan-300 border-cyan-500/40'
                          }`}
                        >
                          {isLAN ? 'كابل LAN' : is5G ? 'Wi-Fi 5G' : 'Wi-Fi 2.4G'}
                        </span>
                      </div>

                      {/* Technical Specs: IP & MAC */}
                      <div className="bg-[#0b1324] p-3 rounded-xl border border-slate-800 space-y-1.5 text-xs mb-3 font-mono">
                        <div className="flex items-center justify-between text-gray-400">
                          <span className="font-sans text-[11px]">عنوان IP:</span>
                          <span className="font-bold text-cyan-300" dir="ltr">
                            {device.ipAddress}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-gray-400">
                          <span className="font-sans text-[11px]">عنوان MAC:</span>
                          <div className="flex items-center gap-1">
                            <span className="text-gray-300" dir="ltr">
                              {device.macAddress}
                            </span>
                            <button
                              onClick={() => handleCopyMac(device.macAddress)}
                              className="text-gray-500 hover:text-cyan-300 p-0.5"
                              title="نسخ عنوان MAC"
                            >
                              {copiedMac === device.macAddress ? (
                                <Check size={12} className="text-emerald-400" />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Live Bandwidth & Activity */}
                      <div className="grid grid-cols-2 gap-2 text-xs mb-4">
                        <div className="bg-[#0b1324]/60 p-2.5 rounded-xl border border-slate-800/80">
                          <span className="text-[10px] text-gray-400 block mb-0.5">سرعة الاستهلاك</span>
                          <div className="font-mono font-bold flex items-center gap-1 text-[11px]" dir="ltr">
                            <span style={{ color: speedToColor(device.downloadRate || 0) }}>
                              ↓ {formatSpeed(device.downloadRate || 0)}
                            </span>
                          </div>
                        </div>

                        <div className="bg-[#0b1324]/60 p-2.5 rounded-xl border border-slate-800/80">
                          <span className="text-[10px] text-gray-400 block mb-0.5">مدة الاتصال</span>
                          <div className="font-mono text-gray-300 text-[11px]" dir="ltr">
                            {device.associatedTime || 'متصل'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Action: Block Button */}
                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-gray-400 font-mono">
                        {device.associatedSsid}
                      </span>
                      <button
                        onClick={() => setDeviceToBlock(device)}
                        disabled={blockingMac === device.macAddress}
                        className="px-3.5 py-1.5 bg-rose-950/50 hover:bg-rose-900/80 border border-rose-500/40 rounded-xl text-rose-300 text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-50"
                      >
                        <ShieldAlert size={13} />
                        <span>حظر الجهاز</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Devices Table View */}
          {viewMode === 'table' && (
            <div className="cyber-card p-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-slate-700/60 bg-[#0b1324]/70">
                    <th className="text-right py-3 px-3.5">#</th>
                    <th className="text-right py-3 px-3.5">اسم الجهاز والجهة</th>
                    <th className="text-right py-3 px-3.5">عنوان IP</th>
                    <th className="text-right py-3 px-3.5">عنوان MAC</th>
                    <th className="text-right py-3 px-3.5">نوع الاتصال</th>
                    <th className="text-right py-3 px-3.5">السرعة اللحظية</th>
                    <th className="text-right py-3 px-3.5">مدة الجلسة</th>
                    <th className="text-center py-3 px-3.5">الإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredDevices.map((device, index) => {
                    const isLAN = device.connectionType === 'LAN';
                    const is5G = device.connectionType === '5GHz';
                    const displayName = device.customName || device.hostName || 'غير معروف';

                    return (
                      <tr key={device.macAddress + index} className="hover:bg-[#1e293b]/50 transition-colors">
                        <td className="py-3 px-3.5 text-gray-500 font-mono" dir="ltr">{index + 1}</td>
                        <td className="py-3 px-3.5">
                          <div className="flex items-center gap-2">
                            {getDeviceIcon(device.deviceType)}
                            <div>
                              <div className="font-bold text-gray-100 flex items-center gap-1">
                                <span>{displayName}</span>
                                <button
                                  onClick={() => {
                                    setDeviceToRename(device);
                                    setNewCustomName(device.customName || device.hostName);
                                  }}
                                  className="text-gray-500 hover:text-cyan-300"
                                >
                                  <Edit3 size={11} />
                                </button>
                              </div>
                              <span className="text-[10px] text-gray-400">
                                {device.vendor || 'غير معروف'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3.5 font-mono font-bold text-cyan-300" dir="ltr">
                          {device.ipAddress}
                        </td>
                        <td className="py-3 px-3.5 font-mono text-gray-300" dir="ltr">
                          <div className="flex items-center gap-1">
                            <span>{device.macAddress}</span>
                            <button
                              onClick={() => handleCopyMac(device.macAddress)}
                              className="text-gray-500 hover:text-cyan-300"
                            >
                              <Copy size={11} />
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                              isLAN
                                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40'
                                : is5G
                                  ? 'bg-indigo-950/80 text-indigo-300 border-indigo-500/40'
                                  : 'bg-cyan-950/80 text-cyan-300 border-cyan-500/40'
                            }`}
                          >
                            {device.connectionType}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 font-mono font-bold" dir="ltr">
                          <span style={{ color: speedToColor(device.downloadRate || 0) }}>
                            ↓ {formatSpeed(device.downloadRate || 0)}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 font-mono text-gray-400" dir="ltr">
                          {device.associatedTime || '-'}
                        </td>
                        <td className="py-3 px-3.5 text-center">
                          <button
                            onClick={() => setDeviceToBlock(device)}
                            className="px-2.5 py-1 bg-rose-950/40 hover:bg-rose-900/80 border border-rose-500/40 rounded-lg text-rose-300 text-[11px] font-bold transition-colors"
                          >
                            حظر
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {filteredDevices.length === 0 && !isLoading && (
            <div className="cyber-card p-12 text-center text-gray-400 flex flex-col items-center justify-center space-y-3">
              <Smartphone size={36} className="opacity-30 text-cyan-400" />
              <p className="text-sm font-bold text-gray-300">لم يتم العثور على أجهزة مطابقة لمعايير البحث</p>
              <p className="text-xs text-gray-500">جرب تغيير كلمات البحث أو اختيار تبويب فلترة مختلف.</p>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: WI-FI SETTINGS (2.4G & 5G & GUEST) ================= */}
      {activeTab === 'wifi-settings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 2.4GHz Band Card */}
            {wifi24Form && (
              <div className="cyber-card p-6 flex flex-col justify-between border-t-4 border-t-cyan-500">
                <div>
                  <div className="flex items-center justify-between pb-4 border-b border-slate-700/60 mb-5">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-400">
                        <Radio size={22} />
                      </div>
                      <div>
                        <h3 className="text-base font-extrabold text-cyan-300">تردد Wi-Fi 2.4GHz</h3>
                        <p className="text-[11px] text-gray-400">تغطية واسعة واختراق ممتاز للجدران والعوائق</p>
                      </div>
                    </div>

                    {/* Enable Toggle */}
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={wifi24Form.enabled}
                        onChange={e => setWifi24Form({ ...wifi24Form, enabled: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                    </label>
                  </div>

                  <div className={`space-y-4 ${!wifi24Form.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
                    {/* SSID */}
                    <div>
                      <label className="text-xs font-bold text-gray-300 block mb-1.5">
                        اسم الشبكة (SSID 2.4GHz)
                      </label>
                      <input
                        type="text"
                        value={wifi24Form.ssid}
                        onChange={e => setWifi24Form({ ...wifi24Form, ssid: e.target.value })}
                        className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-gray-100 font-mono outline-none focus:border-cyan-500"
                        placeholder="HUAWEI-WIFI-2.4G"
                        dir="ltr"
                      />
                    </div>

                    {/* Hide SSID Checkbox */}
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="hide24"
                        checked={wifi24Form.hideSsid}
                        onChange={e => setWifi24Form({ ...wifi24Form, hideSsid: e.target.checked })}
                        className="rounded border-slate-700 text-cyan-600 focus:ring-0"
                      />
                      <label htmlFor="hide24" className="text-xs text-gray-300 select-none cursor-pointer">
                        إخفاء اسم الشبكة (Hide SSID) لمنع ظهورها في عمليات البحث
                      </label>
                    </div>

                    {/* Password */}
                    <div>
                      <label className="text-xs font-bold text-gray-300 block mb-1.5">
                        كلمة مرور الشبكة (WPA Pre-Shared Key)
                      </label>
                      <div className="relative">
                        <input
                          type={showPass24 ? 'text' : 'password'}
                          value={wifi24Form.wpaPsk}
                          onChange={e => setWifi24Form({ ...wifi24Form, wpaPsk: e.target.value })}
                          className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 pl-10 text-xs text-cyan-300 font-mono outline-none focus:border-cyan-500"
                          placeholder="••••••••"
                          dir="ltr"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass24(!showPass24)}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                        >
                          {showPass24 ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    {/* Channel & Bandwidth */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-bold text-gray-300 block mb-1.5">
                          القناة (Channel)
                        </label>
                        <select
                          value={wifi24Form.channel}
                          onChange={e =>
                            setWifi24Form({
                              ...wifi24Form,
                              channel: e.target.value,
                              autoChannel: e.target.value === '0',
                            })
                          }
                          className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-cyan-500 font-mono"
                        >
                          <option value="0">تلقائي (Auto)</option>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(ch => (
                            <option key={ch} value={`${ch}`}>
                              قناة {ch} ({2412 + (ch - 1) * 5} MHz)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-gray-300 block mb-1.5">
                          عرض القناة (Bandwidth)
                        </label>
                        <select
                          value={wifi24Form.bandwidth}
                          onChange={e => setWifi24Form({ ...wifi24Form, bandwidth: e.target.value })}
                          className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-cyan-500 font-mono"
                        >
                          <option value="20">20 MHz (استقرار أعلى)</option>
                          <option value="40">40 MHz (سرعة أعلى)</option>
                          <option value="20/40">تلقائي 20/40 MHz</option>
                        </select>
                      </div>
                    </div>

                    {/* Encryption & Security Mode */}
                    <div>
                      <label className="text-xs font-bold text-gray-300 block mb-1.5">
                        نوع التشفير والأمان (Security Mode)
                      </label>
                      <select
                        value={wifi24Form.authMode}
                        onChange={e => setWifi24Form({ ...wifi24Form, authMode: e.target.value })}
                        className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-cyan-500 font-mono"
                      >
                        <option value="WPA2-PSK">WPA2-PSK (الأكثر توافقاً وأماناً)</option>
                        <option value="WPA/WPA2-PSK">WPA/WPA2-PSK مختلط</option>
                        <option value="WPA3-SAE">WPA3-SAE (أعلى حماية تشفير)</option>
                        <option value="WPA2-PSK/WPA3-SAE">WPA2/WPA3 Mixed</option>
                        <option value="OPEN">مفتوحة بدون كلمة سر (غير آمن)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-800 flex justify-end">
                  <button
                    onClick={handleSave24}
                    disabled={isSaving24}
                    className="px-6 py-2.5 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-cyan-900/40 transition-all active:scale-95"
                  >
                    {isSaving24 ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{isSaving24 ? 'جاري التطبيق...' : 'حفظ إعدادات 2.4GHz'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* 5GHz Band Card */}
            {wifi5Form && (
              <div className="cyber-card p-6 flex flex-col justify-between border-t-4 border-t-indigo-500">
                <div>
                  <div className="flex items-center justify-between pb-4 border-b border-slate-700/60 mb-5">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-indigo-950/80 border border-indigo-500/40 text-indigo-400">
                        <Zap size={22} />
                      </div>
                      <div>
                        <h3 className="text-base font-extrabold text-indigo-300">تردد Wi-Fi 5GHz الفائق</h3>
                        <p className="text-[11px] text-gray-400">سرعات فائقة تصل إلى 1200-2400Mbps ومثالية للألعاب والبث 4K</p>
                      </div>
                    </div>

                    {/* Enable Toggle */}
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={wifi5Form.enabled}
                        onChange={e => setWifi5Form({ ...wifi5Form, enabled: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                    </label>
                  </div>

                  <div className={`space-y-4 ${!wifi5Form.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
                    {/* SSID */}
                    <div>
                      <label className="text-xs font-bold text-gray-300 block mb-1.5">
                        اسم الشبكة (SSID 5GHz)
                      </label>
                      <input
                        type="text"
                        value={wifi5Form.ssid}
                        onChange={e => setWifi5Form({ ...wifi5Form, ssid: e.target.value })}
                        className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-gray-100 font-mono outline-none focus:border-indigo-500"
                        placeholder="HUAWEI-WIFI-5G"
                        dir="ltr"
                      />
                    </div>

                    {/* Hide SSID Checkbox */}
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="hide5"
                        checked={wifi5Form.hideSsid}
                        onChange={e => setWifi5Form({ ...wifi5Form, hideSsid: e.target.checked })}
                        className="rounded border-slate-700 text-indigo-600 focus:ring-0"
                      />
                      <label htmlFor="hide5" className="text-xs text-gray-300 select-none cursor-pointer">
                        إخفاء اسم الشبكة (Hide SSID) لمنع الظهور في البحث
                      </label>
                    </div>

                    {/* Password */}
                    <div>
                      <label className="text-xs font-bold text-gray-300 block mb-1.5">
                        كلمة مرور الشبكة (WPA Pre-Shared Key)
                      </label>
                      <div className="relative">
                        <input
                          type={showPass5 ? 'text' : 'password'}
                          value={wifi5Form.wpaPsk}
                          onChange={e => setWifi5Form({ ...wifi5Form, wpaPsk: e.target.value })}
                          className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 pl-10 text-xs text-indigo-300 font-mono outline-none focus:border-indigo-500"
                          placeholder="••••••••"
                          dir="ltr"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass5(!showPass5)}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                        >
                          {showPass5 ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    {/* Channel & Bandwidth */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-bold text-gray-300 block mb-1.5">
                          القناة (5G Channel)
                        </label>
                        <select
                          value={wifi5Form.channel}
                          onChange={e =>
                            setWifi5Form({
                              ...wifi5Form,
                              channel: e.target.value,
                              autoChannel: e.target.value === '0',
                            })
                          }
                          className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-indigo-500 font-mono"
                        >
                          <option value="0">تلقائي (Auto DFS/Standard)</option>
                          {[36, 40, 44, 48, 52, 56, 60, 64, 100, 149, 153, 157, 161].map(ch => (
                            <option key={ch} value={`${ch}`}>
                              قناة {ch} ({5000 + ch * 5} MHz)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-gray-300 block mb-1.5">
                          عرض القناة (5G Bandwidth)
                        </label>
                        <select
                          value={wifi5Form.bandwidth}
                          onChange={e => setWifi5Form({ ...wifi5Form, bandwidth: e.target.value })}
                          className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-indigo-500 font-mono"
                        >
                          <option value="20">20 MHz</option>
                          <option value="40">40 MHz</option>
                          <option value="80">80 MHz (الموصى به لـ 5G)</option>
                          <option value="160">160 MHz (أقصى سرعة Wi-Fi 6)</option>
                        </select>
                      </div>
                    </div>

                    {/* Encryption & Security Mode */}
                    <div>
                      <label className="text-xs font-bold text-gray-300 block mb-1.5">
                        نوع التشفير والأمان (Security Mode)
                      </label>
                      <select
                        value={wifi5Form.authMode}
                        onChange={e => setWifi5Form({ ...wifi5Form, authMode: e.target.value })}
                        className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-indigo-500 font-mono"
                      >
                        <option value="WPA2-PSK/WPA3-SAE">WPA2/WPA3 Mixed (موصى به للأجهزة الحديثة)</option>
                        <option value="WPA2-PSK">WPA2-PSK (AES)</option>
                        <option value="WPA3-SAE">WPA3-SAE فقط (أحدث معايير الأمان)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-800 flex justify-end">
                  <button
                    onClick={handleSave5}
                    disabled={isSaving5}
                    className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-indigo-900/40 transition-all active:scale-95"
                  >
                    {isSaving5 ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{isSaving5 ? 'جاري التطبيق...' : 'حفظ إعدادات 5GHz'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Guest Wi-Fi Section */}
          {guestForm && (
            <div className="cyber-card p-6 border-t-4 border-t-amber-500">
              <div className="flex items-center justify-between pb-4 border-b border-slate-700/60 mb-5">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-950/80 border border-amber-500/40 text-amber-400">
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-amber-300">شبكة الضيوف المعزولة (Guest Wi-Fi)</h3>
                    <p className="text-[11px] text-gray-400">
                      توفير إنترنت للزوار مع عزل تام عن الشبكة الرئيسية وحماية خصوصية حواسيبك وملفاتك.
                    </p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guestForm.enabled}
                    onChange={e => setGuestForm({ ...guestForm, enabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 ${!guestForm.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
                <div>
                  <label className="text-xs font-bold text-gray-300 block mb-1.5">اسم شبكة الضيوف (Guest SSID)</label>
                  <input
                    type="text"
                    value={guestForm.ssid}
                    onChange={e => setGuestForm({ ...guestForm, ssid: e.target.value })}
                    className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-gray-100 font-mono outline-none focus:border-amber-500"
                    placeholder="HUAWEI-GUEST"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-300 block mb-1.5">كلمة مرور شبكة الضيوف</label>
                  <div className="relative">
                    <input
                      type={showPassGuest ? 'text' : 'password'}
                      value={guestForm.wpaPsk}
                      onChange={e => setGuestForm({ ...guestForm, wpaPsk: e.target.value })}
                      className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 pl-10 text-xs text-amber-300 font-mono outline-none focus:border-amber-500"
                      placeholder="Guest#Password"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassGuest(!showPassGuest)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                    >
                      {showPassGuest ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-300 block mb-1.5">مدة تفعيل الجلسة</label>
                  <select
                    value={guestForm.duration}
                    onChange={e => setGuestForm({ ...guestForm, duration: parseInt(e.target.value, 10) })}
                    className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-gray-200 outline-none focus:border-amber-500 font-mono"
                  >
                    <option value="1">ساعة واحدة (1 Hour)</option>
                    <option value="2">ساعتان (2 Hours)</option>
                    <option value="4">4 ساعات (4 Hours)</option>
                    <option value="8">8 ساعات (8 Hours)</option>
                    <option value="24">يوم كامل (24 Hours)</option>
                    <option value="0">دائم بلا انقطاع (Unlimited)</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="guestIsolate"
                    checked={guestForm.isolate}
                    onChange={e => setGuestForm({ ...guestForm, isolate: e.target.checked })}
                    className="rounded border-slate-700 text-amber-600 focus:ring-0"
                  />
                  <label htmlFor="guestIsolate" className="text-xs text-gray-300 cursor-pointer select-none">
                    تفعيل العزل الأمني (AP Isolation) لمنع أجهزة الضيوف من الاتصال ببعضها أو الوصول للشبكة المنزلية
                  </label>
                </div>

                <button
                  onClick={handleSaveGuest}
                  disabled={isSavingGuest}
                  className="px-6 py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-amber-900/40 transition-all active:scale-95"
                >
                  {isSavingGuest ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{isSavingGuest ? 'جاري التطبيق...' : 'حفظ شبكة الضيوف'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: BLACKLIST & SECURITY ================= */}
      {activeTab === 'blacklist' && (
        <div className="space-y-4">
          <div className="cyber-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-extrabold text-rose-300 flex items-center gap-2">
                <ShieldAlert size={20} className="text-rose-400" />
                <span>جدار حماية القائمة السوداء (MAC Filter Blacklist)</span>
              </h3>
              <p className="text-xs text-gray-400 mt-1">
                الأجهزة المدرجة في هذه القائمة تُمنع فوراً من الاتصال بالواي فاي حتى لو امتلكت كلمة المرور.
              </p>
            </div>

            <button
              onClick={() => setShowAddBlockModal(true)}
              className="px-4 py-2.5 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-lg shadow-rose-900/30 active:scale-95"
            >
              <Plus size={15} />
              <span>إضافة ماك للحظر يدوياً</span>
            </button>
          </div>

          {blockedDevices.length > 0 ? (
            <div className="cyber-card p-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-slate-700/60 bg-[#0b1324]/70">
                    <th className="text-right py-3 px-3.5">#</th>
                    <th className="text-right py-3 px-3.5">اسم الجهاز المقدر</th>
                    <th className="text-right py-3 px-3.5">عنوان MAC المحظور</th>
                    <th className="text-right py-3 px-3.5">حالة وتاريخ الحظر</th>
                    <th className="text-center py-3 px-3.5">الإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {blockedDevices.map((item, index) => (
                    <tr key={item.macAddress + index} className="hover:bg-[#1e293b]/50 transition-colors">
                      <td className="py-3 px-3.5 text-gray-500 font-mono" dir="ltr">{index + 1}</td>
                      <td className="py-3 px-3.5 font-bold text-gray-200">
                        {item.hostName || 'جهاز محظور'}
                      </td>
                      <td className="py-3 px-3.5 font-mono text-rose-300 font-bold" dir="ltr">
                        {item.macAddress}
                      </td>
                      <td className="py-3 px-3.5 text-gray-400 font-mono" dir="ltr">
                        {item.blockTime || 'نشط في جدار الحظر'}
                      </td>
                      <td className="py-3 px-3.5 text-center">
                        <button
                          onClick={() => handleUnblock(item.macAddress)}
                          disabled={unblockingMac === item.macAddress}
                          className="px-3 py-1.5 bg-emerald-950/60 hover:bg-emerald-900/80 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs font-bold transition-all shadow-sm active:scale-95 disabled:opacity-50"
                        >
                          {unblockingMac === item.macAddress ? 'جاري الفك...' : 'فك الحظر (السماح)'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cyber-card p-12 text-center text-gray-400 flex flex-col items-center justify-center space-y-3">
              <ShieldCheck size={40} className="text-emerald-400 opacity-60" />
              <p className="text-sm font-bold text-gray-300">لا توجد أجهزة محظورة حالياً</p>
              <p className="text-xs text-gray-500">القائمة السوداء فارغة، يمكنك حظر أي جهاز متصل بنقرة واحدة من تبويب الأجهزة.</p>
            </div>
          )}
        </div>
      )}

      {/* ================= MODAL: BLOCK CONFIRMATION ================= */}
      {deviceToBlock && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-rose-500/40 rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <button
              onClick={() => setDeviceToBlock(null)}
              className="absolute top-4 left-4 text-gray-400 hover:text-white p-1 rounded-lg"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-rose-950/80 border border-rose-500/50 rounded-xl text-rose-400">
                <AlertTriangle size={24} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-rose-300">تأكيد حظر الجهاز من الشبكة</h3>
                <p className="text-xs text-gray-400">سيتم قطع اتصال هذا الجهاز فوراً ومنعه من العودة</p>
              </div>
            </div>

            <div className="bg-[#0b1324] p-3.5 rounded-xl border border-slate-800 text-xs space-y-2 mb-4 font-mono">
              <div className="flex justify-between">
                <span className="text-gray-400 font-sans">اسم الجهاز:</span>
                <span className="font-bold text-gray-100">{deviceToBlock.customName || deviceToBlock.hostName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 font-sans">عنوان IP:</span>
                <span className="font-bold text-cyan-300" dir="ltr">{deviceToBlock.ipAddress}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 font-sans">عنوان MAC:</span>
                <span className="text-rose-300 font-bold" dir="ltr">{deviceToBlock.macAddress}</span>
              </div>
            </div>

            <p className="text-[11px] text-amber-300/80 bg-amber-950/30 p-2.5 rounded-lg border border-amber-500/20 mb-5">
              * تنبيه: تأكد من أنك لا تقوم بحظر جهازك الشخصي الذي تستخدمه حالياً للوصول للراوتر!
            </p>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeviceToBlock(null)}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmBlock}
                disabled={blockingMac === deviceToBlock.macAddress}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 rounded-xl text-xs font-bold text-white shadow-lg shadow-rose-900/40 flex items-center gap-1.5"
              >
                {blockingMac === deviceToBlock.macAddress ? (
                  <RefreshCw size={13} className="animate-spin" />
                ) : (
                  <ShieldAlert size={14} />
                )}
                <span>تأكيد الحظر الفوري</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: RENAME DEVICE ================= */}
      {deviceToRename && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-[#334155] rounded-2xl p-6 w-full max-w-sm shadow-2xl relative">
            <button
              onClick={() => setDeviceToRename(null)}
              className="absolute top-4 left-4 text-gray-400 hover:text-white p-1 rounded-lg"
            >
              <X size={18} />
            </button>

            <h3 className="text-base font-bold text-cyan-400 mb-2 flex items-center gap-2">
              <Edit3 size={18} />
              <span>إعادة تسمية مخصصة للجهاز</span>
            </h3>
            <p className="text-xs text-gray-400 mb-4">
              سيتم حفظ هذا الاسم محلياً لتمييز الجهاز بسهولة في لوحة التحكم.
            </p>

            <input
              type="text"
              value={newCustomName}
              onChange={e => setNewCustomName(e.target.value)}
              placeholder="مثال: لابتوب صقر أو آيفون العمل"
              className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-gray-100 outline-none focus:border-cyan-500 mb-4"
              onKeyDown={e => e.key === 'Enter' && handleSaveRename()}
              autoFocus
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeviceToRename(null)}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSaveRename}
                className="px-5 py-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 rounded-xl text-xs font-bold text-white shadow-lg shadow-cyan-900/40"
              >
                حفظ الاسم
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: MANUAL MAC BLOCK ================= */}
      {showAddBlockModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-rose-500/40 rounded-2xl p-6 w-full max-w-sm shadow-2xl relative">
            <button
              onClick={() => setShowAddBlockModal(false)}
              className="absolute top-4 left-4 text-gray-400 hover:text-white p-1 rounded-lg"
            >
              <X size={18} />
            </button>

            <h3 className="text-base font-bold text-rose-400 mb-2 flex items-center gap-2">
              <Plus size={18} />
              <span>إدراج عنوان MAC يدوي في الحظر</span>
            </h3>
            <p className="text-xs text-gray-400 mb-4">
              أدخل الماك أدرس لأي جهاز تريد حظره مسبقاً قبل اتصاله.
            </p>

            <div className="space-y-3 mb-4">
              <div>
                <label className="text-[11px] text-gray-300 block mb-1">عنوان MAC (مطلوب)</label>
                <input
                  type="text"
                  value={manualBlockMac}
                  onChange={e => setManualBlockMac(e.target.value)}
                  placeholder="AA:BB:CC:DD:EE:FF"
                  className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-rose-300 font-mono outline-none focus:border-rose-500"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="text-[11px] text-gray-300 block mb-1">اسم أو وصف الجهاز (اختياري)</label>
                <input
                  type="text"
                  value={manualBlockName}
                  onChange={e => setManualBlockName(e.target.value)}
                  placeholder="جهاز مشبوه"
                  className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-gray-100 outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddBlockModal(false)}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleAddManualBlock}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 rounded-xl text-xs font-bold text-white shadow-lg shadow-rose-900/40"
              >
                إضافة للقائمة السوداء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
