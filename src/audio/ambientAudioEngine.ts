import type { TransportProtocol } from '../sim/protocolFilter';

export type SoundSceneMode = 'scopes' | 'globe' | 'architecture';

/**
 * Pure Web Audio API procedural sound engine (zero external audio files).
 * Synthesizes:
 *  - Soft, warm data-center / network ambient hum (filtered dual-harmonic drone + subtle air whisper)
 *  - Crisp, subtle, rate-limited 'clicks' & 'pings' when packets pass through network junctions
 * Safe in headless browsers and Safari/Chrome autoplay policies (never throws).
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private humFilter: BiquadFilterNode | null = null;
  private isMuted = false;
  private isInitialized = false;
  private currentMode: SoundSceneMode = 'scopes';
  private isPlaying = true;
  private lastPingMs = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (!this.isInitialized && this.ctx) {
      this.setupAmbientGraph(this.ctx);
      this.isInitialized = true;
    }

    return this.ctx;
  }

  private setupAmbientGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = this.isMuted ? 0 : 0.65;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Soft warm data-center server-room low-frequency hum
    const humGain = ctx.createGain();
    humGain.gain.value = 0.0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 185;
    filter.Q.value = 0.85;

    const oscFundamental = ctx.createOscillator();
    oscFundamental.type = 'sine';
    oscFundamental.frequency.value = 55; // Warm A1 sub-hum

    const oscHarmonic = ctx.createOscillator();
    oscHarmonic.type = 'triangle';
    oscHarmonic.frequency.value = 110; // Soft server rack harmonic
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.22;

    const oscAir = ctx.createOscillator();
    oscAir.type = 'sine';
    oscAir.frequency.value = 164.8; // Subtle 5th shimmer
    const airGain = ctx.createGain();
    airGain.gain.value = 0.08;

    // Subtle filtered cooling-fan airflow noise buffer (2s looping)
    const sampleRate = ctx.sampleRate || 44100;
    const bufferLen = sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferLen, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferLen; i++) {
      const white = Math.random() * 2 - 1;
      // Soft brownian/pinkish air noise
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 2.2;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 260;
    noiseFilter.Q.value = 0.7;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.26;

    oscFundamental.connect(filter);
    oscHarmonic.connect(harmGain);
    harmGain.connect(filter);
    oscAir.connect(airGain);
    airGain.connect(filter);
    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(filter);

    filter.connect(humGain);
    humGain.connect(master);

    oscFundamental.start();
    oscHarmonic.start();
    oscAir.start();
    noiseSrc.start();

    this.humGain = humGain;
    this.humFilter = filter;
    this.updateAmbientTone();
  }

  private updateAmbientTone(): void {
    if (!this.ctx || !this.humGain || !this.humFilter) return;
    const now = this.ctx.currentTime;
    const active = !this.isMuted && this.isPlaying;

    // Slightly warmer/fuller data-center hum in Architecture mode, gentle orbital hum in Globe mode
    const targetGain = !active
      ? 0.0001
      : this.currentMode === 'architecture'
      ? 0.075
      : this.currentMode === 'globe'
      ? 0.05
      : 0.058;
    const targetFreq =
      this.currentMode === 'architecture'
        ? 210
        : this.currentMode === 'globe'
        ? 155
        : 185;

    try {
      this.humGain.gain.cancelScheduledValues(now);
      this.humGain.gain.setTargetAtTime(targetGain, now, 0.22);
      this.humFilter.frequency.cancelScheduledValues(now);
      this.humFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
    } catch {
      // Ignore if AudioContext is closed
    }
  }

  /** Call from a user gesture (click / keydown) so browsers unlock AudioContext cleanly. */
  public unlock(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.updateAmbientTone();
  }

  public setMuted(muted: boolean, fromUserGesture = false): void {
    this.isMuted = muted;
    if (!muted && fromUserGesture) {
      this.unlock();
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(muted ? 0.0 : 0.65, now, 0.08);
      } catch {
        // Ignore
      }
    }
    this.updateAmbientTone();
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setSceneState(mode: SoundSceneMode, isPlaying: boolean): void {
    this.currentMode = mode;
    this.isPlaying = isPlaying;
    this.updateAmbientTone();
  }

  /**
   * Plays a subtle, rate-limited tactile 'click' or soft harmonic 'ping' when a
   * simulated packet passes through a network junction (router, IXP, DNS, Data Center).
   */
  public playJunctionPing(protocol: TransportProtocol, isFailover = false): void {
    if (this.isMuted || !this.isPlaying) return;
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    // Rate-limit to keep soundscape soothing and crisp even at 3x simulation speed
    if (nowMs - this.lastPingMs < 135) return;
    this.lastPingMs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    try {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();

      // Subtle pitch variation so consecutive junctions feel alive and organic
      const jitter = 0.96 + Math.random() * 0.08;

      if (isFailover) {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(330 * jitter, now + 0.085);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.055, now + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      } else if (protocol === 'ICMP') {
        // Clean radar sonar echo ping
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1380 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(1240 * jitter, now + 0.075);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.048, now + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.082);
      } else if (protocol === 'UDP') {
        // Crisp short micro-click / pluck
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1080 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(640 * jitter, now + 0.032);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.045, now + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      } else {
        // TCP: soft glassy optical switch ping
        osc.type = 'sine';
        osc.frequency.setValueAtTime(760 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(880 * jitter, now + 0.048);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.042, now + 0.005);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      }

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.11);
    } catch {
      // Ignore transient Web Audio scheduling errors
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();
