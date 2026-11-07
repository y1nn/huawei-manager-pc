import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../App';
import type { SmsMessage, SmsCount } from '../api/types';
import NotificationBanner, { type NotificationType } from '../components/NotificationBanner';
import {
  Mail,
  Send,
  Trash2,
  RefreshCw,
  Plus,
  CheckCircle2,
  MessageSquare,
  ExternalLink,
  X,
  ChevronRight,
  Inbox,
  Lock,
  ShieldCheck,
} from 'lucide-react';

export default function SmsManager() {
  const { api, host, isDemo, isLoggedIn } = useApp();
  const [messages, setMessages] = useState<SmsMessage[]>([]);
  const [count, setCount] = useState<SmsCount | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<SmsMessage | null>(null);
  const [loading, setLoading] = useState(false);
  const [showCompose, setShowCompose] = useState(false);
  const [toPhone, setToPhone] = useState('');
  const [textContent, setTextContent] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Deletion modal state
  const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Mobile view toggle (list vs message detail)
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');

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

  const fetchSms = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch SMS count first (lightweight GET that warms up/refreshes the session token)
      const counts = await api.getSmsCount();
      if (!isMountedRef.current) return;
      setCount(counts);

      // 2. Fetch SMS message list sequentially
      let list = await api.getSmsList(1, 20);
      if (!isMountedRef.current) return;

      // Smart Resilience: If count > 0 but list is empty (e.g. token refreshed mid-flight), retry once
      if (counts.localInbox > 0 && list.length === 0) {
        await new Promise(r => setTimeout(r, 350));
        list = await api.getSmsList(1, 20);
        if (!isMountedRef.current) return;
      }

      setMessages(list);

      if (list.length > 0) {
        setSelectedMsg(prev => {
          if (!prev) return list[0];
          const found = list.find(m => m.index === prev.index);
          return found || list[0];
        });
      } else {
        setSelectedMsg(null);
      }
    } catch {
      if (isMountedRef.current) {
        showToast('تعذر جلب الرسائل من راوتر هواوي', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [api]);

  useEffect(() => {
    fetchSms();
  }, [fetchSms, isDemo]);

  // Character limit calculations: Arabic = 70 chars per SMS, GSM = 160 chars
  const isArabic = /[\u0600-\u06FF]/.test(textContent);
  const maxPerPart = isArabic ? 70 : 160;
  const partsCount = Math.max(1, Math.ceil(textContent.length / maxPerPart));

  const handleSend = async () => {
    const trimmedPhone = toPhone.trim();
    const trimmedContent = textContent.trim();
    if (!trimmedPhone || !trimmedContent) {
      showToast('الرجاء إدخال رقم الهاتف ونص الرسالة', 'warning', 'بيانات ناقصة');
      return;
    }

    setIsSending(true);
    showToast('جاري إرسال الرسالة عبر شريحة الراوتر...', 'loading', 'إرسال SMS', 0);

    try {
      const success = await api.sendSms(trimmedPhone, trimmedContent);
      if (!isMountedRef.current) return;

      if (success) {
        showToast(`تم إرسال الرسالة بنجاح إلى ${trimmedPhone}`, 'success', 'تم الإرسال');
        setShowCompose(false);
        setTextContent('');
        setToPhone('');
        fetchSms();
      } else {
        showToast('فشل إرسال الرسالة. تأكد من توفر رصيد أو صلاحيات المسؤول.', 'error');
      }
    } catch {
      if (isMountedRef.current) {
        showToast('خطأ في الاتصال بالراوتر أثناء محاولة إرسال الرسالة', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsSending(false);
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteCandidate) return;
    setIsDeleting(true);

    try {
      await api.deleteSms(deleteCandidate);
      if (!isMountedRef.current) return;

      showToast('تم حذف الرسالة بنجاح من صندوق الوارد', 'success');
      setMessages(prev => prev.filter(m => m.index !== deleteCandidate));
      if (selectedMsg?.index === deleteCandidate) {
        setSelectedMsg(null);
        setMobileView('list');
      }
      setDeleteCandidate(null);
    } catch {
      if (isMountedRef.current) {
        showToast('حدث خطأ أثناء محاولة حذف الرسالة', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsDeleting(false);
      }
    }
  };

  return (
    <div className="animate-fade-in space-y-5 max-w-6xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-cyan-400 flex items-center gap-2">
            <Mail size={22} /> صندوق الرسائل القصيرة (SMS Manager)
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            إدارة وقراءة رسائل الشريحة وتنبيهات الباقات من STC و Mobily و Zain
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`http://${host}/html/smsinbox.html`}
            target="_blank"
            rel="noreferrer"
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-[#162032] hover:bg-[#1e293b] border border-slate-700 text-cyan-300 rounded-xl text-xs font-bold transition-colors shadow"
            title="فتح صفحة رسائل الراوتر الأصلية"
          >
            <ExternalLink size={14} /> صفحة رسائل الراوتر
          </a>

          <button
            onClick={() => setShowCompose(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-cyan-900/40 transition-all active:scale-95"
          >
            <Plus size={16} /> رسالة جديدة
          </button>

          <button
            onClick={fetchSms}
            disabled={loading}
            className="p-2 bg-[#162032] hover:bg-[#1e293b] border border-slate-700 rounded-xl text-cyan-300 transition-colors disabled:opacity-50"
            title="تحديث قائمة الرسائل"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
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

      {/* Delete Confirmation Modal */}
      {deleteCandidate && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] border border-[#334155] rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <div className="w-12 h-12 bg-rose-950/80 border border-rose-500/50 rounded-xl flex items-center justify-center mx-auto mb-3 text-rose-400">
              <Trash2 size={22} />
            </div>
            <h3 className="text-base font-bold text-gray-100 text-center mb-2">
              تأكيد حذف الرسالة
            </h3>
            <p className="text-xs text-gray-300 text-center mb-5 leading-relaxed">
              هل أنت متأكد من حذف هذه الرسالة نهائياً من ذاكرة الشريحة/الراوتر؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                disabled={isDeleting}
                className="flex-1 py-2.5 bg-[#1e293b] hover:bg-[#334155] rounded-xl text-xs font-bold text-gray-300 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex-1 py-2.5 bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-all shadow flex items-center justify-center gap-1.5"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>جاري الحذف...</span>
                  </>
                ) : (
                  <span>حذف الرسالة</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Login Required Notice for Protected Router SMS */}
      {!isDemo && !isLoggedIn && (
        <div className="bg-gradient-to-r from-amber-950/90 to-amber-900/60 border border-amber-500/60 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xl animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Lock size={20} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-amber-200">صندوق الرسائل محمي ويتطلب تسجيل الدخول</h4>
              <p className="text-xs text-amber-300/80 mt-0.5">
                تتطلب راوترات هواوي تسجيل الدخول المسبق لعرض وقراءة الرسائل النصية ({count?.localInbox || 0} رسالة) وحماية الخصوصية.
              </p>
            </div>
          </div>
          <Link
            to="/system"
            className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs transition-all shadow-lg shrink-0 flex items-center gap-1.5"
          >
            <ShieldCheck size={16} /> تسجيل الدخول الآن
          </Link>
        </div>
      )}

      {/* SMS Count Stats */}
      {count && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="cyber-card p-3.5 flex justify-between items-center">
            <span className="text-gray-400">غير مقروءة:</span>
            <span className="font-mono font-black text-amber-400 bg-amber-950/80 px-2 py-0.5 rounded-lg border border-amber-800" dir="ltr">
              {count.localUnread}
            </span>
          </div>
          <div className="cyber-card p-3.5 flex justify-between items-center">
            <span className="text-gray-400">صندوق الوارد:</span>
            <span className="font-mono font-black text-cyan-400" dir="ltr">{count.localInbox}</span>
          </div>
          <div className="cyber-card p-3.5 flex justify-between items-center">
            <span className="text-gray-400">سعة التخزين:</span>
            <span className="font-mono text-gray-300 font-bold" dir="ltr">{count.localInbox} / {count.localMax}</span>
          </div>
          <div className="cyber-card p-3.5 flex justify-between items-center">
            <span className="text-gray-400">رسائل الشريحة (SIM):</span>
            <span className="font-mono text-gray-300 font-bold" dir="ltr">{count.simInbox} / {count.simMax}</span>
          </div>
        </div>
      )}

      {/* Messages Layout (Inbox List + Message Viewer) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 h-[580px]">
        {/* Inbox List */}
        <div
          className={`cyber-card flex flex-col overflow-hidden shadow-xl ${
            mobileView === 'detail' ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3.5 border-b border-slate-700/60 bg-[#0e1626] flex items-center justify-between">
            <span className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
              <Inbox size={15} className="text-cyan-400" />
              <span>صندوق الوارد ({messages.length})</span>
            </span>
            {loading && <RefreshCw size={13} className="animate-spin text-cyan-400" />}
          </div>

          <div className="divide-y divide-slate-800 flex-1 overflow-y-auto">
            {messages.map(msg => {
              const isSelected = selectedMsg?.index === msg.index;
              return (
                <div
                  key={msg.index}
                  onClick={() => {
                    setSelectedMsg(msg);
                    setMobileView('detail');
                  }}
                  className={`p-3.5 cursor-pointer transition-colors relative ${
                    isSelected
                      ? 'bg-cyan-950/70 border-r-4 border-cyan-400'
                      : 'hover:bg-[#1e293b]/50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs text-cyan-300 font-mono" dir="ltr">
                      {msg.phone || 'مرسل غير معروف'}
                    </span>
                    <span className="text-[10px] text-gray-500 font-mono" dir="ltr">
                      {msg.date.split(' ')[0]}
                    </span>
                  </div>
                  <p className="text-xs text-gray-300 line-clamp-2 leading-relaxed" dir="auto">
                    {msg.content}
                  </p>
                </div>
              );
            })}

            {messages.length === 0 && !loading && (
              <div className="p-8 text-center text-xs text-gray-400 flex flex-col items-center justify-center space-y-3">
                <Inbox size={36} className="opacity-30 text-cyan-400" />
                {!isLoggedIn && !isDemo ? (
                  <>
                    <span className="font-bold text-amber-300">يجب تسجيل الدخول لقراءة الرسائل</span>
                    <p className="text-[11px] text-gray-500 leading-relaxed max-w-[200px]">
                      تتطلب راوترات هواوي تسجيل الدخول المسبق لحماية خصوصية الرسائل النصية.
                    </p>
                    <Link
                      to="/system"
                      className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-bold rounded-xl text-xs shadow hover:from-amber-400 transition-all flex items-center gap-1.5 mt-1"
                    >
                      <Lock size={13} /> تسجيل الدخول
                    </Link>
                  </>
                ) : count && count.localInbox > 0 ? (
                  <div className="flex flex-col items-center gap-2">
                    <span className="font-bold text-cyan-300">
                      يوجد {count.localInbox} رسالة في ذاكرة الراوتر
                    </span>
                    <p className="text-[11px] text-gray-400 max-w-[220px] leading-relaxed">
                      انقر لتحديث المزامنة وجلب الرسائل مباشرة:
                    </p>
                    <button
                      onClick={fetchSms}
                      className="px-4 py-2 bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/50 text-cyan-200 rounded-xl font-bold flex items-center gap-1.5 transition-all text-xs active:scale-95 shadow cursor-pointer"
                    >
                      <RefreshCw size={14} /> إعادة تحميل الرسائل
                    </button>
                  </div>
                ) : (
                  <span>لا توجد رسائل في صندوق الوارد</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Selected Message Viewer */}
        <div
          className={`md:col-span-2 cyber-card p-5 sm:p-6 flex flex-col justify-between ${
            mobileView === 'list' ? 'hidden md:flex' : 'flex'
          }`}
        >
          {selectedMsg ? (
            <div className="flex flex-col h-full justify-between">
              <div>
                {/* Mobile Back Button */}
                <div className="md:hidden mb-3">
                  <button
                    onClick={() => setMobileView('list')}
                    className="flex items-center gap-1 text-xs text-cyan-300 font-bold bg-[#0b1324] px-3 py-1.5 rounded-lg border border-slate-700"
                  >
                    <ChevronRight size={14} /> العودة لقائمة الرسائل
                  </button>
                </div>

                <div className="flex items-center justify-between border-b border-slate-700/60 pb-4 mb-4">
                  <div>
                    <div className="text-base font-black text-cyan-400 font-mono mb-1" dir="ltr">
                      {selectedMsg.phone}
                    </div>
                    <div className="text-xs text-gray-400 font-mono" dir="ltr">
                      {selectedMsg.date}
                    </div>
                  </div>

                  <button
                    onClick={() => setDeleteCandidate(selectedMsg.index)}
                    className="p-2.5 bg-rose-950/60 hover:bg-rose-900 border border-rose-500/40 text-rose-300 rounded-xl transition-colors shadow-sm"
                    title="حذف هذه الرسالة"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <div
                  className="bg-[#0b1324] rounded-2xl p-5 border border-slate-700/60 text-sm text-gray-100 leading-relaxed whitespace-pre-wrap font-sans max-h-[340px] overflow-y-auto"
                  dir="auto"
                >
                  {selectedMsg.content}
                </div>
              </div>

              <div className="mt-4 pt-3.5 border-t border-slate-700/60 flex justify-between items-center text-xs text-gray-500">
                <span dir="ltr">معرف الرسالة: #{selectedMsg.index}</span>
                <span className="text-emerald-400 font-medium flex items-center gap-1.5">
                  <CheckCircle2 size={14} /> تم الاستلام عبر شبكة الاتصال
                </span>
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-gray-500 space-y-3">
              <MessageSquare size={42} className="opacity-30 text-cyan-400" />
              <p className="text-xs">
                {!isLoggedIn && !isDemo
                  ? 'سجّل الدخول إلى الراوتر لتتمكن من قراءة الرسائل الواردة'
                  : 'اختر رسالة من القائمة لعرض كامل تفاصيلها'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Compose SMS Modal */}
      {showCompose && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-[#162032] rounded-2xl p-6 border border-[#334155] max-w-md w-full shadow-2xl relative">
            <button
              onClick={() => setShowCompose(false)}
              className="absolute top-4 left-4 text-gray-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              <X size={18} />
            </button>

            <h3 className="text-sm font-bold text-cyan-400 mb-4 flex items-center gap-2">
              <Send size={16} /> إرسال رسالة SMS جديدة من الشريحة
            </h3>

            <div className="space-y-4 text-xs mb-5">
              <div>
                <label className="text-gray-300 block mb-1.5 font-bold">
                  رقم الهاتف أو كود الخدمة (مثال: 900 أو 1100 أو رقم جوال)
                </label>
                <input
                  value={toPhone}
                  onChange={e => setToPhone(e.target.value)}
                  className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-gray-100 outline-none focus:border-cyan-500 font-mono font-bold"
                  placeholder="900 / 1100 / 959"
                  dir="ltr"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-gray-300 font-bold">نص الرسالة</label>
                  <span className="text-[11px] text-gray-400 font-mono" dir="ltr">
                    {textContent.length} حرف ({partsCount} {partsCount === 1 ? 'رسالة' : 'رسائل'})
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={textContent}
                  onChange={e => setTextContent(e.target.value)}
                  className="w-full bg-[#0b1324] border border-slate-700 rounded-xl p-3.5 text-xs text-gray-100 outline-none focus:border-cyan-500 leading-relaxed resize-none"
                  placeholder="اكتب نص الرسالة هنا..."
                  dir="auto"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-700/60">
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="px-4 py-2.5 bg-[#1e293b] rounded-xl text-xs font-bold text-gray-300 hover:bg-[#334155] transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={isSending}
                className="px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 disabled:opacity-50 rounded-xl text-xs font-bold text-white shadow-lg shadow-cyan-900/40 transition-all flex items-center gap-1.5"
              >
                {isSending ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>جاري الإرسال...</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>إرسال الرسالة</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
