import { Component, type ErrorInfo, type ReactNode } from "react";
import { Link } from "react-router";
import { pageHeading, primaryButton, textButton } from "./ui-classes";

interface RouteErrorFallbackProps {
  onRetry: () => void;
}

function RouteErrorFallback({ onRetry }: RouteErrorFallbackProps) {
  return (
    <section role="alert" className="space-y-4">
      <h1 className={pageHeading}>Something went wrong</h1>
      <p className="text-red-700">This page could not be displayed.</p>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className={primaryButton} onClick={onRetry}>
          Try again
        </button>
        <Link to="/" className={textButton}>
          Back to the catalogue
        </Link>
      </div>
    </section>
  );
}

interface RouteErrorBoundaryProps {
  resetKey: string;
  children: ReactNode;
}

interface RouteErrorBoundaryState {
  hasError: boolean;
}

export class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  override state: RouteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RouteErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error("Route render failed", error, errorInfo.componentStack);
  }

  override componentDidUpdate(previousProps: RouteErrorBoundaryProps): void {
    if (this.state.hasError && previousProps.resetKey !== this.props.resetKey) {
      this.reset();
    }
  }

  reset = (): void => {
    this.setState({ hasError: false });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return <RouteErrorFallback onRetry={this.reset} />;
    }
    return this.props.children;
  }
}
