import React from 'react';

import { CrashScreen } from '../presentation/entry/CrashScreen';
import { reportCrash } from '../updates/appUpdate';

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: unknown }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, error };
  }

  componentDidCatch() {
    reportCrash();
  }

  render() {
    if (this.state.hasError) {
      const { error } = this.state;
      return (
        <CrashScreen
          details={error instanceof Error ? error.message : String(error ?? 'Unknown JS Exception')}
        />
      );
    }
    return this.props.children;
  }
}
