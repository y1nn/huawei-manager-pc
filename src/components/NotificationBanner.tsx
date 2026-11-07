import { CheckCircle2, AlertTriangle, AlertCircle, Info, RefreshCw, X } from 'lucide-react';

export type NotificationType = 'success' | 'error' | 'warning' | 'info' | 'loading';

interface NotificationBannerProps {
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
      bg: 'bg-emerald-950/80',
      border: 'border-emerald-500/60',
      text: 'text-emerald-100',
      titleColor: 'text-emerald-300',
      icon: CheckCircle2,
      iconColor: 'text-emerald-400',
      glow: 'shadow-emerald-950/50',
    },
    error: {
      bg: 'bg-rose-950/85',
      border: 'border-rose-500/60',
      text: 'text-rose-100',
      titleColor: 'text-rose-300',
      icon: AlertCircle,
      iconColor: 'text-rose-400',
      glow: 'shadow-rose-950/50',
    },
    warning: {
      bg: 'bg-amber-950/80',
      border: 'border-amber-500/60',
      text: 'text-amber-100',
      titleColor: 'text-amber-300',
      icon: AlertTriangle,
      iconColor: 'text-amber-400',
      glow: 'shadow-amber-950/50',
    },
    info: {
      bg: 'bg-cyan-950/80',
      border: 'border-cyan-500/60',
      text: 'text-cyan-100',
      titleColor: 'text-cyan-300',
      icon: Info,
      iconColor: 'text-cyan-400',
      glow: 'shadow-cyan-950/50',
    },
    loading: {
      bg: 'bg-slate-900/90',
      border: 'border-cyan-500/50',
      text: 'text-slate-100',
      titleColor: 'text-cyan-300',
      icon: RefreshCw,
      iconColor: 'text-cyan-400 animate-spin',
      glow: 'shadow-cyan-950/40',
    },
  }[type];

  const IconComponent = config.icon;

  return (
    <div
      className={`relative flex items-start gap-3 p-3.5 sm:p-4 rounded-xl border backdrop-blur-md shadow-lg transition-all duration-300 animate-fade-in ${config.bg} ${config.border} ${config.glow} ${className}`}
      role="alert"
    >
      <div className="shrink-0 mt-0.5">
        <IconComponent className={`w-5 h-5 ${config.iconColor}`} />
      </div>

      <div className="flex-1 min-w-0 text-right">
        {title && (
          <h4 className={`text-xs font-bold mb-0.5 ${config.titleColor}`}>
            {title}
          </h4>
        )}
        <div className={`text-xs sm:text-sm font-medium leading-relaxed ${config.text}`}>
          {message}
        </div>

        {actionText && onAction && (
          <button
            onClick={onAction}
            className="mt-2 text-xs font-bold underline hover:opacity-80 transition-opacity"
          >
            {actionText}
          </button>
        )}
      </div>

      {onClose && (
        <button
          onClick={onClose}
          className="shrink-0 text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
          title="إغلاق"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
