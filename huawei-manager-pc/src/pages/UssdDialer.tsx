import { useState, useRef, useEffect } from 'react';
import { useApp } from '../App';
import NotificationBanner, { type NotificationType } from '../components/NotificationBanner';
import {
  PhoneCall,
  Send,
  RefreshCw,
  Smartphone,
  Check,
  Copy,
  ExternalLink,
  Clock,
} from 'lucide-react';

const USSD_PRESETS = [
  { carrier: 'STC 🇸🇦', label: 'الاستعلام عن الرصيد (*166#)', code: '*166#' },
  { carrier: 'STC 🇸🇦', label: 'شحن رصيد سوا (*155*)', code: '*155*' },
  { carrier: 'Mobily 🇸🇦', label: 'معرفة الرصيد والباقة (*1411#)', code: '*1411#' },
  { carrier: 'Mobily 🇸🇦', label: 'قائمة خدمات موبايلي (*1100#)', code: '*1100#' },
  { carrier: 'Zain 🇸🇦', label: 'الاستعلام عن الرصيد (*142#)', code: '*142#' },
  { carrier: 'Zain 🇸🇦', label: 'استهلاك البيانات زين (*405#)', code: '*405#' },
  { carrier: 'Salam 🇸🇦', label: 'استعلام رصيد سلام (*104#)', code: '*104#' },
  { carrier: 'Virgin 🇸🇦', label: 'استعلام رصيد فيرجن (*102#)', code: '*102#' },
];

