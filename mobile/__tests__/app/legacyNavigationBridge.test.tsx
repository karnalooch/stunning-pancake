/** The numbers of the ride reach the app's screens through this bridge (item 141). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const mockShell = jest.fn((_props: unknown) => null);
jest.mock('../../src/bootstrap/NavigationShell', () => ({ NavigationShell: (props: unknown) => mockShell(props) }));

import { LegacyNavigationBridge } from '../../src/app/navigation/LegacyNavigationBridge';
import type { RideController } from '../../src/features/ride/controller/RideController';

test('the time stood without a pause and the number of the ride are passed on to the screens', () => {
  const ride = { rideId: '601', stoppedS: 300, stoppedM: 120 } as RideController;
  const noop = () => undefined;
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(
      <LegacyNavigationBridge
        user={{ id: 1, username: 'rider', tenant_id: null }}
        ride={ride}
        openOnRide={false}
        startRideError={null}
        clearStartRideError={noop}
        rideEdgeMessage={null}
        clearRideEdgeMessage={noop}
        setRideEdgeMessage={noop}
        onLogout={noop}
      />,
    );
  });
  expect(mockShell.mock.lastCall![0]).toMatchObject({ rideId: '601', stoppedS: 300, stoppedM: 120 });
  act(() => tree.unmount());
});
