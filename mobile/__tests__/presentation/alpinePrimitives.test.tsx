import * as fs from 'fs';
import * as path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AlpineButton } from '../../src/presentation/alpine/AlpineButton';
import { AlpineChip } from '../../src/presentation/alpine/AlpineChip';
import { AlpineText } from '../../src/presentation/alpine/AlpineText';
import { AlpineTile } from '../../src/presentation/alpine/AlpineTile';
import { AboveTabBarContext, AlpineScreen } from '../../src/presentation/alpine/AlpineScreen';
import { ALPINE_DAY } from '../../src/theme/alpineIvory';
import { ALPINE_START } from '../../src/theme/alpineIvoryParts';

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});

function render(el: React.ReactElement) {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(el);
  });
  return tree;
}
const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
const findButton = (tree: TestRenderer.ReactTestRenderer) =>
  tree.root.find((n) => n.props?.accessibilityRole === 'button' && typeof n.props?.accessibilityState === 'object');

test('the tab bar keeps clear of the bottom edge, so the screen above it does not (#540)', () => {
  const edges = (tree: TestRenderer.ReactTestRenderer) => tree.root.find((n) => Array.isArray(n.props.edges)).props.edges;
  expect(edges(render(<AlpineScreen />))).toEqual(['top', 'bottom']);
  expect(edges(render(<AboveTabBarContext.Provider value><AlpineScreen /></AboveTabBarContext.Provider>))).toEqual(['top']);
});

test('the tails of p, y, g, j fit in the line of a title (#540)', () => {
  const style = flat(render(<AlpineText variant="title">x</AlpineText>).root.findByType('Text' as never).props.style);
  // Instrument Sans: ascent .97, descent .25; Android takes half of what is missing from each side.
  expect((style.lineHeight / style.fontSize - 1.22) / 2 + 0.25).toBeGreaterThanOrEqual(0.216);
});

describe('AlpineButton', () => {
  test('exposes role, label and a touch target of at least 48 dp for every tone', () => {
    for (const tone of ['primary', 'secondary', 'start', 'ride', 'rideEnd'] as const) {
      const tree = render(<AlpineButton label="Start" tone={tone} onPress={jest.fn()} testID="b" />);
      const b = findButton(tree);
      expect(b.props.accessibilityLabel).toBe('Start');
      const style = flat(typeof b.props.style === 'function' ? b.props.style({ pressed: false }) : b.props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(48);
    }
  });

  test('calls onPress and forwards press-in/out', () => {
    const onPress = jest.fn();
    const onPressIn = jest.fn();
    const tree = render(<AlpineButton label="Go" onPress={onPress} onPressIn={onPressIn} />);
    const b = findButton(tree);
    act(() => {
      b.props.onPressIn();
      b.props.onPress();
    });
    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('disabled and busy are announced and inert', () => {
    const disabled = findButton(render(<AlpineButton label="Go" disabled onPress={jest.fn()} />));
    expect(disabled.props.accessibilityState).toMatchObject({ disabled: true });
    expect(disabled.props.disabled).toBe(true);
    const busy = findButton(render(<AlpineButton label="Go" busy onPress={jest.fn()} />));
    expect(busy.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(flat(busy.props.style({ pressed: false })).opacity).toBe(0.8);
  });

  test('primary/secondary carry a decorative arrow, RIDE tones do not', () => {
    const arrows = (tone: 'primary' | 'secondary' | 'ride' | 'rideEnd') =>
      render(<AlpineButton label="Go" tone={tone} testID="b" onPress={jest.fn()} />).root.findAllByProps({ testID: 'b-arrow' });
    expect(arrows('primary').length).toBeGreaterThan(0);
    expect(arrows('secondary').length).toBeGreaterThan(0);
    expect(arrows('ride').length).toBe(0);
    expect(arrows('rideEnd').length).toBe(0);
  });

  test('the arrow is centred over the whole height, without percentages', () => {
    const tree = render(<AlpineButton label="Go" testID="b" onPress={jest.fn()} />);
    const side = flat(tree.root.findAllByProps({ testID: 'b-arrow' })[0]!.parent!.props.style);
    expect(side).toMatchObject({ position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' });
  });

  test('start: olive label and icons, also while busy; grey when disabled', () => {
    const colours = (props: { busy?: boolean; disabled?: boolean }) => {
      const root = render(<AlpineButton label="Go" tone="start" leadingIcon="ui-play" onPress={jest.fn()} {...props} />).root;
      return [
        flat(root.findByType('Text' as never).props.style).color,
        ...root.findAllByType('Image' as never).map((icon) => flat(icon.props.style).tintColor),
      ];
    };
    const { ink } = ALPINE_START;
    expect(colours({})).toEqual([ink, ink, ink]);
    expect(colours({ busy: true })).toEqual([ink, ink, ink]);
    expect(colours({ disabled: true })).toEqual([ALPINE_DAY.disabledInk, undefined, undefined]);
  });

  test('start: the label keeps 4.5:1 on the whole gradient, also pressed', () => {
    const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
    const luminance = (hex: string, brightness: number) => {
      const [r, g, b] = channels(hex)
        .map((c) => c * brightness)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const face of ALPINE_START.face.colors) {
      for (const brightness of [1, ALPINE_START.pressedBrightness]) {
        const contrast = (luminance(face, brightness) + 0.05) / (luminance(ALPINE_START.ink, brightness) + 0.05);
        expect(contrast).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test('text scales with the system font size', () => {
    const tree = render(<AlpineButton label="Go" onPress={jest.fn()} />);
    expect(tree.root.findByType('Text' as never).props.allowFontScaling).toBe(true);
  });
});

describe('other primitives', () => {
  test('AlpineText title is a header and scales', () => {
    const tree = render(<AlpineText variant="title">Hi</AlpineText>);
    const t = tree.root.findByType('Text' as never);
    expect(t.props.accessibilityRole).toBe('header');
    expect(t.props.allowFontScaling).toBe(true);
  });

  test('AlpineTile is a button only when pressable', () => {
    const plain = render(<AlpineTile testID="t" />);
    expect(plain.root.findAll((n) => n.props?.accessibilityRole === 'button').length).toBe(0);
    const onPress = jest.fn();
    const tree = render(<AlpineTile testID="t" accessibilityLabel="x" onPress={onPress} />);
    const b = tree.root.find((n) => n.props?.accessibilityRole === 'button');
    act(() => b.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('AlpineChip renders its label for all states', () => {
    for (const [paused, night] of [[false, false], [true, false], [false, true], [true, true]]) {
      const tree = render(<AlpineChip label="Pauza" paused={paused} night={night} />);
      expect(tree.root.findByType('Text' as never).props.children).toBe('Pauza');
    }
  });

  test('AlpineScreen renders children', () => {
    const tree = render(
      <AlpineScreen testID="s">
        <AlpineText>Body</AlpineText>
      </AlpineScreen>,
    );
    expect(tree.root.findByProps({ testID: 's' })).toBeTruthy();
  });
});

describe('source guards', () => {
  const dir = path.join(__dirname, '../../src/presentation/alpine');
  const files = fs.readdirSync(dir).filter((f) => (f.endsWith('.ts') || f.endsWith('.tsx')) && f !== 'icons.ts');
  test.each(files)('%s has no raw colours, SVG or recording-path imports', (f) => {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/rgba?\(/);
    expect(src).not.toMatch(/react-native-svg|\.svg/);
    expect(src).not.toMatch(/GpsSyncManager|gpsSyncStorage|rideSessionService|useRideLifecycle|mmkv/i);
  });
});
