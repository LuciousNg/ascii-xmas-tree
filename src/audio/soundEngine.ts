import { mulberry32, Rng } from '../scenes/random';
import {
  chimeDegree,
  envelopeCurve,
  glissDegree,
  lightsDegree,
  nextChimeGap,
  pentatonicFreq,
  SOUND,
  swellCurve,
  VoiceLimiter,
} from './soundConfig';

/** What the scene cues can ask for; SoundEngine implements it, tests use a recorder. */
export interface SoundSink {
  reset(): void;
  drop(): void;
  rustle(): void;
  grow(): void;
  ting(degree: number): void;
  star(): void;
  lightsShake(): void;
  lightsNote(index: number): void;
  giftLand(hop: boolean): void;
  aurora(): void;
  lineNote(figure: number, index: number): void;
  meteor(): void;
  gliss(): void;
  sprinkle(density: number): void;
  setSprinkleHiss(density: number): void;
  setSpin(level: number): void;
  spinSpark(): void;
}

interface Voice {
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  level: GainNode;
  pending: number;
}

interface Bed {
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  level: GainNode;
}

const CURVE_POINTS = 256;
const NOISE_SECONDS = 2;

/**
 * All sound, synthesized: no files. Works on any BaseAudioContext, so an OfflineAudioContext can
 * render it for checks. Short notes are voices (limited, the oldest dropped); the aurora pad and the
 * spin whoosh are beds that hold until a reset. Chain: voices and beds -> effects bus, wind and
 * chimes -> ambience bus; both -> compressor -> master -> on/off gain -> destination.
 */
export class SoundEngine implements SoundSink {
  public readonly ctx: BaseAudioContext;
  private readonly fx: GainNode;
  private readonly amb: GainNode;
  private readonly user: GainNode;
  private readonly noise: AudioBuffer;
  private readonly limiter = new VoiceLimiter(SOUND.maxVoices);
  private readonly voices = new Map<number, Voice>();
  private readonly curves = new Map<string, Float32Array>();
  private readonly rng: Rng;
  private nextId = 1;
  private enabled = true;
  private nextChime = Infinity;
  private wind: Bed | null = null;
  private pad: Bed | null = null;
  private spin: (Bed & { filter: BiquadFilterNode; lastLevel: number }) | null = null;
  private hiss: (Bed & { lastLevel: number }) | null = null;

  constructor(ctx: BaseAudioContext, destination: AudioNode = ctx.destination, seed = 2512) {
    this.ctx = ctx;
    this.rng = mulberry32(seed);
    const comp = ctx.createDynamicsCompressor();
    const c = SOUND.compressor;
    comp.threshold.value = c.threshold;
    comp.knee.value = c.knee;
    comp.ratio.value = c.ratio;
    comp.attack.value = c.attack;
    comp.release.value = c.release;
    const master = ctx.createGain();
    master.gain.value = SOUND.master;
    this.user = ctx.createGain();
    this.fx = ctx.createGain();
    this.amb = ctx.createGain();
    this.fx.connect(comp);
    this.amb.connect(comp);
    comp.connect(master);
    master.connect(this.user);
    this.user.connect(destination);

    this.noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    const noiseRng = mulberry32(seed + 1);
    for (let i = 0; i < data.length; i++) data[i] = noiseRng() * 2 - 1;
  }

  public get now(): number {
    return this.ctx.currentTime;
  }

  public voiceCount(): number {
    return this.voices.size;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  /** Sound button: fades everything in or out over SOUND.toggleFade. */
  public setEnabled(on: boolean, when = this.now): void {
    this.enabled = on;
    const g = this.user.gain;
    g.cancelScheduledValues(when);
    g.setValueAtTime(g.value, when);
    g.linearRampToValueAtTime(on ? 1 : 0, when + SOUND.toggleFade);
  }

  // ---------- Ambience: soft wind and sparse glass chimes ----------

  public startAmbience(when = this.now): void {
    if (this.wind) return;
    const w = SOUND.wind;
    const ctx = this.ctx;
    const src = this.noiseSource(when);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = w.lowpass;
    filter.Q.value = w.q;
    const level = ctx.createGain();
    level.gain.value = w.level;
    src.connect(filter).connect(level).connect(this.amb);
    const sources: AudioScheduledSourceNode[] = [src];
    const nodes: AudioNode[] = [filter, level];
    // Two slow, unrelated sine LFOs move the wind level: it breathes without a pattern.
    for (const rate of w.lfoRates) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const depth = ctx.createGain();
      depth.gain.value = w.lfoDepth;
      lfo.connect(depth).connect(level.gain);
      lfo.start(when);
      sources.push(lfo);
      nodes.push(depth);
    }
    this.wind = { sources, nodes, level };
    const a = this.amb.gain;
    a.setValueAtTime(0, when);
    a.linearRampToValueAtTime(1, when + w.fadeIn);
    this.nextChime = when + SOUND.chime.firstDelay;
  }

