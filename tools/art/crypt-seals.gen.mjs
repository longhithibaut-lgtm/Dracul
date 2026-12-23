// The three emptied sarcophagi of the prologue's crypt (src/prologue.ts, CRYPT.seals): what is left of what locked them.
// On each, a disc of the Order's red wax poured over the join of lid and flank, struck with its sun, snapped in two (one half
// still stuck, one fallen), its runs down the wood; the chains that went round it, cut, a length hanging, the rest in a
// heap on the floor. Built into the crypt's own scene (tools/art/rooms/crypt.mjs) and rendered there with its lights and
// shadows, over the coffins' windows only. The game draws the patch over the room's albedo, under the room's baked
// light, so the patch holds the new render divided by the old light; transparent where nothing changed.
// Writes src/crypt-seals.png (the windows side by side) and src/crypt-seals.data.ts. Usage: node tools/art/crypt-seals.gen.mjs
// (~20 s); also writes shots/crypt-seals-preview.png (lit as the mockups post it, x4: before, after).
import { mkdirSync, writeFileSync } from 'node:fs';
import { render, post, clamp, lerp, h2, vn3, L, mix, mul, sdRC, sdEll } from './maquettes/hub3/lib.mjs';
import { scene } from './rooms/crypt.mjs';
import { PAL, POST } from './rooms/crypts.mjs';
import { wx, wy, SN, C } from './rooms/common.mjs';
import { png } from './bake.mjs';

const SS = 3; // links a pixel or two thick: rendered larger, averaged down
const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nz = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

// ---- the coffin's flank, in its own frame (crypts.mjs furnish(): the bier's top at z 9, half as deep as 20) ----
const RIM = 31, BIER = 9, FRONT = 20;
/** The flank's y at x: widest a quarter from the head, tapering to the foot. */
const flank = (x) => (x > -25 ? lerp(19.9, 10.6, clamp((x + 25) / 68)) : lerp(19.9, 12.7, clamp((-25 - x) / 18)));

// ---- wax ----
const R = 9.5, WAX = [L('#661011'), L('#1e0304')];
const crack = (u) => 0.4 + 1.7 * Math.abs(((u * 0.28 + 20.3) % 2) - 1) - 0.12 * u; // the break, jagged
/** Half a seal (`half` 1 the upper, -1 the lower): `at` its disc's middle, `u`, `v`, `n` its axes (v up the stamp, n out of the wax). */
function seal(half, at, u, v, n) {
  const face = (x, y, z) => { const d = sub([x, y, z], at); return [dot(d, u), dot(d, v), dot(d, n)]; };
  const sun = (a, b) => { // the stamp's relief: a pressed field in a raised rim, the Order's sun standing in it
    const r = Math.hypot(a, b), t = Math.atan2(b, a), ray = Math.abs((((t / (Math.PI / 4)) % 1) + 1) % 1 - 0.5) * 2; // 1 on a ray
    return r > 7 ? 1 : r < 2.4 ? 0.95 : r > 3.1 && r < 6.2 && ray > 0.55 + 0.055 * r ? 0.9 : 0.15;
  };
  return {
    sdf: (x, y, z) => {
      const [a, b, c] = face(x, y, z), t = Math.atan2(b, a), edge = R + 0.7 * Math.sin(3 * t + 1) + 0.5 * Math.sin(5 * t);
      const w = Math.max(Math.hypot(a, b) - edge, Math.abs(c - 0.9) - 0.9 - 0.7 * sun(a, b));
      return Math.max(w, half * (crack(a) - b)) * 0.7;
    },
    mat: (m, x, y, z) => { const [a, b] = face(x, y, z), s = sun(a, b); return { alb: mul(mix(WAX[1], WAX[0], s), 0.85 + 0.3 * vn3(a * 0.5, b * 0.5, 0, 3)), wrap: 0.35, sss: 0.4, spec: 0.35, gloss: 24 }; },
    bounds: [at[0] - 13, at[1] - 13, at[2] - 13, at[0] + 13, at[1] + 13, at[2] + 13], step: 0.6,
  };
}
/** Runs of wax down the flank from [x, z], each `len` long, a bead at its end. */
function runs(list) {
  const parts = list.map(([x, z, len, w]) => { const y = flank(x) + 0.5, a = [x, y, z], b = [x + 0.3, y + 0.3, z - len]; return (X, Y, Z) => Math.min(sdRC(X, Y, Z, a, b, w, w * 0.55), sdEll(X, Y, Z, b[0], b[1], b[2], w * 0.95, w * 0.8, w * 1.25)); });
  const xs = list.map((r) => r[0]);
  return { sdf: (x, y, z) => Math.min(...parts.map((f) => f(x, y, z))), mat: () => ({ alb: WAX[0], wrap: 0.35, sss: 0.4, spec: 0.45, gloss: 30 }), bounds: [Math.min(...xs) - 3, 6, 5, Math.max(...xs) + 3, 26, 32], step: 0.8 };
}
/** Drops and crumbs of it on the floor. */
const crumbs = (list) => ({ sdf: (x, y, z) => Math.min(...list.map(([a, b, r]) => sdEll(x, y, z, a, b, 0.2, r, r * 1.1, 0.9))), mat: () => ({ alb: WAX[0], wrap: 0.35, spec: 0.35, gloss: 24 }), bounds: [Math.min(...list.map((c) => c[0])) - 3, Math.min(...list.map((c) => c[1])) - 3, -0.2, Math.max(...list.map((c) => c[0])) + 3, Math.max(...list.map((c) => c[1])) + 3, 3], step: 0.8 });

