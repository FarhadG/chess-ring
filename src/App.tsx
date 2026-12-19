import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ActiveGameSnapshot,
  DrillId,
  NavTab,
  SessionRecord,
  SquareStat,
  TierLevel,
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
  getActiveStage,
  getDayNumber,
} from './data/curriculum';
import { Layout } from './components/Layout';
import { TodayPage } from './pages/TodayPage';
import { StagesPage } from './pages/StagesPage';
import { PlayPage } from './pages/PlayPage';
import { LogPage } from './pages/LogPage';
import { CoordinatesDrill } from './drills/CoordinatesDrill';
import { ColorMapDrill } from './drills/ColorMapDrill';
import { BinaryGeometryDrill } from './drills/BinaryGeometryDrill';
import { DiagonalSightDrill } from './drills/DiagonalSightDrill';
import { SisterSquareDrill } from './drills/SisterSquareDrill';
import { PieceFootprintsDrill } from './drills/PieceFootprintsDrill';
import { PieceWalkDrill } from './drills/PieceWalkDrill';
import { PathfinderDrill } from './drills/PathfinderDrill';
import { CollidingPiecesDrill } from './drills/CollidingPiecesDrill';
import { SnapshotMemoryDrill } from './drills/SnapshotMemoryDrill';
import { BlindTacticsDrill } from './drills/BlindTacticsDrill';
import { MiniatureFollower } from './drills/MiniatureFollower';
import { BlindfoldPlayView } from './drills/BlindfoldPlayView';
import { RingCapstoneDrill } from './drills/RingCapstoneDrill';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [activeDrill, setActiveDrill] = useState<DrillId | null>(null);
  const [activeTier, setActiveTier] = useState<TierLevel | undefined>(undefined);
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

  const handleStartDrill = useCallback((drillId: DrillId, tier?: TierLevel) => {
    setResumeSnapshot(null);
    setActiveTier(tier);
    setActiveDrill(drillId);
  }, []);

  const handleResumeGame = useCallback(() => {
    const snap = loadActiveGame();
    if (!snap) return;
    setResumeSnapshot(snap);
    setActiveTier(snap.tier);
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
      setActiveTier(undefined);
      setResumeSnapshot(null);
      setSavedActiveGame(loadActiveGame());
    };
    const srs = srsMap[activeDrill];

    if (activeDrill === 'coordinates') {
      return (
        <CoordinatesDrill
          settings={settings}
          squareStats={squareStats}
          srs={srs}
          initialTier={activeTier}
          onRecordSquare={handleRecordSquare}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (activeDrill === 'color-map') {
      return (
        <ColorMapDrill
          settings={settings}
          squareStats={squareStats}
          srs={srs}
          initialTier={activeTier}
          onRecordSquare={handleRecordSquare}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (activeDrill === 'same-diagonal') {
      return (
        <DiagonalSightDrill
          settings={settings}
          squareStats={squareStats}
          srs={srs}
          initialTier={activeTier}
          onRecordSquare={handleRecordSquare}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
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
          drillId={activeDrill}
          settings={settings}
          squareStats={squareStats}
          srs={srs}
          initialTier={activeTier}
          onRecordSquare={handleRecordSquare}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (activeDrill === 'sister-squares') {
      return (
        <SisterSquareDrill
          settings={settings}
          squareStats={squareStats}
          onRecordSquare={handleRecordSquare}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (activeDrill === 'piece-footprints') {
      return (
        <PieceFootprintsDrill
          settings={settings}
          srs={srs}
          initialTier={activeTier}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (activeDrill === 'piece-walk') {
      return (
        <PieceWalkDrill
          settings={settings}
          srs={srs}
          initialTier={activeTier}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (activeDrill === 'shortest-path' || activeDrill === 'safe-navigation') {
      return (
        <PathfinderDrill
          mode={activeDrill}
          settings={settings}
          srs={srs}
          initialTier={activeTier}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (activeDrill === 'colliding-pieces') {
      return (
        <CollidingPiecesDrill
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (activeDrill === 'snapshot-memory') {
      return (
        <SnapshotMemoryDrill
          settings={settings}
          srs={srs}
          initialTier={activeTier}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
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
          drillId={activeDrill}
          settings={settings}
          srs={srs}
          initialTier={activeTier}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (
      activeDrill === 'short-miniatures' ||
      activeDrill === 'master-miniatures' ||
      activeDrill === 'audio-miniatures' ||
      activeDrill === 'ring-5-capstone'
    ) {
      return (
        <MiniatureFollower
          drillId={activeDrill}
          settings={settings}
          srs={srs}
          initialTier={activeTier}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (
      activeDrill === 'ring-1-capstone' ||
      activeDrill === 'ring-2-capstone' ||
      activeDrill === 'ring-4-capstone'
    ) {
      return (
        <RingCapstoneDrill
          capstoneId={activeDrill}
          settings={settings}
          squareStats={squareStats}
          onRecordSquare={handleRecordSquare}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (
      activeDrill === 'mini-game' ||
      activeDrill === 'opening-sprint' ||
      activeDrill === 'token-game' ||
      activeDrill === 'ring-3-capstone' ||
      activeDrill === 'blindfold-rung-1' ||
      activeDrill === 'blindfold-rung-2' ||
      activeDrill === 'blindfold-rung-3' ||
      activeDrill === 'blindfold-game'
    ) {
      return (
        <BlindfoldPlayView
          mode={activeDrill}
          settings={settings}
          srs={srs}
          initialTier={activeTier}
          resumeSnapshot={resumeSnapshot}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }
  }

  const activeStage = getActiveStage(sessions);
  const dayNumber = getDayNumber(settings.startDateIso);
  const streakDays = computeStreakDays(sessions);

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      activeStage={activeStage}
      dayNumber={dayNumber}
      streakDays={streakDays}
    >
      {activeTab === 'today' && (
        <TodayPage
          sessions={sessions}
          settings={settings}
          activeGame={savedActiveGame}
          onResumeGame={handleResumeGame}
          onDiscardGame={handleDiscardGame}
          onStartDrill={handleStartDrill}
          onGoStages={() => setActiveTab('stages')}
        />
      )}
      {activeTab === 'stages' && (
        <StagesPage sessions={sessions} onStartDrill={handleStartDrill} />
      )}
      {activeTab === 'play' && (
        <PlayPage
          settings={settings}
          activeGame={savedActiveGame}
          onResumeGame={handleResumeGame}
          onDiscardGame={handleDiscardGame}
          onUpdateSettings={handleUpdateSettings}
          onStartDrill={handleStartDrill}
        />
      )}
      {activeTab === 'log' && (
        <LogPage
          sessions={sessions}
          squareStats={squareStats}
          settings={settings}
          onDataChanged={() => void refreshData()}
        />
      )}
    </Layout>
  );
}

export default App;
