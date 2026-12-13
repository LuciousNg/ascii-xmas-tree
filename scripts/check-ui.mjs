// UI text and layout check.
// Starts Vite, opens the page in headless Chromium at several window sizes and UI states,
// saves a screenshot of each to shots/, and reports:
//   (a) text that wraps where it should not (only elements with data-wrap may span lines)
//   (b) a multi-line text whose last line holds a single word
//   (c) an element outside the window, or a page/element that scrolls
//   (d) text cut off by an ancestor that hides overflow, or spilling past its own button
//   (e) fixed blocks (tab, camera, replay, footer) covering each other
// Usage: node scripts/check-ui.mjs   (exit code 1 when anything is found)

import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const shotsDir = resolve(root, 'shots');

// Phones (portrait and landscape), a tablet, then the desktop sizes.
const VIEWPORTS = [
  [375, 812],
  [812, 375],
  [768, 1024],
  [1024, 600],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
];

/** Below this a panel may scroll inside itself; at desktop sizes nothing may scroll. */
const isCompact = (w, h) => w < 1024 || h < 600;

/** Each state starts from a fresh page load. */
const STATES = {
  intro: async () => {},
  tab0: async (page) => {
    await page.evaluate(showMainUi);
  },
  tab2: async (page) => {
    await page.evaluate(showMainUi);
    for (const k of ['d', '2', 'd']) await page.keyboard.press(k);
  },
  // Not in the required list: steps 6 and 7 carry the longest tab note.
  tab6: async (page) => {
    await page.evaluate(showMainUi);
    for (const k of ['d', '6', 'd']) await page.keyboard.press(k);
  },
  tab7: async (page) => {
    await page.evaluate(showMainUi);
    for (const k of ['d', '7', 'd']) await page.keyboard.press(k);
  },
  // On a phone the tab starts folded; this opens it so its content is checked too.
  panel: async (page) => {
    await page.evaluate(showMainUi);
    if (!(await page.$('#side-tab.is-open'))) await page.click('#tab-toggle');
  },
  list: async (page) => {
    await page.evaluate(showMainUi);
    if (!(await page.$('#side-tab.is-open'))) {
      await page.click('#tab-toggle');
      await page.waitForTimeout(300);
    }
    await page.click('#btn-list');
  },
};

/**
 * Leaves the intro without starting the real camera (headless has none) and shows the
 * camera frame so its place on screen is checked too.
 */
function showMainUi() {
  const intro = document.getElementById('intro');
  intro.hidden = true;
  document.body.classList.remove('is-intro');
  document.getElementById('camera-widget').classList.remove('is-hidden');
}

