/**
 * Asset pipeline — one-time processing of owner-provided brand assets.
 *   src/assets/original/*.png  →  src/assets/{mascots,brand,backgrounds}/*
 *
 * Mascot sheets: content-driven pose extraction — flood-remove the cream/sage
 * background, key out the fused header banner, find the 20 characters as
 * connected components, cluster them into rows by vertical gaps, merge each
 * character's floating props, and build crops from component-ID masks so
 * labels and neighbour art can never bleed into a pose. Poses sit on any
 * surface (light + dark).
 * Logo: removes white background, splits mark / wordmark via connected
 * content clusters, builds a white-text variant for dark surfaces, and emits
 * favicon + apple-touch-icon. Backdrops: resized + webp for the app.
 */
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('src/assets');
const ORIGINAL = path.join(ROOT, 'original');
const PUB = path.resolve('public');

mkdirSync(path.join(ROOT, 'mascots/rohit'), { recursive: true });
mkdirSync(path.join(ROOT, 'mascots/adarsh'), { recursive: true });
mkdirSync(path.join(ROOT, 'brand'), { recursive: true });
mkdirSync(path.join(ROOT, 'backgrounds'), { recursive: true });
mkdirSync(PUB, { recursive: true });

/** Pose slugs, in sheet order (both sheets share the same 5×4 label layout). */
const POSES = [
  '01-wave', '02-point', '03-thumbs-up', '04-ok', '05-thinking',
  '06-confident', '07-excited', '08-focused', '09-working', '10-idea',
  '11-happy-done', '12-celebration', '13-surprised', '14-confused', '15-tired',
  '16-overwhelmed', '17-reminder', '18-deadline', '19-progress', '20-relaxing',
];

/**
 * Border-connected background removal. `isBg` classifies background-ish
 * pixels; anything reachable from the image border without crossing art
 * (dark outlines) becomes transparent.
 */
function removeBackground(raw, info, isBg) {
  const { width: w, height: h, channels } = info;
  const px = (x, y) => (y * w + x) * channels;
  const visited = new Uint8Array(w * h);
  const queue = [];
  const push = (x, y) => {
    const i = y * w + x;
    if (visited[i]) return;
    const o = px(x, y);
    if (!isBg(raw[o], raw[o + 1], raw[o + 2])) return;
    visited[i] = 1;
    raw[o + 3] = 0;
    queue.push(x, y);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (queue.length) {
    const y = queue.pop();
    const x = queue.pop();
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
}

/**
 * Zero-out alpha for tiny isolated components (antialias remnants).
 * With `yLimit`, only components that live entirely above that row are
 * considered — used to sweep text islands out of the header band without
 * touching art that merely reaches up into it.
 */
function despeckle(raw, info, minPixels, yLimit = info.height) {
  const { width: w, height: h, channels } = info;
  const seen = new Uint8Array(w * h);
  const queue = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || raw[start * channels + 3] === 0) continue;
    // BFS this component; collect indices.
    const comp = [];
    let fullyAbove = true;
    seen[start] = 1;
    queue.push(start);
    while (queue.length) {
      const i = queue.pop();
      if (((i / w) | 0) >= yLimit) fullyAbove = false;
      comp.push(i);
      const x = i % w;
      const y = (i / w) | 0;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (seen[j] || raw[j * channels + 3] === 0) continue;
        seen[j] = 1;
        queue.push(j);
      }
    }
    if (fullyAbove && comp.length < minPixels) {
      for (const i of comp) raw[i * channels + 3] = 0;
    }
  }
}

/**
 * Erase, inside a horizontal band, every non-transparent pixel matching
 * `eat` that is reachable from the band's transparent pixels. Reachability
 * keeps art interiors (dark outlines, skin, whites) intact while removing
 * pill/sage remnants and severing the thin blend bridges that fuse label
 * chips, label text and the banner arc to the characters.
 */
function bandFlood(raw, info, y0, y1, eat) {
  const { width: w, channels } = info;
  const seen = new Uint8Array(w * (y1 - y0));
  const queue = [];
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * channels;
      if (raw[o + 3] === 0) {
        seen[(y - y0) * w + x] = 1;
        queue.push(x, y);
      }
    }
  }
  while (queue.length) {
    const y = queue.pop();
    const x = queue.pop();
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < 0 || nx >= w || ny < y0 || ny >= y1) continue;
      const si = (ny - y0) * w + nx;
      if (seen[si]) continue;
      const o = (ny * w + nx) * channels;
      if (raw[o + 3] === 0) {
        seen[si] = 1;
        queue.push(nx, ny);
        continue;
      }
      if (!eat(raw[o], raw[o + 1], raw[o + 2])) continue;
      seen[si] = 1;
      raw[o + 3] = 0;
      queue.push(nx, ny);
    }
  }
}

