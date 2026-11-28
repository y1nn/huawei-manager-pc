import { CheckCircle2, AlertTriangle, AlertCircle, Info, RefreshCw, X } from 'lucide-react';

export type NotificationType = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface NotificationBannerProps {
  message: string;
  type?: NotificationType;
  title?: string;
  onClose?: () => void;
  className?: string;
  actionText?: string;
  onAction?: () => void;
}

export default function NotificationBanner({
  message,
  type = 'info',
  title,
  onClose,
  className = '',
  actionText,
  onAction,
}: NotificationBannerProps) {
  if (!message) return null;

  const config = {
    success: {
      bg: 'bg-[#0f2421]',
      border: 'border-emerald-500/50',
      text: 'text-emerald-100',
      titleColor: 'text-emerald-300',
      icon: CheckCircle2,
      iconColor: 'text-emerald-400',
    },
    error: {
      bg: 'bg-[#2a1219]',
      border: 'border-rose-500/55',
      text: 'text-rose-100',
      titleColor: 'text-rose-300',
      icon: AlertCircle,
      iconColor: 'text-rose-400',
    },
    warning: {
      bg: 'bg-[#281e0f]',
      border: 'border-amber-500/55',
      text: 'text-amber-100',
      titleColor: 'text-amber-300',
      icon: AlertTriangle,
      iconColor: 'text-amber-400',
    },
    info: {
      bg: 'bg-[#0f2233]',
      border: 'border-cyan-500/50',
      text: 'text-cyan-100',
      titleColor: 'text-cyan-300',
      icon: Info,
      iconColor: 'text-cyan-400',
    },
    loading: {
      bg: 'bg-[#131c2e]',
      border: 'border-cyan-500/45',
      text: 'text-slate-100',
      titleColor: 'text-cyan-300',
      icon: RefreshCw,
      iconColor: 'text-cyan-400 animate-spin',
    },
  }[type];

  const IconComponent = config.icon;

  return (
    <div
      className={`relative flex items-start gap-3 p-3.5 rounded-xl border shadow-md animate-fade-in ${config.bg} ${config.border} ${className}`}
      role="alert"
    >
      <div className="shrink-0 mt-0.5">
        <IconComponent className={`w-5 h-5 ${config.iconColor}`} />
      </div>

      <div className="flex-1 min-w-0 text-right">
        {title && (
          <h4 className={`text-xs font-bold mb-0.5 ${config.titleColor}`}>{title}</h4>
        )}
        <div className={`text-xs sm:text-sm font-medium leading-relaxed ${config.text}`}>
          {message}
        </div>

        {actionText && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="mt-2 text-xs font-bold underline hover:opacity-80 transition-opacity cursor-pointer"
          >
            {actionText}
          </button>
        )}
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="إغلاق"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
