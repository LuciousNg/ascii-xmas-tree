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
  /** Name of the scene once this step is done. Gesture texts live in gestureGuide.ts. */
  name: string;
}

export const STATES_META: readonly StateMeta[] = [
  { id: 0, name: 'Đêm tĩnh lặng' },
  { id: 1, name: 'Mầm cây' },
  { id: 2, name: 'Cây thông' },
  { id: 3, name: 'Ngôi sao' },
  { id: 4, name: 'Dây đèn' },
  { id: 5, name: 'Hộp quà' },
  { id: 6, name: 'Cực quang' },
  { id: 7, name: 'Bất ngờ' },
] as const;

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
