import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import { EXTRA_GUIDE, STEP_GUIDE } from '../src/gestureGuide';
import { buildPanelView, easeHold, guideCardState, isThemeButtonEnabled } from '../src/ui/panelModel';
import { COLOR_THEMES, ColorThemeId, StateId } from '../src/types';

const ALL_STATES: StateId[] = [0, 1, 2, 3, 4, 5, 6, 7];

function allStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) allStrings(v, out);
  return out;
}

describe('step 7 in the UI', () => {
  it('step 7 only gives a vague purpose', () => {
    expect(STEP_GUIDE[7].purpose.toLowerCase()).toContain('một bất ngờ trên bầu trời');
  });
});

describe('gesture data', () => {
  it('has steps 1 to 7 and every field filled', () => {
    expect(Object.keys(STEP_GUIDE).map(Number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const e of [...Object.values(STEP_GUIDE), ...EXTRA_GUIDE]) {
      expect(e.name.trim()).not.toBe('');
      expect(e.how.trim()).not.toBe('');
      expect(e.purpose.trim()).not.toBe('');
    }
  });

  it('uses no emoji or pictographs', () => {
    const pict = /\p{Extended_Pictographic}/u;
    for (const s of allStrings([STEP_GUIDE, EXTRA_GUIDE])) expect(pict.test(s)).toBe(false);
    expect(pict.test(indexHtml)).toBe(false);
  });
});

describe('theme button', () => {
  it('is enabled only from step 2', () => {
    expect(ALL_STATES.filter(isThemeButtonEnabled)).toEqual([2, 3, 4, 5, 6, 7]);
    for (const state of ALL_STATES) {
      expect(buildPanelView(state, 0).themeEnabled).toBe(state >= 2);
    }
  });

  it('names the current color once enabled', () => {
    const theme: ColorThemeId = 3;
    expect(buildPanelView(4, theme).themeTitle).toContain(COLOR_THEMES[theme].name);
  });
});

describe('panel view', () => {
  it('the tab has no purpose line (the gesture list keeps it)', () => {
    expect(indexHtml).not.toContain('tab-next-purpose');
    expect(indexHtml).toContain('id="tab-next-how"');
  });

  it('shows only the next gesture', () => {
    expect(buildPanelView(0, 0).next).toBe(STEP_GUIDE[1]);
    expect(buildPanelView(3, 0).next).toBe(STEP_GUIDE[4]);
    expect(buildPanelView(6, 0).next).toBe(STEP_GUIDE[7]);
    expect(buildPanelView(7, 0).next).toBeNull();
  });

  it('names the finished step', () => {
    expect(buildPanelView(0, 0).done).toBe('Chưa có bước nào');
    expect(buildPanelView(5, 0).done).toBe('Bước 5: Hộp quà');
  });

  it('mentions the extras only once they are unlocked', () => {
    for (const state of [0, 1, 2, 3, 4, 5] as StateId[]) expect(buildPanelView(state, 0).note).toBe('');
    expect(buildPanelView(6, 0).note).not.toBe('');
    expect(buildPanelView(7, 0).note).not.toBe('');
  });
});

describe('gesture list cards', () => {
  it('marks the done steps, the next one, and the ones ahead', () => {
    expect(guideCardState(1, 0)).toBe('current');
    expect(guideCardState(2, 0)).toBe('todo');
    expect(guideCardState(3, 3)).toBe('done');
    expect(guideCardState(4, 3)).toBe('current');
    for (let s = 1; s <= 7; s++) expect(guideCardState(s, 7)).toBe('done');
  });
});

describe('hold meter', () => {
  it('rises smoothly, without overshoot, and settles exactly', () => {
    let v = 0;
    const seen: number[] = [];
    for (let i = 0; i < 60; i++) {
      v = easeHold(v, 0.5, 1 / 60);
      seen.push(v);
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]);
    expect(Math.max(...seen)).toBeLessThanOrEqual(0.5);
    expect(v).toBe(0.5);
    // A single frame moves only part of the way, so a jump in the camera's value is not a jump on screen.
    expect(easeHold(0, 1, 1 / 60)).toBeLessThan(0.3);
  });

  it('falls back to empty when the hand lets go', () => {
    let v = 1;
    for (let i = 0; i < 90; i++) v = easeHold(v, 0, 1 / 60);
    expect(v).toBe(0);
  });
});
