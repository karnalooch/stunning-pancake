/**
 * What the layout editor leaves on the ride screen after it closed by itself, or why it did not
 * open (#719). Outside the views, because the editor is gone by the time the message shows.
 */
import { create } from 'zustand';

interface LayoutNotice {
  /** The message belongs to this ride and is never shown in another one. */
  rideId: string | null;
  text: string;
}

export const useLayoutNotice = create<{ notice: LayoutNotice | null }>(() => ({ notice: null }));

export const showLayoutNotice = (rideId: string | null, text: string) =>
  useLayoutNotice.setState({ notice: { rideId, text } });

/** A newer message keeps its own time. */
export const clearLayoutNotice = (gone: LayoutNotice) =>
  useLayoutNotice.setState((now) => (now.notice === gone ? { notice: null } : now));
