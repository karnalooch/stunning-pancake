import React from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useI18n } from '../i18n/useI18n';
import { AlpineText } from '../presentation/alpine/AlpineText';
import { ALPINE_TAB_ICON_NAMES, getAlpineIcon } from '../presentation/alpine/icons';
import { alpineColumnWidth, alpineGradient, alpineShadow } from '../presentation/alpine/styleHelpers';
import { HapticService } from '../services/HapticService';
import { SoundService } from '../services/SoundService';
import { ALPINE_DAY, ALPINE_FONT_FAMILY } from '../theme/alpineIvory';
import { ALPINE_NAV, ALPINE_START } from '../theme/alpineIvoryParts';

type TabName = keyof typeof ALPINE_TAB_ICON_NAMES;

/**
 * Tab bar of the new look (#479; prototype e5-10 `shared/navigation.css`). Same five
 * tabs, order, names and testIDs as `ProductTabBar`. Start is olive, as
 * the other buttons that lead to a ride (`ALPINE_START`).
 */
export function AlpineTabBar({ state, navigation, insets }: BottomTabBarProps) {
  const { t } = useI18n();
  const { width, fontScale } = useWindowDimensions();
  const rail = alpineColumnWidth(width) * 0.98;
  const tabs: Record<TabName, { label: string; testID: string }> = {
    Today: { label: t.tabs.today, testID: 'tab-today' },
    Discover: { label: t.tabs.discover, testID: 'tab-discover' },
    StartRide: { label: t.tabs.startRide, testID: 'tab-start-ride' },
    Club: { label: t.tabs.club, testID: 'tab-club' },
    You: { label: t.tabs.you, testID: 'tab-you' },
  };
  // The longest label is under 5.5 times as wide as its font; enlarged text takes two rows.
  const oneRow = rail / 5 - 8 >= ALPINE_NAV.fontSize * fontScale * 5.2;

  return (
    <View style={[styles.band, { paddingBottom: Math.max(10, insets.bottom) }]}>
      <View style={[styles.rail, { width: rail }]}>
        {state.routes.map((route, index) => {
          // The ride screen is a route without a tab.
          if (!(route.name in tabs)) return null;
          const name = route.name as TabName;
          const { label, testID } = tabs[name];
          const focused = state.index === index;
          const start = name === 'StartRide';
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (focused || event.defaultPrevented) return;
            HapticService.trigger('tab_switch');
            void SoundService.play('ui_click');
            navigation.navigate(route.name);
          };
          return (
            <Pressable
              key={route.key}
              testID={testID}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              style={({ pressed }) => [
                styles.tab,
                { flexBasis: oneRow ? 0 : '30%', minHeight: Math.max(48, rail * 0.15) },
                start ? styles.start : null,
                focused && !start ? styles.selected : null,
                focused && start ? styles.startSelected : null,
                pressed ? (start ? styles.startPressed : styles.pressed) : null,
              ]}
            >
              <Image
                accessible={false}
                importantForAccessibility="no"
                source={getAlpineIcon('day', ALPINE_TAB_ICON_NAMES[name])}
                style={[styles.icon, start ? styles.startIcon : null]}
              />
              <AlpineText color={start ? ALPINE_START.ink : ALPINE_DAY.inkButton} style={[styles.label, start || focused ? styles.bold : null]}>
                {label}
              </AlpineText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    paddingTop: 8,
    alignItems: 'center',
    backgroundColor: ALPINE_DAY.bgBottom,
    borderTopWidth: 1,
    borderTopColor: ALPINE_DAY.line,
  },
  rail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
    padding: 2,
    borderWidth: 1,
    borderColor: ALPINE_DAY.edgeLight,
    borderRadius: 20,
    ...alpineGradient(ALPINE_NAV.railFace),
    ...alpineShadow(ALPINE_NAV.railShadow),
  },
  tab: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.72,
    paddingVertical: 4,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 16,
  },
  selected: { ...alpineGradient(ALPINE_NAV.selectedFace), ...alpineShadow(ALPINE_NAV.selectedShadow) },
  start: { ...alpineGradient(ALPINE_START.face), ...alpineShadow(ALPINE_START.tabShadow) },
  startSelected: { borderColor: ALPINE_START.ink },
  startIcon: { tintColor: ALPINE_START.ink },
  /** Darker as the big buttons: see-through, the olive label would be too pale. */
  startPressed: { filter: [{ brightness: ALPINE_START.pressedBrightness }] },
  pressed: { opacity: 0.7 },
  icon: { width: 24, height: 24 },
  label: { fontSize: ALPINE_NAV.fontSize, lineHeight: ALPINE_NAV.fontSize * 1.2, textAlign: 'center' },
  bold: { fontFamily: ALPINE_FONT_FAMILY.bold },
});
