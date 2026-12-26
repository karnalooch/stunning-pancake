/** Building blocks of the entry screens (WEJSCIE-01, #470): layout and look only, no app logic. */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Pressable,
  StatusBar,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type ScrollView,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useMotionPolicy } from '../../hooks/useMotionPolicy';
import { APP_BRAND_NAME } from '../../theme/brand';
import { ALPINE_DAY, ALPINE_FONT_FAMILY, ALPINE_NIGHT_RIDE, ALPINE_RADIUS, ALPINE_TYPE } from '../../theme/alpineIvory';
import { ALPINE_ENTRY, ALPINE_NOTICE, ALPINE_TITLE_LINE_HEIGHT } from '../../theme/alpineIvoryParts';
import { AlpineRevealContext, AlpineScreen } from '../alpine/AlpineScreen';
import { AlpineText } from '../alpine/AlpineText';
import { AlpineTile } from '../alpine/AlpineTile';
import { ALPINE_HERO, ALPINE_LOGO, ALPINE_STATUS_ICONS, getAlpineIcon } from '../alpine/icons';
import { alpineColumnWidth, alpineGradient, alpineShadow } from '../alpine/styleHelpers';

const LOGO_RATIO = 524 / 120;
const HERO_RATIO = 908 / 606;
const CHOICE_GAP = 10;

export function useEntryLayout() {
  const { width, height, fontScale } = useWindowDimensions();
  const column = alpineColumnWidth(width);
  const side = column * ALPINE_ENTRY.sidePadding;
  return {
    column,
    side,
    height,
    /** Enlarged text on a narrow screen: less room beside the text. */
    narrow: width < 320 * fontScale,
    /** Two equal tiles fit side by side (`minmax(8.2rem, 1fr)`). */
    twoColumns: 2 * 131.2 * fontScale + 12 <= column - 2 * side,
  };
}

interface EntryScreenProps {
  children?: React.ReactNode;
  testID?: string;
  contentStyle?: StyleProp<ViewStyle>;
  scrollRef?: React.Ref<ScrollView>;
}

/** The page. It ends above the keyboard, so the field and the buttons can always be scrolled to. */
export function EntryScreen({ children, testID, contentStyle, scrollRef }: EntryScreenProps) {
  const { side } = useEntryLayout();
  return (
    <KeyboardAvoidingView style={styles.keyboard} behavior="padding">
      <StatusBar barStyle="dark-content" />
      <AlpineScreen
        testID={testID}
        scrollRef={scrollRef}
        contentStyle={[styles.page, { paddingHorizontal: side }, contentStyle]}
      >
        {children}
      </AlpineScreen>
    </KeyboardAvoidingView>
  );
}

export function EntryLogo({ width, style }: { width: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={APP_BRAND_NAME} style={style}>
      <Image source={ALPINE_LOGO} resizeMode="contain" style={{ width, height: width / LOGO_RATIO }} />
    </View>
  );
}

/** Cyclist illustration, cropped around the rider and faded into the page at the top and bottom. */
export function EntryHero({
  width,
  height,
  focusY,
  label,
  testID,
  source = ALPINE_HERO,
}: {
  width: number;
  height: number;
  focusY: number;
  source?: ImageSourcePropType;
  /** Omitted when the picture only decorates the screen. */
  label?: string;
  testID?: string;
}) {
  const imageWidth = Math.max(width, height * HERO_RATIO);
  const imageHeight = imageWidth / HERO_RATIO;
  return (
    <View
      testID={testID}
      accessible={label != null}
      accessibilityRole={label != null ? 'image' : undefined}
      accessibilityLabel={label}
      importantForAccessibility={label != null ? 'yes' : 'no-hide-descendants'}
      style={[styles.hero, { width, height }]}
    >
      <Image
        source={source}
        style={[
          styles.heroImage,
          {
            width: imageWidth,
            height: imageHeight,
            left: (width - imageWidth) * 0.68,
            top: (height - imageHeight) * focusY,
          },
        ]}
      />
      <View style={[StyleSheet.absoluteFill, alpineGradient(ALPINE_ENTRY.heroFade)]} />
    </View>
  );
}

