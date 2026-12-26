/**
 * Zero-dependency Web Audio API chime synthesizer for blind-player feedback.
 * Designed so "Got It" (bright ascending chime) and "Skip" (soft low descending
 * wood-tone) are unmistakably distinct even in a loud room full of singers.
 */

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    options: {
      type?: OscillatorType;
      gain?: number;
      endFreq?: number;
    } = {}
  ): void {
    const { type = "triangle", gain = 0.24, endFreq } = options;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
    }

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gain, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  /** Bright, rising studio chime — unmistakable confirmation for "Got It!" */
  public playGotIt(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm rising E major sparkle (E5 -> G#5 -> B5 -> E6)
    const notes = [659.25, 830.61, 987.77, 1318.51];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      this.playTone(ctx, freq, t, 0.28, {
        type: "triangle",
        gain: idx === notes.length - 1 ? 0.28 : 0.2,
      });
      // Subtle bell overtone
      this.playTone(ctx, freq * 2, t, 0.14, {
        type: "sine",
        gain: 0.07,
      });
    });
  }

  /** Distinct low, soft descending double-tap — unmistakable confirmation for "Skip" */
  public playSkip(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 329.63, now, 0.13, {
      type: "sine",
      gain: 0.26,
      endFreq: 277.18,
    });
    this.playTone(ctx, 246.94, now + 0.09, 0.2, {
      type: "triangle",
      gain: 0.24,
      endFreq: 196.0,
    });
  }

  /** Playful rewind blip for Undo */
  public playUndo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 392.0, now, 0.11, { type: "sine", gain: 0.18 });
    this.playTone(ctx, 523.25, now + 0.075, 0.15, { type: "triangle", gain: 0.2 });
  }

  /** 3 - 2 - 1 - SING! countdown cue */
  public playCountdown(isGo: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (isGo) {
      this.playTone(ctx, 587.33, now, 0.35, { type: "triangle", gain: 0.25 });
      this.playTone(ctx, 880.0, now + 0.04, 0.42, { type: "triangle", gain: 0.28 });
      this.playTone(ctx, 1174.66, now + 0.08, 0.48, { type: "sine", gain: 0.18 });
    } else {
      this.playTone(ctx, 440.0, now, 0.14, { type: "triangle", gain: 0.22 });
    }
  }

  /** Subtle metronome pulse during final 10 seconds */
  public playTimerTick(urgent: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (urgent) {
      this.playTone(ctx, 880.0, now, 0.08, { type: "triangle", gain: 0.22 });
      this.playTone(ctx, 660.0, now + 0.07, 0.07, { type: "sine", gain: 0.12 });
    } else {
      this.playTone(ctx, 620.0, now, 0.06, { type: "sine", gain: 0.14 });
    }
  }

  /** Warm studio game-show finish chord when time hits 0:00 */
  public playTimeUp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Two crisp studio bells + warm finish chord
    this.playTone(ctx, 523.25, now, 0.2, { type: "sawtooth", gain: 0.12 });
    this.playTone(ctx, 392.0, now, 0.2, { type: "triangle", gain: 0.2 });
    this.playTone(ctx, 349.23, now + 0.22, 0.55, { type: "sawtooth", gain: 0.11 });
    this.playTone(ctx, 261.63, now + 0.22, 0.6, { type: "triangle", gain: 0.24 });
    this.playTone(ctx, 196.0, now + 0.22, 0.65, { type: "sine", gain: 0.2 });
  }
}

export const studioAudio = new StudioAudioEngine();
