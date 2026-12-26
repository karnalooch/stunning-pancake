import * as fs from 'fs';
import * as path from 'path';
import React from 'react';
import { Linking, Platform } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { stringsPl } from '../../src/i18n/strings.pl';
import { StartAlpine } from '../../src/screens/alpine/StartAlpine';

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => ({ loaded: true, failed: false }) }));
jest.mock('../../src/components/DevEnvironmentBanner', () => ({ DevEnvironmentBanner: () => null }));

const mockTrigger = jest.fn();
jest.mock('../../src/services/HapticService', () => ({
  HapticService: { trigger: (...args: unknown[]) => mockTrigger(...args) },
}));

let mockRisk: 'location' | 'approximate' | 'battery' | null = null;
jest.mock('../../src/hooks/useRideRisk', () => ({ useRideRisk: () => mockRisk }));

type Props = React.ComponentProps<typeof StartAlpine>;

function mount(overrides: Partial<Props> = {}) {
  const props: Props = {
    isRecording: false,
    onStartRide: jest.fn(),
    onGoToRide: jest.fn(),
    onOpenGpsWizard: jest.fn(),
    onBackToToday: jest.fn(),
    ...overrides,
  };
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<StartAlpine {...props} />);
  });
  const byId = (id: string) => tree.root.findAll((n) => n.props?.testID === id && typeof n.props?.onPress === 'function' || (n.props?.testID === id && n.props?.accessibilityRole === 'radio'));
  const has = (id: string) => tree.root.findAll((n) => n.props?.testID === id).length > 0;
  const texts = () => tree.root.findAllByType('Text' as never).map((n) => String(n.props.children));
  return { tree, props, byId, has, texts };
}

