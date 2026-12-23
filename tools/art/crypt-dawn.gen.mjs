// The Dawn in the prologue's crypt (src/prologue.ts): the crypt's own scene (tools/art/rooms/crypt.mjs) under a vault
// split across its last third. A sheet of the Dawn falls through the crack from wall to wall, from the upper left like
// the cloister's: its floor burns, the pillar throws its shade into it, stones fallen from the vault lie in and round
// it; the two braziers beside it burnt down to their coals, the moon off the medallion beyond (one light to look at).
// It writes only what differs from the crypt's own bake, which it never touches (the same crypt, later, is as it was):
//   src/crypt-dawn-light.webp   dark.ts's first two bands (the light, the leftover glow) over the rows Y0..RH, melting
//                               into src/crypt-light.png over the first FEATHER rows; lossy, as the zones'
//   src/crypt-dawn-stones.webp  the fallen stones cut out of the albedo, the same rows, lossless with alpha
//   src/crypt-dawn.data.ts      where those rows start, the floor that burns
// Usage: node tools/art/crypt-dawn.gen.mjs [--fresh] (after rooms.gen.mjs crypt; the render is cached in shots/crypt-dawn.cache)
// Also writes shots/crypt-dawn-preview.png (posted like the mockups).
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { render, haze, post, clamp, sstep, fbm, vn, h2, L, mul } from './maquettes/hub3/lib.mjs';
import { renderAll, posted, bands, png } from './bake.mjs';
import { block, stone3, wx, wy, C, SN, CS } from './rooms/common.mjs';
import { VAULT, FIRE } from './rooms/crypts.mjs';
import * as Crypt from './rooms/crypt.mjs';

const { RW, RH, BOXES } = Crypt.PLAN, W = 2 * RW, Y0 = 330, FEATHER = 60, H = 2 * (RH - Y0), T0 = 4000;
// Toward the Dawn: from the upper left, almost along the crack, so a pillar's shade runs along the sheet, never across it.
const SUN = (() => { const d = [-0.5, -0.245, 1], l = Math.hypot(...d); return d.map((v) => v / l); })();
const SUNC = L('#fbf4bc'); // the cloister's
// The crack as it falls on the floor, broken lines (room px: x, north edge, south edge): at most 34 px from its
// northmost to its southmost point, so one mist crosses it anywhere (prologue.data.ts CRYPT.ray), never shut.
const CRACK = [[-60, 500, 514], [14, 499, 513], [30, 503, 521], [62, 498, 522], [84, 497, 515], [92, 501, 517], [128, 506, 527], [139, 503, 529], [158, 506, 525], [176, 510, 531],
  [192, 514, 528], [208, 501, 520], [222, 497, 524], [252, 499, 529], [262, 504, 530], [290, 507, 526], [301, 502, 522], [318, 505, 518], [330, 500, 519], [346, 503, 528],
  [372, 507, 530], [384, 500, 524], [402, 497, 517], [432, 499, 513], [444, 504, 521], [470, 501, 517], [540, 500, 515]];
// Hair splits running out of it, tapering (from, to), within the same 34 px.
const SPLITS = [[[60, 520], [96, 529]], [[96, 528], [112, 526]], [[222, 503], [192, 499]], [[214, 519], [196, 519]], [[284, 526], [322, 527]], [[322, 527], [340, 531]], [[300, 503], [276, 498]], [[384, 503], [352, 498]], [[400, 516], [436, 526]], [[436, 526], [452, 524]], [[446, 505], [470, 511]]];
/** The crack's edges at column `x`, and how deep in it (x, y) lies, room px (< 0: out of it). */
const edges = (x) => { let k = 0; while (k < CRACK.length - 2 && x > CRACK[k + 1][0]) k++; const [a, b] = [CRACK[k], CRACK[k + 1]], t = clamp((x - a[0]) / (b[0] - a[0])); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const main = (x, y) => { const [n, s] = edges(x); return Math.min(y - n, s - y); };
const inside = (x, y) => Math.max(main(x, y), ...SPLITS.map(([a, b]) => { const t = clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)); return 1.9 - 1.6 * t - Math.hypot(x - a[0] - (b[0] - a[0]) * t, y - a[1] - (b[1] - a[1]) * t); }));
/** The floor point (room px) the Dawn's ray through the world point lands on. */
const fall = (x, y, z) => [(x - SUN[0] / SUN[2] * z) / 2, (y - SUN[1] / SUN[2] * z) * SN / 2];

