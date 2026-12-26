import React, { createContext, useContext, useImperativeHandle, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT, ALPINE_NIGHT_RIDE } from '../../theme/alpineIvory';
import { ALPINE_SCREEN_PADDING } from '../../theme/alpineIvoryParts';
import { alpineColumnWidth, alpineGradient } from './styleHelpers';

interface AlpineReveal {
  /** Scrolls the screen just enough to show the whole view; a taller one from its beginning. */
  reveal: (view: View | null) => void;
  /**
   * Keeps everything from `first` to `last` in view, also when the keyboard takes a part
   * of the screen. Only `first` when there is no room for all of it.
   */
  follow: (first: View, last: View) => void;
  release: (first: View) => void;
}
const ignore = () => undefined;
export const AlpineRevealContext = createContext<AlpineReveal>({ reveal: ignore, follow: ignore, release: ignore });
/** The screen stands above the tab bar, which keeps clear of the bottom edge by itself. */
export const AboveTabBarContext = createContext(false);
/** In React Native since 0.63, missing in its types. */
type ScrollInner = { getInnerViewRef?: () => View | null };
const REVEAL_MARGIN = 12;

export interface AlpineScreenProps {
  children?: React.ReactNode;
  testID?: string;
  /** Wraps the content in a ScrollView (default). `false` gives a fixed column. */
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  scrollRef?: React.Ref<ScrollView>;
  /** Night colours of a ride; only for a screen opened from it. */
  night?: boolean;
}

/**
 * Day screen: `--av-screen-face` background, 5.5 % side padding, content column
 * capped at the prototype width (454). Safe-area on top and, without a tab bar, on the bottom.
 */
export const AlpineScreen: React.FC<AlpineScreenProps> = ({ children, testID, scroll = true, contentStyle, scrollRef, night = false }) => {
  const { width } = useWindowDimensions();
  const aboveTabBar = useContext(AboveTabBarContext);
  const padding = alpineColumnWidth(width) * ALPINE_SCREEN_PADDING;
  const scroller = useRef<ScrollView>(null);
  const frame = useRef<View>(null);
  const following = useRef<[View, View] | null>(null);
  useImperativeHandle(scrollRef, () => scroller.current as ScrollView);
  const [actions] = useState(() => {
    /** From the top of `first` to the bottom of `last`; only `first` when there is no room for both. */
    const show = (first: View, last: View) => {
      const page = (scroller.current as unknown as ScrollInner | null)?.getInnerViewRef?.();
      first.measureInWindow((_x, top) => {
        last.measureInWindow((_lx, lastTop, _lw, lastHeight) => {
          frame.current?.measureInWindow((_fx, frameTop, _fw, frameHeight) => {
            page?.measureInWindow((_px, pageTop) => {
              if (!lastHeight || !frameHeight) return;
              const above = top - frameTop - REVEAL_MARGIN;
              const below = lastTop + lastHeight + REVEAL_MARGIN - (frameTop + frameHeight);
              if (below > above && first !== last) return show(first, first);
              const by = above < 0 ? above : Math.min(Math.max(below, 0), above);
              if (by) scroller.current?.scrollTo({ y: Math.max(0, frameTop - pageTop + by), animated: false });
            });
          });
        });
      });
    };
    const showFollowed = () => {
      if (following.current) show(...following.current);
    };
    return {
      showFollowed,
      context: {
        reveal: (view) => {
          if (view) show(view, view);
        },
        follow: (first, last) => {
          following.current = [first, last];
          showFollowed();
        },
        release: (first) => {
          if (following.current?.[0] === first) following.current = null;
        },
      } satisfies AlpineReveal,
    };
  });
  const content = [styles.content, { paddingHorizontal: padding }, contentStyle];
  return (
    <SafeAreaView testID={testID} style={[styles.root, night ? styles.night : null]} edges={aboveTabBar ? ['top'] : ['top', 'bottom']}>
      {scroll ? (
        <View ref={frame} collapsable={false} onLayout={actions.showFollowed} style={styles.scroll}>
          <ScrollView
            ref={scroller}
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, content]}
            keyboardShouldPersistTaps="handled"
          >
            <AlpineRevealContext.Provider value={actions.context}>{children}</AlpineRevealContext.Provider>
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
  night: {
    backgroundColor: ALPINE_NIGHT_RIDE.screenFace.colors[0],
    ...alpineGradient(ALPINE_NIGHT_RIDE.screenFace),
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
