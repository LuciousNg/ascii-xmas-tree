// Scene screenshots for steps 0-7 and the extra gestures (sprinkle, spin, color change).
// Starts Vite, opens the page in headless Chromium with a fake clock (so every shot lands on
// the same moment of each animation), jumps between steps with the debug keys and saves
// shots/scene-<size>-<moment>.png. Also checks that the page never scrolls.
// Usage: node scripts/check-scenes.mjs

import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const shotsDir = resolve(root, 'shots');
const VIEWPORTS = [
  [1280, 720],
  [1366, 768],
  [1920, 1080],
];

/** [name, debug key to press first (or null), milliseconds to run after it]. */
const MOMENTS = [
  ['0', '0', 1500],
  ['1-dau', '1', 450],
  ['1-giua', null, 1050],
  ['1-cuoi', null, 1700],
  ['2-dau', '2', 500],
  ['2-giua', null, 1300],
  ['2-cuoi', null, 2400],
  ['3-loe', '3', 170],
  ['3-sau-loe', null, 1400],
];

/** Step 4 (light string), shot after the theme check so step 3 shots stay together. */
const MOMENTS_4 = [
  ['4-giua', '4', 1800],
  ['4-cuoi', null, 2600],
];

function showMainUi() {
  const intro = document.getElementById('intro');
  intro.hidden = true;
  document.body.classList.remove('is-intro');
}

const server = await createServer({ root, logLevel: 'error', server: { port: 5190 } });
await server.listen();
const url = server.resolvedUrls.local[0];
await mkdir(shotsDir, { recursive: true });

