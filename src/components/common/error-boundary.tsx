import * as React from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import { isChunkLoadError } from '@/lib/lazy-with-retry';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Optional key (e.g. current pathname) that automatically resets error state when changed. */
  resetKey?: string;
  /** Optional custom heading shown in the fallback card. */
  title?: string;
  /** Optional custom subtitle shown in the fallback card. */
  description?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

/**
 * React ErrorBoundary catching unexpected render crashes across routes or the
 * root application tree. Shows a calm recovery card (light + dark parity,
 * Lucide icons, ≥44px targets) and never leaks stack traces to the UI.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, isChunkError: isChunkLoadError(error) };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ErrorBoundary] caught render error:', error.message, info.componentStack);
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, isChunkError: false });
    }
  }

  private handleReset = (): void => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  private handleBackToDashboard = (): void => {
    this.setState({ hasError: false });
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  };

  override render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const title = this.props.title ?? 'Something went wrong';
    const description =
      this.props.description ??
      'This screen hit an unexpected error. Try reloading it or head back to the Dashboard.';

    return (
      <div
        role="alert"
        className="flex min-h-[320px] items-center justify-center p-4 sm:p-8"
      >
        <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center text-card-foreground shadow-card">
          <div className="mx-auto mb-3 flex justify-center">
            <IconTile tint="red" size="md">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </IconTile>
          </div>
          <h2 className="text-h2 text-foreground">{title}</h2>
          <p className="mt-1.5 text-meta text-muted-foreground">{description}</p>

          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              variant="primary"
              onClick={this.handleReset}
              className="min-h-[44px]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Try again</span>
            </Button>
            <Button
              variant="secondary"
              onClick={this.handleBackToDashboard}
              className="min-h-[44px]"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Back to Dashboard</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
