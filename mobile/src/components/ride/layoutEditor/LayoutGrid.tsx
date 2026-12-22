/** The fields of one screen in the editor: tap, drag to move, drag the corner to resize. */
import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { alpineGradient, alpineShadow } from '../../../presentation/alpine/styleHelpers';
import {
  dropIndex,
  moveField,
  placeFields,
  resizeField,
  sizeForDrag,
  type Field,
  type FieldData,
  type FieldRect,
  type GridSize,
  type ScreenLayout,
} from '../../../ride/screenLayout';
import { ALPINE_DAY, ALPINE_FONT_FAMILY } from '../../../theme/alpineIvory';
import { ALPINE_RIDE_SPEED_DAY } from '../../../theme/alpineIvoryParts';

/** How long a finger rests on a field before it lifts. */
export const LIFT_AFTER_MS = 300;
/** A swipe across the fields this long changes the screen. */
export const SWIPE_DP = 60;
const HANDLE_DP = 48;

/** Made-up numbers: the editor never reads the ride. */
const SAMPLES: Record<Exclude<FieldData, 'map'>, { value: string; unit?: string }> = {
  speed: { value: '27.5', unit: 'km/h' },
  avgSpeed: { value: '23.1', unit: 'km/h' },
  distance: { value: '32.4', unit: 'km' },
  time: { value: '01:24:36' },
  elevation: { value: '184', unit: 'm' },
  clock: { value: '14:32' },
  battery: { value: '76', unit: '%' },
};

export function sampleText(data: Exclude<FieldData, 'map'>, locale: string): { value: string; unit?: string } {
  const { value, unit } = SAMPLES[data];
  return { value: locale === 'pl' ? value.replace('.', ',') : value, unit };
}

interface Drag {
  mode: 'move' | 'resize';
  index: number;
  x: number;
  y: number;
}

interface LayoutGridProps {
  layout: ScreenLayout;
  screen: number;
  grid: GridSize;
  onChange: (layout: ScreenLayout) => void;
  onOpenField: (index: number) => void;
  onSwipe: (step: -1 | 1) => void;
}

/** The layout a drag would leave behind; the unchanged one when it is not allowed. */
function dragged(layout: ScreenLayout, screen: number, grid: GridSize, drag: Drag): ScreenLayout {
  const fields = layout.screens[screen]!.fields;
  if (drag.mode === 'resize') {
    return resizeField(layout, screen, drag.index, sizeForDrag(fields[drag.index]!.size, drag, grid.width));
  }
  const rect = placeFields(fields, grid)[drag.index]!;
  const point = { x: rect.x + rect.width / 2 + drag.x, y: rect.y + rect.height / 2 + drag.y };
  return moveField(layout, screen, drag.index, dropIndex(fields, drag.index, point, grid));
}

export function LayoutGrid({ layout, screen, grid, onChange, onOpenField, onSwipe }: LayoutGridProps) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const fields = layout.screens[screen]!.fields;
  const preview = drag ? dragged(layout, screen, grid, drag) : layout;
  const previewFields = preview.screens[screen]!.fields;
  const rects = placeFields(previewFields, grid);
  const height = Math.max(grid.height, ...rects.map((r) => r.y + r.height));

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .withTestId('layout-swipe')
        .runOnJS(true)
        .activeOffsetX([-24, 24])
        .failOffsetY([-16, 16])
        .onEnd((e) => {
          if (Math.abs(e.translationX) >= SWIPE_DP) onSwipe(e.translationX < 0 ? 1 : -1);
        }),
    [onSwipe],
  );

  const pan = (mode: Drag['mode'], index: number, data: FieldData) => {
    const base = Gesture.Pan().withTestId(`layout-${mode}-${data}`).runOnJS(true);
    return (mode === 'move' ? base.activateAfterLongPress(LIFT_AFTER_MS) : base.minDistance(4))
      .onUpdate((e) => setDrag({ mode, index, x: e.translationX, y: e.translationY }))
      .onEnd((e, success) => {
        if (!success) return;
        const next = dragged(layout, screen, grid, { mode, index, x: e.translationX, y: e.translationY });
        if (next !== layout) onChange(next);
      })
      .onFinalize(() => setDrag(null));
  };

  return (
    <GestureDetector gesture={swipe}>
      <View testID="layout-grid" collapsable={false} style={{ width: grid.width, height }}>
        {fields.map((field, index) => {
          const moving = drag?.mode === 'move' && drag.index === index;
          let rect = rects.find((r) => r.data === field.data)!;
          if (moving) {
            // The lifted field follows the finger; the others already make room.
            const start = placeFields(fields, grid)[index]!;
            rect = { ...start, x: start.x + drag.x, y: start.y + drag.y };
          }
          const shown = previewFields.find((f) => f.data === field.data)!;
          return (
            <React.Fragment key={field.data}>
              <GestureDetector gesture={pan('move', index, field.data)}>
                <View collapsable={false} style={[styles.slot, place(rect), moving ? styles.lifted : null]}>
                  <Cell
                    field={shown}
                    index={index}
                    count={fields.length}
                    onPress={() => onOpenField(index)}
                    onStep={(step) => onChange(moveField(layout, screen, index, index + step))}
                  />
                </View>
              </GestureDetector>
              {field.data === 'map' || moving ? null : (
                <ResizeHandle gesture={pan('resize', index, field.data)} rect={rect} data={field.data} />
              )}
            </React.Fragment>
          );
        })}
      </View>
    </GestureDetector>
  );
}