export function EntryTitle({
  children,
  style,
  maxFontSizeMultiplier,
}: {
  children: string;
  style?: StyleProp<TextStyle>;
  maxFontSizeMultiplier?: number;
}) {
  const { column } = useEntryLayout();
  const { minPx, cqw, maxPx } = ALPINE_ENTRY.title;
  const size = Math.min(Math.max(minPx, column * cqw), maxPx);
  return (
    <AlpineText
      variant="title"
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        { fontSize: size, lineHeight: size * ALPINE_TITLE_LINE_HEIGHT, letterSpacing: size * ALPINE_TYPE.trackingDisplay },
        style,
      ]}
    >
      {children}
    </AlpineText>
  );
}

export function EntryHeading({
  eyebrow,
  title,
  body,
  centered = false,
}: {
  eyebrow?: string;
  title: string;
  body: string;
  centered?: boolean;
}) {
  const align = centered ? styles.centered : null;
  return (
    <View style={styles.heading}>
      {eyebrow ? (
        <AlpineText variant="label" color={ALPINE_DAY.label} style={[styles.eyebrow, align]}>
          {eyebrow}
        </AlpineText>
      ) : null}
      <EntryTitle style={align}>{title}</EntryTitle>
      <AlpineText style={[styles.headingBody, align]}>{body}</AlpineText>
    </View>
  );
}

/** Underlined text action (48 dp high). */
export function EntryLink({
  label,
  onPress,
  disabled = false,
  bold = false,
  accessibilityLabel,
  testID,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  bold?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed ? styles.pressed : null, style]}
    >
      <AlpineText
        variant={bold ? 'label' : 'body'}
        color={disabled ? ALPINE_DAY.disabledInk : ALPINE_DAY.inkButton}
        style={styles.linkText}
      >
        {label}
      </AlpineText>
    </Pressable>
  );
}

export function EntryBackRow({
  label,
  onPress,
  right,
  night = false,
}: {
  label: string;
  onPress: () => void;
  /** Takes the place of the logo. */
  right?: React.ReactNode;
  /** In the colours of a ride at night, without the logo, which is only for a light page. */
  night?: boolean;
}) {
  return (
    <View style={[styles.top, right ? styles.topAsOnTabs : null]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.back, pressed ? styles.pressed : null]}
      >
        <Image source={getAlpineIcon(night ? 'night' : 'day', 'ui-arrow-left')} style={styles.icon} />
        <AlpineText variant="label" color={night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.inkButton}>
          {label}
        </AlpineText>
      </Pressable>
      {right ?? (night ? null : <EntryLogo width={150} />)}
    </View>
  );
}

export function EntrySteps({
  step,
  name,
  counter,
  progressLabel,
}: {
  step: 1 | 2 | 3;
  name: string;
  counter: string;
  progressLabel: string;
}) {
  return (
    <>
      <View style={styles.top}>
        <EntryLogo width={150} />
      </View>
      <View style={styles.stepRow}>
        <AlpineText variant="label" style={styles.stepText}>
          {name}
        </AlpineText>
        <AlpineText variant="label" style={styles.stepText}>
          {counter}
        </AlpineText>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={progressLabel}
        accessibilityValue={{ min: 0, max: 3, now: step }}
        style={styles.track}
      >
        <View style={[styles.trackFill, { width: `${(step / 3) * 100}%` }]} />
      </View>
    </>
  );
}

export interface EntryFieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  /** Control inside the field, on the right. */
  trailing?: React.ReactNode;
}

/** The button that ends the form; kept in view together with the field being filled. */
export const EntrySubmitContext = createContext<React.RefObject<View | null> | null>(null);

