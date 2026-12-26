export interface Song {
  id: string;
  title: string;
  artist: string;
  year?: number;
  hint?: string;
  packName?: string;
}

export type PackSource = "curated" | "spotify" | "custom";

export type PackAccent =
  | "coral"
  | "cobalt"
  | "emerald"
  | "ochre"
  | "berry"
  | "teal"
  | "crimson"
  | "slate"
  | "violet"
  | "olive";

export interface SongPack {
  id: string;
  name: string;
  tagline: string;
  source: PackSource;
  accent: PackAccent;
  coverUrl?: string;
  spotifyUrl?: string;
  truncated?: boolean;
  songs: Song[];
}

export type GameMode = "quick" | "teams";

export interface Team {
  id: string;
  name: string;
  score: number;
  roundsPlayed: number;
  color: PackAccent;
}

export interface GameSettings {
  durationSeconds: number;
  showHints: boolean;
  soundEnabled: boolean;
  blindMouseLock: boolean;
  mode: GameMode;
}

export type EntryOutcome = "guessed" | "skipped" | "timeout";

export interface RoundEntry {
  song: Song;
  outcome: EntryOutcome;
  elapsedMs: number;
}

export interface RoundSummary {
  id: string;
  teamId?: string;
  teamName?: string;
  durationSeconds: number;
  entries: RoundEntry[];
  deckLabel: string;
  completedAt: number;
}

export type AppScreen = "lobby" | "ready" | "playing" | "recap";
