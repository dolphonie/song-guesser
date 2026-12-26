import {
  ArrowLeft,
  Check,
  EyeOff,
  FastForward,
  Mouse,
  Play,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { studioAudio } from "../lib/audio";
import { formatTime } from "../lib/deck";
import type { GameSettings, Team } from "../types/game";

interface ReadyScreenProps {
  deckLabel: string;
  deckRemaining: number;
  settings: GameSettings;
  activeTeam?: Team;
  onBack: () => void;
  onCountdownFinish: () => void;
}

export function ReadyScreen({
  deckLabel,
  deckRemaining,
  settings,
  activeTeam,
  onBack,
  onCountdownFinish,
}: ReadyScreenProps) {
  const [countdown, setCountdown] = useState<number | "SING!" | null>(null);
  const [testFlash, setTestFlash] = useState<"idle" | "got" | "skip">("idle");
  const [testMessage, setTestMessage] = useState(
    "Left-click / Space or Right-click / Backspace to hear chimes"
  );
  const flashTimer = useRef<number | null>(null);

  const runTest = (action: "got" | "skip") => {
    if (countdown !== null) return;
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);

    if (action === "got") {
      studioAudio.playGotIt();
      setTestFlash("got");
      setTestMessage("Got It! (+1) chime verified");
    } else {
      studioAudio.playSkip();
      setTestFlash("skip");
      setTestMessage("Skip sound verified");
    }

    flashTimer.current = window.setTimeout(() => {
      setTestFlash("idle");
    }, 650);
  };

  const beginCountdown = () => {
    if (countdown !== null) return;
    setCountdown(3);
    studioAudio.playCountdown(false);
  };

  useEffect(() => {
    if (countdown === null) return;

    if (typeof countdown === "number") {
      const id = window.setTimeout(() => {
        if (countdown > 1) {
          setCountdown(countdown - 1);
          studioAudio.playCountdown(false);
        } else {
          setCountdown("SING!");
          studioAudio.playCountdown(true);
        }
      }, 650);
      return () => window.clearTimeout(id);
    }

    const doneId = window.setTimeout(() => {
      onCountdownFinish();
    }, 520);
    return () => window.clearTimeout(doneId);
  }, [countdown, onCountdownFinish]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (countdown !== null) return;
      if (e.code === "Escape") {
        onBack();
        return;
      }
      if (e.code === "Enter") {
        e.preventDefault();
        beginCountdown();
        return;
      }
      if (e.code === "Space" || e.code === "ArrowRight") {
        e.preventDefault();
        runTest("got");
      } else if (e.code === "Backspace" || e.code === "ArrowLeft") {
        e.preventDefault();
        runTest("skip");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [countdown, onBack]);

  return (
    <main className="ready-stage">
      <button
        id="ready-back-btn"
        type="button"
        className="btn btn-secondary ready-back-btn"
        onClick={onBack}
      >
        <ArrowLeft size={16} />
        Back to Lobby
      </button>

      <section className="ready-card" aria-label="Pre-round handoff">
        <div className="ready-eyebrow">
          <EyeOff size={15} />
          {activeTeam ? `${activeTeam.name}'s Turn` : "Round Handoff"} ·{" "}
          {formatTime(settings.durationSeconds)}
        </div>

        <h1 className="ready-title">Guesser, look away!</h1>
        <p className="ready-subtitle">
          Hand the wireless mouse or keyboard to the guesser. Everyone else gets ready
          to sing songs from <strong>{deckLabel}</strong> ({deckRemaining} cards in
          stack).
        </p>

        <div className="controls-showcase">
          <div
            className={`control-tile is-got ${testFlash === "got" ? "is-pulsing" : ""}`}
          >
            <div className="control-tile-action">
              <Check size={24} strokeWidth={3} />
              Got It! (+1)
            </div>
            <div className="control-tile-keys">
              <span className="kbd">Left Click</span>
              <span>or</span>
              <span className="kbd">Space</span>
              <span className="kbd">→</span>
              <span className="kbd">PgDn</span>
            </div>
          </div>

          <div
            className={`control-tile is-skip ${testFlash === "skip" ? "is-pulsing" : ""}`}
          >
            <div className="control-tile-action">
              <FastForward size={24} strokeWidth={2.6} />
              Skip Song
            </div>
            <div className="control-tile-keys">
              <span className="kbd">Right Click</span>
              <span>or</span>
              <span className="kbd">Backspace</span>
              <span className="kbd">←</span>
              <span className="kbd">PgUp</span>
            </div>
          </div>
        </div>

        <div
          id="ready-test-zone"
          className={`ready-test-zone ${
            testFlash === "got"
              ? "flash-got"
              : testFlash === "skip"
                ? "flash-skip"
                : ""
          }`}
          onMouseDown={(e) => {
            if (e.button === 0) runTest("got");
            if (e.button === 2) runTest("skip");
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span className="ready-test-label">
            <Mouse size={17} />
            <Volume2 size={17} />
            Blind Guesser Check (click here)
          </span>
          <span className="ready-test-result">{testMessage}</span>
        </div>

        <div className="ready-cta-row">
          <button
            id="deal-cards-btn"
            type="button"
            className="btn btn-cobalt btn-lg"
            onClick={beginCountdown}
            style={{ minWidth: 260 }}
          >
            <Play size={20} fill="currentColor" />
            Deal First Song (3-2-1)
          </button>
        </div>

        <p className="helper-note" style={{ marginTop: 14 }}>
          Singers can press <span className="kbd">Enter</span> once the guesser has
          turned around.
        </p>
      </section>

      {countdown !== null && (
        <div className="countdown-overlay" role="status" aria-live="assertive">
          <div
            key={String(countdown)}
            className={`countdown-number ${countdown === "SING!" ? "is-go" : ""}`}
          >
            {countdown}
          </div>
          <div className="countdown-caption">
            {countdown === "SING!"
              ? "Belt it out!"
              : "Eyes on the screen — guesser hands on mouse"}
          </div>
        </div>
      )}
    </main>
  );
}
