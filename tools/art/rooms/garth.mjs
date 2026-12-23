// The cloister's ground (tools/art/rooms/cloister.mjs), painted texel by texel in flat tones, never noise. The Dawn above
// it never moves: what it always reaches is parched (bleached straw in mats, dust cracked in plates, bare flags), and what
// the shade always keeps is alive (dark grass, moss in the joints), so where the grass is green nothing burns. Tones are
// given as they show on the screen, in the sun or in the shade, and turned back into what the ground must reflect.
import { vn, fbm, h2, hex, clamp } from '../maquettes/hub3/lib.mjs';

/** The screen's tone curve (src/dark.ts, lib.mjs post()) for light `v`, and the light a shown value `t` needs. */
export const tone = (v) => { v = Math.max(0, v * 3 - 0.004); v = (v / (1 + v)) ** (1 / 2.2); return v + (v * v * (3 - 2 * v) - v) * 0.4; };
const untone = (t) => { let a = 0, b = 40; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (tone(m) < t) a = m; else b = m; } return a; };
/** What must be reflected under light `l` (rgb) to show as `c` ('#rrggbb'), the grade's desaturation undone. */
export const under = (l) => (c) => { const q = hex(c), y = 0.3 * q[0] + 0.59 * q[1] + 0.11 * q[2]; return q.map((v, k) => clamp(untone(clamp(y + (v - y) * 1.25, 0.02, 0.985)) / l[k], 0.0004, 0.95)); };

/** Paints the ground, W x H texels: returns { idx, tones, shade } (a tone's index per texel, each tone's albedo, the first of the shade's). `p`: the plan,
 *  room px: lit(x, y) where the Dawn falls, WALKS, CX, WELL, GRAVES, BURNT, DIAL, BEDS, STANDS, FALLEN; sun, shade: the lights on it. */
