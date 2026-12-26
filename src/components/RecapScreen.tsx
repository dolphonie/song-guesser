import {
  ArrowLeft,
  Check,
  Clock,
  Crown,
  FastForward,
  Play,
  RefreshCw,
} from "lucide-react";
import type { EntryOutcome, GameMode, RoundSummary, Team } from "../types/game";

interface RecapScreenProps {
  summary: RoundSummary;
  mode: GameMode;
  teams: Team[];
  nextTeam?: Team;
  remainingDeckCount: number;
  onToggleEntryOutcome: (index: number) => void;
  onPlayNextRound: () => void;
  onReshuffleAndPlay: () => void;
  onBackToLobby: () => void;
}

export function RecapScreen({
  summary,
  mode,
  teams,
  nextTeam,
  remainingDeckCount,
  onToggleEntryOutcome,
  onPlayNextRound,
  onReshuffleAndPlay,
  onBackToLobby,
}: RecapScreenProps) {
  const guessedCount = summary.entries.filter((e) => e.outcome === "guessed").length;
  const skippedCount = summary.entries.filter((e) => e.outcome === "skipped").length;
  const answeredCount = guessedCount + skippedCount;
  const avgSec =
    guessedCount > 0
      ? (
          summary.entries
            .filter((e) => e.outcome === "guessed")
            .reduce((acc, e) => acc + e.elapsedMs, 0) /
          guessedCount /
          1000
        ).toFixed(1)
      : "—";

  const sortedTeams = [...teams].sort((a, b) => b.score - a.score);
  const topScore = sortedTeams[0]?.score ?? 0;

  const badgeForOutcome = (outcome: EntryOutcome) => {
    if (outcome === "guessed") {
      return {
        cls: "is-guessed",
        icon: <Check size={14} strokeWidth={3} />,
        label: "Guessed (+1)",
      };
    }
    if (outcome === "skipped") {
      return {
        cls: "is-skipped",
        icon: <FastForward size={14} />,
        label: "Skipped",
      };
    }
    return {
      cls: "is-timeout",
      icon: <Clock size={14} />,
      label: "Time Up",
    };
  };

  return (
    <main className="recap-main">
      <div className="container">
        <div className="recap-layout">
          {/* LEFT: SCORE HERO + ACTIONS + STANDINGS */}
          <div>
            <section className="score-hero-card" aria-label="Round results">
              {summary.teamName && (
                <div
                  className="ready-eyebrow"
                  style={{ margin: "0 auto" }}
                >
                  {summary.teamName}
                </div>
              )}

              <div>
                <h1 id="recap-score-number" className="score-hero-number">
                  {guessedCount}
                </h1>
                <p className="score-hero-label">
                  {guessedCount === 1 ? "Song Guessed!" : "Songs Guessed!"}
                </p>
              </div>

              <div className="stat-strip">
                <div className="stat-box">
                  <div className="stat-box-val">{guessedCount}</div>
                  <div className="stat-box-lbl">Got It</div>
                </div>
                <div className="stat-box">
                  <div className="stat-box-val">{skippedCount}</div>
                  <div className="stat-box-lbl">Skipped</div>
                </div>
                <div className="stat-box">
                  <div className="stat-box-val">
                    {avgSec === "—" ? "—" : `${avgSec}s`}
                  </div>
                  <div className="stat-box-lbl">Avg Pace</div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <button
                  id="recap-play-next-btn"
                  type="button"
                  className="btn btn-cobalt btn-lg"
                  onClick={onPlayNextRound}
                >
                  <Play size={19} fill="currentColor" />
                  {mode === "teams" && nextTeam
                    ? `Next Turn: ${nextTeam.name}`
                    : "Play Another Round"}
                </button>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <button
                    id="recap-reshuffle-btn"
                    type="button"
                    className="btn btn-secondary"
                    onClick={onReshuffleAndPlay}
                  >
                    <RefreshCw size={15} />
                    Reshuffle
                  </button>
                  <button
                    id="recap-lobby-btn"
                    type="button"
                    className="btn btn-secondary"
                    onClick={onBackToLobby}
                  >
                    <ArrowLeft size={15} />
                    Lobby
                  </button>
                </div>
              </div>

              <p className="helper-note">
                {remainingDeckCount > 0
                  ? `${remainingDeckCount} fresh unplayed songs left in this deck.`
                  : "All cards played — next round will automatically reshuffle."}
              </p>
            </section>

            {mode === "teams" && (
              <section className="standings-card" aria-label="Players and teams standings">
                <h2 style={{ fontSize: "1.15rem", fontWeight: 800 }}>
                  Scoreboard ({teams.length})
                </h2>
                <div className="standings-list">
                  {sortedTeams.map((team, idx) => {
                    const isLeader = topScore > 0 && team.score === topScore;
                    return (
                      <div
                        key={team.id}
                        data-accent={team.color}
                        className={`standing-row ${isLeader ? "is-leader" : ""}`}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                          <span className="standing-rank">#{idx + 1}</span>
                          <span className="team-dot" />
                          <span
                            style={{
                              fontWeight: 800,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {team.name}
                          </span>
                          {isLeader && <Crown size={15} color="#c47600" style={{ flexShrink: 0 }} />}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                          <span className="helper-note">
                            {team.roundsPlayed}{" "}
                            {team.roundsPlayed === 1 ? "rd" : "rds"}
                          </span>
                          <span className="team-score-badge">
                            {team.score} {team.score === 1 ? "pt" : "pts"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* RIGHT: EDITABLE SONG RECAP LIST */}
          <section className="recap-list-panel" aria-label="Round song recap">
            <div className="recap-list-header">
              <div>
                <h2 style={{ fontSize: "1.35rem", fontWeight: 800 }}>
                  Round Recap ({summary.entries.length}{" "}
                  {summary.entries.length === 1 ? "card" : "cards"})
                </h2>
                <p className="helper-note" style={{ marginTop: 3 }}>
                  Click any badge below to fix a misclick or award a buzzer-beater!
                </p>
              </div>
              <span className="pack-count-pill">
                {answeredCount > 0
                  ? `${Math.round((guessedCount / answeredCount) * 100)}% hit rate`
                  : summary.deckLabel}
              </span>
            </div>

            {summary.entries.length === 0 ? (
              <p className="helper-note" style={{ padding: "24px 0", textAlign: "center" }}>
                No cards were scored during this round.
              </p>
            ) : (
              <div className="recap-list">
                {summary.entries.map((entry, idx) => {
                  const badge = badgeForOutcome(entry.outcome);
                  return (
                    <div key={`${entry.song.id}-${idx}`} className="recap-row">
                      <div className="recap-song-info">
                        <div className="recap-song-title">{entry.song.title}</div>
                        <div className="recap-song-artist">
                          {entry.song.artist}
                          {entry.elapsedMs > 0
                            ? ` · ${(entry.elapsedMs / 1000).toFixed(1)}s`
                            : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`outcome-toggle-btn ${badge.cls}`}
                        onClick={() => onToggleEntryOutcome(idx)}
                        title="Click to toggle between Guessed and Skipped"
                      >
                        {badge.icon}
                        {badge.label}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
