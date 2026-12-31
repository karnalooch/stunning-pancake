import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AccountProblemNotice, accountProblem, type AccountProblem } from '../../presentation/alpine/AccountProblem';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { SubScreen } from '../../presentation/alpine/AppParts';
import {
  NewPasswordFields,
  PasswordField,
  newPasswordProblem,
  type NewPasswordProblem,
} from '../../presentation/entry/PasswordFields';
import { EntryNotice, EntrySubmitContext } from '../../presentation/entry/parts';
import { changePassword } from '../../services/passwordChange';

interface ChangePasswordAlpineProps {
  username?: string;
  /** Not during a ride: the change ends the session for a moment. */
  isRecording: boolean;
  onBack: () => void;
}

export function ChangePasswordAlpine({ username, isRecording, onBack }: ChangePasswordAlpineProps) {
  const { t } = useI18n();
  const copy = t.password;
  const [present, setPresent] = useState('');
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [visible, setVisible] = useState(false);
  const [wrong, setWrong] = useState<'missing' | 'refused' | NewPasswordProblem | null>(null);
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<'changed' | 'signInAgain' | null>(null);
  const submit = useRef<View>(null);

  const save = async () => {
    if (saving) return;
    setProblem(null);
    const mistake = present ? newPasswordProblem(password, repeated) : 'missing';
    setWrong(mistake);
    if (mistake) return;
    setSaving(true);
    try {
      const result = await changePassword(username, present, password);
      if (result === 'weak' || result === 'refused') setWrong(result);
      else setDone(result);
    } catch (err) {
      setProblem(accountProblem(err));
    } finally {
      setSaving(false);
    }
  };

  // Once changed, it says so also when a ride has just been started.
  if (done || isRecording) {
    return (
      <SubScreen testID="change-password-screen" title={copy.title} onBack={onBack}>
        <EntryNotice testID={done ? `password-${done}` : 'password-during-ride'} style={styles.gap}>
          {done ? <AlpineText variant="label">{copy.changedTitle}</AlpineText> : null}
          <AlpineText>
            {done === 'changed' ? copy.changedBody : done ? copy.signInAgainBody : t.feedback.afterRide}
          </AlpineText>
        </EntryNotice>
        {done ? <AlpineButton testID="password-close" label={t.common.close} arrow={false} onPress={onBack} /> : null}
      </SubScreen>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior="padding">
      <EntrySubmitContext.Provider value={submit}>
        <SubScreen testID="change-password-screen" title={copy.title} onBack={onBack}>
          <View style={styles.form}>
            <AlpineText>{copy.changeIntro}</AlpineText>
            <PasswordField
              testID="present-password"
              label={copy.present}
              value={present}
              onChangeText={setPresent}
              visible={visible}
              onToggle={() => setVisible(!visible)}
              autoComplete="current-password"
              returnKeyType="next"
              error={wrong === 'missing' ? copy.presentMissing : wrong === 'refused' ? copy.presentWrong : null}
            />
            <NewPasswordFields
              password={password}
              repeated={repeated}
              onPassword={setPassword}
              onRepeated={setRepeated}
              visible={visible}
              problem={wrong === 'weak' || wrong === 'mismatch' ? wrong : null}
              onSubmit={() => void save()}
            />
            {problem ? <AccountProblemNotice problem={problem} offlineBody={copy.changeUnknown} /> : null}
            <View ref={submit} collapsable={false}>
              <AlpineButton testID="password-save" label={copy.save} busy={saving} onPress={() => void save()} />
            </View>
          </View>
        </SubScreen>
      </EntrySubmitContext.Provider>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ page: { flex: 1 }, form: { gap: 12 }, gap: { marginBottom: 12 } });
