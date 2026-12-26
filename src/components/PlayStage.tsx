import {
  Check,
  EyeOff,
  FastForward,
  Lock,
  Music2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { studioAudio } from "../lib/audio";
import { formatTime, shuffleSongs } from "../lib/deck";
import type { GameSettings, RoundEntry, Song, Team } from "../types/game";

interface PlayStageProps {
  initialDeck: Song[];
  fullPool: Song[];
  deckLabel: string;
  settings: GameSettings;
  activeTeam?: Team;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onComplete: (entries: RoundEntry[], remainingDeck: Song[]) => void;
  onAbortToLobby: () => void;
}

const ACTION_COOLDOWN_MS = 280;
const CARD_TRANSITION_MS = 185;
const HOLD_PAUSE_MS = 600;

export function PlayStage({
  initialDeck,
  fullPool,
  deckLabel,
  settings,
  activeTeam,
  onUpdateSettings,
  onComplete,
  onAbortToLobby,
}: PlayStageProps) {
  const [queue, setQueue] = useState<Song[]>(() =>
    initialDeck.length > 0 ? initialDeck : shuffleSongs(fullPool)
  );
  const [entries, setEntries] = useState<RoundEntry[]>([]);
  const [remainingMs, setRemainingMs] = useState(settings.durationSeconds * 1000);
  const [paused, setPaused] = useState(false);
  const [exiting, setExiting] = useState<"got" | "skip" | null>(null);
  const [reshuffleToast, setReshuffleToast] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);

  const finishedRef = useRef(false);
  const lastActionTimeRef = useRef(0);
  const cardShownAtRef = useRef(performance.now());
  const lastTickSecRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);

  // Refs for fresh state inside global event listeners
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Hold-to-pause refs when blindMouseLock is ON
  const holdStartRef = useRef<number | null>(null);
  const holdButtonRef = useRef<number | null>(null);
  const holdRafRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef(false);

  // Clear any focused element on mount so Space/Enter never clicks a stray button
  useEffect(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    cardShownAtRef.current = performance.now();
  }, []);

  const finishRound = useCallback(
    (includeTimeoutCard: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }

      const currentQueue = queueRef.current;
      const currentEntries = [...entriesRef.current];
      let nextQueue = currentQueue;

      if (includeTimeoutCard && currentQueue.length > 0) {
        currentEntries.push({
          song: currentQueue[0],
          outcome: "timeout",
          elapsedMs: Math.round(performance.now() - cardShownAtRef.current),
        });
        nextQueue = currentQueue.slice(1);
      }

      onComplete(currentEntries, nextQueue);
    },
    [onComplete]
  );

  // Monotonic countdown timer
  useEffect(() => {
    if (paused || finishedRef.current) return;

    let lastFrame = performance.now();
    const intervalId = window.setInterval(() => {
      if (pausedRef.current || finishedRef.current) return;
      const now = performance.now();
      const delta = now - lastFrame;
      lastFrame = now;

      setRemainingMs((prev) => {
        const next = Math.max(0, prev - delta);
        const secCeil = Math.ceil(next / 1000);

        if (secCeil <= 10 && secCeil >= 1 && lastTickSecRef.current !== secCeil) {
          lastTickSecRef.current = secCeil;
          studioAudio.playTimerTick(secCeil <= 3);
        }

        if (next <= 0 && !finishedRef.current) {
          studioAudio.playTimeUp();
          window.setTimeout(() => finishRound(true), 60);
        }

        return next;
      });
    }, 50);

    return () => window.clearInterval(intervalId);
  }, [paused, finishRound]);

  const handleAction = useCallback(
    (outcome: "guessed" | "skipped") => {
      if (pausedRef.current || finishedRef.current) return;
      const now = performance.now();
      if (now - lastActionTimeRef.current < ACTION_COOLDOWN_MS) return;
      lastActionTimeRef.current = now;

      const currentQueue = queueRef.current;
      const currentSong = currentQueue[0];
      if (!currentSong) return;

      const elapsedMs = Math.round(now - cardShownAtRef.current);

      if (outcome === "guessed") {
        studioAudio.playGotIt();
        setExiting("got");
      } else {
        studioAudio.playSkip();
        setExiting("skip");
      }

      const newEntry: RoundEntry = { song: currentSong, outcome, elapsedMs };
      const updatedEntries = [...entriesRef.current, newEntry];
      entriesRef.current = updatedEntries;
      setEntries(updatedEntries);

      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }

      transitionTimerRef.current = window.setTimeout(() => {
        setExiting(null);
        cardShownAtRef.current = performance.now();

        let nextQueue = queueRef.current.slice(1);
        if (nextQueue.length === 0 && fullPool.length > 0) {
          nextQueue = shuffleSongs(fullPool);
          setReshuffleToast(true);
          window.setTimeout(() => setReshuffleToast(false), 2200);
        }
        queueRef.current = nextQueue;
        setQueue(nextQueue);
      }, CARD_TRANSITION_MS);
    },
    [fullPool]
  );

  const handleUndo = useCallback(() => {
    if (pausedRef.current || finishedRef.current) return;
    if (entriesRef.current.length === 0) return;

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      setExiting(null);
    }

    const updated = [...entriesRef.current];
    const popped = updated.pop()!;
    entriesRef.current = updated;
    setEntries(updated);

    // Put the undone song right back on top if it's not already on top
    const currentTop = queueRef.current[0];
    const nextQueue =
      currentTop?.id === popped.song.id
        ? queueRef.current
        : [popped.song, ...queueRef.current];
    queueRef.current = nextQueue;
    setQueue(nextQueue);

    cardShownAtRef.current = performance.now();
    lastActionTimeRef.current = performance.now();
    studioAudio.playUndo();
  }, []);

  const cancelHoldPause = useCallback(() => {
    if (holdRafRef.current !== null) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdStartRef.current = null;
    holdButtonRef.current = null;
    setHoldProgress(0);
  }, []);

  // Global keyboard shortcuts (always active!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (finishedRef.current) return;

      if (e.code === "Escape" || e.code === "KeyP") {
        e.preventDefault();
        setPaused((p) => !p);
        return;
      }

      if (pausedRef.current) return;

      if (
        e.code === "Space" ||
        e.code === "ArrowRight" ||
        e.code === "Enter" ||
        e.code === "KeyW" ||
        e.code === "KeyD" ||
        e.code === "PageDown"
      ) {
        e.preventDefault();
        handleAction("guessed");
      } else if (
        e.code === "Backspace" ||
        e.code === "ArrowLeft" ||
        e.code === "KeyS" ||
        e.code === "PageUp"
      ) {
        e.preventDefault();
        handleAction("skipped");
      } else if (e.code === "KeyZ" || e.code === "KeyU") {
        e.preventDefault();
        handleUndo();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleAction, handleUndo]);

  // Global mouse & contextmenu capture for blind mouse mode
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      if (!pausedRef.current && !finishedRef.current) {
        e.preventDefault();
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (pausedRef.current || finishedRef.current) return;
      if (!settingsRef.current.blindMouseLock) return;

      const target = e.target as HTMLElement | null;
      const pauseBtn = target?.closest("[data-hold-pause='true']");

      if (pauseBtn && e.button === 0) {
        e.preventDefault();
        holdStartRef.current = performance.now();
        holdButtonRef.current = e.button;
        holdTriggeredRef.current = false;

        const tickHold = () => {
          if (holdStartRef.current === null) return;
          const elapsed = performance.now() - holdStartRef.current;
          const pct = Math.min(1, elapsed / HOLD_PAUSE_MS);
          setHoldProgress(pct);
          if (pct >= 1) {
            holdTriggeredRef.current = true;
            cancelHoldPause();
            setPaused(true);
            return;
          }
          holdRafRef.current = requestAnimationFrame(tickHold);
        };
        holdRafRef.current = requestAnimationFrame(tickHold);
        return;
      }

      if (e.button === 0) {
        e.preventDefault();
        handleAction("guessed");
      } else if (e.button === 2) {
        e.preventDefault();
        handleAction("skipped");
      } else if (e.button === 1) {
        e.preventDefault();
        handleUndo();
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (holdStartRef.current === null) return;
      const elapsed = performance.now() - holdStartRef.current;
      const button = holdButtonRef.current;
      cancelHoldPause();

      // If the blind player's cursor drifted onto the corner Pause pill and they
      // clicked quickly (<380ms), still honor their blind click as Got It!
      if (!holdTriggeredRef.current && elapsed < 380 && button === 0 && e.button === 0) {
        handleAction("guessed");
      }
    };

    window.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      cancelHoldPause();
    };
  }, [handleAction, handleUndo, cancelHoldPause]);

  const currentSong = queue[0];
  const score = entries.filter((entry) => entry.outcome === "guessed").length;
  const totalMs = settings.durationSeconds * 1000;
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const timerState =
    secondsLeft <= 10 ? "is-urgent" : secondsLeft <= 30 ? "is-warn" : "";

  const isLongTitle = (currentSong?.title.length ?? 0) > 24;

  return (
    <div
      id="play-stage"
      className={`play-stage ${settings.blindMouseLock ? "is-locked" : ""}`}
      onContextMenu={(e) => {
        if (!paused) e.preventDefault();
      }}
    >
      {/* Top Edge Smooth Progress Bar */}
      <div className="timer-track" aria-hidden="true">
        <div
          className={`timer-track-fill ${timerState}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Slim High-Contrast Top HUD */}
      <header className="play-hud">
        <div className="hud-left">
          <span className="hud-pill">
            {activeTeam ? (
              <>
                <span
                  className="team-dot"
                  data-accent={activeTeam.color}
                  style={{ width: 9, height: 9 }}
                />
                <span>{activeTeam.name}</span>
              </>
            ) : (
              <span>{deckLabel}</span>
            )}
            <span className="hud-card-index">#{entries.length + 1}</span>
          </span>

          {!settings.blindMouseLock && (
            <button
              id="play-mute-btn"
              type="button"
              className="btn-icon"
              onClick={() =>
                onUpdateSettings({ soundEnabled: !settings.soundEnabled })
              }
              aria-label={settings.soundEnabled ? "Mute audio" : "Unmute audio"}
              title={settings.soundEnabled ? "Mute audio" : "Unmute audio"}
            >
              {settings.soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>
          )}
        </div>

        <div
          id="play-timer"
          className={`hud-timer ${timerState}`}
          role="timer"
          aria-live="off"
        >
          {formatTime(remainingMs / 1000)}
        </div>

        <div className="hud-right">
          <div id="play-score" className="hud-score" aria-live="polite">
            <span className="hud-score-label">Score</span>
            <span className="hud-score-value">{score}</span>
          </div>

          {!settings.blindMouseLock && (
            <button
              id="play-undo-btn"
              type="button"
              className="hud-action-btn"
              disabled={entries.length === 0}
              onClick={handleUndo}
              title="Undo last card (Z)"
            >
              <RotateCcw size={15} />
              Undo
            </button>
          )}

          <button
            id="play-pause-btn"
            type="button"
            className="hud-action-btn"
            data-hold-pause="true"
            onClick={() => {
              if (!settings.blindMouseLock) {
                setPaused(true);
              }
            }}
            title={
              settings.blindMouseLock
                ? "Hold 0.6s or press Esc to pause"
                : "Pause round (Esc)"
            }
          >
            {holdProgress > 0 && (
              <span
                className="hold-fill"
                style={{ transform: `scaleX(${holdProgress})` }}
              />
            )}
            <Pause size={15} />
            <span>{settings.blindMouseLock ? "Hold / Esc" : "Pause"}</span>
          </button>
        </div>
      </header>

      {/* Main Song Card Arena */}
      <main className="card-arena">
        {reshuffleToast && (
          <div
            style={{
              position: "absolute",
              top: 8,
              zIndex: 20,
              background: "var(--ink-primary)",
              color: "#fff",
              padding: "8px 16px",
              borderRadius: "999px",
              fontSize: "0.84rem",
              fontWeight: 700,
            }}
          >
            Deck finished — reshuffled automatically!
          </div>
        )}

        <div className="deck-wrapper">
          <div className="deck-ghost-card layer-2" aria-hidden="true" />
          <div className="deck-ghost-card layer-1" aria-hidden="true" />

          {currentSong && (
            <article
              key={`${currentSong.id}-${entries.length}`}
              id="active-song-card"
              className={`song-card ${
                exiting === "got"
                  ? "exit-got"
                  : exiting === "skip"
                    ? "exit-skip"
                    : ""
              }`}
              onMouseDown={(e) => {
                if (!settings.blindMouseLock && e.button === 2) {
                  e.preventDefault();
                  handleAction("skipped");
                }
              }}
            >
              <div className="song-card-meta">
                <Music2 size={14} />
                <span>{currentSong.packName ?? deckLabel}</span>
                {currentSong.year && <span>· {currentSong.year}</span>}
              </div>

              <h1
                id="active-song-title"
                className={`song-card-title ${isLongTitle ? "is-long" : ""}`}
              >
                {currentSong.title}
              </h1>

              <p id="active-song-artist" className="song-card-artist">
                {currentSong.artist}
              </p>

              {settings.showHints && currentSong.hint && (
                <div id="active-song-hint" className="singer-hint-pill">
                  <span>♪</span>
                  <span>{currentSong.hint}</span>
                </div>
              )}

              {exiting && (
                <div
                  className={`reaction-stamp ${
                    exiting === "got" ? "is-got" : "is-skip"
                  }`}
                >
                  <span className="reaction-stamp-badge">
                    {exiting === "got" ? "Got It! +1" : "Skipped"}
                  </span>
                </div>
              )}
            </article>
          )}
        </div>
      </main>

      {/* Bottom Controls Dock */}
      <footer className="play-dock">
        <div className="play-dock-buttons">
          <button
            id="dock-got-btn"
            type="button"
            className="dock-action is-got"
            onClick={() => {
              if (!settings.blindMouseLock) {
                handleAction("guessed");
              }
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Check size={22} strokeWidth={3} />
              Got It! (+1)
            </span>
            <span className="dock-key-hint">Left Click · Space</span>
          </button>

          <button
            id="dock-skip-btn"
            type="button"
            className="dock-action is-skip"
            onClick={() => {
              if (!settings.blindMouseLock) {
                handleAction("skipped");
              }
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <FastForward size={20} strokeWidth={2.5} />
              Skip Song
            </span>
            <span className="dock-key-hint">Right Click · ⌫</span>
          </button>
        </div>

        <div className="lock-status-strip">
          {settings.blindMouseLock ? (
            <>
              <Lock size={14} />
              <span>
                Blind Mouse Safe-Lock ON — click anywhere (Left = Got It · Right = Skip
                · Z = Undo · Esc = Pause)
              </span>
            </>
          ) : (
            <>
              <Unlock size={14} />
              <span>
                Button Mode — click buttons or use Space / Backspace · Z = Undo · Esc =
                Pause
              </span>
            </>
          )}
        </div>
      </footer>

      {/* Privacy-Safe Pause Curtain (hides song card so guesser can look around!) */}
      {paused && (
        <div
          id="pause-overlay"
          className="pause-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
        >
          <div className="pause-card">
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: "50%",
                background: "var(--cobalt-soft)",
                color: "var(--cobalt)",
                display: "grid",
                placeItems: "center",
                margin: "0 auto",
              }}
            >
              <EyeOff size={26} />
            </div>

            <div>
              <h2 id="pause-title" className="pause-title">
                Round Paused
              </h2>
              <p className="pause-note" style={{ marginTop: 6 }}>
                The current song is hidden so the guesser can look freely.{" "}
                <strong>{formatTime(remainingMs / 1000)}</strong> left · Score{" "}
                <strong>{score}</strong>.
              </p>
            </div>

            <div className="toggle-list" style={{ textAlign: "left" }}>
              <div
                className="toggle-row"
                onClick={() =>
                  onUpdateSettings({ blindMouseLock: !settings.blindMouseLock })
                }
              >
                <div>
                  <span className="toggle-row-title">
                    <ShieldCheck size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />
                    Blind Mouse Safe-Lock
                  </span>
                  <span className="toggle-row-desc">
                    {settings.blindMouseLock
                      ? "Clicks anywhere trigger Got It / Skip"
                      : "Only buttons and keyboard trigger actions"}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.blindMouseLock}
                  className={`switch ${settings.blindMouseLock ? "is-on" : ""}`}
                />
              </div>

              <div
                className="toggle-row"
                onClick={() =>
                  onUpdateSettings({ soundEnabled: !settings.soundEnabled })
                }
              >
                <div>
                  <span className="toggle-row-title">Audio Chimes</span>
                  <span className="toggle-row-desc">
                    Play distinct chimes for Got It, Skip, and countdown
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.soundEnabled}
                  className={`switch ${settings.soundEnabled ? "is-on" : ""}`}
                />
              </div>

              <div
                className="toggle-row"
                onClick={() => onUpdateSettings({ showHints: !settings.showHints })}
              >
                <div>
                  <span className="toggle-row-title">Singer Melody Hints</span>
                  <span className="toggle-row-desc">
                    Show chorus cue underneath artist
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.showHints}
                  className={`switch ${settings.showHints ? "is-on" : ""}`}
                />
              </div>
            </div>

            <div className="pause-actions">
              <button
                id="resume-round-btn"
                type="button"
                className="btn btn-cobalt btn-lg"
                onClick={() => {
                  cardShownAtRef.current = performance.now();
                  setPaused(false);
                }}
              >
                <Play size={18} fill="currentColor" />
                Resume Round (Esc)
              </button>
              <button
                id="end-round-early-btn"
                type="button"
                className="btn btn-secondary"
                onClick={() => finishRound(false)}
              >
                Finish Round &amp; View Recap
              </button>
              <button
                id="abort-to-lobby-btn"
                type="button"
                className="btn btn-ghost"
                onClick={onAbortToLobby}
              >
                Exit to Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
