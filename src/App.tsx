import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ActiveGameSnapshot,
  DrillId,
  NavTab,
  SessionRecord,
  SquareStat,
  UserSettings,
} from './types/chess';
import {
  bootstrapDurableStorage,
  clearActiveGame,
  DEFAULT_SETTINGS,
  loadActiveGame,
  loadAllSessions,
  loadSettings,
  loadSquareStats,
  recordSquareAttempt,
  saveSession,
  saveSettings,
} from './storage/db';
import {
  computeAllDrillSrs,
  computeSideBalance,
  computeStreakDays,
  DRILL_ORDER,
  getActiveStage,
  getDayNumber,
  getRecommendedSide,
} from './data/curriculum';
import { Layout } from './components/Layout';
import { PathPage } from './pages/PathPage';
import { LogPage } from './pages/LogPage';
import { soundEngine } from './audio/soundEngine';
import { BoardNotationDrill } from './drills/BoardNotationDrill';
import { BoardSliceDrill } from './drills/BoardSliceDrill';
import { RegionBlindDrill } from './drills/RegionBlindDrill';
import { PieceFamilyDrill } from './drills/PieceFamilyDrill';
import { PathfinderDrill } from './drills/PathfinderDrill';
import { SnapshotMemoryDrill } from './drills/SnapshotMemoryDrill';
import { BlindTacticsDrill } from './drills/BlindTacticsDrill';
import { MiniatureFollower } from './drills/MiniatureFollower';
import { BlindfoldPlayView } from './drills/BlindfoldPlayView';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('path');
  const [activeDrill, setActiveDrill] = useState<DrillId | null>(null);
  const [resumeSnapshot, setResumeSnapshot] = useState<ActiveGameSnapshot | null>(null);
  const [savedActiveGame, setSavedActiveGame] = useState<ActiveGameSnapshot | null>(() =>
    loadActiveGame(),
  );
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [squareStats, setSquareStats] = useState<Record<string, SquareStat>>({});

  const srsMap = useMemo(() => computeAllDrillSrs(sessions), [sessions]);

  const refreshData = useCallback(async () => {
    const [st, sess, sq] = await Promise.all([
      loadSettings(),
      loadAllSessions(),
      loadSquareStats(),
    ]);
    setSettings(st);
    if (st.audioVolume !== undefined) {
      soundEngine.setVolume(st.audioVolume);
    }
    setSessions(sess);
    setSquareStats(sq);
    setSavedActiveGame(loadActiveGame());
  }, []);

  useEffect(() => {
    void bootstrapDurableStorage().then(() => refreshData());
  }, [refreshData]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeDrill, activeTab]);

  const handleUpdateSettings = useCallback((partial: Partial<UserSettings>) => {
    if (partial.audioVolume !== undefined) {
      soundEngine.setVolume(partial.audioVolume);
    }
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      void saveSettings(next);
      return next;
    });
  }, []);

  useEffect(
    () =>
      soundEngine.subscribeVolume((vol) => {
        setSettings((prev) => {
          if (Math.abs((prev.audioVolume ?? 1.6) - vol) < 0.01) return prev;
          const next = { ...prev, audioVolume: vol };
          void saveSettings(next);
          return next;
        });
      }),
    [],
  );

  const handleToggleAudio = useCallback(() => {
    handleUpdateSettings({ audioEnabled: !settings.audioEnabled });
  }, [handleUpdateSettings, settings.audioEnabled]);

  const handleRecordSquare = useCallback(
    (sq: string, correct: boolean, ms: number) => {
      void recordSquareAttempt(sq, correct, ms).then((updated) => {
        setSquareStats((prev) => ({ ...prev, [sq]: updated }));
      });
    },
    [],
  );

  const handleCompleteSession = useCallback((record: SessionRecord) => {
    setSessions((prev) => [record, ...prev]);
    void saveSession(record);
  }, []);

  const handleStartDrill = useCallback((drillId: DrillId) => {
    setResumeSnapshot(null);
    setActiveDrill(drillId);
  }, []);

  const handleResumeGame = useCallback(() => {
    const snap = loadActiveGame();
    if (!snap) return;
    setResumeSnapshot(snap);
    setActiveDrill(snap.mode);
  }, []);

  const handleDiscardGame = useCallback(() => {
    clearActiveGame();
    setSavedActiveGame(null);
    setResumeSnapshot(null);
  }, []);

  if (activeDrill) {
    const back = () => {
      setActiveDrill(null);
      setResumeSnapshot(null);
      setSavedActiveGame(loadActiveGame());
    };

    if (activeDrill === 'board-notation') {
      return (
        <BoardNotationDrill
          key={activeDrill}
          settings={settings}
          squareStats={squareStats}
          onRecordSquare={handleRecordSquare}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (
      activeDrill === 'q1-board' ||
      activeDrill === 'q2-board' ||
      activeDrill === 'q3-board' ||
      activeDrill === 'q4-board' ||
      activeDrill === 'full-board'
    ) {
      return (
        <BoardSliceDrill
          key={activeDrill}
          drillId={activeDrill}
          settings={settings}
          squareStats={squareStats}
          onRecordSquare={handleRecordSquare}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (
      activeDrill === 'q1-blind' ||
      activeDrill === 'half-blind' ||
      activeDrill === 'q3-blind' ||
      activeDrill === 'upper-half-blind' ||
      activeDrill === 'full-blind'
    ) {
      return (
        <RegionBlindDrill
          key={activeDrill}
          drillId={activeDrill}
          settings={settings}
          squareStats={squareStats}
          onRecordSquare={handleRecordSquare}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (
      activeDrill === 'rook-vision' ||
      activeDrill === 'bishop-vision' ||
      activeDrill === 'knight-vision'
    ) {
      return (
        <PieceFamilyDrill
          key={activeDrill}
          drillId={activeDrill}
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (activeDrill === 'safe-navigation' || activeDrill === 'shortest-path') {
      return (
        <PathfinderDrill
          key={activeDrill}
          mode={activeDrill}
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (activeDrill === 'snapshot-memory') {
      return (
        <SnapshotMemoryDrill
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (
      activeDrill === 'memory-tactics' ||
      activeDrill === 'stepback-tactics' ||
      activeDrill === 'deep-stepback'
    ) {
      return (
        <BlindTacticsDrill
          key={activeDrill}
          drillId={activeDrill}
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (
      activeDrill === 'short-miniatures' ||
      activeDrill === 'mid-miniatures' ||
      activeDrill === 'master-miniatures'
    ) {
      return (
        <MiniatureFollower
          key={activeDrill}
          drillId={activeDrill}
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (
      activeDrill === 'mini-game' ||
      activeDrill === 'opening-sprint' ||
      activeDrill === 'token-game' ||
      activeDrill === 'blindfold-rung-1' ||
      activeDrill === 'blindfold-rung-2' ||
      activeDrill === 'blindfold-game'
    ) {
      return (
        <BlindfoldPlayView
          key={activeDrill}
          mode={activeDrill}
          settings={settings}
          resumeSnapshot={resumeSnapshot}
          recommendedPerspective={getRecommendedSide(activeDrill, sessions)}
          sidesMastered={srsMap[activeDrill]?.sidesMastered}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }
  }

  const activeStage = getActiveStage(sessions);
  const dayNumber = getDayNumber(settings.startDateIso);
  const streakDays = computeStreakDays(sessions);
  const completedSteps = DRILL_ORDER.filter((id) => srsMap[id]?.mastered).length;
  const sideBalance = computeSideBalance(sessions);

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      activeStage={activeStage}
      completedSteps={completedSteps}
      totalSteps={DRILL_ORDER.length}
      dayNumber={dayNumber}
      streakDays={streakDays}
      sessionsCount={sessions.length}
      blackSharePct={sideBalance.blackSharePct}
      audioEnabled={settings.audioEnabled}
      onToggleAudio={handleToggleAudio}
    >
      {activeTab === 'path' && (
        <PathPage
          sessions={sessions}
          settings={settings}
          activeGame={savedActiveGame}
          onResumeGame={handleResumeGame}
          onDiscardGame={handleDiscardGame}
          onStartDrill={handleStartDrill}
        />
      )}
      {activeTab === 'log' && (
        <LogPage
          sessions={sessions}
          squareStats={squareStats}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onDataChanged={() => void refreshData()}
        />
      )}
    </Layout>
  );
}

export default App;
