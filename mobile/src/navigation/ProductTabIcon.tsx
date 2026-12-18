import React from 'react';
import { Image, type ImageSourcePropType } from 'react-native';

export type ProductTabName = 'Today' | 'Discover' | 'StartRide' | 'Club' | 'You';

type ProductTabIconProps = {
  routeName: ProductTabName;
  focused?: boolean;
  size?: number;
};

// Static require() so Metro bundles the 1x/2x/3x variants (tab-x.png, tab-x@2x.png, tab-x@3x.png).
// Colour is baked into the PNG (MIG-MOBILE-PNG): inactive #EDD9B0, active #D4A373, Start #FFFFFF.
const TAB_ICONS: Record<
  ProductTabName,
  { normal: ImageSourcePropType; active: ImageSourcePropType }
> = {
  Today: {
    normal: require('../../assets/ui/tabs/tab-today.png'),
    active: require('../../assets/ui/tabs/tab-today-active.png'),
  },
  Discover: {
    normal: require('../../assets/ui/tabs/tab-discover.png'),
    active: require('../../assets/ui/tabs/tab-discover-active.png'),
  },
  // Single state: white icon on the orange Start button.
  StartRide: {
    normal: require('../../assets/ui/tabs/tab-start-ride.png'),
    active: require('../../assets/ui/tabs/tab-start-ride.png'),
  },
  Club: {
    normal: require('../../assets/ui/tabs/tab-club.png'),
    active: require('../../assets/ui/tabs/tab-club-active.png'),
  },
  You: {
    normal: require('../../assets/ui/tabs/tab-you.png'),
    active: require('../../assets/ui/tabs/tab-you-active.png'),
  },
};

/**
 * Decorative tab icon: the accessible name lives on the tab's Pressable
 * (accessibilityLabel), so the image is hidden from assistive technology.
 */
export function ProductTabIcon({
  routeName,
  focused = false,
  size = 22,
}: ProductTabIconProps) {
  const icons = TAB_ICONS[routeName];
  return (
    <Image
      source={focused ? icons.active : icons.normal}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