/** The crypt's scene, its lower rows, the vault split. */
async function dawn() {
  const sc = await Crypt.scene(), FAR = 1e5, objects = [...sc.objects], sun = [wx(RW / 2) + SUN[0] * FAR, wy(500) + SUN[1] * FAR, SUN[2] * FAR];
  const add = (name, m, pos, yaw = 0, extra = {}) => objects.push({ name, pos, yaw, sdf: m.sdf, mat: m.mat, bounds: m.bounds, step: m.step, id: objects.length, ...extra });
  for (const o of objects) if (o.name === 'brazier' && o.pos[1] > wy(300)) { // burnt down to its coals
    const mat = o.mat; o.mat = (...a) => { const m = mat(...a); return m.emi ? { ...m, emi: [m.emi[0] * 0.16, m.emi[1] * 0.07, m.emi[2] * 0.03] } : m; };
  }
  // The stones fallen from the vault: x, y (room px), size (world units), turn.
  for (const [x, y, s, a] of STONES) add('fallen', block(-s, -s * 0.72, -1, s, s * 0.72, s * (0.8 + 0.5 * h2(x, y, 7)), (m, X, Y, Z) => ({ alb: mul(stone3(X + x * 3, Y + y, Z), 1.5) }), s * 0.22), [wx(x), wy(y), 0], a);
  const [ox, oy, r] = Crypt.HOLES[1]; // the moon's way onto the second medallion, shut
  add('shut', { sdf: (x, y, z) => Math.max(Math.hypot(x, y) - r - 12, Math.abs(z) - 4), mat: () => ({ alb: C.void }), bounds: [-r - 13, -r - 13, -5, r + 13, r + 13, 5], step: 0.9 }, [ox, oy, VAULT + 50], 0, { ghost: true });
  const low = (l) => l.c === FIRE && l.skip?.includes('brazier') && l.p[1] > wy(300);
  const lights = [...sc.lights.map((l) => (low(l) ? { ...l, c: L('#c8441a'), I: 0.7, haze: 0.004 } : l)),
    { name: 'sun', mask: true, p: sun, c: SUNC, I: 7.5, r0: 1e9, R: 1e12, soft: 14, pad: 10, skip: ['vault', 'sides', 'shut'] },
    // what that floor throws back, on the pillar, the stump, the walls, the flags round it
    ...[30, 100, 170, 240, 310, 380, 450].map((x) => ({ p: [wx(x), wy((edges(x)[0] + edges(x)[1]) / 2), 14], c: L('#e8dcae'), I: 2.2, r0: 34, R: 330, soft: 3, pad: 4, skip: ['fallen'] }))];
  const envShadow = (x, y, z, lx) => { if (lx !== sun[0]) return 1; if (z > 120) return 0; const k = inside(...fall(x, y, z)); return clamp(k * 2 + 0.5) * (0.36 + 0.64 * sstep(0, 9, k)); }; // cut clean at its edge, whitest in its middle
  return { ...sc, W, H, off: 2 * Y0, objects, lights, envShadow };
}
const STONES = [[250, 517, 14, 0.5], [234, 511, 6, 1.7], [264, 523, 5, 2.6], [226, 497, 6, 0.4], [272, 537, 6, 2.0], [214, 531, 4, 0.2], [292, 533, 3.5, 0.9],
  [354, 517, 12, 2.6], [368, 524, 5, 1.2], [340, 509, 4, 1.4], [426, 507, 7, 0.3], [414, 529, 3.5, 1.9], [148, 519, 8, 2.4], [168, 536, 3.5, 0.6], [56, 510, 10, 0.2], [68, 516, 4.5, 2.2], [36, 529, 4, 2.9]];

/** The Dawn in the crypt's dust along each sight line: the sheet it falls in, thinning toward the vault, darker behind
 *  the pillar and the stump. */
