import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: (error && error.message) ? String(error.message).slice(0, 160) : 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error, info) {
    // Keep console telemetry clean & structured without white-screening parent routes
    console.error(`[ErrorBoundary:${this.props.name || 'widget'}]`, error, info?.componentStack || '');
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
    if (typeof this.props.onReset === 'function') {
      this.props.onReset();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const label = this.props.name || 'This module';
    const compact = Boolean(this.props.compact);

    return (
      <div
        role="alert"
        className={`mx-auto my-6 max-w-[1340px] px-5 md:px-10`}
      >
        <div
          className={`rounded-2xl bg-white border border-[rgba(168,32,13,0.28)] shadow-sm ${
            compact ? 'p-5' : 'p-8 md:p-10'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FDE2DD] text-[#A8200D]">
                <AlertTriangle size={18} />
              </span>
              <div>
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A8200D]">
                  Section Safeguard Active
                </div>
                <h3 className="font-display text-base font-semibold text-[#111214] mt-0.5">
                  {label} encountered a display issue
                </h3>
                <p className="text-xs text-[#4D515A] mt-1 leading-relaxed">
                  The rest of the page remains interactive. Retry loading this panel or refresh the browser.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111214] hover:bg-[#FF5A1F] text-white font-display text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                Retry panel
              </button>
              <a
                href="/status"
                className="inline-flex items-center px-3.5 py-2 rounded-lg bg-[#F4F3EE] hover:bg-[#EAE8E3] text-[#111214] font-display text-xs font-semibold transition-colors"
              >
                Status
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
