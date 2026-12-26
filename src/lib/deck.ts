import type { PackAccent, Song, SongPack, Team } from "../types/game";

const STORAGE_KEYS = {
  customPacks: "songguesser_custom_packs_v2",
  spotifyPacks: "songguesser_spotify_packs_v2",
  settings: "songguesser_settings_v2",
  teams: "songguesser_teams_v2",
} as const;

export function shuffleSongs<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildMergedDeck(packs: SongPack[]): Song[] {
  const seen = new Set<string>();
  const combined: Song[] = [];

  for (const pack of packs) {
    for (const song of pack.songs) {
      const key = `${song.title.trim().toLowerCase()}::${song.artist.trim().toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push({
        ...song,
        packName: song.packName ?? pack.name,
      });
    }
  }

  return shuffleSongs(combined);
}

/**
 * Parses a pasted text or CSV song list into Song entries.
 * Supports:
 *   "Mr. Brightside - The Killers"
 *   "Mr. Brightside — The Killers"
 *   "Mr. Brightside | The Killers"
 *   "Mr. Brightside by The Killers"
 *   '"Mr. Brightside","The Killers"'
 *   "Mr. Brightside" (artist defaults to "Custom Track")
 */
export function parseCustomSongList(rawText: string, deckId: string): Song[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  const seen = new Set<string>();
  const songs: Song[] = [];

  for (const rawLine of lines) {
    // Strip optional numbered prefix like "1. " or "12) "
    const line = rawLine.replace(/^\d+[.)]\s+/, "").trim();
    if (!line) continue;

    // Skip common CSV headers
    if (/^(song|title|track)\s*[,\t|]/i.test(line) && /artist/i.test(line)) {
      continue;
    }

    let title = "";
    let artist = "";

    // Quoted CSV: "Song Title","Artist Name"
    const quotedCsv = line.match(/^"([^"]+)"\s*,\s*"([^"]+)"/);
    if (quotedCsv) {
      title = quotedCsv[1].trim();
      artist = quotedCsv[2].trim();
    } else if (line.includes("\t")) {
      const [first, second] = line.split("\t");
      title = first.trim();
      artist = (second ?? "").trim();
    } else if (/\s+[—–-]\s+/.test(line)) {
      const parts = line.split(/\s+[—–-]\s+/);
      title = parts[0].trim();
      artist = parts.slice(1).join(" - ").trim();
    } else if (line.includes(" | ")) {
      const [first, second] = line.split(" | ");
      title = first.trim();
      artist = (second ?? "").trim();
    } else if (/\s+by\s+/i.test(line)) {
      const parts = line.split(/\s+by\s+/i);
      title = parts[0].trim();
      artist = parts.slice(1).join(" by ").trim();
    } else if (line.includes(",")) {
      const idx = line.lastIndexOf(",");
      title = line.slice(0, idx).trim();
      artist = line.slice(idx + 1).trim();
    } else {
      title = line;
      artist = "Custom Song";
    }

    if (!title) continue;
    if (!artist) artist = "Custom Song";

    const dedupeKey = `${title.toLowerCase()}::${artist.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    songs.push({
      id: `${deckId}-${songs.length}`,
      title,
      artist,
    });
  }

  return songs;
}

export function formatTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function loadSavedPacks(kind: "custom" | "spotify"): SongPack[] {
  try {
    const key = kind === "custom" ? STORAGE_KEYS.customPacks : STORAGE_KEYS.spotifyPacks;
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SongPack[]) : [];
  } catch {
    return [];
  }
}

export function savePacks(kind: "custom" | "spotify", packs: SongPack[]): void {
  const key = kind === "custom" ? STORAGE_KEYS.customPacks : STORAGE_KEYS.spotifyPacks;
  // Omit redundant per-song packName when persisting large imported playlists
  const compact = packs.map((pack) => ({
    ...pack,
    songs: pack.songs.map(({ packName: _omit, ...rest }) => rest),
  }));
  try {
    localStorage.setItem(key, JSON.stringify(compact));
  } catch {
    // If a massive playlist exceeds localStorage quota, keep existing persisted list intact
    // while keeping the full playlist live in memory for the current session.
  }
}

export const MAX_TEAMS = 10;

export const TEAM_ACCENTS: PackAccent[] = [
  "cobalt",
  "coral",
  "emerald",
  "ochre",
  "berry",
  "teal",
  "crimson",
  "slate",
  "violet",
  "olive",
];

export const DEFAULT_TEAMS: Team[] = [
  { id: "team-1", name: "Player 1", score: 0, roundsPlayed: 0, color: "cobalt" },
  { id: "team-2", name: "Player 2", score: 0, roundsPlayed: 0, color: "coral" },
];

export function loadSavedTeams(): Team[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.teams);
    if (!raw) return DEFAULT_TEAMS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length >= 2) {
      return (parsed as Team[]).slice(0, MAX_TEAMS);
    }
    return DEFAULT_TEAMS;
  } catch {
    return DEFAULT_TEAMS;
  }
}

export function saveTeams(teams: Team[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.teams, JSON.stringify(teams));
  } catch {
    // Ignore storage errors
  }
}
