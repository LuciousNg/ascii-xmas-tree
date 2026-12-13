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
  /** Gift presence: 1 from step 5, fades out on reset. */
  gifts: number;
  /** Seconds since step 5 started (drives the drops and bounces). */
  giftsTime: number;
  /** Aurora strength: rises over AURORA_SECONDS from step 6, fades out on reset. */
  aurora: number;
  /** Seconds since step 6 started. */
  auroraTime: number;
  /** Constellation presence: 1 from step 7, fades out on reset. */
  sky: number;
  /** Seconds since step 7 started (lines, shooting stars). */
  skyTime: number;
  snowIntensity: number;
  /** Spin level 0..1 (see spinLevel): 0 is one turn in 20 s, 1 one turn in 4 s. */
  spin: number;
  /** Theme the tree is turning away from, and how far the new one has spread from the tip, 0..1. */
  themeFrom: number;
  themeSpread: number;
  /** Bumped by every reset, so the renderer drops its loose particles. */
  resetCount: number;
}
