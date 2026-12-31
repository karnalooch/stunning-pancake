import React, { useEffect, useRef, useState } from 'react';
import { Share, StatusBar, View } from 'react-native';
import type { NavigationContainerRef } from '@react-navigation/native';
import { NavigationContainer, useIsFocused } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useUnistyles } from 'react-native-unistyles';
import type { UserProfile } from '@4velo/api-client';
import { AlpineTabBar } from '../navigation/AlpineTabBar';
import { ProductTabBar } from '../navigation/ProductTabBar';
import type { MainTabParamList, RootStackParamList } from '../navigation/types';
import { RideDashboardScreen } from '../screens/RideDashboardScreen';
import { StartRideScreen } from '../screens/StartRideScreen';
import { ActivityAlpine } from '../screens/alpine/ActivityAlpine';
import { ChangePasswordAlpine } from '../screens/alpine/ChangePasswordAlpine';
import { ClubAlpine } from '../screens/alpine/ClubAlpine';
import { DeleteAccountAlpine } from '../screens/alpine/DeleteAccountAlpine';
import { DiscoverAlpine } from '../screens/alpine/DiscoverAlpine';
import { FeedbackAlpine } from '../screens/alpine/FeedbackAlpine';
import { FontLicencesAlpine } from '../screens/alpine/FontLicencesAlpine';
import { MapLicenceAlpine } from '../screens/alpine/MapLicenceAlpine';
import { OpenSourceLicenceAlpine, OpenSourceLicencesAlpine } from '../screens/alpine/OpenSourceLicencesAlpine';
import { GpsAlpine } from '../screens/alpine/GpsAlpine';
import { HistoryAlpine } from '../screens/alpine/HistoryAlpine';
import { InPreparation } from '../screens/alpine/InPreparation';
import { PrivacyAlpine } from '../screens/alpine/PrivacyAlpine';
import { PrivacyZonesAlpine } from '../screens/alpine/PrivacyZonesAlpine';
import { RideSettingsAlpine, SettingsAlpine } from '../screens/alpine/SettingsAlpine';
import { RideAlpine } from '../screens/alpine/RideAlpine';
import { RideLayoutAlpine } from '../screens/alpine/RideLayoutAlpine';
import { forgetRideBrightness } from '../components/ride/brightness/useRideBrightness';
import { RideSummaryAlpine } from '../screens/alpine/RideSummaryAlpine';
import { StartAlpine } from '../screens/alpine/StartAlpine';
import { TodayAlpine } from '../screens/alpine/TodayAlpine';
import { YouAlpine } from '../screens/alpine/YouAlpine';
import { AboveTabBarContext } from '../presentation/alpine/AlpineScreen';
import { usePresentation } from '../presentation/usePresentation';
import { CityHubScreen } from '../screens/CityHubScreen';
import { AthleteProfileScreen } from '../screens/AthleteProfileScreen';
import { ActiveRideHUDScreen } from '../screens/ActiveRideHUDScreen';
import { RideSummaryScreen } from '../screens/RideSummaryScreen';
import { TrainingLogScreen } from '../screens/TrainingLogScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { GpsDiagnosticsScreen } from '../screens/GpsDiagnosticsScreen';
import { ClubsDirectoryScreen } from '../screens/ClubsDirectoryScreen';
import { SegmentsScreen } from '../screens/SegmentsScreen';
import { ExploreMapScreen } from '../screens/ExploreMapScreen';
import { ActivityDetailScreen } from '../screens/ActivityDetailScreen';
import { PerformanceTrendsScreen } from '../screens/PerformanceTrendsScreen';
import { GlobalLeaderboardScreen } from '../screens/GlobalLeaderboardScreen';
import { MarketplaceScreen } from '../screens/MarketplaceScreen';
import { StackScreenHeader } from '../components/navigation/StackScreenHeader';
import { VisionGalleryScreen } from '../screens/VisionGalleryScreen';
import {
  isVisionFixtures,
  setVisionHomePreviewState,
  setVisionRideFinishKind,
  VISION_HOME_PREVIEW_STATES,
  VISION_RIDE_FINISH_KINDS,
} from './visionFixtures';
import { useI18n } from '../i18n/useI18n';
import { useFrameBudgetMonitor } from '../hooks/useFrameBudgetMonitor';
import { useMotionDegradeMonitor } from '../hooks/useMotionDegrade';
import type { ActivitySportType } from '../services/api';
import { ActivityService } from '../services/api';
import { newestFirst } from '../utils/activityFormat';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { trackEngagement } from '../services/EngagementAnalytics';
import type { RideEdgeMessage } from '../services/apiRetry';
import { startFeedbackDelivery } from '../services/feedbackQueue';
import { getRideGapM } from '../services/rideGaps';
import { ALPINE_NIGHT_RIDE } from '../theme/alpineIvory';
import { EdgeStateBanner } from '../components/ui/EdgeStateBanner';
import { mobileLinking } from '../navigation/linking';
import { RIDE_GRID_ENABLED } from '../ride/rideViews';
import type { RideFinishState } from '../features/ride/model/RideFinishState';

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

