export type StateId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const LAST_SEQUENTIAL_STATE: StateId = 6;
export const FINAL_STATE: StateId = 7;

export type ColorThemeId = 0 | 1 | 2 | 3 | 4;

export interface ColorThemeMeta {
  id: ColorThemeId;
  name: string;
}

export const COLOR_THEMES: readonly ColorThemeMeta[] = [
  { id: 0, name: 'Xanh lá' },
  { id: 1, name: 'Xanh băng' },
  { id: 2, name: 'Hồng phấn' },
  { id: 3, name: 'Vàng kim' },
  { id: 4, name: 'Tím' },
] as const;

export interface StateMeta {
  id: StateId;
  name: string;
  /** Gesture that leads INTO this state (empty for state 0). */
  gesture: string;
  description: string;
}

export const STATES_META: readonly StateMeta[] = [
  { id: 0, name: 'Đêm tĩnh lặng', gesture: '', description: 'Trời tối, tuyết nhỏ rơi' },
  { id: 1, name: 'Mầm cây', gesture: 'Xòe 1 bàn tay', description: 'Giọt nước rơi, mầm cây nhú lên' },
  {
    id: 2,
    name: 'Cây thông',
    gesture: 'Một tay xòe, tay kia xoay ngón trỏ đủ 1 vòng',
    description: 'Mầm lớn thành cây thông',
  },
  { id: 3, name: 'Ngôi sao', gesture: 'Chụm ngón cái và ngón trỏ', description: 'Ngôi sao hiện trên đỉnh' },
  { id: 4, name: 'Dây đèn', gesture: 'Giơ ngón trỏ và xoay đủ 1 vòng', description: 'Dây đèn quấn quanh cây' },
  { id: 5, name: 'Hộp quà', gesture: 'Xòe cả 2 bàn tay, không chồng lên nhau', description: 'Hộp quà quanh gốc cây' },
  {
    id: 6,
    name: 'Cực quang',
    gesture: 'Một tay giơ ngón trỏ và ngón út, ngón giữa và áp út co (hình sừng)',
    description: 'Cực quang trên bầu trời',
  },
  { id: 7, name: 'Bất ngờ', gesture: 'Hai tay tạo hình trái tim', description: 'Một bất ngờ trên bầu trời' },
] as const;

export const EXTRA_GESTURES_HINT = 'Chữ V: đổi màu | Ngón chúc xuống: rắc tuyết | Lắc cổ tay: cây quay nhanh';

export type ParticleGroup = 'idle' | 'ground' | 'tree' | 'star' | 'lights' | 'gifts' | 'aurora' | 'snow';

export interface GlyphParticle {
  x: number;
  y: number;
  z: number;
  char: string;
  color: string;
  baseSize: number;
  group: ParticleGroup;
  phase: number;
  alpha?: number;
  glow?: number;
  /** Normalized build-order parameter [0..1] for spiral/progressive reveal */
  t?: number;
  /** Optional palette index for multi-color twinkling lights */
  paletteIndex?: number;
}

export interface SceneProgress {
  idle: number;
  ground: number;
  tree: number;
  ornaments: number;
  star: number;
  starFlash: number;
  lights: number;
  gifts: number;
  aurora: number;
  sky: number;
  snowIntensity: number;
  spin: number;
}
