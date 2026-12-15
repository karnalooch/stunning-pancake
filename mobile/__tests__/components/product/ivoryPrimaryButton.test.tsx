import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { PrimaryButton } from '../../../src/components/product/PrimaryButton';

jest.mock('react-native-unistyles', () => {
  const { grandPrixTheme } = jest.requireActual('../../../src/theme/grandPrix');
  return {
    StyleSheet: {
      create: (fn: (theme: typeof grandPrixTheme) => unknown) => fn(grandPrixTheme),
    },
    useUnistyles: () => ({ theme: grandPrixTheme }),
  };
});

jest.mock('../../../src/components/product/IvoryButtonFace', () => {
  const { View } = jest.requireActual('react-native');
  return {
    IvoryButtonFace: ({ disabled }: { disabled?: boolean }) => (
      <View testID={disabled ? 'ivory-face-disabled' : 'ivory-face'} />
    ),
  };
});

describe('Alpine Ivory primary control integration', () => {
  it('keeps the existing press action, native accessibility, and stable test ID', async () => {
    const onPress = jest.fn();
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <PrimaryButton label="Start" onPress={onPress} testID="start-ride-primary" treatment="alpineIvory" />,
      );
    });

    const findControl = () => {
      const match = tree.root.findAll(
        (node) => node.props.accessibilityRole === 'button' && node.props.onPress === onPress,
      )[0];
      if (!match) throw new Error('Native button was not rendered');
      return match;
    };
    const button = findControl();
    expect(button.props.accessibilityLabel).toBe('Start');
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.testID).toBe('start-ride-primary');
    expect(button.props.disabled).toBe(false);
    expect(tree.root.findAllByProps({ testID: 'ivory-face' }).length).toBeGreaterThan(0);
    await act(async () => { button.props.onPress(); });
    expect(onPress).toHaveBeenCalledTimes(1);

    await act(async () => {
      tree.update(
        <PrimaryButton label="Starting" onPress={onPress} testID="start-ride-primary" treatment="alpineIvory" disabled />,
      );
    });
    const waiting = findControl();
    expect(waiting.props.disabled).toBe(true);
    expect(waiting.props.accessibilityState).toEqual({ disabled: true });
    expect(tree.root.findAllByProps({ testID: 'ivory-face-disabled' }).length).toBeGreaterThan(0);
    await act(async () => { tree.unmount(); });
  });
});
