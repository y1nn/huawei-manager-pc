import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Radio,
  Activity,
  Compass,
  Gauge,
  Wifi,
  MessageSquare,
  PhoneCall,
  Bot,
  Settings,
  Menu,
  X,
  FlaskConical,
  CheckCircle2,
  Lock,
  WifiOff,
  Loader2,
  Battery,
  Router,
  ArrowLeftRight,
  ChevronDown,
  Check,
  Download,
} from 'lucide-react';
import {
  connectionStore,
  toast,
  useConnection,
  useTelemetrySlice,
} from '../core/state/appStore';
import {
  routerProfilesStore,
  useRouterProfiles,
  type RouterProfile,
} from '../core/state/routerProfiles';
import { isNativeAndroid } from '../core/transport/nativeNet';
import { promptInstall, usePwaInstall } from '../utils/pwaInstall';
import ToastPortal from './ToastPortal';
import LoginModal from './LoginModal';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const ALL_NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'لوحة التحكم', shortLabel: 'الرئيسية', icon: LayoutDashboard, end: true },
  { to: '/bands', label: 'قفل الترددات', shortLabel: 'الترددات', icon: Radio },
  { to: '/signal', label: 'تفاصيل الإشارة', shortLabel: 'الإشارة', icon: Activity },
  { to: '/antenna', label: 'توجيه الأنتينا', shortLabel: 'الأنتينا', icon: Compass },
  { to: '/diagnostics', label: 'التشخيص والسرعة', shortLabel: 'التشخيص', icon: Gauge },
  { to: '/wifi', label: 'الواي فاي والأمان', shortLabel: 'الواي فاي', icon: Wifi },
  { to: '/sms', label: 'الرسائل (SMS)', shortLabel: 'الرسائل', icon: MessageSquare },
  { to: '/ussd', label: 'أكواد USSD', shortLabel: 'USSD', icon: PhoneCall },
  { to: '/automation', label: 'الأتمتة والسجل', shortLabel: 'الأتمتة', icon: Bot },
  { to: '/system', label: 'النظام والإعدادات', shortLabel: 'الإعدادات', icon: Settings },
];

const MOBILE_PRIMARY_TABS: NavItem[] = [
  ALL_NAV_ITEMS[0], // الرئيسية
  ALL_NAV_ITEMS[1], // الترددات
  ALL_NAV_ITEMS[4], // التشخيص
  ALL_NAV_ITEMS[5], // الواي فاي
];

const MOBILE_DRAWER_ITEMS: NavItem[] = [
  ALL_NAV_ITEMS[3], // الأنتينا
  ALL_NAV_ITEMS[2], // تفاصيل الإشارة
  ALL_NAV_ITEMS[6], // الرسائل
  ALL_NAV_ITEMS[7], // USSD
  ALL_NAV_ITEMS[8], // الأتمتة
  ALL_NAV_ITEMS[9], // الإعدادات
];

