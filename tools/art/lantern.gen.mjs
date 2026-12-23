// The Order's lantern (src/lantern.ts): a square lantern of wrought iron on a spiked foot driven into the floor, its
// panes sooty, its candles' wax run down the shaft, crowned with the Order's sun in tarnished gold. A small 3D model lit
// like the foes (tools/art/foes.gen.mjs: the cold rim, the warm fill, the vampire's lantern off-frame) and by its own
// flame, snapped onto their palette, at their density (a model unit a sheet px); rendered SS times larger, then averaged
// down, so its thin bars hold.
// Its frames: l3 whole, l2 its glass cracked, l1 leaning, a pane out, guttering, stub (the shaft snapped, the head dead beside
// it), head (the lantern alone, for the zone's poles: tools/art/rooms/zone-kit.mjs pole()).
// Writes src/lantern.png and src/lantern.data.ts. Usage: node tools/art/lantern.gen.mjs; PREVIEW=1 writes
// shots/lantern-preview.png (x6, on grey).
import { mkdirSync, writeFileSync } from 'node:fs';
import { camera, render, post, PALETTE, hex, L, mix, mul, vn3, clamp, sdBox, sdRC, sdEll, setMat } from './maquettes/hub3/lib.mjs';
import { writePNG } from './grand/lib.mjs'; // keeps the alpha channel

const cam = camera(38 * Math.PI / 180), SS = 3, FW = 76, FH = 100, SOLE = 86, YAW = 0.42, HEAD = 37; // HEAD: the lantern's floor, up its shaft
const PAL = [...PALETTE.filter(([r, g, b]) => Math.hypot(r - 131, g - 91, b - 51) > 2), ...['#fff4d4', '#f2dfa6', '#5e4a1e', '#7a5c26', '#886628', '#9c7c34', '#b8964a'].map((h) => hex(h).map((v) => v * 255))]; // less the leather brown that muddies it, the tarnished gold, and the flame's white
const M = { IRON: 1, GLASS: 2, GOLD: 3, WAX: 4, STONE: 5 };
const turn = (a, b, t) => { const c = Math.cos(t), s = Math.sin(t); return [c * a + s * b, c * b - s * a]; };

/** The head, z from its floor plate; `x, y` its own axes for the box (turned YAW), the sun facing us. Sets the material. */
function head(X, Y, z, hit) {
  const [x, y] = turn(X, Y, YAW), ax = Math.abs(x), ay = Math.abs(y);
  hit(sdBox(x, y, z, 0, 0, 10.5, 5.7, 5.7, 9.5, 0.3), M.GLASS);
  hit(sdBox(x, y, z, 0, 0, 0.6, 7.6, 7.6, 1.2, 0.4), M.IRON);
  hit(sdRC(X, Y, z, [0, 0, -6], [0, 0, -0.5], 1.6, 4), M.IRON);
  hit(Math.max(Math.hypot(ax - 6.1, ay - 6.1) - 1.1, z - 21, -z), M.IRON); // its corner posts
  hit(sdBox(ax, ay, z, 6, 3, 13.2, 0.5, 3.4, 0.55) , M.IRON); // and the bar across each pane
  hit(sdBox(ax, ay, z, 3, 6, 13.2, 3.4, 0.5, 0.55), M.IRON);
  hit(sdBox(x, y, z, 0, 0, 21.2, 9.2, 9.2, 1, 0.4), M.IRON); // the hood
  hit(Math.max((Math.max(ax, ay) - (8.6 - (z - 22) * 0.78)) * 0.72, z - 30, 22 - z), M.IRON);
  hit(sdRC(ax, ay, z, [8.6, 8.6, 21.5], [9.6, 9.6, 27], 0.9, 0.35), M.IRON); // a thorn at each corner
}
/** The sun of the Order on its stem, facing us, its middle at 0. */
function sun(x, y, z, hit) {
  const r = Math.hypot(x, z), a = Math.atan2(x, z), k = Math.round(a / (Math.PI / 4)), off = Math.abs(a - k * Math.PI / 4) * r, len = k % 2 ? 8.4 : 13;
  hit(sdRC(x, y, z, [0, 0, -15], [0, 0, -8], 1.9, 1), M.IRON);
  hit(Math.max(Math.abs(y) - 1.1, r - 4.6), M.GOLD);
  hit(Math.max(Math.abs(y) - 0.8, (off - 1.7 * (1 - (r - 3) / (len - 3)) - 0.25) * 0.8, r - len), M.GOLD);
}
const WAX = [[-3, 7.9, 5], [2.4, 7.9, 8.5], [5.4, 7.6, 3.4], [7.9, 1, 6]]; // runs down from the floor plate (its axes), so long