/** Tight alpha bounding box → [left, top, width, height]. */
function alphaBBox(raw, info) {
  const { width: w, height: h, channels } = info;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (raw[(y * w + x) * channels + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error('image is fully transparent');
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Label-pill strips that sit between the pose rows (fractions of height). */
const STRIP_BANDS = [
  [0.271, 0.344],
  [0.520, 0.590],
  [0.760, 0.820],
  [0.945, 1.0],
];

/**
 * Slices a mascot sheet into 20 transparent pose PNGs, content-driven:
 *
 * 1. flood-remove the cream/sage sheet background from the borders;
 * 2. key out the header banner (dark-green blob + cream sub-pill) inside the
 *    top band — the banner touches the top-row chars, so color surgery is
 *    needed to split them apart; the white title text becomes floating
 *    islands that a band-limited despeckle sweeps away (white is deliberately
 *    NOT keyed — the chars' white headphone bands reach into this band);
 * 3. find characters as connected components, cluster them into rows by the
 *    largest vertical gaps, order them reading-style (center-y buckets fail
 *    because poses overflow their cells unevenly);
 * 4. merge small floating props (sparks, confetti, Zzz, speech bubbles) that
 *    hug their character — but never label remnants (chip green / near-black
 *    label text / cream pill bg) inside the label strips;
 * 5. build each crop ONLY from the character's own component pixels (+ merged
 *    props) so neighbouring art and label pills cannot bleed into the rect.
 */
async function sliceMascotSheet(src, founder) {
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels } = info;

  // Cream sheet bg (#F2EFE2-ish) + pale sage blobs (#DEE8D0-ish): bright,
  // low-saturation, warm/neutral. Art is dark-outlined so flood stops there.
  const isBg = (r, g, b) =>
    r > 195 && g > 200 && b > 165 && Math.max(r, g, b) - Math.min(r, g, b) < 45;
  removeBackground(data, info, isBg);

  const bandH = Math.round(H * 0.115);
  const isBannerGreen = (r, g, b) =>
    g > r + 14 && g > b + 22 && g >= 80 && g <= 140 && r < 110 && b < 100;
  const isChromeCream = (r, g, b) => r >= 200 && Math.abs(r - g) <= 6 && r - b >= 14;
  for (let y = 0; y < bandH; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * channels;
      if (data[o + 3] === 0) continue;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      if (isBannerGreen(r, g, b) || isChromeCream(r, g, b)) data[o + 3] = 0;
    }
  }

  despeckle(data, info, 30);
  despeckle(data, info, 1600, Math.round(H * 0.105));

  // Band-restricted cleanup floods. `isPillish` = the label pills' sage/cream
  // bg (#e8e8b8/#e8e8c8, spread 32–48 — just outside the flood's isBg spread
  // cap) plus the pill↔art blend pixels; erasing them inside the strips
  // removes the pill-edge slivers that hug the characters and disconnects the
  // chips/text so the comp-level exclusions below can drop them. In the
  // header band the same test also catches the sub-pill outline arc
  // (#88a868), and a looser green test catches the banner blob's dark edge
  // shades — safe there because no character part above the hair line is
  // green (hair is brown, g < r; skin/white/black all fail the tests too).
  const isPillish = (r, g, b) => {
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    return mx - mn < 60 && mn > 120 && mn < 240 && g >= r - 2;
  };
  const isBannerGreenLoose = (r, g, b) => g > r + 8 && g > b + 10 && g >= 45 && g <= 245;
  bandFlood(data, info, 0, Math.round(H * 0.125), (r, g, b) => isPillish(r, g, b) || isBannerGreenLoose(r, g, b));
  for (const [a, b] of STRIP_BANDS) bandFlood(data, info, Math.round(a * H), Math.round(b * H), isPillish);
  despeckle(data, info, 30);

  // Connected components with id labels + per-comp dominant color bucket.
  const compId = new Int32Array(W * H).fill(-1);
  const comps = [];
  for (let start = 0; start < W * H; start++) {
    if (compId[start] !== -1 || data[start * channels + 3] === 0) continue;
    const id = comps.length;
    const comp = { id, minX: W, maxX: -1, minY: H, maxY: -1, size: 0, hist: new Map() };
    const stack = [start];
    compId[start] = id;
    while (stack.length) {
      const i = stack.pop();
      comp.size++;
      const cx = i % W;
      const cy = (i / W) | 0;
      if (cx < comp.minX) comp.minX = cx;
      if (cx > comp.maxX) comp.maxX = cx;
      if (cy < comp.minY) comp.minY = cy;
      if (cy > comp.maxY) comp.maxY = cy;
      const o = i * channels;
      const key = (data[o] >> 4) << 8 | (data[o + 1] >> 4) << 4 | (data[o + 2] >> 4);
      comp.hist.set(key, (comp.hist.get(key) || 0) + 1);
      for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (compId[j] !== -1 || data[j * channels + 3] === 0) continue;
        compId[j] = id;
        stack.push(j);
      }
    }
    comps.push(comp);
  }

  const tall = comps
    .filter((c) => c.maxY - c.minY > H * 0.12 && c.maxX - c.minX < W * 0.9)
    .sort((a, b) => a.minY - b.minY);
  const bounds = tall
    .map((c, i) => (i === 0 ? null : [tall[i].minY - tall[i - 1].maxY, i]))
    .filter(Boolean)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 3)
    .map((g) => g[1])
    .sort((a, b) => a - b);
  const chars = tall
    .map((c, i) => ({ c, row: bounds.filter((b) => b <= i).length }))
    .sort((a, b) => a.row - b.row || a.c.minX - b.c.minX)
    .map((e) => e.c);
  console.log(`  ${founder}: ${comps.length} components → ${chars.length} characters (expected 20)`);
  if (chars.length !== 20) {
    console.warn(`  ! ${founder} char bboxes: ${chars.map((c) => `[${c.minX},${c.minY}→${c.maxX},${c.maxY}]`).join(' ')}`);
  }

  const domColor = (c) => {
    let bestN = 0, bestK = 0;
    for (const [k, n] of c.hist) if (n > bestN) { bestN = n; bestK = k; }
    return [((bestK >> 8) & 15) * 16 + 8, ((bestK >> 4) & 15) * 16 + 8, ((bestK & 15) & 15) * 16 + 8];
  };
  const isChipGreen = (r, g, b) => g > r + 18 && g > b + 16 && r < 95 && g < 135 && b < 95;
  const isTextDark = (r, g, b) => Math.max(r, g, b) < 75 && Math.max(r, g, b) - Math.min(r, g, b) < 30;
  const isBgish = (r, g, b) => r > 185 && g > 185 && b > 150 && Math.max(r, g, b) - Math.min(r, g, b) < 55;
  const inStrips = (y) => STRIP_BANDS.some(([a, b]) => y >= a * H && y < b * H);

  const usedProps = new Set();
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const slug = POSES[i];
    if (!slug) break;
    const allowed = new Set([c.id]);
    let { minX, maxX, minY, maxY } = c;
    for (const p of comps) {
      if (p === c || p.size < 12 || usedProps.has(p.id)) continue;
      if (Math.max(p.maxX - p.minX, p.maxY - p.minY) > 140) continue;
      const pcx = (p.minX + p.maxX) / 2;
      const pcy = (p.minY + p.maxY) / 2;
      if (pcy < H * 0.06) continue; // banner decoration zone
      if (pcy < minY - 30 || pcy > maxY + 50 || pcx < minX - 40 || pcx > maxX + 40) continue;
      const [dr, dg, db] = domColor(p);
      if (inStrips(pcy) && (isChipGreen(dr, dg, db) || isTextDark(dr, dg, db) || isBgish(dr, dg, db))) continue;
      if (pcy < H * 0.135 && isTextDark(dr, dg, db)) continue; // sub-pill text debris
      usedProps.add(p.id);
      allowed.add(p.id);
      if (p.minX < minX) minX = p.minX;
      if (p.maxX > maxX) maxX = p.maxX;
      if (p.minY < minY) minY = p.minY;
      if (p.maxY > maxY) maxY = p.maxY;
    }
    // Crop from the character's own pixels (+ merged props) only.
    const pad = 6;
    const left = Math.max(0, minX - pad);
    const top = Math.max(0, minY - pad);
    const width = Math.min(W, maxX + 1 + pad) - left;
    const height = Math.min(H, maxY + 1 + pad) - top;
    const out = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y++) {
      const rowStart = (y + top) * W + left;
      for (let x = 0; x < width; x++) {
        const id = compId[rowStart + x];
        if (id === -1 || !allowed.has(id)) continue;
        const so = (rowStart + x) * channels;
        const di = (y * width + x) * 4;
        out[di] = data[so];
        out[di + 1] = data[so + 1];
        out[di + 2] = data[so + 2];
        out[di + 3] = data[so + 3];
      }
    }
    await sharp(out, { raw: { width, height, channels: 4 } })
      .png().toFile(path.join(ROOT, 'mascots', founder, `pose-${slug}.png`));
    console.log(`  ${founder}/pose-${slug}.png  (${width}×${height} @ ${left},${top}, +${allowed.size - 1} props)`);
  }
}

