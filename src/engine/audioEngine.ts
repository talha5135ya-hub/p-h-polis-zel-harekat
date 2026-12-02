class TacticalAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.7;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 1.5, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
  }

  public playGunshot(weaponId: string, suppressed: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.volume <= 0.01) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(this.volume * (suppressed ? 0.32 : 0.72), now);
    master.connect(ctx.destination);

    // 1. Transient Crack (Noise burst)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = suppressed ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      suppressed ? 1600 : weaponId === 'm870' ? 1900 : 3200,
      now
    );
    filter.frequency.exponentialRampToValueAtTime(suppressed ? 400 : 280, now + (suppressed ? 0.09 : 0.24));

    const nGain = ctx.createGain();
    const duration = suppressed ? 0.11 : weaponId === 'm870' ? 0.36 : 0.22;
    nGain.gain.setValueAtTime(1.0, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(master);
    noise.start(now);
    noise.stop(now + duration);

    // 2. Low-end chest thump (Oscillator punch)
    const osc = ctx.createOscillator();
    osc.type = suppressed ? 'triangle' : 'sawtooth';
    const startFreq = weaponId === 'm870' ? 130 : weaponId === 'mp5' ? 175 : 155;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.11);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(suppressed ? 0.35 : 0.85, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(oGain);
    oGain.connect(master);
    osc.start(now);
    osc.stop(now + 0.13);

    // 3. Brass shell casing clink slightly delayed
    setTimeout(() => this.playShellClink(), 180 + Math.random() * 90);
  }

  public playShellClink() {
    const ctx = this.ensureContext();
    if (!ctx || this.volume <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3800 + Math.random() * 900, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.03 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.045);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playDryFire() {
    const ctx = this.ensureContext();
    if (!ctx || this.volume <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(950, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.025);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playReload() {
    const ctx = this.ensureContext();
    if (!ctx || this.volume <= 0.01) return;
    const now = ctx.currentTime;
    // Mag out click + Mag in thud + Bolt release
    const clicks = [0, 0.45, 0.95];
    const freqs = [420, 320, 760];
    clicks.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[idx], now + offset);
      osc.frequency.exponentialRampToValueAtTime(140, now + offset + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22 * this.volume, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    });
  }

  public playHitConfirm(isHeadshot: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || this.volume <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isHeadshot ? 1650 : 900, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 1200 : 520, now + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playFlashbang() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.volume <= 0.01) return;
    const now = ctx.currentTime;

    // Concussion boom
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.95 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    noise.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.78);

    // Subtle tactical high ring
    const ring = ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(3400, now);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.06 * this.volume, now);
    rg.gain.exponentialRampToValueAtTime(0.0005, now + 1.4);
    ring.connect(rg);
    rg.connect(ctx.destination);
    ring.start(now);
    ring.stop(now + 1.45);
  }

  public playRadioBeep() {
    const ctx = this.ensureContext();
    if (!ctx || this.volume <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1380, now);
    osc.frequency.setValueAtTime(1640, now + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11 * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playFootstep(sprinting: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.volume <= 0.01) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime((sprinting ? 0.14 : 0.07) * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    noise.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.09);
  }
}

export const audioEngine = new TacticalAudioEngine();
