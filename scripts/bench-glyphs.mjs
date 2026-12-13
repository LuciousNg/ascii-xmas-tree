// Draw-cost comparison for about 5,000 glyph particles on Canvas 2D, plus the real scene.
// Starts Vite, opens the app in headless Chromium (1280x720), and in the page:
//   A. fillText per particle (font and color change as needed, sorted by depth)
//   B. fillText with shadowBlur on the brightest third (the "glow" the old renderer used)
//   C. drawImage from the pre-drawn glyph atlas canvas (src/scenes/spriteAtlas.ts)
//   D. the same atlas frozen into an ImageBitmap, as the app does once the atlas stops changing
//   E. as C, with positions rounded to whole pixels (no resampling when copying)
// For each: the time of the drawing calls, and the time between animation frames (which
// waits for the GPU to keep up).
// Then it runs the real app at step 3 for a few seconds and reads FPS and particle count.
// Everything runs twice: with headless Chromium's default software renderer (SwiftShader),
// and with flags that let it use the machine's GPU, closer to a normal browser.
// Headless Chromium has no real screen: the numbers only compare the methods with each other;
// they do not predict FPS in a normal browser window.
// Usage: node scripts/bench-glyphs.mjs
//        node scripts/bench-glyphs.mjs layers   (only the cost of each scene layer, see below)
// The "layers" mode builds a renderer of its own on an empty page (no intro, no UI, no hand
// tracker) and draws 240 frames each with the scene of steps 4-7 finished and with each extra
// gesture running (color spread, sprinkled snow, spin), reporting ms per frame for the whole
// render and for each new layer alone.

import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 5190 } });
await server.listen();
const url = server.resolvedUrls.local[0];

const MODES = [
  ['phần mềm (SwiftShader)', []],
  ['GPU', ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization']],
];

const LAYERS_ONLY = process.argv.includes('layers');

/** Average ms per frame of each scene layer, with a renderer of its own on an empty page. */
async function benchLayers(browser, mode) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const benchUrl = new URL('bench-layers.html', url).href;
  await page.route(benchUrl, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body style="margin:0;overflow:hidden"><canvas id="c"></canvas></body></html>' }),
  );
  await page.goto(benchUrl, { waitUntil: 'load' });
  const rows = await page.evaluate(async () => {
    const { AsciiRenderer } = await import('/src/asciiRenderer.ts');
    const { meteorSchedule } = await import('/src/scenes/constellationLayer.ts');
    const m = meteorSchedule(10)[0];
    await document.fonts.ready;
    const r = new AsciiRenderer(document.getElementById('c'));
    const base = {
      ground: 1, sprout: 1, tree: 1, growth: 1, star: 1, starFlash: 0, lights: 1,
      gifts: 0, giftsTime: 0, aurora: 0, auroraTime: 0, sky: 0, skyTime: 0, snowIntensity: 0.22, spin: 0,
      themeFrom: 0, themeSpread: 1, resetCount: 0,
    };
    const step6 = { ...base, gifts: 1, giftsTime: 60, aurora: 1, auroraTime: 60 };
    const step7 = { ...step6, sky: 1, skyTime: 6 };
    // [progress, sprinkle x or null]
    const scenes = {
      'Bước 4 (cây, sao, dây đèn)': [base, null],
      'Bước 5 (thêm hộp quà)': [{ ...base, gifts: 1, giftsTime: 60 }, null],
      'Bước 6 (thêm cực quang)': [step6, null],
      'Bước 7 (chòm sao đã nối)': [step7, null],
      'Bước 7 + sao băng': [{ ...step7, skyTime: m.start + m.duration / 2 }, null],
      'Bước 7 + lan màu': [{ ...step7, themeFrom: 1, themeSpread: 0.5 }, null],
      'Bước 7 + rắc tuyết': [step7, 0.5],
      'Bước 7 + xoay cây': [{ ...step7, spin: 1 }, null],
    };
    const nextFrame = () => new Promise((res) => requestAnimationFrame(res));
    // Let the automatic quality settle first (it decides once, after 0.3 s).
    for (let i = 0; i < 60; i++) {
      r.render(1 / 60, step6, 0, null);
      await nextFrame();
    }
    const out = {};
    for (const [name, [p, sprinkle]] of Object.entries(scenes)) {
      // Fill up the particles first (sprinkled snow, spin sparkles).
      for (let i = 0; i < 360; i++) r.render(1 / 60, p, 0, sprinkle);
      let render = 0;
      let gifts = 0;
      let aurora = 0;
      let sky = 0;
      let snow = 0;
      let sparks = 0;
      let frame = 0;
      let last = await nextFrame();
      const N = 240;
      for (let i = 0; i < N + 20; i++) {
        r.render(1 / 60, p, 0, sprinkle);
        const st = r.getStats();
        const now = await nextFrame();
        if (i >= 20) {
          render += st.renderMs;
          gifts += st.giftsMs;
          aurora += st.auroraMs;
          sky += st.skyMs;
          snow += st.sprinkleMs;
          sparks += st.sparksMs;
          frame += now - last;
        }
        last = now;
      }
      const st = r.getStats();
      out[name] = {
        'render tb': +(render / N).toFixed(2),
        'hộp quà tb': +(gifts / N).toFixed(3),
        'cực quang tb': +(aurora / N).toFixed(3),
        'chòm sao, sao băng tb': +(sky / N).toFixed(3),
        'tuyết rắc tb': +(snow / N).toFixed(3),
        'hạt văng tb': +(sparks / N).toFixed(3),
        'khung tb': +(frame / N).toFixed(2),
        'mẫu hộp': st.giftCells,
        'hạt tuyết': st.sprinkleCount,
        'hạt văng': st.sparkCount,
        'ô cây': st.treeParticles,
      };
    }
    return out;
  });
  console.log(`\n== Từng lớp, chế độ vẽ: ${mode}, 1280x720, ms mỗi khung ==`);
  console.table(rows);
  await page.close();
}

