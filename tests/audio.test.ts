import { describe, expect, it } from 'vitest';
import {
  chimeDegree,
  envelopeAt,
  envelopeCurve,
  glissDegree,
  lightsDegree,
  nextChimeGap,
  pentatonicFreq,
  RateLimiter,
  SOUND,
  swellCurve,
  VoiceLimiter,
} from '../src/audio/soundConfig';
import { SoundCues } from '../src/audio/soundCues';
import type { SoundSink } from '../src/audio/soundEngine';
import { mulberry32 } from '../src/scenes/random';
import { StateMachine } from '../src/stateMachine';
import type { StateId } from '../src/types';

describe('pentatonic scale', () => {
  it('maps degrees to C major pentatonic, an octave every 5 degrees', () => {
    const cents = (f: number) => Math.round(1200 * Math.log2(f / SOUND.root));
    expect([0, 1, 2, 3, 4, 5].map((d) => cents(pentatonicFreq(d)))).toEqual([0, 200, 400, 700, 900, 1200]);
    expect(pentatonicFreq(0)).toBeCloseTo(261.63, 2);
    expect(pentatonicFreq(10)).toBeCloseTo(261.63 * 4, 1);
    expect(pentatonicFreq(-5)).toBeCloseTo(261.63 / 2, 2);
    for (let d = 0; d < 30; d++) expect(pentatonicFreq(d + 1)).toBeGreaterThan(pentatonicFreq(d));
  });

  it('keeps every note in an audible, non-harsh range', () => {
    const highest = Math.max(SOUND.ting.degreeMax, SOUND.sprinkle.degreeMax, SOUND.gliss.fromDegree, SOUND.ting.degreeMax + 2, ...SOUND.star.degrees);
    expect(pentatonicFreq(highest)).toBeLessThan(6000);
    expect(pentatonicFreq(SOUND.chime.degreeMin)).toBeGreaterThan(400);
  });
});

describe('envelopes', () => {
  it('is exactly 0 at the start and the end, peaks at 1 after the attack', () => {
    for (const [len, att] of [[0.7, 0.003], [1.5, 0.006], [3.2, 0.004], [2.6, 1.4]]) {
      expect(envelopeAt(0, len, att)).toBe(0);
      expect(envelopeAt(len, len, att)).toBe(0);
      expect(envelopeAt(att, len, att)).toBeCloseTo(1, 6);
      let prev = 1;
      for (let t = att; t < len; t += len / 50) {
        const v = envelopeAt(t, len, att);
        expect(v).toBeLessThanOrEqual(prev + 1e-9);
        expect(v).toBeGreaterThanOrEqual(0);
        prev = v;
      }
    }
  });

  it('builds curves that start and end on 0 with no NaN', () => {
    const c = envelopeCurve(256, 0.01);
    expect(c[0]).toBe(0);
    expect(c[255]).toBe(0);
    expect(Math.max(...c)).toBeLessThanOrEqual(1);
    expect(c.every((v) => Number.isFinite(v))).toBe(true);
    const s = swellCurve(256, 0.55, 0.44);
    expect(s[0]).toBe(0);
    expect(Math.max(...s)).toBeCloseTo(1, 2);
    expect(s[255]).toBeCloseTo(0.44, 5);
  });
});

