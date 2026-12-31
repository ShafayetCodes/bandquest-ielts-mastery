import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('BandQuest ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4">
            <h1 className="text-xl font-bold text-slate-900">Something interrupted your session</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your local IELTS study progress is safely stored on this device. Reload to resume right where you left off.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="tactile-btn inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm border-b-4 border-emerald-800 hover:bg-emerald-500"
            >
              Reload BandQuest
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
