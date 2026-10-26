import { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Signal,
  Radio,
  Settings,
  Menu,
  X,
  PlayCircle,
  ShieldCheck,
  Mail,
  PhoneCall,
  Activity,
  Compass,
  Zap,
  Wifi,
  ExternalLink,
  Check,
} from 'lucide-react';
import { useApp } from '../App';

const NAV_ITEMS = [
  { to: '/', icon: LayoutDashboard, label: 'لوحة التحكم' },
  { to: '/signal', icon: Signal, label: 'تفاصيل الإشارة' },
  { to: '/diagnostics', icon: Activity, label: 'فحص الاتصال والسرعة' },
  { to: '/bands', icon: Radio, label: 'تثبيت الترددات' },
  { to: '/antenna', icon: Compass, label: 'توجيه الأنتينا' },
  { to: '/wifi', icon: Wifi, label: 'الواي فاي والأجهزة' },
  { to: '/automation', icon: Zap, label: 'الأتمتة والمهام' },
  { to: '/sms', icon: Mail, label: 'الرسائل SMS' },
  { to: '/ussd', icon: PhoneCall, label: 'أكواد USSD' },
  { to: '/system', icon: Settings, label: 'النظام والحساب' },
];

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 1024);
  const [showIpModal, setShowIpModal] = useState(false);
  const { host, setHost, isConnected, isDemo, setIsDemo, isLoggedIn, currentUser } = useApp();
  const [tempIp, setTempIp] = useState(host);
  const [ipError, setIpError] = useState('');
  const location = useLocation();

  // Auto-close sidebar on mobile route change
  useEffect(() => {
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  }, [location.pathname]);

  const handleSaveIp = () => {
    const trimmed = tempIp.trim();
    if (!trimmed) {
      setIpError('الرجاء إدخال عنوان IP صالح');
      return;
    }
    setHost(trimmed);
    setShowIpModal(false);
    setIpError('');
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#0b1120] text-slate-100 select-none">
      {/* Mobile Backdrop Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-30 lg:hidden transition-opacity"
        />
      )}

      {/* Change IP Modal */}
      {showIpModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-[#334155] rounded-2xl p-6 w-full max-w-sm shadow-2xl relative">
            <button
              onClick={() => setShowIpModal(false)}
              className="absolute top-4 left-4 text-gray-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              <X size={18} />
            </button>

            <h3 className="text-base font-bold text-cyan-400 mb-2 flex items-center gap-2">
              <img src="/assets/changeip.png" className="w-5 h-5 drop-shadow" alt="ip" />
              تغيير عنوان راوتر هواوي
            </h3>
            <p className="text-xs text-gray-400 mb-4">
              اختر عنوان الراوتر المباشر من العناوين الشائعة أو اكتبه يدوياً:
            </p>

            <div className="flex gap-2 mb-3">
              {['192.168.8.1', '192.168.1.1', '192.168.0.1'].map(ip => (
                <button
                  key={ip}
                  type="button"
                  onClick={() => {
                    setTempIp(ip);
                    setIpError('');
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-mono font-bold border transition-all ${
                    tempIp === ip
                      ? 'bg-cyan-600/80 border-cyan-400 text-white shadow-cyan-900/40 shadow-sm'
                      : 'bg-[#0f172a] border-[#334155] text-gray-300 hover:bg-[#1e293b]'
                  }`}
                >
                  {ip}
                </button>
              ))}
            </div>

            <div className="relative mb-3">
              <input
                type="text"
                value={tempIp}
                onChange={e => {
                  setTempIp(e.target.value);
                  setIpError('');
                }}
                className="w-full bg-[#0b1324] border border-[#334155] rounded-xl px-3.5 py-2.5 text-sm font-mono text-cyan-300 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                placeholder="192.168.8.1"
                dir="ltr"
                onKeyDown={e => e.key === 'Enter' && handleSaveIp()}
              />
            </div>

            {ipError && (
              <p className="text-xs text-rose-400 mb-3">{ipError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-700/50">
              <button
                type="button"
                onClick={() => setShowIpModal(false)}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSaveIp}
                className="px-5 py-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 rounded-xl text-xs font-bold text-white shadow-lg shadow-cyan-900/40 transition-all flex items-center gap-1.5"
              >
                <Check size={14} /> حفظ العنوان
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 right-0 z-40 ${
          sidebarOpen ? 'w-60' : 'w-0 lg:w-16'
        } bg-[#162032] border-l border-[#334155]/60 flex flex-col transition-all duration-300 shrink-0 shadow-2xl overflow-hidden`}
      >
        {/* Header Logo */}
        <div className="p-4 border-b border-[#334155]/60 flex items-center justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            <img src="/assets/icon.png" alt="Huawei" className="w-8 h-8 shrink-0 drop-shadow-md" />
            {sidebarOpen && (
              <div className="animate-fade-in overflow-hidden">
                <span className="text-base font-extrabold text-cyan-400 whitespace-nowrap block tracking-tight">
                  Huawei Manager
                </span>
                <span className="text-[10px] text-cyan-500/80 block font-mono font-bold tracking-wider">
                  REMiX_KSA v7 PC
                </span>
              </div>
            )}
          </div>
          {sidebarOpen && (
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden text-gray-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 py-4 space-y-1.5 overflow-y-auto px-2">
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all duration-200 group ${
                  isActive
                    ? 'bg-gradient-to-l from-cyan-950/90 to-cyan-900/40 text-cyan-300 border-r-4 border-cyan-400 font-extrabold shadow-md'
                    : 'text-gray-400 hover:bg-[#1e293b] hover:text-slate-200 font-medium'
                }`
              }
              title={item.label}
            >
              <item.icon
                size={20}
                className="shrink-0 transition-transform duration-200 group-hover:scale-110"
              />
              {sidebarOpen && (
                <span className="text-xs sm:text-sm whitespace-nowrap overflow-hidden text-ellipsis">
                  {item.label}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Status Indicator in Footer */}
        <div className="p-3.5 border-t border-[#334155]/60 bg-[#0e1626]">
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div
                className={`w-3 h-3 rounded-full ${
                  isConnected ? 'bg-emerald-400' : 'bg-rose-500'
                }`}
              />
              <div
                className={`absolute inset-0 rounded-full animate-ping opacity-60 ${
                  isConnected ? 'bg-emerald-400' : 'bg-rose-500'
                }`}
              />
            </div>
            {sidebarOpen && (
              <div className="text-xs min-w-0">
                <div className="text-gray-200 font-bold truncate">
                  {isDemo ? 'وضع المحاكاة (Demo)' : isConnected ? 'متصل بالراوتر' : 'غير متصل'}
                </div>
                <div className="text-cyan-400/80 font-mono text-[11px] truncate" dir="ltr">
                  {host}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header Toolbar */}
        <header className="h-16 bg-[#162032] border-b border-[#334155]/60 flex items-center justify-between px-3 sm:px-5 shrink-0 shadow-md z-10 gap-2">
          {/* Left toolbar items */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-gray-300 hover:text-white p-2 rounded-xl hover:bg-[#1e293b] transition-colors shrink-0"
              title={sidebarOpen ? 'تصغير القائمة' : 'توسيع القائمة'}
            >
              <Menu size={20} />
            </button>

            {/* IP clicker */}
            <button
              onClick={() => setShowIpModal(true)}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#0b1324] hover:bg-[#131d33] border border-cyan-800/60 rounded-xl text-xs font-mono font-bold text-cyan-300 transition-all shadow-sm hover:border-cyan-500 shrink-0"
              title="اضغط لتغيير عنوان الراوتر"
            >
              <span className="hidden sm:inline text-gray-500">http://</span>
              <span dir="ltr">{host}</span>
              <img src="/assets/changeip.png" className="w-3.5 h-3.5 opacity-80" alt="edit" />
            </button>
          </div>

          {/* Right toolbar items */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Link to Classic Web Version */}
            <a
              href="/classic.html"
              target="_blank"
              rel="noreferrer"
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/50 rounded-full text-xs font-bold text-cyan-300 transition-all shadow-sm hover:shadow-cyan-900/30"
              title="فتح النسخة الكلاسيكية المعتمدة على سكربت المتصفح 2023"
            >
              <span>📟 النسخة الكلاسيكية</span>
              <ExternalLink size={12} className="opacity-70" />
            </a>

            {/* Demo Mode Toggle */}
            <button
              onClick={() => setIsDemo(!isDemo)}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold border transition-all shadow-sm ${
                isDemo
                  ? 'bg-amber-950/70 border-amber-500/60 text-amber-300 hover:bg-amber-900/80'
                  : isConnected
                    ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300 hover:bg-emerald-900/80'
                    : 'bg-rose-950/70 border-rose-500/60 text-rose-300 hover:bg-rose-900/80'
              }`}
            >
              {isDemo ? <PlayCircle size={14} className="shrink-0" /> : <ShieldCheck size={14} className="shrink-0" />}
              <span className="hidden xs:inline">
                {isDemo
                  ? '🟢 وضع التجربة'
                  : isConnected
                    ? '📡 متصل حقيقي'
                    : '📡 غير متصل'}
              </span>
            </button>

            {/* Battery Indicator */}
            <div
              className="hidden sm:flex items-center gap-1.5 bg-[#0b1324] px-2.5 py-1.5 rounded-xl border border-slate-700/60 text-xs font-mono text-gray-300"
              title="مستوى بطارية الراوتر"
            >
              <img src="/assets/batt.png" className="w-4 h-4 drop-shadow" alt="battery" />
              <span className="text-emerald-400 font-bold" dir="ltr">95%</span>
            </div>

            {/* Antenna Status */}
            <div
              className="hidden lg:flex items-center gap-1.5 bg-[#0b1324] px-2.5 py-1.5 rounded-xl border border-slate-700/60 text-xs text-gray-300"
              title="حالة الهوائي"
            >
              <img src="/assets/ante.png" className="w-4 h-4" alt="antenna" />
              <span className="text-[11px] text-cyan-300 font-medium">هوائي داخلي</span>
            </div>

            {/* Account Indicator */}
            <NavLink
              to="/system"
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                isLoggedIn
                  ? 'bg-cyan-950/80 border-cyan-600/80 text-cyan-200 hover:bg-cyan-900'
                  : 'bg-[#0b1324] border-slate-700 text-gray-400 hover:bg-[#1e293b]'
              }`}
              title="حالة الجلسة وتسجيل الدخول"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isLoggedIn ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`}
              />
              <span className="max-w-[70px] sm:max-w-[100px] truncate">
                {isLoggedIn ? currentUser : 'زائر'}
              </span>
            </NavLink>

            {/* Light bulb indicator */}
            <div
              className="p-1.5 rounded-xl hover:bg-slate-800 cursor-pointer hidden sm:block"
              title="الوضع الداكن المخصص للشبكات مفعل"
            >
              <img src="/assets/pic_bulbon.png" className="w-5 h-5 drop-shadow" alt="night mode" />
            </div>
          </div>
        </header>

        {/* Page Content Viewport */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-6 bg-[#0b1120]">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
