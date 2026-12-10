export type StateId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type ColorThemeId = 0 | 1 | 2;

export interface ColorThemeMeta {
  id: ColorThemeId;
  name: string;
}

export const COLOR_THEMES: readonly ColorThemeMeta[] = [
  { id: 0, name: 'Classic' },
  { id: 1, name: 'Ice Cyan' },
  { id: 2, name: 'Warm Gold' },
] as const;

export interface StateMeta {
  id: StateId;
  name: string;
  gesture: string;
  description: string;
}

export const STATES_META: readonly StateMeta[] = [
  {
    id: 0,
    name: 'Chờ khởi động',
    gesture: 'Chờ xòe 1 bàn tay',
    description: 'Đêm tĩnh lặng — xòe 1 bàn tay hoặc bấm 1 để mở màn',
  },
  {
    id: 1,
    name: 'Mặt đất & Tuyết nhẹ',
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
    name: 'Thắp đèn nháy',
    gesture: 'Chụm ngón cái & trỏ (🫰)',
    description: 'Bật hệ thống đèn nháy đa sắc dọc tán cây',
  },
  {
    id: 4,
    name: 'Hộp quà quanh gốc',
    gesture: 'Xòe cả 2 bàn tay',
    description: 'Các hộp quà 3D thắt nơ xuất hiện quanh gốc cây',
  },
  {
    id: 5,
    name: 'Tuần lộc & Bão tuyết',
    gesture: 'Chụm 2 tay trái tim (🫶)',
    description: 'Tuần lộc phát sáng phía trước cây & tăng mật độ tuyết',
  },
  {
    id: 6,
    name: 'Đêm tĩnh lặng',
    gesture: 'Nắm chặt 1 bàn tay (✊)',
    description: 'Dịu ánh sáng, xoay chậm & phủ tông xanh ngọc trầm',
  },
  {
    id: 7,
    name: 'Mưa sao băng',
    gesture: 'Giơ 2 ngón chữ V (✌️)',
    description: 'Vệt sao băng lướt ngang trời & đèn nháy đuổi sóng',
  },
  {
    id: 8,
    name: 'Đổi bảng màu',
    gesture: 'Chụm 5 đầu ngón tay',
    description: 'Chuyển bảng màu Classic ↔ Ice Cyan ↔ Warm Gold',
  },
  {
    id: 9,
    name: 'Cực quang & Lễ hội',
    gesture: '2 tay đưa cao / mở rộng',
    description: 'Dải cực quang gợn sóng & bão tuyết rực rỡ nhất',
  },
] as const;

export type ParticleGroup =
  | 'idle'
  | 'ground'
  | 'tree'
  | 'star'
  | 'lights'
  | 'gifts'
  | 'reindeer'
  | 'meteors'
  | 'aurora'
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
  idle: number;
  ground: number;
  tree: number;
  lights: number;
  gifts: number;
  reindeer: number;
  calm: number;
  meteors: number;
  aurora: number;
  snowIntensity: number;
}