function air(img) {
  const boxes = BOXES.filter(([, y, w]) => y === 478 && w === 24).map(([x, y, w, h], k) => [wx(x), wy(y), wx(x + w), wy(y + h), k ? 100 : VAULT]);
  const shaded = (x, y, z) => boxes.some(([x0, y0, x1, y1, top]) => { // its way up to the Dawn through a pillar
    const a = (x0 - x) / SUN[0], b = (x1 - x) / SUN[0], c = (y0 - y) / SUN[1], d = (y1 - y) / SUN[1], n = Math.max(0, Math.min(a, b), Math.min(c, d)), f = Math.min(Math.max(a, b), Math.max(c, d));
    return n < f && z + n * SUN[2] < top;
  });
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const i = py * W + px, t = Math.min(img.depth[i], 1e5), sy = py + 0.5 + 2 * Y0, y0 = sy * SN + CS * T0 - CS * t, z0 = -sy * CS + SN * T0 - SN * t;
    let k = 0;
    for (let s = 0; z0 + s * SN < VAULT; s += 3) {
      const y = y0 + s * CS, z = z0 + s * SN, [fx, fy] = fall(px, y, z), e = inside(fx, fy);
      if (e <= 0 || shaded(px, y, z)) continue;
      k += clamp(e / 5) * Math.exp(-z / 110) * clamp(0.12 + 2.6 * (fbm(fx / 13, 3, 2, 7) - 0.4), 0.12, 1.3); // streaks along the light: where the crack lets more of it in
    }
    if (k > 0) for (let c = 0; c < 3; c++) img.out[i * 3 + c] += SUNC[c] * k * 0.0036 * (c === 2 ? 0.8 : 1);
  }
}

