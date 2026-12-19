import React, { createContext, useCallback, useImperativeHandle, useRef } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT } from '../../theme/alpineIvory';
import { ALPINE_SCREEN_PADDING } from '../../theme/alpineIvoryParts';
import { alpineColumnWidth, alpineGradient } from './styleHelpers';

type Reveal = (view: View | null) => void;
/** Scrolls the screen just enough to show the whole view. */
export const AlpineRevealContext = createContext<Reveal>(() => undefined);
const REVEAL_MARGIN = 12;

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
  const scroller = useRef<ScrollView>(null);
  const frame = useRef<View>(null);
  const offset = useRef(0);
  useImperativeHandle(scrollRef, () => scroller.current as ScrollView);
  const reveal = useCallback<Reveal>((view) => {
    view?.measureInWindow((_x, top, _w, height) => {
      frame.current?.measureInWindow((_fx, frameTop, _fw, frameHeight) => {
        if (!height || !frameHeight) return;
        const above = top - frameTop - REVEAL_MARGIN;
        const below = top + height + REVEAL_MARGIN - (frameTop + frameHeight);
        // A view taller than the screen is shown from its beginning.
        const by = above < 0 ? above : Math.min(Math.max(below, 0), above);
        if (by) scroller.current?.scrollTo({ y: Math.max(0, offset.current + by), animated: false });
      });
    });
  }, []);
  const content = [styles.content, { paddingHorizontal: padding }, contentStyle];
  return (
    <SafeAreaView testID={testID} style={styles.root} edges={['top', 'bottom']}>
      {scroll ? (
        <View ref={frame} collapsable={false} style={styles.scroll}>
          <ScrollView
            ref={scroller}
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, content]}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={32}
            onScroll={(event) => {
              offset.current = event.nativeEvent.contentOffset.y;
            }}
          >
            <AlpineRevealContext.Provider value={reveal}>{children}</AlpineRevealContext.Provider>
          </ScrollView>
        </View>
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
