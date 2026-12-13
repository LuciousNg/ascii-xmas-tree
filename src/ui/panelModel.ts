import { GuideEntry, STEP_GUIDE, StepWithGesture } from '../gestureGuide';
import { COLOR_THEMES, ColorThemeId, FINAL_STATE, LAST_SEQUENTIAL_STATE, STATES_META, StateId } from '../types';

const FIRST_TREE_STATE: StateId = 2;

export interface PanelView {
  /** "Bước vừa xong" line. */
  done: string;
  /** The single gesture to do next (the tab shows name and how only), or null when every step is done. */
  next: GuideEntry | null;
  /** Extra line under the next gesture (extras unlocked, or all done). */
  note: string;
  themeEnabled: boolean;
  themeTitle: string;
}

/** The theme button is usable only once the tree exists (step 2+). */
export function isThemeButtonEnabled(state: StateId): boolean {
  return state >= FIRST_TREE_STATE;
}

export function buildPanelView(state: StateId, theme: ColorThemeId): PanelView {
  const done = state === 0 ? 'No step yet' : `Step ${state}: ${STATES_META[state].name}`;
  const next = state < FINAL_STATE ? STEP_GUIDE[(state + 1) as StepWithGesture] : null;

  let note = '';
  if (state === LAST_SEQUENTIAL_STATE) note = 'More gestures in the list';
  else if (state === FINAL_STATE) note = 'Try the extra gestures in the list';

  const themeEnabled = isThemeButtonEnabled(state);
  return {
    done,
    next,
    note,
    themeEnabled,
    themeTitle: themeEnabled
      ? `Change the tree color (now ${COLOR_THEMES[theme].name})`
      : 'Change the tree color (needs the tree first)',
  };
}

/** A step card in the gesture list: done, the one to do next, or still ahead. */
export function guideCardState(step: number, state: StateId): 'done' | 'current' | 'todo' {
  if (step <= state) return 'done';
  return step === state + 1 ? 'current' : 'todo';
}

/**
 * Eases the hold meter toward the recognizer's level (0..1) over dt seconds: it rises quickly
 * and settles without steps, and falls back a little more gently when the hand lets go.
 */
export function easeHold(shown: number, target: number, dt: number): number {
  // Letting go drains faster than holding fills: the release is the system's answer, so it snaps.
  const rate = target >= shown ? 16 : 30;
  const next = shown + (target - shown) * (1 - Math.exp(-rate * dt));
  return Math.abs(next - target) < 0.002 ? target : next;
}
