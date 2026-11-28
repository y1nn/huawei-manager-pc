import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { SmsBoxType, SmsCount, SmsMessage } from '../api/types';
import { AuthGate } from '../components/AuthGate';
import {
  getActiveRouterClient,
  toast,
  useConnection,
} from '../core/state/appStore';
import { isRouterError } from '../core/transport/RouterTransport';
import { safeCopyText } from '../utils/safeCopy';

const PAGE_SIZE = 20;

export default function SmsManager() {
  const connection = useConnection();
  const isReady = connection.mode === 'demo' || connection.phase === 'AUTHENTICATED';

  const [boxType, setBoxType] = useState<SmsBoxType>(1);
  const [page, setPage] = useState(1);

  const [smsCount, setSmsCount] = useState<SmsCount | null>(null);
  const [messages, setMessages] = useState<SmsMessage[]>([]);
  const [selectedMsg, setSelectedMsg] = useState<SmsMessage | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Compose state
  const [showCompose, setShowCompose] = useState(false);
  const [composePhone, setComposePhone] = useState('');
  const [composeContent, setComposeContent] = useState('');
  const [sending, setSending] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const loadSms = useCallback(
    async (targetBox: SmsBoxType, targetPage: number) => {
      if (!isReady) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const client = getActiveRouterClient();
        const [countRes, listRes] = await Promise.all([
          client.getSmsCount(controller.signal).catch((err) => {
            if (isRouterError(err) && (err.code === 'UNSUPPORTED' || err.code === 'HILINK_ERROR')) {
              return null;
            }
            throw err;
          }),
          client.getSmsList(targetBox, targetPage, PAGE_SIZE, controller.signal),
        ]);

        if (controller.signal.aborted) return;

        setSmsCount(countRes);
        setMessages(listRes);
        setSelectedMsg((prev) => {
          if (!prev) return listRes[0] ?? null;
          return listRes.find((m) => m.index === prev.index) ?? listRes[0] ?? null;
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = isRouterError(err)
          ? err.message
          : 'تعذر جلب الرسائل القصيرة من الراوتر';
        setError(msg);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [isReady]
  );

  useEffect(() => {
    if (!isReady) return;
    const timer = setTimeout(() => {
      void loadSms(boxType, page);
    }, 0);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [isReady, boxType, page, connection.mode, connection.routerHost, loadSms]);

  const handleBoxSwitch = (nextBox: SmsBoxType) => {
    if (nextBox === boxType) return;
    setBoxType(nextBox);
    setPage(1);
    setSelectedMsg(null);
  };

  const handleSelectMessage = async (msg: SmsMessage) => {
    setSelectedMsg(msg);
    if (boxType === 1 && msg.status === 0) {
      const res = await getActiveRouterClient().markSmsRead(msg.index);
      if (res.ok) {
        setMessages((prev) =>
          prev.map((m) => (m.index === msg.index ? { ...m, status: 1 } : m))
        );
        setSelectedMsg((prev) => (prev && prev.index === msg.index ? { ...prev, status: 1 } : prev));
        setSmsCount((prev) =>
          prev ? { ...prev, localUnread: Math.max(0, prev.localUnread - 1) } : prev
        );
      }
    }
  };

  const handleDeleteSms = async (msg: SmsMessage) => {
    if (deletingId) return;
    setDeletingId(msg.index);
    try {
      const res = await getActiveRouterClient().deleteSms(msg.index);
      if (res.ok) {
        toast.success('تم حذف الرسالة');
        setMessages((prev) => {
          const remaining = prev.filter((m) => m.index !== msg.index);
          setSelectedMsg((curr) =>
            curr?.index === msg.index ? (remaining[0] ?? null) : curr
          );
          return remaining;
        });
        // Refresh count silently in background
        getActiveRouterClient()
          .getSmsCount()
          .then((c) => setSmsCount(c))
          .catch(() => {});
      } else {
        toast.error('فشل حذف الرسالة', res.error || 'رفض الراوتر حذف الرسالة');
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;

    const cleanPhone = composePhone.replace(/[^\d+]/g, '').trim();
    const trimmedContent = composeContent.trim();

    if (!cleanPhone || cleanPhone.length < 3) {
      toast.error('رقم هاتف غير صالح', 'يرجى إدخال رقم المستلم بشكل صحيح');
      return;
    }
    if (!trimmedContent) {
      toast.error('نص الرسالة فارغ', 'يرجى كتابة محتوى الرسالة قبل الإرسال');
      return;
    }

    setSending(true);
    try {
      const res = await getActiveRouterClient().sendSms(cleanPhone, trimmedContent);
      if (res.ok) {
        toast.success('تم إرسال الرسالة بنجاح', `إلى: ${cleanPhone}`);
        setComposePhone('');
        setComposeContent('');
        setShowCompose(false);
        if (boxType === 2) {
          void loadSms(2, 1);
          setPage(1);
        } else {
          setBoxType(2);
          setPage(1);
        }
      } else {
        toast.error('فشل إرسال الرسالة', res.error || 'تعذر إرسال الرسالة عبر الشريحة');
      }
    } finally {
      setSending(false);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    const ok = await safeCopyText(text);
    if (ok) {
      toast.success(`تم نسخ ${label}`);
    } else {
      toast.error('تعذر النسخ إلى الحافظة');
    }
  };

  const totalInCurrentBox = useMemo(() => {
    if (!smsCount) return messages.length;
    return boxType === 1
      ? smsCount.localInbox + smsCount.simInbox
      : smsCount.localOutbox + smsCount.simOutbox;
  }, [smsCount, boxType, messages.length]);

  const totalPages = Math.max(1, Math.ceil(totalInCurrentBox / PAGE_SIZE));
  const hasNextPage = page < totalPages || messages.length === PAGE_SIZE;

  const isUnicode = Array.from(composeContent).some((ch) => ch.charCodeAt(0) > 127);
  const segmentLimit = isUnicode ? 70 : 160;
  const segmentCount = Math.max(1, Math.ceil(composeContent.length / segmentLimit));

  const unreadTotal = (smsCount?.localUnread ?? 0) + (smsCount?.simUnread ?? 0);

  return (
    <AuthGate requireAuth={true} title="إدارة الرسائل القصيرة">
      <div className="space-y-5 flex flex-col animate-fade-in">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black text-white flex items-center gap-2.5">
              <MessageSquare className="text-cyan-400" size={22} />
              <span>الرسائل القصيرة (SMS)</span>
              {unreadTotal > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 data-ltr">
                  {unreadTotal} غير مقروءة
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              قراءة وإرسال وحذف رسائل شريحة الراوتر مباشرة
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCompose((prev) => !prev)}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              {showCompose ? <X size={14} /> : <Plus size={14} />}
              <span>{showCompose ? 'إغلاق الإنشاء' : 'رسالة جديدة'}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadSms(boxType, page)}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        {/* Compose SMS Form */}
        {showCompose && (
          <form
            onSubmit={handleSendSms}
            className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Send size={15} className="text-cyan-400" />
                <span>إرسال رسالة قصيرة جديدة</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-1">
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  رقم المستلم
                </label>
                <input
                  type="tel"
                  value={composePhone}
                  disabled={sending}
                  onChange={(e) => setComposePhone(e.target.value)}
                  placeholder="مثال: 07701234567 أو 218"
                  dir="ltr"
                  className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-300">نص الرسالة</label>
                  <span className="text-[11px] text-slate-500 data-ltr">
                    {composeContent.length} / {segmentLimit} ({segmentCount} رسالة)
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={composeContent}
                  disabled={sending}
                  onChange={(e) => setComposeContent(e.target.value)}
                  placeholder="اكتب نص الرسالة هنا..."
                  className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none resize-y"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => setShowCompose(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={sending || !composePhone.trim() || !composeContent.trim()}
                className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2"
              >
                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>{sending ? 'جاري الإرسال...' : 'إرسال الرسالة'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Folder Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1">
            <button
              type="button"
              onClick={() => handleBoxSwitch(1)}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
                boxType === 1
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Inbox size={14} />
              <span>الوارد</span>
              {smsCount && (
                <span className="px-1.5 py-0.5 rounded bg-black/25 text-[10px] data-ltr">
                  {smsCount.localInbox + smsCount.simInbox}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleBoxSwitch(2)}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
                boxType === 2
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Send size={14} />
              <span>المرسل</span>
              {smsCount && (
                <span className="px-1.5 py-0.5 rounded bg-black/25 text-[10px] data-ltr">
                  {smsCount.localOutbox + smsCount.simOutbox}
                </span>
              )}
            </button>
          </div>

          {smsCount && (
            <span className="text-[11px] text-slate-500">
              السعة المستخدمة: {smsCount.localInbox + smsCount.localOutbox} / {smsCount.localMax}
            </span>
          )}
        </div>

        {/* Error Banner */}
        {error && (
          <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadSms(boxType, page)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold shrink-0"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Responsive Master-Detail Container */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[420px] flex-1">
          {/* Messages List */}
          <div className="lg:col-span-5 bg-slate-900/85 border border-slate-800 rounded-2xl flex flex-col overflow-hidden min-h-[420px]">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs font-bold text-slate-300">
              <span>{boxType === 1 ? 'صندوق الوارد' : 'الرسائل المرسلة'}</span>
              <span className="text-[11px] text-slate-500 data-ltr">
                صفحة {page}
                {totalPages > 1 ? ` / ${totalPages}` : ''}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
              {loading && messages.length === 0 ? (
                <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 size={22} className="animate-spin text-cyan-400" />
                  <span>جاري تحميل الرسائل...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <Inbox size={28} className="mx-auto text-slate-600" />
                  <p className="text-xs font-bold text-slate-400">
                    لا توجد رسائل في {boxType === 1 ? 'صندوق الوارد' : 'صندوق المرسل'}
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isSelected = selectedMsg?.index === msg.index;
                  const isUnread = boxType === 1 && msg.status === 0;
                  const isDeleting = deletingId === msg.index;
                  return (
                    <div
                      key={msg.index}
                      onClick={() => void handleSelectMessage(msg)}
                      className={`p-3.5 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                        isSelected
                          ? 'bg-cyan-500/15 border-r-2 border-cyan-400'
                          : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {isUnread ? (
                            <Mail size={14} className="text-cyan-400 shrink-0" />
                          ) : (
                            <MailOpen size={14} className="text-slate-500 shrink-0" />
                          )}
                          <span
                            className={`text-xs truncate data-ltr ${
                              isUnread ? 'font-black text-white' : 'font-bold text-slate-200'
                            }`}
                          >
                            {msg.phone || 'غير معروف'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                          {msg.content}
                        </p>
                        <span className="text-[10px] text-slate-500 mt-1.5 block data-ltr">
                          {msg.date}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteSms(msg);
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/50 disabled:opacity-40 transition-colors shrink-0"
                        title="حذف الرسالة"
                      >
                        {isDeleting ? (
                          <Loader2 size={14} className="animate-spin text-rose-400" />
                        ) : (
                          <Trash2 size={14} />
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pagination Footer */}
            {(page > 1 || hasNextPage) && (
              <div className="px-4 py-2.5 border-t border-slate-800 flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold flex items-center gap-1"
                >
                  <ChevronRight size={14} />
                  <span>السابق</span>
                </button>
                <span className="text-[11px] text-slate-400 data-ltr">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={!hasNextPage || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold flex items-center gap-1"
                >
                  <span>التالي</span>
                  <ChevronLeft size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Selected Message Reader */}
          <div className="lg:col-span-7 bg-slate-900/85 border border-slate-800 rounded-2xl p-5 flex flex-col min-h-[320px]">
            {selectedMsg ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <span className="text-[11px] text-slate-500 block">
                      {boxType === 1 ? 'المرسل' : 'المستلم'}
                    </span>
                    <h2 className="text-base font-black text-white data-ltr mt-0.5">
                      {selectedMsg.phone || 'غير معروف'}
                    </h2>
                    <span className="text-[11px] text-slate-400 data-ltr mt-1 block">
                      {selectedMsg.date}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setComposePhone(selectedMsg.phone);
                        setShowCompose(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Send size={13} />
                      <span>رد</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyText(selectedMsg.content, 'نص الرسالة')}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Copy size={13} />
                      <span>نسخ</span>
                    </button>

                    <button
                      type="button"
                      disabled={deletingId === selectedMsg.index}
                      onClick={() => void handleDeleteSms(selectedMsg)}
                      className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {deletingId === selectedMsg.index ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                      <span>حذف</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 py-5 text-sm text-slate-100 leading-7 whitespace-pre-wrap break-words">
                  {selectedMsg.content}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 gap-2">
                <MessageSquare size={32} className="text-slate-700" />
                <p className="text-xs font-bold">اختر رسالة من القائمة لعرض تفاصيلها</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </AuthGate>
  );
}
