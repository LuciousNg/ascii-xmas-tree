/**
 * Gesture thresholds. Starting values, not yet measured on real cameras.
 * Distances marked "Palm" are in palm units (wrist to middle-finger knuckle),
 * values marked "Y" are fractions of the camera frame height (0 = top).
 * The debug panel (key D) edits this object live.
 */
export const GESTURE_CONFIG = {
  // Shared timing
  holdMs: 500,
  missGraceMs: 150,
  stepCooldownMs: 1000,
  poseGraceMs: 200,

  // Finger shape
  extendRatio: 1.1,
  extendMinPalm: 0.5,
  pinchMaxPalm: 0.35,
  victorySpreadPalm: 0.24,

  // Steps 2 and 4: index fingertip draws a full circle
  circleWindowMs: 1500,
  circleTurns: 1,
  circleMinRadiusPalm: 0.2,

  // Step 5: two open hands, any height, not overlapping. Overlap = shared area of the two
  // hands' bounding boxes divided by the smaller box (0 = apart, 1 = one fully covers the other).
  handOverlapMax: 0.3,

  // Step 6: horns (index and pinky extended, middle and ring folded; thumb ignored).
  // Middle and ring count as folded when wrist-to-tip < wrist-to-middle-joint times this.
  hornsCurlMaxRatio: 1,

  // Step 7: two-hand heart
  heartTipMaxPalm: 0.6,
  heartIndexAboveThumbPalm: 0.25,
  heartLossGraceMs: 500,
  heartMinSeenMs: 300,

  // Extra: V sign
  victoryRearmMs: 300,

  // Extra: sprinkle snow. Hand raised (wrist above this Y), at least this many fingers not
  // folded, and either the fingers point down (wrist -> middle knuckle, vertical part of the unit
  // vector) or the palm lies flat facing down (palm normal, vertical part, from MediaPipe depth).
  sprinkleHoldMs: 300,
  sprinkleWristMaxY: 0.6,
  sprinkleDownMin: 0.25,
  sprinkleLooseMin: 2,
  sprinkleFlatMin: 0.6,

  // Extra: shake wrist to spin the tree
  spinWindowMs: 2000,
  spinReversals: 3,
  spinAmplitudePalm: 0.3,
  spinUpMin: 0.35,
  spinReleaseMs: 700,
};

export type GestureConfig = typeof GESTURE_CONFIG;
