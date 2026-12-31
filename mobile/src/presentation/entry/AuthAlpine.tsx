import React, { useEffect, useRef, useState } from 'react';
import { observer } from '@legendapp/state/react';
import { BackHandler, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { AuthScreenProps } from '../../bootstrap/AuthScreen';
import type { AuthBanner } from '../../bootstrap/authBanner';
import { isSocialLoginEnabled } from '../../bootstrap/socialLogin';
import type { MobileCatalog } from '../../i18n/useI18n';
import { useI18n } from '../../i18n/useI18n';
import { ALPINE_DAY } from '../../theme/alpineIvory';
import { EndOpenRide } from '../../updates/EndOpenRide';
import { ROUTE_GUIDE_ENABLED } from '../../ride/routeGuideSwitch';
import { guideRouteKept } from '../../services/guideRouteStore';
import { PrivacyAlpine } from '../../screens/alpine/PrivacyAlpine';
import { AlpineButton } from '../alpine/AlpineButton';
import { AlpineText } from '../alpine/AlpineText';
import { ALPINE_WELCOME_HERO } from '../alpine/icons';
import {
  EntryBackRow,
  EntryField,
  EntryHeading,
  EntryHero,
  EntryLink,
  EntryLogo,
  EntryMessage,
  EntryNotice,
  EntryProgress,
  EntryScreen,
  EntrySubmitContext,
  useEntryLayout,
} from './parts';
import { ResetPasswordAlpine } from './ResetPasswordAlpine';
import { usePhoneBack } from './usePhoneBack';

type AuthAlpineProps = Omit<AuthScreenProps, 'colors'>;

/** What the rider reads; the server's own text only when we have nothing better. */
function bannerText(banner: AuthBanner, isRegister: boolean, t: MobileCatalog) {
  if (banner.reason === 'offline') return { title: t.entry.offlineTitle, body: t.entry.offlineBody };
  if (banner.reason === 'refused' && !isRegister) return { title: banner.title, body: t.entry.signInRefused };
  return { title: banner.title, body: banner.message === banner.title ? undefined : banner.message };
}

// Reads `auth` itself, so it must observe it (#467): the parent does not render again
// when the mode or a field changes.
export const AuthAlpine = observer(function AuthAlpine(props: AuthAlpineProps) {
  const mode = props.auth.mode.get();
  const [beside, setBeside] = useState<'privacy' | 'reset' | null>(null);
  if (mode === 'welcome') return <Welcome onModeChange={props.onModeChange} />;
  if (beside === 'privacy') return <SignedOutPrivacy onBack={() => setBeside(null)} />;
  if (beside === 'reset') {
    const typed = props.auth.email.peek().trim();
    return <ResetPasswordAlpine initialEmail={typed.includes('@') ? typed : ''} onBack={() => setBeside(null)} />;
  }
  // A new form for each mode: the password is hidden again.
  return <AuthForm key={mode} {...props} onOpenBeside={setBeside} />;
});

function SignedOutPrivacy({ onBack }: { onBack: () => void }) {
  usePhoneBack(onBack);
  return <PrivacyAlpine onBack={onBack} />;
}

/** Somebody signed out, or the session expired, with a ride that was not ended. */
function RideLeftOpen({ style }: { style?: StyleProp<ViewStyle> }) {
  const t = useI18n((s) => s.t);
  // A ride with a route (#933): guidance is part of the ride screen, which is closed now.
  const [routeKept, setRouteKept] = useState(false);
  useEffect(() => {
    if (ROUTE_GUIDE_ENABLED) void guideRouteKept().then(setRouteKept);
  }, []);
  const note = routeKept ? `${t.entry.rideLeftOpen} ${t.routeGuide.afterSignIn}` : t.entry.rideLeftOpen;
  return <EndOpenRide id="signed-out-end-ride" note={note} style={[styles.rideLeftOpen, style]} />;
}

function Welcome({ onModeChange }: Pick<AuthAlpineProps, 'onModeChange'>) {
  const { t } = useI18n();
  const { column, side, height } = useEntryLayout();
  return (
    <EntryScreen contentStyle={styles.welcome}>
      <EntryLogo width={column * 0.53} style={styles.welcomeLogo} />
      <RideLeftOpen style={{ marginHorizontal: side }} />
      <EntryHero
        testID="auth-welcome-hero-alpine"
        source={ALPINE_WELCOME_HERO}
        width={column}
        height={Math.min(column * 0.67, height * 0.31)}
        focusY={0.5}
        label={t.entry.heroAlt}
      />
      <View style={[styles.welcomeText, { paddingHorizontal: side }]}>
        <EntryHeading
          centered
          eyebrow={t.auth.welcomeEyebrow}
          title={t.auth.welcomeTitle}
          body={t.auth.welcomeBody}
        />
      </View>
      <View style={styles.welcomeActions}>
        <AlpineButton
          label={t.entry.createAccount}
          onPress={() => onModeChange('register')}
          testID="auth-welcome-register"
        />
        <AlpineButton
          label={t.entry.haveAccount}
          tone="secondary"
          onPress={() => onModeChange('login')}
          testID="auth-welcome-login"
        />
      </View>
    </EntryScreen>
  );
}

const AuthForm = observer(function AuthForm({
  auth,
  banner,
  onDismissBanner,
  onSubmit,
  onModeChange,
  onSocialLogin,
  onOpenBeside,
}: AuthAlpineProps & { onOpenBeside: (screen: 'privacy' | 'reset') => void }) {
  const { t } = useI18n();
  const { twoColumns } = useEntryLayout();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const isRegister = auth.mode.get() === 'register';
  const submitting = auth.isSubmitting.get();
  // Shown at the field it is about, not over the form.
  const mismatch = isRegister && banner?.title === t.authErrors.passwordMismatch ? banner.title : null;
  const text = banner && !mismatch ? bannerText(banner, isRegister, t) : null;
  const submitRef = useRef<View>(null);

  // The phone's Back does what "Wróć" does. On the welcome screen it leaves the app.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onModeChange('welcome');
      return true;
    });
    return () => back.remove();
  }, [onModeChange]);

  const submit = () => {
    if (!submitting) onSubmit();
  };

  return (
    <EntrySubmitContext.Provider value={submitRef}>
      <EntryScreen>
        <EntryBackRow label={t.auth.backToWelcome} onPress={() => onModeChange('welcome')} />
        <RideLeftOpen />
        {text && banner?.variant === 'success' ? (
          <EntryNotice style={styles.success}>
            <AlpineText variant="label">{text.title}</AlpineText>
          </EntryNotice>
        ) : text ? (
          <EntryMessage
            testID="auth-message"
            title={text.title}
            body={text.body}
            icon={banner?.reason === 'offline' ? 'offline' : 'alert'}
            dismissLabel={t.entry.dismiss}
            onDismiss={onDismissBanner}
          />
        ) : null}
        <EntryHeading
          eyebrow={t.auth.brandTagline}
          title={isRegister ? t.auth.registerTitle : t.auth.loginTitle}
          body={isRegister ? t.auth.registerSubtitle : t.auth.loginSubtitle}
        />
        <View style={styles.form}>
          {isRegister ? (
            <EntryField
              testID="auth-username"
              label={t.auth.username}
              value={auth.username.get()}
              onChangeText={(value) => auth.username.set(value)}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />
          ) : null}
          <EntryField
            testID="auth-email"
            label={isRegister ? t.auth.email : t.auth.identifier}
            value={auth.email.get()}
            onChangeText={(value) => auth.email.set(value)}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType={isRegister ? 'email-address' : 'default'}
            returnKeyType="next"
          />
          <EntryField
            testID="auth-password"
            label={t.auth.password}
            value={auth.password.get()}
            onChangeText={(value) => auth.password.set(value)}
            secureTextEntry={!passwordVisible}
            autoCapitalize="none"
            returnKeyType={isRegister ? 'next' : 'done'}
            onSubmitEditing={isRegister ? undefined : submit}
            trailing={
              <EntryLink
                bold
                label={passwordVisible ? t.auth.hidePassword : t.auth.showPassword}
                accessibilityLabel={passwordVisible ? t.entry.hidePassword : t.entry.showPassword}
                onPress={() => setPasswordVisible((visible) => !visible)}
                style={styles.passwordToggle}
              />
            }
          />
          {isRegister ? (
            <EntryField
              testID="auth-confirm-password"
              label={t.auth.confirmPassword}
              error={mismatch}
              value={auth.confirmPassword.get()}
              onChangeText={(value) => auth.confirmPassword.set(value)}
              secureTextEntry={!passwordVisible}
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          ) : null}
          {submitting ? (
            <EntryNotice>
              <EntryProgress text={t.auth.connecting} />
            </EntryNotice>
          ) : null}
          <View ref={submitRef} collapsable={false}>
            <AlpineButton
              label={isRegister ? t.entry.createAccount : t.entry.signIn}
              onPress={onSubmit}
              disabled={submitting}
              testID="auth-submit"
            />
          </View>
          {isRegister ? null : (
            <EntryLink
              testID="auth-forgot-password"
              label={t.password.forgot}
              onPress={() => {
                onDismissBanner?.();
                onOpenBeside('reset');
              }}
              disabled={submitting}
            />
          )}
          <EntryLink
            testID="auth-switch-mode"
            label={isRegister ? t.auth.toggleLogin : t.auth.toggleRegister}
            onPress={() => onModeChange(isRegister ? 'login' : 'register')}
            disabled={submitting}
          />
          {isSocialLoginEnabled() ? (
            <>
              <View style={styles.or}>
                <View style={styles.orLine} />
                <AlpineText style={styles.orText}>{t.auth.orSocial}</AlpineText>
                <View style={styles.orLine} />
              </View>
              <View style={twoColumns ? styles.socialRow : styles.socialColumn}>
                {(['google', 'facebook'] as const).map((provider) => (
                  <View key={provider} style={twoColumns ? styles.socialHalf : null}>
                    <AlpineButton
                      label={t.auth[provider]}
                      tone="secondary"
                      arrow={false}
                      onPress={() => onSocialLogin(provider)}
                      disabled={submitting}
                      testID={`auth-social-${provider}`}
                      style={styles.socialButton}
                    />
                  </View>
                ))}
              </View>
            </>
          ) : null}
          <EntryLink testID="auth-privacy" label={t.privacyInfo.title} onPress={() => onOpenBeside('privacy')} disabled={submitting} />
        </View>
      </EntryScreen>
    </EntrySubmitContext.Provider>
  );
});

const styles = StyleSheet.create({
  welcome: { paddingHorizontal: 0 },
  welcomeLogo: { alignSelf: 'center', marginVertical: 24 },
  rideLeftOpen: { marginBottom: 16, paddingLeft: 12, borderLeftWidth: 4, borderLeftColor: ALPINE_DAY.label },
  welcomeText: { flexGrow: 1, justifyContent: 'center', paddingVertical: 14 },
  welcomeActions: { width: '90%', alignSelf: 'center', gap: 12 },
  form: { gap: 12 },
  success: { marginBottom: 16 },
  passwordToggle: { paddingHorizontal: 12 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  orLine: { flex: 1, minWidth: 12, height: 1, backgroundColor: ALPINE_DAY.line },
  orText: { flexShrink: 1, textAlign: 'center' },
  socialRow: { flexDirection: 'row', gap: 12 },
  socialColumn: { gap: 12 },
  socialHalf: { flex: 1 },
  socialButton: { paddingHorizontal: 12 },
});
