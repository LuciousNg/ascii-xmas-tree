export type StateId = 1 | 2 | 3 | 4 | 5;

export interface StateMeta {
  id: StateId;
  name: string;
  gesture: string;
  description: string;
}

export const STATES_META: readonly StateMeta[] = [
  {
    id: 1,
    name: 'Mặt đất',
    gesture: 'Xòe 1 bàn tay',
    description: 'Đĩa tròn đồng tâm xoay nhẹ & tuyết rơi lác đác',
  },
  {
    id: 2,
    name: 'Dựng cây thông',
    gesture: '1 tay xòe + 1 tay giơ/xoay ngón trỏ',
    description: 'Luồng hạt xoắn ốc dựng cây thông 3D & ngôi sao đỉnh',
  },
  {
    id: 3,
    name: 'Thắp sáng & Trang trí',
    gesture: 'Chụm ngón cái & trỏ (🫰)',
    description: 'Bật hệ thống đèn nháy đa sắc dọc tán cây',
  },
  {
    id: 4,
    name: 'Hộp quà',
    gesture: 'Xòe cả 2 bàn tay',
    description: 'Các hộp quà 3D thắt nơ xuất hiện quanh gốc cây',
  },
  {
    id: 5,
    name: 'Tuần lộc & Bão tuyết',
    gesture: 'Chụm 2 tay trái tim (🫶)',
    description: 'Tuần lộc phát sáng rực rỡ giữa bão tuyết đêm đông',
  },
] as const;

export type ParticleGroup =
  | 'ground'
  | 'tree'
  | 'star'
  | 'lights'
  | 'gifts'
  | 'reindeer'
  | 'snow';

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
  ground: number;
  tree: number;
  lights: number;
  gifts: number;
  reindeer: number;
  snowIntensity: number;
}