export default function Layout() {
  const { phase, routerHost, capabilities } = useConnection();
  const status = useTelemetrySlice((s) => s.status);
  const profilesState = useRouterProfiles();
  const pwa = usePwaInstall();
  const location = useLocation();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [drawerProfileMenuOpen, setDrawerProfileMenuOpen] = useState(false);
  const [isInstallingPwa, setIsInstallingPwa] = useState(false);

  const sidebarProfileRef = useRef<HTMLDivElement | null>(null);

  const closeOverlays = useCallback(() => {
    setDrawerOpen(false);
    setLoginModalOpen(false);
    setProfileMenuOpen(false);
    setDrawerProfileMenuOpen(false);
  }, []);

  // Close drawer & profile menus on route navigation
  useEffect(() => {
    setDrawerOpen(false);
    setProfileMenuOpen(false);
    setDrawerProfileMenuOpen(false);
  }, [location.pathname]);

  // Close desktop sidebar dropdown on outside click or Escape
  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (sidebarProfileRef.current && !sidebarProfileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [profileMenuOpen]);

  // Handle Android hardware Back button & browser back when drawer or modal is open
  useEffect(() => {
    const anyOpen = drawerOpen || loginModalOpen;
    if (!anyOpen) return;

    const markerState = { __hmOverlay: true };
    try {
      window.history.pushState(markerState, '');
    } catch {
      // Ignore restricted history APIs
    }

    const onPopState = () => {
      closeOverlays();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeOverlays();
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);

    // Optional Capacitor App backButton hook if available
    let removeCapListener: (() => void) | null = null;
    const capApp = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            App?: {
              addListener?: (
                ev: string,
                cb: () => void
              ) => Promise<{ remove: () => void }> | { remove: () => void };
            };
          };
        };
      }
    ).Capacitor?.Plugins?.App;

    if (capApp && typeof capApp.addListener === 'function') {
      try {
        const res = capApp.addListener('backButton', () => {
          closeOverlays();
        });
        if (res && typeof (res as Promise<{ remove: () => void }>).then === 'function') {
          void (res as Promise<{ remove: () => void }>).then((handle) => {
            removeCapListener = () => handle.remove();
          });
        } else if (res && typeof (res as { remove: () => void }).remove === 'function') {
          removeCapListener = () => (res as { remove: () => void }).remove();
        }
      } catch {
        // Ignore if plugin not present
      }
    }

    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
      removeCapListener?.();
    };
  }, [drawerOpen, loginModalOpen, closeOverlays]);

  const currentPageTitle =
    ALL_NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    )?.label || 'Huawei Manager Pro';

  const isDrawerRouteActive = MOBILE_DRAWER_ITEMS.some((item) =>
    location.pathname.startsWith(item.to)
  );

  const activeProfile =
    profilesState.profiles.find((p) => p.id === profilesState.activeProfileId) || null;
  const hasMultipleProfiles = profilesState.profiles.length > 1;
  const showPwaInstallBtn = !isNativeAndroid() && pwa.canInstall && !pwa.isInstalled;

  // Only show battery pill when hardware actually reports battery support & value
  const showRealBattery =
    Boolean(capabilities?.supportsBattery) &&
    status?.batteryPercent != null &&
    String(status.batteryPercent).trim() !== '';

  const handleExitDemo = () => {
    connectionStore.setMode('live');
    toast.info('التبديل للوضع الحقيقي', `جاري الاتصال بالراوتر ${routerHost}`);
  };

  const handleQuickSwitchProfile = (profile: RouterProfile) => {
    setProfileMenuOpen(false);
    setDrawerProfileMenuOpen(false);
    if (profile.id === profilesState.activeProfileId) return;
    const res = routerProfilesStore.switchToProfile(profile.id);
    if (res.ok) {
      toast.success(`تم التبديل إلى ${profile.name}`, `جاري الاتصال بـ ${profile.host}`);
      setDrawerOpen(false);
    } else {
      toast.error('تعذر التبديل', res.error);
    }
  };

  const handlePwaInstall = async () => {
    if (isInstallingPwa) return;
    setIsInstallingPwa(true);
    try {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        toast.success('تم تثبيت التطبيق بنجاح');
      } else if (outcome === 'dismissed') {
        toast.info('تم إلغاء التثبيت');
      }
    } finally {
      setIsInstallingPwa(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#0b1120] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Right-Side RTL Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0f172a] border-e border-slate-800/90 sticky top-0 h-dvh">
        {/* Brand */}
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center gap-3">
          <img
            src="/assets/icon.png"
            alt="Huawei Manager Pro"
            className="w-10 h-10 rounded-xl object-cover border border-cyan-500/40 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-black text-slate-100 tracking-tight truncate">
              Huawei Manager
            </div>
            <div className="text-[11px] text-cyan-400 font-semibold truncate">
              Pro v2.1 · HiLink Suite
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="القائمة الرئيسية">
          {ALL_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                    isActive
                      ? 'bg-cyan-950/90 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                  }`
                }
              >
                <Icon size={17} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Sidebar Footer: Compact Router Profile Quick Switcher + Optional PWA Install */}
        <div className="p-3 border-t border-slate-800/80 space-y-2">
          {showPwaInstallBtn && (
            <button
              type="button"
              disabled={isInstallingPwa}
              onClick={() => void handlePwaInstall()}
              className="w-full py-2 px-3 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/45 text-cyan-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isInstallingPwa ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              <span>تثبيت التطبيق</span>
            </button>
          )}

          <div ref={sidebarProfileRef} className="relative">
            {profileMenuOpen && hasMultipleProfiles && (
              <div className="absolute bottom-full inset-x-0 mb-2 rounded-xl bg-[#0b1120] border border-slate-700 shadow-2xl overflow-hidden z-40">
                <div className="px-3 py-2 border-b border-slate-800 text-[10px] font-bold text-slate-400">
                  التبديل السريع بين الراوترات
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/70">
                  {profilesState.profiles.map((p) => {
                    const isSelected = p.id === profilesState.activeProfileId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleQuickSwitchProfile(p)}
                        className={`w-full px-3 py-2 text-right flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-950/60 text-cyan-300'
                            : 'text-slate-200 hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">{p.name}</div>
                          <div
                            dir="ltr"
                            className="text-[10px] font-mono text-slate-400 text-left truncate data-ltr"
                          >
                            {p.host}
                            {p.lastModel ? ` · ${p.lastModel}` : ''}
                          </div>
                        </div>
                        {isSelected && <Check size={14} className="text-cyan-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-2.5 rounded-xl bg-[#131c2e] border border-slate-700/70 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (hasMultipleProfiles) {
                    setProfileMenuOpen((prev) => !prev);
                  } else {
                    setLoginModalOpen(true);
                  }
                }}
                className="flex-1 min-w-0 text-right flex items-center gap-1.5 cursor-pointer group"
                title={hasMultipleProfiles ? 'تبديل الراوتر' : 'تسجيل الدخول وإدارة الجلسة'}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-slate-400 truncate flex items-center gap-1">
                    <span className="truncate">{activeProfile?.name || 'الراوتر الحالي'}</span>
                    {hasMultipleProfiles && (
                      <ChevronDown
                        size={12}
                        className={`text-slate-400 transition-transform shrink-0 ${
                          profileMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                  </div>
                  <div
                    dir="ltr"
                    className="font-mono font-bold text-xs text-slate-200 group-hover:text-cyan-300 truncate text-left data-ltr"
                  >
                    {routerHost}
                  </div>
                </div>
              </button>

              <Link
                to="/system"
                className="px-2 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/35 text-[10px] font-bold shrink-0 transition-colors"
              >
                إدارة
              </Link>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-dvh">
        {/* Top Sticky Header with Android Edge-to-Edge Safe Area */}
        <header className="sticky top-0 z-30 bg-[#0f172a] border-b border-slate-800/90 pt-safe">
          <div className="px-4 lg:px-6 h-14 flex items-center justify-between gap-2">
            {/* Title & Mobile Brand */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="lg:hidden w-8 h-8 rounded-lg bg-cyan-950 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                <Router size={16} />
              </div>
              <h1 className="text-sm sm:text-base font-bold text-slate-100 truncate">
                {currentPageTitle}
              </h1>
            </div>

            {/* Honest Status Pills + Optional Desktop PWA Install Button */}
            <div className="flex items-center gap-2 shrink-0">
              {showPwaInstallBtn && (
                <button
                  type="button"
                  disabled={isInstallingPwa}
                  onClick={() => void handlePwaInstall()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-cyan-950/90 hover:bg-cyan-900 border border-cyan-500/50 text-cyan-300 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isInstallingPwa ? (
                    <Loader2 size={13} className="animate-spin shrink-0" />
                  ) : (
                    <Download size={13} className="shrink-0" />
                  )}
                  <span className="hidden sm:inline">تثبيت التطبيق</span>
                  <span className="sm:hidden">تثبيت</span>
                </button>
              )}

              {showRealBattery && (
                <div
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700/70 text-[11px] font-mono font-bold text-emerald-300"
                  title="نسبة بطارية الراوتر الحقيقية"
                >
                  <Battery size={14} />
                  <span dir="ltr">{status?.batteryPercent}%</span>
                </div>
              )}

              {phase === 'DEMO' ? (
                <div className="inline-flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-950/85 border border-amber-500/50 text-amber-300 text-[11px] font-bold">
                    <FlaskConical size={13} />
                    <span>وضع تجريبي</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleExitDemo}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-500/45 text-emerald-300 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <ArrowLeftRight size={12} />
                    <span className="hidden sm:inline">الوضع الحقيقي</span>
                    <span className="sm:hidden">حقيقي</span>
                  </button>
                </div>
              ) : phase === 'AUTHENTICATED' ? (
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-500/45 text-emerald-300 text-[11px] font-bold transition-colors cursor-pointer max-w-[200px] sm:max-w-[260px]"
                >
                  <CheckCircle2 size={13} className="shrink-0" />
                  <span className="truncate">
                    متصل · {capabilities?.modelName || routerHost}
                  </span>
                </button>
              ) : phase === 'UNAUTHENTICATED' ? (
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-950/85 hover:bg-amber-900/85 border border-amber-500/55 text-amber-300 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <Lock size={13} className="shrink-0" />
                  <span>تسجيل الدخول مطلوب</span>
                </button>
              ) : phase === 'OFFLINE' ? (
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-950/85 hover:bg-rose-900/85 border border-rose-500/55 text-rose-300 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <WifiOff size={13} className="shrink-0" />
                  <span>غير متصل</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold cursor-pointer"
                >
                  <Loader2 size={13} className="animate-spin shrink-0" />
                  <span>جاري الاتصال</span>
                </button>
              )}
            </div>
          </div>

          {/* Unmistakable Demo Banner on every page when Demo is active */}
          {phase === 'DEMO' && (
            <div className="px-4 lg:px-6 py-1.5 bg-amber-950/60 border-t border-amber-500/30 flex items-center justify-between gap-2 text-[11px] text-amber-200">
              <span>
                أنت تتصفح بيانات محاكاة (Demo) لراوتر Huawei B525s-65a — لا يتم إرسال أوامر حقيقية.
              </span>
              <button
                type="button"
                onClick={handleExitDemo}
                className="font-bold text-amber-300 underline shrink-0 cursor-pointer"
              >
                الاتصال بالراوتر الحقيقي
              </button>
            </div>
          )}
        </header>

        {/* Page Content — leaves room for Mobile Bottom Nav */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-5 lg:px-6 py-4 sm:py-5 pb-24 lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< lg) with >= 44px touch targets & safe-area */}
      <nav
        aria-label="التنقل السريع"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0f172a] border-t border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {MOBILE_PRIMARY_TABS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10px] font-bold transition-colors ${
                    isActive ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
                  }`
                }
              >
                <Icon size={20} />
                <span className="truncate max-w-[64px]">{item.shortLabel}</span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            aria-label="المزيد من الصفحات"
            className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10px] font-bold transition-colors cursor-pointer ${
              drawerOpen || isDrawerRouteActive
                ? 'text-cyan-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Menu size={20} />
            <span>المزيد</span>
          </button>
        </div>
      </nav>

      {/* Mobile Slide-Over Drawer for Remaining Pages */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/70 flex justify-end animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة الصفحات الإضافية"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="w-72 max-w-[85vw] h-dvh bg-[#0f172a] border-s border-slate-800 flex flex-col pt-safe pb-safe shadow-2xl">
            <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-100">الأدوات والصفحات</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="إغلاق القائمة"
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {MOBILE_DRAWER_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-bold min-h-[44px] transition-colors ${
                        isActive
                          ? 'bg-cyan-950/90 text-cyan-300 border border-cyan-500/40'
                          : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                      }`
                    }
                  >
                    <Icon size={18} className="shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>

            {/* Mobile Drawer Footer: Router Profile Quick Switcher */}
            <div className="p-3 border-t border-slate-800 space-y-2">
              {drawerProfileMenuOpen && hasMultipleProfiles && (
                <div className="rounded-xl bg-[#0b1120] border border-slate-700 overflow-hidden">
                  <div className="px-3 py-1.5 border-b border-slate-800 text-[10px] font-bold text-slate-400">
                    اختر الراوتر
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-800/70">
                    {profilesState.profiles.map((p) => {
                      const isSelected = p.id === profilesState.activeProfileId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleQuickSwitchProfile(p)}
                          className={`w-full px-3 py-2 text-right flex items-center justify-between gap-2 text-xs cursor-pointer ${
                            isSelected ? 'bg-cyan-950/60 text-cyan-300' : 'text-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold truncate">{p.name}</div>
                            <div
                              dir="ltr"
                              className="text-[10px] font-mono text-slate-400 text-left data-ltr"
                            >
                              {p.host}
                            </div>
                          </div>
                          {isSelected && <Check size={13} className="text-cyan-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="p-2.5 rounded-xl bg-[#131c2e] border border-slate-700/70 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (hasMultipleProfiles) {
                      setDrawerProfileMenuOpen((prev) => !prev);
                    } else {
                      setDrawerOpen(false);
                      setLoginModalOpen(true);
                    }
                  }}
                  className="flex-1 min-w-0 text-right cursor-pointer"
                >
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <span className="truncate">{activeProfile?.name || 'الراوتر الحالي'}</span>
                    {hasMultipleProfiles && (
                      <ChevronDown
                        size={12}
                        className={`transition-transform shrink-0 ${
                          drawerProfileMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                  </div>
                  <div
                    dir="ltr"
                    className="font-mono font-bold text-xs text-cyan-400 truncate text-left data-ltr"
                  >
                    {routerHost}
                  </div>
                </button>
                <Link
                  to="/system"
                  onClick={() => setDrawerOpen(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-cyan-950 text-cyan-300 border border-cyan-500/35 text-[11px] font-bold shrink-0"
                >
                  إدارة
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Toast Portal & Login Modal */}
      <ToastPortal />
      <LoginModal isOpen={loginModalOpen} onClose={() => setLoginModalOpen(false)} />
    </div>
  );
}
