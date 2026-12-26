/** Pieces shared by the ALPINE IVORY screens behind the sign-in. */
import React, { useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import type { RideEdgeMessage } from '../../services/apiRetry';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../../theme/alpineIvory';
import { ALPINE_TITLE_MAX_SCALE, ALPINE_TODAY } from '../../theme/alpineIvoryParts';
import { EntryBackRow, EntryLink, EntryLogo, EntryNotice, EntryProgress } from '../entry/parts';
import { AlpineButton } from './AlpineButton';
import { AlpineRevealContext, AlpineScreen } from './AlpineScreen';
import { AlpineText } from './AlpineText';
import { AlpineTile } from './AlpineTile';
import { SettingsButton } from './SettingsButton';
import { getAlpineIcon } from './icons';
import { alpineGradient } from './styleHelpers';

export function SectionTitle({ children, color }: { children: string; color?: string }) {
  return (
    <AlpineText variant="label" color={color} accessibilityRole="header" style={styles.section}>
      {children}
    </AlpineText>
  );
}

/** Screen opened from another one: way back, title, content. */
export function SubScreen({
  title,
  onBack,
  testID,
  night = false,
  children,
}: {
  title: string;
  onBack: () => void;
  testID: string;
  /** Night colours of a ride; only for a screen opened from it. */
  night?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <AlpineScreen testID={testID} night={night} contentStyle={styles.sub}>
      <EntryBackRow label={t.auth.backToWelcome} onPress={onBack} night={night} />
      <AlpineText variant="title" color={night ? ALPINE_NIGHT_RIDE.ink : undefined} maxFontSizeMultiplier={ALPINE_TITLE_MAX_SCALE} style={styles.title}>
        {title}
      </AlpineText>
      {children}
    </AlpineScreen>
  );
}

/** A tab: logo, its name, content. */
export function TabScreen({
  title,
  onOpenSettings,
  testID,
  children,
}: {
  title: string;
  onOpenSettings?: () => void;
  testID: string;
  children: React.ReactNode;
}) {
  return (
    <AlpineScreen testID={testID} contentStyle={styles.sub}>
      <View style={styles.header}>
        <EntryLogo width={150} />
        {onOpenSettings ? <SettingsButton onPress={onOpenSettings} testID={`${testID}-settings`} /> : null}
      </View>
      <AlpineText variant="title" maxFontSizeMultiplier={ALPINE_TITLE_MAX_SCALE} style={styles.title}>
        {title}
      </AlpineText>
      {children}
    </AlpineScreen>
  );
}

let announced: RideEdgeMessage | null = null;

/**
 * Keep it mounted inside the screen, also without a message.
 * A message that comes while the screen is open: read aloud once (the same message is
 * also on the screens underneath) and scrolled into view, also with enlarged text.
 */
export function NewMessage({
  message,
  still = false,
  children,
}: {
  message: RideEdgeMessage | null | undefined;
  /** Read aloud only: the screen must not scroll under the finger. */
  still?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<View>(null);
  const seen = useRef(message);
  const { reveal } = useContext(AlpineRevealContext);
  useEffect(() => {
    if (!message || seen.current === message) return;
    seen.current = message;
    if (!still) reveal(ref.current);
    if (announced === message) return;
    announced = message;
    AccessibilityInfo.announceForAccessibility(
      [...new Set([message.title, message.message])].filter(Boolean).join('. '),
    );
  }, [message, reveal, still]);
  if (!message) return null;
  return (
    <View ref={ref} collapsable={false}>
      {children}
    </View>
  );
}

/**
 * Result of sending, saving or sharing a ride, until the rider closes it. Stands right
 * above the button that sends, so the answer comes where the rider has just pressed.
 */
export function EdgeNotice({
  message,
  onDismiss,
  testID,
}: {
  message: RideEdgeMessage | null | undefined;
  onDismiss?: () => void;
  testID?: string;
}) {
  const { t } = useI18n();
  return (
    <NewMessage message={message}>
      {message ? (
        <EntryNotice testID={testID} live={false} error={message.variant === 'error'} style={styles.notice}>
          <AlpineText variant="label">{message.title}</AlpineText>
          {message.message && message.message !== message.title ? <AlpineText>{message.message}</AlpineText> : null}
          {onDismiss ? <EntryLink bold label={t.common.close} onPress={onDismiss} style={styles.start} /> : null}
        </EntryNotice>
      ) : null}
    </NewMessage>
  );
}

/** The way to a phone setting; says where to look when the phone does not open it. */
export function PhoneSettingsButton({ id, where, open }: { id: string; where: string; open: () => Promise<boolean> }) {
  const copy = useI18n().t.gpsAlpine;
  const [cannotOpen, setCannotOpen] = useState(false);
  return (
    <>
      {cannotOpen ? (
        <AlpineText testID={`${id}-where`} style={styles.noticeBody}>{`${copy.cannotOpen} ${where}`}</AlpineText>
      ) : null}
      <AlpineButton
        testID={`${id}-open`}
        label={copy.openPhoneSettings}
        tone="secondary"
        arrow={false}
        onPress={() => void open().then((opened) => setCannotOpen(!opened))}
      />
    </>
  );
}

/** A setting that is not as a ride needs it, with the way to change it. */
export function SettingsNotice({
  id,
  title,
  body,
  where,
  error = false,
  open,
}: {
  id: string;
  title: string;
  body: string;
  /** Where to look for it when the phone does not open its settings. */
  where: string;
  error?: boolean;
  open: () => Promise<boolean>;
}) {
  return (
    <EntryNotice error={error} testID={id} style={styles.notice}>
      <AlpineText variant="label">{title}</AlpineText>
      <AlpineText style={styles.noticeBody}>{body}</AlpineText>
      <PhoneSettingsButton id={id} where={where} open={open} />
    </EntryNotice>
  );
}

/** Ride data still on the phone: the one way to send it, in the new look. */
export function UnsentNotice({
  visible = false,
  busy = false,
  onPress,
}: {
  visible?: boolean;
  busy?: boolean;
  onPress?: () => void;
}) {
  const { t } = useI18n();
  if (!visible) return null;
  return (
    <EntryNotice style={styles.notice}>
      <AlpineText variant="label">{t.appAlpine.unsentTitle}</AlpineText>
      <AlpineText style={styles.noticeBody}>{t.appAlpine.unsentBody}</AlpineText>
      <AlpineButton
        testID="gps-recovery"
        tone="secondary"
        arrow={false}
        label={busy ? t.appAlpine.sending : t.appAlpine.send}
        busy={busy}
        onPress={() => onPress?.()}
      />
    </EntryNotice>
  );
}

export function LoadingNotice({ text }: { text?: string }) {
  const { t } = useI18n();
  return (
    <EntryNotice style={styles.notice}>
      <EntryProgress text={text ?? t.common.loading} />
    </EntryNotice>
  );
}

/** Data kept on the phone, shown without coverage (DS-06). */
/** Shown above rides that come from the phone, not from the server. */
export function OfflineNotice({
  testID,
  noConnection = true,
  notCounted = false,
}: {
  testID?: string;
  /** False: the server was reached but failed. */
  noConnection?: boolean;
  /** A ride still waits to be sent, so the results are without it. */
  notCounted?: boolean;
}) {
  const { t } = useI18n();
  return (
    <EntryNotice testID={testID} style={styles.notice}>
      <AlpineText variant="label">{noConnection ? t.entry.offlineTitle : t.appAlpine.savedTitle}</AlpineText>
      <AlpineText>{noConnection ? t.appAlpine.cached : t.appAlpine.savedBody}</AlpineText>
      {notCounted ? <AlpineText>{t.appAlpine.notCounted}</AlpineText> : null}
    </EntryNotice>
  );
}

export function ErrorNotice({
  title,
  body,
  onRetry,
  testID,
  retryTestID,
}: {
  title: string;
  body?: string;
  onRetry: () => void;
  testID?: string;
  retryTestID?: string;
}) {
  const { t } = useI18n();
  return (
    <EntryNotice error testID={testID} style={styles.notice}>
      <AlpineText variant="label">{title}</AlpineText>
      {body ? <AlpineText style={styles.noticeBody}>{body}</AlpineText> : null}
      <AlpineButton label={t.common.retry} tone="secondary" arrow={false} onPress={onRetry} testID={retryTestID} />
    </EntryNotice>
  );
}

/** One row of a list: opens something (arrow), changes something (value) or only informs. */
export function Row({
  label,
  value,
  detail,
  strong,
  onPress,
  checked,
  spokenValue = value,
  night = false,
  testID,
}: {
  label: string;
  value?: string;
  /** Read aloud in place of the value, e.g. why there is only a dash. */
  spokenValue?: string;
  detail?: string;
  /** What matters most in the row, under the detail. */
  strong?: string;
  onPress?: () => void;
  /** Makes the row a switch. */
  checked?: boolean;
  /** Night colours of a ride. */
  night?: boolean;
  testID?: string;
}) {
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.inkButton;
  const isSwitch = checked !== undefined;
  const spoken = [label, spokenValue, detail, strong].filter(Boolean).join(', ');
  // A switch tells its state itself, so its name has no value, only what the rider agrees to.
  const switchLabel = [label, detail].filter(Boolean).join(', ');
  const tile = (
    <AlpineTile
      testID={testID}
      onPress={onPress}
      accessibilityRole={isSwitch ? 'switch' : undefined}
      accessibilityState={isSwitch ? { checked } : undefined}
      accessibilityLabel={isSwitch ? switchLabel : spoken}
      style={[styles.row, value ? styles.rowWrap : null, night ? styles.rowNight : null]}
    >
      <View style={styles.rowText}>
        <AlpineText variant="label" color={ink}>
          {label}
        </AlpineText>
        {detail ? (
          <AlpineText variant="caption" color={night ? ink : undefined}>
            {detail}
          </AlpineText>
        ) : null}
        {strong ? (
          <AlpineText variant="label" color={ink}>
            {strong}
          </AlpineText>
        ) : null}
      </View>
      {value ? <AlpineText color={ink}>{value}</AlpineText> : null}
      {onPress && !isSwitch && !value ? (
        <Image accessible={false} source={getAlpineIcon(night ? 'night' : 'day', 'ui-arrow-right')} style={styles.icon} />
      ) : null}
    </AlpineTile>
  );
  if (onPress) return tile;
  // A row that only informs is read as one sentence; a switch that cannot be changed stays a switch.
  return (
    <View
      accessible
      accessibilityRole={isSwitch ? 'switch' : undefined}
      accessibilityState={isSwitch ? { checked, disabled: true } : undefined}
      accessibilityLabel={isSwitch ? switchLabel : spoken}
    >
      {tile}
    </View>
  );
}

export function HistoryRow({ onPress, testID }: { onPress: () => void; testID: string }) {
  const { t } = useI18n();
  return (
    <Rows>
      <Row testID={testID} label={t.appAlpine.history} detail={t.appAlpine.historyHint} onPress={onPress} />
    </Rows>
  );
}

export function Rows({ children }: { children: React.ReactNode }) {
  return <View style={styles.rows}>{children}</View>;
}

const styles = StyleSheet.create({
  sub: { paddingTop: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 72,
    paddingVertical: 12,
  },
  title: { marginBottom: 12 },
  section: { ...ALPINE_TODAY.heading, marginTop: 14.4, marginBottom: 7.2 },
  notice: { marginBottom: 12 },
  noticeBody: { marginBottom: 9.6 },
  start: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  rows: { gap: 10, marginBottom: 12 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    paddingHorizontal: 13.6,
  },
  rowWrap: { flexWrap: 'wrap', alignContent: 'center' },
  rowNight: {
    borderColor: ALPINE_NIGHT_RIDE.speedBorder,
    // A gradient too: a background colour would not cover the one of the tile.
    ...alpineGradient({ colors: [ALPINE_NIGHT_RIDE.speedFace, ALPINE_NIGHT_RIDE.speedFace] }),
  },
  rowText: { flexShrink: 1, flexGrow: 1, minWidth: '50%' },
  icon: { width: 24, height: 24 },
});
