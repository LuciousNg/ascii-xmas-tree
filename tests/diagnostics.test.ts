import { describe, expect, it } from 'vitest';
import {
  analyzeHand,
  diagnoseHorns,
  diagnosePinch,
  diagnoseTwoOpen,
  isHorns,
  isPinch,
  isTwoOpenHands,
  Landmark,
  outOfFrame,
} from '../src/gestureRecognizer';
import { GestureRecorder, RECORD_DURATION_MS } from '../src/gestureRecorder';
import { fist, horns, openHand, pinchHand, pointing, victory } from './handFixtures';

describe('diagnoseHorns', () => {
  const cases: Array<[string, Landmark[][]]> = [
    ['horns', [horns()]],
    ['horns + other hand', [openHand({ x: 0.3 }), horns({ x: 0.7 })]],
    ['V sign', [victory()]],
    ['index only', [pointing()]],
    ['open', [openHand()]],
    ['fist', [fist()]],
    ['no hands', []],
  ];

  it.each(cases)('agrees with isHorns: %s', (_name, hands) => {
    const expected = hands.some((h) => isHorns(analyzeHand(h)));
    const d = diagnoseHorns(hands);
    expect(d.ok).toBe(expected);
    expect(d.failures.length === 0).toBe(expected);
  });

  it('names the failing finger', () => {
    const v = diagnoseHorns([victory()]).failures;
    expect(v.some((f) => f.includes('pinky not extended'))).toBe(true);
    expect(v.some((f) => f.includes('middle not folded'))).toBe(true);
    const open = diagnoseHorns([openHand()]).failures;
    expect(open.some((f) => f.includes('ring not folded'))).toBe(true);
    expect(diagnoseHorns([]).failures).toEqual(['No hands seen']);
  });

  it('shows finger states', () => {
    expect(diagnoseHorns([horns()]).info['Hand 1: fingers']).toBe('thumb folded, index out, middle folded, ring folded, pinky out');
  });
});

describe('diagnoseTwoOpen', () => {
  const cases: Array<[string, Landmark[][]]> = [
    ['ok', [openHand({ x: 0.3 }), openHand({ x: 0.7, mirror: true })]],
    ['one hand', [openHand()]],
    ['overlap', [openHand({ x: 0.5 }), openHand({ x: 0.51, mirror: true })]],
    ['one fist', [openHand({ x: 0.3 }), fist({ x: 0.7 })]],
    ['none', []],
  ];

  it.each(cases)('agrees with isTwoOpenHands: %s', (_name, hands) => {
    const expected = hands.length === 2 && isTwoOpenHands(hands[0], hands[1]);
    const d = diagnoseTwoOpen(hands);
    expect(d.ok).toBe(expected);
    expect(d.failures.length === 0).toBe(expected);
  });

  it('names the failing condition', () => {
    expect(diagnoseTwoOpen([openHand()]).failures[0]).toContain('needs exactly 2 hands');
    const overlap = diagnoseTwoOpen([openHand({ x: 0.5 }), openHand({ x: 0.51 })]).failures;
    expect(overlap.some((f) => f.startsWith('hands overlap'))).toBe(true);
  });
});

describe('diagnosePinch', () => {
  it.each([
    ['pinch', [pinchHand()]],
    ['open', [openHand()]],
    ['pointing', [pointing()]],
    ['none', []],
  ] as Array<[string, Landmark[][]]>)('agrees with isPinch: %s', (_n, hands) => {
    const expected = hands.some((h) => isPinch(analyzeHand(h)));
    expect(diagnosePinch(hands).ok).toBe(expected);
  });

  it('shows the distance and finger states when it fails', () => {
    const d = diagnosePinch([openHand()]);
    expect(d.failures[0]).toContain('needs < 0.35');
    expect(d.info['Hand 1: fingers']).toBe('thumb out, index out, middle out, ring out, pinky out');
  });
});

describe('outOfFrame', () => {
  it('is empty inside the frame and lists edges outside (mirrored screen sides)', () => {
    expect(outOfFrame(openHand())).toBe('');
    expect(outOfFrame(openHand({ x: -0.05 }))).toContain('screen right');
  });
});

describe('GestureRecorder', () => {
  it('records every frame for 3 s, including frames with no hand, then returns the file once', () => {
    const rec = new GestureRecorder();
    rec.start(1000, 5, { width: 640, height: 480 });
    let result = null;
    let calls = 0;
    for (let t = 1000; t <= 1000 + RECORD_DURATION_MS + 100 && !result; t += 33) {
      calls++;
      result = rec.push(t % 2 === 0 ? [] : [horns()], t);
    }
    expect(result).not.toBeNull();
    expect(rec.isRecording()).toBe(false);
    expect(result!.state).toBe(5);
    expect(result!.video).toEqual({ width: 640, height: 480 });
    expect(result!.frames.length).toBe(calls - 1);
    expect(result!.frames.some((f) => f.handCount === 0)).toBe(true);
    const withHands = result!.frames.find((f) => f.handCount === 1)!;
    expect(withHands.hands[0].landmarks).toHaveLength(21);
    expect(withHands.hands[0].poses.horns).toBe(true);
    expect(withHands.hornsFailures).toEqual([]);
    expect(rec.push([horns()], 99999)).toBeNull();
  });
});
