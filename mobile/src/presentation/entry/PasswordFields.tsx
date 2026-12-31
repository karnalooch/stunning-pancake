/** Password fields of the forms that set a new one (Settings, and before signing in). */
import React from 'react';
import { StyleSheet } from 'react-native';
import { useI18n } from '../../i18n/useI18n';
import { AlpineText } from '../alpine/AlpineText';
import { EntryField, EntryLink, type EntryFieldProps } from './parts';

/** The shortest password the server takes; the rest of its rules only it can check. */
const SHORTEST = 8;

export type NewPasswordProblem = 'weak' | 'mismatch';

/** What can be said without asking the server. */
export function newPasswordProblem(password: string, repeated: string): NewPasswordProblem | null {
  // The server drops spaces around it.
  if (password.trim().length < SHORTEST) return 'weak';
  return password === repeated ? null : 'mismatch';
}

export function PasswordField({
  visible,
  onToggle,
  ...field
}: EntryFieldProps & {
  visible: boolean;
  /** Missing in the fields below the first one: one button shows them all. */
  onToggle?: () => void;
}) {
  const { t } = useI18n();
  return (
    <EntryField
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      trailing={
        onToggle ? (
          <EntryLink
            bold
            label={visible ? t.auth.hidePassword : t.auth.showPassword}
            accessibilityLabel={visible ? t.entry.hidePassword : t.entry.showPassword}
            onPress={onToggle}
            style={styles.toggle}
          />
        ) : null
      }
      {...field}
    />
  );
}

/** The new password, written twice. */
export function NewPasswordFields({
  password,
  repeated,
  onPassword,
  onRepeated,
  visible,
  onToggle,
  problem,
  onSubmit,
}: {
  password: string;
  repeated: string;
  onPassword: (value: string) => void;
  onRepeated: (value: string) => void;
  visible: boolean;
  onToggle?: () => void;
  problem: NewPasswordProblem | null;
  onSubmit: () => void;
}) {
  const { t } = useI18n();
  const copy = t.password;
  return (
    <>
      <PasswordField
        testID="new-password"
        label={copy.next}
        value={password}
        onChangeText={onPassword}
        visible={visible}
        onToggle={onToggle}
        autoComplete="new-password"
        returnKeyType="next"
        error={problem === 'weak' ? copy.weak : null}
      />
      <AlpineText variant="caption">{copy.rule}</AlpineText>
      <PasswordField
        testID="repeat-password"
        label={copy.repeat}
        value={repeated}
        onChangeText={onRepeated}
        visible={visible}
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        error={problem === 'mismatch' ? t.authErrors.passwordMismatch : null}
      />
    </>
  );
}

const styles = StyleSheet.create({ toggle: { paddingHorizontal: 12 } });
