import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  Pressable,
  StyleSheet,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useI18n } from '../../../i18n/useI18n';
import { HapticService } from '../../../services/HapticService';
import { screenBrightness } from '../../../services/screenBrightness';
import { BrightnessBelt } from './BrightnessBelt';
import { BrightnessSun } from './BrightnessSun';
import { BELT_HEIGHT, KNOB, SUN, TRACK_BOTTOM, TRACK_HEIGHT, TRAVEL, knobAt, levelAt } from './beltGeometry';
import { useRideBrightness } from './useRideBrightness';

/** As long as "End". */
export const OPEN_HOLD_MS = 900;
export const IDLE_CLOSE_MS = 3000;
const GROW_MS = 180;
const SHRINK_MS = 150;
/** A gloved finger moves a little while it holds; further than this it was not a hold. */
const HOLD_SLOP = 48;
const READER_STEP = 0.1;
/** So close to the knob the finger has reached it. */
const REACH = 0.5;
/** A move smaller than this changes nothing. */
const SAME = 0.005;

interface Hold {
  x: number;
  y: number;
  /** Bottom of the sun button, in page coordinates. */
  bottom: number;
  open: boolean;
  /** The finger has reached the knob, which follows it from now on. */
  attached: boolean;
}

/**
 * What the phone says about itself. Without the brightness module (`on` false) nothing is listened
 * to: the ride screen then does exactly what it did before.
 */
function usePhone(on: boolean) {
  const [appActive, setAppActive] = useState(
    () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
  );
  const [screenReader, setScreenReader] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    if (!on) return undefined;
    let alive = true;
    const ask = (question: (() => Promise<boolean>) | undefined, answer: (value: boolean) => void) =>
      void Promise.resolve(question?.())
        .then((value) => {
          if (alive) answer(Boolean(value));
        })
        .catch(() => {});
    ask(AccessibilityInfo.isScreenReaderEnabled, setScreenReader);
    ask(AccessibilityInfo.isReduceMotionEnabled, setReduceMotion);
    const subs = [
      AppState.addEventListener('change', (state) => setAppActive(state === 'active')),
      AccessibilityInfo.addEventListener?.('screenReaderChanged', (value: boolean) => setScreenReader(value)),
      AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value: boolean) => setReduceMotion(value)),
    ];
    return () => {
      alive = false;
      subs.forEach((sub) => sub?.remove?.());
    };
  }, [on]);
  return { appActive, screenReader, reduceMotion };
}

interface Options {
  /** A ride is on the screen and not being ended. */
  active: boolean;
  isPaused: boolean;
  night: boolean;
}

/**
 * The sun button and its belt (#704, UKLAD-JAZDY-01 part B). Only the view of the ride screen:
 * it reads nothing of the ride and writes nothing about it.
 */
