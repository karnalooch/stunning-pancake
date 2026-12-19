import React from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT } from '../../theme/alpineIvory';
import { ALPINE_SCREEN_PADDING } from '../../theme/alpineIvoryParts';
import { alpineColumnWidth, alpineGradient } from './styleHelpers';

export interface AlpineScreenProps {
  children?: React.ReactNode;
  testID?: string;
  /** Wraps the content in a ScrollView (default). `false` gives a fixed column. */
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  scrollRef?: React.Ref<ScrollView>;
}

/**
 * Day screen: `--av-screen-face` background, 5.5 % side padding, content column
 * capped at the prototype width (454). Safe-area on top and bottom.
 */
export const AlpineScreen: React.FC<AlpineScreenProps> = ({ children, testID, scroll = true, contentStyle, scrollRef }) => {
  const { width } = useWindowDimensions();
  const padding = alpineColumnWidth(width) * ALPINE_SCREEN_PADDING;
  const content = [styles.content, { paddingHorizontal: padding }, contentStyle];
  return (
    <SafeAreaView testID={testID} style={styles.root} edges={['top', 'bottom']}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, content]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, content]}>{children}</View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ALPINE_DAY.bgTop,
    ...alpineGradient(ALPINE_DAY_COMPONENT.screenFace),
  },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  fill: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 454,
    alignSelf: 'center',
    paddingVertical: 16,
  },
});
