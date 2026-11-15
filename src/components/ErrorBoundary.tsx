import React from 'react';

interface ErrorBoundaryProps {
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '页面渲染遇到异常',
    };
  }

  componentDidCatch(error: Error) {
    console.error('[ZenBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className="min-h-screen w-full bg-[#111513] text-[#EAE6DF] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#D8B37C]/30 bg-[#151B18] p-6 space-y-4 text-center">
            <h2 className="font-display text-lg text-[#F4F1EA]">山门暂避云雾</h2>
            <p className="text-xs text-[#A8A39A] leading-relaxed">
              禅院画面加载时遇到波折：{this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#5B8C7A] hover:bg-[#4E7A6A] text-xs text-white cursor-pointer"
            >
              重新进入山门
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
