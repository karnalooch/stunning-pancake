import type { RideFinishState } from '../features/ride/model/RideFinishState';
import type { NavigatorScreenParams } from '@react-navigation/native';
import type { FeedbackScreen } from '../services/feedbackQueue';

export type MainTabParamList = {
  Today: undefined;
  Discover: undefined;
  StartRide: undefined;
  Club: undefined;
  You: undefined;
  Tracking: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  Settings: undefined;
  /** The "Rides" part of Settings, from the paused ride. Without a public link, as the next one. */
  RideSettings: undefined;
  RideLayout: { fromRide: boolean };
  TrainingLog: undefined;
  GpsDiagnostics: undefined;
  Feedback: { from: FeedbackScreen };
  Privacy: undefined;
  ChangePassword: undefined;
  PrivacyZones: undefined;
  DeleteAccount: undefined;
  FontLicences: undefined;
  MapLicence: undefined;
  Licences: undefined;
  Licence: { index: number };
  Clubs: undefined;
  Segments: undefined;
  ExploreMap: undefined;
  Marketplace: undefined;
  ActivityDetail: { activityId: number };
  PerformanceTrends: undefined;
  GlobalLeaderboard: undefined;
  RideSummary: RideFinishState;
  VisionGallery: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