  /** Schedules the ambience chimes that fall before `now` + lookahead. Call it often; it only compares. */
  public update(now = this.now, lookahead = 0.2): void {
    while (this.nextChime <= now + lookahead) {
      this.chime(this.nextChime, chimeDegree(this.rng));
      this.nextChime += nextChimeGap(this.rng);
    }
  }

  public chime(when: number, degree: number): void {
    const c = SOUND.chime;
    this.bell(when, pentatonicFreq(degree), c.decay, c.level, this.amb, 0.004);
  }

  // ---------- Reset ----------

  /** Replay: everything fades out over SOUND.resetFade, then the ambience comes back. */
  public reset(when = this.now): void {
    const end = when + SOUND.resetFade;
    for (const bus of [this.fx.gain, this.amb.gain]) {
      bus.cancelScheduledValues(when);
      bus.setValueAtTime(bus.value, when);
      bus.linearRampToValueAtTime(0, end);
    }
    for (const [id, v] of this.voices) {
      for (const s of v.sources) safeStop(s, end + 0.02);
      this.limiter.remove(id);
    }
    for (const bed of [this.pad, this.spin, this.hiss]) if (bed) this.stopBed(bed, end + 0.02);
    this.pad = null;
    this.spin = null;
    this.hiss = null;
    this.fx.gain.setValueAtTime(0, end + 0.04);
    this.fx.gain.linearRampToValueAtTime(1, end + 0.08);
    this.amb.gain.linearRampToValueAtTime(1, end + SOUND.ambienceReturn);
    this.nextChime = end + SOUND.chime.firstDelay;
  }

  // ---------- Step sounds ----------

  /** Step 1: a round drop (fast falling sine) and a few small ripples after it. */
  public drop(when = this.now): void {
    if (!this.enabled) return;
    const d = SOUND.drop;
    const v = this.voice(when, d.length, d.level, 0.004, 6);
    if (!v) return;
    const osc = this.osc(v, 'sine', d.from, when, when + d.length);
    osc.frequency.exponentialRampToValueAtTime(d.to, when + d.fall);
    for (let k = 1; k <= d.ripples; k++) {
      const t = when + k * d.rippleGap;
      const r = this.voice(t, 0.16, d.rippleLevel * (1 - (k - 1) * 0.25), 0.004, 6);
      if (!r) continue;
      const o = this.osc(r, 'sine', 900 + 160 * k, t, t + 0.16);
      o.frequency.exponentialRampToValueAtTime(520 + 90 * k, t + 0.1);
    }
  }

  /** Grass coming up, or the tree rustling under the light string: soft band-passed noise. */
  public rustle(when = this.now, length: number = SOUND.rustle.length, level: number = SOUND.rustle.level, attack = 0.12): void {
    if (!this.enabled) return;
    const r = SOUND.rustle;
    const v = this.voice(when, length, level, attack, 3);
    if (!v) return;
    const src = this.noiseSource(when);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = r.band;
    filter.Q.value = r.q;
    src.connect(filter).connect(v.env);
    this.own(v, src, when + length, filter);
  }

  /** Step 2: a low note swelling and rising a little while the tree grows. */
  public grow(when = this.now): void {
    if (!this.enabled) return;
    const g = SOUND.grow;
    const v = this.voice(when, g.length, g.level, g.length * 0.55, 3);
    if (!v) return;
    const osc = this.osc(v, 'triangle', g.from, when, when + g.length);
    osc.frequency.exponentialRampToValueAtTime(g.to, when + g.length * 0.8);
    const sub = this.osc(v, 'sine', g.from / 2, when, when + g.length, 0.6);
    sub.frequency.exponentialRampToValueAtTime(g.to / 2, when + g.length * 0.8);
  }

