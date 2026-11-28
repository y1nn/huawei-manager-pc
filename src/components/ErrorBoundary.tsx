import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertOctagon, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary] Unhandled render error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-dvh bg-[#0b1120] text-slate-100 flex items-center justify-center p-4">
          <div className="bg-[#131c2e] border border-rose-500/40 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-xl text-center animate-fade-in">
            <div className="w-14 h-14 bg-rose-950/80 border border-rose-500/40 rounded-full flex items-center justify-center mx-auto mb-4 text-rose-400">
              <AlertOctagon size={28} />
            </div>

            <h2 className="text-lg md:text-xl font-bold text-slate-100 mb-2">
              حدث خطأ غير متوقع في واجهة التطبيق
            </h2>

            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              تم احتواء الخطأ البرمجي بواسطة طبقة الحماية (Error Boundary) لمنع توقف التطبيق بالكامل.
            </p>

            {this.state.error && (
              <div
                dir="ltr"
                className="bg-[#0b1120] border border-slate-700/70 rounded-xl p-3 text-left font-mono text-[11px] text-rose-300 max-h-36 overflow-auto mb-6"
              >
                {this.state.error.name}: {this.state.error.message}
              </div>
            )}

            <div className="flex justify-center">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                <RotateCcw size={15} />
                إعادة تحميل التطبيق
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