// ---- iron ----
const LINK = { le: 1.5, r: 1.95, w: 0.85 }, PITCH = 2 * (LINK.le + LINK.r - LINK.w) + 0.5;
/** Chain links strung along `path` (points), each turned a quarter from the last; the last one cut open. */
function chain(path, seed) {
  const links = [];
  let left = 0;
  for (let k = 1; k < path.length; k++) {
    let seg = sub(path[k], path[k - 1]), len = Math.hypot(...seg), t = nz(seg), s = left;
    for (; s <= len; s += PITCH) links.push([add(path[k - 1], t.map((v) => v * s)), t]);
    left = s - len;
  }
  const L_ = links.map(([c, t], k) => { // its frame: along the chain, across it in the wood's plane or out of it by turns
    const side = nz(crs(t, Math.abs(t[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])), out = nz(crs(side, t)), q = (k % 2 ? 1.15 : 0.1) + 0.5 * (h2(seed, k, 3) - 0.5);
    return { c, t, a: add(side.map((v) => v * Math.cos(q)), out.map((v) => v * Math.sin(q))), n: add(side.map((v) => -v * Math.sin(q)), out.map((v) => v * Math.cos(q))), open: k === links.length - 1 };
  });
  const f = (l, x, y, z) => {
    const d = [x - l.c[0], y - l.c[1], z - l.c[2]], a = dot(d, l.a), t = dot(d, l.t), n = dot(d, l.n);
    const ring = Math.hypot(Math.hypot(a, Math.max(0, Math.abs(t) - LINK.le)) - LINK.r, n) - LINK.w;
    return l.open ? Math.max(ring, Math.min(t - 0.6, a + 0.2)) : ring;
  };
  const b = [0, 1, 2].map((k) => Math.min(...links.map(([c]) => c[k])) - 5).concat([0, 1, 2].map((k) => Math.max(...links.map(([c]) => c[k])) + 5));
  return {
    sdf: (x, y, z) => { let d = 1e9; for (const l of L_) d = Math.min(d, f(l, x, y, z)); return Math.max(d, -z - 0.5); },
    mat: (m, x, y, z) => ({ alb: mix(L('#6a665e'), L('#5a3520'), clamp(vn3(x * 0.5, y * 0.5, z * 0.5, seed) * 2.2 - 0.9)), wrap: 0.25, spec: 0.7, gloss: 22 }), bounds: b, step: 0.8,
  };
}
/** Over the flank's rim at x and down it to height z. */
const hang = (x, z, from = 5) => [[x, flank(x) - from, RIM + 4.2], [x, flank(x) - 0.5, RIM + 3.8], [x, flank(x) + 1.8, RIM + 1], [x + 0.4, flank(x) + 1.9, z]];
/** A length lying on the floor from [x, y], thrown down in slack loops, `n` points of it, `r` wide. */
const heap = (x, y, n, r, seed) => Array.from({ length: n }, (_, k) => { const a = seed + k * 0.62, q = r * (1 - 0.3 * k / n); return [x + Math.cos(a) * q + k * 1.7, y + Math.sin(a) * q * 0.8, 0.9 + (k > 8 ? 1.5 : 0)]; });

// ---- the three: middle x and y of the coffin (world), what lies on it ----
const tilt = (a) => [Math.cos(a), Math.sin(a), 0], tiltV = (a) => [Math.sin(a), -Math.cos(a), 0]; // lying on the floor, turned by a
const onFlank = (x, a = 0) => { const s = (flank(x + 3) - flank(x - 3)) / 6, u = nz([1, s, 0]), n = nz([-s, 1, 0]); return [nz(add(u.map((v) => v * Math.cos(a)), [0, 0, Math.sin(a)])), nz(add(u.map((v) => -v * Math.sin(a)), [0, 0, Math.cos(a)])), n]; };
const SETS = [
  { x: 392, y: 234, cx: wx(392) - 12, parts: [ // its lid thrown aside: the lower half still stuck, the upper on the floor
    seal(-1, [-24, flank(-24), 24], ...onFlank(-24, 0.08)), runs([[-29, 17, 5, 1.1], [-24.5, 15.5, 8.5, 1.4], [-20, 17, 3, 1]]),
    seal(1, [-24, 33, 0.2], tilt(3.5), tiltV(3.5), [0, 0, 1]), crumbs([[-13, 30, 1.3], [-10, 35, 0.9], [-36, 30, 1]]),
    chain(hang(-39, 14), 3), chain([[34, flank(34) + 1.8, RIM], [34, flank(34) + 1.9, BIER + 2], [35, FRONT + 1.6, BIER + 0.8], [35, FRONT + 2.4, 2], ...heap(27, 32, 9, 7, 5)], 7)] },
  { x: 104, y: 384, cx: wx(104) + 12, parts: [ // (a pillar hides its left half)
    seal(-1, [31, flank(31), 23.5], ...onFlank(31, -0.12)), runs([[27, 16.5, 7, 1.2], [32, 15, 4, 1], [36, 17, 2.5, 0.9]]),
    seal(1, [20, 34, 0.2], tilt(2.7), tiltV(2.7), [0, 0, 1]), crumbs([[31, 32, 1.2], [9, 31, 0.9]]),
    chain(hang(42.5, 13), 5), chain(heap(27, 32, 9, 7, 3.6), 9)] },
  { x: 380, y: 384, cx: wx(380), parts: [ // its lid shut again on nothing: both halves in place, slipped apart
    seal(1, [-28, flank(-26) + 0.3, 27.5], ...onFlank(-27, 0.32)), seal(-1, [-24, flank(-24), 23], ...onFlank(-24, -0.08)), runs([[-30, 17, 4, 1], [-25, 15, 6, 1.4], [-20, 17, 8, 1.1]]), crumbs([[-22, 26, 1.2], [-27, 30, 0.9]]),
    chain(hang(29, 12, 14), 4), chain(hang(-40, 21, 9), 6), chain(heap(16, 33, 10, 8, 3.6), 8)] },
];

// ---- rendered in the crypt, with and without, a window round each ----
const sc = await scene(), base = sc.objects.length;
for (const s of SETS) for (const m of s.parts) sc.objects.push({ name: 'seals', pos: [s.cx, wy(s.y - 7), 0], yaw: 0, ...m, id: sc.objects.length });
const big = (o) => ({ ...o, pos: o.pos.map((v) => v * SS), sdf: (x, y, z) => o.sdf(x / SS, y / SS, z / SS) * SS, mat: (m, x, y, z, ...n) => o.mat(m, x / SS, y / SS, z / SS, ...n), bounds: o.bounds.map((v) => v * SS) });
const env = sc.env && ((x, y, z, ...v) => { const r = sc.env(x / SS, y / SS, z / SS, ...v); return r && { ...r, t: r.t * SS, P: r.P.map((q) => q * SS) }; });
const envShadow = sc.envShadow && ((...a) => sc.envShadow(...a.map((v) => v / SS)));
const BIG = { ...sc, W: sc.W * SS, H: sc.H * SS, env, envShadow, objects: sc.objects.map(big), lights: sc.lights.map((l) => ({ ...l, p: l.p.map((v) => v * SS), r0: l.r0 * SS, R: l.R * SS, pad: (l.pad ?? 1) * SS })) };
/** The window [x0, y0, w, h] (texels) of the scene of the first `n` objects, `k` times larger. */
function shot(k, n, [x0, y0, w, h]) {
  const s = k > 1 ? BIG : sc, off = y0 * k, objects = s.objects.slice(0, n);
  return render({ ...s, objects, W: w * k, H: h * k, offX: (s.offX ?? 0) + x0 * k, off: (s.off ?? 0) + off, clip: undefined });
}
const WINS = SETS.map((s) => [Math.round(s.cx) - 60, Math.round(2 * s.y) - 66, 120, 92]), W = WINS.reduce((a, w) => a + w[2], 0), H = WINS[0][3];
const sheet = new Uint8ClampedArray(4 * W * H), pre = { a: new Float32Array(3 * W * H), b: new Float32Array(3 * W * H) }, t0 = Date.now();
let ox = 0;
for (const win of WINS) {
  const [, , w, h] = win, flat = shot(1, base, win), a = shot(SS, base, win), b = shot(SS, sc.objects.length, win);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, old = [0, 0, 0], now = [0, 0, 0], ours = [0, 0, 0], skin = [0, 0, 0];
    let on = 0;
    for (let j = 0; j < SS; j++) for (let k = 0; k < SS; k++) {
      const q = (y * SS + j) * w * SS + x * SS + k, mine = b.oid[q] >= base;
      if (mine) on++;
      for (let c = 0; c < 3; c++) { old[c] += a.out[3 * q + c]; now[c] += b.out[3 * q + c]; if (mine) { ours[c] += b.out[3 * q + c]; skin[c] += b.alb3[3 * q + c]; } }
    }
    const cover = on >= SS * SS / 2, shade = clamp((now[0] + now[1] + now[2] + 1e-4) / (old[0] + old[1] + old[2] + 1e-4)), o = 4 * (y * W + ox + x), p = 3 * (y * W + ox + x);
    for (let c = 0; c < 3; c++) {
      const alb = flat.alb3[3 * i + c], was = flat.out[3 * i + c], light = was / Math.max(alb, 1e-4), own = cover ? skin[c] / on : alb;
      const full = cover ? ours[c] / on : on ? was : was * shade;
      // The quotient, bent so it never passes 1.4 times its own colour: over dark wood it runs away, and his lantern would set it ablaze.
      const r = (full / Math.max(own, 1e-4) + 0.004) / (light + 0.004);
      sheet[o + c] = Math.round(Math.min(1, cover ? (own * 1.4 * r) / (r + 0.4) : alb * r) ** (1 / 2.2) * 255);
      pre.a[p + c] = was; pre.b[p + c] = full;
    }
    sheet[o + 3] = cover || (!on && shade < 0.93) ? 255 : 0;
  }
  ox += w;
}
png('src/crypt-seals.png', sheet, W, H, true);
ox = 0;
writeFileSync('src/crypt-seals.data.ts', `// Generated by tools/art/crypt-seals.gen.mjs: edit the wax and the chains there, not this table.
// The patches of src/crypt-seals.png (the prologue's broken seals and cut chains), each its x in the sheet, where it goes
// in the crypt, its size (texels: two a room px), its depth.
export const PATCHES: [number, number, number, number, number, number][] = ${JSON.stringify(WINS.map(([x, y, w, h], k) => { const r = [ox, x, y, w, h, SETS[k].y - 10]; ox += w; return r; }))};
`);
const px = [pre.a, pre.b].map((out) => post({ out, W, H, emis: new Float32Array(W * H) }, { ...POST, vignette: 0, palette: PAL })), K = 4, big4 = new Uint8ClampedArray(4 * W * K * H * K * 2);
for (let y = 0; y < 2 * H * K; y++) for (let x = 0; x < W * K; x++) { const q = Math.floor(y / K); big4.set(px[Math.floor(q / H)].subarray(4 * ((q % H) * W + Math.floor(x / K)), 4 * ((q % H) * W + Math.floor(x / K)) + 4), 4 * (y * W * K + x)); }
mkdirSync('shots', { recursive: true });
png('shots/crypt-seals-preview.png', big4, W * K, 2 * H * K);
console.log(`${WINS.length} windows, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