export default function UssdDialer() {
  const { api, host } = useApp();
  const [ussdCode, setUssdCode] = useState('*166#');
  const [response, setResponse] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<{ code: string; response: string; time: string }[]>([]);
  const [copiedResponse, setCopiedResponse] = useState(false);

  const [notification, setNotification] = useState<{
    message: string;
    type: NotificationType;
    title?: string;
  } | null>(null);

  const isMountedRef = useRef(true);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string, type: NotificationType = 'info', title?: string, duration = 3500) => {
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

  const handleSend = async (codeToSend = ussdCode) => {
    const trimmed = codeToSend.trim();
    if (!trimmed) {
      showToast('الرجاء إدخال كود USSD أولاً', 'warning');
      return;
    }

    setLoading(true);
    setResponse('جاري إرسال الكود للشبكة وانتظار الرد...');
    showToast(`جاري إرسال الكود ${trimmed} عبر الشبكة...`, 'loading', 'طلب USSD', 0);

    try {
      const res = await api.sendUssd(trimmed);
      if (!isMountedRef.current) return;

      setResponse(res.content);
      const time = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setHistory(prev => [{ code: trimmed, response: res.content, time }, ...prev.slice(0, 9)]);
      showToast('تم استلام رد الشبكة بنجاح', 'success', 'اكتمل الطلب');
    } catch {
      if (isMountedRef.current) {
        setResponse('❌ حدث خطأ في إرسال كود الـ USSD للشبكة. تأكد من اتصال الشريحة.');
        showToast('فشل في إرسال كود الـ USSD للشبكة', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  };

  const handleKeyClick = (val: string) => {
    setUssdCode(prev => prev + val);
  };

  const handleBackspace = () => {
    setUssdCode(prev => prev.slice(0, -1));
  };

  const handleCopyResponse = () => {
    if (!response) return;
    navigator.clipboard.writeText(response);
    setCopiedResponse(true);
    showToast('تم نسخ رد الشبكة إلى الحافظة', 'info', undefined, 2000);
    setTimeout(() => {
      if (isMountedRef.current) setCopiedResponse(false);
    }, 2000);
  };

  return (
    <div className="animate-fade-in space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-cyan-400 flex items-center gap-2">
            <PhoneCall size={22} /> لوحة أوامر وأكواد USSD التفاعلية
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            تنفيذ أوامر الاستعلام عن الرصيد وشحن الشريحة والاشتراك في باقات الإنترنت مباشرة من الراوتر
          </p>
        </div>

        <a
          href={`http://${host}/html/ussd.html`}
          target="_blank"
          rel="noreferrer"
          className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-[#162032] hover:bg-[#1e293b] border border-slate-700 text-cyan-300 rounded-xl text-xs font-bold transition-colors shadow"
          title="فتح صفحة USSD الأصلية في الراوتر"
        >
          <ExternalLink size={14} /> صفحة USSD الأصلية
        </a>
      </div>

      {/* Toast Notification Banner */}
      {notification && (
        <NotificationBanner
          message={notification.message}
          type={notification.type}
          title={notification.title}
          onClose={() => setNotification(null)}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Dialpad & Presets Card */}
        <div className="cyber-card p-5 space-y-4">
          <h3 className="text-xs font-bold text-gray-400">إدخال كود USSD</h3>

          {/* Code Input */}
          <div className="flex gap-2">
            <input
              value={ussdCode}
              onChange={e => setUssdCode(e.target.value)}
              className="flex-1 bg-[#0b1324] text-cyan-400 font-mono text-xl font-black px-4 py-3 rounded-xl border border-slate-700 outline-none text-center focus:border-cyan-500"
              placeholder="*142#"
              dir="ltr"
              onKeyDown={e => e.key === 'Enter' && !loading && handleSend()}
            />
            <button
              onClick={() => handleSend()}
              disabled={loading}
              className="px-5 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-all shadow-lg shadow-cyan-900/40 flex items-center gap-1.5 active:scale-95"
            >
              {loading ? (
                <>
                  <RefreshCw className="animate-spin" size={15} />
                  <span>جاري الإرسال...</span>
                </>
              ) : (
                <>
                  <Send size={15} />
                  <span>إرسال</span>
                </>
              )}
            </button>
          </div>

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2 py-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map(k => (
              <button
                key={k}
                onClick={() => handleKeyClick(k)}
                className="py-3 bg-[#0b1324] hover:bg-[#1e293b] active:scale-95 rounded-xl text-sm font-black font-mono text-gray-200 border border-slate-700/60 transition-all shadow-xs"
              >
                {k}
              </button>
            ))}
          </div>

          <div className="flex justify-between gap-2">
            <button
              onClick={() => setUssdCode('')}
              className="flex-1 py-2.5 bg-rose-950/50 hover:bg-rose-900 border border-rose-500/30 text-rose-300 rounded-xl text-xs font-bold transition-colors"
            >
              مسح الكل
            </button>
            <button
              onClick={handleBackspace}
              className="flex-1 py-2.5 bg-[#1e293b] hover:bg-[#334155] text-gray-200 rounded-xl text-xs font-bold transition-colors"
            >
              تراجع ⌫
            </button>
          </div>

          {/* Quick Presets */}
          <div className="border-t border-slate-700/60 pt-3.5">
            <h4 className="text-[11px] font-bold text-gray-300 mb-2">أشهر الأكواد الجاهزة للشبكات السعودية:</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {USSD_PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setUssdCode(p.code);
                    handleSend(p.code);
                  }}
                  disabled={loading}
                  className="p-2.5 bg-[#0b1324] hover:bg-[#1e293b] rounded-xl border border-slate-700/60 text-right text-gray-300 transition-colors disabled:opacity-50"
                >
                  <div className="font-bold text-cyan-300 text-[11px]">{p.label}</div>
                  <div className="text-[10px] text-gray-500 font-mono mt-0.5">{p.carrier}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Response & History Card */}
        <div className="cyber-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 border-b border-slate-700/60 pb-2.5">
              <h3 className="text-xs font-bold text-gray-300 flex items-center gap-2">
                <span>رد الشبكة (Network Response)</span>
                {loading && <span className="text-cyan-400 animate-pulse text-[11px]">جاري الاتصال...</span>}
              </h3>
              {response && (
                <button
                  onClick={handleCopyResponse}
                  className="text-xs text-gray-400 hover:text-white flex items-center gap-1 transition-colors"
                  title="نسخ رد الشبكة"
                >
                  {copiedResponse ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                  <span>{copiedResponse ? 'تم النسخ' : 'نسخ'}</span>
                </button>
              )}
            </div>

            {response ? (
              <div
                className="bg-[#0b1324] rounded-2xl p-5 border border-slate-700/60 text-sm text-gray-100 leading-relaxed min-h-[160px] whitespace-pre-wrap font-sans"
                dir="auto"
              >
                {response}
              </div>
            ) : (
              <div className="bg-[#0b1324] rounded-2xl p-8 border border-slate-700/60 text-xs text-gray-500 text-center min-h-[160px] flex flex-col items-center justify-center space-y-2">
                <Smartphone size={36} className="opacity-30 mb-1" />
                <span>النتيجة ستظهر هنا فور إرسال كود الـ USSD</span>
              </div>
            )}

            {/* History */}
            {history.length > 0 && (
              <div className="mt-5 border-t border-slate-700/60 pt-3.5">
                <h4 className="text-[11px] font-bold text-gray-300 mb-2 flex items-center gap-1.5">
                  <Clock size={13} className="text-cyan-400" />
                  <span>سجل الطلبات السابقة:</span>
                </h4>
                <div className="space-y-2 max-h-[190px] overflow-y-auto">
                  {history.map((h, i) => (
                    <div
                      key={i}
                      className="bg-[#0b1324] p-3 rounded-xl border border-slate-700/50 text-xs flex items-center justify-between gap-3 group hover:border-cyan-500/50 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex justify-between text-[10px] text-gray-400 font-mono mb-1">
                          <span className="text-cyan-400 font-bold" dir="ltr">{h.code}</span>
                          <span dir="ltr">{h.time}</span>
                        </div>
                        <p className="text-gray-300 line-clamp-1 text-[11px]" dir="auto">
                          {h.response}
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setUssdCode(h.code);
                          handleSend(h.code);
                        }}
                        disabled={loading}
                        className="px-2.5 py-1 bg-[#1e293b] hover:bg-[#334155] rounded-lg text-[10px] font-bold text-cyan-300 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity"
                        title="إعادة إرسال الكود"
                      >
                        إعادة
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
