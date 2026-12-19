import { useCallback, useEffect, useState } from 'react';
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
import { computeStreakDays, getActiveStage, getDayNumber } from './data/curriculum';
import { Layout } from './components/Layout';
import { TodayPage } from './pages/TodayPage';
import { StagesPage } from './pages/StagesPage';
import { PlayPage } from './pages/PlayPage';
import { LogPage } from './pages/LogPage';
import { CoordinatesDrill } from './drills/CoordinatesDrill';
import { ColorMapDrill } from './drills/ColorMapDrill';
import { BinaryGeometryDrill } from './drills/BinaryGeometryDrill';
import { SisterSquareDrill } from './drills/SisterSquareDrill';
import { PieceWalkDrill } from './drills/PieceWalkDrill';
import { PathfinderDrill } from './drills/PathfinderDrill';
import { CollidingPiecesDrill } from './drills/CollidingPiecesDrill';
import { BlindTacticsDrill } from './drills/BlindTacticsDrill';
import { MiniatureFollower } from './drills/MiniatureFollower';
import { BlindfoldPlayView } from './drills/BlindfoldPlayView';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [activeDrill, setActiveDrill] = useState<DrillId | null>(null);
  const [resumeSnapshot, setResumeSnapshot] = useState<ActiveGameSnapshot | null>(null);
  const [savedActiveGame, setSavedActiveGame] = useState<ActiveGameSnapshot | null>(() =>
    loadActiveGame(),
  );
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [squareStats, setSquareStats] = useState<Record<string, SquareStat>>({});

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

  // Full-viewport drill view (hides bottom nav & sidebar for focus)
  if (activeDrill) {
    const back = () => {
      setActiveDrill(null);
      setResumeSnapshot(null);
      setSavedActiveGame(loadActiveGame());
    };

    if (activeDrill === 'coordinates') {
      return (
        <CoordinatesDrill
          settings={settings}
          squareStats={squareStats}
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
      activeDrill === 'same-diagonal' ||
      activeDrill === 'two-knights'
    ) {
      return (
        <BinaryGeometryDrill
          drillId={activeDrill}
          settings={settings}
          squareStats={squareStats}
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

    if (activeDrill === 'piece-walk') {
      return (
        <PieceWalkDrill
          settings={settings}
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

    if (activeDrill === 'memory-tactics' || activeDrill === 'stepback-tactics') {
      return (
        <BlindTacticsDrill
          kind={activeDrill === 'memory-tactics' ? 'memory' : 'stepback'}
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (activeDrill === 'master-miniatures') {
      return (
        <MiniatureFollower
          settings={settings}
          onComplete={handleCompleteSession}
          onBack={back}
          onToggleAudio={handleToggleAudio}
        />
      );
    }

    if (
      activeDrill === 'mini-game' ||
      activeDrill === 'token-game' ||
      activeDrill === 'blindfold-game'
    ) {
      return (
        <BlindfoldPlayView
          mode={activeDrill}
          settings={settings}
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
