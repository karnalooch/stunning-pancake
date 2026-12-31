import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AccountProblemNotice, accountProblem, type AccountProblem } from '../../presentation/alpine/AccountProblem';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { ErrorNotice, LoadingNotice, SectionTitle, SubScreen } from '../../presentation/alpine/AppParts';
import { ConfirmSheet } from '../../presentation/alpine/ConfirmSheet';
import { EntryNotice } from '../../presentation/entry/parts';
import { AccountService } from '../../services/accountApi';

/** Asks for the account to be deleted; a person does it, and until then it can be withdrawn. */
export function DeleteAccountAlpine({ isRecording, onBack }: { isRecording: boolean; onBack: () => void }) {
  const { t, locale } = useI18n();
  const copy = t.deletion;
  /** Date of the standing request, null without one, undefined until the server says. */
  const [requestedAt, setRequestedAt] = useState<string | null | undefined>(undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [withdrawn, setWithdrawn] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const open = useRef(true);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const found = await AccountService.getDeletionRequest();
      if (open.current) setRequestedAt(found);
    } catch {
      if (open.current) setLoadFailed(true);
    }
  }, []);
  useEffect(() => {
    open.current = true;
    if (!isRecording) void load();
    return () => {
      open.current = false;
    };
  }, [isRecording, load]);

  const change = async (request: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setWithdrawn(false);
    try {
      const answer = await request();
      setRequestedAt(answer);
      setWithdrawn(answer === null);
    } catch (err) {
      setProblem(accountProblem(err));
    }
    setBusy(false);
  };

  if (isRecording) {
    return (
      <SubScreen testID="delete-account-screen" title={copy.title} onBack={onBack}>
        <EntryNotice testID="deletion-during-ride">
          <AlpineText>{t.feedback.afterRide}</AlpineText>
        </EntryNotice>
      </SubScreen>
    );
  }

  return (
    <SubScreen testID="delete-account-screen" title={copy.title} onBack={onBack}>
      {requestedAt ? (
        <EntryNotice testID="deletion-standing" style={styles.gap}>
          <AlpineText variant="label">{copy.standing}</AlpineText>
          <AlpineText>{`${copy.standingSince} ${new Date(requestedAt).toLocaleDateString(locale)}`}</AlpineText>
        </EntryNotice>
      ) : withdrawn ? (
        <EntryNotice testID="deletion-withdrawn" style={styles.gap}>
          <AlpineText>{copy.withdrawn}</AlpineText>
        </EntryNotice>
      ) : null}
      <SectionTitle>{copy.whatTitle}</SectionTitle>
      <AlpineText style={styles.gap}>{copy.whatBody}</AlpineText>
      <SectionTitle>{copy.howTitle}</SectionTitle>
      <AlpineText style={styles.gap}>{copy.howBody}</AlpineText>
      {problem ? <AccountProblemNotice problem={problem} /> : null}
      {loadFailed ? (
        <ErrorNotice testID="deletion-error" title={copy.loadFailed} retryTestID="deletion-retry" onRetry={() => void load()} />
      ) : requestedAt === undefined ? (
        <LoadingNotice />
      ) : (
        <AlpineButton
          testID={requestedAt ? 'deletion-withdraw' : 'deletion-ask'}
          tone="secondary"
          arrow={false}
          label={requestedAt ? copy.withdraw : copy.ask}
          busy={busy}
          onPress={() => (requestedAt ? void change(AccountService.withdrawDeletion) : setAsking(true))}
        />
      )}
      {asking ? (
        <ConfirmSheet testID="deletion-sheet" title={copy.askTitle} body={copy.askBody} onClose={() => setAsking(false)}>
          <AlpineButton
            testID="deletion-cancel"
            tone="secondary"
            arrow={false}
            label={copy.cancel}
            onPress={() => setAsking(false)}
          />
          <AlpineButton
            testID="deletion-confirm"
            tone="secondary"
            arrow={false}
            label={copy.confirm}
            onPress={() => {
              setAsking(false);
              void change(AccountService.requestDeletion);
            }}
          />
        </ConfirmSheet>
      ) : null}
    </SubScreen>
  );
}

const styles = StyleSheet.create({ gap: { marginBottom: 12 } });
