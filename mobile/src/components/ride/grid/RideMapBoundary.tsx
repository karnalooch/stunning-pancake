import React from 'react';

interface Props {
  onError: (error: unknown) => void;
  children: React.ReactNode;
}

/**
 * Around the map alone: it draws nothing after a failure, and the field says why. The grid and
 * the buttons of the ride are not drawn anew. It cannot catch a crash of the native map.
 */
export class RideMapBoundary extends React.Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
