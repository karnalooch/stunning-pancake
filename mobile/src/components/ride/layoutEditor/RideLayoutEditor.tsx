/**
 * Editor of the ride screen layout (UKLAD-JAZDY-02, MAPA-JAZDA-01), on sample data.
 *
 * Not reachable from the app yet: nothing imports it. Changes live in a draft;
 * only "Done" saves them, "Cancel" drops them. It never opens during a ride.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import { getAppStorage } from '../../../bootstrap/storage';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineButton } from '../../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { Row, Rows, SectionTitle } from '../../../presentation/alpine/AppParts';
import { alpineColumnWidth } from '../../../presentation/alpine/styleHelpers';
import {
  GRID_HEIGHT_BUDGET_DP,
  MAX_SCREENS,
  addField,
  addScreen,
  createDefaultScreenLayout,
  loadScreenLayout,
  moveField,
  removeField,
  removeScreen,
  resizeField,
  saveScreenLayout,
  setFieldData,
  type FieldData,
  type FieldSize,
  type ScreenKind,
  type ScreenLayout,
} from '../../../ride/screenLayout';
import { ALPINE_SCREEN_PADDING } from '../../../theme/alpineIvoryParts';
import { LayoutGrid, sampleText } from './LayoutGrid';

const SIZES: FieldSize[] = ['small', 'wide', 'large'];
const DATA: FieldData[] = ['speed', 'distance', 'time', 'avgSpeed', 'elevation', 'clock', 'battery', 'map'];
type Question = 'reset' | 'remove' | 'add';

export interface RideLayoutEditorProps {
  /** True while a ride is recording or paused: the editor then closes at once. */
  rideActive: boolean;
  onClose: () => void;
  storage?: Parameters<typeof loadScreenLayout>[0];
}

export function RideLayoutEditor(props: RideLayoutEditorProps) {
  const { rideActive, onClose } = props;
  useEffect(() => {
    if (rideActive) onClose();
  }, [rideActive, onClose]);
  return rideActive ? null : <Editor {...props} />;
}