export function EntryField({ label, error, trailing, style, onFocus, onBlur, ...input }: EntryFieldProps) {
  const [focused, setFocused] = useState(false);
  const ref = useRef<View>(null);
  const submit = useContext(EntrySubmitContext);
  const { follow, release } = useContext(AlpineRevealContext);
  return (
    <View ref={ref} collapsable={false}>
      {/* The input carries the same name; reading it twice would only slow the rider down. */}
      <AlpineText variant="label" style={styles.fieldLabel} importantForAccessibility="no">
        {label}
      </AlpineText>
      <View
        style={[
          styles.field,
          error ? styles.fieldInvalid : null,
          focused ? styles.fieldFocused : null,
        ]}
      >
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? undefined}
          {...input}
          onFocus={(event) => {
            setFocused(true);
            if (ref.current && submit?.current) follow(ref.current, submit.current);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            if (ref.current) release(ref.current);
            onBlur?.(event);
          }}
          style={[styles.input, style]}
        />
        {trailing}
      </View>
      {error ? (
        <AlpineText
          variant="label"
          color={ALPINE_DAY.error}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.fieldError}
        >
          {error}
        </AlpineText>
      ) : null}
    </View>
  );
}

/** Ring before a progress text. Decoration: the text carries the meaning; it stands still with reduced motion. */
function LoadingRing() {
  const { fontScale } = useWindowDimensions();
  const { allowSpriteAnim } = useMotionPolicy();
  const [turn] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!allowSpriteAnim) return undefined;
    const loop = Animated.loop(
      Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [allowSpriteAnim, turn]);
  const size = 16 * fontScale;
  return (
    <Animated.View
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
        },
      ]}
    />
  );
}

export function EntryProgress({ text, testID }: { text: string; testID?: string }) {
  return (
    <View testID={testID} accessible accessibilityLabel={text} accessibilityLiveRegion="polite" style={styles.progress}>
      <LoadingRing />
      <AlpineText style={styles.shrink}>{text}</AlpineText>
    </View>
  );
}

/** Text with a bar on the left; `error` adds the frame and announces the message. */
export function EntryNotice({
  children,
  error = false,
  live = true,
  testID,
  style,
}: {
  children: React.ReactNode;
  error?: boolean;
  /** `false` when the message is already announced another way. */
  live?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      testID={testID}
      accessibilityRole={error ? 'alert' : undefined}
      accessibilityLiveRegion={!live ? 'none' : error ? 'assertive' : 'polite'}
      style={[styles.notice, error ? styles.noticeError : null, style]}
    >
      {children}
    </View>
  );
}

/** Message over a form: icon, what happened, what to do, OK. */
export function EntryMessage({
  title,
  body,
  icon,
  dismissLabel,
  onDismiss,
  testID,
}: {
  title: string;
  body?: string;
  icon: keyof typeof ALPINE_STATUS_ICONS;
  dismissLabel: string;
  onDismiss?: () => void;
  testID?: string;
}) {
  const { narrow } = useEntryLayout();
  const dismiss = onDismiss ? (
    <EntryLink label={dismissLabel} onPress={onDismiss} bold style={narrow ? styles.dismissBelow : styles.dismiss} />
  ) : null;
  return (
    <EntryNotice error testID={testID} style={styles.message}>
      <Image source={ALPINE_STATUS_ICONS[icon]} style={styles.messageIcon} />
      <View style={styles.messageText}>
        <AlpineText variant="label">{title}</AlpineText>
        {body ? <AlpineText>{body}</AlpineText> : null}
        {narrow ? dismiss : null}
      </View>
      {narrow ? null : dismiss}
    </EntryNotice>
  );
}

export interface EntryChoice {
  key: string;
  label: string;
}