  /** A small bell "ting" (baubles, sprinkle and spin sparkles). */
  public ting(degree: number, when = this.now, level: number = SOUND.ting.level, length: number = SOUND.ting.length): void {
    if (!this.enabled) return;
    this.bell(when, pentatonicFreq(degree), length, level, this.fx, 0.003);
  }

  /** Step 3: a bright bell chord that sweeps up and dies away over 1.5 s, with the star's flash. */
  public star(when = this.now): void {
    if (!this.enabled) return;
    const s = SOUND.star;
    s.degrees.forEach((deg, k) => this.bell(when + k * 0.025, pentatonicFreq(deg), s.length, s.level, this.fx, 0.006));
    const v = this.voice(when, 0.45, s.sweepLevel, 0.05, 4);
    if (!v) return;
    const o = this.osc(v, 'sine', s.sweepFrom, when, when + 0.45);
    o.frequency.exponentialRampToValueAtTime(s.sweepTo, when + 0.35);
  }

  /** Step 4: the tree shaking softly while the string winds down. */
  public lightsShake(when = this.now): void {
    const l = SOUND.lights;
    this.rustle(when, l.shake, l.shakeLevel, 0.6);
  }

  /** Step 4: one small bell per point of the string; each turn is a group, each group higher. */
  public lightsNote(index: number, when = this.now): void {
    if (!this.enabled) return;
    const l = SOUND.lights;
    this.bell(when, pentatonicFreq(lightsDegree(index)), l.length, l.level, this.fx, 0.003);
  }

  /** Step 5: a soft thump when a box lands (smaller on its hop), with a short sparkle. */
  public giftLand(hop: boolean, when = this.now): void {
    if (!this.enabled) return;
    const g = SOUND.gift;
    const level = g.level * (hop ? g.hopLevel : 1);
    const v = this.voice(when, g.length, level, 0.005, 6);
    if (v) {
      const o = this.osc(v, 'sine', g.from, when, when + g.length);
      o.frequency.exponentialRampToValueAtTime(g.to, when + g.length * 0.7);
    }
    if (hop) return;
    const deg = SOUND.ting.degreeMin + 5 + Math.floor(this.rng() * 5);
    this.bell(when + 0.04, pentatonicFreq(deg), 0.35, g.sparkleLevel, this.fx, 0.002);
    this.bell(when + 0.09, pentatonicFreq(deg + 2), 0.3, g.sparkleLevel * 0.7, this.fx, 0.002);
  }

  /** Step 6: a warm pad that swells for 3 s, then holds very low until a reset. */
  public aurora(when = this.now): void {
    if (this.pad) return;
    const a = SOUND.aurora;
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = a.cutoff;
    filter.Q.value = 0.3;
    const env = ctx.createGain();
    env.gain.value = 0;
    const length = a.rise * 1.8;
    env.gain.setValueCurveAtTime(swellCurve(CURVE_POINTS, a.rise / length, a.hold / a.peak), when, length);
    const level = ctx.createGain();
    level.gain.value = a.peak / a.notes.length;
    filter.connect(env).connect(level).connect(this.fx);
    const sources: AudioScheduledSourceNode[] = [];
    a.notes.forEach((f, k) => {
      for (const cents of [-5, 5]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.detune.value = cents + k;
        o.connect(filter);
        o.start(when);
        sources.push(o);
      }
    });
    this.pad = { sources, nodes: [filter, env], level };
  }

  /** Step 7: one soft bell per constellation line, rising with the order of the lines. */
  public lineNote(figure: number, index: number, when = this.now): void {
    if (!this.enabled) return;
    const l = SOUND.line;
    const deg = l.firstDegree + index + figure * l.secondFigureOffset;
    this.bell(when, pentatonicFreq(deg), l.length, l.level * (figure > 0 ? l.secondFigureLevel : 1), this.fx, 0.005);
  }

