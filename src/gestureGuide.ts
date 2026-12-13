import { StateId } from './types';

/**
 * Text shown to the user for every gesture: the side tab, the gesture list overlay
 * and the debug labels all read from here. The step 7 result stays vague on purpose.
 */
export interface GuideEntry {
  /** Short gesture name. */
  name: string;
  /** How to make it, in words. */
  how: string;
  /** What it does on screen. */
  purpose: string;
}

export type StepWithGesture = Exclude<StateId, 0>;

export const STEP_GUIDE: Record<StepWithGesture, GuideEntry> = {
  1: { name: 'Xòe 1 bàn tay', how: 'Một bàn tay xòe hết ngón, giữ yên nửa giây', purpose: 'Giọt nước rơi, mầm cây nhú lên' },
  2: { name: 'Xòe tay, xoay ngón trỏ', how: 'Một tay xòe, tay kia xoay ngón trỏ đủ một vòng', purpose: 'Mầm lớn thành cây thông' },
  3: { name: 'Chụm ngón cái và trỏ', how: 'Chạm đầu ngón cái vào đầu ngón trỏ, giữ nửa giây', purpose: 'Ngôi sao trên đỉnh cây' },
  4: { name: 'Xoay ngón trỏ', how: 'Giơ một ngón trỏ, vẽ đủ một vòng trong 1,5 giây', purpose: 'Dây đèn quấn quanh cây' },
  5: { name: 'Xòe cả 2 bàn tay', how: 'Xòe hai tay tách rời nhau, giữ nửa giây', purpose: 'Hộp quà quanh gốc cây' },
  6: { name: 'Hình sừng', how: 'Giơ ngón trỏ và út, co ngón giữa và áp út', purpose: 'Cực quang trên bầu trời' },
  7: { name: 'Trái tim hai tay', how: 'Hai ngón trỏ chạm ở trên, hai ngón cái chạm ở dưới', purpose: 'Một bất ngờ trên bầu trời' },
};

/** Available from step 6, in any order. */
export const EXTRA_GUIDE: readonly GuideEntry[] = [
  { name: 'Chữ V', how: 'Giơ ngón trỏ và giữa, mỗi lần giơ đổi một màu', purpose: 'Đổi màu cây' },
  { name: 'Rắc tuyết', how: 'Giơ tay cao, úp bàn tay hoặc chúc ngón xuống, di sang trái phải', purpose: 'Tuyết rơi theo tay' },
  { name: 'Lắc cổ tay', how: 'Khum tay, ngón hướng lên, lắc cổ tay qua lại', purpose: 'Cây quay nhanh hơn' },
];

export const EXTRAS_UNLOCK_NOTE = 'Mở sau bước 6, làm theo thứ tự bất kỳ';