export function paint(W, H, { lit, WALKS, CX, WELL, GRAVES, BURNT, DIAL, BEDS, STANDS, FALLEN, FY0, FY1 }, sun, shade) {
  const tones = [], names = {}, S = under(sun), D = under(shade);
  const def = (o, f) => { for (const [k, c] of Object.entries(o)) { names[k] = tones.length; tones.push(f(c)); } };
  def({ // in the sun
    dust: '#c3b69d', dustL: '#d0c5af', dustD: '#ab9e88', crack: '#988873', peb: '#e2d8c2',
    straw: '#d1c8a8', strawL: '#e2dabf', strawD: '#b2a688', strawR: '#83775f', tip: '#efe8cf',
    flag: '#dfd6c2', flagB: '#d2c8b0', flagC: '#e8e1d0', flagL: '#f6f1e4', joint: '#a4937a', jointD: '#7c6b55',
    turned: '#9a836a', turnedD: '#786451', turnedL: '#b9a588', soot: '#2c2420', ash: '#9a9184', ashL: '#c4bdb0', husk: '#5e4836', bone: '#f8f3e6', cast: '#272c30',
  }, S);
  def({ // in the shade
    grass: '#1f2822', grassL: '#28332a', grassD: '#141b18', blade: '#3c4b38', soil: '#1b1c1c', soilL: '#242524',
    slab: '#2c353c', slabB: '#272f36', slabC: '#323c43', slabL: '#3f4a51', slabJ: '#151a1e', slabD: '#20282e', moss: '#252e2b', mossL: '#303c30', bloom: '#69736f', bloomL: '#939c94', old: '#200f0f', oldD: '#160a0b',
  }, D);
  const N = names, idx = new Uint8Array(W * H).fill(N.dust);
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? idx[y * W + x] : N.dust);
  const px = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) idx[y * W + x] = c; };
  const sunny = new Uint8Array(W * H); // where the Dawn falls
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) sunny[y * W + x] = lit(x >> 1, y >> 1) ? 1 : 0;
  const walk = (Y) => WALKS.find(([a, b]) => Y >= a && Y < b);

  // ---- where the flags lie: the two paths, the ring round the well, the sundial's round; the beds; bare ground ----
  const q = 0.616, dWell = (x, y) => Math.hypot((x / 2 - WELL.x), (y / 2 - WELL.y) / q), dDial = (x, y) => Math.hypot(x / 2 - DIAL.x, (y / 2 - DIAL.y) / q);
  const inBed = (x, y) => BEDS.find((b) => x >= 2 * b.x && x < 2 * (b.x + b.w) && y >= 2 * b.y && y < 2 * (b.y + b.h));
  // coursed flags of uneven widths: rows of `rh` texels, `w0`..`w1` wide; returns [slab id, its edges' distances]
  const course = (x, y, rh, w0, w1, seed) => {
    const row = Math.floor(y / rh), P = Math.floor((w0 + w1) / 2), sx = x + h2(row, 1, seed) * P, k = Math.floor(sx / P);
    const e = (n) => n * P + Math.round((h2(n, row, seed + 1) - 0.5) * (w1 - w0)); // the slab's west edge
    const c = sx < e(k) ? k - 1 : sx >= e(k + 1) ? k + 1 : k;
    return { id: c * 131 + row * 7, w: Math.floor(sx - e(c)), e: Math.floor(e(c + 1) - 1 - sx), n: y - row * rh, s: row * rh + rh - 1 - y };
  };
  // broken flags of no set shape, about `CW` x `CH` texels: the slab under a texel (its middle, how far in from its joint, which side)
  const broken = (x, y, CW, CH, seed) => {
    x += (vn(x / 16, y / 11, seed) - 0.5) * 5; y += (vn(x / 16, y / 11, seed + 1) - 0.5) * 4;
    const gx = Math.floor(x / CW), gy = Math.floor(y / CH), k = CW / CH; let a = 1e9, b = 1e9, o = null;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = (gx + i + 0.5 + (h2(gx + i, gy + j, seed + 2) - 0.5) * 0.62 + ((gy + j) & 1) * 0.35) * CW, cy = (gy + j + 0.5 + (h2(gx + i, gy + j, seed + 3) - 0.5) * 0.5) * CH, d = Math.max(Math.abs(x - cx), Math.abs(y - cy) * k) * 0.55 + Math.hypot(x - cx, (y - cy) * k) * 0.45;
      if (d < a) { b = a; a = d; o = { id: (gx + i) * 131 + (gy + j) * 7, cx, cy }; } else if (d < b) b = d;
    }
    const e = (b - a) / 1.5; return { ...o, k: e, up: (o.cx - x) / CW + (o.cy - y) / CH };
  };
  // flags laid in rings round (cx, cy)
  const ringed = (d, a, rings, seed, disc) => { for (let k = 0; k < rings.length - 1; k++) if (d >= rings[k] && d < rings[k + 1]) {
    if (disc && k < 2) return { id: 16 + k, w: 9, e: 9, n: 9, s: 9 };
    const n = Math.round(rings[k + 1] * 6.283 / (rings[k + 1] > 30 ? 13 : 10)), t = (a / 6.2832 + 1 + h2(k, 2, seed) * 0.5) % 1 * n, u = t - Math.floor(t), arc = 6.283 * d / n * 2;
    return { id: k * 53 + Math.floor(t), w: Math.floor(u * arc), e: Math.floor((1 - u) * arc), n: Math.floor((d - rings[k]) * 1.6), s: Math.floor((rings[k + 1] - d) * 1.6) - 1 }; } return null; };
  const HALF = [20, 16]; // the paths' half widths (texels): up the middle, across at the well
  const slabAt = (x, y) => {
    const dw = dWell(x, y), dd = dDial(x, y);
    if (dw < 34) return ringed(dw, Math.atan2((y / 2 - WELL.y) / q, x / 2 - WELL.x), [0, 13, 20, 27, 34], 5);
    if (dd < DIAL.r) return ringed(dd, Math.atan2((y / 2 - DIAL.y) / q, x / 2 - DIAL.x), [0, 9, 33, DIAL.r], 9, true);
    const X = x - 2 * CX, Y = y - 2 * WELL.y;
    if (Math.abs(X) < HALF[0] + 16) { const c = broken(x, y, 21, 15, 21); if (Math.abs(c.cx - 2 * CX) < HALF[0] + (h2(c.id, 5, 4) < 0.3 ? 8 : 2)) return c; }
    if (Math.abs(Y) < HALF[1] + 14) { const c = broken(x, y, 24, 14, 33); if (Math.abs(c.cy - 2 * WELL.y) < HALF[1] + (h2(c.id, 5, 4) < 0.25 ? 6 : 1)) return c; }
    return null;
  };
  /** One flag's texel: a flat tone each, its lit edge, its joint, here and there a crack, a hollow worn in it, or a gap. */
  const lay = (x, y, s, on) => {
    const { id } = s; if (h2(id, 8, 11) < 0.05) return null;
    const joint = s.k === undefined ? s.e <= 0 || s.s <= 0 : s.k < 0.95, brow = s.k === undefined ? s.n === 0 || s.w === 0 : s.k < 2.1 && s.up > 0.25;
    const t = h2(id, 7, 11) < 0.45 ? 0 : h2(id, 7, 11) < 0.75 ? 1 : 2, base = on ? [N.flag, N.flagB, N.flagC][t] : [N.slab, N.slabB, N.slabC][t];
    if (joint) return on ? (vn(x / 9, y / 6, 13) < 0.55 ? N.joint : N.jointD) : N.slabJ;
    if (brow && vn(x / 5, y / 4, 14) > 0.4) return on ? N.flagL : N.slabL;
    if (!brow && s.k < 3 && vn(x / 3, y / 2.4, 15) > 0.74) return on ? N.joint : N.slabJ; // chipped
    if (h2(id, 9, 11) < 0.16 && Math.abs(fbm(x / 13, y / 9, 2, 57 + (id & 7)) - 0.5) < 0.018) return on ? N.jointD : N.slabJ; // a crack
    if (vn(x / 8, y / 3.6, 60 + (id & 15)) > 0.72) return on ? (t === 1 ? N.dustL : N.flagB) : N.slabD; // worn hollows
    return base;
  };

  // ---- the lie of the land: grass in mats over the earth ----
  const GRASS = new Uint8Array(W * H); // 0 none, 1 straw, 2 alive
  const wild = (x, y) => vn(x / 74, y / 46, 91) * 0.62 + vn(x / 27, y / 17, 92) * 0.28 + vn(x / 9, y / 6, 93) * 0.1;
  for (let y = 0; y < H; y++) {
    const Y = y / 2, wk = walk(Y);
    for (let x = 0; x < W; x++) {
      const i = y * W + x, green = !sunny[i];
      if (wk) { // a walk: broad flags, worn down the middle, moss creeping in from the garth
        const s = broken(x, y, 43, 21, 41); let c = lay(x, y, s, sunny[i]) ?? (sunny[i] ? N.jointD : s.k < 1.6 ? N.slabJ : N.slabD); // (a flag sunk or gone)
        const m = Math.min(Y - wk[0], wk[1] - Y);
        if (!sunny[i]) { if (fbm(x / 26, y / 13, 3, 95) > 0.68 + m / 45) c = s.k < 1.6 ? N.mossL : N.moss; else if (s.k < 0.95 && vn(x / 19, y / 13, 96) > 0.62) c = N.moss; }
        idx[i] = c; continue;
      }
      if (Y >= FY1 || Y < FY0) continue;
      const w = wild(x, y), edge = WALKS.some(([a, b]) => Y >= a - 4 && Y < b + 4);
      if (edge) { const s = course(x, y, 8, 18, 34, 47); const c = lay(x, y, s, sunny[i]); idx[i] = c ?? (sunny[i] ? N.dustD : N.soil); if (w > 0.6 && c === null) GRASS[i] = green ? 2 : 1; continue; } // the drip course
      const s = slabAt(x, y);
      if (s) { const c = lay(x, y, s, sunny[i]); if (c !== null) { idx[i] = c; continue; } }
      const bed = inBed(x, y);
      if (bed) { // furrows, dug and left: broken ridges, a lit crest, a dark trough
        const bx = x - 2 * bed.x, by = y - 2 * bed.y, ends = Math.min(bx, 2 * bed.w - 1 - bx) + (vn(x / 7, y / 4, 97) - 0.5) * 12, k = by + (fbm(x / 22, Math.floor(by / 12), 3, 98) - 0.5) * 9, f = ((k % 12) + 12) % 12, gap = vn(x / 17, Math.floor(k / 12) * 3, 99);
        if (ends > 3 && by > 2 && by < 2 * bed.h - 2) { const lo = gap > 0.68; idx[i] = sunny[i] ? (f < 1.6 && !lo ? N.turnedL : f < 6 ? (lo ? N.dustD : N.turned) : f < 8.4 && !lo ? N.turnedD : N.turned) : f < 6 ? N.soilL : N.soil; continue; }
      }
      if (green) { idx[i] = sunny[i] ? N.dustD : N.soil; if (w > 0.3) GRASS[i] = 2; }
      else { idx[i] = N.dust; if (w + (vn(x / 5, y / 2.5, 90) - 0.5) * 0.09 > 0.55) GRASS[i] = 1; }
    }
  }
  // the bare dust, cracked in plates where it is widest
  for (let y = 2 * FY0; y < 2 * FY1; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (idx[i] !== N.dust || GRASS[i]) continue;
    const w = wild(x, y);
    if (w < 0.41) { const CW = 25, CH = 15, X = x + (vn(x / 13, y / 9, 86) - 0.5) * 9, Y = y + (vn(x / 13, y / 9, 87) - 0.5) * 6, gx = Math.floor(X / CW), gy = Math.floor(Y / CH); let a = 1e9, b = 1e9, id = 0;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const cx = (gx + k + 0.15 + 0.7 * h2(gx + k, gy + j, 81)) * CW, cy = (gy + j + 0.15 + 0.7 * h2(gx + k, gy + j, 82)) * CH, d = Math.hypot(X - cx, (Y - cy) * 1.5); if (d < a) { b = a; a = d; id = (gx + k) * 31 + gy + j; } else if (d < b) b = d; }
      const open = vn(x / 17, y / 12, 88); idx[i] = b - a < 1.3 && open > 0.42 ? N.crack : b - a < 2.8 && open > 0.5 ? N.dustL : h2(id, 2, 83) < 0.25 ? N.dustL : N.dust; }
    else if (w < 0.47 && vn(x / 11, y / 4, 84) > 0.7) idx[i] = N.dustL;
    else if (vn(x / 14, y / 4.5, 85) > 0.77) idx[i] = N.dustD;
  }

  // ---- the grass: mats with a fringe of blades hanging over their south edge, standing at their north one ----
  const mat = (g, x, y) => (g === 2 ? (fbm(x / 30, y / 8, 3, 71) > 0.57 ? N.grassL : fbm(x / 26, y / 6, 3, 79) > 0.62 ? N.grassD : N.grass) : fbm(x / 30, y / 7, 3, 72) > 0.57 ? N.strawL : fbm(x / 26, y / 5, 3, 78) > 0.64 ? N.strawD : N.straw);
  for (let i = 0; i < W * H; i++) if (GRASS[i]) idx[i] = mat(GRASS[i], i % W, (i / W) | 0);
  for (let y = 1; y < H - 6; y++) for (let x = 0; x < W; x++) {
    const g = GRASS[y * W + x]; if (!g) continue;
    if (!GRASS[(y + 1) * W + x]) { const n = Math.floor(h2(x >> 1, y >> 2, 73) * 4); for (let k = 1; k <= n; k++) px(x, y + k, g === 2 ? N.grass : N.straw); px(x, y + n + 1, g === 2 ? N.grassD : N.strawR); }
    if (!GRASS[(y - 1) * W + x]) { const n = Math.floor(h2(x, y >> 2, 74) * 3.4); for (let k = 1; k <= n; k++) px(x, y - k, g === 2 ? N.grassL : N.strawL); }
  }
  /** A tuft of `n` blades up to `s` texels high, rooted at (x, y), its shade falling away from the Dawn. */
  const tuft = (x, y, n, s, seed) => {
    const live = GRASS[clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)] === 2 || !sunny[clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)];
    const [root, body, light, tip] = live ? [N.grassD, N.grassL, N.blade, N.blade] : [N.strawR, N.strawD, N.strawL, N.tip];
    for (let k = -n >> 1; k < n / 2 + 3; k++) px(x + k + 1, y + 1, root);
    if (s > 5) for (let k = 0; k < n / 2 + 2; k++) px(x + k + 3, y + 2, root);
    for (let b = 0; b < n; b++) {
      const u = n > 1 ? b / (n - 1) - 0.5 : 0, h = Math.max(2, Math.round(s * (1 - 1.1 * u * u * 2) * (0.6 + 0.4 * h2(b, seed, 75)))), lean = u * s * 0.9 + (h2(b, seed, 76) - 0.5) * 2;
      for (let k = 0; k <= h; k++) { const t = k / h; px(Math.round(x + u * n * 0.8 + lean * t * t), y - k, t < 0.25 ? root : t < 0.6 ? body : t > 0.9 && b % 2 ? tip : b % 3 === 2 ? body : light); }
    }
  };
  // tufts gather in clumps on the mats' heart, on their rims and in the flags' joints, leaving calm between
  for (let gy = 0; gy < H / 11; gy++) for (let gx = 0; gx < W / 14; gx++) {
    const x = Math.floor((gx + h2(gx, gy, 61)) * 14), y = Math.floor((gy + h2(gx, gy, 62)) * 11), r = h2(gx, gy, 63);
    if (y < 2 * FY0 + 8 || y > 2 * FY1 - 4 || inBed(x, y)) continue;
    const g = GRASS[Math.min(H - 1, y) * W + Math.min(W - 1, x)], c = at(x, y), clump = vn(x / 40, y / 26, 64);
    if (g && r < (clump > 0.6 ? 0.8 : 0.1)) tuft(x, y, 4 + Math.floor(h2(gx, gy, 65) * 4), 4 + Math.floor(h2(gx, gy, 66) * 5), gx * 77 + gy);
    else if (!g && (c === N.joint || c === N.jointD || c === N.slabJ) && r < 0.5) tuft(x, y, 3, 2 + Math.floor(h2(gx, gy, 66) * 3), gx * 77 + gy);
    else if (!g && c === N.dust && r < 0.13) tuft(x, y, 3 + Math.floor(h2(gx, gy, 65) * 3), 3 + Math.floor(h2(gx, gy, 66) * 4), gx * 77 + gy);
    else if (!g && c === N.dust && r > 0.95) { px(x, y, N.peb); px(x + 1, y, N.peb); px(x + 1, y + 1, N.crack); px(x + 2, y + 1, N.crack); if (r > 0.975) { px(x, y - 1, N.peb); px(x + 2, y, N.dustD); } } // a pebble
  }
  // the beds' withered rows, more gone than left
  for (const b of BEDS) for (let row = 0; row * 12 + 10 < 2 * b.h; row++) for (let x = 2 * b.x + 10, k = 0; x < 2 * (b.x + b.w) - 8; x += 9 + Math.floor(h2(k, row, b.x) * 9), k++) {
    if (h2(k, row, 69) < 0.35) continue;
    tuft(x, 2 * b.y + row * 12 + 6 + Math.floor(h2(k, row, 68) * 3), 5 + Math.floor(h2(k, row, 67) * 3), 5 + Math.floor(h2(k, row, 66) * 4), x + row);
  }

  // ---- the graves: a mound of turned earth south of each cross, its lit brow, its dark foot, edged with stones ----
  GRAVES.forEach((g, n) => {
    const cx = 2 * g.x + 1, cy = 2 * g.y + 23;
    for (let y = -17; y <= 19; y++) for (let x = -16; x <= 17; x++) {
      const X = cx + x, Y = cy + y, w = fbm(X / 7, Y / 5, 2, 51 + n) - 0.5, d = (Math.abs(x / 13) ** 3 + Math.abs(y / 16) ** 3) ** 0.4 + w * 0.75, on = sunny[Y * W + X];
      if (d > 1) { if (d < 1.2 && x + y > 2) px(X, Y, on ? N.dustD : N.soil); continue; }
      const u = (x / 11) * 0.7 + y / 15 + w * 1.4; // how far down its sunless side
      px(X, Y, on ? (d > 0.86 && u > 0.2 ? N.turnedD : u < -0.55 ? N.turnedL : u < 0.5 ? N.turned : N.turnedD) : u < -0.2 ? N.soilL : N.soil);
    }
    if (h2(n, 4, 52) < 0.6) for (let k = 0; k < 3; k++) tuft(cx - 8 + Math.floor(h2(n, k, 53) * 16), cy + Math.floor(h2(n, k, 54) * 9), 3, 3 + Math.floor(h2(n, k, 55) * 3), n * 9 + k);
  });

  // tall dry stands no one mows, at the foot of what stands: `STANDS`, room px, how many tufts, how wide
  STANDS.forEach(([X, Y, n, w], j) => { for (let k = 0; k < n; k++) { const u = h2(j, k, 41) + h2(j, k, 42) - 1, y = Math.round(2 * Y + (k / n) * 7), x = Math.round(2 * X + u * 2 * w); tuft(x, y, 5 + Math.floor(h2(j, k, 43) * 4), Math.round((7 + h2(j, k, 44) * 8) * (1 - Math.abs(u) * 0.6)), j * 50 + k); } });
  // the small stones fallen from the arcades (cloister.mjs FALLEN) lie too low to shelter anyone: their shade is painted
  for (const [X, Y, z] of FALLEN) for (let k = 0; k < z * 1.5; k++) for (let j = -z * 0.75; j <= z * 0.75; j++) if (j < z * 0.75 - k * 0.12 && j > -z * 0.55 + k * 0.1) px(2 * X + k * 0.85 + z * 0.15, 2 * Y + k * 0.42 + j * 0.62, N.cast);
  // where nothing burns something still flowers
  for (let k = 0; k < 260; k++) { const c = Math.floor(k / 20), x = Math.floor((h2(c, 1, 45) * 0.96 + 0.02) * W + (h2(k, 2, 45) + h2(k, 3, 45) - 1) * 46), y = Math.floor(2 * FY0 + 60 + h2(c, 4, 45) * (H - 330) + (h2(k, 5, 45) + h2(k, 6, 45) - 1) * 22), i = y * W + x; if (x < 1 || x >= W - 1 || sunny[i] || sunny[i + W] || ![N.grass, N.grassL, N.grassD, N.blade].includes(idx[i])) continue; px(x, y, N.bloomL); if (k % 3) px(x + 1, y, N.bloom); px(x, y + 1, N.blade); }

  // ---- the sundial: its hour lines cut from the foot of the broken gnomon; the one hour it still told, grown over ----
  { const cx = 2 * DIAL.x, cy = 2 * DIAL.y;
    for (let y = -2 * DIAL.r; y <= 2 * DIAL.r; y++) for (let x = -2 * DIAL.r; x <= 2 * DIAL.r; x++) {
      const dx = x / 2, dy = y / 2 / q, d = Math.hypot(dx, dy); if (d > DIAL.r) continue;
      const a = Math.atan2(dy, dx), X = cx + x, Y = cy + y, h = a / (Math.PI / 12), off = Math.abs(h - Math.round(h)) * (Math.PI / 12) * d;
      const north = a < -0.05 && a > -Math.PI + 0.05;
      if (Math.abs(d - 9) < 0.55 || Math.abs(d - 32.6) < 0.6 || Math.abs(d - DIAL.r + 0.6) < 0.6) px(X, Y, N.jointD);
      else if (Math.abs(d - 30.6) < 0.35) px(X, Y, N.joint);
      else if (!north && d > 11 && d < 30 && off < 0.42) px(X, Y, Math.round(h) % 3 === 0 ? N.jointD : N.joint);
      else if (d > 35 && off < (Math.round(h) % 3 ? 0.5 : 1.3) && d < 39) px(X, Y, N.jointD);
    }
    for (let k = 10; k < 62; k++) { const w = 1.6 - k * 0.012, X = cx + k * 0.79, Y = cy + k * 0.446; for (let j = -2; j <= 2; j++) if (Math.abs(j) < w && vn(k / 5, j, 56) > 0.22) px(X, Y + j, vn(k / 3, j, 57) > 0.6 ? N.strawR : N.husk); }
    for (const [[x0, y0], [x1, y1]] of [[[-86, 6], [-50, 14]], [[-50, 14], [-28, 32]], [[-28, 32], [-22, 54]], [[-50, 14], [-44, -4]], [[56, -30], [40, -14]], [[40, -14], [46, 2]]]) for (let k = 0; k <= 40; k++) { const X = cx + x0 + (x1 - x0) * k / 40 + Math.round((vn(k / 5, x0, 58) - 0.5) * 5), Y = cy + y0 + (y1 - y0) * k / 40; px(X, Y, N.jointD); if (k % 3) px(X + 1, Y + 1, N.flagL); } // split by the heat
    for (let y = -6; y <= 4; y++) for (let x = -3; x <= 9; x++) if (y <= 1 && x >= -1 - (y + 6) * 0.2 && x < 1 + (y + 6) * 0.9) px(cx + x - 2, cy + y, x < 1 ? N.husk : N.soot); // the stump of its gnomon
  }
  // ---- where the Dawn caught one of his kind: the burn, his ash blown away from the light ----
  { const cx = 2 * BURNT[0], cy = 2 * BURNT[1];
    for (let y = -30; y <= 64; y++) for (let x = -44; x <= 92; x++) {
      const X = cx + x, Y = cy + y, n = vn(X / 6, Y / 4, 58), d = Math.hypot(x / 25, (y - 2) / 21) + (n - 0.5) * 0.5;
      if (d < 0.8) px(X, Y, N.soot); else if (d < 1.02) px(X, Y, N.husk);
      else if (d < 1.4 && vn(X / 4, Y / 3, 59) > 0.6) px(X, Y, N.ash);
      const t = (x * 0.87 + y * 0.49) / 90, o = Math.abs(-x * 0.49 + y * 0.87);
      if (t > 0.2 && t < 1 && o < 11 * (1 - t) + 3 && vn(X / 8, Y / 2.6, 60) > 0.5 + t * 0.25 && d > 0.9) px(X, Y, vn(X / 5, Y / 3, 61) > 0.5 ? N.ashL : N.ash);
    } }
  // old blood dragged along the walks, dry
  for (const [x0, y0, x1, y1] of [[120, 1544, 280, 1556], [280, 1556, 420, 1540], [640, 628, 760, 590]]) {
    const n = Math.hypot(x1 - x0, y1 - y0); for (let k = 0; k < n; k++) { const X = x0 + (x1 - x0) * k / n, Y = y0 + (y1 - y0) * k / n + (vn(k / 16, 0, 62) - 0.5) * 6; for (let j = -4; j <= 4; j++) if (vn(X / 9, (Y + j) / 1.7, 63) > 0.42 + Math.abs(j) / 14 && !sunny[Math.floor(Y + j) * W + Math.floor(X)]) px(X, Y + j, vn(X / 6, Y + j, 64) > 0.6 ? N.oldD : N.old); } }
  // whatever strayed over the shade's edge takes the light it lies in
  const PAIR = { dust: 'soilL', dustL: 'soilL', dustD: 'soil', crack: 'soil', peb: 'slabL', straw: 'grass', strawL: 'grassL', strawD: 'grassD', strawR: 'grassD', tip: 'blade', flag: 'slab', flagB: 'slabB', flagC: 'slabC', flagL: 'slabL', joint: 'slabJ', jointD: 'slabJ',
    turned: 'soilL', turnedL: 'soilL', turnedD: 'soil', soot: 'soil', ash: 'slabD', ashL: 'slabB', husk: 'soil', bone: 'slabL', cast: 'grassD' }, BACK = { grass: 'straw', grassL: 'straw', grassD: 'strawR', blade: 'strawL', soil: 'dustD', soilL: 'dust', slab: 'flag', slabB: 'flagB', slabC: 'flagC', slabL: 'flagL', slabJ: 'joint', slabD: 'flagB', moss: 'strawD', mossL: 'straw', old: 'husk', oldD: 'husk', bloom: 'straw', bloomL: 'tip' };
  const swap = tones.map((_, k) => { const n = Object.keys(names).find((v) => names[v] === k); return names[PAIR[n] ?? BACK[n]]; });
  for (let i = 0; i < W * H; i++) if ((idx[i] < N.grass) !== (sunny[i] === 1)) idx[i] = swap[idx[i]];
  return { idx, tones, shade: N.grass };
}
