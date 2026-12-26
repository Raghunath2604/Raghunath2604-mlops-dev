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
      <div role="alert" className="mx-auto my-6 max-w-[1360px] px-5 md:px-10">
        <div className={`bg-white border border-[rgba(161,32,32,0.32)] ${compact ? 'p-5' : 'p-8 md:p-10'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center bg-[rgba(161,32,32,0.08)] text-[#A12020]">
                <AlertTriangle size={18} />
              </span>
              <div>
                <div className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.1em] text-[#A12020]">
                  Section Safeguard Active
                </div>
                <h3 className="text-base font-medium text-[#0D0F12] mt-0.5">
                  {label} encountered a display issue
                </h3>
                <p className="text-xs text-[#3F434A] mt-1 leading-relaxed">
                  The rest of the page remains interactive. Retry loading this panel or refresh the browser.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[2px] bg-[#0D0F12] hover:bg-[#242830] text-[#F1EFE8] text-xs font-medium transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                Retry panel
              </button>
              <a
                href="/status"
                className="inline-flex items-center px-3.5 h-9 rounded-[2px] border border-[rgba(13,15,18,0.28)] text-[#0D0F12] text-xs font-medium hover:border-[#0D0F12] transition-colors"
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
