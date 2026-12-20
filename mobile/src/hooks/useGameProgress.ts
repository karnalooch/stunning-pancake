/* eslint-disable react-hooks/set-state-in-effect -- T94 legacy lint baseline: preserve existing mount/load behavior while real mobile lint is activated. */
import { useCallback, useEffect, useState } from 'react';
import {
  loadProgression,
  recordDailyActivity,
  type ProgressionState,
  levelFromXp,
  xpProgressInLevel,
} from '../game/progression';
import { subscribeActiveGpsOwner } from '../services/gpsOwner';
import { loadDailyQuests, markRideStarted, type DailyQuestState } from '../game/quests';

export function useGameProgress() {
  const [progression, setProgression] = useState<ProgressionState>(() => loadProgression());
  const [quests, setQuests] = useState<DailyQuestState>(() => loadDailyQuests());

  useEffect(() => {
    const show = () => {
      setProgression(recordDailyActivity());
      setQuests(loadDailyQuests());
    };
    show();
    // Each account has its own progress.
    return subscribeActiveGpsOwner(show);
  }, []);

  const refresh = useCallback(() => {
    setProgression(loadProgression());
    setQuests(loadDailyQuests());
  }, []);

  const onStartRide = useCallback(() => {
    setQuests(markRideStarted());
    refresh();
  }, [refresh]);

  const level = levelFromXp(progression.xp);
  const xpBar = xpProgressInLevel(progression.xp);

  return {
    progression,
    quests,
    level,
    xpBar,
    refresh,
    onStartRide,
  };
}