function Editor({ onClose, storage = getAppStorage() }: RideLayoutEditorProps) {
  const { t, locale } = useI18n();
  const copy = t.rideLayout;
  const { width, fontScale = 1 } = useWindowDimensions();
  const [saved] = useState(() => loadScreenLayout(storage));
  const [draft, setDraft] = useState<ScreenLayout>(saved);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [failed, setFailed] = useState(false);

  const screen = Math.min(page, draft.screens.length - 1);
  const count = draft.screens.length;
  const fields = draft.screens[screen]!.fields;
  const column = alpineColumnWidth(width);
  const grid = {
    width: column * (1 - 2 * ALPINE_SCREEN_PADDING),
    // Larger text gets higher fields; the whole editor scrolls.
    height: GRID_HEIGHT_BUDGET_DP * Math.min(Math.max(fontScale, 1), 1.4),
  };

  const swipe = useCallback(
    (step: -1 | 1) => setPage((p) => Math.max(0, Math.min(count - 1, p + step))),
    [count],
  );

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (question) setQuestion(null);
      else if (selected !== null) setSelected(null);
      else onClose();
      return true;
    });
    return () => back.remove();
  }, [question, selected, onClose]);

  const done = () => {
    // Nothing changed, nothing written: a layout of a newer app version stays.
    if (draft !== saved) {
      try {
        saveScreenLayout(storage, draft);
      } catch {
        setFailed(true);
        return;
      }
    }
    onClose();
  };

  const button = (testID: string, label: string, onPress: () => void, disabled = false) => (
    <AlpineButton
      testID={testID}
      tone="secondary"
      arrow={false}
      label={label}
      disabled={disabled}
      onPress={onPress}
      style={styles.button}
    />
  );
  const pair = (first: React.ReactNode, second: React.ReactNode) => (
    <View style={styles.pair}>
      <View style={styles.half}>{first}</View>
      <View style={styles.half}>{second}</View>
    </View>
  );

  if (question) {
    const answer = (layout: ScreenLayout, show: number) => {
      setDraft(layout);
      setPage(show);
      setQuestion(null);
    };
    const add = (kind: ScreenKind) => answer(addScreen(draft, kind), count);
    return (
      <AlpineScreen key="question" testID="layout-question">
        <AlpineText variant="title" maxFontSizeMultiplier={1.4} style={styles.gap}>
          {question === 'add'
            ? copy.newScreen
            : question === 'reset'
              ? copy.resetTitle
              : copy.removeScreenTitle.replace('{n}', String(screen + 1))}
        </AlpineText>
        {question === 'add' ? null : (
          <AlpineText style={styles.gap}>{question === 'reset' ? copy.resetBody : copy.removeScreenBody}</AlpineText>
        )}
        <View style={styles.stack}>
          {question === 'add' ? (
            <>
              {button('layout-add-numbers', copy.numbersScreen, () => add('numbers'))}
              {button('layout-add-map', copy.mapScreen, () => add('map'))}
            </>
          ) : question === 'reset' ? (
            button('layout-confirm', copy.restore, () => answer(createDefaultScreenLayout(), 0))
          ) : (
            button('layout-confirm', copy.remove, () =>
              answer(removeScreen(draft, screen), Math.max(0, screen - 1)),
            )
          )}
          {button('layout-dismiss', copy.cancel, () => setQuestion(null))}
        </View>
      </AlpineScreen>
    );
  }

  const field = selected === null ? undefined : fields[selected];
  if (field && selected !== null) {
    const spare = DATA.find((data) => addField(draft, screen, { data, size: 'small' }) !== draft);
    const refused = SIZES.some((size) => size !== field.size && resizeField(draft, screen, selected, size) === draft);
    const move = (step: -1 | 1) => {
      const next = moveField(draft, screen, selected, selected + step);
      if (next === draft) return;
      setDraft(next);
      setSelected(selected + step);
    };
    const canMove = (step: -1 | 1) => moveField(draft, screen, selected, selected + step) !== draft;
    return (
      // The keys give every view its own scroll position.
      <AlpineScreen key="field" testID="layout-field-panel">
        {button('layout-back', t.auth.backToWelcome, () => setSelected(null))}
        <AlpineText variant="title" maxFontSizeMultiplier={1.4} style={styles.gap}>
          {`${copy.field}: ${copy.fields[field.data]}`}
        </AlpineText>
        <SectionTitle>{copy.size}</SectionTitle>
        <Rows>
          {SIZES.map((size) => {
            const fits = size === field.size || resizeField(draft, screen, selected, size) !== draft;
            return (
              <Row
                key={size}
                testID={`layout-size-${size}`}
                label={copy.sizes[size]}
                checked={size === field.size}
                value={size === field.size ? '✓' : fits ? undefined : '—'}
                spokenValue={size === field.size || fits ? undefined : copy.noRoom}
                onPress={fits ? () => setDraft(resizeField(draft, screen, selected, size)) : undefined}
              />
            );
          })}
        </Rows>
        {refused && field.data !== 'map' ? <AlpineText style={styles.gap}>{copy.noRoom}</AlpineText> : null}
        <View style={styles.stack}>
          {pair(
            button('layout-earlier', copy.moveEarlier, () => move(-1), !canMove(-1)),
            button('layout-later', copy.moveLater, () => move(1), !canMove(1)),
          )}
          {pair(
            button(
                'layout-add-field',
                copy.addField,
                () => {
                  setDraft(addField(draft, screen, { data: spare!, size: 'small' }));
                  setSelected(fields.length);
                },
                !spare,
              ),
            button(
                'layout-remove-field',
                copy.removeField,
                () => {
                  setDraft(removeField(draft, screen, selected));
                  setSelected(null);
                },
                removeField(draft, screen, selected) === draft,
              ),
          )}
        </View>
        <SectionTitle>{copy.data}</SectionTitle>
        <Rows>
          {DATA.map((data) => {
            const next = setFieldData(draft, screen, selected, data);
            const current = data === field.data;
            const sample = data === 'map' ? null : sampleText(data, locale);
            const shown = sample ? [sample.value, sample.unit].filter(Boolean).join(' ') : copy.largeOnly;
            return (
              <Row
                key={data}
                testID={`layout-data-${data}`}
                label={copy.fields[data]}
                value={current ? `${shown} ✓` : shown}
                checked={current}
                onPress={
                  current || next === draft
                    ? undefined
                    : () => {
                        setDraft(next);
                        setSelected(next.screens[screen]!.fields.findIndex((f) => f.data === data));
                      }
                }
              />
            );
          })}
        </Rows>
      </AlpineScreen>
    );
  }

  return (
    <AlpineScreen key="editor" testID="layout-editor">
      <AlpineText variant="title" maxFontSizeMultiplier={1.4}>
        {copy.title}
      </AlpineText>
      <AlpineText style={styles.gap}>{copy.sample}</AlpineText>
      <LayoutGrid
        layout={draft}
        screen={screen}
        grid={grid}
        onChange={setDraft}
        onOpenField={setSelected}
        onSwipe={swipe}
      />
      <View style={styles.stack}>
        <AlpineText variant="label" accessibilityLiveRegion="polite" style={styles.centred}>
          {copy.screenOf.replace('{n}', String(screen + 1)).replace('{count}', String(count))}
        </AlpineText>
        {pair(
          button('layout-previous', copy.previous, () => swipe(-1), screen === 0),
          button('layout-next', copy.next, () => swipe(1), screen === count - 1),
        )}
        {pair(
          button('layout-add-screen', copy.addScreen, () => setQuestion('add'), count >= MAX_SCREENS),
          button('layout-remove-screen', copy.removeScreen, () => setQuestion('remove'), count <= 1),
        )}
        <AlpineText>{copy.hint}</AlpineText>
        {button('layout-reset', copy.reset, () => setQuestion('reset'))}
        {failed ? <AlpineText accessibilityLiveRegion="assertive">{copy.saveFailed}</AlpineText> : null}
        {button('layout-cancel', copy.cancel, onClose)}
        <AlpineButton testID="layout-done" arrow={false} label={copy.done} onPress={done} />
      </View>
    </AlpineScreen>
  );
}

const styles = StyleSheet.create({
  gap: { marginBottom: 12 },
  centred: { textAlign: 'center' },
  stack: { gap: 10, marginTop: 12, marginBottom: 12 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Side by side when the words fit, otherwise one under the other.
  half: { flexGrow: 1, flexBasis: 140 },
  button: { minHeight: 48, paddingHorizontal: 12 },
});