if (!isMainThread) {
  const sc = await dawn();
  sc.rowN = workerData.NW; sc.rowK = workerData.k;
  parentPort.postMessage(posted(render(sc)));
} else {
  const sc = await dawn(), N = W * H;
  const img = { ...await renderAll(new URL(import.meta.url), {}, W, H, 'shots/crypt-dawn.cache', process.argv.includes('--fresh')), W, H };
  // ---- the floor that burns: the crack less the pillars' shade (the stones' is too small to stand in) ----
  sc.clip = [0, 0, 0, 0]; render(sc); delete sc.clip; // sets up its shadow()
  const sun = { ...sc.lights.find((l) => l.mask) }; sun.skip = [...sun.skip, 'fallen', 'rubble'];
  const lit = new Uint8Array(RW * RH);
  for (let y = 480; y < 540; y++) for (let x = 0; x < RW; x++) lit[y * RW + x] = inside(x + 0.5, y + 0.5) > 0 && sc.shadow(2 * x + 1, wy(y + 0.5), 0.3, ...sun.p, sun) > 0.25 ? 1 : 0;
  const rows = [...Array(RH)].map((_, y) => { const runs = []; let v = 0, n = 0; for (let x = 0; x < RW; x++) { if (lit[y * RW + x] === v) n++; else { runs.push(n); v ^= 1; n = 1; } } return [...runs, n].map((k) => k.toString(36)).join(','); });
  let gap = 0, top = RH, bottom = 0;
  for (let x = 12; x < 468; x++) { let n = 0; for (let y = 480; y < 540; y++) if (lit[y * RW + x]) { n++; top = Math.min(top, y); bottom = Math.max(bottom, y + 1); } if (!n) gap++; }
  console.log(`burns from ${top} to ${bottom}, ${gap} columns open`);
  // ---- warmer where it thins at its edges, white in its middle (a yellow would snap to the palette's lantern green) ----
  for (let i = 0; i < N; i++) {
    if (img.sun[i] < 0.02) continue;
    const t = img.depth[i], sy = ((i / W) | 0) + 0.5 + 2 * Y0, k = sstep(0, 9, inside(...fall(i % W, sy * SN + CS * T0 - CS * t, -sy * CS + SN * T0 - SN * t)));
    img.out[i * 3 + 1] *= 0.94 + 0.06 * k; img.out[i * 3 + 2] *= 0.85 + 0.4 * k;
  }
  // ---- embers here and there along its edge, a texel wide: the stone burns there, no line drawn round it ----
  const at = (x, y) => (x >= 0 && x < RW ? lit[y * RW + x] : 1);
  for (let i = 0; i < N; i++) {
    const tx = i % W, ty = ((i / W) | 0) + 2 * Y0, x = tx >> 1, y = ty >> 1;
    if (!lit[y * RW + x] || img.sun[i] < 0.2 || main(x + 0.5, y + 0.5) < 0) continue; // (not the splits: they would be nothing but embers)
    if (vn(tx / 7, ty / 7, 91) < 0.5 || (at(tx & 1 ? x + 1 : x - 1, y) && at(x, ty & 1 ? y + 1 : y - 1))) continue;
    img.out[i * 3] *= 1.7; img.out[i * 3 + 1] *= 0.75; img.out[i * 3 + 2] *= 0.25;
  }
  air(img);
  const hz = { W, H, out: new Float32Array(3 * N) };
  haze(hz, sc);
  const { albedo, light } = bands(img, W, H, SN, CS, 2 * Y0, hz.out);
  // ---- melted into the crypt's own light at the top ----
  const base = python(`from PIL import Image; im = Image.open('src/crypt-light.png').convert('RGB'); out = b''.join(im.crop((0, b * ${2 * RH} + ${2 * Y0}, ${W}, (b + 1) * ${2 * RH})).tobytes() for b in (0, 1)); sys.stdout.buffer.write(out)`);
  const two = Buffer.alloc(N * 6);
  for (let i = 0; i < 2 * N; i++) { const k = sstep(0, 2 * FEATHER, ((i % N) / W) | 0); for (let c = 0; c < 3; c++) two[i * 3 + c] = Math.round(base[i * 3 + c] + (light[i * 4 + c] - base[i * 3 + c]) * k); }
  // ---- the stones alone, from the albedo ----
  const cut = Buffer.alloc(N * 4);
  const only = { ...sc, objects: sc.objects.filter((o) => o.name === 'fallen'), lights: [], env: () => null, envShadow: undefined }, r = render(only);
  for (let i = 0; i < N; i++) if (r.depth[i] < img.depth[i] + 0.5) for (let c = 0; c < 4; c++) cut[i * 4 + c] = c < 3 ? albedo[i * 4 + c] : 255;
  python(`from PIL import Image; b = sys.stdin.buffer.read(); Image.frombytes('RGB', (${W}, ${2 * H}), b).save('src/crypt-dawn-light.webp', 'WEBP', quality=90, method=6)`, two);
  python(`from PIL import Image; b = sys.stdin.buffer.read(); Image.frombytes('RGBA', (${W}, ${H}), b).save('src/crypt-dawn-stones.webp', 'WEBP', lossless=True, quality=100, method=6)`, cut);
  writeFileSync('src/crypt-dawn.data.ts', `// Generated by tools/art/crypt-dawn.gen.mjs: edit it there, not this table.
// The Dawn in the prologue's crypt (prologue.ts): W x H, the crypt; Y0, the crypt's room row src/crypt-dawn-*.webp start at; HOLY, the floor
// it burns, row by row from row 0, lengths of runs out of it and in it in turn (base 36), as a room's own.
export const W = ${RW}, H = ${RH}, Y0 = ${Y0};
export const HOLY = '${rows.join(';')}';
`);
  const pre = post({ ...img, out: img.out.map((v, i) => v + hz.out[i]), emis: img.emi.filter((_, i) => i % 3 === 0).map((v, i) => v + img.emi[i * 3 + 1] + img.emi[i * 3 + 2]) }, { ...Crypt.POST, palette: Crypt.PAL });
  png('shots/crypt-dawn-preview.png', pre, W, H);
  console.log(['light', 'stones'].map((k) => `${k} ${(statSync(`src/crypt-dawn-${k}.webp`).size / 1024).toFixed(0)} kB`).join(', '));
}

/** Runs a line of Python (Pillow, as zone.gen.mjs writes its WebP) on `input`; its output. */
function python(code, input) {
  const r = spawnSync('python3', ['-I', '-c', `import sys; ${code}`], { input, maxBuffer: 1 << 28 });
  if (r.status) throw new Error(String(r.stderr));
  return r.stdout;
}