/** Runs inside the page. Returns a list of problems. */
function measure(compact) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const issues = [];
  const label = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
    const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48);
    return `${el.tagName.toLowerCase()}${id}${cls} "${text}"`;
  };

  const isShown = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      if (n.hidden) return false;
    }
    return el.getClientRects().length > 0;
  };
  // Also skipped: a folded tab (inert, off screen on purpose) and text hidden for screen readers only.
  const srOnly = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (getComputedStyle(n).clipPath === 'inset(50%)') return true;
    }
    return false;
  };
  const skip = (el) => el.closest('.debug-panel, svg, canvas, video, script, style, [inert]') || srOnly(el);

  // Words of the element's own text nodes, each with its box.
  const wordBoxes = (el) => {
    const boxes = [];
    for (const node of el.childNodes) {
      if (node.nodeType !== 3) continue;
      const text = node.textContent;
      const re = /\S+/g;
      let m;
      while ((m = re.exec(text))) {
        const r = document.createRange();
        r.setStart(node, m.index);
        r.setEnd(node, m.index + m[0].length);
        const rects = [...r.getClientRects()].filter((b) => b.width > 0);
        if (rects.length) boxes.push({ word: m[0], rect: rects[0], rects });
      }
    }
    return boxes;
  };

  // Text containers: elements whose own text nodes have words. Inline children (a, span)
  // are measured with their block parent, so lines are counted per block.
  const blockOf = (el) => {
    let n = el;
    while (n.parentElement && getComputedStyle(n).display.startsWith('inline')) n = n.parentElement;
    return n;
  };
  const blocks = new Map();
  for (const el of document.body.querySelectorAll('*')) {
    if (skip(el) || !isShown(el)) continue;
    const words = wordBoxes(el);
    if (!words.length) continue;
    const block = blockOf(el);
    if (!blocks.has(block)) blocks.set(block, []);
    blocks.get(block).push(...words);
  }

  // On small windows a panel may scroll: text below its fold is reachable, so only
  // horizontal spill counts there.
  const inScroller = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      if (['auto', 'scroll'].includes(getComputedStyle(n).overflowY)) return true;
    }
    return false;
  };

  for (const [block, words] of blocks) {
    const name = label(block);
    const scrolls = compact && inScroller(block);
    const outV = (r, top, bottom) => !scrolls && (r.top < top - 0.5 || r.bottom > bottom + 0.5);
    // Line = group of words sharing (about) the same vertical center.
    const centers = [];
    for (const w of words) {
      const c = (w.rect.top + w.rect.bottom) / 2;
      let line = centers.find((l) => Math.abs(l.c - c) < w.rect.height / 2);
      if (!line) centers.push((line = { c, words: [] }));
      line.words.push(w.word);
      if (w.rects.length > 1) issues.push(['a', `${name}: từ "${w.word}" bị bẻ đôi`]);
    }
    centers.sort((x, y) => x.c - y.c);
    const lines = centers.length;
    const mayWrap = block.closest('[data-wrap]');
    if (lines > 1 && !mayWrap) issues.push(['a', `${name}: ${lines} dòng`]);
    if (lines > 1 && centers[lines - 1].words.length === 1) {
      issues.push(['b', `${name}: dòng cuối chỉ có "${centers[lines - 1].words[0]}"`]);
    }

    for (const w of words) {
      const r = w.rect;
      if (r.left < -0.5 || r.right > vw + 0.5 || outV(r, 0, vh)) {
        issues.push(['c', `${name}: chữ "${w.word}" ra ngoài cửa sổ`]);
        break;
      }
    }

    // Text spilling past its own box (a nowrap grid cell, for one), even where nothing clips it.
    const own = block.getBoundingClientRect();
    for (const w of words) {
      if (w.rect.left < own.left - 0.5 || w.rect.right > own.right + 0.5) {
        issues.push(['d', `${name}: chữ "${w.word}" tràn khỏi ô của nó`]);
        break;
      }
    }

    // Text spilling past its own control (button, link pill) even where nothing clips it.
    const control = block.closest('button, .btn');
    if (control) {
      const box = control.getBoundingClientRect();
      const cs = getComputedStyle(control);
      const inner = {
        left: box.left + parseFloat(cs.borderLeftWidth) + 2,
        right: box.right - parseFloat(cs.borderRightWidth) - 2,
      };
      for (const w of words) {
        if (w.rect.left < inner.left || w.rect.right > inner.right) {
          issues.push(['d', `${name}: chữ "${w.word}" chạm hoặc tràn mép ${label(control)}`]);
          break;
        }
      }
    }

    // Cut off by an ancestor that clips.
    outer: for (let a = block; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const box = a.getBoundingClientRect();
      for (const w of words) {
        const r = w.rect;
        if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || outV(r, box.top, box.bottom)) {
          issues.push(['d', `${name}: chữ "${w.word}" bị ${label(a)} cắt`]);
          break outer;
        }
      }
    }
  }

  const doc = document.documentElement;
  if (doc.scrollWidth > vw || doc.scrollHeight > vh) {
    issues.push(['c', `trang cuộn được: ${doc.scrollWidth}x${doc.scrollHeight}`]);
  }
  for (const el of document.body.querySelectorAll('*')) {
    if (skip(el) || !isShown(el)) continue;
    const cs = getComputedStyle(el);
    const scrollY = ['auto', 'scroll'].includes(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
    const scrollX = ['auto', 'scroll'].includes(cs.overflowX) && el.scrollWidth > el.clientWidth + 1;
    if ((scrollX || scrollY) && !compact) issues.push(['c', `${label(el)}: có thanh cuộn`]);
    if (cs.position === 'fixed' && el.id !== 'scene' && !el.classList.contains('modal') && !el.classList.contains('intro')) {
      const r = el.getBoundingClientRect();
      if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) {
        const offscreenByDesign = el.id === 'side-tab' && !el.classList.contains('is-open');
        if (!offscreenByDesign) issues.push(['c', `${label(el)}: tràn khỏi cửa sổ`]);
      }
    }
  }

  const fixedBlocks = ['#side-tab .side-tab-panel', '#camera-widget', '#btn-replay', '.credit']
    .map((s) => document.querySelector(s))
    .filter((el) => el && isShown(el));
  for (let i = 0; i < fixedBlocks.length; i++) {
    for (let j = i + 1; j < fixedBlocks.length; j++) {
      const a = fixedBlocks[i].getBoundingClientRect();
      const b = fixedBlocks[j].getBoundingClientRect();
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
        issues.push(['e', `${label(fixedBlocks[i])} chồng lên ${label(fixedBlocks[j])}`]);
      }
    }
  }
  return issues;
}

const server = await createServer({ root, logLevel: 'error', server: { port: 5190 } });
await server.listen();
const url = server.resolvedUrls.local[0];
await mkdir(shotsDir, { recursive: true });

const browser = await chromium.launch();
const table = [];
const details = [];
try {
  for (const [w, h] of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    for (const [state, setup] of Object.entries(STATES)) {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await setup(page);
      await page.waitForTimeout(400);
      const issues = await page.evaluate(measure, isCompact(w, h));
      await page.screenshot({ path: resolve(shotsDir, `${w}x${h}-${state}.png`) });
      const count = (k) => issues.filter(([kind]) => kind === k).length;
      table.push({ size: `${w}x${h}`, state, a: count('a'), b: count('b'), c: count('c'), d: count('d'), e: count('e') });
      for (const [kind, msg] of issues) details.push(`${w}x${h} ${state} (${kind}) ${msg}`);
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}

console.log('a: xuống dòng ngoài ý muốn | b: dòng cuối một từ | c: tràn khung, thanh cuộn | d: chữ bị cắt | e: khối chồng nhau');
console.table(table);
if (details.length) {
  console.log([...new Set(details)].join('\n'));
  process.exitCode = 1;
} else {
  console.log('Không có lỗi.');
}
console.log(`Ảnh chụp: ${shotsDir}`);
