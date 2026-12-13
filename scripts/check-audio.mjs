// Renders every sound with an OfflineAudioContext in headless Chromium (Vitest runs in Node,
// which has no Web Audio) and prints, per sound: peak, RMS, NaN count, first sample, and the
// largest sample in the last 50 ms (should be 0: every envelope rolls back to 0).
// Fails if any peak passes 0.9, any sample is NaN, or a sound that should end does not end on 0.
// Usage: node scripts/check-audio.mjs

import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 5191 } });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
let failed = false;
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'load' });
  const results = await page.evaluate(async () => {
    const { SoundEngine } = await import('/src/audio/soundEngine.ts');
    const { SOUND } = await import('/src/audio/soundConfig.ts');
    const RATE = 44100;
    /** [name, seconds, ends on silence, build(engine)]. */
    const cases = [
      ['drop (step 1)', 1, true, (e) => e.drop(0)],
      ['grass rustle (step 1)', 1.5, true, (e) => e.rustle(0)],
      ['tree swell (step 2)', 3.2, true, (e) => e.grow(0)],
      ['bauble tings, 6 per second (step 2)', 4, true, (e) => { for (let k = 0; k < 18; k++) e.ting(12 + (k % 8), k / 6); }],
      ['star chord (step 3)', 2, true, (e) => e.star(0)],
      ['light string, shake and 17 notes (step 4)', 5, true, (e) => { e.lightsShake(0); for (let i = 0; i < 17; i++) e.lightsNote(i, (i + 0.25) / 3 / 5.5 * 4); }],
      ['gifts, 7 landings and hops (step 5)', 2.5, true, (e) => { for (let k = 0; k < 7; k++) { e.giftLand(false, k * 0.15 + 0.3); e.giftLand(true, k * 0.15 + 0.3 + 0.252); } }],
      ['aurora pad, then reset at 8 s (step 6)', 9, true, (e) => { e.aurora(0); e.reset(8); }],
      ['constellation lines, 8 + 6 notes (step 7)', 4.5, true, (e) => { for (let i = 0; i < 8; i++) e.lineNote(0, i, 0.4 + i * 0.325); for (let i = 0; i < 6; i++) e.lineNote(1, i, 0.4 + i * 0.433); }],
      ['shooting star (step 7)', 1.6, true, (e) => e.meteor(0)],
      ['V sign glissando', 2, true, (e) => e.gliss(0)],
      ['sprinkle, dense for 3 s: rustle and soft tings, reset at 3 s', 3.6, true, (e) => { e.setSprinkleHiss(1, 0); for (let t = 0; t < 3; t += 1 / 4) e.sprinkle(1, t); e.reset(3); }],
      ['sprinkle rustle alone, half density', 2, false, (e) => e.setSprinkleHiss(0.5, 0)],
      ['spin whoosh and sparks, reset at 4 s', 5, true, (e) => { e.setSpin(1, 0); for (let t = 0.2; t < 3.5; t += 0.25) e.spinSpark(t); e.reset(4); }],
      ['ambience, 10 s (wind keeps going)', 10, false, (e) => { e.startAmbience(0); e.update(10); }],
      ['everything at once, then reset at 3 s', 4, true, (e) => {
        e.drop(0); e.grow(0); e.star(0.1); e.aurora(0); e.meteor(0.2); e.gliss(0.3); e.setSpin(1, 0);
        for (let k = 0; k < 40; k++) e.ting(10 + (k % 10), k * 0.02);
        e.reset(3);
      }],
      ['voice limit: 60 tings at once', 1.5, true, (e) => { for (let k = 0; k < 60; k++) e.ting(10 + (k % 10), 0); }],
    ];
    const out = [];
    for (const [name, seconds, endsSilent, build] of cases) {
      const ctx = new OfflineAudioContext(1, Math.round(RATE * seconds), RATE);
      const engine = new SoundEngine(ctx);
      build(engine);
      const peakVoices = engine.voiceCount();
      const buf = await ctx.startRendering();
      // Let the 'ended' events run, then count the voices still held (should be 0: no leak).
      await new Promise((ok) => setTimeout(ok, 100));
      const left = engine.voiceCount();
      const d = buf.getChannelData(0);
      let peak = 0, sum = 0, nan = 0, tail = 0;
      const tailFrom = d.length - Math.round(RATE * 0.05);
      for (let i = 0; i < d.length; i++) {
        const v = d[i];
        if (Number.isNaN(v)) { nan++; continue; }
        const a = Math.abs(v);
        if (a > peak) peak = a;
        sum += v * v;
        if (i >= tailFrom && a > tail) tail = a;
      }
      out.push({ name, seconds, endsSilent, peak, rms: Math.sqrt(sum / d.length), nan, first: d[0], tail, voices: peakVoices, left, limit: SOUND.maxVoices });
    }
    return out;
  });

  const f = (x) => x.toFixed(4);
  console.log('sound | peak | RMS | NaN | first sample | max in last 50 ms | voices created | voices left');
  for (const r of results) {
    const bad = [];
    if (r.peak > 0.9) bad.push('peak over 0.9');
    if (r.nan > 0) bad.push('NaN');
    if (r.first !== 0) bad.push('does not start on 0');
    if (r.endsSilent && r.tail > 1e-4) bad.push('does not end on 0');
    if (r.peak === 0) bad.push('silent');
    if (r.left > 0) bad.push('voices not freed');
    if (bad.length) failed = true;
    console.log(`${r.name} | ${f(r.peak)} | ${f(r.rms)} | ${r.nan} | ${r.first} | ${f(r.tail)} | ${r.voices} | ${r.left}${bad.length ? '  <- ' + bad.join(', ') : ''}`);
  }
  console.log(failed ? 'FAILED' : 'All sounds within limits.');
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