describe('voice limiter', () => {
  it('drops the oldest voice past the limit', () => {
    const v = new VoiceLimiter(3);
    expect([v.add(1), v.add(2), v.add(3)]).toEqual([-1, -1, -1]);
    expect(v.add(4)).toBe(1);
    expect(v.add(5)).toBe(2);
    expect(v.size()).toBe(3);
  });

  it('forgets voices that ended by themselves, keeping the order of the rest', () => {
    const v = new VoiceLimiter(3);
    v.add(1);
    v.add(2);
    v.add(3);
    expect(v.remove(2)).toBe(true);
    expect(v.remove(9)).toBe(false);
    expect(v.add(4)).toBe(-1);
    expect(v.add(5)).toBe(1);
    expect(v.add(6)).toBe(3);
  });

  it('never holds more than the limit over a long run', () => {
    const v = new VoiceLimiter(SOUND.maxVoices);
    const rng = mulberry32(5);
    const alive: number[] = [];
    for (let id = 1; id < 2000; id++) {
      const out = v.add(id);
      alive.push(id);
      if (out >= 0) alive.splice(alive.indexOf(out), 1);
      if (rng() < 0.4 && alive.length > 0) v.remove(alive.splice(Math.floor(rng() * alive.length), 1)[0]);
      expect(v.size()).toBe(alive.length);
      expect(v.size()).toBeLessThanOrEqual(SOUND.maxVoices);
    }
  });
});

describe('ambience chime schedule', () => {
  it('spaces chimes 4 to 9 seconds apart', () => {
    const rng = mulberry32(2512);
    let t = SOUND.chime.firstDelay;
    let min = Infinity;
    let max = 0;
    for (let i = 0; i < 500; i++) {
      const gap = nextChimeGap(rng);
      min = Math.min(min, gap);
      max = Math.max(max, gap);
      t += gap;
    }
    expect(min).toBeGreaterThanOrEqual(4);
    expect(max).toBeLessThanOrEqual(9);
    expect(t / 500).toBeGreaterThan(6);
    expect(t / 500).toBeLessThan(7);
  });

  it('picks chime notes inside its range only', () => {
    const rng = mulberry32(1);
    for (let i = 0; i < 300; i++) {
      const d = chimeDegree(rng);
      expect(d).toBeGreaterThanOrEqual(SOUND.chime.degreeMin);
      expect(d).toBeLessThanOrEqual(SOUND.chime.degreeMax);
    }
  });
});

describe('note patterns', () => {
  it('rate limiter allows at most n events per second', () => {
    const r = new RateLimiter(6);
    let allowed = 0;
    for (let t = 0; t < 1; t += 0.01) if (r.allow(t)) allowed++;
    expect(allowed).toBeLessThanOrEqual(6);
    expect(allowed).toBeGreaterThanOrEqual(5);
  });

  it('light string: groups per turn, every group higher than the last', () => {
    const n = SOUND.lights.notesPerTurn;
    expect(lightsDegree(n)).toBeGreaterThan(lightsDegree(0));
    expect(lightsDegree(2 * n)).toBeGreaterThan(lightsDegree(n));
  });

  it('glissando goes strictly down', () => {
    for (let k = 1; k < SOUND.gliss.notes; k++) expect(glissDegree(k)).toBeLessThanOrEqual(glissDegree(k - 1));
    expect(glissDegree(0)).toBe(SOUND.gliss.fromDegree);
    expect(glissDegree(SOUND.gliss.notes - 1)).toBe(SOUND.gliss.toDegree);
  });
});

/** A sink that records calls, with the frame time of each. */
function recorder() {
  const calls: Array<{ name: string; at: number; args: number[] }> = [];
  let at = 0;
  const sink = new Proxy({} as SoundSink, {
    get: (_t, name: string) => (...args: number[]) => {
      if (name !== 'setSpin' && name !== 'setSprinkleHiss') calls.push({ name, at, args });
    },
  });
  return { calls, sink, setTime: (t: number) => (at = t), count: (n: string) => calls.filter((c) => c.name === n).length };
}

function runScene(steps: Array<{ at: number; act: (sm: StateMachine) => void }>, seconds: number, opts: { sink?: boolean } = {}) {
  const sm = new StateMachine();
  const rec = recorder();
  const ornamentHeights = Array.from({ length: 18 }, (_, i) => 0.25 + (0.7 * i) / 17);
  const cues = new SoundCues({ ornamentHeights, giftCount: 7, lineCounts: () => [8, 6] });
  const dt = 1 / 60;
  let t = 0;
  const todo = [...steps];
  for (let f = 0; f < seconds / dt; f++) {
    while (todo.length && todo[0].at <= t) todo.shift()!.act(sm);
    sm.update(dt);
    rec.setTime(t);
    cues.update(opts.sink === false ? null : rec.sink, sm.getState(), sm.getProgress(), dt, 0, 0);
    t += dt;
  }
  return rec;
}

