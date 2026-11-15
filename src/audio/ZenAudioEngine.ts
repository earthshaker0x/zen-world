import { Season, SoundLayers, Weather } from '../types/zen';

/**
 * Real-time procedural Web Audio API soundscape & Zen instrument synthesizer.
 * Zero external audio assets required — all nature layers and instruments
 * are synthesized cleanly with smooth gain envelopes.
 */
export class ZenAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private streamGain: GainNode | null = null;
  private natureGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private instrumentsGain: GainNode | null = null;

  private droneOscs: OscillatorNode[] = [];
  private schedulerId: number | null = null;
  private rainRippleTimerId: number | null = null;
  private initialized = false;
  private muted = true;
  private currentSeason: Season = 'autumn';
  private currentWeather: Weather = 'clear';
  private lastWaterRaindropAt = 0;
  private layers: SoundLayers = {
    rain: 0.2,
    wind: 0.45,
    stream: 0.35,
    nature: 0.45,
    drone: 0.3,
    instruments: 0.85,
  };
  private lastRakeSoundAt = 0;

  public isRunning(): boolean {
    return this.initialized && !this.muted && this.ctx?.state === 'running';
  }

  public async start(season: Season, layers: SoundLayers): Promise<void> {
    this.currentSeason = season;
    this.layers = { ...layers };

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildGraph();
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    this.muted = false;
    this.applyVolumes();
    this.startBioScheduler();
  }

  public stop(): void {
    this.muted = true;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.15);
    }
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.rainRippleTimerId !== null) {
      window.clearInterval(this.rainRippleTimerId);
      this.rainRippleTimerId = null;
    }
  }

  public setSeason(season: Season): void {
    this.currentSeason = season;
  }

  public setWeather(weather: Weather): void {
    this.currentWeather = weather;
  }

  public updateLayers(layers: SoundLayers): void {
    this.layers = { ...layers };
    if (!this.muted) {
      this.applyVolumes();
    }
  }

  private createNoiseBuffer(durationSec = 4, type: 'pink' | 'brown'): AudioBuffer {
    const ctx = this.ctx!;
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      }
    } else {
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        data[i] *= 0.09;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  private buildGraph(): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.connect(ctx.destination);

    const pinkBuffer = this.createNoiseBuffer(5, 'pink');
    const brownBuffer = this.createNoiseBuffer(5, 'brown');

    // 1. Rain layer: filtered pink noise
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = pinkBuffer;
    rainSource.loop = true;
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 600;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 4600;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSource.connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSource.start();

    // 2. Pine Wind layer: slowly LFO-modulated bandpass brown/pink blend
    const windSource = ctx.createBufferSource();
    windSource.buffer = brownBuffer;
    windSource.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 1.9;

    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.09;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 160;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(this.windFilter.frequency);
    windLfo.start();

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSource.start();

    // 3. Mountain Stream layer: dual bandpass modulated pink noise
    const streamSource = ctx.createBufferSource();
    streamSource.buffer = pinkBuffer;
    streamSource.loop = true;
    const streamFilter = ctx.createBiquadFilter();
    streamFilter.type = 'bandpass';
    streamFilter.frequency.value = 1150;
    streamFilter.Q.value = 0.85;
    const streamLfo = ctx.createOscillator();
    streamLfo.frequency.value = 0.24;
    const streamLfoGain = ctx.createGain();
    streamLfoGain.gain.value = 220;
    streamLfo.connect(streamLfoGain);
    streamLfoGain.connect(streamFilter.frequency);
    streamLfo.start();

    this.streamGain = ctx.createGain();
    this.streamGain.gain.value = 0;
    streamSource.connect(streamFilter);
    streamFilter.connect(this.streamGain);
    this.streamGain.connect(this.masterGain);
    streamSource.start();

    // 4. Nature bio-acoustics bus (birdsong, cicadas, crickets, hearth)
    this.natureGain = ctx.createGain();
    this.natureGain.gain.value = 0;
    this.natureGain.connect(this.masterGain);

    // 5. Harmonic Zen Drone (D-A-E-F# warm pentatonic-inspired harmonic bed)
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0;
    const droneLp = ctx.createBiquadFilter();
    droneLp.type = 'lowpass';
    droneLp.frequency.value = 620;
    this.droneGain.connect(droneLp);
    droneLp.connect(this.masterGain);

    const droneFreqs = [110, 164.81, 220, 293.66]; // A2, E3, A3, D4
    droneFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.28 : 0.14;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.04 + idx * 0.017;
      const lfoAmp = ctx.createGain();
      lfoAmp.gain.value = 0.05;
      lfo.connect(lfoAmp);
      lfoAmp.connect(g.gain);
      lfo.start();

      osc.connect(g);
      g.connect(this.droneGain!);
      osc.start();
      this.droneOscs.push(osc);
    });

    // 6. Instruments bus
    this.instrumentsGain = ctx.createGain();
    this.instrumentsGain.gain.value = 0.85;
    this.instrumentsGain.connect(this.masterGain);

    this.initialized = true;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(0.85, now, 0.25);
    this.rainGain?.gain.setTargetAtTime(this.layers.rain * 0.34, now, 0.2);
    this.windGain?.gain.setTargetAtTime(this.layers.wind * 0.42, now, 0.2);
    if (this.windFilter) {
      this.windFilter.frequency.setTargetAtTime(
        220 + this.layers.wind * 260,
        now,
        0.3
      );
    }
    this.streamGain?.gain.setTargetAtTime(this.layers.stream * 0.24, now, 0.2);
    this.natureGain?.gain.setTargetAtTime(this.layers.nature * 0.5, now, 0.2);
    this.droneGain?.gain.setTargetAtTime(this.layers.drone * 0.28, now, 0.3);
    this.instrumentsGain?.gain.setTargetAtTime(
      this.layers.instruments,
      now,
      0.1
    );
  }

  private startBioScheduler(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
    }
    this.schedulerId = window.setInterval(() => {
      if (!this.isRunning() || this.layers.nature < 0.03) return;
      const roll = Math.random();

      if (this.currentSeason === 'spring') {
        if (roll < 0.55) this.triggerBirdChirp();
      } else if (this.currentSeason === 'summer') {
        if (roll < 0.5) this.triggerCicadaBurst();
        else if (roll < 0.72) this.triggerRainDroplet();
      } else if (this.currentSeason === 'autumn') {
        if (roll < 0.58) this.triggerCricketChirp();
        else if (roll < 0.75 && this.layers.wind > 0.35) this.playWindChime(0.45);
      } else if (this.currentSeason === 'winter') {
        if (roll < 0.65) this.triggerHearthCrackle();
      }

      if (this.layers.rain > 0.25 && Math.random() < this.layers.rain * 0.6) {
        this.triggerRainDroplet();
      }
    }, 1150);

    if (this.rainRippleTimerId !== null) {
      window.clearInterval(this.rainRippleTimerId);
    }
    this.rainRippleTimerId = window.setInterval(() => {
      if (!this.isRunning() || this.currentWeather !== 'rain') return;
      if (this.layers.rain < 0.08) return;
      if (Math.random() < 0.72) {
        this.synthesizeWaterRaindrop(0.28 + Math.random() * 0.28, false);
      }
    }, 260);
  }

  private triggerBirdChirp(): void {
    if (!this.ctx || !this.natureGain) return;
    const now = this.ctx.currentTime;
    const base = 1850 + Math.random() * 1100;
    const notes = Math.random() > 0.4 ? [0, 220, 410] : [0, -180];

    notes.forEach((offset, i) => {
      const t = now + i * 0.11;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base + offset, t);
      osc.frequency.exponentialRampToValueAtTime(base + offset + 260, t + 0.06);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.natureGain!);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  private triggerCicadaBurst(): void {
    if (!this.ctx || !this.natureGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(4200 + Math.random() * 400, now);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(22 + Math.random() * 8, now);
    lfoGain.gain.setValueAtTime(0.018, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.25);
    gain.gain.linearRampToValueAtTime(0.02, now + 0.85);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.connect(gain);
    gain.connect(this.natureGain);

    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 1.3);
    osc.stop(now + 1.3);
  }

  private triggerCricketChirp(): void {
    if (!this.ctx || !this.natureGain) return;
    const now = this.ctx.currentTime;
    const pulses = 3 + Math.floor(Math.random() * 2);
    const freq = 3500 + Math.random() * 350;

    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.032, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
      osc.connect(gain);
      gain.connect(this.natureGain);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  private triggerHearthCrackle(): void {
    if (!this.ctx || !this.natureGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(140 + Math.random() * 260, now);
    filter.type = 'bandpass';
    filter.frequency.value = 1400 + Math.random() * 1400;
    filter.Q.value = 4;

    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.natureGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  private triggerRainDroplet(): void {
    if (!this.ctx || !this.rainGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const startFreq = 900 + Math.random() * 1200;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.45, now + 0.05);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(gain);
    gain.connect(this.rainGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  // ---- Interactive Instruments (playable even if ambient layers are quiet) ----
  private async ensureContextReady(): Promise<boolean> {
    if (!this.ctx) {
      await this.start(this.currentSeason, this.layers);
    } else if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return Boolean(this.ctx && this.instrumentsGain);
  }

  /**
   * Hollow wooden fish (木鱼 / Moktak) synthesis
   */
  public async playWoodenFish(intensity = 1): Promise<void> {
    if (!(await this.ensureContextReady()) || !this.ctx || !this.instrumentsGain)
      return;
    const now = this.ctx.currentTime;
    const pitchJitter = 1 + (Math.random() - 0.5) * 0.025;

    // Resonant hollow body
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(640 * pitchJitter, now);
    osc1.frequency.exponentialRampToValueAtTime(495 * pitchJitter, now + 0.045);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1180 * pitchJitter, now);
    osc2.frequency.exponentialRampToValueAtTime(920 * pitchJitter, now + 0.025);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(680, now);
    filter.Q.setValueAtTime(2.6, now);

    const amp = 0.42 * intensity;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.instrumentsGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.26);
    osc2.stop(now + 0.26);
  }

  /**
   * Bronze Singing Bowl (青铜颂钵) with beating harmonic partials
   */
  public async playSingingBowl(fundamental = 264): Promise<void> {
    if (!(await this.ensureContextReady()) || !this.ctx || !this.instrumentsGain)
      return;
    const now = this.ctx.currentTime;
    const partials = [
      { ratio: 1, amp: 0.28, decay: 5.8 },
      { ratio: 1.0035, amp: 0.18, decay: 5.5 }, // subtle beating
      { ratio: 2.756, amp: 0.14, decay: 4.1 },
      { ratio: 5.404, amp: 0.07, decay: 2.8 },
    ];

    partials.forEach((p) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fundamental * p.ratio, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(this.instrumentsGain!);
      osc.start(now);
      osc.stop(now + p.decay + 0.1);
    });
  }

  /**
   * Deep Temple Bell (晨钟暮鼓)
   */
  public async playTempleBell(): Promise<void> {
    if (!(await this.ensureContextReady()) || !this.ctx || !this.instrumentsGain)
      return;
    const now = this.ctx.currentTime;
    const partials = [
      { freq: 132, amp: 0.35, decay: 7.5 },
      { freq: 198, amp: 0.2, decay: 6.2 },
      { freq: 266, amp: 0.18, decay: 5.4 },
      { freq: 394, amp: 0.1, decay: 4.0 },
      { freq: 528, amp: 0.06, decay: 3.1 },
    ];

    partials.forEach((p) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(this.instrumentsGain!);
      osc.start(now);
      osc.stop(now + p.decay + 0.1);
    });
  }

  /**
   * Eave Wind Chime (檐下风铃) in Chinese pentatonic scale
   */
  public async playWindChime(volumeScale = 1): Promise<void> {
    if (!(await this.ensureContextReady()) || !this.ctx || !this.instrumentsGain)
      return;
    const now = this.ctx.currentTime;
    const pentatonic = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const count = 2 + Math.floor(Math.random() * 2);

    for (let i = 0; i < count; i++) {
      const t = now + i * (0.09 + Math.random() * 0.08);
      const freq = pentatonic[Math.floor(Math.random() * pentatonic.length)];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11 * volumeScale, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      osc.connect(g);
      g.connect(this.instrumentsGain);
      osc.start(t);
      osc.stop(t + 1.9);
    }
  }

  /**
   * Pond water droplet ripple sound
   */
  public async playWaterDrop(): Promise<void> {
    if (!(await this.ensureContextReady()) || !this.ctx || !this.instrumentsGain)
      return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const base = 420 + Math.random() * 180;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.9, now + 0.08);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g);
    g.connect(this.instrumentsGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private synthesizeWaterRaindrop(intensity = 0.6, useInstrumentsBus = true): void {
    if (!this.ctx) return;
    const dest = useInstrumentsBus ? this.instrumentsGain : this.rainGain || this.instrumentsGain;
    if (!dest) return;

    const now = this.ctx.currentTime;
    // 1. Resonant water cavity bubble ("plip")
    const osc = this.ctx.createOscillator();
    const bubbleGain = this.ctx.createGain();
    const baseFreq = 520 + Math.random() * 780;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.85 + Math.random() * 0.45), now + 0.065);

    const amp = Math.min(1.0, Math.max(0.12, intensity)) * 0.11;
    bubbleGain.gain.setValueAtTime(0.0001, now);
    bubbleGain.gain.linearRampToValueAtTime(amp, now + 0.006);
    bubbleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

    osc.connect(bubbleGain);
    bubbleGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.11);

    // 2. Micro splash noise transient on water surface
    const splashLen = Math.floor(this.ctx.sampleRate * 0.028);
    const splashBuf = this.ctx.createBuffer(1, splashLen, this.ctx.sampleRate);
    const ch = splashBuf.getChannelData(0);
    for (let i = 0; i < splashLen; i++) {
      const env = 1 - i / splashLen;
      ch[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
    const splashSrc = this.ctx.createBufferSource();
    splashSrc.buffer = splashBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400 + Math.random() * 1600;
    bp.Q.value = 2.2;
    const splashGain = this.ctx.createGain();
    splashGain.gain.setValueAtTime(amp * 0.55, now);
    splashGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    splashSrc.connect(bp);
    bp.connect(splashGain);
    splashGain.connect(dest);
    splashSrc.start(now);
  }

  /**
   * Interactive raindrop-hitting-water surface ripple & splash feedback
   */
  public async playWaterSurfaceRaindrop(intensity = 0.75): Promise<void> {
    const ts = performance.now();
    if (ts - this.lastWaterRaindropAt < 75) return;
    this.lastWaterRaindropAt = ts;

    if (!(await this.ensureContextReady())) return;
    this.synthesizeWaterRaindrop(intensity, true);
  }

  /**
   * Subtle gravel/stone footstep while strolling
   */
  public playFootstep(): void {
    if (!this.isRunning() || !this.ctx || !this.instrumentsGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95 + Math.random() * 30, now);
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.instrumentsGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * Soft sand raking texture when dragging rake in Zen Garden
   */
  public playSandRake(speed: number): void {
    if (!this.isRunning() || !this.ctx || !this.instrumentsGain) return;
    const ts = performance.now();
    if (ts - this.lastRakeSoundAt < 75) return;
    this.lastRakeSoundAt = ts;

    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.35;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1700 + Math.min(speed * 15, 1100);
    filter.Q.value = 1.6;

    const g = this.ctx.createGain();
    const level = Math.min(0.11, 0.03 + speed * 0.003);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(level, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.instrumentsGain);
    src.start(now);
  }
}

export const zenAudio = new ZenAudioEngine();
