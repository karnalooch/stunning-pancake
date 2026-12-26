import React from 'react';

import {
  NavigationShell,
  type NavigationShellProps,
} from '../../bootstrap/NavigationShell';
import type {
  RideController,
  RideControllerNotice,
} from '../../features/ride/controller/RideController';

type LegacyNavigationBridgeProps = {
  user: NavigationShellProps['user'];
  ride: RideController;
  openOnRide: boolean;
  startRideError: string | null;
  clearStartRideError: () => void;
  rideEdgeMessage: RideControllerNotice | null;
  clearRideEdgeMessage: () => void;
  setRideEdgeMessage: (message: RideControllerNotice | null) => void;
  onLogout: () => void;
};

export function LegacyNavigationBridge({
  user,
  ride,
  openOnRide,
  startRideError,
  clearStartRideError,
  rideEdgeMessage,
  clearRideEdgeMessage,
  setRideEdgeMessage,
  onLogout,
}: LegacyNavigationBridgeProps) {
  return (
    <NavigationShell
      user={user}
      openOnRide={openOnRide}
      isRecording={ride.isRecording}
      rideId={ride.rideId}
      ridePaused={ride.ridePaused}
      rideStopping={ride.rideStopping}
      onPauseRide={() => ride.pause()}
      onResumeRide={() => ride.resume()}
      liveSpeed={ride.liveSpeed}
      liveDistanceKm={ride.liveDistanceKm}
      unrecordedKm={ride.unrecordedKm}
      unrecordedS={ride.unrecordedS}
      stoppedS={ride.stoppedS}
      stoppedM={ride.stoppedM}
      liveElevationGainM={ride.liveElevationGainM}
      liveElapsedS={ride.liveElapsedS}
      liveCoord={ride.liveCoord}
      gpsSignal={ride.gpsSignal}
      gpsRecoveryVisible={ride.gpsRecoveryVisible}
      unsentPoints={ride.unsentPoints}
      gpsRecoveryBusy={ride.gpsRecoveryBusy}
      rideFinishState={ride.rideFinishState}
      setRideFinishState={ride.setRideFinishState}
      startRideError={startRideError}
      clearStartRideError={clearStartRideError}
      rideEdgeMessage={rideEdgeMessage}
      clearRideEdgeMessage={clearRideEdgeMessage}
      setRideEdgeMessage={setRideEdgeMessage}
      onGpsRecoveryPress={() => void ride.handleGpsRecoveryPress()}
      onStartRide={ride.handleStartRide}
      onStopRide={ride.handleStopRide}
      onLogout={onLogout}
    />
  );
}
