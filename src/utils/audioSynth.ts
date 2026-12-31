/**
 * Lightweight offline Web Audio ambient lecture tone & narration cadence synthesizer.
 * Plays gentle soft harmonic pulses while a lecture is active so users hear immediate
 * audio feedback and notice instant silence the moment attention-based auto-pause triggers.
 */

class LectureAudioSynth {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private active = false;
  private muted = false;
  private volume = 0.25;

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(muted ? 0 : this.volume * 0.08, this.ctx.currentTime, 0.08);
    }
  }

  public setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.gainNode && this.ctx && !this.muted && this.active) {
      this.gainNode.gain.setTargetAtTime(this.volume * 0.08, this.ctx.currentTime, 0.08);
    }
  }

  public start() {
    if (this.active) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
      this.gainNode.connect(this.ctx.destination);

      this.oscPrimary = this.ctx.createOscillator();
      this.oscPrimary.type = 'sine';
      this.oscPrimary.frequency.setValueAtTime(196, this.ctx.currentTime);

      this.oscHarmonic = this.ctx.createOscillator();
      this.oscHarmonic.type = 'triangle';
      this.oscHarmonic.frequency.setValueAtTime(293.66, this.ctx.currentTime);

      const harmGain = this.ctx.createGain();
      harmGain.gain.setValueAtTime(0.25, this.ctx.currentTime);

      this.lfo = this.ctx.createOscillator();
      this.lfo.frequency.setValueAtTime(1.6, this.ctx.currentTime);
      this.lfoGain = this.ctx.createGain();
      this.lfoGain.gain.setValueAtTime(0.025, this.ctx.currentTime);

      this.oscPrimary.connect(this.gainNode);
      this.oscHarmonic.connect(harmGain);
      harmGain.connect(this.gainNode);
      this.lfo.connect(this.lfoGain);
      this.lfoGain.connect(this.gainNode.gain);

      this.oscPrimary.start();
      this.oscHarmonic.start();
      this.lfo.start();
      this.active = true;

      this.gainNode.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.08, this.ctx.currentTime, 0.12);
    } catch {
      // Gracefully ignore audio autoplay restrictions in headless browsers
    }
  }

  public stop() {
    if (!this.active) return;
    try {
      if (this.gainNode && this.ctx) {
        this.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      const stopAt = this.ctx ? this.ctx.currentTime + 0.09 : 0;
      this.oscPrimary?.stop(stopAt);
      this.oscHarmonic?.stop(stopAt);
      this.lfo?.stop(stopAt);
    } catch {
      // Ignore already stopped oscillators
    }
    this.oscPrimary = null;
    this.oscHarmonic = null;
    this.lfo = null;
    this.lfoGain = null;
    this.gainNode = null;
    this.active = false;
  }
}

export const lectureAudioSynth = new LectureAudioSynth();