  /** A shooting star: a short high swish (0.8 s) and a few sparkles fading after it. */
  public meteor(when = this.now): void {
    if (!this.enabled) return;
    const m = SOUND.meteor;
    const v = this.voice(when, m.length, m.level, 0.08, 4);
    if (v) {
      const o = this.osc(v, 'sine', m.from, when, when + m.length);
      o.frequency.exponentialRampToValueAtTime(m.to, when + m.length);
      const src = this.noiseSource(when);
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 2;
      f.frequency.setValueAtTime(7000, when);
      f.frequency.exponentialRampToValueAtTime(2200, when + m.length);
      const n = this.ctx.createGain();
      n.gain.value = m.noiseLevel / m.level;
      src.connect(f).connect(n).connect(v.env);
      this.own(v, src, when + m.length, f, n);
    }
    for (let k = 0; k < m.sparkles; k++) {
      const t = when + m.length * (0.45 + 0.2 * k);
      this.bell(t, pentatonicFreq(SOUND.ting.degreeMax + 2 - k), 0.5, m.level * 0.8 * (1 - k * 0.25), this.fx, 0.002);
    }
  }

  /** V sign: a glissando from high to low lasting exactly the 1 s of the color spreading down. */
  public gliss(when = this.now): void {
    if (!this.enabled) return;
    const g = SOUND.gliss;
    const step = g.length / g.notes;
    for (let k = 0; k < g.notes; k++) {
      const last = k === g.notes - 1;
      this.bell(when + k * step, pentatonicFreq(glissDegree(k)), last ? 0.9 : 0.4, g.level * (last ? 1 : 0.8), this.fx, 0.003);
    }
  }

  /** Sprinkled snow: one tiny sparkle, louder with more flakes in the air (density 0..1). */
  public sprinkle(density: number, when = this.now): void {
    if (!this.enabled) return;
    const s = SOUND.sprinkle;
    const deg = s.degreeMin + Math.floor(this.rng() * (s.degreeMax - s.degreeMin + 1));
    const level = s.levelMin + (s.levelMax - s.levelMin) * Math.min(1, Math.max(0, density));
    this.bell(when, pentatonicFreq(deg), 0.35, level, this.fx, 0.002);
  }

  /**
   * Sprinkled snow: a soft rustle while flakes fall, louder with more of them (density 0..1).
   * A slow, shallow sway keeps it alive without grain; params move only on a real change.
   */
  public setSprinkleHiss(density: number, when = this.now): void {
    const h = SOUND.sprinkleHiss;
    if (!this.hiss) {
      if (density < 0.01) return;
      const ctx = this.ctx;
      const src = this.noiseSource(when);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = h.band;
      filter.Q.value = h.q;
      const grain = ctx.createGain();
      grain.gain.value = 1 - h.wobbleDepth;
      const wobble = ctx.createOscillator();
      wobble.frequency.value = h.wobbleRate;
      const depth = ctx.createGain();
      depth.gain.value = h.wobbleDepth;
      wobble.connect(depth).connect(grain.gain);
      wobble.start(when);
      const level = ctx.createGain();
      level.gain.value = 0;
      src.connect(filter).connect(grain).connect(level).connect(this.fx);
      this.hiss = { sources: [src, wobble], nodes: [filter, grain, depth], level, lastLevel: 0 };
    }
    const hs = this.hiss;
    const target = density < 0.01 || !this.enabled ? 0 : density;
    if (Math.abs(target - hs.lastLevel) < h.step && !(target === 0 && hs.lastLevel > 0)) return;
    hs.lastLevel = target;
    hs.level.gain.setTargetAtTime(h.level * Math.sqrt(target), when, h.glide);
  }