export type NavigationShellProps = {
  user: (UserProfile & { username?: string; tenant_id?: string | null }) | Record<string, unknown>;
  /** Restarted without coverage during a ride: open on pause/STOP, not on Today. */
  openOnRide: boolean;
  isRecording: boolean;
  rideId: string | null;
  ridePaused: boolean;
  rideStopping: boolean;
  onPauseRide: () => Promise<boolean>;
  onResumeRide: () => Promise<boolean>;
  liveSpeed: number;
  liveDistanceKm: number;
  unrecordedKm: number;
  unrecordedS?: number;
  stoppedS?: number;
  stoppedM?: number;
  liveElevationGainM: number;
  liveElapsedS: number;
  liveCoord: [number, number] | null;
  gpsSignal: boolean;
  gpsRecoveryVisible: boolean;
  unsentPoints: number;
  gpsRecoveryBusy: boolean;
  rideFinishState: RideFinishState | null;
  setRideFinishState: (v: RideFinishState | null) => void;
  startRideError: string | null;
  clearStartRideError: () => void;
  rideEdgeMessage: RideEdgeMessage | null;
  clearRideEdgeMessage: () => void;
  setRideEdgeMessage: (msg: RideEdgeMessage | null) => void;
  onGpsRecoveryPress: () => void;
  onStartRide: (activityType?: ActivitySportType, eventId?: number) => Promise<boolean>;
  onStopRide: () => Promise<{ navigated: boolean; target?: 'Today' } | void>;
  onLogout: () => void;
};

type MainTabsProps = Omit<
  NavigationShellProps,
  'rideFinishState' | 'setRideFinishState' | 'setRideEdgeMessage'
> & {
  navRef: React.RefObject<NavigationContainerRef<RootStackParamList> | null>;
};

type RootScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  T
>;

/** A screen opened by a link has nothing to go back to: its way out is Today. */
function leave(navigation: RootScreenProps<keyof RootStackParamList>['navigation']) {
  if (navigation.canGoBack()) navigation.goBack();
  else navigation.replace('MainTabs', { screen: 'Today' });
}

/** Under a screen opened from the ride, so it does not flash light while it slides in at night. */
const fromRideStyle = (night: boolean) =>
  night ? { backgroundColor: ALPINE_NIGHT_RIDE.screenFace.colors[0] } : undefined;

/** Only what is opened from a ride has night colours; the screens stay mounted behind the others. */
function LightStatusBar() {
  return useIsFocused() ? <StatusBar barStyle="light-content" /> : null;
}

/**
 * The summary slides in over this screen after the ride has ended. Until the screen is left it
 * keeps showing the ride being ended, not "no ride" (#658).
 */
function RideTab(props: React.ComponentProps<typeof RideAlpine>) {
  const visible = useIsFocused();
  const [ending, setEnding] = useState<{ ride: typeof props; left: boolean } | null>(null);
  const going = props.isRecording || props.isPaused;
  useEffect(() => {
    if (!going) forgetRideBrightness();
  }, [going]);
  if (going && props.isStopping && ending?.ride.liveElapsedS !== props.liveElapsedS) {
    setEnding({ ride: props, left: false });
  } else if (ending && (going ? !props.isStopping : visible && ending.left)) {
    setEnding(null);
  } else if (ending && !going && !visible && !ending.left) {
    setEnding({ ...ending, left: true });
  }
  return <RideAlpine {...(!going && ending ? ending.ride : props)} visible={visible} />;
}

/**
 * An earlier ride may be sent at any moment, also just as the rider touches START. While the screen
 * is open, the notice about that ride neither appears nor gives up its place: the buttons would jump
 * and the touch would land on "back to Today" instead of starting the ride (#828).
 */
function StartTab({ gpsRecoveryVisible = false, ...props }: React.ComponentProps<typeof StartAlpine>) {
  const open = useIsFocused();
  const [shown, setShown] = useState(gpsRecoveryVisible);
  if (!open && shown !== gpsRecoveryVisible) setShown(gpsRecoveryVisible);
  return <StartAlpine {...props} gpsRecoveryVisible={shown} gpsRecoverySent={shown && !gpsRecoveryVisible} />;
}

