// The character grid every scene layer draws into, and the camera that maps world points
// onto it. Each cell keeps only its nearest glyph (a depth buffer), so whatever stands behind
// the tree is hidden by it, like in a terminal: one character per cell, nothing overlaps.

/** Cell width over cell height. */
export const CELL_ASPECT = 0.6;
/**
 * Rows over the window height at full quality: about 5.8 px a row, 100 to 150. Readable glyphs,
 * and about a sixth fewer cells to draw than at 5.2 px, which keeps the frame rate up.
 */
export function gridRows(height: number): number {
  return Math.max(100, Math.min(150, Math.round(height / 5.8)));
}

// Camera: a little above the tree, looking slightly down.
export const CAM_DIST = 700;
export const TILT = 0.2;
const COS_T = Math.cos(TILT);
const SIN_T = Math.sin(TILT);

export const KIND_NONE = 0;
export const KIND_GROUND = 1;
export const KIND_TREE = 2;
export const KIND_OTHER = 3;

/** Perspective camera; points are in world units, results in CSS pixels. */
export class Camera {
  public cx = 0;
  public cy = 0;
  /** World units to CSS px at the camera distance. */
  public unitPx = 1;
  public fov = 1;
  /** Tree rotation around its axis. */
  public rotY = 0;

  // Results of the last project() call.
  public sx = 0;
  public sy = 0;
  public depth = 0;
  /** Rotated z before the tilt: positive toward the viewer. */
  public front = 0;

  // Results of the last groundAt() call.
  public gx = 0;
  public gz = 0;
  public gDepth = 0;

  /**
   * Fits the camera so a tree of `treeHeight` (world) takes `share` of the window height with
   * its foot at `footY` (0..1 from the top), unless the window is too narrow for `treeWidth`.
   */
  public fit(width: number, height: number, treeHeight: number, treeWidth: number, baseY: number, share = 0.7, footY = 0.885): void {
    const byHeight = (share * height) / (treeHeight * COS_T);
    const byWidth = (0.9 * width) / (treeWidth * 1.12);
    this.unitPx = Math.min(byHeight, byWidth);
    this.fov = this.unitPx * CAM_DIST;
    this.cx = width * 0.5;
    this.cy = footY * height + baseY * COS_T * this.unitPx;
  }

  /** World point to CSS px; `spin` applies the tree rotation. False when behind the camera. */
  public project(x: number, y: number, z: number, spin: boolean): boolean {
    let rx = x;
    let rz1 = z;
    if (spin) {
      const c = Math.cos(this.rotY);
      const s = Math.sin(this.rotY);
      rx = x * c - z * s;
      rz1 = x * s + z * c;
    }
    return this.projectView(rx, y, rz1);
  }

  /** Like project() for a point already turned with the tree (view x, world y, view z). */
  public projectView(rx: number, y: number, rz1: number): boolean {
    const ry = y * COS_T - rz1 * SIN_T;
    const depth = CAM_DIST - (y * SIN_T + rz1 * COS_T);
    if (depth <= 60) return false;
    const scale = this.fov / depth;
    this.sx = this.cx + rx * scale;
    this.sy = this.cy - ry * scale;
    this.depth = depth;
    this.front = rz1;
    return true;
  }

  /** Where the ray through screen point (sx, sy) meets the plane y = y0. False above the horizon. */
  public groundAt(sx: number, sy: number, y0: number): boolean {
    const a = (this.cy - sy) / this.fov;
    const den = SIN_T - a * COS_T;
    if (den <= 1e-4) return false;
    const z = (y0 * COS_T - a * (CAM_DIST - y0 * SIN_T)) / den;
    const depth = CAM_DIST - y0 * SIN_T - z * COS_T;
    if (depth <= 60) return false;
    this.gx = ((sx - this.cx) * depth) / this.fov;
    this.gz = z;
    this.gDepth = depth;
    return true;
  }
}

