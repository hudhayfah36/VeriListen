import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application boundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E2E6EC] rounded-xl p-6">
            <h1 className="text-lg font-semibold text-[#0F172A]">Something interrupted this view</h1>
            <p className="mt-2 text-sm text-[#475569]">
              Your locally queued listening proofs remain safe in browser storage. Reload to resume.
            </p>
            <p className="mt-3 text-xs font-mono text-[#64748B] break-all bg-[#F8FAFC] p-3 rounded-lg border border-[#E2E6EC]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 w-full py-2.5 px-4 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] transition-colors"
            >
              Reload VeriListen
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
