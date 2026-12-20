import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../presentation/alpine/AlpineTile';
import { Row, Rows, SectionTitle, SubScreen } from '../../presentation/alpine/AppParts';
import { feedbackLines } from '../../presentation/alpine/feedbackLines';
import { EntryChoices, EntryField, EntryLink, EntryNotice, EntrySubmitContext } from '../../presentation/entry/parts';
import { collectDiagnostics, type FeedbackDiagnostics } from '../../services/feedbackDiagnostics';
import { openFeedbackDraft, type FeedbackDraftKeeper } from '../../services/feedbackDraft';
import {
  FEEDBACK_MAX_LENGTH,
  deleteFeedback,
  getFeedbackReports,
  isFeedbackHeldByServer,
  saveFeedback,
  subscribeFeedback,
  type FeedbackCategory,
  type FeedbackReport,
  type FeedbackScreen,
} from '../../services/feedbackQueue';
import { getActiveGpsOwner } from '../../services/gpsOwner';

interface FeedbackAlpineProps {
  /** Where the rider came from; sent with the report. */
  from: FeedbackScreen;
  /** No writing during a ride. */
  isRecording: boolean;
  onBack: () => void;
}

/** A report about the app: what is sent is what stands here, the diagnostics only if left on. */
export function FeedbackAlpine({ from, isRecording, onBack }: FeedbackAlpineProps) {
  const { t, locale } = useI18n();
  const copy = t.feedback;
  // The form belongs to the account that opened it.
  const [owner] = useState(getActiveGpsOwner);
  const [category, setCategory] = useState<FeedbackCategory>('BUG');
  const [message, setMessage] = useState('');
  const [diagnostics, setDiagnostics] = useState<FeedbackDiagnostics | null>(null);
  const [withDiagnostics, setWithDiagnostics] = useState(true);
  const [reports, setReports] = useState<FeedbackReport[]>([]);
  const [problem, setProblem] = useState<'empty' | 'full' | 'failed' | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  /** A refused report being corrected; it goes away when the new one is saved. */
  const [corrected, setCorrected] = useState<string | null>(null);
  /** Null until the text left last time is back on the screen; nobody writes over it. */
  const [draft, setDraft] = useState<FeedbackDraftKeeper | null>(null);
  const [heldByServer, setHeldByServer] = useState(isFeedbackHeldByServer);
  const submit = useRef<View>(null);

  useEffect(() => {
    let open = true;
    let keeper: FeedbackDraftKeeper | null = null;
    void openFeedbackDraft(owner).then((opened) => {
      if (!open) return;
      keeper = opened;
      if (opened.initial) {
        setCategory(opened.initial.category);
        setMessage(opened.initial.message);
        setWithDiagnostics(opened.initial.withDiagnostics);
        setCorrected(opened.initial.corrected);
      }
      setDraft(opened);
    });
    // Android may end the app in the background without a word.
    const background = AppState.addEventListener('change', (state) => {
      if (state !== 'active') keeper?.flush();
    });
    return () => {
      open = false;
      background.remove();
      keeper?.flush();
    };
  }, [owner]);
  useEffect(() => {
    draft?.update({ category, message, withDiagnostics, corrected });
  }, [draft, category, message, withDiagnostics, corrected]);

  const refresh = useCallback(
    () =>
      getFeedbackReports().then((found) => {
        setReports(found);
        setHeldByServer(isFeedbackHeldByServer());
      }),
    [],
  );
  useEffect(() => {
    void refresh();
    return subscribeFeedback(() => void refresh());
  }, [refresh]);
  useEffect(() => {
    let open = true;
    void collectDiagnostics().then((found) => {
      if (open) setDiagnostics(found);
    });
    return () => {
      open = false;
    };
  }, []);

  const waiting = reports.filter((report) => report.state === 'waiting').length;
  const refused = reports.filter((report) => report.state === 'refused' && report.id !== corrected);
  const saved = savedId ? reports.find((report) => report.id === savedId) : undefined;
  const result = !savedId ? null : saved?.state === 'waiting' ? 'saved' : saved ? 'refused' : 'sent';
  const [resultTitle, resultBody] =
    result === 'sent' ? [copy.sentTitle, copy.sentBody] : [copy.savedTitle, heldByServer ? copy.savedLaterBody : copy.savedBody];
  const done = result === 'sent' || result === 'saved';

  useEffect(() => {
    if (done) AccessibilityInfo.announceForAccessibility(`${resultTitle}. ${resultBody}`);
  }, [done, resultTitle, resultBody]);

  const send = async () => {
    if (saving) return;
    if (!message.trim()) {
      setProblem('empty');
      return;
    }
    setProblem(null);
    setSaving(true);
    const answer = await saveFeedback(
      { category, message, screen: from, diagnostics: withDiagnostics ? diagnostics : null },
      owner,
    );
    if (typeof answer === 'string') {
      setProblem(answer);
    } else {
      draft?.clear();
      if (corrected) await deleteFeedback(corrected);
      // Together and before the wait: otherwise the sent text would be a draft again.
      setCorrected(null);
      setMessage('');
      await refresh();
      setSavedId(answer.id);
    }
    setSaving(false);
  };

  const correct = (report: FeedbackReport) => {
    setCorrected(report.id);
    setCategory(report.category);
    setMessage(report.message);
    // Fresh data, but only if the rider had let it go.
    setWithDiagnostics(report.diagnostics !== null);
    setSavedId(null);
  };

  if (isRecording) {
    return (
      <SubScreen testID="feedback-screen" title={copy.title} onBack={onBack}>
        <EntryNotice testID="feedback-during-ride">
          <AlpineText>{copy.afterRide}</AlpineText>
        </EntryNotice>
      </SubScreen>
    );
  }

  if (!draft) {
    return (
      <SubScreen testID="feedback-screen" title={copy.title} onBack={onBack}>
        <AlpineText>{t.common.loading}</AlpineText>
      </SubScreen>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior="padding">
      <EntrySubmitContext.Provider value={submit}>
        <SubScreen testID="feedback-screen" title={copy.title} onBack={onBack}>
          {refused.map((report) => (
            <EntryNotice key={report.id} error testID="feedback-refused" style={styles.gap}>
              <AlpineText variant="label">{copy.refusedTitle}</AlpineText>
              <AlpineText>{copy.refusedBody}</AlpineText>
              <AlpineText style={styles.quote}>{report.message}</AlpineText>
              {message || corrected ? <AlpineText style={styles.quote}>{copy.correctLater}</AlpineText> : null}
              <View style={styles.links}>
                {message || corrected ? null : (
                  <EntryLink bold testID="feedback-correct" label={copy.correct} onPress={() => correct(report)} style={styles.link} />
                )}
                <EntryLink
                  testID="feedback-delete"
                  label={copy.delete}
                  onPress={() => void deleteFeedback(report.id)}
                  style={styles.link}
                />
              </View>
            </EntryNotice>
          ))}

          {done ? (
            <>
              <EntryNotice testID={`feedback-${result}`} live={false} style={styles.gap}>
                <AlpineText variant="label">{resultTitle}</AlpineText>
                <AlpineText>{resultBody}</AlpineText>
              </EntryNotice>
              <Rows>
                <AlpineButton testID="feedback-done" label={t.common.close} arrow={false} onPress={onBack} />
                <AlpineButton
                  testID="feedback-another"
                  tone="secondary"
                  arrow={false}
                  label={copy.another}
                  onPress={() => setSavedId(null)}
                />
              </Rows>
            </>
          ) : (
            <>
              {waiting > 0 ? (
                <AlpineText testID="feedback-waiting" style={styles.gap}>{`${copy.waitingReports}: ${waiting}`}</AlpineText>
              ) : null}
              <EntryChoices
                items={[
                  { key: 'BUG', label: copy.bug },
                  { key: 'OTHER', label: copy.remark },
                  { key: 'FEATURE', label: copy.idea },
                ]}
                selectedKey={category}
                onSelect={(key) => setCategory(key as FeedbackCategory)}
              />
              <EntryField
                testID="feedback-message"
                label={copy.message}
                value={message}
                onChangeText={(text) => {
                  setMessage(text);
                  setProblem(null);
                  // Cleared: the refused report is back on the list.
                  if (!text) setCorrected(null);
                }}
                multiline
                maxLength={FEEDBACK_MAX_LENGTH}
                error={problem === 'empty' ? copy.empty : null}
                style={styles.message}
              />
              <AlpineText variant="caption" style={styles.gap}>
                {`${message.length} / ${FEEDBACK_MAX_LENGTH}`}
              </AlpineText>
              <AlpineText testID="feedback-no-secrets" style={styles.gap}>
                {copy.noSecrets}
              </AlpineText>

              <SectionTitle>{copy.diagnostics}</SectionTitle>
              <Rows>
                <Row
                  testID="feedback-diagnostics"
                  label={copy.attach}
                  value={withDiagnostics ? t.settings.on : t.settings.off}
                  checked={withDiagnostics}
                  onPress={() => setWithDiagnostics(!withDiagnostics)}
                />
                {withDiagnostics ? (
                  <AlpineTile testID="feedback-lines" style={styles.lines}>
                    {diagnostics
                      ? feedbackLines(diagnostics, t, locale).map((line) => <AlpineText key={line}>{line}</AlpineText>)
                      : <AlpineText>{t.common.loading}</AlpineText>}
                  </AlpineTile>
                ) : null}
              </Rows>
              <AlpineText style={styles.gap}>
                {`${copy.alsoSent} ${from === 'settings' ? t.settings.title : t.rideSummaryAlpine.title}.`}
              </AlpineText>

              {problem === 'full' || problem === 'failed' ? (
                <EntryNotice error testID="feedback-problem" style={styles.gap}>
                  <AlpineText>{problem === 'full' ? copy.full : copy.failed}</AlpineText>
                </EntryNotice>
              ) : null}
              <View ref={submit} collapsable={false}>
                <AlpineButton
                  testID="feedback-send"
                  label={copy.send}
                  busy={saving || (withDiagnostics && !diagnostics)}
                  onPress={() => void send()}
                />
              </View>
            </>
          )}
        </SubScreen>
      </EntrySubmitContext.Provider>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  gap: { marginBottom: 12 },
  quote: { marginTop: 9.6 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  link: { paddingHorizontal: 0 },
  message: { minHeight: 132, maxHeight: 240, textAlignVertical: 'top' },
  lines: { padding: 13.6, gap: 4 },
});