  /** Spin: a soft whoosh following the spin level 0..1; params move only on a real change. */
  public setSpin(level: number, when = this.now): void {
    const s = SOUND.spin;
    if (!this.spin) {
      if (level < 0.01) return;
      const src = this.noiseSource(when);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = s.q;
      filter.frequency.value = s.band;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.fx);
      this.spin = { sources: [src], nodes: [filter], level: gain, filter, lastLevel: 0 };
    }
    const sp = this.spin;
    if (Math.abs(level - sp.lastLevel) < s.step && !(level < 0.01 && sp.lastLevel > 0)) return;
    sp.lastLevel = level < 0.01 ? 0 : level;
    sp.filter.frequency.setTargetAtTime(s.band + s.bandRange * level, when, 0.2);
    sp.level.gain.setTargetAtTime(s.level * Math.pow(sp.lastLevel, 1.5), when, 0.2);
  }

  public spinSpark(when = this.now): void {
    if (!this.enabled) return;
    const deg = SOUND.ting.degreeMin + 3 + Math.floor(this.rng() * 6);
    this.bell(when, pentatonicFreq(deg), 0.4, SOUND.spin.sparkLevel, this.fx, 0.002);
  }

  // ---------- Building blocks ----------

  /** Glass-like bell: a sine and a quiet inharmonic partial under one envelope. */
  private bell(when: number, freq: number, length: number, level: number, bus: GainNode, attack: number): void {
    const v = this.voice(when, length, level, attack, 6, bus);
    if (!v) return;
    this.osc(v, 'sine', freq, when, when + length);
    this.osc(v, 'sine', freq * 2.76, when, when + length * 0.5, 0.18);
  }

  /**
   * A voice: env gain (0..1 curve, 0 at both ends) -> level gain -> bus. Starting one over the limit
   * fades out the oldest. Its nodes are disconnected once all of its sources have ended.
   */
  private voice(when: number, length: number, level: number, attack: number, sharpness: number, bus: GainNode = this.fx): (Voice & { env: GainNode; id: number }) | null {
    if (length <= 0 || level <= 0) return null;
    const ctx = this.ctx;
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueCurveAtTime(this.curve(Math.min(0.9, attack / length), sharpness), when, length);
    const lvl = ctx.createGain();
    lvl.gain.value = level;
    env.connect(lvl).connect(bus);
    const id = this.nextId++;
    const v = { sources: [], nodes: [env, lvl], level: lvl, pending: 0, env, id };
    this.voices.set(id, v);
    const evicted = this.limiter.add(id);
    if (evicted >= 0) this.steal(evicted);
    return v;
  }

  private osc(v: Voice & { id: number; env: GainNode }, type: OscillatorType, freq: number, start: number, stop: number, gain = 1): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    o.start(start);
    if (gain === 1) {
      o.connect(v.env);
      this.own(v, o, stop);
    } else {
      const g = this.ctx.createGain();
      g.gain.value = gain;
      o.connect(g).connect(v.env);
      this.own(v, o, stop, g);
    }
    return o;
  }

  /** Registers a started source with its voice and schedules its stop; the last one to end frees the voice. */
  private own(v: Voice & { id: number }, src: AudioScheduledSourceNode, stop: number, ...nodes: AudioNode[]): void {
    v.sources.push(src);
    v.nodes.push(...nodes);
    v.pending++;
    safeStop(src, stop + 0.02);
    src.onended = () => {
      v.pending--;
      if (v.pending > 0) return;
      for (const s of v.sources) s.disconnect();
      for (const n of v.nodes) n.disconnect();
      this.voices.delete(v.id);
      this.limiter.remove(v.id);
    };
  }

  private stopBed(bed: Bed, when: number): void {
    for (const src of bed.sources) safeStop(src, when);
    bed.sources[0].onended = () => {
      for (const src of bed.sources) src.disconnect();
      for (const n of bed.nodes) n.disconnect();
      bed.level.disconnect();
    };
  }

  private steal(id: number): void {
    const v = this.voices.get(id);
    if (!v) return;
    const now = this.now;
    const g = v.level.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + SOUND.stealFade);
    for (const s of v.sources) safeStop(s, now + SOUND.stealFade + 0.01);
  }

  private noiseSource(when: number): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.start(when, this.rng() * NOISE_SECONDS);
    return src;
  }

  private curve(attackFrac: number, sharpness: number): Float32Array {
    const key = `${attackFrac.toFixed(3)}:${sharpness}`;
    let c = this.curves.get(key);
    if (!c) {
      c = envelopeCurve(CURVE_POINTS, attackFrac, sharpness);
      this.curves.set(key, c);
    }
    return c;
  }
}

function safeStop(src: AudioScheduledSourceNode, when: number): void {
  try {
    src.stop(when);
  } catch {
    // Already stopped or never started: nothing to stop.
  }
}
