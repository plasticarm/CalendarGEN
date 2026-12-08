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
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('FolioPress ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-ui-bg p-6">
          <div className="max-w-md w-full bg-ui-surface border border-ui-border-strong rounded-lg p-6">
            <h1 className="font-studio-display text-xl font-semibold text-ui-text mb-2">
              Studio Workspace Interrupted
            </h1>
            <p className="text-sm text-ui-muted mb-4 leading-relaxed">
              Something went wrong while rendering or syncing your calendar workspace. Your local draft is preserved.
            </p>
            <div className="bg-ui-subtle border border-ui-border rounded p-3 mb-5 text-xs font-studio-mono text-ui-muted break-words max-h-32 overflow-auto">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover transition-colors"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
