import type { ActivitySportType } from '../../../types/activitySport';
import type { RideFinishState } from '../model/RideFinishState';

export type { RideFinishState, RideSummaryPayload } from '../model/RideFinishState';

export type RideControllerNotice = {
  title: string;
  message: string;
  variant?: 'error' | 'warning' | 'offline' | 'success';
};

export type RideStopResult = {
  navigated: boolean;
  target?: 'Today';
};

/** 'superseded': somebody signed in or out meanwhile; the session is theirs. */
export type OfflineRideResult = 'shown' | 'no-ride' | 'superseded';

export type RideControllerOptions = {
  onStartRideError?: (message: string | null) => void;
  onStartRideSuccess?: () => void;
  onEdgeMessage?: (message: RideControllerNotice | null) => void;
  deterministicFinishKind?: RideFinishState['kind'];
};

export interface RideController {
  isRecording: boolean;
  ridePaused: boolean;
  /** STOP was pressed and has no result yet. */
  rideStopping: boolean;
  pause: () => Promise<boolean>;
  resume: () => Promise<boolean>;
  liveSpeed: number;
  liveDistanceKm: number;
  liveElevationGainM: number;
  liveElapsedS: number;
  liveCoord: [number, number] | null;
  /** The phone receives GPS now; not whether the points were sent. */
  gpsSignal: boolean;
  gpsRecoveryVisible: boolean;
  /** Points the server does not have yet, also those just recorded. */
  unsentPoints: number;
  gpsRecoveryBusy: boolean;
  rideFinishState: RideFinishState | null;
  setRideFinishState: (value: RideFinishState | null) => void;
  onUserSessionReady: (userId: number | null) => Promise<void>;
  onOfflineAccount: (userId: number) => Promise<OfflineRideResult>;
  handleGpsRecoveryPress: () => Promise<void>;
  handleStartRide: (activityType?: ActivitySportType, eventId?: number) => Promise<boolean>;
  handleStopRide: () => Promise<RideStopResult | void>;
  clearEdgeMessage: () => void;
}
