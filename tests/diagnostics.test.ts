import { describe, expect, it } from 'vitest';
import {
  analyzeHand,
  diagnosePinch,
  diagnoseTwoOpenHigh,
  isPinch,
  isTwoOpenHigh,
  Landmark,
  outOfFrame,
} from '../src/gestureRecognizer';
import { GestureRecorder, RECORD_DURATION_MS } from '../src/gestureRecorder';
import { fist, openHand, pinchHand, pointing } from './handFixtures';

const high = () => [openHand({ x: 0.15, y: 0.28, scale: 0.08 }), openHand({ x: 0.85, y: 0.28, scale: 0.08, mirror: true })];

describe('diagnoseTwoOpenHigh', () => {
  const cases: Array<[string, Landmark[][]]> = [
    ['ok', high()],
    ['one hand', [high()[0]]],
    ['no hands', []],
    ['chest height', [openHand({ x: 0.3, y: 0.65 }), openHand({ x: 0.7, y: 0.65, mirror: true })]],
    ['close together', [openHand({ x: 0.45, y: 0.28, scale: 0.08 }), openHand({ x: 0.55, y: 0.28, scale: 0.08 })]],
    ['one fist', [high()[0], fist({ x: 0.85, y: 0.28, scale: 0.08 })]],
  ];

  it.each(cases)('agrees with isTwoOpenHigh: %s', (_name, hands) => {
    const d = diagnoseTwoOpenHigh(hands);
    const expected = hands.length === 2 && isTwoOpenHigh(hands[0], hands[1]);
    expect(d.ok).toBe(expected);
    expect(d.failures.length === 0).toBe(expected);
  });

  it('names each failing condition', () => {
    expect(diagnoseTwoOpenHigh([high()[0]]).failures[0]).toContain('cần đúng 2 tay');
    const low = diagnoseTwoOpenHigh([openHand({ x: 0.2, y: 0.65 }), openHand({ x: 0.8, y: 0.65 })]).failures;
    expect(low.some((f) => f.includes('cổ tay ở y=0.65'))).toBe(true);
    const fistFails = diagnoseTwoOpenHigh([high()[0], fist({ x: 0.85, y: 0.28, scale: 0.08 })]).failures;
    expect(fistFails.some((f) => f.startsWith('Tay 2 chưa xòe'))).toBe(true);
  });

  it('reports wrist and palm-center height and out-of-frame points', () => {
    const top = openHand({ x: 0.15, y: 0.1, scale: 0.08 });
    const d = diagnoseTwoOpenHigh([top, high()[1]]);
    expect(d.info['Tay 1: cổ tay Y / tâm bàn tay Y']).toBe(`${top[0].y.toFixed(2)} / ${top[9].y.toFixed(2)}`);
    expect(d.info['Tay 1: ngoài khung']).toContain('trên');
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
    expect(d.failures[0]).toContain('cần < 0.35');
    expect(d.info['Tay 1: ngón']).toBe('cái duỗi, trỏ duỗi, giữa duỗi, áp út duỗi, út duỗi');
  });
});

describe('outOfFrame', () => {
  it('is empty inside the frame and lists edges outside (mirrored screen sides)', () => {
    expect(outOfFrame(openHand())).toBe('');
    expect(outOfFrame(openHand({ x: -0.05 }))).toContain('phải màn hình');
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
      result = rec.push(t % 2 === 0 ? [] : high(), t);
    }
    expect(result).not.toBeNull();
    expect(rec.isRecording()).toBe(false);
    expect(result!.state).toBe(5);
    expect(result!.video).toEqual({ width: 640, height: 480 });
    expect(result!.frames.length).toBe(calls - 1);
    expect(result!.frames.some((f) => f.handCount === 0)).toBe(true);
    const withHands = result!.frames.find((f) => f.handCount === 2)!;
    expect(withHands.hands[0].landmarks).toHaveLength(21);
    expect(withHands.twoHands?.openHigh).toBe(true);
    expect(rec.push(high(), 99999)).toBeNull();
  });
});
