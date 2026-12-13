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
  1: {
    name: 'Xòe 1 bàn tay',
    how: 'Đưa đúng một bàn tay vào khung hình, xòe hết các ngón, giữ yên nửa giây.',
    purpose: 'Giọt nước rơi xuống, mầm cây thông nhú lên.',
  },
  2: {
    name: 'Xòe tay và xoay ngón trỏ',
    how: 'Một tay xòe, tay kia giơ ngón trỏ và vẽ đủ một vòng tròn trong khoảng 1,5 giây.',
    purpose: 'Mầm cây lớn dần thành cây thông.',
  },
  3: {
    name: 'Chụm ngón cái và ngón trỏ',
    how: 'Chạm đầu ngón cái vào đầu ngón trỏ, giữ nửa giây.',
    purpose: 'Ngôi sao hiện lên trên đỉnh cây.',
  },
  4: {
    name: 'Xoay ngón trỏ',
    how: 'Giơ một ngón trỏ, các ngón khác co, vẽ đủ một vòng tròn trong khoảng 1,5 giây.',
    purpose: 'Dây đèn nhiều màu quấn quanh cây.',
  },
  5: {
    name: 'Xòe cả 2 bàn tay',
    how: 'Xòe hai bàn tay, để hai tay tách nhau không chồng lên nhau, giữ nửa giây.',
    purpose: 'Hộp quà xuất hiện quanh gốc cây.',
  },
  6: {
    name: 'Hình sừng',
    how: 'Một tay giơ ngón trỏ và ngón út, co ngón giữa và ngón áp út, giữ nửa giây.',
    purpose: 'Cực quang hiện trên bầu trời.',
  },
  7: {
    name: 'Trái tim hai tay',
    how: 'Chạm hai đầu ngón trỏ ở trên, hai đầu ngón cái ở dưới, tạo hình trái tim, giữ nửa giây.',
    purpose: 'Một bất ngờ trên bầu trời.',
  },
};

/** Available from step 6, in any order. */
export const EXTRA_GUIDE: readonly GuideEntry[] = [
  {
    name: 'Chữ V',
    how: 'Giơ ngón trỏ và ngón giữa tách nhau, các ngón khác co. Thả tay rồi giơ lại để đổi tiếp.',
    purpose: 'Đổi màu cây thông.',
  },
  {
    name: 'Rắc tuyết',
    how: 'Đưa một tay lên cao, các ngón chúc xuống như đang rắc, di tay sang trái hoặc phải.',
    purpose: 'Tuyết lấp lánh rơi từ trên trời xuống theo tay.',
  },
  {
    name: 'Lắc cổ tay',
    how: 'Một tay, các ngón hơi khum và hướng lên, lắc cổ tay qua lại vài lần.',
    purpose: 'Cây thông quay nhanh hơn.',
  },
];

export const EXTRAS_UNLOCK_NOTE = 'Mở sau khi có cực quang, làm theo thứ tự bất kỳ.';