function MainTabs({
  user,
  openOnRide,
  isRecording,
  rideId,
  ridePaused,
  rideStopping,
  onPauseRide,
  onResumeRide,
  liveSpeed,
  liveDistanceKm,
  unrecordedKm,
  unrecordedS,
  stoppedS,
  stoppedM,
  liveElevationGainM,
  liveElapsedS,
  liveCoord,
  gpsSignal,
  gpsRecoveryVisible,
  unsentPoints,
  gpsRecoveryBusy,
  onGpsRecoveryPress,
  onStartRide,
  onStopRide,
  onLogout,
  navRef,
  startRideError,
  clearStartRideError,
  rideEdgeMessage,
  clearRideEdgeMessage,
}: MainTabsProps) {
  const shellUser = user as {
    id?: unknown;
    username?: string;
    email?: string;
    tenant_id?: string | null;
    tenant_name?: string | null;
  } | null;

  const presentation = usePresentation((state) => state.presentation);
  const { rt } = useUnistyles();
  const night = rt?.themeName === 'grandPrixNight';
  const { t } = useI18n();
  const openSettings = () => navRef.current?.navigate('Settings');

  const gpsRecoveryProps = {
    gpsRecoveryVisible,
    gpsRecoveryBusy,
    onGpsRecoveryPress,
  };

  const handleStartRide = async (
    activityType: ActivitySportType = 'BIKE',
    eventId?: number,
  ) => {
    const ok = await onStartRide(activityType, eventId);
    if (ok) navRef.current?.navigate('MainTabs', { screen: 'Tracking' });
  };

  const handleStopRide = async () => {
    const result = await onStopRide();
    if (result && 'navigated' in result && result.navigated) {
      navRef.current?.navigate('MainTabs', { screen: result.target ?? 'Today' });
    }
  };

  return (
    <Tab.Navigator
      initialRouteName={openOnRide ? 'Tracking' : 'Today'}
      tabBar={(props) => {
        // The new ride screen has no bottom bar (#424 R-N4). Without a ride it stays: it is a way out.
        const onRide = props.state.routes[props.state.index]?.name === 'Tracking';
        const alpineBar = isRecording && onRide ? null : <AlpineTabBar {...props} />;
        return presentation === 'alpine' ? alpineBar : <ProductTabBar {...props} />;
      }}
      screenOptions={{ headerShown: false }}
      screenLayout={({ children }) => <AboveTabBarContext.Provider value>{children}</AboveTabBarContext.Provider>}
    >
      <Tab.Screen name="Today">
        {() =>
          presentation === 'alpine' ? (
            <TodayAlpine
              tenantId={shellUser?.tenant_id ?? null}
              accountConfirmed={shellUser?.username != null}
              isRecording={isRecording}
              liveSpeed={liveSpeed * 3.6}
              liveDistance={liveDistanceKm}
              onOpenStartRide={() => navRef.current?.navigate('MainTabs', { screen: 'StartRide' })}
              onGoToRide={() => navRef.current?.navigate('MainTabs', { screen: 'Tracking' })}
              onOpenSettings={openSettings}
              onOpenHistory={() => navRef.current?.navigate('TrainingLog')}
              rideEdgeMessage={rideEdgeMessage}
              onDismissRideEdgeMessage={clearRideEdgeMessage}
              {...gpsRecoveryProps}
            />
          ) : (
            <RideDashboardScreen
              user={
                shellUser
                  ? {
                      username: shellUser.username ?? 'RIDER',
                      tenant_id: shellUser.tenant_id ?? undefined,
                      tenant_name: shellUser.tenant_name ?? undefined,
                    }
                  : null
              }
              isRecording={isRecording}
              liveSpeed={liveSpeed * 3.6}
              liveDistance={liveDistanceKm}
              onOpenStartRide={() => navRef.current?.navigate('MainTabs', { screen: 'StartRide' })}
              onGoToRide={() => navRef.current?.navigate('MainTabs', { screen: 'Tracking' })}
              onOpenSettings={() => navRef.current?.navigate('Settings')}
              rideEdgeMessage={rideEdgeMessage}
              onDismissRideEdgeMessage={clearRideEdgeMessage}
            />
          )
        }
      </Tab.Screen>
      <Tab.Screen name="Discover">
        {() =>
          presentation === 'alpine' ? (
            <DiscoverAlpine
              sendingOverdue={gpsRecoveryVisible}
              onOpenSettings={openSettings}
              onOpenStartRide={
                isRecording ? undefined : () => navRef.current?.navigate('MainTabs', { screen: 'StartRide' })
              }
              onOpenActivity={(id) => navRef.current?.navigate('ActivityDetail', { activityId: id })}
              onOpenHistory={() => navRef.current?.navigate('TrainingLog')}
            />
          ) : (
            <ExploreMapScreen
              onOpenMarketplace={() => navRef.current?.navigate('Marketplace')}
            />
          )
        }
      </Tab.Screen>
      <Tab.Screen name="StartRide">
        {() =>
          presentation === 'alpine' ? (
            <StartTab
              isRecording={isRecording}
              onStartRide={(sport) => handleStartRide(sport)}
              onGoToRide={() => navRef.current?.navigate('MainTabs', { screen: 'Tracking' })}
              onOpenGpsWizard={() => navRef.current?.navigate('GpsDiagnostics')}
              onBackToToday={() => navRef.current?.navigate('MainTabs', { screen: 'Today' })}
              startRideError={startRideError}
              onDismissStartRideError={clearStartRideError}
              rideEdgeMessage={rideEdgeMessage}
              onDismissRideEdgeMessage={clearRideEdgeMessage}
              {...gpsRecoveryProps}
            />
          ) : (
            <StartRideScreen
              isRecording={isRecording}
              onStartRide={(sport) => void handleStartRide(sport)}
              onGoToRide={() => navRef.current?.navigate('MainTabs', { screen: 'Tracking' })}
              onOpenGpsWizard={() => navRef.current?.navigate('GpsDiagnostics')}
              startRideError={startRideError}
              onDismissStartRideError={clearStartRideError}
              rideEdgeMessage={rideEdgeMessage}
              onDismissRideEdgeMessage={clearRideEdgeMessage}
              {...gpsRecoveryProps}
            />
          )
        }
      </Tab.Screen>
      <Tab.Screen name="Club">
        {() =>
          presentation === 'alpine' ? (
            <ClubAlpine
              sendingOverdue={gpsRecoveryVisible}
              city={shellUser?.tenant_name}
              onOpenSettings={openSettings}
              onOpenStartRide={
                isRecording ? undefined : () => navRef.current?.navigate('MainTabs', { screen: 'StartRide' })
              }
            />
          ) : (
            <CityHubScreen
              user={shellUser ? { username: shellUser.username ?? 'RIDER' } : null}
              onOpenStartRide={() => navRef.current?.navigate('MainTabs', { screen: 'StartRide' })}
              onOpenLeaderboard={() => navRef.current?.navigate('GlobalLeaderboard')}
              onOpenClubs={() => navRef.current?.navigate('Clubs')}
              onOpenSegments={() => navRef.current?.navigate('Segments')}
            />
          )
        }
      </Tab.Screen>
      <Tab.Screen name="You">
        {() =>
          presentation === 'alpine' ? (
            <YouAlpine
              sendingOverdue={gpsRecoveryVisible}
              user={shellUser}
              onOpenSettings={openSettings}
              onOpenHistory={() => navRef.current?.navigate('TrainingLog')}
            />
          ) : (
            <AthleteProfileScreen
              user={shellUser ? { username: shellUser.username } : undefined}
              onLogout={onLogout}
              onTraining={() => navRef.current?.navigate('TrainingLog')}
              onSettings={() => navRef.current?.navigate('Settings')}
              onTrends={() => navRef.current?.navigate('PerformanceTrends')}
            />
          )
        }
      </Tab.Screen>
      <Tab.Screen name="Tracking" options={{ tabBarButton: () => null }}>
        {() => {
          const rideProps = {
            gpsSignal,
            isPaused: ridePaused,
            liveSpeed,
            liveDistanceKm,
            liveElapsedS,
            liveCoord,
            onPause: () => void onPauseRide(),
            onResume: () => void onResumeRide(),
            onStop: () => void handleStopRide(),
            ...gpsRecoveryProps,
          };
          const said = rideEdgeMessage?.title;
          // Said by a notice of its own, with the way to the setting.
          const locationProblem =
            said === t.rideMessages.resumeLocationOff
              ? 'services'
              : said === t.gpsAlpine.permissionTitle
                ? 'permission'
                : said === t.gpsAlpine.preciseTitle
                  ? 'precise'
                  : null;
          const failedAction =
            said === t.rideMessages.stopError
              ? 'stop'
              : said === t.rideMessages.pauseError
                ? 'pause'
                : said === t.rideMessages.resumeError
                  ? 'resume'
                  : null;
          // One at a time: two mounted ride screens would speak every cue twice (#424 R-07).
          return presentation === 'alpine' ? (
            <>
              {night ? <LightStatusBar /> : null}
              <RideTab
                {...rideProps}
                isRecording={isRecording}
                isStopping={rideStopping}
                rideId={rideId}
                accountId={typeof shellUser?.id === 'number' ? shellUser.id : null}
                liveElevationGainM={liveElevationGainM}
                unsentPoints={unsentPoints}
                unrecordedKm={unrecordedKm}
                unrecordedS={unrecordedS}
                stoppedS={stoppedS}
                stoppedM={stoppedM}
                failedAction={failedAction}
                locationProblem={locationProblem}
                night={night}
                onSetUpScreen={RIDE_GRID_ENABLED ? () => navRef.current?.navigate('RideSettings') : undefined}
                onBackToToday={() => navRef.current?.navigate('MainTabs', { screen: 'Today' })}
              />
            </>
          ) : (
            <ActiveRideHUDScreen
              {...rideProps}
              user={shellUser ?? undefined}
              liveElevationGainM={liveElevationGainM}
            />
          );
        }}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

export function NavigationShell(props: NavigationShellProps) {
  const {
    user,
    openOnRide,
    isRecording,
    rideId,
    ridePaused,
    rideStopping,
    onPauseRide,
    onResumeRide,
    liveSpeed,
    liveDistanceKm,
    unrecordedKm,
    unrecordedS,
    stoppedS,
    stoppedM,
    liveElevationGainM,
    liveElapsedS,
    liveCoord,
    gpsSignal,
    gpsRecoveryVisible,
    unsentPoints,
    gpsRecoveryBusy,
    rideFinishState,
    setRideFinishState,
    startRideError,
    clearStartRideError,
    rideEdgeMessage,
    clearRideEdgeMessage,
    setRideEdgeMessage,
    onGpsRecoveryPress,
    onStartRide,
    onStopRide,
    onLogout,
  } = props;

  const shellUser = user as { id?: unknown; username?: string; tenant_id?: string | null } | null;
  const presentation = usePresentation((state) => state.presentation);
  const navRef = useRef<NavigationContainerRef<RootStackParamList>>(null);
  const shareCardRef = useRef<View>(null);
  const { t: mt } = useI18n();
  const { rt } = useUnistyles();
  const night = rt?.themeName === 'grandPrixNight';
  // On a ride that is not paused the way into the editor is a held field, which knows if it stands.
  const canEditLayout = !rideStopping && (ridePaused || !isRecording);
  useFrameBudgetMonitor(isRecording && !ridePaused);
  useMotionDegradeMonitor(isRecording && !ridePaused);

  // Somebody is signed in: their saved reports may go.
  useEffect(() => startFeedbackDelivery(), []);

  useEffect(() => {
    if (!rideFinishState) return;
    navRef.current?.navigate('RideSummary', rideFinishState);
  }, [rideFinishState]);

  // The new summary says itself what STOP found and keeps it up to date. It takes
  // over the message from STOP, which would go on saying "waiting" after sending.
  const stopMessage =
    presentation === 'alpine' &&
    rideEdgeMessage != null &&
    [mt.rideMessages.stopPending, mt.rideMessages.stopSaved, mt.rideMessages.stopError].some(
      (title) => title === rideEdgeMessage.title,
    );
  useEffect(() => {
    if (rideFinishState && stopMessage) clearRideEdgeMessage();
  }, [clearRideEdgeMessage, rideFinishState, stopMessage]);

  // Says only how sharing went, so it ends with the summary: nothing to fix on Today.
  const isShareMessage =
    rideEdgeMessage != null &&
    [mt.errors.shareNoActivity, mt.errors.shareFailed].some((title) => title === rideEdgeMessage.title);
  const sayOnSummary = (title: string, variant: RideEdgeMessage['variant']) => {
    if (navRef.current?.getCurrentRoute()?.name !== 'RideSummary') return;
    setRideEdgeMessage({ title, message: title, variant });
  };

  const handleShareSummary = async () => {
    if (isShareMessage) clearRideEdgeMessage();
    try {
      const history = await ActivityService.getHistory();
      const latest = newestFirst(history)[0];
      if (!latest?.id) {
        sayOnSummary(mt.errors.shareNoActivity, 'warning');
        return;
      }
      const shareData = await ActivityService.getShareData(latest.id);
      const message = [
        `Ride: ${shareData.type}`,
        `Distance: ${shareData.distance_km} km`,
        getRideGapM(latest.id) > 0 ? null : `${mt.activityDetail.stats.avgSpeed}: ${shareData.avg_speed} km/h`,
        `Date: ${shareData.date}`,
      ]
        .filter(Boolean)
        .join('\n');
      const targetView = shareCardRef.current;
      if (targetView) {
        const uri = await captureRef(targetView, {
          format: 'png',
          quality: 1,
          result: 'tmpfile',
        });
        if (await Sharing.isAvailableAsync()) {
          trackEngagement('ride_summary_share', { activity_id: latest.id });
          await Sharing.shareAsync(uri, {
            mimeType: 'image/png',
            dialogTitle: 'Share ride result',
          });
          return;
        }
      }
      await Share.share({ title: '4VELO Ride', message });
      trackEngagement('ride_summary_share', { activity_id: latest.id, fallback: true });
    } catch {
      sayOnSummary(mt.errors.shareFailed, 'error');
    }
  };

  return (
    <>
      {presentation === 'alpine' ? <StatusBar barStyle="dark-content" /> : null}
      <NavigationContainer ref={navRef} linking={mobileLinking}>
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="MainTabs">
            {() => (
              <MainTabs
                user={user}
                openOnRide={openOnRide}
                isRecording={isRecording}
                rideId={rideId}
                ridePaused={ridePaused}
                rideStopping={rideStopping}
                onPauseRide={onPauseRide}
                onResumeRide={onResumeRide}
                liveSpeed={liveSpeed}
                liveDistanceKm={liveDistanceKm}
                unrecordedKm={unrecordedKm}
                unrecordedS={unrecordedS}
                stoppedS={stoppedS}
                stoppedM={stoppedM}
                liveElevationGainM={liveElevationGainM}
                liveElapsedS={liveElapsedS}
                liveCoord={liveCoord}
                gpsSignal={gpsSignal}
                gpsRecoveryVisible={gpsRecoveryVisible}
                unsentPoints={unsentPoints}
                gpsRecoveryBusy={gpsRecoveryBusy}
                onGpsRecoveryPress={onGpsRecoveryPress}
                onStartRide={onStartRide}
                onStopRide={onStopRide}
                onLogout={onLogout}
                navRef={navRef}
                startRideError={startRideError}
                clearStartRideError={clearStartRideError}
                rideEdgeMessage={rideEdgeMessage}
                clearRideEdgeMessage={clearRideEdgeMessage}
              />
            )}
          </Stack.Screen>
          <Stack.Screen
            name="Settings"
            options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
          >
            {({ navigation }: RootScreenProps<'Settings'>) =>
              presentation === 'alpine' ? (
                <SettingsAlpine
                  username={shellUser?.username}
                  onBack={() => leave(navigation)}
                  onOpenHistory={() => navigation.navigate('TrainingLog')}
                  onOpenGps={() => navigation.navigate('GpsDiagnostics')}
                  onOpenRideLayout={canEditLayout ? () => navigation.navigate('RideLayout', { fromRide: false }) : undefined}
                  gpsRecoveryBusy={gpsRecoveryBusy}
                  onSendUnsent={onGpsRecoveryPress}
                  onReport={isRecording ? undefined : () => navigation.navigate('Feedback', { from: 'settings' })}
                  onOpenPrivacy={() => navigation.navigate('Privacy')}
                  onChangePassword={isRecording ? undefined : () => navigation.navigate('ChangePassword')}
                  onOpenZones={isRecording ? undefined : () => navigation.navigate('PrivacyZones')}
                  onDeleteAccount={isRecording ? undefined : () => navigation.navigate('DeleteAccount')}
                  onOpenFontLicences={() => navigation.navigate('FontLicences')}
                  onOpenMapLicence={() => navigation.navigate('MapLicence')}
                  onOpenLicences={() => navigation.navigate('Licences')}
                  rideEdgeMessage={rideEdgeMessage}
                  onDismissRideEdgeMessage={clearRideEdgeMessage}
                  onLogout={onLogout}
                />
              ) : (
                <View style={{ flex: 1 }}>
                  <StackScreenHeader title={mt.settings.title} onBack={() => navigation.goBack()} />
                  <SettingsScreen embedded />
                </View>
              )
            }
          </Stack.Screen>
          {RIDE_GRID_ENABLED ? (
            <Stack.Screen
              name="RideSettings"
              options={{ presentation: 'modal', animation: 'slide_from_bottom', contentStyle: fromRideStyle(night) }}
            >
              {({ navigation }: RootScreenProps<'RideSettings'>) => (
                <>
                  {night ? <LightStatusBar /> : null}
                  <RideSettingsAlpine
                    night={night}
                    onBack={() => leave(navigation)}
                    onOpenRideLayout={canEditLayout ? () => navigation.navigate('RideLayout', { fromRide: true }) : undefined}
                  />
                </>
              )}
            </Stack.Screen>
          ) : null}
          {RIDE_GRID_ENABLED ? (
            // No swipe back on iOS: it would drop the changes without asking.
            <Stack.Screen
              name="RideLayout"
              options={({ route }) => ({ gestureEnabled: false, contentStyle: fromRideStyle(night && route.params.fromRide) })}
            >
              {({ navigation, route }: RootScreenProps<'RideLayout'>) => (
                <>
                  {night && route.params.fromRide ? <LightStatusBar /> : null}
                  <RideLayoutAlpine
                    isRecording={isRecording}
                    isPaused={ridePaused}
                    isStopping={rideStopping}
                    rideId={rideId}
                    gpsSignal={gpsSignal}
                    liveSpeed={liveSpeed}
                    liveDistanceKm={liveDistanceKm}
                    unrecordedKm={unrecordedKm}
                    unrecordedS={unrecordedS}
                    stoppedS={stoppedS ?? 0}
                    stoppedM={stoppedM ?? 0}
                    liveElapsedS={liveElapsedS}
                    liveCoord={liveCoord}
                    elevationGainM={liveElevationGainM}
                    night={night && route.params.fromRide}
                    onBack={() => leave(navigation)}
                    onRide={() => navigation.popTo('MainTabs', { screen: 'Tracking' })}
                  />
                </>
              )}
            </Stack.Screen>
          ) : null}
          <Stack.Screen name="TrainingLog">
            {({ navigation }: RootScreenProps<'TrainingLog'>) =>
              presentation === 'alpine' ? (
                <HistoryAlpine
                  onBack={() => leave(navigation)}
                  onOpenActivity={(id) => navigation.navigate('ActivityDetail', { activityId: id })}
                />
              ) : (
                <View style={{ flex: 1 }}>
                  <TrainingLogScreen
                    onBack={() => navigation.goBack()}
                    onOpenActivity={(id) => navigation.navigate('ActivityDetail', { activityId: id })}
                  />
                </View>
              )
            }
          </Stack.Screen>
          <Stack.Screen
            name="GpsDiagnostics"
            options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
          >
            {({ navigation }: RootScreenProps<'GpsDiagnostics'>) =>
              presentation === 'alpine' ? (
                <GpsAlpine
                  onBack={() => leave(navigation)}
                  gpsRecoveryBusy={gpsRecoveryBusy}
                  onSendUnsent={onGpsRecoveryPress}
                  rideEdgeMessage={rideEdgeMessage}
                  onDismissRideEdgeMessage={clearRideEdgeMessage}
                />
              ) : (
                <GpsDiagnosticsScreen onClose={() => navigation.goBack()} />
              )
            }
          </Stack.Screen>
          <Stack.Screen name="Feedback">
            {({ navigation, route }: RootScreenProps<'Feedback'>) => (
              <FeedbackAlpine from={route.params.from} isRecording={isRecording} onBack={() => leave(navigation)} />
            )}
          </Stack.Screen>
          <Stack.Screen name="Privacy">
            {({ navigation }: RootScreenProps<'Privacy'>) => <PrivacyAlpine onBack={() => leave(navigation)} />}
          </Stack.Screen>
          <Stack.Screen name="ChangePassword">
            {({ navigation }: RootScreenProps<'ChangePassword'>) => (
              <ChangePasswordAlpine username={shellUser?.username} isRecording={isRecording} onBack={() => leave(navigation)} />
            )}
          </Stack.Screen>
          <Stack.Screen name="PrivacyZones">
            {({ navigation }: RootScreenProps<'PrivacyZones'>) => (
              <PrivacyZonesAlpine isRecording={isRecording} onBack={() => leave(navigation)} />
            )}
          </Stack.Screen>
          <Stack.Screen name="DeleteAccount">
            {({ navigation }: RootScreenProps<'DeleteAccount'>) => (
              <DeleteAccountAlpine isRecording={isRecording} onBack={() => leave(navigation)} />
            )}
          </Stack.Screen>
          <Stack.Screen name="FontLicences">
            {({ navigation }: RootScreenProps<'FontLicences'>) => <FontLicencesAlpine onBack={() => leave(navigation)} />}
          </Stack.Screen>
          <Stack.Screen name="MapLicence">
            {({ navigation }: RootScreenProps<'MapLicence'>) => <MapLicenceAlpine onBack={() => leave(navigation)} />}
          </Stack.Screen>
          <Stack.Screen name="Licences">
            {({ navigation }: RootScreenProps<'Licences'>) => (
              <OpenSourceLicencesAlpine
                onBack={() => leave(navigation)}
                onOpen={(index) => navigation.navigate('Licence', { index })}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="Licence">
            {({ navigation, route }: RootScreenProps<'Licence'>) => (
              <OpenSourceLicenceAlpine index={route.params.index} onBack={() => leave(navigation)} />
            )}
          </Stack.Screen>
          <Stack.Screen name="Clubs">
            {({ navigation }: RootScreenProps<'Clubs'>) =>
              presentation === 'alpine' ? (
                <InPreparation
                  name={mt.clubs.title}
                  onBack={() => leave(navigation)}
                  onOpenSettings={() => navigation.navigate('Settings')}
                />
              ) : (
                <View style={{ flex: 1 }}>
                  <StackScreenHeader title={mt.clubs.title} onBack={() => navigation.goBack()} />
                  <ClubsDirectoryScreen />
                </View>
              )
            }
          </Stack.Screen>
          <Stack.Screen name="Segments">
            {({ navigation }: RootScreenProps<'Segments'>) =>
              presentation === 'alpine' ? (
                <InPreparation
                  name={mt.segments.title}
                  onBack={() => leave(navigation)}
                  onOpenSettings={() => navigation.navigate('Settings')}
                />
              ) : (
                <View style={{ flex: 1 }}>
                  <StackScreenHeader title={mt.segments.title} onBack={() => navigation.goBack()} />
                  <SegmentsScreen />
                </View>
              )
            }
          </Stack.Screen>
          <Stack.Screen name="ExploreMap">
            {({ navigation }: RootScreenProps<'ExploreMap'>) =>
              presentation === 'alpine' ? (
                <InPreparation
                  name={mt.explore.map}
                  onBack={() => leave(navigation)}
                  onOpenSettings={() => navigation.navigate('Settings')}
                />
              ) : (
                <View style={{ flex: 1 }}>
                  <StackScreenHeader title={mt.explore.map} onBack={() => navigation.goBack()} />
                  <ExploreMapScreen />
                </View>
              )
            }
          </Stack.Screen>
          <Stack.Screen name="Marketplace">
            {({ navigation }: RootScreenProps<'Marketplace'>) =>
              presentation === 'alpine' ? (
                <InPreparation
                  name={mt.marketplace.title}
                  onBack={() => leave(navigation)}
                  onOpenSettings={() => navigation.navigate('Settings')}
                />
              ) : (
                <View style={{ flex: 1 }}>
                  <StackScreenHeader title={mt.marketplace.title} onBack={() => navigation.goBack()} />
                  <MarketplaceScreen />
                </View>
              )
            }
          </Stack.Screen>
          <Stack.Screen name="ActivityDetail">
            {({ navigation, route }: RootScreenProps<'ActivityDetail'>) =>
              presentation === 'alpine' ? (
                <ActivityAlpine activityId={route.params.activityId} onBack={() => leave(navigation)} />
              ) : (
                <View style={{ flex: 1 }}>
                  <ActivityDetailScreen
                    activityId={route.params.activityId}
                    onBack={() => navigation.goBack()}
                  />
                </View>
              )
            }
          </Stack.Screen>
          <Stack.Screen name="PerformanceTrends">
            {({ navigation }: RootScreenProps<'PerformanceTrends'>) =>
              presentation === 'alpine' ? (
                <InPreparation
                  name={mt.settings.trends}
                  onBack={() => leave(navigation)}
                  onOpenSettings={() => navigation.navigate('Settings')}
                />
              ) : (
                <View style={{ flex: 1 }}>
                  <StackScreenHeader title={mt.settings.trends} onBack={() => navigation.goBack()} />
                  <PerformanceTrendsScreen />
                </View>
              )
            }
          </Stack.Screen>
          <Stack.Screen name="GlobalLeaderboard">
            {({ navigation }: RootScreenProps<'GlobalLeaderboard'>) =>
              presentation === 'alpine' ? (
                <InPreparation
                  name={mt.settings.globalLb}
                  onBack={() => leave(navigation)}
                  onOpenSettings={() => navigation.navigate('Settings')}
                />
              ) : (
                <View style={{ flex: 1 }}>
                  <StackScreenHeader title={mt.settings.globalLb} onBack={() => navigation.goBack()} />
                  <GlobalLeaderboardScreen />
                </View>
              )
            }
          </Stack.Screen>
          <Stack.Screen
            name="RideSummary"
            listeners={{
              beforeRemove: () => {
                if (isShareMessage) clearRideEdgeMessage();
              },
            }}
            options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
          >
            {({ navigation, route }: RootScreenProps<'RideSummary'>) => {
              const summaryProps = {
                finishState: route.params,
                onShare: () => void handleShareSummary(),
                onBackToHub: () => {
                  setRideFinishState(null);
                  // Back to the same tabs. navigate() would put a second set on top, with a
                  // second ride screen that speaks every cue again on the next ride.
                  navigation.popTo('MainTabs', { screen: 'Today' });
                },
              };
              return (
                // Not collapsable: Android would leave this view out and there would be nothing to photograph.
                <View ref={shareCardRef} collapsable={false} style={{ flex: 1 }}>
                  {presentation === 'alpine' ? (
                    <RideSummaryAlpine
                      {...summaryProps}
                      onCheckGps={() => navigation.navigate('GpsDiagnostics')}
                      onReport={isRecording ? undefined : () => navigation.navigate('Feedback', { from: 'ride_summary' })}
                      userId={typeof shellUser?.id === 'number' ? shellUser.id : null}
                      rideEdgeMessage={stopMessage ? null : rideEdgeMessage}
                      onDismissRideEdgeMessage={clearRideEdgeMessage}
                    />
                  ) : (
                    <RideSummaryScreen {...summaryProps} username={shellUser?.username ?? 'RIDER'} />
                  )}
                  {rideEdgeMessage && presentation !== 'alpine' ? (
                    <View style={{ position: 'absolute', top: 56, left: 0, right: 0, zIndex: 20 }}>
                      <EdgeStateBanner
                        title={rideEdgeMessage.title}
                        message={rideEdgeMessage.message}
                        variant={rideEdgeMessage.variant}
                        onDismiss={clearRideEdgeMessage}
                      />
                    </View>
                  ) : null}
                </View>
              );
            }}
          </Stack.Screen>
          {(isVisionFixtures() || __DEV__) && (
            <Stack.Screen name="VisionGallery">
              {({ navigation }: RootScreenProps<'VisionGallery'>) => (
                <View style={{ flex: 1 }}>
                  <StackScreenHeader title="Vision Gallery" onBack={() => navigation.goBack()} />
                  <VisionGalleryScreen
                    entries={[
                      {
                        label: 'Today',
                        onPress: () => {
                          setVisionHomePreviewState('default');
                          navigation.navigate('MainTabs', { screen: 'Today' });
                        },
                      },
                      ...(isVisionFixtures()
                        ? VISION_HOME_PREVIEW_STATES.map((state) => ({
                            label: `Home — ${state}`,
                            onPress: () => {
                              setVisionHomePreviewState(state);
                              navigation.navigate('MainTabs', { screen: 'Today' });
                            },
                          }))
                        : []),
                      { label: 'Club', onPress: () => navigation.navigate('MainTabs', { screen: 'Club' }) },
                      { label: 'Discover', onPress: () => navigation.navigate('MainTabs', { screen: 'Discover' }) },
                      { label: 'Start Ride', onPress: () => navigation.navigate('MainTabs', { screen: 'StartRide' }) },
                      { label: 'You', onPress: () => navigation.navigate('MainTabs', { screen: 'You' }) },
                      { label: 'Trends', onPress: () => navigation.navigate('PerformanceTrends') },
                      { label: 'Leaderboard', onPress: () => navigation.navigate('GlobalLeaderboard') },
                      { label: 'Training Log', onPress: () => navigation.navigate('TrainingLog') },
                      { label: 'Marketplace', onPress: () => navigation.navigate('Marketplace') },
                      { label: 'Segments', onPress: () => navigation.navigate('Segments') },
                      { label: 'Clubs', onPress: () => navigation.navigate('Clubs') },
                      { label: 'Explore Map', onPress: () => navigation.navigate('ExploreMap') },
                      { label: 'GPS Diagnostics', onPress: () => navigation.navigate('GpsDiagnostics') },
                      { label: 'Settings', onPress: () => navigation.navigate('Settings') },
                      ...(isVisionFixtures()
                        ? VISION_RIDE_FINISH_KINDS.flatMap((kind) => {
                            const summary = {
                              distanceKm: 12.4,
                              elapsedS: 2730,
                              elevationGainM: 145,
                            };
                            const finishState: RideFinishState =
                              kind === 'durable-success'
                                ? { kind, summary }
                                : kind === 'pending-finalization'
                                  ? { kind, summary, pendingUpload: 1 }
                                  : {
                                      kind,
                                      summary,
                                      reason: 'Vision recovery-required finish',
                                    };
                            return [
                              {
                                label: `Ride flow finish — ${kind}`,
                                onPress: () => {
                                  setVisionRideFinishKind(kind);
                                  navigation.navigate('MainTabs', { screen: 'Today' });
                                },
                              },
                              {
                                label: `Summary — ${kind}`,
                                onPress: () => navigation.navigate('RideSummary', finishState),
                              },
                            ];
                          })
                        : []),
                    ]}
                  />
                </View>
              )}
            </Stack.Screen>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
}
