import { useCallback, useEffect, useMemo, useState } from "react";
import { ControlsModal } from "./components/ControlsModal";
import { Header } from "./components/Header";
import { LobbyScreen } from "./components/LobbyScreen";
import { PlayStage } from "./components/PlayStage";
import { ReadyScreen } from "./components/ReadyScreen";
import { RecapScreen } from "./components/RecapScreen";
import { CURATED_PACKS } from "./data/packs";
import { studioAudio } from "./lib/audio";
import {
  buildMergedDeck,
  DEFAULT_TEAMS,
  loadSavedPacks,
  loadSavedTeams,
  MAX_TEAMS,
  savePacks,
  saveTeams,
  shuffleSongs,
  TEAM_ACCENTS,
} from "./lib/deck";
import type {
  AppScreen,
  EntryOutcome,
  GameSettings,
  RoundEntry,
  RoundSummary,
  Song,
  SongPack,
  Team,
} from "./types/game";

const DEFAULT_SETTINGS: GameSettings = {
  durationSeconds: 120,
  showHints: true,
  soundEnabled: true,
  blindMouseLock: true,
  mode: "quick",
};

export function App() {
  const [screen, setScreen] = useState<AppScreen>("lobby");
  const [guideOpen, setGuideOpen] = useState(false);

  const [spotifyPacks, setSpotifyPacks] = useState<SongPack[]>(() =>
    loadSavedPacks("spotify")
  );
  const [customPacks, setCustomPacks] = useState<SongPack[]>(() =>
    loadSavedPacks("custom")
  );
  const [selectedPackIds, setSelectedPackIds] = useState<string[]>([
    CURATED_PACKS[0].id,
    CURATED_PACKS[2].id,
  ]);

  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [teams, setTeams] = useState<Team[]>(() => loadSavedTeams());
  const [activeTeamIndex, setActiveTeamIndex] = useState(0);

  // Persistent shuffled deck queue across rounds so songs don't repeat
  const [deckQueue, setDeckQueue] = useState<Song[]>([]);
  const [lastSummary, setLastSummary] = useState<RoundSummary | null>(null);

  useEffect(() => {
    studioAudio.setEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  useEffect(() => {
    savePacks("spotify", spotifyPacks);
  }, [spotifyPacks]);

  useEffect(() => {
    savePacks("custom", customPacks);
  }, [customPacks]);

  useEffect(() => {
    saveTeams(teams);
  }, [teams]);

  const allPacks = useMemo(
    () => [...CURATED_PACKS, ...spotifyPacks, ...customPacks],
    [spotifyPacks, customPacks]
  );

  const selectedPacks = useMemo(() => {
    const idSet = new Set(selectedPackIds);
    return allPacks.filter((pack) => idSet.has(pack.id));
  }, [allPacks, selectedPackIds]);

  const fullPool = useMemo(() => buildMergedDeck(selectedPacks), [selectedPacks]);

  const deckLabel = useMemo(() => {
    if (selectedPacks.length === 0) return "No Pack";
    if (selectedPacks.length === 1) return selectedPacks[0].name;
    if (selectedPacks.length === 2) {
      return `${selectedPacks[0].name} + ${selectedPacks[1].name}`;
    }
    return `${selectedPacks[0].name} + ${selectedPacks.length - 1} more`;
  }, [selectedPacks]);

  // Reset the queued deck whenever the selected packs change
  useEffect(() => {
    setDeckQueue(fullPool);
  }, [fullPool]);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const togglePack = useCallback((packId: string) => {
    setSelectedPackIds((prev) =>
      prev.includes(packId)
        ? prev.filter((id) => id !== packId)
        : [...prev, packId]
    );
  }, []);

  const addSpotifyPack = useCallback((pack: SongPack) => {
    setSpotifyPacks((prev) => {
      const filtered = prev.filter((p) => p.id !== pack.id);
      return [pack, ...filtered];
    });
    setSelectedPackIds([pack.id]);
  }, []);

  const deleteSpotifyPack = useCallback((packId: string) => {
    setSpotifyPacks((prev) => prev.filter((p) => p.id !== packId));
    setSelectedPackIds((prev) => prev.filter((id) => id !== packId));
  }, []);

  const addCustomPack = useCallback((pack: SongPack) => {
    setCustomPacks((prev) => [pack, ...prev]);
    setSelectedPackIds([pack.id]);
  }, []);

  const deleteCustomPack = useCallback((packId: string) => {
    setCustomPacks((prev) => prev.filter((p) => p.id !== packId));
    setSelectedPackIds((prev) => prev.filter((id) => id !== packId));
  }, []);

  const addTeam = useCallback(() => {
    setTeams((prev) => {
      if (prev.length >= MAX_TEAMS) return prev;
      const existingNames = new Set(prev.map((t) => t.name.trim().toLowerCase()));
      let nextNum = prev.length + 1;
      while (existingNames.has(`player ${nextNum}`)) {
        nextNum += 1;
      }
      const usedColors = new Set(prev.map((t) => t.color));
      const nextColor =
        TEAM_ACCENTS.find((c) => !usedColors.has(c)) ??
        TEAM_ACCENTS[prev.length % TEAM_ACCENTS.length];
      return [
        ...prev,
        {
          id: `team-${Date.now()}-${prev.length}`,
          name: `Player ${nextNum}`,
          score: 0,
          roundsPlayed: 0,
          color: nextColor,
        },
      ];
    });
  }, []);

  const removeTeam = useCallback((teamId: string) => {
    setTeams((prev) => {
      if (prev.length <= 2) return prev;
      const next = prev.filter((t) => t.id !== teamId);
      setActiveTeamIndex((cur) => Math.min(cur, next.length - 1));
      return next;
    });
  }, []);

  const renameTeam = useCallback((teamId: string, name: string) => {
    setTeams((prev) => prev.map((t) => (t.id === teamId ? { ...t, name } : t)));
  }, []);

  const resetTeams = useCallback(() => {
    setTeams((prev) => prev.map((t) => ({ ...t, score: 0, roundsPlayed: 0 })));
    setActiveTeamIndex(0);
  }, []);

  const activeTeam =
    settings.mode === "teams" ? teams[activeTeamIndex] ?? teams[0] : undefined;

  const startReadyScreen = useCallback(() => {
    if (fullPool.length === 0) return;
    if (deckQueue.length === 0) {
      setDeckQueue(shuffleSongs(fullPool));
    }
    setScreen("ready");
  }, [fullPool, deckQueue.length]);

  const handleRoundComplete = useCallback(
    (entries: RoundEntry[], remainingDeck: Song[]) => {
      const guessedScore = entries.filter((e) => e.outcome === "guessed").length;
      const roundTeam =
        settings.mode === "teams" ? teams[activeTeamIndex] ?? teams[0] : undefined;

      const summary: RoundSummary = {
        id: `round-${Date.now()}`,
        teamId: roundTeam?.id,
        teamName: roundTeam?.name,
        durationSeconds: settings.durationSeconds,
        entries,
        deckLabel,
        completedAt: Date.now(),
      };

      setLastSummary(summary);
      setDeckQueue(remainingDeck);

      if (roundTeam) {
        setTeams((prev) =>
          prev.map((t) =>
            t.id === roundTeam.id
              ? {
                  ...t,
                  score: t.score + guessedScore,
                  roundsPlayed: t.roundsPlayed + 1,
                }
              : t
          )
        );
        setActiveTeamIndex((cur) => (cur + 1) % teams.length);
      }

      setScreen("recap");
    },
    [settings.mode, settings.durationSeconds, teams, activeTeamIndex, deckLabel]
  );

  const handleToggleRecapOutcome = useCallback(
    (entryIndex: number) => {
      if (!lastSummary) return;
      const target = lastSummary.entries[entryIndex];
      if (!target) return;

      const nextOutcome: EntryOutcome =
        target.outcome === "guessed" ? "skipped" : "guessed";
      const scoreDelta = target.outcome === "guessed" ? -1 : 1;

      const updatedEntries = lastSummary.entries.map((entry, idx) =>
        idx === entryIndex ? { ...entry, outcome: nextOutcome } : entry
      );

      setLastSummary({ ...lastSummary, entries: updatedEntries });

      if (lastSummary.teamId) {
        const teamId = lastSummary.teamId;
        setTeams((curTeams) =>
          curTeams.map((t) =>
            t.id === teamId
              ? { ...t, score: Math.max(0, t.score + scoreDelta) }
              : t
          )
        );
      }
    },
    [lastSummary]
  );

  const handleReshuffleAndPlay = useCallback(() => {
    setDeckQueue(shuffleSongs(fullPool));
    setScreen("ready");
  }, [fullPool]);

  const nextTeam =
    settings.mode === "teams" ? teams[activeTeamIndex] ?? teams[0] : undefined;

  return (
    <div className="app-shell">
      {(screen === "lobby" || screen === "recap") && (
        <Header
          mode={settings.mode}
          soundEnabled={settings.soundEnabled}
          onModeChange={(mode) => {
            updateSettings({ mode });
            if (mode === "teams" && teams.length < 2) {
              setTeams(DEFAULT_TEAMS);
            }
          }}
          onToggleSound={() =>
            updateSettings({ soundEnabled: !settings.soundEnabled })
          }
          onOpenGuide={() => setGuideOpen(true)}
          onBrandClick={() => setScreen("lobby")}
        />
      )}

      {screen === "lobby" && (
        <LobbyScreen
          selectedPackIds={selectedPackIds}
          spotifyPacks={spotifyPacks}
          customPacks={customPacks}
          totalSelectedSongs={fullPool.length}
          settings={settings}
          teams={teams}
          activeTeamIndex={activeTeamIndex}
          onTogglePack={togglePack}
          onSelectPackIds={setSelectedPackIds}
          onAddSpotifyPack={addSpotifyPack}
          onDeleteSpotifyPack={deleteSpotifyPack}
          onAddCustomPack={addCustomPack}
          onDeleteCustomPack={deleteCustomPack}
          onUpdateSettings={updateSettings}
          onAddTeam={addTeam}
          onRemoveTeam={removeTeam}
          onRenameTeam={renameTeam}
          onSelectActiveTeam={setActiveTeamIndex}
          onResetTeams={resetTeams}
          onStartReady={startReadyScreen}
        />
      )}

      {screen === "ready" && (
        <ReadyScreen
          deckLabel={deckLabel}
          deckRemaining={deckQueue.length > 0 ? deckQueue.length : fullPool.length}
          settings={settings}
          activeTeam={activeTeam}
          onBack={() => setScreen("lobby")}
          onCountdownFinish={() => setScreen("playing")}
        />
      )}

      {screen === "playing" && (
        <PlayStage
          initialDeck={deckQueue.length > 0 ? deckQueue : shuffleSongs(fullPool)}
          fullPool={fullPool}
          deckLabel={deckLabel}
          settings={settings}
          activeTeam={activeTeam}
          onUpdateSettings={updateSettings}
          onComplete={handleRoundComplete}
          onAbortToLobby={() => setScreen("lobby")}
        />
      )}

      {screen === "recap" && lastSummary && (
        <RecapScreen
          summary={lastSummary}
          mode={settings.mode}
          teams={teams}
          nextTeam={nextTeam}
          remainingDeckCount={deckQueue.length}
          onToggleEntryOutcome={handleToggleRecapOutcome}
          onPlayNextRound={startReadyScreen}
          onReshuffleAndPlay={handleReshuffleAndPlay}
          onBackToLobby={() => setScreen("lobby")}
        />
      )}

      {guideOpen && <ControlsModal onClose={() => setGuideOpen(false)} />}
    </div>
  );
}

export default App;
