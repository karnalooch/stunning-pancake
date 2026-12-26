import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { clearLayoutNotice, useLayoutNotice } from '../../../ride/layoutNotice';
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
export function LayoutNotice({ rideId, shown, night = false }: LayoutNoticeProps) {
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
