/**
 * Procedural Web Audio soundscape for Project "47 Days".
 * Generates atmospheric desert wind, Tundra engine rumble, heartbeat/tinnitus
 * for HUD-less physiological feedback, and tactile one-shot cues without external assets.
 */
export class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private tinnitusOsc: OscillatorNode | null = null;
  private tinnitusGain: GainNode | null = null;
  private muted = false;
  private tinnitusEnabled = true;
  private initialized = false;

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.45;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Desert Wind (filtered white noise)
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.4;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.08;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noise.start();
    this.windFilter = windFilter;
    this.windGain = windGain;

    // 2. Toyota Tundra Engine Rumble (sawtooth + lowpass)
    const engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 46;

    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 140;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;

    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    this.engineOsc = engineOsc;
    this.engineGain = engineGain;

    // 3. Dehydration / Exhaustion Tinnitus Drone
    const tinOsc = ctx.createOscillator();
    tinOsc.type = 'sine';
    tinOsc.frequency.value = 2650;

    const tinGain = ctx.createGain();
    tinGain.gain.value = 0.0;
    tinOsc.connect(tinGain);
    tinGain.connect(master);
    tinOsc.start();
    this.tinnitusOsc = tinOsc;
    this.tinnitusGain = tinGain;

    this.initialized = true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setTinnitusEnabled(enabled: boolean): void {
    this.tinnitusEnabled = enabled;
    if (!enabled && this.tinnitusGain && this.ctx) {
      this.tinnitusGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  public isTinnitusEnabled(): boolean {
    return this.tinnitusEnabled;
  }

  public updateAmbience(params: {
    windLevel: number; // 0-1
    engineSpeed: number; // 0 (off) to 1 (180km/h)
    stressLevel: number; // 0-1 (tinnitus/dehydration)
    sandstormIntensity?: number; // 0-1 (howling ochre sandstorm surge)
  }): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const storm = Math.max(0, Math.min(1, params.sandstormIntensity ?? 0));

    if (this.windGain) {
      const targetWind = 0.03 + params.windLevel * 0.24 + storm * 0.34;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.2);
    }
    if (this.windFilter) {
      const targetFreq = 320 + params.windLevel * 120 + storm * 520;
      const targetQ = 1.4 - storm * 0.55;
      this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
      this.windFilter.Q.setTargetAtTime(Math.max(0.6, targetQ), now, 0.25);
    }
    if (this.engineGain && this.engineOsc) {
      this.engineGain.gain.setTargetAtTime(params.engineSpeed * 0.22, now, 0.15);
      this.engineOsc.frequency.setTargetAtTime(38 + params.engineSpeed * 52, now, 0.15);
    }
    if (this.tinnitusGain && this.tinnitusOsc) {
      const tin = this.tinnitusEnabled ? Math.max(0, params.stressLevel - 0.55) * 0.06 : 0;
      this.tinnitusGain.gain.setTargetAtTime(tin, now, 0.25);
    }
  }

  public playCue(type: 'thorn' | 'dig' | 'breath' | 'water' | 'alert' | 'coin'): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (type === 'thorn') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.18);
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    } else if (type === 'dig') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    } else if (type === 'breath') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.28);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    } else if (type === 'water') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.16);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else if (type === 'coin') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    } else {
      // alert
      osc.type = 'square';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.setValueAtTime(125, now + 0.12);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    }

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }
}
