// Pre-drawn glyphs: every (glyph, color, size, glow) combination is drawn once into one
// atlas canvas and then copied with drawImage, which is far cheaper than fillText per particle.

export const GLYPH_FONT_FAMILY = "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace";
export const MIN_GLYPH_PX = 4;
export const MAX_GLYPH_PX = 96;

/** Sizes above 16 px are rounded to even numbers to keep the atlas small. */
export function glyphPx(size: number): number {
  const px = Math.round(size);
  if (px <= MIN_GLYPH_PX) return MIN_GLYPH_PX;
  if (px >= MAX_GLYPH_PX) return MAX_GLYPH_PX;
  return px <= 16 ? px : px & ~1;
}

export class GlyphAtlas {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly chars: string[] = [];
  private readonly charIds = new Map<string, number>();
  private readonly colors: string[] = [];
  private readonly colorIds = new Map<string, number>();
  private readonly cache = new Map<number, number>();

  // Sprite rectangles and anchor offsets, by sprite id.
  public sx: number[] = [];
  public sy: number[] = [];
  public sw: number[] = [];
  public sh: number[] = [];

  private shelfX = 0;
  private shelfY = 0;
  private shelfH = 0;
  private full = false;
  /** Bumped whenever the atlas pixels change. */
  private version = 0;
  private bitmap: ImageBitmap | null = null;
  private bitmapVersion = -1;
  private snapshotPending = false;

  constructor(size = 2048) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create the glyph atlas');
    this.ctx = ctx;
  }

  public charId(c: string): number {
    let id = this.charIds.get(c);
    if (id === undefined) {
      id = this.chars.length;
      this.chars.push(c);
      this.charIds.set(c, id);
    }
    return id;
  }

  public colorId(c: string): number {
    let id = this.colorIds.get(c);
    if (id === undefined) {
      id = this.colors.length;
      this.colors.push(c);
      this.colorIds.set(c, id);
    }
    return id;
  }

  public spriteCount(): number {
    return this.sx.length;
  }

  /** True when the atlas ran out of room; call clear() before the next frame. */
  public isFull(): boolean {
    return this.full;
  }

  /**
   * What to draw from: a frozen ImageBitmap copy once the atlas has stopped changing (Chrome
   * copies from it much faster than from a canvas), the canvas itself while it is changing.
   */
  public source(): CanvasImageSource {
    return this.bitmap && this.bitmapVersion === this.version ? this.bitmap : this.canvas;
  }

  /** Call after each frame: takes a new ImageBitmap copy when the atlas has changed. */
  public refreshSnapshot(): void {
    if (this.snapshotPending || this.bitmapVersion === this.version || typeof createImageBitmap !== 'function') return;
    const v = this.version;
    this.snapshotPending = true;
    createImageBitmap(this.canvas).then(
      (bmp) => {
        this.snapshotPending = false;
        if (v !== this.version) {
          bmp.close();
          return;
        }
        this.bitmap?.close();
        this.bitmap = bmp;
        this.bitmapVersion = v;
      },
      () => {
        this.snapshotPending = false;
      }
    );
  }

  /** Forget every sprite (after the font loads, or when the atlas is full). Ids stay valid. */
  public clear(): void {
    this.version++;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.cache.clear();
    this.sx = [];
    this.sy = [];
    this.sw = [];
    this.sh = [];
    this.shelfX = 0;
    this.shelfY = 0;
    this.shelfH = 0;
    this.full = false;
  }

  /** A shaded glass ball (the red baubles) of diameter `px`, with a soft glow. */
  public ball(colorId: number, px: number): number {
    const key = -1 - (colorId * 128 + px);
    const hit = this.cache.get(key);
    if (hit !== undefined) return hit;
    const pad = Math.ceil(px * 0.45);
    const size = px + pad * 2;
    const spot = this.reserve(size, size);
    if (!spot) return -1;
    const [x, y] = spot;
    const ctx = this.ctx;
    const color = this.colors[colorId];
    const c = x + size / 2;
    const m = y + size / 2;
    const r = px / 2;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = px * 0.5;
    const body = ctx.createRadialGradient(c - r * 0.35, m - r * 0.35, r * 0.1, c, m, r);
    body.addColorStop(0, '#FF9AA6');
    body.addColorStop(0.45, color);
    body.addColorStop(1, '#5E0A16');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(c, m, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return this.addSprite(key, x, y, size, size);
  }

  private reserve(w: number, h: number): [number, number] | null {
    if (this.full) return null;
    if (this.shelfX + w > this.canvas.width) {
      this.shelfX = 0;
      this.shelfY += this.shelfH + 1;
      this.shelfH = 0;
    }
    if (this.shelfY + h > this.canvas.height) {
      this.full = true;
      return null;
    }
    const spot: [number, number] = [this.shelfX, this.shelfY];
    this.shelfX += w + 1;
    this.shelfH = Math.max(this.shelfH, h);
    return spot;
  }

  private addSprite(key: number, x: number, y: number, w: number, h: number): number {
    this.version++;
    const id = this.sx.length;
    this.sx.push(x);
    this.sy.push(y);
    this.sw.push(w);
    this.sh.push(h);
    this.cache.set(key, id);
    return id;
  }

  /**
   * Sprite id for a glyph at `px` device pixels (use glyphPx), or -1 when the atlas is full.
   * glow 0: crisp glyph only; 1-3: a soft halo of increasing size behind the crisp glyph.
   */
  public sprite(charId: number, colorId: number, px: number, glow: number): number {
    const key = ((charId * 1024 + colorId) * 128 + px) * 4 + glow;
    const hit = this.cache.get(key);
    if (hit !== undefined) return hit;

    const pad = glow > 0 ? Math.ceil(px * (0.25 + 0.2 * glow)) : 1;
    const w = Math.ceil(px * 0.72) + pad * 2;
    const h = Math.ceil(px * 1.15) + pad * 2;
    const spot = this.reserve(w, h);
    if (!spot) return -1;
    const [x, y] = spot;

    const ctx = this.ctx;
    const color = this.colors[colorId];
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.font = `600 ${px}px ${GLYPH_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    if (glow > 0) {
      ctx.shadowColor = color;
      ctx.shadowBlur = px * (0.2 + 0.18 * glow);
      ctx.globalAlpha = 0.55 + 0.12 * glow;
      ctx.fillText(this.chars[charId], cx, cy);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
    }
    ctx.globalAlpha = 1;
    ctx.fillText(this.chars[charId], cx, cy);
    ctx.restore();
    return this.addSprite(key, x, y, w, h);
  }
}
