import React from 'react';
import { AlertTriangle, RotateCcw, Library } from 'lucide-react';
import { lusterClient } from '../client/lusterClient';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected workspace error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    void lusterClient.flushPendingSave().catch(() => {});
    void lusterClient.logError(
      error?.message || 'React render crash',
      `${error?.stack ?? ''}\nComponent stack:${info.componentStack ?? ''}`
    );
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-stone-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 shadow-lg p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-stone-900">
                BookSmith Paused Safely
              </h1>
              <p className="text-xs text-stone-500">
                Your recent edits and rolling backups are protected on disk.
              </p>
            </div>
          </div>

          <p className="text-xs font-mono bg-stone-50 border border-stone-200 rounded-lg p-3 text-stone-700 break-words">
            {this.state.errorMessage}
          </p>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-xs font-medium text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Resume Workspace
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 cursor-pointer"
            >
              <Library className="w-3.5 h-3.5" />
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}
