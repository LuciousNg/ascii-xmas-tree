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
  1: { name: 'Open one hand', how: 'One hand, all fingers spread, hold still for half a second', purpose: 'A water drop falls, a sprout comes up' },
  2: { name: 'Open hand + circle', how: 'One hand open, the other draws a circle with its index', purpose: 'The sprout grows into a pine tree' },
  3: { name: 'Pinch', how: 'Touch your thumb tip to your index tip, hold for half a second', purpose: 'A star on top of the tree' },
  4: { name: 'Index circle', how: 'Raise one index finger, draw a full circle within 1.5 seconds', purpose: 'String lights wrap the tree' },
  5: { name: 'Open both hands', how: 'Both hands open and apart, hold for half a second', purpose: 'Gifts around the foot of the tree' },
  6: { name: 'Horns', how: 'Raise index and pinky, fold middle and ring fingers', purpose: 'An aurora in the sky' },
  7: { name: 'Two-hand heart', how: 'Index tips touch at the top, thumb tips touch at the bottom', purpose: 'A surprise in the sky' },
};

/** Available from step 6, in any order. */
export const EXTRA_GUIDE: readonly GuideEntry[] = [
  { name: 'V sign', how: 'Index and middle up; each raise, a new color', purpose: 'Changes the tree color' },
  { name: 'Sprinkle snow', how: 'Hand up, palm or fingers down, move side to side', purpose: 'Snow falls under your hand' },
  { name: 'Wrist shake', how: 'Cupped hand, fingers up, shake the wrist', purpose: 'The tree spins faster' },
];

export const EXTRAS_UNLOCK_NOTE = 'Unlocked after step 6, in any order';
