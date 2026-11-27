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
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0A0F1E] p-6 text-[#F1F5F9]">
          <div className="w-full max-w-md rounded-2xl border border-[#243047] bg-[#111827] p-6">
            <h2 className="text-lg font-semibold">Something went wrong</h2>
            <p className="mt-2 text-sm text-[#94A3B8]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] rounded-xl bg-[#7C5CFC] px-4 py-2 text-sm font-medium text-white hover:bg-[#6D4AFF]"
            >
              Reload LifeOS
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
