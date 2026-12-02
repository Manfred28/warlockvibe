import { SoundCue } from './types';

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayed: Partial<Record<SoundCue, number>> = {};

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public play(cue: SoundCue): void {
    if (this.muted) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    const minGap = cue === 'lavaTick' ? 220 : cue === 'orb' ? 40 : 35;
    if (this.lastPlayed[cue] && nowMs - (this.lastPlayed[cue] ?? 0) < minGap) {
      return;
    }
    this.lastPlayed[cue] = nowMs;

    const ctx = this.ctx;
    const t = ctx.currentTime;

    switch (cue) {
      case 'fireball':
        this.playNoiseBurst(ctx, t, 0.16, 680, 180, 0.14);
        this.playTone(ctx, t, 'sawtooth', 190, 95, 0.14, 0.08);
        break;

      case 'hit':
        this.playTone(ctx, t, 'triangle', 150, 42, 0.18, 0.24);
        this.playNoiseBurst(ctx, t, 0.12, 950, 220, 0.16);
        break;

      case 'clash':
        this.playTone(ctx, t, 'square', 520, 160, 0.13, 0.12);
        this.playNoiseBurst(ctx, t, 0.15, 2200, 450, 0.18);
        break;

      case 'shield':
        this.playTone(ctx, t, 'sine', 540, 880, 0.14, 0.11);
        this.playTone(ctx, t + 0.03, 'triangle', 810, 1180, 0.14, 0.07);
        break;

      case 'reflect':
        this.playTone(ctx, t, 'triangle', 740, 1320, 0.18, 0.18);
        this.playTone(ctx, t + 0.02, 'sine', 1110, 1660, 0.16, 0.12);
        break;

      case 'superReflect':
        this.playTone(ctx, t, 'sawtooth', 620, 1480, 0.24, 0.15);
        this.playTone(ctx, t + 0.02, 'sine', 930, 1980, 0.26, 0.16);
        this.playTone(ctx, t + 0.05, 'triangle', 1480, 2400, 0.22, 0.12);
        this.playNoiseBurst(ctx, t, 0.12, 3200, 900, 0.12);
        break;

      case 'dash':
        this.playNoiseBurst(ctx, t, 0.14, 1400, 320, 0.15);
        this.playTone(ctx, t, 'sine', 260, 480, 0.11, 0.08);
        break;

      case 'lavaTick':
        this.playNoiseBurst(ctx, t, 0.09, 1800, 700, 0.07);
        break;

      case 'death':
        this.playTone(ctx, t, 'sawtooth', 240, 52, 0.42, 0.2);
        this.playNoiseBurst(ctx, t, 0.34, 900, 140, 0.2);
        break;

      case 'revive':
        this.playTone(ctx, t, 'sine', 440, 880, 0.28, 0.14);
        this.playTone(ctx, t + 0.08, 'triangle', 660, 1320, 0.28, 0.12);
        break;

      case 'orb':
        this.playTone(ctx, t, 'sine', 580, 920, 0.09, 0.11);
        break;

      case 'goldenOrb':
        this.playTone(ctx, t, 'triangle', 660, 1046, 0.14, 0.15);
        this.playTone(ctx, t + 0.07, 'sine', 988, 1568, 0.18, 0.14);
        break;

      case 'bump':
        this.playTone(ctx, t, 'triangle', 220, 90, 0.12, 0.16);
        break;

      case 'buy':
        this.playTone(ctx, t, 'sine', 880, 1174, 0.1, 0.11);
        this.playTone(ctx, t + 0.07, 'sine', 1174, 1568, 0.12, 0.11);
        break;

      case 'roundWin':
        this.playTone(ctx, t, 'triangle', 392, 392, 0.16, 0.12);
        this.playTone(ctx, t + 0.12, 'triangle', 494, 494, 0.16, 0.12);
        this.playTone(ctx, t + 0.24, 'triangle', 587, 784, 0.32, 0.14);
        break;

      case 'felhoundStart':
        this.playTone(ctx, t, 'sawtooth', 220, 330, 0.16, 0.12);
        this.playTone(ctx, t + 0.14, 'sawtooth', 294, 440, 0.22, 0.13);
        break;

      case 'felhoundWindup':
        this.playTone(ctx, t, 'sawtooth', 145, 250, 0.18, 0.11);
        this.playNoiseBurst(ctx, t, 0.14, 920, 480, 0.08);
        break;

      case 'felhoundBite':
        this.playNoiseBurst(ctx, t, 0.11, 2400, 380, 0.18);
        this.playTone(ctx, t, 'triangle', 310, 72, 0.13, 0.19);
        break;

      case 'meteor':
        this.playTone(ctx, t, 'sawtooth', 120, 34, 0.38, 0.26);
        this.playNoiseBurst(ctx, t, 0.32, 720, 110, 0.24);
        break;

      case 'blink':
        this.playTone(ctx, t, 'sine', 620, 1480, 0.11, 0.14);
        this.playTone(ctx, t + 0.04, 'triangle', 1240, 420, 0.12, 0.1);
        break;

      case 'iceBlock':
        this.playTone(ctx, t, 'triangle', 1120, 1760, 0.16, 0.14);
        this.playTone(ctx, t + 0.03, 'sine', 840, 1320, 0.22, 0.12);
        this.playNoiseBurst(ctx, t, 0.12, 3600, 1400, 0.09);
        break;

      case 'stealth':
        this.playNoiseBurst(ctx, t, 0.2, 1600, 420, 0.1);
        this.playTone(ctx, t, 'sine', 420, 210, 0.22, 0.09);
        break;

      case 'rootSnare':
        this.playTone(ctx, t, 'triangle', 260, 520, 0.15, 0.14);
        this.playTone(ctx, t + 0.05, 'sawtooth', 195, 130, 0.2, 0.11);
        break;

      case 'swap':
        this.playTone(ctx, t, 'sine', 420, 1380, 0.14, 0.15);
        this.playTone(ctx, t + 0.05, 'triangle', 1380, 520, 0.16, 0.13);
        break;

      case 'detonate':
        this.playTone(ctx, t, 'sawtooth', 185, 48, 0.24, 0.22);
        this.playNoiseBurst(ctx, t, 0.22, 1350, 210, 0.22);
        break;

      case 'cardPick':
        this.playTone(ctx, t, 'triangle', 523, 784, 0.12, 0.13);
        this.playTone(ctx, t + 0.06, 'sine', 784, 1174, 0.16, 0.12);
        break;

      case 'ricochet':
        this.playTone(ctx, t, 'triangle', 880, 1520, 0.09, 0.12);
        break;

      case 'frost':
        this.playTone(ctx, t, 'sine', 1320, 880, 0.14, 0.1);
        this.playNoiseBurst(ctx, t, 0.1, 4200, 1800, 0.08);
        break;
    }
  }

  private playTone(
    ctx: AudioContext,
    startTime: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainVal: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    gain.gain.setValueAtTime(gainVal, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    startFreq: number,
    endFreq: number,
    gainVal: number
  ): void {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }
}

export const sound = new SoundManager();