export function useBrightnessBelt({ active, isPaused, night }: Options) {
  const { t } = useI18n();
  const [available] = useState(screenBrightness.isAvailable);
  const { appActive, screenReader, reduceMotion } = usePhone(available);
  const inUse = active && appActive;
  const brightness = useRideBrightness(available, inUse, night);
  const enabled = inUse && available && !brightness.failed;
  const { min, start } = brightness;

  const [shown, setShown] = useState(false);
  /** What the phone shows on "Auto"; null when that is not known. */
  const [phoneLevel, setPhoneLevel] = useState<number | null>(null);
  const [holding, setHolding] = useState(false);
  const [grow] = useState(() => new Animated.Value(0));
  const [holdProgress] = useState(() => new Animated.Value(0));
  const [row, setRow] = useState({ x: 0, y: 0 });
  const [sunAt, setSunAt] = useState({ x: 0, y: 0 });
  // Out of use, and "Pause" or "Resume" (also from a screen reader, which puts no finger on
  // them), close the belt in the same frame.
  const [seen, setSeen] = useState({ enabled, isPaused });
  if (seen.enabled !== enabled || seen.isPaused !== isPaused) {
    setSeen({ enabled, isPaused });
    setShown(false);
    if (!enabled) setHolding(false);
  }

  const hold = useRef<Hold | null>(null);
  const holdTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** `waiting`: where the knob stands while a finger that came down elsewhere has not reached it. */
  const trackTouch = useRef<{ pageY: number; centre: number; waiting: number | null } | null>(null);

  const level = brightness.level ?? phoneLevel;
  /** Where the knob is, also between two moves of one frame. Unknown level: the start level. */
  const knob = useRef(start);
  useEffect(() => {
    knob.current = level == null ? start : Math.max(level, min);
  }, [level, min, start]);

  const clearIdle = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = null;
  }, []);

  const clearHold = useCallback(() => {
    holdTimers.current.forEach(clearTimeout);
    holdTimers.current = [];
    holdProgress.stopAnimation();
    holdProgress.setValue(0);
    setHolding(false);
  }, [holdProgress]);

  const closeNow = useCallback(() => {
    clearIdle();
    grow.stopAnimation();
    grow.setValue(0);
    setShown(false);
  }, [clearIdle, grow]);

  const close = useCallback(() => {
    clearIdle();
    if (reduceMotion) {
      closeNow();
      return;
    }
    Animated.timing(grow, { toValue: 0, duration: SHRINK_MS, useNativeDriver: false }).start(({ finished }) => {
      if (finished) setShown(false);
    });
  }, [clearIdle, closeNow, grow, reduceMotion]);

  const open = () => {
    grow.stopAnimation();
    setShown(true);
    if (reduceMotion) {
      grow.setValue(1);
      return;
    }
    Animated.timing(grow, {
      toValue: 1,
      duration: GROW_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // height
    }).start();
  };

  /** 3 s after the last touch; with a screen reader only the rider closes it. */
  const waitAndClose = () => {
    clearIdle();
    if (!screenReader) idleTimer.current = setTimeout(close, IDLE_CLOSE_MS);
  };
  /** A finger on the belt: it stays, and comes back when it was on its way down. */
  const touched = () => {
    clearIdle();
    open();
  };

  const readPhone = () => void screenBrightness.read().then(setPhoneLevel);

  const choose = (next: number) => {
    if (Math.abs(next - knob.current) < SAME) return;
    knob.current = next;
    brightness.setLevel(next);
  };

  const endHold = () => {
    const current = hold.current;
    hold.current = null;
    clearHold();
    if (current?.open) waitAndClose();
  };

  const sunHandlers = {
    onStartShouldSetResponder: () => enabled,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (event: GestureResponderEvent) => {
      const { pageX, pageY, locationY } = event.nativeEvent;
      const current: Hold = { x: pageX, y: pageY, bottom: pageY - locationY + SUN, open: false, attached: false };
      clearHold();
      hold.current = current;
      setHolding(true);
      readPhone();
      if (reduceMotion) {
        // Three steps instead of a smooth ring.
        holdTimers.current = [1, 2].map((step) =>
          setTimeout(() => holdProgress.setValue(step / 3), (OPEN_HOLD_MS * step) / 3),
        );
      } else {
        Animated.timing(holdProgress, {
          toValue: 1,
          duration: OPEN_HOLD_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        }).start();
      }
      holdTimers.current.push(
        setTimeout(() => {
          current.open = true;
          clearHold();
          HapticService.trigger('button_press');
          open();
        }, OPEN_HOLD_MS),
      );
    },
    onResponderMove: (event: GestureResponderEvent) => {
      const current = hold.current;
      if (!current) return;
      const { pageX, pageY } = event.nativeEvent;
      if (!current.open) {
        if (Math.hypot(pageX - current.x, pageY - current.y) > HOLD_SLOP) {
          hold.current = null;
          clearHold();
        }
        return;
      }
      const up = current.bottom - TRACK_BOTTOM - KNOB / 2 - pageY;
      // No jump: nothing changes until the finger gets to the knob.
      if (!current.attached) current.attached = up >= knobAt(knob.current, min) - REACH;
      if (current.attached) choose(levelAt(up, min));
    },
    onResponderRelease: endHold,
    onResponderTerminate: endHold,
  };

  const trackHandlers = {
    onStartShouldSetResponder: () => enabled,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (event: GestureResponderEvent) => {
      const { pageY, locationY } = event.nativeEvent;
      touched();
      // Centres are counted from the top of the track.
      const at = TRACK_HEIGHT - KNOB / 2 - knobAt(knob.current, min);
      // The knob is dragged from where it stands.
      if (Math.abs(locationY - at) <= KNOB / 2) trackTouch.current = { pageY, centre: at, waiting: null };
      // With an unknown level a touch elsewhere changes nothing until the finger reaches the knob.
      else if (level == null) trackTouch.current = { pageY, centre: locationY, waiting: at };
      // With a known one it moves the knob there.
      else {
        trackTouch.current = { pageY, centre: locationY, waiting: null };
        choose(levelAt(TRAVEL + KNOB / 2 - locationY, min));
      }
    },
    onResponderMove: (event: GestureResponderEvent) => {
      const touch = trackTouch.current;
      if (!touch) return;
      const centre = touch.centre + event.nativeEvent.pageY - touch.pageY;
      if (touch.waiting != null) {
        // Reached: the finger is on the knob or has passed it.
        if ((touch.centre - touch.waiting) * (centre - touch.waiting) > 0) return;
        touch.waiting = null;
      }
      choose(levelAt(TRAVEL + KNOB / 2 - centre, min));
    },
    onResponderRelease: waitAndClose,
    onResponderTerminate: waitAndClose,
  };

  const percent = (value: number) => `${Math.round(value * 100)}%`;

  /** Screen reader: up and down by 10 %. */
  const step = async (direction: 1 | -1) => {
    const from = brightness.level ?? (await screenBrightness.read()) ?? start;
    const next = Math.min(1, Math.max(min, from + direction * READER_STEP));
    knob.current = next;
    brightness.setLevel(next);
    AccessibilityInfo.announceForAccessibility?.(percent(next));
  };
  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (!enabled) return;
    const name = event.nativeEvent.actionName;
    if (name === 'increment') void step(1);
    else if (name === 'decrement') void step(-1);
    else if (name === 'activate') {
      readPhone();
      open();
      waitAndClose();
    }
  };

  useEffect(() => {
    if (enabled) return;
    hold.current = null;
    holdTimers.current.forEach(clearTimeout);
    holdTimers.current = [];
    holdProgress.stopAnimation();
    holdProgress.setValue(0);
  }, [enabled, holdProgress]);

  // A closed belt leaves no timer behind and grows from the sun again.
  useEffect(() => {
    if (shown) return;
    clearIdle();
    grow.setValue(0);
  }, [shown, clearIdle, grow]);

  useEffect(() => {
    if (screenReader) clearIdle();
  }, [screenReader, clearIdle]);

  useEffect(
    () => () => {
      clearIdle();
      holdTimers.current.forEach(clearTimeout);
    },
    [clearIdle],
  );

  const state = brightness.failed
    ? t.brightness.unavailable
    : brightness.level == null
      ? t.brightness.automatic
      : percent(brightness.level);
  const accessibility = {
    accessible: true,
    accessibilityRole: 'adjustable' as const,
    accessibilityLabel: `${t.brightness.label}, ${state}`,
    accessibilityState: { disabled: !enabled },
    accessibilityActions: [
      { name: 'activate', label: t.brightness.open },
      { name: 'increment' },
      { name: 'decrement' },
    ],
    onAccessibilityAction,
  };

  return {
    /** undefined: the phone cannot do it, and the row of actions stays as it was. */
    sun: available ? (
      <BrightnessSun
        night={night}
        dimmed={!enabled}
        progress={holding ? holdProgress : undefined}
        hint={t.brightness.hint}
        onLayout={(event: LayoutChangeEvent) => setSunAt(event.nativeEvent.layout)}
        {...accessibility}
        {...sunHandlers}
      />
    ) : undefined,
    open: shown,
    onRowLayout: (event: LayoutChangeEvent) => setRow(event.nativeEvent.layout),
    close,
    /** Under the actions: a touch anywhere else only closes the belt. */
    backdrop: shown ? (
      <Pressable
        testID="ride-brightness-backdrop"
        accessible={false}
        importantForAccessibility="no"
        style={StyleSheet.absoluteFill}
        onPress={close}
      />
    ) : null,
    belt: shown ? (
      <Animated.View
        testID="ride-brightness-belt"
        pointerEvents="box-none"
        style={[styles.belt, { left: row.x + sunAt.x, top: row.y + sunAt.y + SUN - BELT_HEIGHT }]}
      >
        <BrightnessBelt
          night={night}
          height={grow.interpolate({ inputRange: [0, 1], outputRange: [SUN, BELT_HEIGHT] })}
          level={level}
          knobUp={knobAt(level ?? start, min)}
          auto={brightness.level == null}
          labels={{ auto: t.brightness.auto, close: t.brightness.close }}
          onClose={screenReader ? close : undefined}
          onAuto={() => {
            brightness.setAuto();
            knob.current = start;
            setPhoneLevel(null);
            readPhone();
          }}
          onTouch={touched}
          onTouchDone={waitAndClose}
          track={{ ...accessibility, accessibilityValue: { text: state }, ...trackHandlers }}
        />
      </Animated.View>
    ) : null,
  };
}

const styles = StyleSheet.create({
  /** The frame keeps its place; the face inside grows up from the sun. */
  belt: { position: 'absolute', width: SUN, height: BELT_HEIGHT, justifyContent: 'flex-end' },
});
