import { EXTRAS_UNLOCK_NOTE, GuideEntry, STEP_GUIDE, StepWithGesture } from '../gestureGuide';
import { COLOR_THEMES, ColorThemeId, FINAL_STATE, LAST_SEQUENTIAL_STATE, STATES_META, StateId } from '../types';

const FIRST_TREE_STATE: StateId = 2;

export interface PanelView {
  /** "Bước vừa xong" line. */
  done: string;
  /** The single gesture to do next, or null when every step is done. */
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
  const done = state === 0 ? 'Chưa có bước nào' : `Bước ${state}: ${STATES_META[state].name}`;
  const next = state < FINAL_STATE ? STEP_GUIDE[(state + 1) as StepWithGesture] : null;

  let note = '';
  if (state === LAST_SEQUENTIAL_STATE) note = `Cử chỉ thêm đã mở. ${EXTRAS_UNLOCK_NOTE} Xem trong Danh sách cử chỉ.`;
  else if (state === FINAL_STATE) note = 'Bạn đã đi hết các bước. Thử các cử chỉ thêm trong Danh sách cử chỉ.';

  const themeEnabled = isThemeButtonEnabled(state);
  return {
    done,
    next,
    note,
    themeEnabled,
    themeTitle: themeEnabled
      ? `Đổi màu cây (đang là ${COLOR_THEMES[theme].name})`
      : 'Đổi màu cây (cần có cây trước)',
  };
}