try {
for (const [mode, args] of MODES) {
  if (LAYERS_ONLY) {
    const browser = await chromium.launch({ args });
    await benchLayers(browser, mode);
    await browser.close();
    continue;
  }
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);

  const result = await page.evaluate(async () => {
    const { GlyphAtlas, glyphPx, GLYPH_FONT_FAMILY } = await import('/src/scenes/spriteAtlas.ts');
    const N = 5000;
    const W = 1280;
    const H = 720;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { alpha: false });

    // A tree-like cloud: random points in a triangle, sorted far to near.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const chars = ['#', '*', 'o', '+', '.', '^'];
    const colors = Array.from({ length: 10 }, (_, i) => {
      const t = i / 9;
      const mix = (a, b) => Math.round(a + (b - a) * t);
      return `rgb(${mix(11, 124)}, ${mix(61, 224)}, ${mix(46, 163)})`;
    });
    const parts = [];
    for (let i = 0; i < N; i++) {
      const v = rnd();
      const half = v * 0.3 * W * 0.5;
      parts.push({
        x: W / 2 + (rnd() * 2 - 1) * half,
        y: H * 0.15 + v * H * 0.7,
        depth: rnd(),
        c: Math.floor(rnd() * chars.length),
        col: Math.floor(rnd() * colors.length),
        size: 7 + Math.floor(rnd() * 8),
        alpha: 0.4 + 0.6 * rnd(),
      });
    }
    parts.sort((a, b) => b.depth - a.depth);

    const atlas = new GlyphAtlas();
    await document.fonts.load(`600 16px ${GLYPH_FONT_FAMILY}`);
    const charIds = chars.map((c) => atlas.charId(c));
    const colorIds = colors.map((c) => atlas.colorId(c));

    const methods = {
      fillText: () => {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        let font = '';
        for (const p of parts) {
          const f = `600 ${p.size}px ${GLYPH_FONT_FAMILY}`;
          if (f !== font) {
            ctx.font = f;
            font = f;
          }
          ctx.fillStyle = colors[p.col];
          ctx.globalAlpha = p.alpha;
          ctx.fillText(chars[p.c], p.x, p.y);
        }
      },
      fillTextGlow: () => {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        let font = '';
        for (const p of parts) {
          const f = `600 ${p.size}px ${GLYPH_FONT_FAMILY}`;
          if (f !== font) {
            ctx.font = f;
            font = f;
          }
          const glow = p.col >= 7;
          ctx.shadowBlur = glow ? p.size * 0.5 : 0;
          ctx.shadowColor = glow ? colors[p.col] : 'transparent';
          ctx.fillStyle = colors[p.col];
          ctx.globalAlpha = p.alpha;
          ctx.fillText(chars[p.c], p.x, p.y);
        }
        ctx.shadowBlur = 0;
      },
      sprite: () => {
        const img = atlas.canvas;
        for (const p of parts) {
          const id = atlas.sprite(charIds[p.c], colorIds[p.col], glyphPx(p.size), p.col >= 7 ? 1 : 0);
          const w = atlas.sw[id];
          const h = atlas.sh[id];
          ctx.globalAlpha = p.alpha;
          ctx.drawImage(img, atlas.sx[id], atlas.sy[id], w, h, p.x - w / 2, p.y - h / 2, w, h);
        }
      },
      spriteBitmap: () => {
        for (const p of parts) {
          const id = atlas.sprite(charIds[p.c], colorIds[p.col], glyphPx(p.size), p.col >= 7 ? 1 : 0);
          const w = atlas.sw[id];
          const h = atlas.sh[id];
          ctx.globalAlpha = p.alpha;
          ctx.drawImage(bitmap, atlas.sx[id], atlas.sy[id], w, h, p.x - w / 2, p.y - h / 2, w, h);
        }
      },
      spriteInt: () => {
        const img = atlas.canvas;
        for (const p of parts) {
          const id = atlas.sprite(charIds[p.c], colorIds[p.col], glyphPx(p.size), p.col >= 7 ? 1 : 0);
          const w = atlas.sw[id];
          const h = atlas.sh[id];
          ctx.globalAlpha = p.alpha;
          ctx.drawImage(img, atlas.sx[id], atlas.sy[id], w, h, Math.round(p.x - w / 2), Math.round(p.y - h / 2), w, h);
        }
      },
    };

    // Two measures per method, on a canvas shown in the page:
    //  js: time of the drawing calls alone;
    //  frame: time between animation frames while drawing every frame, which waits for the
    //  GPU to keep up (reading pixels back instead would move the canvas to the CPU).
    canvas.style.cssText = 'position:fixed;inset:0;z-index:99';
    document.body.appendChild(canvas);
    const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
    const stats = (list) => {
      const s = [...list].sort((a, b) => a - b);
      return {
        mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(2),
        median: +s[s.length >> 1].toFixed(2),
      };
    };
    // Fill the atlas once, then freeze it into an ImageBitmap for spriteBitmap.
    methods.sprite();
    const bitmap = await createImageBitmap(atlas.canvas);
    const out = {};
    for (const [name, draw] of Object.entries(methods)) {
      const js = [];
      const frame = [];
      let last = await nextFrame();
      for (let f = 0; f < 140; f++) {
        const t0 = performance.now();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#070B1A';
        ctx.fillRect(0, 0, W, H);
        draw();
        const t1 = performance.now();
        const now = await nextFrame();
        if (f >= 20) {
          js.push(t1 - t0);
          frame.push(now - last);
        }
        last = now;
      }
      const a = stats(js);
      const b = stats(frame);
      out[name] = { 'js tb': a.mean, 'js trung vị': a.median, 'khung tb': b.mean, 'khung trung vị': b.median };
    }
    canvas.remove();
    return out;
  });

  console.log(`\n== Chế độ vẽ: ${mode} ==`);
  console.log('Khoảng 5.000 hạt, 1280x720, ms mỗi khung (js: lệnh vẽ; khung: giữa hai lần requestAnimationFrame):');
  console.table(result);

  // The real scene at step 3 (tree, baubles, star), real time, debug panel on. Reload first:
  // the slow benchmark above would have made the app lower its particle count already.
  await page.reload({ waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    document.getElementById('intro').hidden = true;
    document.body.classList.remove('is-intro');
  });
  for (const k of ['d', '3']) await page.keyboard.press(k);
  await page.waitForTimeout(8000);
  const info = await page.evaluate(() => document.querySelector('.debug-info')?.textContent ?? '');
  console.log('Cảnh thật ở bước 3 sau 8 giây (bảng debug, đã qua tự giảm hạt):');
  console.log(info.split('\n').slice(0, 2).join('\n'));
  await browser.close();
}
console.log('\nChỉ dùng để so sánh tương đối: Chromium headless, không có màn hình thật.');
} finally {
  await server.close();
}
