import { Component, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface PageErrorBoundaryProps {
  path: string; // Going to another page clears the error.
  children: ReactNode;
}

/** Replaces a page that fails to load or crashes. After an update, open tabs ask for files that no longer exist. */
export class PageErrorBoundary extends Component<PageErrorBoundaryProps, { hasFailed: boolean }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  componentDidUpdate({ path }: PageErrorBoundaryProps) {
    if (path !== this.props.path && this.state.hasFailed) this.setState({ hasFailed: false });
  }

  render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-center gap-4 p-8 text-center text-sm text-gray-300">
        This page did not load.
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}><RefreshCw size={14} aria-hidden /> Reload</button>
      </div>
    );
  }
}
