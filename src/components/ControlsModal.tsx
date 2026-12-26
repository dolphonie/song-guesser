import { Keyboard, Mouse, ShieldCheck, Volume2, X } from "lucide-react";

interface ControlsModalProps {
  onClose: () => void;
}

export function ControlsModal({ onClose }: ControlsModalProps) {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet">
        <div className="modal-header">
          <h2 id="guide-modal-title" style={{ fontSize: "1.5rem", fontWeight: 800 }}>
            How to Play &amp; Blind Controls
          </h2>
          <button
            id="close-guide-modal"
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close guide"
          >
            <X size={18} />
          </button>
        </div>

        <div className="guide-step-list">
          <div className="guide-step">
            <span className="guide-step-num">1</span>
            <div>
              <strong>One player faces away</strong> with a wireless mouse, wireless
              keyboard, or Bluetooth clicker. Everyone else faces the screen.
            </div>
          </div>
          <div className="guide-step">
            <span className="guide-step-num">2</span>
            <div>
              <strong>Sing the song on screen!</strong> The singers hum, sing, or act
              out the track (no saying the song title or artist name!). Toggle{" "}
              <em>Singer Melody Hints</em> if your crew wants a quick lyric cue.
            </div>
          </div>
          <div className="guide-step">
            <span className="guide-step-num">3</span>
            <div>
              <strong>Click blind with instant audio feedback:</strong> Left-click
              plays a bright ascending chime (<strong>+1 Got It!</strong>);
              Right-click plays a soft low double-tap (<strong>Skip</strong>). A
              280ms cooldown stops accidental double-clicks.
            </div>
          </div>
        </div>

        <div>
          <span className="field-label">
            <Mouse size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
            Wireless Mouse &amp; Keyboard Shortcuts
          </span>
          <div className="shortcut-table">
            <div className="shortcut-item">
              <span style={{ color: "var(--emerald-hover)" }}>Got It (+1)</span>
              <span className="shortcut-keys">
                <span className="kbd">Left Click</span>
                <span className="kbd">Space</span>
                <span className="kbd">→</span>
              </span>
            </div>
            <div className="shortcut-item">
              <span style={{ color: "var(--coral-hover)" }}>Skip Song</span>
              <span className="shortcut-keys">
                <span className="kbd">Right Click</span>
                <span className="kbd">⌫</span>
                <span className="kbd">←</span>
              </span>
            </div>
            <div className="shortcut-item">
              <span>Undo Last Card</span>
              <span className="shortcut-keys">
                <span className="kbd">Z</span>
                <span className="kbd">Mid Click</span>
              </span>
            </div>
            <div className="shortcut-item">
              <span>Pause &amp; Hide Card</span>
              <span className="shortcut-keys">
                <span className="kbd">Esc</span>
                <span className="kbd">P</span>
              </span>
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            fontSize: "0.84rem",
            color: "var(--ink-secondary)",
          }}
        >
          <p>
            <ShieldCheck size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            <strong>Blind Mouse Safe-Lock:</strong> Quick clicks anywhere always trigger
            Got It / Skip. Press <span className="kbd">Esc</span> or press-and-hold the
            Pause pill to pause.
          </p>
          <p>
            <Keyboard size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            <strong>Presenter clickers:</strong> <span className="kbd">PgDn</span> = Got
            It · <span className="kbd">PgUp</span> = Skip.
          </p>
          <p>
            <Volume2 size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            <strong>Misclick or buzzer-beater?</strong> Toggle any song on the Recap
            screen to adjust the score.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onClose}>
          Got It — Back to Game
        </button>
      </div>
    </div>
  );
}
