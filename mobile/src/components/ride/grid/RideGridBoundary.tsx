import React from 'react';

interface Props {
  /** Shown at once in place of a grid that failed to draw. */
  fallback: React.ReactNode;
  onError: (error: unknown) => void;
  children: React.ReactNode;
}

/** Around the grid only: whatever fails in it, the buttons of the ride are not drawn anew. */
export class RideGridBoundary extends React.Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
