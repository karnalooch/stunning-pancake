import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LoadingScreen } from '../presentation/entry/LoadingScreen';
import { ALPINE_DAY } from '../theme/alpineIvory';
import { useI18n } from '../i18n/useI18n';
import { AppUpdateBar } from './AppUpdateBar';
import { EndRideBar } from './EndRideBar';
import { reportCrash, useAppUpdate } from './appUpdate';
import { noteFirstScreen } from '../bootstrap/startMarks';

class Guard extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode; onError?: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** When even the crash screen fails. */
function LastResort() {
  const copy = useI18n((s) => s.t).entry;
  return (
    <View testID="app-last-resort" style={styles.last}>
      <Text style={styles.text}>{copy.crashTitle}</Text>
      <Text style={styles.text}>{copy.crashBody}</Text>
    </View>
  );
}

/** The app itself; a screen reader must not reach it under the restart screen. */
function Screens({ children }: { children: React.ReactNode }) {
  const restarting = useAppUpdate((s) => s.step === 'restarting');
  return (
    <View
      testID="app-screens"
      style={styles.page}
      importantForAccessibility={restarting ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={restarting}
    >
      {children}
    </View>
  );
}

/** A restart ends whatever is pressed now, so nothing can be pressed. */
function Restarting() {
  const restarting = useAppUpdate((s) => s.step === 'restarting');
  const text = useI18n((s) => s.t).appUpdate.restarting;
  return restarting ? (
    <View testID="app-restarting" style={StyleSheet.absoluteFill}>
      <LoadingScreen text={text} />
    </View>
  ) : null;
}

/** The root of the app: the way to a fix stands next to the app, not inside it. */
export function withAppUpdates(App: React.ComponentType): React.ComponentType {
  return function AppWithUpdates() {
    React.useEffect(noteFirstScreen, []);
    return (
      <View style={styles.page}>
        <Guard fallback={null}>
          <AppUpdateBar />
        </Guard>
        <Guard fallback={null}>
          <EndRideBar />
        </Guard>
        <Screens>
          <Guard fallback={<LastResort />} onError={reportCrash}>
            <App />
          </Guard>
        </Screens>
        <Guard fallback={null}>
          <Restarting />
        </Guard>
      </View>
    );
  };
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  last: { flex: 1, justifyContent: 'center', padding: 20, gap: 12, backgroundColor: ALPINE_DAY.bgTop },
  text: { fontSize: 16, lineHeight: 22, color: ALPINE_DAY.ink },
});