describe('StartAlpine', () => {
  test('ready state: keeps every testID, no choice of a sport (#498), static GPS note', () => {
    const { has, texts, tree } = mount();
    for (const id of [
      'start-ride-primary',
      'start-ride-gps-diagnostics',
    ]) {
      expect(has(id)).toBe(true);
    }
    expect(has('start-ride-go-live')).toBe(false);
    const all = texts().join('|');
    expect(all).toContain('Przygotowanie jazdy');
    expect(all).toContain('Rozpocznij zapis');
    expect(all).toContain('Pomiar GPS włączy się po starcie');
    expect(all).not.toMatch(/Indoor|tętn/i);
    expect(all).not.toMatch(/rodzaj|rower|bieg|walking/i);
    expect(tree.root.findAll((n) => ['radio', 'radiogroup'].includes(n.props?.accessibilityRole as string))).toEqual([]);
  });

  test.each([
    ['battery', 'oszczędza baterię'],
    ['location', 'nie pozwala 4VELO na stałą lokalizację'],
    ['approximate', 'Trasa się nie zapisze|Dokładna lokalizacja jest wyłączona, a bez niej 4VELO nie zapisze trasy.'],
  ] as const)('a phone setting threatens the recording (%s): a calm note that does not block the start', async (risk, says) => {
    mockRisk = risk;
    const { byId, props, texts, tree } = mount();
    mockRisk = null;
    expect(texts().join('|')).toContain(says);
    expect(texts()).toContain('Sprawdź GPS'); // the note names this button
    const note = tree.root.findAll((n) => n.props?.testID === 'start-ride-risk' && n.props.style !== undefined)[0]!;
    expect(note.props.accessibilityRole).toBeUndefined();
    await act(async () => byId('start-ride-primary')[0]!.props.onPress());
    expect(props.onStartRide).toHaveBeenCalledTimes(1);
  });

  test('nothing threatens it, or a ride is on: no note', () => {
    expect(mount().has('start-ride-risk')).toBe(false);
    mockRisk = 'battery';
    expect(mount({ isRecording: true }).has('start-ride-risk')).toBe(false);
    mockRisk = null;
  });

  test('every new ride is a bike ride; the touch itself does not vibrate', async () => {
    mockTrigger.mockClear();
    const { byId, props } = mount();
    await act(async () => {
      byId('start-ride-primary')[0]!.props.onPress();
    });
    expect(props.onStartRide).toHaveBeenCalledTimes(1);
    expect(props.onStartRide).toHaveBeenCalledWith('BIKE');
    expect(mockTrigger).not.toHaveBeenCalled(); // useRideLifecycle does, once it knows the result
  });

  test('two quick taps call onStartRide once and the button is busy (R-05)', async () => {
    let resolve!: () => void;
    const onStartRide = jest.fn(() => new Promise<void>((r) => (resolve = r)));
    const { byId, texts } = mount({ onStartRide });
    const press = byId('start-ride-primary')[0]!.props.onPress;
    await act(async () => {
      press();
      press();
    });
    expect(onStartRide).toHaveBeenCalledTimes(1);
    const button = byId('start-ride-primary').find((n) => n.props.accessibilityState)!;
    expect(button.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(texts().join('|')).toContain('Uruchamianie');
    await act(async () => {
      resolve();
    });
    const after = byId('start-ride-primary').find((n) => n.props.accessibilityState)!;
    expect(after.props.accessibilityState.busy).toBe(false);
  });

  test('a start can be retried after the previous one finished', async () => {
    const onStartRide = jest.fn().mockResolvedValue(undefined);
    const { byId } = mount({ onStartRide });
    await act(async () => byId('start-ride-primary')[0]!.props.onPress());
    await act(async () => byId('start-ride-primary')[0]!.props.onPress());
    expect(onStartRide).toHaveBeenCalledTimes(2);
  });

  test('start error: Polish message, raw text only as detail, dismissable', () => {
    const onDismiss = jest.fn();
    const { has, texts, tree } = mount({
      startRideError: 'Pending session recovery required',
      onDismissStartRideError: onDismiss,
    });
    expect(has('start-ride-error')).toBe(true);
    const all = texts();
    expect(all).toContain('Nie udało się rozpocząć jazdy');
    expect(all).toContain('Pending session recovery required');
    const close = tree.root.find((n) => n.props?.accessibilityLabel === 'Zamknij' && typeof n.props.onPress === 'function');
    act(() => close.props.onPress());
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  test('location switched off: the refusal has a button to the phone settings, and words when they do not open', async () => {
    const open = jest.spyOn(Linking, 'sendIntent').mockResolvedValue(undefined);
    jest.replaceProperty(Platform, 'OS', 'android');
    const { byId, texts, has } = mount({ startRideError: stringsPl.rideMessages.locationServicesOff });
    expect(texts()).toContain(stringsPl.rideMessages.locationServicesOff);
    await act(async () => byId('start-ride-location-open')[0]!.props.onPress());
    expect(open).toHaveBeenCalledWith('android.settings.LOCATION_SOURCE_SETTINGS');
    expect(has('start-ride-location-where')).toBe(false);
    open.mockRejectedValue(new Error('no such page'));
    await act(async () => byId('start-ride-location-open')[0]!.props.onPress());
    expect(texts().join('|')).toContain(stringsPl.gpsAlpine.whereServices);
    jest.restoreAllMocks();
    expect(mount({ startRideError: stringsPl.rideMessages.locationOff }).has('start-ride-location-open')).toBe(false);
  });

  test('ride edge messages keep their urgency: alert for error/warning/offline, plain for success', () => {
    for (const [variant, isAlert] of [['error', true], ['warning', true], ['offline', true], ['success', false]] as const) {
      const { tree } = mount({ rideEdgeMessage: { title: 'T', message: 'M', variant } });
      const node = tree.root.findAll((n) => n.props?.testID === 'start-ride-edge-message' && typeof n.props.style !== 'undefined')[0]!;
      expect(node.props.accessibilityRole === 'alert').toBe(isAlert);
    }
  });

  test('recording: go-live button instead of start', () => {
    const { byId, has } = mount({ isRecording: true });
    expect(has('start-ride-go-live')).toBe(true);
    expect(has('start-ride-primary')).toBe(false);
    expect(has('start-ride-gps-diagnostics')).toBe(true);
  });

  test('wizard, back-to-Today and GPS recovery callbacks', () => {
    const onGpsRecoveryPress = jest.fn();
    const { byId, props, has } = mount({ gpsRecoveryVisible: true, onGpsRecoveryPress });
    act(() => byId('start-ride-gps-diagnostics')[0]!.props.onPress());
    act(() => byId('start-ride-back-today')[0]!.props.onPress());
    expect(props.onOpenGpsWizard).toHaveBeenCalledTimes(1);
    expect(props.onBackToToday).toHaveBeenCalledTimes(1);
    expect(has('gps-recovery')).toBe(true);
  });
});

describe('integration contract', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '../../src', p), 'utf8');

  test('shell picks the view by presentation', () => {
    const shell = read('bootstrap/NavigationShell.tsx');
    expect(shell).toContain("presentation === 'alpine' ? (");
    expect(shell).toContain('<StartAlpine');
    expect(shell).toContain('<StartTab');
    expect(shell).toContain('<StartRideScreen');
  });

  test('GPS wizard / diagnostics navigation is identical in the legacy and alpine branches', () => {
    const shell = read('bootstrap/NavigationShell.tsx');
    const tab = shell.slice(shell.indexOf('<Tab.Screen name="StartRide">'), shell.indexOf('<Tab.Screen name="Club">'));
    const alpine = tab.slice(tab.indexOf('<StartTab'), tab.indexOf('<StartRideScreen'));
    const legacy = tab.slice(tab.indexOf('<StartRideScreen'));
    const wizard = "onOpenGpsWizard={() => navRef.current?.navigate('GpsDiagnostics')}";
    expect(alpine).toContain(wizard);
    expect(legacy).toContain(wizard);
  });

  test('the new ride buttons belong to the new ride screen alone', () => {
    const src = path.join(__dirname, '../../src');
    const users = (fs.readdirSync(src, { recursive: true }) as string[])
      .filter((file) => /\.tsx?$/.test(file) && path.basename(file) !== 'AlpineRideActions.tsx')
      .filter((file) => /['"/]AlpineRideActions['"]/.test(fs.readFileSync(path.join(src, file), 'utf8')));
    expect(users.map((file) => path.basename(file))).toEqual(['RideAlpine.tsx']);
  });

  test('new screen stays out of the recording path and has no raw colours or SVG', () => {
    const src = read('screens/alpine/StartAlpine.tsx');
    expect(src).not.toMatch(/GpsSyncManager|gpsSyncStorage|rideSessionService|useRideLifecycle|sessionDurability|mmkv/i);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/react-native-svg|\.svg/);
  });
});