/** The lantern leaning by `lean` (rad), its head on it, or snapped: `broken`; or its head `alone`. */
function model(lean, broken, alone) {
  let d, m;
  const hit = (v, w) => { if (v < d) { d = v; m = w; } };
  const sdf = (x, y, z) => {
    [d, m] = [1e9, 0];
    if (alone) { head(x, y, z, hit); sun(x, y, z - 44, hit); setMat(m); return d; }
    for (const [fx, fy] of [[7.5, 4.5], [-7.5, 4.5], [6, -5.5], [-6, -5.5]]) { // its forged claws
      hit(sdRC(x, y, z, [0, 0, 11], [fx * 0.72, fy * 0.72, 6.2], 1.5, 1.35), M.IRON);
      hit(sdRC(x, y, z, [fx * 0.72, fy * 0.72, 6.2], [fx * 1.18, fy * 1.18, 0.2], 1.35, 0.7), M.IRON);
    }
    for (const [cx, cy, s] of [[3.5, 3.2, 1.7], [-4, 1.8, 1.4], [-1, 5, 1.2], [10.5, 1, 1.1], [-11, 3.5, 1.2]]) hit(sdBox(x, y, z, cx, cy, 0.4, s, s * 0.8, s * 0.7, 0.3), M.STONE); // the flag it split
    const [lx, lz] = turn(x, z - 12, lean); // leaning from its foot
    if (broken) {
      hit(Math.max(sdRC(lx, y, lz, [0, 0, -12], [0, 0, 11], 1.8, 1.7), lz - 8 - 2 * Math.sin(lx * 2.3 + y)), M.IRON);
      const [hx, hz] = turn(x - 5, z - 7.6, -1.42), [sx, sz] = turn(x + 17, z - 3, -0.5); // the head on its side behind it, the sun thrown clear, half sunk
      head(hx, y + 8, hz, hit);
      sun(sx, y - 3, sz, hit);
      for (const [cx, cy, a] of [[-8, 9, 0.4], [6, 16, 1.1], [-3, 13, 2], [14, 18, 0.2], [-15, 6, 2.6], [21, 15, 1.7]]) { const [gx, gy] = turn(x - cx, y - cy, a); hit(sdBox(gx, gy, z, 0, 0, 0.5, 1.6, 0.9, 0.5, 0.1), M.GLASS); }
    } else {
      hit(sdRC(lx, y, lz, [0, 0, -12], [0, 0, HEAD - 14], 1.8, 1.6), M.IRON);
      for (const k of [2, 13]) hit(sdEll(lx, y, lz, 0, 0, k, 2.9, 2.9, 1.7), M.IRON); // collars
      head(lx, y, lz + 12 - HEAD, hit);
      sun(lx, y, lz + 12 - HEAD - 44, hit);
      const [wx, wy] = turn(lx, y, YAW);
      for (const [cx, cy, len] of WAX) hit(sdRC(wx, wy, lz + 12 - HEAD, [cx, cy, 1.4], [cx * 0.99, cy * 0.99, -len], 0.95, 0.6), M.WAX);
      hit(sdRC(lx, y, lz, [1.2, 1.1, HEAD - 19], [1.2, 1.1, 6], 1.1, 0.6), M.WAX);
    }
    setMat(m);
    return d;
  };
  return sdf;
}

