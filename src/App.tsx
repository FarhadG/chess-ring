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
  computeStreakDays,
  DRILL_ORDER,
  getActiveStage,
  getDayNumber,
} from './data/curriculum';
import { Layout } from './components/Layout';
import { PathPage } from './pages/PathPage';
import { LogPage } from './pages/LogPage';
import { CoordinatesDrill } from './drills/CoordinatesDrill';
import { ColorMapDrill } from './drills/ColorMapDrill';
import { BinaryGeometryDrill } from './drills/BinaryGeometryDrill';
import { DiagonalSightDrill } from './drills/DiagonalSightDrill';
import { PieceFootprintsDrill } from './drills/PieceFootprintsDrill';
import { PieceWalkDrill } from './drills/PieceWalkDrill';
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
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      void saveSettings(next);
      return next;
    });
  }, []);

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

    if (activeDrill === 'coords-guided' || activeDrill === 'coordinates') {
      return (
        <CoordinatesDrill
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

    if (activeDrill === 'color-map') {
      return (
        <ColorMapDrill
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

    if (activeDrill === 'same-diagonal') {
      return (
        <DiagonalSightDrill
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
      activeDrill === 'square-colors' ||
      activeDrill === 'same-color' ||
      activeDrill === 'two-knights'
    ) {
      return (
        <BinaryGeometryDrill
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

    if (activeDrill === 'piece-footprints') {
      return (
        <PieceFootprintsDrill
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (activeDrill === 'piece-walk') {
      return (
        <PieceWalkDrill
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
          onNextStep={handleStartDrill}
        />
      );
    }

    if (activeDrill === 'shortest-path' || activeDrill === 'safe-navigation') {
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

    if (activeDrill === 'short-miniatures' || activeDrill === 'master-miniatures') {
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
      activeDrill === 'blindfold-game'
    ) {
      return (
        <BlindfoldPlayView
          key={activeDrill}
          mode={activeDrill}
          settings={settings}
          resumeSnapshot={resumeSnapshot}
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

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      activeStage={activeStage}
      completedSteps={completedSteps}
      totalSteps={DRILL_ORDER.length}
      dayNumber={dayNumber}
      streakDays={streakDays}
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