const place = (r: FieldRect) => ({ left: r.x, top: r.y, width: r.width, height: r.height });

/** For the finger only: the same change is made with the buttons of the field. */
function ResizeHandle({
  gesture,
  rect,
  data,
}: {
  gesture: ReturnType<typeof Gesture.Pan>;
  rect: FieldRect;
  data: FieldData;
}) {
  return (
    <GestureDetector gesture={gesture}>
      <View
        testID={`layout-handle-${data}`}
        collapsable={false}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[styles.handle, { left: rect.x + rect.width - HANDLE_DP, top: rect.y + rect.height - HANDLE_DP }]}
      >
        <View style={styles.corner} />
      </View>
    </GestureDetector>
  );
}

function Cell({
  field,
  index,
  count,
  onPress,
  onStep,
}: {
  field: Field;
  index: number;
  count: number;
  onPress: () => void;
  onStep: (step: -1 | 1) => void;
}) {
  const { t, locale } = useI18n();
  const { fontScale = 1 } = useWindowDimensions();
  const copy = t.rideLayout;
  const short = fontScale > 1 ? (copy.shortFields as Partial<Record<FieldData, string>>)[field.data] : undefined;
  const sample = field.data === 'map' ? null : sampleText(field.data, locale);
  const large = field.size === 'large';
  return (
    <Pressable
      testID={`layout-field-${field.data}`}
      accessibilityRole="button"
      accessibilityLabel={[
        copy.fields[field.data],
        sample ? [sample.value, sample.unit].filter(Boolean).join(' ') : copy.mapPlaceholder,
        copy.sizes[field.size],
      ].join(', ')}
      accessibilityActions={[
        ...(index > 0 ? [{ name: 'earlier', label: copy.moveEarlier }] : []),
        ...(index < count - 1 ? [{ name: 'later', label: copy.moveLater }] : []),
      ]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'earlier' ? -1 : 1)}
      onPress={onPress}
      style={styles.cell}
    >
      <AlpineText maxFontSizeMultiplier={1.5} numberOfLines={1} style={styles.centred}>
        {short ?? copy.fields[field.data]}
      </AlpineText>
      {sample ? (
        <AlpineText
          maxFontSizeMultiplier={1.15}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.value, large ? styles.large : null]}
        >
          {sample.value}
          {sample.unit ? <AlpineText style={styles.unit}>{` ${sample.unit}`}</AlpineText> : null}
        </AlpineText>
      ) : (
        <AlpineText maxFontSizeMultiplier={1.5} style={styles.centred}>
          {copy.mapPlaceholder}
        </AlpineText>
      )}
      <View style={styles.badge} pointerEvents="none">
        <Image accessible={false} source={require('../../../../assets/ui/layout/ui-pencil.png')} style={styles.pencil} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute' },
  lifted: { zIndex: 2, transform: [{ rotate: '-2deg' }], opacity: 0.92 },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: ALPINE_DAY.label,
    borderRadius: ALPINE_RIDE_SPEED_DAY.radius,
    ...alpineGradient(ALPINE_RIDE_SPEED_DAY.face),
    ...alpineShadow([ALPINE_RIDE_SPEED_DAY.shadow]),
  },
  centred: { textAlign: 'center' },
  value: {
    fontFamily: ALPINE_FONT_FAMILY.bold,
    fontSize: 36,
    lineHeight: 44,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  large: { fontSize: 72, lineHeight: 84 },
  unit: { fontSize: 14 },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ALPINE_DAY.label,
  },
  pencil: { width: 16, height: 16, tintColor: ALPINE_DAY.field },
  handle: {
    position: 'absolute',
    width: HANDLE_DP,
    height: HANDLE_DP,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    padding: 8,
  },
  corner: {
    width: 18,
    height: 18,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderBottomRightRadius: 8,
    borderColor: ALPINE_DAY.label,
  },
});