const go = (id: StateId) => (sm: StateMachine) => sm.debugSetState(id);

describe('scene cues', () => {
  it('plays each step once, at its moment', () => {
    const rec = runScene(
      [
        { at: 0.5, act: go(1) },
        { at: 5, act: go(2) },
        { at: 11, act: go(3) },
        { at: 13, act: go(4) },
        { at: 19, act: go(5) },
        { at: 23, act: go(6) },
        { at: 28, act: go(7) },
      ],
      40
    );
    expect(rec.count('drop')).toBe(1);
    expect(rec.calls.find((c) => c.name === 'drop')!.at).toBeCloseTo(0.5 + 0.3 * 3, 1);
    expect(rec.count('rustle')).toBe(1);
    expect(rec.count('grow')).toBe(1);
    expect(rec.count('ting')).toBeGreaterThan(8);
    expect(rec.count('star')).toBe(1);
    expect(rec.count('lightsShake')).toBe(1);
    expect(rec.count('lightsNote')).toBe(17);
    expect(rec.count('giftLand')).toBe(14);
    expect(rec.count('aurora')).toBe(1);
    expect(rec.count('lineNote')).toBe(14);
    expect(rec.count('meteor')).toBeGreaterThanOrEqual(1);
    expect(rec.count('reset')).toBe(0);
  });

  it('keeps baubles at 6 tings a second or fewer', () => {
    const rec = runScene([{ at: 0.1, act: go(1) }, { at: 4, act: go(2) }], 10);
    const tings = rec.calls.filter((c) => c.name === 'ting').map((c) => c.at);
    for (let i = 6; i < tings.length; i++) expect(tings[i] - tings[i - 6]).toBeGreaterThanOrEqual(1 - 1e-6);
  });

  it('runs the lines of both figures, rising in pitch order, figure by figure', () => {
    const rec = runScene([{ at: 0.1, act: go(7) }], 4);
    const lines = rec.calls.filter((c) => c.name === 'lineNote');
    expect(lines.filter((c) => c.args[0] === 0).map((c) => c.args[1])).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(lines.filter((c) => c.args[0] === 1).map((c) => c.args[1])).toEqual([0, 1, 2, 3, 4, 5]);
    expect(lines[lines.length - 1].at).toBeLessThan(0.1 + 3.05);
  });

  it('does not replay the skipped growth when a debug key jumps ahead (the string still winds on screen)', () => {
    const rec = runScene([{ at: 0.1, act: go(7) }], 3);
    for (const n of ['drop', 'rustle', 'grow', 'ting']) expect(rec.count(n)).toBe(0);
  });

  it('plays the glissando once per color change', () => {
    const rec = runScene(
      [
        { at: 0.1, act: go(6) },
        { at: 1, act: (sm) => sm.changeThemeManually() },
        { at: 3, act: (sm) => sm.changeThemeManually() },
      ],
      5
    );
    expect(rec.count('gliss')).toBe(2);
  });

  it('calls reset on replay and nothing else in that frame', () => {
    const rec = runScene([{ at: 0.1, act: go(7) }, { at: 2, act: (sm) => sm.reset() }], 4);
    expect(rec.count('reset')).toBe(1);
    const at = rec.calls.find((c) => c.name === 'reset')!.at;
    expect(rec.calls.filter((c) => c.at === at)).toHaveLength(1);
  });

  it('plays nothing before sound has started', () => {
    const rec = runScene([{ at: 0.1, act: go(1) }, { at: 4, act: go(2) }], 8, { sink: false });
    expect(rec.calls).toHaveLength(0);
  });
});
