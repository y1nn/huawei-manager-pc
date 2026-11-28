import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Delete,
  Hash,
  History,
  Loader2,
  PhoneCall,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate';
import { getActiveRouterClient, toast } from '../core/state/appStore';
import { safeCopyText } from '../utils/safeCopy';

interface UssdPreset {
  id: string;
  operator: string;
  label: string;
  code: string;
  isTemplate: boolean; // True for incomplete recharge codes like *133* — NEVER auto-send!
  hint?: string;
}

interface UssdHistoryEntry {
  id: string;
  code: string;
  ok: boolean;
  response: string;
  time: string;
}

const USSD_PRESETS: UssdPreset[] = [
  // Asiacell Iraq
  {
    id: 'asia_bal',
    operator: 'آسيا سيل',
    label: 'معرفة الرصيد',
    code: '*133#',
    isTemplate: false,
  },
  {
    id: 'asia_offers',
    operator: 'آسيا سيل',
    label: 'باقات الإنترنت',
    code: '*299#',
    isTemplate: false,
  },
  {
    id: 'asia_num',
    operator: 'آسيا سيل',
    label: 'معرفة رقم الشريحة',
    code: '*333#',
    isTemplate: false,
  },
  {
    id: 'asia_recharge',
    operator: 'آسيا سيل',
    label: 'تعبئة رصيد (قالب)',
    code: '*133*',
    isTemplate: true,
    hint: 'أدخل رقم كارت التعبئة ثم أضف #',
  },

  // Zain Iraq
  {
    id: 'zain_bal',
    operator: 'زين العراق',
    label: 'معرفة الرصيد',
    code: '*100#',
    isTemplate: false,
  },
  {
    id: 'zain_offers',
    operator: 'زين العراق',
    label: 'عروض وباقات زين',
    code: '*107#',
    isTemplate: false,
  },
  {
    id: 'zain_recharge',
    operator: 'زين العراق',
    label: 'تعبئة رصيد (قالب)',
    code: '*101*',
    isTemplate: true,
    hint: 'أدخل رقم الكارت ثم #',
  },

  // Korek Telecom
  {
    id: 'korek_bal',
    operator: 'كورك',
    label: 'معرفة الرصيد',
    code: '*211#',
    isTemplate: false,
  },
  {
    id: 'korek_num',
    operator: 'كورك',
    label: 'معرفة الرقم',
    code: '*215#',
    isTemplate: false,
  },
  {
    id: 'korek_recharge',
    operator: 'كورك',
    label: 'تعبئة رصيد (قالب)',
    code: '*221*',
    isTemplate: true,
    hint: 'أدخل رقم الكارت ثم #',
  },

  // General
  {
    id: 'gen_recharge',
    operator: 'عام',
    label: 'قالب شحن عام',
    code: '*155*',
    isTemplate: true,
    hint: 'أكمل الرمز ثم #',
  },
];

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export default function UssdDialer() {
  const [code, setCode] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    code: string;
    message: string;
  } | null>(null);
  const [history, setHistory] = useState<UssdHistoryEntry[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const executeUssd = async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      toast.warning('أدخل كود USSD أولاً');
      inputRef.current?.focus();
      return;
    }

    if (trimmed.endsWith('*')) {
      toast.warning(
        'الكود غير مكتمل',
        'يرجى إكمال أرقام بطاقة التعبئة وإنهاء الكود بعلامة # قبل الإرسال.'
      );
      inputRef.current?.focus();
      return;
    }

    if (isSending) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsSending(true);
    setLastResult(null);

    try {
      const res = await getActiveRouterClient().sendUssd(trimmed, controller.signal);
      if (controller.signal.aborted) return;

      const timeStr = new Date().toLocaleTimeString('ar-IQ', { hour12: false });

      if (res.ok) {
        const text = res.response || 'تم تنفيذ الطلب بدون نص مرفق من الشبكة.';
        setLastResult({ ok: true, code: trimmed, message: text });
        setHistory((prev) =>
          [
            {
              id: `ussd_${Date.now()}`,
              code: trimmed,
              ok: true,
              response: text,
              time: timeStr,
            },
            ...prev,
          ].slice(0, 20)
        );
        toast.success('تم استلام استجابة USSD', trimmed);
      } else {
        const errText = res.error || 'تعذر تنفيذ كود USSD على الشبكة';
        setLastResult({ ok: false, code: trimmed, message: errText });
        setHistory((prev) =>
          [
            {
              id: `ussd_${Date.now()}`,
              code: trimmed,
              ok: false,
              response: errText,
              time: timeStr,
            },
            ...prev,
          ].slice(0, 20)
        );
        toast.error('فشل تنفيذ كود USSD', errText);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsSending(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setIsSending(false);
    toast.info('تم إلغاء طلب USSD');
  };

  const handlePresetClick = (preset: UssdPreset) => {
    setCode(preset.code);
    if (preset.isTemplate) {
      // NEVER auto-send incomplete recharge templates!
      toast.info(
        `تم تجهيز قالب ${preset.operator}`,
        preset.hint || 'أكمل إدخال الرقم ثم أضف # واضغط إرسال'
      );
      requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          const len = preset.code.length;
          inputRef.current.setSelectionRange(len, len);
        }
      });
      return;
    }

    void executeUssd(preset.code);
  };

  const handleKeyPress = (key: string) => {
    if (isSending) return;
    setCode((prev) => prev + key);
    inputRef.current?.focus();
  };

  const handleBackspace = () => {
    if (isSending) return;
    setCode((prev) => prev.slice(0, -1));
    inputRef.current?.focus();
  };

  const handleCopyResponse = async (text: string) => {
    const ok = await safeCopyText(text);
    if (ok) {
      toast.success('تم نسخ الرد إلى الحافظة');
    } else {
      toast.error('تعذر النسخ إلى الحافظة');
    }
  };

  return (
    <AuthGate requireAuth={true} title="أكواد USSD والرصيد">
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Hash className="text-cyan-400" size={22} />
            <span>أكواد USSD والاستعلام عن الرصيد</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            تنفيذ أكواد الرصيد والباقات مباشرة عبر شريحة الراوتر — قوالب التعبئة تجهز الحقل فقط دون إرسال تلقائي
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Dialer & Keypad */}
          <div className="lg:col-span-5 bg-slate-900/85 border border-slate-800 rounded-2xl p-5 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeUssd(code);
              }}
              className="space-y-3"
            >
              <label className="text-xs font-bold text-slate-300 block">
                أدخل كود USSD (مثال: *133#)
              </label>

              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={code}
                  disabled={isSending}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="*133#"
                  dir="ltr"
                  className="flex-1 bg-slate-950 border border-slate-700 focus:border-cyan-500 rounded-xl px-4 py-3 text-lg font-mono font-black text-cyan-300 text-center outline-none tracking-wider"
                />
                {code && !isSending && (
                  <button
                    type="button"
                    onClick={() => setCode('')}
                    className="px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
                    title="مسح الكل"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              {/* Numeric Keypad */}
              <div
                className="grid grid-cols-3 gap-2 pt-1"
                dir="ltr"
                style={{ direction: 'ltr' }}
              >
                {KEYPAD_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={isSending}
                    onClick={() => handleKeyPress(key)}
                    className="py-3 rounded-xl bg-slate-950/80 hover:bg-slate-800 active:scale-95 border border-slate-800 text-base font-mono font-black text-slate-100 transition-all disabled:opacity-40"
                  >
                    {key}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSending || !code}
                  onClick={handleBackspace}
                  className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Delete size={15} />
                  <span>حذف</span>
                </button>

                {isSending ? (
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="col-span-2 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <Loader2 size={15} className="animate-spin" />
                    <span>إلغاء الانتظار</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!code.trim()}
                    className="col-span-2 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <PhoneCall size={15} />
                    <span>إرسال الكود</span>
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Right Column: Response + Quick Presets + History */}
          <div className="lg:col-span-7 space-y-5">
            {/* Active Response Box */}
            <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-white flex items-center gap-2">
                  <Send size={15} className="text-cyan-400" />
                  <span>استجابة الشبكة</span>
                </h2>
                {lastResult?.message && (
                  <button
                    type="button"
                    onClick={() => void handleCopyResponse(lastResult.message)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Copy size={12} />
                    <span>نسخ</span>
                  </button>
                )}
              </div>

              {isSending ? (
                <div className="bg-slate-950/70 border border-cyan-500/30 rounded-xl p-6 flex items-center justify-center gap-3 text-xs text-cyan-300">
                  <Loader2 size={18} className="animate-spin" />
                  <span>جاري إرسال الكود وانتظار رد مزود الخدمة...</span>
                </div>
              ) : lastResult ? (
                <div
                  className={`rounded-xl p-4 border space-y-2 ${
                    lastResult.ok
                      ? 'bg-emerald-950/35 border-emerald-500/35'
                      : 'bg-rose-950/45 border-rose-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`font-bold flex items-center gap-1.5 ${
                        lastResult.ok ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {lastResult.ok ? (
                        <CheckCircle2 size={15} />
                      ) : (
                        <AlertTriangle size={15} />
                      )}
                      <span>{lastResult.ok ? 'نجح التنفيذ' : 'فشل التنفيذ'}</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 data-ltr">
                      {lastResult.code}
                    </span>
                  </div>
                  <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                    {lastResult.message}
                  </p>
                </div>
              ) : (
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-5 text-center text-xs text-slate-500">
                  أرسل كود USSD أو اختر من الاختصارات الجاهزة لعرض رد الشبكة هنا.
                </div>
              )}
            </div>

            {/* Quick Presets */}
            <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-white flex items-center gap-2">
                  <Sparkles size={15} className="text-amber-400" />
                  <span>اختصارات الشبكات السريعة</span>
                </h2>
                <span className="text-[10px] text-slate-500">
                  أكواد # ترسل مباشرة • القوالب تملأ الحقل فقط
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {USSD_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isSending}
                    onClick={() => handlePresetClick(preset)}
                    className={`p-3 rounded-xl border text-right transition-colors disabled:opacity-50 flex items-center justify-between gap-2 ${
                      preset.isTemplate
                        ? 'bg-amber-950/20 border-amber-500/30 hover:border-amber-400/60'
                        : 'bg-slate-950/70 border-slate-800 hover:border-cyan-500/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-slate-400 block">
                        {preset.operator}
                      </span>
                      <span className="text-xs font-bold text-slate-100 block truncate">
                        {preset.label}
                      </span>
                    </div>
                    <div className="text-left shrink-0">
                      <span
                        className={`text-xs font-mono font-black data-ltr block ${
                          preset.isTemplate ? 'text-amber-300' : 'text-cyan-300'
                        }`}
                      >
                        {preset.code}
                      </span>
                      <span className="text-[9px] text-slate-500 block">
                        {preset.isTemplate ? 'تعبئة الحقل' : 'إرسال فوري'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Recent Session History */}
            {history.length > 0 && (
              <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-white flex items-center gap-2">
                    <History size={15} className="text-slate-400" />
                    <span>سجل هذه الجلسة ({history.length})</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setHistory([])}
                    className="text-[11px] text-slate-400 hover:text-rose-400 flex items-center gap-1 font-bold"
                  >
                    <Trash2 size={12} />
                    <span>مسح السجل</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        item.ok
                          ? 'bg-slate-950/70 border-slate-800'
                          : 'bg-rose-950/25 border-rose-500/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-cyan-300 data-ltr">
                          {item.code}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-slate-500 data-ltr">{item.time}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyResponse(item.response)}
                            className="text-slate-400 hover:text-white"
                            title="نسخ الرد"
                          >
                            <Copy size={12} />
                          </button>
                        </div>
                      </div>
                      <p className="text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                        {item.response}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AuthGate>
  );
}