// ---- the panes: soot from the corners, the candles behind; `hp` cracks them ----
const CRACKS = { 2: [[4, 19, 0.5, 11.5], [0.5, 11.5, -3, 6], [0.5, 11.5, 5.5, 5]], 1: [[-5, 9, 0, 7], [0, 7, 2, 1.5], [0, 7, 5, 12]] };
const seg = (u, z, [a, b, c, d]) => { const t = clamp(((u - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)); return Math.hypot(u - a - t * (c - a), z - b - t * (d - b)); };
function pane(u, z, side, hp) {
  const soot = clamp(0.85 * (Math.abs(u) / 6) ** 3 + 0.9 * clamp((z - 13) / 7) ** 2 + 0.5 * vn3(u * 0.35 + side * 9, z * 0.22, 3, 7) - 0.12), f = Math.hypot(u * 0.75, (z - 8) * 0.52); // the flame's heart
  let glow = clamp(1.3 - f * 0.23) * (1 - 0.8 * soot);
  if (hp < 3 && CRACKS[2].some((s) => seg(u + side * 1.5, z, s) < 0.6)) glow *= 0.02;
  if (hp < 3 && !side && z < 7 - 1.5 * (u + 5.5)) return [0.03, 0.016, 0.007]; // a corner knocked out
  if (hp < 2) {
    if (CRACKS[1].some((s) => seg(u, z, s) < 0.42)) glow *= 0.12;
    const jag = 9.5 + 2.2 * Math.sin(u * 1.7 + side) + 1.2 * Math.sin(u * 3.1);
    if (!side && z > jag) return Math.hypot(u, (z - 11) * 0.6) < 1.5 ? [2.6, 1.5, 0.5] : [0.02, 0.012, 0.006]; // a pane out: the dark in it, the bare flame
    glow *= 0.62;
  }
  return mix(mul(L('#a86020'), 0.55), mul(L('#ffeec4'), 2.6), clamp(glow * 1.15) ** 2.2).map((v) => v * (0.25 + glow));
}

function cell(name) {
  const broken = name === 'stub', up = name === 'head' ? 0 : HEAD, hp = broken ? 0 : +name[1] || 3, lean = { l2: 0.04, l1: 0.13, stub: -0.2 }[name] ?? 0, sdf = model(lean, broken, !up);
  const mat = (m, x, y, z, nx, ny, nz) => {
    if (m === M.GLASS) {
      if (broken) return z < 1.2 ? { alb: L('#a8a890'), spec: 1, gloss: 30 } : { alb: L('#24261f'), spec: 1.6, gloss: 40 }; // shards; dead panes
      const [lx, lz] = turn(x, z - 12, lean), [u, v] = turn(lx, y, YAW), side = Math.abs(u) > Math.abs(v);
      return { alb: [0, 0, 0], emi: pane(side ? v : u, lz + 12 - up, side ? 1 : 0, hp), noShadow: true };
    }
    const n = vn3(x * 0.6, y * 0.6, z * 0.6, 4);
    return m === M.GOLD ? { alb: mix(L('#b89e48'), L('#5e5222'), 0.3 + 0.25 * n), spec: 0.9, gloss: 26, wrap: 0.35 }
      : m === M.WAX ? { alb: L('#94857a'), wrap: 0.5 }
        : m === M.STONE ? { alb: L('#6a6254'), wrap: 0.2 }
          : { alb: mix(L('#3a3a3c'), L('#4c2e1c'), clamp(n * 2.4 - 1.25)), spec: 0.55, gloss: 22, wrap: 0.25, rim: 1.2 }; // iron, rust in its hollows
  };
  const W = FW * SS, H = FH * SS, X = W / 2, k = (v) => v * SS;
  const flame = { p: [X + k(up * Math.sin(lean)), k(9), k(up - 3)], c: L('#ffd890'), I: hp === 1 ? 0.8 : 1.3, r0: k(14), R: k(70), noShadow: true };
  const img = render({ W, H, cam, off: -k(SOLE), env: null, ambient: L('#1a1c1e').map((v) => v * 0.9),
    objects: [{ name: 'lantern', pos: [X, 0, 0], yaw: 0, sdf: (x, y, z) => sdf(x / SS, y / SS, z / SS) * SS, mat: (m, x, y, z, ...n) => mat(m, x / SS, y / SS, z / SS, ...n), bounds: [k(-34), k(-14), k(-6), k(37), k(22), k(98)], id: 1, step: 0.6 }],
    lights: [
      { p: [X + k(30), k(-60), k(75)], c: L('#8098a2'), I: 3.4, r0: k(90), R: k(260), soft: 10 },
      { p: [X - k(70), k(70), k(140)], c: L('#a08a70'), I: 1, r0: k(130), R: k(420), soft: 12 },
      { p: [X + k(28), k(50), k(60)], c: L('#b8a68a'), I: 1.2, r0: k(40), R: k(170), soft: 6 }, // the vampire's lantern, off-frame
      ...(broken ? [] : [flame]),
    ] });
  const N = FW * FH, out = new Float32Array(3 * N), emis = new Float32Array(N), cover = new Uint8Array(N);
  for (let i = 0; i < W * H; i++) if (img.oid[i] >= 0) {
    const p = Math.floor(((i / W) | 0) / SS) * FW + Math.floor((i % W) / SS);
    cover[p]++;
    emis[p] += img.emis[i];
    for (let c = 0; c < 3; c++) out[3 * p + c] += img.out[3 * i + c];
  }
  for (let p = 0; p < N; p++) { emis[p] /= Math.max(1, cover[p]); for (let c = 0; c < 3; c++) out[3 * p + c] /= Math.max(1, cover[p]); }
  const px = post({ out, W: FW, H: FH, emis }, { exposure: 2.4, vignette: 0, desat: 0.1, grain: 0, dither: 0, palette: PAL });
  for (let p = 0; p < N; p++) px[4 * p + 3] = cover[p] >= 4 ? 255 : 0;
  return px;
}

const NAMES = ['l3', 'l2', 'l1', 'stub', 'head'], W = NAMES.length * FW, rgba = new Uint8ClampedArray(4 * W * FH);
NAMES.forEach((n, i) => { const px = cell(n); for (let y = 0; y < FH; y++) rgba.set(px.subarray(4 * y * FW, 4 * (y + 1) * FW), 4 * (y * W + i * FW)); });
if (process.env.PREVIEW) {
  for (let p = 0; p < W * FH; p++) if (!rgba[4 * p + 3]) rgba.set([40, 38, 32, 255], 4 * p);
  mkdirSync('shots', { recursive: true });
  writePNG('shots/lantern-preview.png', rgba, W, FH, 6);
} else {
  writePNG('src/lantern.png', rgba, W, FH);
  writeFileSync('src/lantern.data.ts', `// Generated by tools/art/lantern.gen.mjs: edit the lantern there, not this table.
// The Order's lantern's sheet (src/lantern.png): FW x FH cells in a row, its foot on row SOLE, centred; GLASS: its panes'
// middle, sheet px over its foot.
export const FW = ${FW}, FH = ${FH}, SOLE = ${SOLE}, GLASS = ${Math.round((HEAD + 9) * cam.c)};
export const FRAMES = ${JSON.stringify(NAMES)};
`);
}
