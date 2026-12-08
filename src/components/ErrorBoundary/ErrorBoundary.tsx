import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/Button/Button';
import { Notice } from '@/components/Notice/Notice';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** When this changes (for example the route), a caught error is cleared. */
  resetKey: string;
}

interface ErrorBoundaryState {
  failed: boolean;
  key: string;
}

/**
 * Catches a screen that throws while rendering so the side menu keeps working.
 * Data failures are handled inside each screen; this is the last line of defence.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromProps(props: ErrorBoundaryProps, state: ErrorBoundaryState) {
    return props.resetKey === state.key ? null : { failed: false, key: props.resetKey };
  }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen failed to render', error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Notice
        tone="error"
        action={
          <Button
            variant="accent"
            onClick={() => {
              this.setState({ failed: false });
            }}
          >
            Try again
          </Button>
        }
      >
        This page hit an unexpected problem and could not be shown. Other pages still work from the side menu.
      </Notice>
    );
  }
}
