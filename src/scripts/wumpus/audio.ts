// Creepy cave ambience for Hunt the Wumpus (menus included), synthesized with the Web Audio API (no audio
// files): a low droning hum, a cold wind, water drips that echo, and now and then a distant groan. Bats in a
// room next to the hunter add squeaks and fluttering wings.

const VOLUME = 0.5;
const FADE = 1.5; // seconds

export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private on = false;
  private timers: number[] = [];
  private suspendTimer = 0;
  private bats = false;
  private batTimer = 0;

  /** Bat squeaks and wingbeats, while a bat is in a room next to the hunter. */
  setBats(on: boolean) {
    if (on === this.bats) return;
    this.bats = on;
    clearTimeout(this.batTimer);
    if (on) this.scheduleBat(300);
  }

  /** Fades the ambience in or out. Audio only actually starts once the visitor has clicked or pressed a key. */
  set(on: boolean) {
    if (on === this.on) {
      // Turned on before the visitor had interacted, the browser kept the audio paused; or Safari interrupted
      // it (another app took the audio, the tab went to the background): try again now.
      if (on && this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
      return;
    }
    this.on = on;
    if (on) this.fadeIn();
    else this.fadeOut();
  }

  private fadeIn() {
    if (!this.ctx) this.build();
    const { ctx, master } = this;
    if (!ctx || !master) return;
    clearTimeout(this.suspendTimer);
    void ctx.resume();
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(VOLUME, now + FADE);
    // The first drip and groan come soon, so the cave is heard from the start; then they space out.
    this.scheduleDrip(400 + Math.random() * 1200);
    this.scheduleGroan(4000 + Math.random() * 4000);
  }

  private fadeOut() {
    const { ctx, master } = this;
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + FADE);
    // Once silent, stop the audio clock so it costs nothing.
    this.suspendTimer = window.setTimeout(() => void ctx.suspend(), FADE * 1000 + 100);
  }

  private build() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;

    // Drone: slightly detuned low saws beat slowly against each other, under a lowpass that breathes. The
    // octave above and the open filter keep it audible on laptop and phone speakers, which can't play the
    // fundamentals (below about 150 Hz) at all.
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 420;
    droneFilter.Q.value = 4;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.13;
    droneFilter.connect(droneGain).connect(master);
    for (const freq of [55, 55.6, 82.7, 110.4, 165.9]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.connect(droneFilter);
      osc.start();
    }
    this.lfo(0.07, 160, droneFilter.frequency);

    // Sub: a very low sine that swells and fades.
    const sub = ctx.createOscillator();
    sub.frequency.value = 41;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.12;
    sub.connect(subGain).connect(master);
    sub.start();
    this.lfo(0.11, 0.08, subGain.gain);

    // Wind: looping noise through a wandering bandpass.
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(4);
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 650;
    windFilter.Q.value = 0.9;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.16;
    noise.connect(windFilter).connect(windGain).connect(master);
    noise.start();
    this.lfo(0.045, 350, windFilter.frequency);
    this.lfo(0.13, 0.07, windGain.gain);
  }

  /** A slow sine wobble added to an audio parameter. */
  private lfo(rate: number, depth: number, param: AudioParam) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = depth;
    osc.connect(gain).connect(param);
    osc.start();
  }

  private noiseBuffer(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private later(ms: number, fn: () => void) {
    this.timers.push(window.setTimeout(fn, ms));
  }

  private scheduleBat(delay: number) {
    this.batTimer = window.setTimeout(() => {
      if (!this.bats) return;
      if (this.on) this.batCall();
      this.scheduleBat(1400 + Math.random() * 2600);
    }, delay);
  }

  /** A few quick high squeaks, then a burst of flapping wings. */
  private batCall() {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const squeaks = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < squeaks; i++) {
      const t = now + i * (0.07 + Math.random() * 0.05);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const pitch = 3800 + Math.random() * 1800;
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.7, t + 0.04);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.06, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      osc.connect(env).connect(master);
      osc.start(t);
      osc.stop(t + 0.06);
    }
    // Wings: noise through a bandpass, pulsed at wingbeat speed.
    const start = now + squeaks * 0.1;
    const length = 0.5 + Math.random() * 0.4;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(1);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900 + Math.random() * 500;
    band.Q.value = 1.2;
    const flap = ctx.createGain();
    flap.gain.value = 0;
    const beats = Math.round(length * 14);
    for (let i = 0; i < beats; i++) {
      const t = start + (i * length) / beats;
      const peak = 0.12 * (1 - i / beats / 2);
      flap.gain.setValueAtTime(0, t);
      flap.gain.linearRampToValueAtTime(peak, t + 0.012);
      flap.gain.linearRampToValueAtTime(0, t + length / beats);
    }
    noise.connect(band).connect(flap).connect(master);
    noise.start(start);
    noise.stop(start + length + 0.05);
  }

  /** A drop of water: a soft low plop, echoed down the tunnels. */
  private scheduleDrip(delay = 1500 + Math.random() * 5000) {
    this.later(delay, () => {
      const ctx = this.ctx;
      const master = this.master;
      if (!ctx || !master || !this.on) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      // A plop rises in pitch as the bubble closes, unlike a bat's falling squeak.
      const pitch = 280 + Math.random() * 220;
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.9, now + 0.05);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.1, now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      // Echo: a delay feeding back into itself, darkened a little each time round.
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.23 + Math.random() * 0.15;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.45;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 1200;
      osc.connect(env);
      env.connect(master);
      env.connect(delay).connect(tone).connect(feedback).connect(delay);
      tone.connect(master);
      osc.start(now);
      osc.stop(now + 0.15);
      // Let the echoes ring out, then free the nodes.
      this.later(3000, () => tone.disconnect());
      this.scheduleDrip();
    });
  }

  /** Something large, far away, groaning in its sleep. */
  private scheduleGroan(delay = 12000 + Math.random() * 18000) {
    this.later(delay, () => {
      const ctx = this.ctx;
      const master = this.master;
      if (!ctx || !master || !this.on) return;
      const now = ctx.currentTime;
      const length = 2.5 + Math.random() * 1.5;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const start = 62 + Math.random() * 14;
      osc.frequency.setValueAtTime(start, now);
      osc.frequency.linearRampToValueAtTime(start * 0.72, now + length);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(120, now);
      filter.frequency.linearRampToValueAtTime(320, now + length * 0.4);
      filter.frequency.linearRampToValueAtTime(90, now + length);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(0.22, now + length * 0.35);
      env.gain.linearRampToValueAtTime(0, now + length);
      osc.connect(filter).connect(env).connect(master);
      osc.start(now);
      osc.stop(now + length + 0.1);
      this.scheduleGroan();
    });
  }
}