const browser = await chromium.launch();
const problems = [];
try {
  for (const [w, h] of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    // Headless Chromium sometimes fails or stalls on one capture of the animated canvas; retry it.
    const shoot = page.screenshot.bind(page);
    page.screenshot = async (opts) => {
      for (let tries = 1; ; tries++) {
        try {
          return await shoot({ timeout: 15000, ...opts });
        } catch (err) {
          if (tries >= 3) throw err;
          await page.clock.runFor(16);
        }
      }
    };
    page.on('pageerror', (e) => problems.push(`${w}x${h}: lỗi trang: ${e.message}`));
    await page.clock.install();
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(showMainUi);
    await page.clock.runFor(300);

    for (const [name, key, ms] of MOMENTS) {
      if (key !== null) {
        // Debug keys work only while the debug panel is on; hide it again for the shot.
        for (const k of ['d', key, 'd']) await page.keyboard.press(k);
      }
      await page.clock.runFor(ms);
      await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-${name}.png`) });
    }
    // Close-up of the middle of the tree: the glyphs must stay readable under the bloom.
    await page.screenshot({
      path: resolve(shotsDir, `scene-${w}x${h}-3-can-canh.png`),
      clip: { x: w / 2 - 160, y: h * 0.5 - 120, width: 320, height: 240 },
    });
    // Close-ups of the star and of the foot (trunk, lowest tier, ground).
    await page.screenshot({
      path: resolve(shotsDir, `scene-${w}x${h}-3-sao.png`),
      clip: { x: w / 2 - 120, y: h * 0.02, width: 240, height: h * 0.2 },
    });
    await page.screenshot({
      path: resolve(shotsDir, `scene-${w}x${h}-3-goc.png`),
      clip: { x: w / 2 - 220, y: h * 0.72, width: 440, height: h * 0.28 },
    });

    // The tree takes a new color as soon as the theme changes (theme button, from step 2).
    await page.click('#btn-theme');
    await page.clock.runFor(100);
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-3-mau-2.png`) });

    // Back to the first theme, then the light string.
    for (let i = 0; i < 4; i++) await page.click('#btn-theme');
    for (const [name, key, ms] of MOMENTS_4) {
      if (key !== null) for (const k of ['d', key, 'd']) await page.keyboard.press(k);
      await page.clock.runFor(ms);
      await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-${name}.png`) });
    }

    // Step 5: one shot just after each box lands (boxes 150 ms apart, 0.3 s fall), then settled.
    for (const k of ['d', '5', 'd']) await page.keyboard.press(k);
    let at = 0;
    for (let i = 0; i < 8; i++) {
      const t = i * 150 + 320;
      await page.clock.runFor(t - at);
      at = t;
      await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-5-hop-${i + 1}.png`) });
    }
    await page.clock.runFor(2000);
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-5-xong.png`) });
    await page.screenshot({
      path: resolve(shotsDir, `scene-${w}x${h}-5-goc.png`),
      clip: { x: w * 0.3, y: h * 0.62, width: w * 0.4, height: h * 0.38 },
    });
    // The boxes turn with the tree: a quarter turn later.
    await page.clock.runFor(5000);
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-5-xoay.png`) });

    // Step 6: the aurora at its start, halfway, done, and held.
    for (const k of ['d', '6', 'd']) await page.keyboard.press(k);
    for (const [name, ms] of [['6-dau', 400], ['6-giua', 1100], ['6-cuoi', 1700], ['6-giu', 6000]]) {
      await page.clock.runFor(ms);
      await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-${name}.png`) });
    }
    await page.screenshot({
      path: resolve(shotsDir, `scene-${w}x${h}-6-trang.png`),
      clip: { x: w * 0.6, y: 0, width: w * 0.4, height: h * 0.5 },
    });

    // The test hook exists only while the debug panel is on; keep a reference, then hide the panel.
    await page.keyboard.press('d');
    await page.evaluate(() => (window.__t = window.__xmasTest));
    await page.keyboard.press('d');
    const hook = (code, arg) => page.evaluate(code, arg);

    // Figures for this size (each play picks two at random; fixed here so the shots compare).
    const pick = { 1280: [0, 1], 1366: [5, 9], 1920: [8, 4] }[w] ?? [0, 1];
    await hook((ids) => window.__t.setConstellations(ids), pick);

    // Before step 7: the figures' stars sit among the others, nothing joins them yet.
    const box = await page.evaluate(() => {
      const pts = window.__t.sky().flatMap((f) => f.points);
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const tab = document.getElementById('side-tab').getBoundingClientRect();
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys), tabRight: tab.right };
    });
    if (box.left < box.tabRight + 24) problems.push(`${w}x${h}: chòm sao cách tab ${Math.round(box.left - box.tabRight)}px (cần ít nhất 24px)`);
    const orionClip = {
      x: Math.max(0, box.left - 60),
      y: Math.max(0, box.top - 40),
      width: Math.min(w, box.right + 60) - Math.max(0, box.left - 60),
      height: box.bottom - box.top + 80,
    };
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-6-chom-sao.png`), clip: orionClip });

    // Step 7: the lines run (halfway), then the figure is complete.
    await hook(() => window.__t.setState(7));
    await page.clock.runFor(1500);
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-7-giua.png`) });
    await page.clock.runFor(2000);
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-7-xong.png`) });
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-7-chom-sao.png`), clip: orionClip });

    // A shooting star halfway through its flight.
    const wait = await page.evaluate(async () => {
      const { meteorSchedule } = await import('/src/scenes/constellationLayer.ts');
      const now = window.__t.progress().skyTime;
      const m = meteorSchedule(now + 60).find((x) => x.start > now);
      return Math.round((m.start + m.duration * 0.45 - now) * 1000);
    });
    await page.clock.runFor(Math.max(16, wait));
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-7-sao-bang.png`) });

    // Color change spreading from the tip (button and V sign take the same path), then done.
    await hook(() => window.__t.changeTheme());
    await page.clock.runFor(450);
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-mau-dang-lan.png`) });
    await page.clock.runFor(900);
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-mau-xong.png`) });

    // Sprinkled snow at 25% and 75% across, then the hand goes down.
    for (const x of [0.25, 0.75]) {
      await hook((v) => window.__t.setSprinkle(v), x);
      await page.clock.runFor(3500);
      await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-tuyet-${Math.round(x * 100)}.png`) });
    }
    await page.evaluate(() => window.__t.setSprinkle(null));

    // Spinning fast with sparkles thrown off.
    await page.evaluate(() => window.__t.setSpinning(true));
    await page.clock.runFor(3000);
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-xoay.png`) });
    const counts = await page.evaluate(() => window.__t.stats());
    if (counts.sprinkleCount > 250 || counts.sparkCount > 60) problems.push(`${w}x${h}: quá nhiều hạt (${counts.sprinkleCount} tuyết, ${counts.sparkCount} hạt văng)`);
    await page.evaluate(() => window.__t.setSpinning(false));

    // Reset clears everything at once or within a fade.
    await page.evaluate(() => window.__t.reset());
    await page.clock.runFor(3000);
    const after = await page.evaluate(() => ({ p: window.__t.progress(), s: window.__t.stats() }));
    if (after.s.sprinkleCount || after.s.sparkCount || after.p.skyTime || after.p.spin || after.p.themeFrom) {
      problems.push(`${w}x${h}: Chơi lại chưa xóa hết (${JSON.stringify({ tuyet: after.s.sprinkleCount, hat: after.s.sparkCount, sky: after.p.skyTime, spin: after.p.spin })})`);
    }
    await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-choi-lai.png`) });

    // The rest of the pool (the sizes above show 0-1, 5 and 9, 8 and 4), and a portrait window
    // where only one figure fits.
    if (w === 1280) {
      for (const ids of [[2, 3], [6, 7], [10, 0]]) {
        await hook((x) => window.__t.setConstellations(x), ids);
        await hook(() => window.__t.setState(7));
        await page.clock.runFor(3500);
        await page.screenshot({ path: resolve(shotsDir, `scene-${w}x${h}-chom-${ids.join('-')}.png`), clip: { x: 272, y: 0, width: w - 272, height: h * 0.42 } });
        await hook(() => window.__t.setState(6));
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await hook((x) => window.__t.setConstellations(x), [1, 0]);
      await hook(() => window.__t.setState(7));
      await page.clock.runFor(3500);
      const one = await hook(() => window.__t.sky().length);
      if (one !== 1) problems.push(`390x844: cần 1 chòm sao, đang có ${one}`);
      await page.screenshot({ path: resolve(shotsDir, 'scene-390x844-7-xong.png') });
      await page.setViewportSize({ width: w, height: h });
    }

    const scroll = await page.evaluate(() => {
      const d = document.documentElement;
      return { sw: d.scrollWidth, sh: d.scrollHeight, vw: innerWidth, vh: innerHeight };
    });
    if (scroll.sw > scroll.vw || scroll.sh > scroll.vh) problems.push(`${w}x${h}: trang cuộn được ${scroll.sw}x${scroll.sh}`);
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (problems.length) {
  console.log(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Không có lỗi trang, không có thanh cuộn.');
}
console.log(`Ảnh chụp: ${shotsDir}`);
