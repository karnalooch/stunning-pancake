import React from 'react';
import { StyleSheet } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { isNoConnection, NetworkAppError } from '../../services/appError';
import { EntryNotice } from '../entry/parts';
import { AlpineText } from './AlpineText';

export type AccountProblem = 'offline' | 'wait' | 'failed';

/** Why the server did not do what was asked on a screen about the account. */
export function accountProblem(err: unknown): AccountProblem {
  if (isNoConnection(err)) return 'offline';
  return err instanceof NetworkAppError && err.context?.status === 429 ? 'wait' : 'failed';
}

/** `offlineBody`: what to do when it is not known if the server did it. */
export function AccountProblemNotice({ problem, offlineBody }: { problem: AccountProblem; offlineBody?: string }) {
  const { t } = useI18n();
  const [title, body] = {
    offline: [t.entry.offlineTitle, offlineBody ?? t.entry.offlineBody],
    wait: [t.accountProblem.waitTitle, t.accountProblem.waitBody],
    failed: [t.accountProblem.failedTitle, t.accountProblem.failedBody],
  }[problem];
  return (
    <EntryNotice error testID={`account-problem-${problem}`} style={styles.notice}>
      <AlpineText variant="label">{title}</AlpineText>
      <AlpineText>{body}</AlpineText>
    </EntryNotice>
  );
}

const styles = StyleSheet.create({ notice: { marginBottom: 12 } });