/** Fixed-size character grid with a depth buffer. */
export class CellGrid {
  public cols = 0;
  public rows = 0;
  /** Cell size in CSS px. */
  public cw = 1;
  public ch = 1;

  public depth = new Float32Array(0);
  public char = new Int16Array(0);
  public color = new Int16Array(0);
  public alpha = new Float32Array(0);
  public glow = new Uint8Array(0);
  public kind = new Uint8Array(0);
  /** 1 where a glyph covers a cell of the cached ground (the ground glyph must be cleared). */
  public overGround = new Uint8Array(0);
  /** Cells written this frame (not counting the cached ground). */
  public used = new Int32Array(0);
  public n = 0;

  /** Ground depth per cell (Infinity where the ground has no glyph); copied in by clear(). */
  public groundDepth = new Float32Array(0);

  /** Sizes the grid for a window; `scale` > 1 makes cells bigger (fewer cells, faster). */
  public resize(width: number, height: number, scale = 1, rows = gridRows(height)): void {
    this.ch = (height / rows) * scale;
    this.cw = this.ch * CELL_ASPECT;
    this.cols = Math.ceil(width / this.cw);
    this.rows = Math.ceil(height / this.ch);
    const size = this.cols * this.rows;
    this.depth = new Float32Array(size);
    this.char = new Int16Array(size);
    this.color = new Int16Array(size);
    this.alpha = new Float32Array(size);
    this.glow = new Uint8Array(size);
    this.kind = new Uint8Array(size);
    this.overGround = new Uint8Array(size);
    this.used = new Int32Array(size);
    this.groundDepth = new Float32Array(size).fill(Infinity);
    this.n = 0;
    this.clear();
  }

  public clear(): void {
    const gd = this.groundDepth;
    this.depth.set(gd);
    const kind = this.kind;
    for (let i = 0; i < kind.length; i++) kind[i] = gd[i] === Infinity ? KIND_NONE : KIND_GROUND;
    for (let k = 0; k < this.n; k++) this.overGround[this.used[k]] = 0;
    this.n = 0;
  }

  /** Writes a glyph if it is nearer than what the cell holds. Returns true when written. */
  public plot(col: number, row: number, depth: number, char: number, color: number, alpha: number, glow: number, kind: number): boolean {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows || alpha <= 0.01) return false;
    const i = row * this.cols + col;
    if (depth >= this.depth[i]) return false;
    const was = this.kind[i];
    if (was === KIND_NONE || was === KIND_GROUND) {
      this.used[this.n++] = i;
      if (was === KIND_GROUND) this.overGround[i] = 1;
    }
    this.depth[i] = depth;
    this.char[i] = char;
    this.color[i] = color;
    this.alpha[i] = alpha > 1 ? 1 : alpha;
    this.glow[i] = glow;
    this.kind[i] = kind;
    return true;
  }

  /** True when plotAt(sx, sy, depth, ...) with a visible alpha would write: lets callers skip work. */
  public accepts(sx: number, sy: number, depth: number): boolean {
    const col = Math.floor(sx / this.cw);
    const row = Math.floor(sy / this.ch);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return false;
    return depth < this.depth[row * this.cols + col];
  }

  /** plot() at a point in CSS px. */
  public plotAt(sx: number, sy: number, depth: number, char: number, color: number, alpha: number, glow: number, kind: number): boolean {
    return this.plot(Math.floor(sx / this.cw), Math.floor(sy / this.ch), depth, char, color, alpha, glow, kind);
  }

  /** Cells of a kind written this frame. */
  public count(kind: number): number {
    let c = 0;
    for (let k = 0; k < this.n; k++) if (this.kind[this.used[k]] === kind) c++;
    return c;
  }
}

/** Integer hash to [0, 1). */
export function hash01(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1). */
export function valueNoise(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash01(xi, yi, seed);
  const b = hash01(xi + 1, yi, seed);
  const c = hash01(xi, yi + 1, seed);
  const d = hash01(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
