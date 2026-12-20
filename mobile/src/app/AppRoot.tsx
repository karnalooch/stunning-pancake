import React, { useEffect, useState, useSyncExternalStore } from 'react';
import * as Updates from 'expo-updates';
import { useFonts, PressStart2P_400Regular } from '@expo-google-fonts/press-start-2p';
import { Silkscreen_700Bold } from '@expo-google-fonts/silkscreen';
import { VT323_400Regular } from '@expo-google-fonts/vt323';
import { observer } from '@legendapp/state/react';
import { useUnistyles } from 'react-native-unistyles';

import { LoadingScreen } from '../presentation/entry/LoadingScreen';
import { useAlpineFonts } from '../theme/useAlpineFonts';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { useAuthSession } from '../bootstrap/useAuthSession';
import { AuthScreen } from '../bootstrap/AuthScreen';
import { SoundService } from '../services/SoundService';
import { settleSharedProgress } from '../game/progression';
import { useChromeNight } from '../hooks/useChromeNight';
import {
  getVisionRideFinishKind,
  isVisionFixtures,
  subscribeVisionRideFinishKind,
  type VisionRideFinishKind,
} from '../bootstrap/visionFixtures';
import type {
  RideController,
  RideControllerNotice,
  RideControllerOptions,
} from '../features/ride/controller/RideController';
import { useProductionRideController } from '../features/ride/controller/useProductionRideController';
import { useDeterministicRideController } from '../features/ride/controller/useDeterministicRideController';
import { LegacyNavigationBridge } from './navigation/LegacyNavigationBridge';

type RidePresentationState = {
  startRideError: string | null;
  setStartRideError: React.Dispatch<React.SetStateAction<string | null>>;
  rideEdgeMessage: RideControllerNotice | null;
  setRideEdgeMessage: React.Dispatch<React.SetStateAction<RideControllerNotice | null>>;
};

function useRidePresentationState(): RidePresentationState {
  const [startRideError, setStartRideError] = useState<string | null>(null);
  const [rideEdgeMessage, setRideEdgeMessage] = useState<RideControllerNotice | null>(null);
  return {
    startRideError,
    setStartRideError,
    rideEdgeMessage,
    setRideEdgeMessage,
  };
}

function controllerOptions(state: RidePresentationState): RideControllerOptions {
  return {
    onStartRideError: state.setStartRideError,
    onStartRideSuccess: () => state.setStartRideError(null),
    onEdgeMessage: state.setRideEdgeMessage,
  };
}

function ProductionRideRoot() {
  const presentation = useRidePresentationState();
  const ride = useProductionRideController(controllerOptions(presentation));
  return <AppContent ride={ride} presentation={presentation} />;
}

function DeterministicRideRoot() {
  const presentation = useRidePresentationState();
  const finishKind = useSyncExternalStore<VisionRideFinishKind>(
    subscribeVisionRideFinishKind,
    () => getVisionRideFinishKind(true) ?? 'durable-success',
    () => 'durable-success',
  );
  const ride = useDeterministicRideController({
    ...controllerOptions(presentation),
    deterministicFinishKind: finishKind,
  });
  return <AppContent ride={ride} presentation={presentation} />;
}

type AppContentProps = {
  ride: RideController;
  presentation: RidePresentationState;
};

const AppContent = observer(function AppContent({
  ride,
  presentation,
}: AppContentProps) {
  useEffect(settleSharedProgress, []); // above useAuthSession: before anyone new signs in
  const [fontsLoaded] = useFonts({
    PressStart2P: PressStart2P_400Regular,
    Silkscreen: Silkscreen_700Bold,
    VT323: VT323_400Regular,
  });
  // Background load only: never gates the splash below (R-10); result unused until a screen adopts the family.
  useAlpineFonts();
  const { isDownloading, isUpdatePending } = Updates.useUpdates();
  const { theme } = useUnistyles();

  useChromeNight();

  const {
    auth,
    BYPASS_AUTH,
    handleAuth,
    changeAuthMode,
    handleLogout,
    handleOnboardingFinish,
    openSocialLogin,
    clearAuthBanner,
  } = useAuthSession(ride.onUserSessionReady, ride.onOfflineAccount);

  const authUser = auth.user.get();

  useEffect(() => {
    if (__DEV__) return;
    if (isUpdatePending) {
      void Updates.reloadAsync();
    }
  }, [isUpdatePending]);

  useEffect(() => {
    void SoundService.init();
    return () => {
      void SoundService.cleanup();
    };
  }, []);

  if (isDownloading || !fontsLoaded) {
    return <LoadingScreen updating={isDownloading} />;
  }

  if (auth.isLoading.get()) {
    return <LoadingScreen />;
  }

  const isAuth = auth.isAuthenticated.get() || BYPASS_AUTH;
  const user =
    authUser || (BYPASS_AUTH ? { id: 'test-pilot', username: 'TestPilot_Auto' } : null);
  const colors = theme.colors as Record<string, string>;

  if (!isAuth || !user) {
    const banner = auth.banner.get();
    return (
      <AuthScreen
        auth={auth}
        colors={colors}
        banner={banner}
        onDismissBanner={clearAuthBanner}
        onSubmit={() => void handleAuth()}
        onModeChange={changeAuthMode}
        onSocialLogin={(provider) => void openSocialLogin(provider)}
      />
    );
  }

  if (!auth.isOnboarded.get()) {
    return <OnboardingScreen user={user} onFinish={handleOnboardingFinish} />;
  }

  return (
    <LegacyNavigationBridge
      user={user}
      ride={ride}
      openOnRide={auth.isOfflineRide.get()}
      startRideError={presentation.startRideError}
      clearStartRideError={() => presentation.setStartRideError(null)}
      rideEdgeMessage={presentation.rideEdgeMessage}
      clearRideEdgeMessage={() => presentation.setRideEdgeMessage(null)}
      setRideEdgeMessage={presentation.setRideEdgeMessage}
      onLogout={() => {
        // The message belongs to the account that is signing out.
        presentation.setRideEdgeMessage(null);
        void handleLogout();
      }}
    />
  );
});

export const AppRoot = observer(function AppRoot() {
  return isVisionFixtures() ? <DeterministicRideRoot /> : <ProductionRideRoot />;
});
