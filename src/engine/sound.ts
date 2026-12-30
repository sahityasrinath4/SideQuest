// Lightweight Web Audio API synthesized sound effects — zero external assets

class SoundEffects {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'triangle', vol = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
    gain.gain.setValueAtTime(vol, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + dur);
  }

  public tap() {
    this.tone(520, 0.08, 'sine', 0.07);
  }

  public success() {
    this.tone(523.25, 0.12, 'triangle', 0.09, 0);
    this.tone(659.25, 0.14, 'triangle', 0.09, 0.09);
    this.tone(783.99, 0.22, 'triangle', 0.1, 0.18);
  }

  public error() {
    this.tone(240, 0.16, 'sawtooth', 0.06, 0);
    this.tone(180, 0.22, 'sawtooth', 0.06, 0.1);
  }

  public twist() {
    this.tone(330, 0.14, 'square', 0.06, 0);
    this.tone(466, 0.16, 'square', 0.06, 0.1);
    this.tone(622, 0.3, 'triangle', 0.09, 0.2);
  }

  public tick() {
    this.tone(880, 0.04, 'sine', 0.04);
  }

  public fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.28, 'triangle', 0.09, i * 0.11));
  }
}

export const sound = new SoundEffects();
