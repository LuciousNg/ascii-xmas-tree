// Frame cost per scene: builds a renderer of its own on an empty page (no intro, UI or hand
// tracker) in headless Chromium at 1280x720 and draws 300 frames of each scene, reporting the
// render call's CPU time (mean and p95) and the time between animation frames (mean and p95,
// which also waits for the GPU). Scenes: step 0, step 3, step 7 with a shooting star, step 7 with
// the sprinkled snow full, step 7 with the tree spinning fast.
// Runs with headless Chromium's software renderer and with GPU flags. Headless has no real screen:
// the numbers compare versions of the code with each other, they are not FPS on a real machine.
// The automatic quality is switched off and cells kept at full size, so runs can be compared.
// Usage: node scripts/bench-frames.mjs [--profile] [--gpu-only]
//   --profile  also samples the CPU and lists the functions with the most self time.

import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = process.argv.includes('--profile');
const GPU_ONLY = process.argv.includes('--gpu-only');
const server = await createServer({ root, logLevel: 'error', server: { port: 5195 } });
await server.listen();
const url = server.resolvedUrls.local[0];

const MODES = [
  ['software', []],
  ['GPU', ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization']],
].filter(([name]) => !GPU_ONLY || name === 'GPU');

async function run(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const benchUrl = new URL('bench-frames.html', url).href;
  await page.route(benchUrl, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body style="margin:0;overflow:hidden"><canvas id="c"></canvas></body></html>' }),
  );
  await page.goto(benchUrl, { waitUntil: 'load' });
  let cdp = null;
  if (PROFILE) {
    cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  }
  await page.evaluate(async () => {
    const { AsciiRenderer } = await import('/src/asciiRenderer.ts');
    const { meteorSchedule } = await import('/src/scenes/constellationLayer.ts');
    await document.fonts.ready;
    window.__r = new AsciiRenderer(document.getElementById('c'));
    window.__meteor = meteorSchedule(10)[0];
  });
  if (cdp) await cdp.send('Profiler.start');
  const rows = await page.evaluate(async () => {
    const r = window.__r;
    const m = window.__meteor;
    const zero = {
      ground: 0, sprout: 0, tree: 0, growth: 0, star: 0, starFlash: 0, lights: 0,
      gifts: 0, giftsTime: 0, aurora: 0, auroraTime: 0, sky: 0, skyTime: 0, snowIntensity: 0.06, spin: 0,
      themeFrom: 0, themeSpread: 1, resetCount: 0,
    };
    const step3 = { ...zero, ground: 1, sprout: 1, tree: 1, growth: 1, star: 1, snowIntensity: 0.22 };
    const step7 = { ...step3, lights: 1, gifts: 1, giftsTime: 60, aurora: 1, auroraTime: 60, sky: 1, skyTime: 6 };
    const scenes = [
      ['step 0', zero, null],
      ['step 3', step3, null],
      ['step 7 + shooting star', { ...step7, skyTime: m.start + m.duration / 2 }, null],
      ['step 7 + sprinkle full', step7, 0.5],
      ['step 7 + spin', { ...step7, spin: 1 }, null],
    ];
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    // Full quality, fixed: the automatic quality would pick a different cell size on each run,
    // which makes runs impossible to compare. This is the heaviest case the app can draw.
    for (let i = 0; i < 40; i++) {
      r.render(1 / 60, step7, 0, null);
      await frame();
    }
    r.calibrated = true;
    r.cellScale = 1;
    r.resizeGrid();
    const stat = (a) => {
      const s = [...a].sort((x, y) => x - y);
      return { mean: s.reduce((x, y) => x + y, 0) / s.length, p95: s[Math.floor(s.length * 0.95)] };
    };
    const out = [];
    for (const [name, p, sprinkle] of scenes) {
      for (let i = 0; i < (sprinkle !== null ? 600 : 90); i++) {
        r.render(1 / 60, p, 0, sprinkle);
        if (i % 30 === 0) await frame();
      }
      const cpu = [];
      const gap = [];
      let last = performance.now();
      for (let i = 0; i < 300; i++) {
        const t0 = performance.now();
        r.render(1 / 60, p, 0, sprinkle);
        cpu.push(performance.now() - t0);
        await frame();
        const now = performance.now();
        gap.push(now - last);
        last = now;
      }
      const st = r.getStats();
      out.push({ name, cpu: stat(cpu), gap: stat(gap), cells: st.treeParticles, flakes: st.sprinkleCount });
    }
    return out;
  });
  let top = [];
  if (cdp) {
    const { profile } = await cdp.send('Profiler.stop');
    const self = new Map();
    const total = profile.samples.length;
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    for (const id of profile.samples) {
      const n = byId.get(id);
      const f = n.callFrame;
      const key = `${f.functionName || '(anonymous)'} ${f.url.split('/').slice(-1)[0]}:${f.lineNumber + 1}`;
      self.set(key, (self.get(key) ?? 0) + 1);
    }
    top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, n]) => `${((100 * n) / total).toFixed(1)}%  ${k}`);
  }
  await page.close();
  return { rows, top };
}

const f = (x) => x.toFixed(2).padStart(6);
try {
  for (const [mode, args] of MODES) {
    const browser = await chromium.launch({ args });
    try {
      const { rows, top } = await run(browser);
      console.log(`\n${mode} | render CPU ms mean / p95 | frame ms mean / p95 | tree cells | flakes`);
      for (const r of rows) console.log(`${r.name.padEnd(24)} | ${f(r.cpu.mean)} / ${f(r.cpu.p95)} | ${f(r.gap.mean)} / ${f(r.gap.p95)} | ${r.cells} | ${r.flakes}`);
      if (top.length) console.log(`\nTop self time (${mode}):\n  ${top.join('\n  ')}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
