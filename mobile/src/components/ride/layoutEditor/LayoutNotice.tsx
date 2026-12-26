import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { clearLayoutNotice, useLayoutNotice } from '../../../ride/layoutNotice';
import { crashCode, errorName } from '../../../services/appError';
import { RideGridBoundary } from '../grid/RideGridBoundary';
import { editorLook } from './editorLook';

/** How long the message stays. */
export const NOTICE_MS = 5000;

interface LayoutNoticeProps {
  rideId: string | null;
  /** The screen is in front; the time runs only then. */
  shown: boolean;
  night?: boolean;
}

/** Stands above the fields, where the buttons of the editor were: the row below never moves. */
export function LayoutNotice(props: LayoutNoticeProps) {
  return (
    // It stands outside the grid, so a failure here would take the buttons of the ride with it.
    <RideGridBoundary
      fallback={null}
      onError={(error) => console.warn(`[RIDE] layout notice off ${crashCode(error)}`, errorName(error))}
    >
      <Notice {...props} />
    </RideGridBoundary>
  );
}

function Notice({ rideId, shown, night = false }: LayoutNoticeProps) {
  const latest = useLayoutNotice((state) => state.notice);
  const notice = shown && latest?.rideId === rideId ? latest : null;
  useEffect(() => {
    if (!notice) return;
    AccessibilityInfo.announceForAccessibility(notice.text);
    const timer = setTimeout(() => clearLayoutNotice(notice), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!notice) return null;
  const { ink, mark, face } = editorLook(night);
  return (
    <View testID="layout-notice" style={[styles.notice, { borderColor: mark, backgroundColor: face }]}>
      <AlpineText variant="label" color={ink}>
        {notice.text}
      </AlpineText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { marginTop: 10, padding: 12, borderRadius: 16, borderWidth: 2 },
});
