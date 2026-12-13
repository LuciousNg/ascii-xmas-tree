import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import { EXTRA_GUIDE, EXTRAS_UNLOCK_NOTE, STEP_GUIDE } from '../src/gestureGuide';
import { buildPanelView, isThemeButtonEnabled } from '../src/ui/panelModel';
import { COLOR_THEMES, ColorThemeId, STATES_META, StateId } from '../src/types';

const ALL_STATES: StateId[] = [0, 1, 2, 3, 4, 5, 6, 7];

/** Lower case, accents removed, spaces dropped: catches "Tra My", "Trà My", "TRAMY". */
const squash = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, '');

function allStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) allStrings(v, out);
  return out;
}

describe('the hidden name never shows in the UI', () => {
  it('squash catches the usual spellings', () => {
    for (const s of ['Tra My', 'Trà My', 'TRA  MY', 'tramy']) expect(squash(s)).toContain('tramy');
  });

  it('gesture data has no such string in any field', () => {
    const strings = allStrings([STEP_GUIDE, EXTRA_GUIDE, EXTRAS_UNLOCK_NOTE, STATES_META, COLOR_THEMES]);
    expect(strings.length).toBeGreaterThan(30);
    for (const s of strings) expect(squash(s)).not.toContain('tramy');
  });

  it('panel text has no such string at any state', () => {
    for (const state of ALL_STATES) {
      for (const s of allStrings(buildPanelView(state, 0))) expect(squash(s)).not.toContain('tramy');
    }
  });

  it('index.html has no such string', () => {
    expect(squash(indexHtml)).not.toContain('tramy');
  });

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