export function EntryChoices({
  items,
  selectedKey,
  onSelect,
  grid = false,
}: {
  items: readonly EntryChoice[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  grid?: boolean;
}) {
  const { column, side, twoColumns } = useEntryLayout();
  // A lone city fills the row, a pair shares it.
  const width = grid && twoColumns && items.length > 1 ? Math.floor((column - 2 * side - CHOICE_GAP) / 2) : '100%';
  return (
    <View style={[styles.choices, grid ? styles.choicesGrid : null]}>
      {items.map((item) => {
        const selected = item.key === selectedKey;
        return (
          <AlpineTile
            key={item.key}
            onPress={() => onSelect(item.key)}
            accessibilityLabel={item.label}
            accessibilityState={{ selected }}
            style={[
              styles.choice,
              { width },
              selected ? styles.choiceSelected : null,
            ]}
          >
            <AlpineText variant="label" color={ALPINE_DAY.inkButton} style={styles.choiceLabel}>
              {item.label}
            </AlpineText>
            {selected ? <Image source={getAlpineIcon('day', 'ui-check')} style={styles.icon} /> : null}
          </AlpineTile>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  keyboard: { flex: 1, backgroundColor: ALPINE_DAY.bgBottom },
  page: { paddingTop: 0, paddingBottom: 16 },
  hero: { overflow: 'hidden' },
  heroImage: { position: 'absolute' },
  heading: { marginBottom: 12 },
  headingBody: { marginTop: 12 },
  centered: { textAlign: 'center' },
  eyebrow: {
    ...ALPINE_ENTRY.eyebrow,
    lineHeight: ALPINE_ENTRY.eyebrow.fontSize * ALPINE_TYPE.leadingBody,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  link: { minHeight: 48, minWidth: 48, padding: 8, alignItems: 'center', justifyContent: 'center' },
  linkText: { textDecorationLine: 'underline', textAlign: 'center' },
  pressed: { opacity: 0.7 },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 16,
    minHeight: 56,
    marginBottom: 8,
  },
  /** A 48 dp button here stands exactly where the headers of the tabs have it. */
  topAsOnTabs: { paddingVertical: 12 },
  back: {
    minHeight: 48,
    minWidth: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingRight: 8,
    marginLeft: -6,
  },
  icon: { width: 24, height: 24 },
  stepRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16 },
  stepText: { fontSize: 15.04, lineHeight: 15.04 * ALPINE_TYPE.leadingBody },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: ALPINE_DAY.line,
    marginTop: 6.4,
    marginBottom: 21.6,
    overflow: 'hidden',
  },
  trackFill: { height: '100%', borderRadius: 3, backgroundColor: ALPINE_DAY.label },
  fieldLabel: { marginBottom: 4.8 },
  field: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: ALPINE_DAY.fieldBorder,
    borderRadius: ALPINE_RADIUS.field,
    backgroundColor: ALPINE_DAY.field,
  },
  fieldInvalid: { borderColor: ALPINE_DAY.error, ...alpineShadow([ALPINE_ENTRY.fieldInvalidRing]) },
  fieldFocused: {
    outlineStyle: 'solid',
    outlineColor: ALPINE_DAY.focus,
    outlineWidth: ALPINE_ENTRY.focusRing.width,
    outlineOffset: ALPINE_ENTRY.focusRing.offset,
  },
  input: {
    flex: 1,
    // Or a long label next to it leaves the field at large text.
    minWidth: 0,
    minHeight: 46,
    paddingVertical: ALPINE_ENTRY.fieldPad.vertical,
    paddingHorizontal: ALPINE_ENTRY.fieldPad.horizontal,
    color: ALPINE_DAY.ink,
    fontFamily: ALPINE_FONT_FAMILY.regular,
    fontSize: 16,
  },
  fieldError: { fontSize: 12.8, lineHeight: 12.8 * ALPINE_TYPE.leadingBody, marginTop: 5.6 },
  ring: { borderWidth: 2, borderColor: ALPINE_DAY.label, borderTopColor: 'transparent' },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
  notice: {
    borderLeftWidth: ALPINE_NOTICE.borderLeftWidth,
    borderColor: ALPINE_DAY.label,
    backgroundColor: ALPINE_DAY.bgTop,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  noticeError: { borderWidth: 1, borderLeftWidth: ALPINE_NOTICE.borderLeftWidth, borderColor: ALPINE_DAY.error },
  message: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 16 },
  messageIcon: { width: 24, height: 24, marginTop: 9.6 },
  messageText: { flex: 1, paddingVertical: 7.2 },
  dismiss: { alignSelf: 'flex-start' },
  dismissBelow: { alignSelf: 'flex-start', alignItems: 'flex-start', paddingHorizontal: 0 },
  choices: { gap: CHOICE_GAP, marginBottom: 16 },
  choicesGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  choice: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 13.6,
  },
  choiceSelected: alpineShadow([ALPINE_ENTRY.pickRing, { x: 0, y: 2, blur: 3, color: '#55341655' }]),
  choiceLabel: { flexShrink: 1 },
});
