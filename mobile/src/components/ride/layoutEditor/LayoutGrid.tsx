/**
 * The fields of one screen in the editor: tap, drag to move, drag the corner to resize.
 * Swiping between screens is off while editing; the arrows change the screen.
 */
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, type ScrollView } from 'react-native-gesture-handler';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import type { Guard } from '../../../ride/guard';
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
import { ALPINE_RIDE_SPEED_DAY } from '../../../theme/alpineIvoryParts';
import { RIDE_FIELD_FACE } from '../alpine/RideField';
import type { RideReading } from '../alpine/rideReading';
import { FieldTexts, type NumberField } from '../grid/RideGridField';
import { RideValue, type FieldValue } from '../grid/RideValue';
import { FIELD_PADDING, RIDE_SIDE } from '../grid/fieldSizes';
import { editorLook } from './editorLook';

/** How long a finger rests on a field before it lifts. */
export const LIFT_AFTER_MS = 300;
const HANDLE_DP = 48;

interface Drag {
  mode: 'move' | 'resize';
  index: number;
  x: number;
  y: number;
}

/** What the fields show and how. */
interface FieldLook {
  /** null: there is no ride. */
  reading: RideReading | null;
  elevationGainM: number;
  night: boolean;
  /** Catches what React does not: gestures, touches and timers. */
  guard: Guard;
}

interface LayoutGridProps extends FieldLook {
  layout: ScreenLayout;
  screen: number;
  grid: GridSize;
  onChange: (layout: ScreenLayout) => void;
  onOpenField: (index: number) => void;
  /** The list around the grid; it waits while a corner is pulled. */
  scrollRef: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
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

export function LayoutGrid({ layout, screen, grid, onChange, onOpenField, scrollRef, ...look }: LayoutGridProps) {
  const { guard, night } = look;
  const [drag, setDrag] = useState<Drag | null>(null);
  const fields = layout.screens[screen]!.fields;
  const preview = drag ? dragged(layout, screen, grid, drag) : layout;
  const previewFields = preview.screens[screen]!.fields;
  const rects = placeFields(previewFields, grid);
  const height = Math.max(grid.height, ...rects.map((r) => r.y + r.height));

  const pan = (mode: Drag['mode'], index: number, data: FieldData) => {
    const base = Gesture.Pan().withTestId(`layout-${mode}-${data}`).runOnJS(true);
    return (
      mode === 'move'
        ? base.activateAfterLongPress(LIFT_AFTER_MS)
        : base.minDistance(4).blocksExternalGesture(scrollRef as unknown as React.RefObject<React.ComponentType>)
    )
      .onUpdate(guard((e) => setDrag({ mode, index, x: e.translationX, y: e.translationY })))
      .onEnd(
        guard((e, success) => {
          if (!success) return;
          const next = dragged(layout, screen, grid, { mode, index, x: e.translationX, y: e.translationY });
          if (next !== layout) onChange(next);
        }),
      )
      .onFinalize(guard(() => setDrag(null)));
  };

  return (
    <View testID="layout-grid" style={{ width: grid.width, height }}>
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
                  {...look}
                  field={shown}
                  width={grid.width}
                  index={index}
                  count={fields.length}
                  onPress={() => onOpenField(index)}
                  onStep={(step) => onChange(moveField(layout, screen, index, index + step))}
                />
              </View>
            </GestureDetector>
            {field.data === 'map' || moving ? null : (
              <ResizeHandle gesture={pan('resize', index, field.data)} rect={rect} data={field.data} night={night} />
            )}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const place = (r: FieldRect) => ({ left: r.x, top: r.y, width: r.width, height: r.height });

/** For the finger only: the same change is made with the buttons of the field. */
function ResizeHandle({
  gesture,
  rect,
  data,
  night,
}: {
  gesture: ReturnType<typeof Gesture.Pan>;
  rect: FieldRect;
  data: FieldData;
  night: boolean;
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
        <View style={[styles.corner, { borderColor: editorLook(night).mark }]} />
      </View>
    </GestureDetector>
  );
}

interface CellProps extends FieldLook {
  field: Field;
  /** Of the whole grid. */
  width: number;
  index: number;
  count: number;
  onPress: () => void;
  onStep: (step: -1 | 1) => void;
}

function Cell({ reading, elevationGainM, ...props }: CellProps) {
  const { data } = props.field;
  if (data === 'map') return <CellFace {...props} value={null} />;
  return (
    <RideValue data={data} reading={reading} elevationGainM={elevationGainM} shown guard={props.guard}>
      {(value) => <CellFace {...props} value={value} />}
    </RideValue>
  );
}

function CellFace({
  field,
  value,
  width,
  index,
  count,
  night,
  guard,
  onPress,
  onStep,
}: Omit<CellProps, 'reading' | 'elevationGainM'> & {
  /** null: the map. */
  value: FieldValue | null;
}) {
  const { t } = useI18n();
  const copy = t.rideLayout;
  const { ink, mark, face } = editorLook(night);
  return (
    <Pressable
      testID={`layout-field-${field.data}`}
      accessibilityRole="button"
      accessibilityLabel={[
        copy.fields[field.data],
        value ? (value.spoken ?? [value.value, value.unit].filter(Boolean).join(' ')) : copy.mapPlaceholder,
        copy.sizes[field.size],
      ].join(', ')}
      accessibilityActions={[
        // Opens the field panel, where the size is chosen without a finger drag.
        { name: 'resize', label: copy.resize },
        ...(index > 0 ? [{ name: 'earlier', label: copy.moveEarlier }] : []),
        ...(index < count - 1 ? [{ name: 'later', label: copy.moveLater }] : []),
      ]}
      onAccessibilityAction={guard((e) => {
        if (e.nativeEvent.actionName === 'resize') onPress();
        else onStep(e.nativeEvent.actionName === 'earlier' ? -1 : 1);
      })}
      onPress={guard(onPress)}
      style={[styles.cell, night ? RIDE_FIELD_FACE.night : RIDE_FIELD_FACE.day, { borderColor: mark }]}
    >
      {value ? (
        // The texts are sized by the column of the ride screen; here the same row is a little narrower.
        <FieldTexts {...value} field={field as NumberField} column={width / (1 - 2 * RIDE_SIDE)} numbers={1} night={night} />
      ) : (
        <>
          <AlpineText maxFontSizeMultiplier={1.5} numberOfLines={1} color={ink}>
            {copy.fields.map}
          </AlpineText>
          <AlpineText maxFontSizeMultiplier={1.5} color={ink} style={styles.centred}>
            {copy.mapPlaceholder}
          </AlpineText>
        </>
      )}
      <View style={[styles.badge, { backgroundColor: mark }]} pointerEvents="none">
        <Image
          accessible={false}
          source={require('../../../../assets/ui/layout/ui-pencil.png')}
          style={[styles.pencil, { tintColor: face }]}
        />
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
    paddingHorizontal: FIELD_PADDING,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: ALPINE_RIDE_SPEED_DAY.radius,
  },
  centred: { textAlign: 'center' },
  badge: {
    position: 'absolute',
    // Half over the edge, as on the board, so it does not cover a longer name.
    top: -6,
    right: -4,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pencil: { width: 16, height: 16 },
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
  },
});
