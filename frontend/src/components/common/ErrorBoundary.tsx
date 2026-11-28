import React from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Top-level error boundary with recovery reload action.
 */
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
      message: error.message || 'An unexpected rendering error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface border border-line rounded-panel p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2.5 text-status-danger">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h1 className="text-lg font-semibold text-ink">Unable to render this view</h1>
            </div>
            <p className="text-sm text-muted">
              {this.state.message}. Reload the page to restore your session state.
            </p>
            <div className="flex items-center gap-3">
              <Button onClick={() => window.location.reload()}>Reload page</Button>
              <Button
                variant="secondary"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.location.assign('/');
                }}
              >
                Return to home
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
