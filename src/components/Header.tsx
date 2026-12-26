import { HelpCircle, Music, Users, Volume2, VolumeX, Zap } from "lucide-react";
import type { GameMode } from "../types/game";

interface HeaderProps {
  mode: GameMode;
  soundEnabled: boolean;
  onModeChange: (mode: GameMode) => void;
  onToggleSound: () => void;
  onOpenGuide: () => void;
  onBrandClick: () => void;
}

export function Header({
  mode,
  soundEnabled,
  onModeChange,
  onToggleSound,
  onOpenGuide,
  onBrandClick,
}: HeaderProps) {
  return (
    <header className="studio-header">
      <div className="container studio-header-inner">
        <button
          id="brand-home-btn"
          type="button"
          className="brand-button"
          onClick={onBrandClick}
          aria-label="Song Guesser Home"
        >
          <span className="brand-mark" aria-hidden="true">
            <span className="brand-mark-back" />
            <span className="brand-mark-front">
              <Music size={19} strokeWidth={2.5} />
            </span>
          </span>
          <span>
            <span className="brand-title">Song Guesser</span>
            <span className="brand-sub">Studio Party Deck</span>
          </span>
        </button>

        <div className="header-controls">
          <div className="segmented" role="group" aria-label="Game mode">
            <button
              id="mode-quick-btn"
              type="button"
              className={`segmented-btn ${mode === "quick" ? "is-active" : ""}`}
              onClick={() => onModeChange("quick")}
              aria-pressed={mode === "quick"}
            >
              <Zap size={15} />
              Quick Play
            </button>
            <button
              id="mode-teams-btn"
              type="button"
              className={`segmented-btn ${mode === "teams" ? "is-active" : ""}`}
              onClick={() => onModeChange("teams")}
              aria-pressed={mode === "teams"}
            >
              <Users size={15} />
              Players / Teams
            </button>
          </div>

          <button
            id="header-sound-toggle"
            type="button"
            className="btn-icon"
            onClick={onToggleSound}
            title={soundEnabled ? "Mute audio chimes" : "Enable audio chimes"}
            aria-label={soundEnabled ? "Mute audio chimes" : "Enable audio chimes"}
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>

          <button
            id="header-guide-btn"
            type="button"
            className="btn btn-secondary"
            style={{ padding: "8px 14px", fontSize: "0.86rem", borderRadius: "999px" }}
            onClick={onOpenGuide}
          >
            <HelpCircle size={16} />
            Controls
          </button>
        </div>
      </div>
    </header>
  );
}
