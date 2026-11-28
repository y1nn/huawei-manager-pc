import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { toast, useToasts } from '../core/state/appStore';
import type { ToastLevel } from '../api/types';

const LEVEL_STYLES: Record<
  ToastLevel,
  { container: string; iconColor: string; titleColor: string; Icon: typeof Info }
> = {
  success: {
    container: 'bg-[#0f2421] border-emerald-500/50 text-emerald-50',
    iconColor: 'text-emerald-400',
    titleColor: 'text-emerald-300',
    Icon: CheckCircle2,
  },
  error: {
    container: 'bg-[#2a1219] border-rose-500/55 text-rose-50',
    iconColor: 'text-rose-400',
    titleColor: 'text-rose-300',
    Icon: AlertCircle,
  },
  warning: {
    container: 'bg-[#281e0f] border-amber-500/55 text-amber-50',
    iconColor: 'text-amber-400',
    titleColor: 'text-amber-300',
    Icon: AlertTriangle,
  },
  info: {
    container: 'bg-[#0f2233] border-cyan-500/50 text-cyan-50',
    iconColor: 'text-cyan-400',
    titleColor: 'text-cyan-300',
    Icon: Info,
  },
};

export function ToastPortal() {
  const toasts = useToasts();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-20 md:bottom-5 inset-x-4 md:inset-x-auto md:start-6 z-50 flex flex-col gap-2 pointer-events-none md:w-96 max-w-full"
    >
      {toasts.map((item) => {
        const style = LEVEL_STYLES[item.level] || LEVEL_STYLES.info;
        const Icon = style.Icon;
        return (
          <div
            key={item.id}
            role={item.level === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border shadow-xl animate-fade-in ${style.container}`}
          >
            <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${style.iconColor}`} />
            <div className="flex-1 min-w-0 text-right">
              <div className={`text-xs font-bold leading-snug ${style.titleColor}`}>
                {item.title}
              </div>
              {item.message && (
                <div className="text-xs text-slate-200/90 mt-0.5 leading-relaxed break-words">
                  {item.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => toast.dismiss(item.id)}
              aria-label="إغلاق الإشعار"
              className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export default ToastPortal;
