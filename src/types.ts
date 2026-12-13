export type StateId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const LAST_SEQUENTIAL_STATE: StateId = 6;
export const FINAL_STATE: StateId = 7;

export type ColorThemeId = 0 | 1 | 2 | 3 | 4;

export interface ColorThemeMeta {
  id: ColorThemeId;
  name: string;
  /** Foliage color deep inside the tree, near the trunk. */
  inner: string;
  /** Foliage color at the branch tips. */
  outer: string;
}

export const COLOR_THEMES: readonly ColorThemeMeta[] = [
  { id: 0, name: 'Xanh lá', inner: '#0B3D2E', outer: '#7CE0A3' },
  { id: 1, name: 'Xanh băng', inner: '#0B2B40', outer: '#8ED8F8' },
  { id: 2, name: 'Hồng phấn', inner: '#40112C', outer: '#F7A6D2' },
  { id: 3, name: 'Vàng kim', inner: '#3D2A08', outer: '#F5D27C' },
  { id: 4, name: 'Tím', inner: '#25103F', outer: '#C6A6F7' },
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

/** Placeholder layers for steps 4-6 (G4 replaces them). */
export type ParticleGroup = 'lights' | 'gifts' | 'aurora';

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
  /** Ground, grass and sprout presence: fades in at step 1, out on reset. */
  ground: number;
  /** Step 1 timeline, 0 to 1 over SPROUT_SECONDS (drop, ripples, ground, sprout). */
  sprout: number;
  /** Tree presence: fades in at step 2, out on reset. */
  tree: number;
  /** Step 2 timeline, 0 to 1 over GROWTH_SECONDS (spiral sweep, then the baubles). */
  growth: number;
  star: number;
  starFlash: number;
  lights: number;
  gifts: number;
  aurora: number;
  sky: number;
  snowIntensity: number;
  spin: number;
}
