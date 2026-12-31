import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AccountService } from '../../services/accountApi';
import { supportEmail } from '../../services/contact';
import { AccountProblemNotice, accountProblem, type AccountProblem } from '../alpine/AccountProblem';
import { AlpineButton } from '../alpine/AlpineButton';
import { AlpineText } from '../alpine/AlpineText';
import { NewPasswordFields, newPasswordProblem, type NewPasswordProblem } from './PasswordFields';
import { EntryBackRow, EntryField, EntryHeading, EntryLink, EntryNotice, EntryScreen, EntrySubmitContext } from './parts';
import { usePhoneBack } from './usePhoneBack';

/** `ask`: for a code; `code`: the code and the new password; `done`: back to signing in. */
type Step = 'ask' | 'code' | 'done';

export function ResetPasswordAlpine({ initialEmail, onBack }: { initialEmail: string; onBack: () => void }) {
  const { t } = useI18n();
  const copy = t.password;
  const [step, setStep] = useState<Step>('ask');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [visible, setVisible] = useState(false);
  const [wrong, setWrong] = useState<'email' | 'code' | 'refused' | NewPasswordProblem | null>(null);
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  /** What the server said to the request for a code. */
  const [sent, setSent] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const submitRef = useRef<View>(null);

  const go = (next: Step) => {
    setWrong(null);
    setProblem(null);
    setStep(next);
  };

  const back = step === 'code' ? () => go('ask') : onBack;
  usePhoneBack(back);

  const asked = async (request: () => Promise<void>) => {
    setBusy(true);
    try {
      await request();
    } catch (err) {
      setProblem(accountProblem(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (busy) return;
    setProblem(null);
    if (step === 'ask') {
      setSent(null);
      const known = email.trim();
      setWrong(known.includes('@') ? null : 'email');
      if (!known.includes('@')) return;
      await asked(async () => {
        const answer = await AccountService.requestPasswordReset(known);
        setSent(answer);
        if (answer) go('code');
      });
      return;
    }
    const mistake = code.trim() ? newPasswordProblem(password, repeated) : 'code';
    setWrong(mistake);
    if (mistake) return;
    await asked(async () => {
      const answer = await AccountService.confirmPasswordReset(code.trim(), password);
      if (answer === 'done') go('done');
      else setWrong(answer);
    });
  };

  if (step === 'done') {
    return (
      <EntryScreen testID="reset-password-screen">
        <EntryBackRow label={t.auth.backToWelcome} onPress={onBack} />
        <EntryNotice testID="reset-done" style={styles.gap}>
          <AlpineText variant="label">{copy.changedTitle}</AlpineText>
          <AlpineText>{copy.resetDoneBody}</AlpineText>
        </EntryNotice>
        <AlpineButton testID="reset-sign-in" label={t.entry.signIn} onPress={onBack} />
      </EntryScreen>
    );
  }

  const asking = step === 'ask';
  const contact = supportEmail();
  return (
    <EntrySubmitContext.Provider value={submitRef}>
      <EntryScreen testID="reset-password-screen">
        <EntryBackRow label={t.auth.backToWelcome} onPress={back} />
        <EntryHeading title={asking ? copy.forgot : copy.codeTitle} body={asking ? copy.askBody : copy.codeBody} />
        <View style={styles.form}>
          {asking ? (
            <>
              <EntryField
                testID="reset-email"
                label={t.auth.email}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                returnKeyType="done"
                onSubmitEditing={() => void submit()}
                error={wrong === 'email' ? copy.emailMissing : null}
              />
              {sent === false ? (
                <EntryNotice error testID="reset-no-mail">
                  <AlpineText variant="label">{copy.noMailTitle}</AlpineText>
                  <AlpineText>{contact ? `${copy.noMailContact} ${contact}` : copy.noMailBody}</AlpineText>
                </EntryNotice>
              ) : null}
            </>
          ) : (
            <>
              {sent ? (
                <EntryNotice testID="reset-sent">
                  <AlpineText>{copy.sent}</AlpineText>
                </EntryNotice>
              ) : null}
              <EntryField
                testID="reset-code"
                label={copy.code}
                value={code}
                onChangeText={setCode}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                returnKeyType="next"
                error={wrong === 'code' ? copy.codeMissing : wrong === 'refused' ? copy.codeWrong : null}
              />
              <NewPasswordFields
                password={password}
                repeated={repeated}
                onPassword={setPassword}
                onRepeated={setRepeated}
                visible={visible}
                onToggle={() => setVisible(!visible)}
                problem={wrong === 'weak' || wrong === 'mismatch' ? wrong : null}
                onSubmit={() => void submit()}
              />
            </>
          )}
          {problem ? (
            <AccountProblemNotice problem={problem} offlineBody={asking ? undefined : copy.resetUnknown} />
          ) : null}
          <View ref={submitRef} collapsable={false}>
            <AlpineButton
              testID="reset-submit"
              label={asking ? copy.sendCode : copy.save}
              busy={busy}
              onPress={() => void submit()}
            />
          </View>
          <EntryLink
            testID="reset-switch-step"
            label={asking ? copy.haveCode : copy.newCode}
            disabled={busy}
            onPress={() => {
              setSent(null);
              go(asking ? 'code' : 'ask');
            }}
          />
        </View>
      </EntryScreen>
    </EntrySubmitContext.Provider>
  );
}

const styles = StyleSheet.create({ form: { gap: 12 }, gap: { marginBottom: 16 } });
