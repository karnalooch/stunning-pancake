import React from 'react';

import { CrashScreen } from '../presentation/entry/CrashScreen';
import { crashCode, errorName } from '../services/appError';
import { noteError } from '../services/recentErrors';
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

  componentDidCatch(error: unknown) {
    console.warn(`[APP] crash ${crashCode(error)}`, errorName(error));
    noteError('APP_CRASH');
    reportCrash();
  }

  render() {
    if (this.state.hasError) {
      return <CrashScreen code={crashCode(this.state.error)} />;
    }
    return this.props.children;
  }
}
