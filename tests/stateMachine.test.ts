import { describe, expect, it } from 'vitest';
import { GESTURE_CONFIG } from '../src/config';
import { StateMachine } from '../src/stateMachine';
import { StateId } from '../src/types';

const GAP = GESTURE_CONFIG.stepCooldownMs;

function advanceTo(sm: StateMachine, target: StateId): number {
  let now = 0;
  for (let s = 1; s <= target; s++) {
    now += GAP;
    expect(sm.tryAdvance(s as StateId, now)).toBe(true);
  }
  return now;
}

describe('StateMachine', () => {
  it('starts at 0 and advances one step at a time', () => {
    const sm = new StateMachine();
    expect(sm.getState()).toBe(0);
    expect(sm.tryAdvance(2, 0)).toBe(false);
    expect(sm.tryAdvance(1, 0)).toBe(true);
    expect(sm.getState()).toBe(1);
  });

  it('never skips, never goes back', () => {
    const sm = new StateMachine();
    const now = advanceTo(sm, 3);
    expect(sm.tryAdvance(5, now + GAP)).toBe(false);
    expect(sm.tryAdvance(2, now + GAP)).toBe(false);
    expect(sm.tryAdvance(3, now + GAP)).toBe(false);
    expect(sm.getState()).toBe(3);
  });

  it('blocks the next step for the cooldown after a confirmation', () => {
    const sm = new StateMachine();
    expect(sm.tryAdvance(1, 1000)).toBe(true);
    expect(sm.isLocked(1000 + GAP - 1)).toBe(true);
    expect(sm.tryAdvance(2, 1000 + GAP - 1)).toBe(false);
    expect(sm.lockRemainingMs(1000 + GAP - 400)).toBe(400);
    expect(sm.tryAdvance(2, 1000 + GAP)).toBe(true);
  });

  it('unlocks extras only from step 6, and they stay after step 7', () => {
    const sm = new StateMachine();
    let now = advanceTo(sm, 5);
    expect(sm.extrasUnlocked()).toBe(false);
    expect(sm.tryGestureTheme(now + GAP)).toBe(false);
    now += GAP;
    expect(sm.tryAdvance(6, now)).toBe(true);
    expect(sm.extrasUnlocked()).toBe(true);
    now += GAP;
    expect(sm.tryAdvance(7, now)).toBe(true);
    expect(sm.extrasUnlocked()).toBe(true);
    expect(sm.getNextStep()).toBeNull();
    expect(sm.tryAdvance(7, now + GAP)).toBe(false);
    expect(sm.tryGestureTheme(now + GAP)).toBe(true);
  });

  it('V sign changes exactly one color and shares the cooldown', () => {
    const sm = new StateMachine();
    const now = advanceTo(sm, 6) + GAP;
    expect(sm.getTheme()).toBe(0);
    expect(sm.tryGestureTheme(now)).toBe(true);
    expect(sm.getTheme()).toBe(1);
    expect(sm.tryGestureTheme(now + 10)).toBe(false);
    expect(sm.tryAdvance(7, now + 10)).toBe(false);
    expect(sm.tryGestureTheme(now + GAP)).toBe(true);
    expect(sm.getTheme()).toBe(2);
  });

  it('cycles through 5 themes', () => {
    const sm = new StateMachine();
    advanceTo(sm, 2);
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      sm.changeThemeManually();
      seen.push(sm.getTheme());
    }
    expect(seen).toEqual([1, 2, 3, 4, 0]);
  });

  it('manual theme change requires a tree (step 2+)', () => {
    const sm = new StateMachine();
    advanceTo(sm, 1);
    expect(sm.changeThemeManually()).toBe(false);
    expect(sm.getTheme()).toBe(0);
  });

  it('sprinkle and spin are ignored before step 6', () => {
    const sm = new StateMachine();
    advanceTo(sm, 5);
    sm.setSprinkle(0.4);
    sm.setSpinning(true);
    expect(sm.getSprinkleX()).toBeNull();
    expect(sm.isSpinning()).toBe(false);
  });

  it('reset returns to 0, green theme, no cooldown, no extras', () => {
    const sm = new StateMachine();
    const now = advanceTo(sm, 6) + GAP;
    sm.tryGestureTheme(now);
    sm.setSprinkle(0.5);
    sm.setSpinning(true);
    const states: StateId[] = [];
    sm.subscribe((s) => states.push(s));
    sm.reset();
    expect(sm.getState()).toBe(0);
    expect(sm.getTheme()).toBe(0);
    expect(sm.isLocked(now + 1)).toBe(false);
    expect(sm.getSprinkleX()).toBeNull();
    expect(sm.isSpinning()).toBe(false);
    expect(states[states.length - 1]).toBe(0);
    expect(sm.tryAdvance(1, now + 1)).toBe(true);
  });

  it('star appears only from step 3 and flashes once', () => {
    const sm = new StateMachine();
    advanceTo(sm, 2);
    for (let i = 0; i < 60; i++) sm.update(1 / 60);
    expect(sm.getProgress().tree).toBeGreaterThan(0.5);
    expect(sm.getProgress().star).toBeLessThan(0.01);
    sm.tryAdvance(3, 1e6);
    let maxFlash = 0;
    for (let i = 0; i < 120; i++) {
      sm.update(1 / 60);
      maxFlash = Math.max(maxFlash, sm.getProgress().starFlash);
    }
    expect(maxFlash).toBeGreaterThan(0.9);
    expect(sm.getProgress().starFlash).toBe(0);
    expect(sm.getProgress().star).toBeGreaterThan(0.9);
  });

  it('debugSetState jumps directly and clears the cooldown', () => {
    const sm = new StateMachine();
    sm.tryAdvance(1, 0);
    sm.debugSetState(5);
    expect(sm.getState()).toBe(5);
    expect(sm.isLocked(1)).toBe(false);
  });
});
