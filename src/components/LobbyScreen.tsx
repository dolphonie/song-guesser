import {
  AlertCircle,
  Check,
  Disc3,
  FileUp,
  Headphones,
  ListMusic,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { useRef, useState } from "react";
import { CURATED_PACKS, EXAMPLE_SPOTIFY_PLAYLISTS } from "../data/packs";
import { studioAudio } from "../lib/audio";
import { formatTime, MAX_TEAMS, parseCustomSongList } from "../lib/deck";
import type { GameSettings, PackAccent, Song, SongPack, Team } from "../types/game";

interface LobbyScreenProps {
  selectedPackIds: string[];
  spotifyPacks: SongPack[];
  customPacks: SongPack[];
  totalSelectedSongs: number;
  settings: GameSettings;
  teams: Team[];
  activeTeamIndex: number;
  onTogglePack: (packId: string) => void;
  onSelectPackIds: (packIds: string[]) => void;
  onAddSpotifyPack: (pack: SongPack) => void;
  onDeleteSpotifyPack: (packId: string) => void;
  onAddCustomPack: (pack: SongPack) => void;
  onDeleteCustomPack: (packId: string) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onAddTeam: () => void;
  onRemoveTeam: (teamId: string) => void;
  onRenameTeam: (teamId: string, name: string) => void;
  onSelectActiveTeam: (index: number) => void;
  onResetTeams: () => void;
  onStartReady: () => void;
}

type SourceTab = "curated" | "spotify" | "custom";

const DURATIONS = [60, 90, 120, 180] as const;

export function LobbyScreen({
  selectedPackIds,
  spotifyPacks,
  customPacks,
  totalSelectedSongs,
  settings,
  teams,
  activeTeamIndex,
  onTogglePack,
  onSelectPackIds,
  onAddSpotifyPack,
  onDeleteSpotifyPack,
  onAddCustomPack,
  onDeleteCustomPack,
  onUpdateSettings,
  onAddTeam,
  onRemoveTeam,
  onRenameTeam,
  onSelectActiveTeam,
  onResetTeams,
  onStartReady,
}: LobbyScreenProps) {
  const [sourceTab, setSourceTab] = useState<SourceTab>("curated");

  // Spotify import state
  const [spotifyInput, setSpotifyInput] = useState("");
  const [spotifyLoading, setSpotifyLoading] = useState(false);
  const [spotifyProgress, setSpotifyProgress] = useState<string | null>(null);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  const [spotifySuccess, setSpotifySuccess] = useState<string | null>(null);

  // Custom list state
  const [customName, setCustomName] = useState("");
  const [customText, setCustomText] = useState("");
  const [customFeedback, setCustomFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Soundcheck pad state
  const [soundcheckFlash, setSoundcheckFlash] = useState<"idle" | "got" | "skip">("idle");
  const [soundcheckText, setSoundcheckText] = useState("Click here to test chimes");
  const flashTimeoutRef = useRef<number | null>(null);

  const selectedSet = new Set(selectedPackIds);
  const activeTeam = teams[activeTeamIndex] ?? teams[0];

  const triggerSoundcheck = (action: "got" | "skip") => {
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    if (action === "got") {
      studioAudio.playGotIt();
      setSoundcheckFlash("got");
      setSoundcheckText("Left Click -> Got It! (+1)");
    } else {
      studioAudio.playSkip();
      setSoundcheckFlash("skip");
      setSoundcheckText("Right Click -> Skip");
    }
    flashTimeoutRef.current = window.setTimeout(() => {
      setSoundcheckFlash("idle");
    }, 650);
  };

  const handleImportSpotify = async (urlOverride?: string) => {
    const rawUrl = (urlOverride ?? spotifyInput).trim();
    if (!rawUrl) {
      setSpotifyError("Paste a public Spotify playlist or album URL first.");
      return;
    }

    setSpotifyLoading(true);
    setSpotifyProgress("Connecting to Spotify...");
    setSpotifyError(null);
    setSpotifySuccess(null);

    try {
      let offset = 0;
      let sessionToken: string | undefined;
      let playlistId = "";
      let playlistName = "Spotify Playlist";
      let playlistSubtitle = "Public Playlist";
      let coverUrl: string | undefined;
      let truncated = false;

      const seen = new Set<string>();
      const collectedSongs: Song[] = [];

      while (true) {
        const headers: Record<string, string> = {};
        if (sessionToken) {
          headers["X-Spotify-Session"] = sessionToken;
        }

        const resp = await fetch(
          `/api/spotify-playlist?url=${encodeURIComponent(rawUrl)}&offset=${offset}`,
          { headers }
        );
        const rawBody = await resp.text();
        let data: {
          error?: string;
          id?: string;
          name?: string;
          subtitle?: string;
          coverUrl?: string;
          truncated?: boolean;
          totalCount?: number;
          nextOffset?: number | null;
          sessionToken?: string;
          tracks?: Array<{ id: string; title: string; artist: string; year?: number }>;
        } = {};
        try {
          data = JSON.parse(rawBody) as typeof data;
        } catch {
          throw new Error(
            `Spotify import service returned HTTP ${resp.status}. Please check the playlist URL and try again.`
          );
        }

        if (!resp.ok || !Array.isArray(data.tracks)) {
          throw new Error(data.error ?? "Couldn't load that Spotify playlist.");
        }

        if (offset === 0) {
          playlistId = data.id ?? String(Date.now());
          playlistName = data.name ?? "Spotify Playlist";
          playlistSubtitle = data.subtitle ?? "Public Playlist";
          coverUrl = data.coverUrl;
          truncated = Boolean(data.truncated);
        }

        for (const t of data.tracks) {
          const dedupeKey = `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          collectedSongs.push({
            id: t.id,
            title: t.title,
            artist: t.artist,
            year: t.year,
            packName: playlistName,
          });
        }

        const total = data.totalCount ?? collectedSongs.length;
        if (typeof data.nextOffset === "number" && data.nextOffset > offset) {
          setSpotifyProgress(
            `Loading "${playlistName}"... ${Math.min(data.nextOffset, total).toLocaleString()} / ${total.toLocaleString()} songs`
          );
          offset = data.nextOffset;
          if (data.sessionToken) {
            sessionToken = data.sessionToken;
          }
        } else {
          break;
        }
      }

      if (collectedSongs.length === 0) {
        throw new Error("That Spotify playlist didn't contain any playable songs.");
      }

      const packId = `spotify-${playlistId}`;
      const accents: PackAccent[] = ["emerald", "cobalt", "coral", "teal", "ochre"];
      const accent = accents[spotifyPacks.length % accents.length];

      const newPack: SongPack = {
        id: packId,
        name: playlistName,
        tagline: `Imported from Spotify · ${playlistSubtitle}`,
        source: "spotify",
        accent,
        coverUrl,
        spotifyUrl: rawUrl,
        truncated,
        songs: collectedSongs,
      };

      onAddSpotifyPack(newPack);
      setSpotifyInput("");
      setSpotifySuccess(
        `Imported "${newPack.name}" (${newPack.songs.length.toLocaleString()} unique songs) and selected it for play.`
      );
    } catch (err) {
      setSpotifyError(
        err instanceof Error ? err.message : "Failed to import Spotify playlist."
      );
    } finally {
      setSpotifyLoading(false);
      setSpotifyProgress(null);
    }
  };

  const parsedCustomPreview = parseCustomSongList(customText, "preview");

  const handleSaveCustomPack = () => {
    if (parsedCustomPreview.length === 0) return;
    const deckId = `custom-${Date.now()}`;
    const name = customName.trim() || `Custom Deck #${customPacks.length + 1}`;
    const songs = parseCustomSongList(customText, deckId).map((s) => ({
      ...s,
      packName: name,
    }));

    const accents: PackAccent[] = ["cobalt", "coral", "emerald", "ochre", "berry"];
    const pack: SongPack = {
      id: deckId,
      name,
      tagline: `Custom pasted deck · ${songs.length} tracks`,
      source: "custom",
      accent: accents[customPacks.length % accents.length],
      songs,
    };

    onAddCustomPack(pack);
    setCustomName("");
    setCustomText("");
    setCustomFeedback(`Saved "${name}" (${songs.length} songs) and selected it.`);
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setCustomText(text);
    if (!customName.trim()) {
      setCustomName(file.name.replace(/\.(txt|csv)$/i, ""));
    }
    setCustomFeedback(null);
  };

  const allSelectedCurated = CURATED_PACKS.every((p) => selectedSet.has(p.id));

  return (
    <main className="lobby-main">
      <div className="container">
        <div className="lobby-intro">
          <div>
            <h1 className="lobby-heading">Pick your deck, grab the mouse, sing loud.</h1>
            <p className="lobby-subheading">
              Everyone sings the song on screen while one blindfolded guesser uses a
              wireless mouse or keyboard to score hits and skip tough tracks.
            </p>
          </div>
        </div>

        <div className="lobby-grid">
          {/* LEFT: SONG DECK BUILDER */}
          <section className="studio-panel" aria-label="Song deck selection">
            <div className="panel-header">
              <div className="source-tabs" role="tablist" aria-label="Song sources">
                <button
                  id="tab-curated"
                  type="button"
                  role="tab"
                  aria-selected={sourceTab === "curated"}
                  className={`source-tab ${sourceTab === "curated" ? "is-active" : ""}`}
                  onClick={() => setSourceTab("curated")}
                >
                  <Sparkles size={15} />
                  Curated Packs ({CURATED_PACKS.length})
                </button>
                <button
                  id="tab-spotify"
                  type="button"
                  role="tab"
                  aria-selected={sourceTab === "spotify"}
                  className={`source-tab ${sourceTab === "spotify" ? "is-active" : ""}`}
                  onClick={() => setSourceTab("spotify")}
                >
                  <Disc3 size={15} />
                  Spotify ({spotifyPacks.length})
                </button>
                <button
                  id="tab-custom"
                  type="button"
                  role="tab"
                  aria-selected={sourceTab === "custom"}
                  className={`source-tab ${sourceTab === "custom" ? "is-active" : ""}`}
                  onClick={() => setSourceTab("custom")}
                >
                  <ListMusic size={15} />
                  Custom List ({customPacks.length})
                </button>
              </div>

              {sourceTab === "curated" && (
                <div className="pack-actions-inline">
                  <button
                    type="button"
                    className="text-action-btn"
                    onClick={() =>
                      onSelectPackIds(
                        allSelectedCurated
                          ? [CURATED_PACKS[0].id]
                          : CURATED_PACKS.map((p) => p.id)
                      )
                    }
                  >
                    {allSelectedCurated ? "Reset to 1 pack" : "Mix all 8 packs"}
                  </button>
                </div>
              )}
            </div>

            {sourceTab === "curated" && (
              <>
                <div className="pack-grid">
                  {CURATED_PACKS.map((pack) => {
                    const isSelected = selectedSet.has(pack.id);
                    return (
                      <button
                        key={pack.id}
                        id={`pack-card-${pack.id}`}
                        type="button"
                        data-accent={pack.accent}
                        className={`pack-card ${isSelected ? "is-selected" : ""}`}
                        onClick={() => onTogglePack(pack.id)}
                        aria-pressed={isSelected}
                      >
                        <div className="pack-card-top">
                          <span className="pack-card-title">{pack.name}</span>
                          <span className="pack-check" aria-hidden="true">
                            <Check size={14} strokeWidth={3} />
                          </span>
                        </div>
                        <p className="pack-card-tagline">{pack.tagline}</p>
                        <div className="pack-card-footer">
                          <span>Includes singer hints</span>
                          <span className="pack-count-pill">
                            {pack.songs.length} songs
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="helper-note" style={{ marginTop: 14 }}>
                  Tip: Click multiple packs to shuffle them together into one giant party
                  deck.
                </p>
              </>
            )}

            {sourceTab === "spotify" && (
              <div className="import-box">
                <p className="helper-note">
                  Paste any <strong>public</strong> Spotify playlist or album link — no
                  Spotify login required. Automatically imports the{" "}
                  <strong>entire playlist</strong> regardless of size.
                </p>

                <div className="import-input-row">
                  <input
                    id="spotify-url-input"
                    type="url"
                    className="studio-input"
                    placeholder="https://open.spotify.com/playlist/..."
                    value={spotifyInput}
                    onChange={(e) => setSpotifyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        void handleImportSpotify();
                      }
                    }}
                  />
                  <button
                    id="spotify-import-btn"
                    type="button"
                    className="btn btn-cobalt"
                    disabled={spotifyLoading}
                    onClick={() => void handleImportSpotify()}
                    style={{ whiteSpace: "nowrap" }}
                  >
                    {spotifyLoading ? (
                      <>
                        <Loader2 size={16} className="spin" />
                        Importing...
                      </>
                    ) : (
                      "Import Playlist"
                    )}
                  </button>
                </div>

                <div className="example-chips">
                  <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)" }}>
                    Try one:
                  </span>
                  {EXAMPLE_SPOTIFY_PLAYLISTS.map((sample) => (
                    <button
                      key={sample.url}
                      type="button"
                      className="example-chip"
                      disabled={spotifyLoading}
                      onClick={() => {
                        setSpotifyInput(sample.url);
                        void handleImportSpotify(sample.url);
                      }}
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>

                {spotifyLoading && spotifyProgress && (
                  <div
                    className="status-banner"
                    role="status"
                    style={{
                      background: "var(--cobalt-soft)",
                      color: "var(--cobalt-hover)",
                      border: "1px solid var(--cobalt-border)",
                    }}
                  >
                    <Loader2 size={17} className="spin" style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{spotifyProgress}</span>
                  </div>
                )}

                {spotifyError && (
                  <div className="status-banner is-error" role="alert">
                    <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{spotifyError}</span>
                  </div>
                )}

                {spotifySuccess && (
                  <div className="status-banner is-success" role="status">
                    <Check size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{spotifySuccess}</span>
                  </div>
                )}

                {spotifyPacks.length > 0 && (
                  <div>
                    <div className="saved-section-title">Imported Spotify Decks</div>
                    <div className="pack-grid">
                      {spotifyPacks.map((pack) => {
                        const isSelected = selectedSet.has(pack.id);
                        return (
                          <div
                            key={pack.id}
                            data-accent={pack.accent}
                            className={`pack-card pack-card-split ${isSelected ? "is-selected" : ""}`}
                          >
                            <button
                              type="button"
                              className="pack-card-select"
                              aria-pressed={isSelected}
                              onClick={() => onTogglePack(pack.id)}
                            >
                              <div className="pack-card-top">
                                <div className="pack-cover-row">
                                  {pack.coverUrl && (
                                    <img
                                      src={pack.coverUrl}
                                      alt=""
                                      className="pack-cover-thumb"
                                    />
                                  )}
                                  <span className="pack-card-title">{pack.name}</span>
                                </div>
                                <span className="pack-check" aria-hidden="true">
                                  <Check size={14} strokeWidth={3} />
                                </span>
                              </div>
                              <p className="pack-card-tagline">{pack.tagline}</p>
                            </button>
                            <div className="pack-card-footer">
                              <button
                                type="button"
                                className="pack-delete-btn"
                                title="Remove imported deck"
                                aria-label={`Remove ${pack.name}`}
                                onClick={() => onDeleteSpotifyPack(pack.id)}
                              >
                                <Trash2 size={15} />
                              </button>
                              <span className="pack-count-pill">
                                {pack.songs.length} songs
                                {pack.truncated ? "+" : ""}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {sourceTab === "custom" && (
              <div className="import-box">
                <p className="helper-note">
                  Paste one song per line (e.g. <code>Mr. Brightside - The Killers</code>{" "}
                  or <code>Title, Artist</code>), or import a <code>.txt</code> /{" "}
                  <code>.csv</code> file. Saved locally in your browser.
                </p>

                <input
                  id="custom-deck-name"
                  type="text"
                  className="studio-input"
                  placeholder="Deck name (e.g. Road Trip Favorites)"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                />

                <textarea
                  id="custom-deck-textarea"
                  className="studio-textarea"
                  placeholder={
                    "Bohemian Rhapsody - Queen\nCall Me Maybe - Carly Rae Jepsen\nEspresso - Sabrina Carpenter"
                  }
                  value={customText}
                  onChange={(e) => {
                    setCustomText(e.target.value);
                    setCustomFeedback(null);
                  }}
                />

                <div className="custom-toolbar">
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.csv,text/plain,text/csv"
                      style={{ display: "none" }}
                      onChange={(e) => void handleFileUpload(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: "8px 13px", fontSize: "0.84rem" }}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <FileUp size={15} />
                      Upload .txt / .csv
                    </button>
                    <span className="helper-note">
                      <strong>{parsedCustomPreview.length}</strong> unique tracks parsed
                    </span>
                  </div>

                  <button
                    id="save-custom-deck-btn"
                    type="button"
                    className="btn btn-primary"
                    disabled={parsedCustomPreview.length === 0}
                    onClick={handleSaveCustomPack}
                  >
                    <Plus size={16} />
                    Save Deck
                  </button>
                </div>

                {customFeedback && (
                  <div className="status-banner is-success" role="status">
                    <Check size={18} style={{ flexShrink: 0 }} />
                    <span>{customFeedback}</span>
                  </div>
                )}

                {customPacks.length > 0 && (
                  <div>
                    <div className="saved-section-title">Your Custom Decks</div>
                    <div className="pack-grid">
                      {customPacks.map((pack) => {
                        const isSelected = selectedSet.has(pack.id);
                        return (
                          <div
                            key={pack.id}
                            data-accent={pack.accent}
                            className={`pack-card pack-card-split ${isSelected ? "is-selected" : ""}`}
                          >
                            <button
                              type="button"
                              className="pack-card-select"
                              aria-pressed={isSelected}
                              onClick={() => onTogglePack(pack.id)}
                            >
                              <div className="pack-card-top">
                                <span className="pack-card-title">{pack.name}</span>
                                <span className="pack-check" aria-hidden="true">
                                  <Check size={14} strokeWidth={3} />
                                </span>
                              </div>
                              <p className="pack-card-tagline">{pack.tagline}</p>
                            </button>
                            <div className="pack-card-footer">
                              <button
                                type="button"
                                className="pack-delete-btn"
                                title="Delete custom deck"
                                aria-label={`Delete ${pack.name}`}
                                onClick={() => onDeleteCustomPack(pack.id)}
                              >
                                <Trash2 size={15} />
                              </button>
                              <span className="pack-count-pill">
                                {pack.songs.length} songs
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* RIGHT: ROUND SETUP & LAUNCH RAIL */}
          <aside className="control-rail" aria-label="Round setup">
            <div className="rail-section">
              <div className="rail-heading">
                <span>Round Setup</span>
                <span className="pack-count-pill">
                  {selectedPackIds.length}{" "}
                  {selectedPackIds.length === 1 ? "pack" : "packs"}
                </span>
              </div>

              <div>
                <span className="field-label">Round Timer</span>
                <div className="duration-grid" role="group" aria-label="Round timer">
                  {DURATIONS.map((sec) => (
                    <button
                      key={sec}
                      id={`duration-${sec}`}
                      type="button"
                      className={`duration-btn ${
                        settings.durationSeconds === sec ? "is-active" : ""
                      }`}
                      onClick={() => onUpdateSettings({ durationSeconds: sec })}
                      aria-pressed={settings.durationSeconds === sec}
                    >
                      {formatTime(sec)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="toggle-list">
                <div
                  className="toggle-row"
                  onClick={() =>
                    onUpdateSettings({ showHints: !settings.showHints })
                  }
                >
                  <div>
                    <span className="toggle-row-title">Singer Melody Hints</span>
                    <span className="toggle-row-desc">
                      Show a short chorus cue on curated cards
                    </span>
                  </div>
                  <button
                    id="toggle-hints"
                    type="button"
                    role="switch"
                    aria-checked={settings.showHints}
                    className={`switch ${settings.showHints ? "is-on" : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateSettings({ showHints: !settings.showHints });
                    }}
                  />
                </div>

                <div
                  className="toggle-row"
                  onClick={() =>
                    onUpdateSettings({ blindMouseLock: !settings.blindMouseLock })
                  }
                >
                  <div>
                    <span className="toggle-row-title">Blind Mouse Safe-Lock</span>
                    <span className="toggle-row-desc">
                      Click anywhere: Left = Got It, Right = Skip
                    </span>
                  </div>
                  <button
                    id="toggle-mouse-lock"
                    type="button"
                    role="switch"
                    aria-checked={settings.blindMouseLock}
                    className={`switch ${settings.blindMouseLock ? "is-on" : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateSettings({
                        blindMouseLock: !settings.blindMouseLock,
                      });
                    }}
                  />
                </div>
              </div>

              {settings.mode === "teams" && (
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 8,
                    }}
                  >
                    <span className="field-label" style={{ marginBottom: 0 }}>
                      Players / Teams ({teams.length}/{MAX_TEAMS})
                    </span>
                    <div style={{ display: "flex", gap: 6 }}>
                      {teams.some((t) => t.score > 0 || t.roundsPlayed > 0) && (
                        <button
                          type="button"
                          className="text-action-btn"
                          onClick={onResetTeams}
                          title="Reset all scores"
                        >
                          <RotateCcw size={13} style={{ verticalAlign: "-2px" }} /> Reset
                        </button>
                      )}
                      {teams.length < MAX_TEAMS && (
                        <button
                          id="add-team-btn"
                          type="button"
                          className="text-action-btn"
                          onClick={onAddTeam}
                        >
                          + Add Player
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="team-list">
                    {teams.map((team, idx) => {
                      const isUp = idx === activeTeamIndex;
                      return (
                        <div
                          key={team.id}
                          data-accent={team.color}
                          className={`team-row ${isUp ? "is-up-next" : ""}`}
                          onClick={() => onSelectActiveTeam(idx)}
                        >
                          <span className="team-dot" />
                          <input
                            type="text"
                            className="team-name-input"
                            value={team.name}
                            aria-label={`Player or team ${idx + 1} name`}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => onRenameTeam(team.id, e.target.value)}
                          />
                          {isUp && <span className="team-up-tag">Up Next</span>}
                          <span className="team-score-badge">{team.score}</span>
                          {teams.length > 2 && (
                            <button
                              type="button"
                              className="pack-delete-btn"
                              aria-label={`Remove ${team.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveTeam(team.id);
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Live Wireless Mouse Soundcheck */}
              <div
                id="lobby-soundcheck-pad"
                className={`soundcheck-pad ${
                  soundcheckFlash === "got"
                    ? "flash-got"
                    : soundcheckFlash === "skip"
                      ? "flash-skip"
                      : ""
                }`}
                onMouseDown={(e) => {
                  if (e.button === 0) triggerSoundcheck("got");
                  if (e.button === 2) triggerSoundcheck("skip");
                }}
                onContextMenu={(e) => e.preventDefault()}
              >
                <div className="soundcheck-header">
                  <span className="soundcheck-title">
                    <Volume2 size={15} />
                    Mouse Soundcheck
                  </span>
                  <span className="soundcheck-status">{soundcheckText}</span>
                </div>
                <p className="soundcheck-hint">
                  Test your wireless mouse here before starting: Left-click plays the{" "}
                  <strong>Got It</strong> chime; Right-click plays the{" "}
                  <strong>Skip</strong> tone.
                </p>
              </div>

              <div className="deck-summary-bar">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Headphones size={16} />
                  <span>
                    {totalSelectedSongs > 0
                      ? "Shuffled deck ready"
                      : "Select at least 1 pack"}
                  </span>
                </span>
                <span className="deck-summary-count">{totalSelectedSongs} songs</span>
              </div>

              <button
                id="start-round-btn"
                type="button"
                className="btn btn-cobalt btn-lg"
                disabled={totalSelectedSongs === 0}
                onClick={onStartReady}
                style={{ width: "100%" }}
              >
                <Play size={20} fill="currentColor" />
                {settings.mode === "teams" && activeTeam
                  ? `Start ${activeTeam.name} · ${formatTime(settings.durationSeconds)}`
                  : `Start Round · ${formatTime(settings.durationSeconds)}`}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
