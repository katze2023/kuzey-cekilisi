import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import i18n, { translateError } from '../lib/i18n';
import { FrostCard } from './FrostCard';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      const safeMessage = translateError(
        this.state.error,
        i18n.t.bind(i18n),
        'ERROR_BOUNDARY_DESC',
      );
      const isDev =
        typeof import.meta !== 'undefined' &&
        Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
      const technicalDetail = this.state.error?.message?.trim() || '';

      return (
        <div className="w-full max-w-xl mx-auto pt-28 pb-16 px-4">
          <FrostCard className="p-6 sm:p-8 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--panel-ink,#0F172A)] break-words">
              {i18n.t('errors.ERROR_BOUNDARY_TITLE')}
            </h1>
            <p className="text-sm text-[var(--panel-ink-muted,#475569)] leading-relaxed break-words">
              {safeMessage}
            </p>
            {isDev && technicalDetail && (
              <pre
                data-testid="error-boundary-dev-detail"
                className="mt-3 p-3 rounded-xl bg-slate-900/5 border border-slate-300/80 text-left font-mono text-xs text-slate-700 whitespace-pre-wrap break-words max-h-40 overflow-y-auto"
              >
                {technicalDetail}
              </pre>
            )}
            <div className="pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[var(--panel-cta-bg,#0F172A)] hover:bg-[var(--panel-cta-hover,#1E293B)] transition-colors cursor-pointer break-words"
              >
                <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{i18n.t('common.retry')}</span>
              </button>
            </div>
          </FrostCard>
        </div>
      );
    }

    return this.props.children;
  }
}
