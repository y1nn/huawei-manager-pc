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
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo);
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
        <div className="min-h-screen bg-[#0f172a] text-gray-100 flex items-center justify-center p-4">
          <div className="bg-[#1e293b] border border-rose-500/40 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl text-center animate-fade-in">
            <div className="w-16 h-16 bg-rose-950/80 border border-rose-500/50 rounded-full flex items-center justify-center mx-auto mb-4 text-rose-400">
              <AlertOctagon size={32} />
            </div>

            <h2 className="text-lg md:text-xl font-bold text-gray-100 mb-2">
              حدث خطأ غير متوقع في واجهة التطبيق
            </h2>

            <p className="text-xs text-gray-400 mb-4 leading-relaxed">
              تم احتواء الخطأ البرمجي بنجاح بواسطة طبقة الحماية (Error Boundary) لمنع انهيار التطبيق بالكامل.
            </p>

            {this.state.error && (
              <div className="bg-[#0f172a] border border-[#334155] rounded-xl p-3 text-left font-mono text-[11px] text-rose-300 max-h-36 overflow-auto mb-6 text-direction-ltr">
                {this.state.error.name}: {this.state.error.message}
              </div>
            )}

            <div className="flex justify-center gap-3">
              <button
                onClick={this.handleReset}
                className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white font-bold rounded-xl text-xs shadow-lg transition-all"
              >
                <RotateCcw size={15} /> إعادة تحميل الصفحة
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