async function processLogo() {
  const src = path.join(ORIGINAL, 'logo-light.png');
  // Trim the white canvas first so coordinates are tight.
  const trimmed = await sharp(src).trim({ background: '#ffffff', threshold: 20 }).toBuffer();
  const { data, info } = await sharp(trimmed).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;

  // White bg removal (border flood): near-white, very low spread.
  removeBackground(data, info, (r, g, b) => r > 232 && g > 232 && b > 232 && Math.max(r, g, b) - Math.min(r, g, b) < 16);
  despeckle(data, info, Math.floor(w * h * 0.0004));

  // Connected components → the leftmost component is the mark; merge in any
  // component whose x-range overlaps the mark's (the mark is two strokes).
  // Letter clusters start further right, separated by a clean horizontal gap.
  const comps = (() => {
    const seen = new Uint8Array(w * h);
    const out = [];
    for (let start = 0; start < w * h; start++) {
      if (seen[start] || data[start * channels + 3] === 0) continue;
      const stack = [start];
      seen[start] = 1;
      const box = { minX: w, maxX: -1, minY: h, maxY: -1, size: 0 };
      while (stack.length) {
        const i = stack.pop();
        box.size++;
        const cx = i % w;
        const cy = (i / w) | 0;
        if (cx < box.minX) box.minX = cx;
        if (cx > box.maxX) box.maxX = cx;
        if (cy < box.minY) box.minY = cy;
        if (cy > box.maxY) box.maxY = cy;
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (seen[j] || data[j * channels + 3] === 0) continue;
          seen[j] = 1;
          stack.push(j);
        }
      }
      out.push(box);
    }
    return out;
  })();
  comps.sort((a, b) => a.minX - b.minX);
  const markBox0 = { ...comps[0] };
  for (const c of comps.slice(1)) {
    if (c.minX <= markBox0.maxX + w * 0.02) {
      markBox0.maxX = Math.max(markBox0.maxX, c.maxX);
      markBox0.minY = Math.min(markBox0.minY, c.minY);
      markBox0.maxY = Math.max(markBox0.maxY, c.maxY);
    } else break;
  }
  const textStart = markBox0.maxX + Math.floor(w * 0.01);
  console.log(`  logo ${w}×${h}, ${comps.length} components, mark x:[${markBox0.minX},${markBox0.maxX}], text starts at x=${textStart}`);

  // Tight-crop the full logo.
  const box = alphaBBox(data, info);
  await sharp(data, { raw: info }).extract(box).png().toFile(path.join(ROOT, 'brand', 'logo-full.png'));

  // Mark-only = content left of the wordmark (both strokes + internal gap).
  const markBox = { left: box.left, top: box.top, width: textStart - box.left, height: box.height };
  await sharp(data, { raw: info }).extract(markBox).png().toFile(path.join(ROOT, 'brand', 'logo-mark.png'));

  // Dark-surface variant: wordmark-region dark pixels → near-white foreground.
  const dark = Buffer.from(data);
  for (let y = 0; y < h; y++) {
    for (let xx = textStart; xx < w; xx++) {
      const o = (y * w + xx) * channels;
      if (dark[o + 3] > 0 && dark[o] + dark[o + 1] + dark[o + 2] < 340) {
        dark[o] = 237; dark[o + 1] = 243; dark[o + 2] = 234;
      }
    }
  }
  await sharp(dark, { raw: info }).extract(box).png().toFile(path.join(ROOT, 'brand', 'logo-dark.png'));

  // Favicon + touch icon from the mark.
  await sharp(path.join(ROOT, 'brand', 'logo-mark.png')).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png().toFile(path.join(PUB, 'favicon.png'));
  await sharp(path.join(ROOT, 'brand', 'logo-mark.png')).resize(180, 180, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png().toFile(path.join(PUB, 'apple-touch-icon.png'));
  console.log('  favicon.png + apple-touch-icon.png written');
}

async function convertBackdrop(src, out, width = 1920) {
  await sharp(src).resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toFile(out);
  console.log(`  ${path.basename(out)} written`);
}

console.log('mascot sheets…');
await sliceMascotSheet(path.join(ORIGINAL, 'mascot-rohit-sheet.png'), 'rohit');
await sliceMascotSheet(path.join(ORIGINAL, 'mascot-aadarsh-sheet.png'), 'adarsh');
console.log('logo…');
await processLogo();
console.log('backdrops…');
await convertBackdrop(path.join(ORIGINAL, 'dashboard-light.png'), path.join(ROOT, 'backgrounds', 'bg-light.webp'));
await convertBackdrop(path.join(ORIGINAL, 'dashboard-dark.png'), path.join(ROOT, 'backgrounds', 'bg-dark.webp'));
console.log('done.');
