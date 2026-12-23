// The prologue's waking (src/prologue.ts), posed from the hero's own model (hero.mjs) for grand-hero.gen.mjs: lying on the
// lid of his sarcophagus under the stake, his hand closing on it, tearing it out, sitting up, on his feet, his lantern dead;
// lying in the refuge's coffin at the prologue's end; and the dead vampire the ghoul eats (another man: his own clothes,
// white hair, the belly opened).
// World frame of a cell: X = cell column, Y toward the camera, Z up from what he lies on, drawn at row `row` for Y = Z = 0.
import { hero, COLOURS as C, M } from './hero.mjs';
import { L, MAT, setMat, clamp, mix, mul, sdBox, sdEll, sdRC, smin, smax, vn, vn3, fbm3, h2, sstep } from './lib.mjs';

const CX = 60, INF = 1e9;
/** His sarcophagus as the crypt shows it (cell px): the lid's middle row, its half length and depth, the drop to the floor. */
const LID = { row: 49, hx: 43, hy: 16.2, floor: -37 };

// ---------- him, laid down ----------
/** A model laid on its back, the head to the left: its up is -X, its front is Z; soles at X = `x`, its axis at Y = `y`, Z = `z`. */
function laid(h, x, y, z) {
  const sdf = (X, Y, Z) => h.sdf(y - Y, Z - z, x - X);
  const mat = (m, X, Y, Z, nx, ny, nz) => h.mat(m, y - Y, Z - z, x - X, -ny, nz, -nx);
  return { name: 'hero', id: 1, step: 0.6, pos: [0, 0, 0], yaw: 0, sdf, mat, bounds: [x - 112, y - 34, z - 14, x + 4, y + 34, z + 50], on: ([a, b, c]) => [x - c, y - a, z + b] };
}
/** A model upright, turned by `yaw`, its soles' plane at Z = `z`. */
function upright(h, x, y, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { name: 'hero', id: 1, step: 0.6, pos: [x, y, z], yaw, sdf: h.sdf, mat: h.mat, bounds: h.bounds, on: ([a, b, d]) => [x + c * a - s * b, y + s * a + c * b, z + d] };
}

// ---------- what is round him ----------
const block = (x0, y0, z0, x1, y1, z1) => ({ name: 'solid', id: -2, pos: [0, 0, 0], sdf: (x, y, z) => sdBox(x, y, z, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, 0.8),
  mat: () => ({ alb: [0.05, 0.045, 0.035] }), bounds: [x0 - 1, y0 - 1, z0 - 1, x1 + 1, y1 + 1, z1 + 1] });
/** The sarcophagus: it hides and shades, it is not drawn (the room has it). */
const tomb = () => block(CX - LID.hx, -LID.hy, LID.floor, CX + LID.hx, LID.hy, 0);
const ground = () => block(-60, -80, -12, 180, 80, 0);
/** The rotten stake: from `a` (its split head) to `b` (its point), black, soft, the grain open. */
function stake(a, b, r = 3.7) {
  const ax = nz(sub(b, a)), len = Math.hypot(...sub(b, a)), side = nz(crs(ax, [0.3, 1, 0.2])), up = crs(side, ax);
  const uvw = (x, y, z) => { const p = [x - a[0], y - a[1], z - a[2]]; return [dot(p, side), dot(p, up), dot(p, ax)]; };
  return {
    name: 'stake', id: 1, step: 0.6, pos: [0, 0, 0],
    bounds: [0, 1, 2].map((k) => Math.min(a[k], b[k]) - 5).concat([0, 1, 2].map((k) => Math.max(a[k], b[k]) + 5)),
    sdf: (x, y, z) => {
      const [u, v, w] = uvw(x, y, z), th = Math.atan2(v, u), k = w / len;
      const R = r * (1.12 - 0.3 * k) * (k > 0.72 ? clamp((1 - k) / 0.28) ** 0.7 : 1) + 0.35 * Math.sin(th * 5 + w * 0.12) + 0.5 * (vn(th * 1.5 + 9, w * 0.22, 5) - 0.5);
      const head = 1.2 + 4.2 * vn(th * 1.4 + 3, 0, 8) - (Math.abs(u) < 0.5 ? -3 : 0); // splintered, split down the middle
      return Math.max(Math.hypot(u, v) - R, head - w, w - len) * 0.8;
    },
    mat: (m, x, y, z) => {
      const [u, v, w] = uvw(x, y, z), th = Math.atan2(v, u), g = vn(th * 4, w * 0.12, 3);
      let c = mix(L('#0c0806'), L('#33261a'), clamp((g - 0.35) * 1.8));
      c = mix(c, L('#6a5846'), clamp((5 - w) / 3) * 0.8); // the split head, paler
      c = mix(c, C.bloodD, clamp((w - len * 0.58) / 5) * 0.9);
      return { alb: c, spec: 0.04, wrap: 0.25 };
    },
  };
}
/** Cloth lying over a block's top and hanging over its edges: the block grown by the cloth's thickness, kept inside `out`
 *  (x, y: < 0 inside) and above a torn hem; its lining up, `n` folds a radian running from (fx, fy). */
function spread({ x0, y0, x1, y1, f: [fx, fy], n = 7, out, hang, colour = L('#3c2144'), dark = 0.5 }) {
  const fold = (x, y) => { const a = Math.atan2(y - fy, x - fx), r = Math.hypot(x - fx, y - fy); return Math.sin(a * n + vn(a * n * 0.2, r * 0.04, 7) * 3) * clamp(r / 22); };
  return {
    name: 'cloth', id: 1, step: 0.5, pos: [0, 0, 0], bounds: [x0 - 6, y0 - 6, -30, x1 + 6, y1 + 6, 5],
    sdf: (x, y, z) => {
      const g = 0.9 + 0.8 * fold(x, y), b = sdBox(x, y, z, (x0 + x1) / 2, (y0 + y1) / 2, -30, (x1 - x0) / 2, (y1 - y0) / 2, 30, 1.2) - g;
      return Math.max(b, -b - 1.6, out(x, y), -z - hang(x, y)) * 0.6;
    },
    mat: (m, x, y, z, nx, ny, nz) => {
      const k = 0.5 + 0.5 * fold(x, y), n = fbm3(x * 0.4, y * 0.4, z * 0.4, 2, 5);
      let c = mix(mul(colour, dark), colour, clamp(k * 1.2 - 0.1 + (n - 0.5) * 0.5));
      if (-z > hang(x, y) - 2 || out(x, y) > -1.6) c = mix(c, C.coat, 0.85); // its hem, the coat's own black
      return { alb: c, spec: 0.06, gloss: 20, wrap: 0.3, rim: 0.1 };
    },
  };
}
/** His lantern standing by him, dead: the model's (hero.mjs), its glass dark. */
function lantern(x, y, z) {
  const c = [x, y, z + 3];
  return { name: 'lantern', id: 1, step: 0.7, pos: [0, 0, 0], bounds: [x - 5, y - 5, z - 1, x + 5, y + 5, z + 12],
    sdf: (X, Y, Z) => {
      const b = sdBox(X, Y, Z, ...c, 2.1, 2.1, 3.0, 0.3), win = Math.min(sdBox(X, Y, Z, ...c, 3.5, 1.4, 2.2), sdBox(X, Y, Z, ...c, 1.4, 3.5, 2.2));
      return Math.min(Math.max(b, -win), sdRC(X, Y, Z, add(c, [0, 0, 2.9]), add(c, [0, 0, 4.6]), 2.2, 0.6), sdEll(X, Y, Z, ...c, 1.6, 1.6, 2.3), Math.max(Math.abs(Math.hypot(X - c[0], Z - c[2] - 6) - 1.7) - 0.35, Math.abs(Y - c[1]) - 0.35));
    },
    mat: (m, X, Y, Z) => Math.hypot(X - c[0], Y - c[1]) < 1.7 && Math.abs(Z - c[2]) < 2.2 ? { alb: [0.05, 0.055, 0.04], spec: 0.9, gloss: 60 } : { alb: C.iron, spec: 0.5, gloss: 40 } };
}

const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nz = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- light ----------
const CANDLE = L('#e6a458'), COLD = L('#8098a2');
/** The crypt's, on him: the candles burnt down behind him on the lid and on the floor either side, the cold rim. */
const CRYPT = [
  { p: [6, 50, 30], c: CANDLE, I: 1.6, r0: 26, R: 120, soft: 5 },
  { p: [104, 44, 8], c: CANDLE, I: 0.7, r0: 30, R: 110, soft: 5 },
  { p: [128, 20, 95], c: COLD, I: 3.3, r0: 90, R: 300, soft: 8 }, // the moon's shaft, off to the right
  { p: [96, 90, -4], c: COLD, I: 0.9, r0: 90, R: 300, noShadow: true }, // its bounce off the floor, on what hangs
  { p: [70, -70, 60], c: COLD, I: 2.6, r0: 90, R: 260, soft: 10 },
];

// ---------- the poses ----------
const PI = Math.PI;
/** Every cell, in order: [the game's frame name, (rig) => { objects, row, lights, lamp? (a world point), eyes }]. */
export const WAKE = [];
const cell = (name, make) => WAKE.push([name, make]);

// Lying: soles 115 px in, his head on the lid's left end. Local x is away from the camera, y up, z toward his head.
const AT = [114, 4, 5.4];
const LIE = {
  feet: [[-7, -1.5, -1, 0.1], [6, -3, 17, -1.35]], // the near leg flat, the far knee up, fallen aside
  r: [[-13, -1.5, 47], [-0.6, -1, 0.2], [-0.4, -0.1, -1]], l: [[12, -1, 46], [1, -1, 0], [0.2, -0.2, -1]],
  yaw: -0.8, tilt: 0.15, loll: 0.75, head: [-0.5, 0.6, -1], curl: 0.6, spread: 0.7,
};
const COAT = { x0: CX - LID.hx, y0: -LID.hy, x1: CX + LID.hx, y1: LID.hy, f: [-70, 0], n: 75,
  out: (x, y) => Math.max(34 - x + 5 * vn(y / 4, 0, 3), x - 100 - 3 * Math.sin(y * 0.4) + (y < 0 ? 4 : 0)), hang: (x, y) => (y < 0 ? 2 : 1 + 2 * vn(x / 7, 0, 6) + 15 * sstep(84, 97, x)) };
/** The coat's far skirt caught over the raised knee, falling to the lid: a sheet under the thigh and the knee. */
const caught = (h, P) => {
  const A = h.on(P.Hl), K = h.on(P.Kl), E = [K[0] + 9, K[1] + 1, 3], top = (x) => (x < K[0] ? A[2] + ((x - A[0]) / (K[0] - A[0])) * (K[2] - A[2]) : K[2] + ((x - K[0]) / (E[0] - K[0])) * (E[2] - K[2])) + 2.6;
  const Y = (x) => A[1] + ((x - A[0]) / (K[0] - A[0])) * (K[1] - A[1]) + 2.4;
  return { name: 'cloth', id: 1, step: 0.5, pos: [0, 0, 0], bounds: [A[0] - 2, Math.min(A[1], K[1]) - 5, -1, E[0] + 2, Math.max(A[1], K[1]) + 9, K[2] + 4],
    sdf: (x, y, z) => { const t = top(x), f = 1.1 * Math.sin((x - A[0]) * 0.75 + z * 0.12) * clamp((t - z) / 9); return Math.max(Math.abs(y - Y(x) - f - clamp((t - z) / 14) * 2) - 1, z - t + 0.3 * Math.abs(y - Y(x)), A[0] - x, x - E[0]) * 0.6; },
    mat: (m, x, y, z) => ({ alb: mix(C.coat, C.coatW, vn3(x * 0.4, y * 0.4, z * 0.4, 6) * 0.6), spec: 0.05, gloss: 12, wrap: 0.3, rim: 0.4 }) };
};
const DRIED = { blood: L('#94785e'), bloodF: L('#b89c7e') }; // on his hands and chin, gone brown with the years
const lie = (rig, o, extra = [], look = {}) => {
  const P = Object.assign(rig({ ...LIE, ...o }, 'wake'), { loll: o.loll ?? LIE.loll,  noLantern: true, coatCut: 50, wear: DRIED, ...look }), h = laid(hero(P), ...AT);
  return { objects: [h, tomb(), spread(COAT), ...(o.lean ? [] : [hair(24, 5)]), caught(h, P), lantern(97, 10, 0.5), ...extra], row: LID.row, lights: CRYPT, lamp: [97, 10, 4], eyes: P.shut ? [] : P._eyes.map(h.on), P, h };
};
const HEART = [43, 5, 9], HEAD = [48, 5, 36]; // where the stake goes in; its head
/** The old wound round the stake: the coat burst open on dried blood, run down his side. */
const wound = ([X, Y, Z] = HEART) => ({ name: 'wound', id: 1, step: 0.7, pos: [0, 0, 0], bounds: [X - 8, Y - 7, Z - 9, X + 8, Y + 9, Z + 3],
  sdf: (x, y, z) => { const a = Math.atan2(y - Y, x - X); return sdEll(x, y, z, X, Y, Z - 0.6, 5.5 + 1.6 * Math.sin(a * 5 + 1), 5 + 1.4 * Math.sin(a * 4), 1.6); },
  mat: (m, x, y, z) => ({ alb: mix(C.bloodD, C.bloodF, clamp((Math.hypot(x - X, y - Y) - 3) / 3) * vn(x, y, 3)), spec: 0.3, gloss: 30 }) });
/** His hair loose round his head at (X, Y), over the lid's end. */
const hair = (X, Y) => {
  const locks = [[2.9, 13], [2.45, 15], [3.4, 12], [2.0, 13], [3.9, 11], [1.6, 11], [1.2, 9]].map(([a, l], k) => [[X + 2 * Math.cos(a), Y + 2 * Math.sin(a), 3], [X + l * 0.6 * Math.cos(a), Y + l * 0.6 * Math.sin(a), 0.9], [X + l * Math.cos(a + 0.25 * (k % 2 ? 1 : -1)), Y + l * Math.sin(a + 0.25 * (k % 2 ? 1 : -1)), 0.5]])
    .map((q) => q.map(([x, y, z]) => [x, y, x < CX - LID.hx - 0.5 || y > LID.hy + 0.5 ? z - 5 : z]));
  return { name: 'hair', id: 1, step: 0.6, pos: [0, 0, 0], bounds: [X - 17, Y - 14, -8, X + 14, Y + 17, 5],
    sdf: (x, y, z) => locks.reduce((d, [a, b, c]) => smin(d, Math.min(sdRC(x, y, z, a, b, 2.6, 1.7), sdRC(x, y, z, b, c, 1.7, 0.3)), 0.8), INF),
    mat: (m, x, y) => ({ alb: mix(C.hair, L('#221c24'), vn(x * 1.5, y * 1.5, 4)), spec: 0.08, gloss: 20, wrap: 0, rim: 0.1 }) };
};
const IN = () => stake(HEAD, [HEART[0] - 0.6, HEART[1], HEART[2] - 5]);
cell('wake-0', (rig) => lie(rig, {}, [IN(), wound()], { shut: true }));
cell('wake-1', (rig) => lie(rig, {}, [IN(), wound()]));

// His hand closes on it, the eyes on it.
const GRIP = { r: [[-7, 15.5, 60], [-1, -0.4, -0.4], [0.15, 0.1, 1]], loll: 0.45, tilt: 0.35, head: [0, 1.6, -0.8], curl: 0.2, spread: 0.5 };
cell('wake-2', (rig) => lie(rig, GRIP, [IN(), wound()]));
// Both hands, the back arched off the lid, the head thrown back: it gives.
cell('wake-3', (rig) => lie(rig, { lean: 0.3, r: [[-6, 27, 60], [-1, -0.2, -0.6], [0.15, 0.1, 1]], l: [[4.5, 30, 59], [1, 0.2, -0.6], [-0.3, 0.2, 1]], loll: 0.2, tilt: -0.55, yaw: -0.6, head: [0, -1, 0.5], curl: 0.2, spread: 0.5 },
  [stake([51, 5, 51], [44.5, 5, 18]), wound([46, 5, 17])]));
// Torn out, flung up; he comes up on his elbow with it.
cell('wake-4', (rig) => lie(rig, { lean: 0.75, turn: 0.35, r: [[-15, 50, 66], [-1, 0, 0.6], [0.2, 0.3, -1]], l: [[16, 1, 66], [0.6, -1, 0.4], [0, -0.1, -1]], loll: 0, tilt: 0.85, yaw: -0.3, head: [0, 0, 0], curl: 0.3, spread: 0.6 },
  [stake([38, 24, 58], [72, 14, 64])]));

// Upright: sat on the lid, his legs along it, bowed over what is left of the stake; then on its edge, his boots over the
// flank, his coat fallen open round him.
const sit = (rig, o, pos, yaw, objects) => {
  const P = Object.assign(rig(o, 'wake'), { out: true, noLantern: true, coatCut: 48, wear: DRIED, loll: o.loll }, o.look), h = upright(hero(P), ...pos, yaw);
  return { objects: [h, tomb(), ...objects], row: LID.row, lights: CRYPT, lamp: h.on(P._lantern), eyes: P._eyes.map(h.on), P, h };
};
const bowed = (rig, held) => sit(rig, { drop: 46, lean: 0.42, turn: 0.45, yaw: -0.35, tilt: 0.45, head: [0, 1, -1], hair: [0, 1.5], knee: [0, 0.2, 1],
  feet: [[-7, 40, -1, 1.4], [6, 30, -1, 0.6]], r: [[-10, 24, 21], [-1, 0, -0.3], [0.3, 1, -0.2]], l: [[15, -8, 6], [1, -0.4, 0], [0.4, -0.2, -0.6]], curl: 0.2, spread: 1.2 },
  [62, 4, 0], -PI / 2, [spread(COAT), lantern(97, 10, 0.5), ...held]);
cell('wake-5', (rig) => bowed(rig, [stake([96, 12, 15], [80, 15, 18], 2.6)]));
cell('wake-6', (rig) => bowed(rig, []));
const FALLEN = { ...COAT, f: [61, -40], n: 22, out: (x, y) => Math.max(Math.abs(x - 61) - 13 - 0.35 * (y + 6) - 2 * vn(y / 3, 0, 3), -4 - y), hang: (x) => 11 + 13 * vn(x / 5, 0, 6) + 0.045 * (x - 61) ** 2 };
cell('wake-7', (rig) => sit(rig, { drop: 9.5, lean: 0.5, tilt: 0.6, head: [0, 1.5, -1.5], hair: [0, 2.5], feet: [[-6, 20, 13, -0.3], [6, 18, 13, -0.4]],
  r: [[-13, 6, 44.5], [-0.5, -1, 0], [-0.1, 0.8, -0.6]], l: [[13, 7, 44.5], [0.5, -1, 0], [0.1, 0.8, -0.6]], curl: 0.8 },
  [61, 9, LID.floor], 0, [spread(FALLEN), lantern(97, 10, 0.5)]));

// On his feet before it (the sheet's own ground: soles on its row 102), the lantern in his hand, dead: bent over the
// wound, a hand to it; then raised to his face (the lift of the idle, which the game shows next, lit).
const STAND = [
  { p: [CX - 46, 34, 18], c: CANDLE, I: 0.3, r0: 34, R: 170, soft: 6 }, { p: [CX + 44, 30, 14], c: CANDLE, I: 0.45, r0: 30, R: 150, soft: 6 },
  { p: [CX + 30, -60, 75], c: COLD, I: 10.5, r0: 90, R: 260, soft: 10 }, { p: [CX + 70, 40, 130], c: COLD, I: 1.1, r0: 130, R: 420, soft: 12 },
];
const stand = (rig, o) => {
  const P = Object.assign(rig(o, 'wake'), { out: true }), h = upright(hero(P), CX, 0, 0, 0);
  return { objects: [h], row: 102, lights: STAND, lamp: h.on(P._lantern), eyes: P._eyes.map(h.on), P, h };
};
cell('wake-8', (rig) => stand(rig, { lean: 0.5, drop: 9, at: [0, 1], roll: 0.08, feet: [[-7, 9], [7, -5, 0, -0.3]], r: [[-2, 14, 58], [-1, 0.2, -0.5], [0.8, 0.2, 0.5]], l: [[15, 10, 38], [1, 0, 0], [0.3, 0.2, -1]], tilt: 0.5, head: [0, 1.5, -1.5], hair: [0, 2], flare: 0.4, back: -0.2, curl: 0.8 }));
cell('wake-9', (rig, acts) => stand(rig, acts.lift[1]));

// ---------- his coffin at the refuge, the prologue's end ----------
/** Lying in it, the dead lantern held on his chest; its front board hides what is behind it (the room draws it). */
const bed = (rig, look = {}) => {
  const P = Object.assign(rig({ feet: [[-3.5, -1, 0, 0.1], [4, -1, 0, 0.1]], r: [[-1.5, 9.5, 62], [-1, -0.2, -0.5], [0.9, -0.1, 0.35]], l: [[2, 9.5, 58], [1, -0.2, -0.5], [-0.9, -0.1, 0.35]],
    yaw: -0.55, tilt: 0.35, head: [0, 2.5, -1], curl: 0.5, spread: 0.3 }, 'bed'), { noLantern: true, loll: 0.35, wear: DRIED, ...look }), h = laid(hero(P), 114, -1, 5);
  return { objects: [h, block(8, 13, -12, 119, 18, 12), block(8, -13, -12, 119, 13, 0), lantern(57, 1, 11)], row: 65, lamp: [57, 1, 14], eyes: P.shut ? [] : P._eyes.map(h.on), P, h,
    lights: [{ p: [40, 60, 90], c: COLD, I: 2.2, r0: 90, R: 260, soft: 8 }, { p: [60, -40, 50], c: CANDLE, I: 1.2, r0: 40, R: 150, soft: 6 }] };
};
cell('bed-0', (rig) => bed(rig));
cell('bed-1', (rig) => bed(rig, { shut: true }));

// ---------- the ghoul's meal ----------
const GUT = 99;
/** A vampire of the houses, dragged here and opened: white hair, a linen shirt, a court coat spread under him. */
cell('corpse', (rig) => {
  const COURT = L('#2b4152');
  const P = Object.assign(rig({ lean: 0.06, roll: 0.1, feet: [[-19, -1, 3, -0.1], [9, -2, 0, 0.3]], knee: [-1, 0.6, 0], r: [[-25, -2, 62], [-0.4, -1, -0.6], [-0.8, -0.1, -0.5]], l: [[25, -1.5, 92], [1, -0.6, -0.3], [0.5, -0.1, 0.8]],
    yaw: -0.9, tilt: -0.5, head: [0, -1.6, 0.5], curl: 0.7, spread: 1.4 }, 'corpse'), { noLantern: true, shut: true, coatCut: 999, loll: -0.5,
    wear: { coat: L('#7d7563'), coatW: L('#9a917c'), coatMud: L('#4a4032'), shirt: L('#8d8470'), shirtD: L('#544a3c'), pants: L('#2e2a34'), boot: L('#1b1714'), bootW: L('#2c2620'), hair: L('#77705f'), skin: L('#b9bcae'), skinD: L('#7f8578'), blood: L('#8a7466'), bloodF: L('#a08c7c'), bone: L('#8f978a') } });
  const h = laid(hero(P), 111, 60, 4.6), B = [59, 59, 8]; // his belly
  const cave = (x, y, z) => sdEll(x, y, z, B[0], B[1], B[2] + 1.5, 9 + 1.5 * vn(x, y, 2), 6, 5.5);
  const body = { ...h, sdf: (x, y, z) => { const d = h.sdf(x, y, z), m = MAT, c = -cave(x, y, z); setMat(c > d ? GUT : m); return Math.max(d, c); },
    mat: (m, x, y, z, nx, ny, n) => {
      if (m === GUT) return { alb: mix(C.bloodD, C.bloodF, vn3(x * 0.6, y * 0.6, z * 0.6, 3)), spec: 0.5, gloss: 40, wrap: 0.1 };
      const q = h.mat(m, x, y, z, nx, ny, n), k = clamp((3.2 + 3 * vn(x * 0.5, y * 0.5, 9) - cave(x, y, z)) / 2); // soaked round it
      return m === M.SKIN ? q : { ...q, alb: mix(q.alb, C.blood, k * 0.9), spec: 0.25 * k };
    } };
  const tubes = [[[56, 61, 7], [58, 67, 7], [62, 71, 1.6], [57, 76, 1.4], [64, 79, 1.4], [70, 76, 1.3]], [[63, 60, 7], [66, 66, 6.5], [68, 70, 1.6]]];
  const guts = { name: 'guts', id: 1, step: 0.7, pos: [0, 0, 0], bounds: [50, 56, -1, 76, 84, 11],
    sdf: (x, y, z) => tubes.reduce((d, t) => t.slice(1).reduce((e, p, k) => smin(e, sdRC(x, y, z, t[k], p, 1.5, 1.4), 0.7), d), INF), mat: (m, x, y, z) => ({ alb: mix(L('#6e2420'), C.bloodF, vn3(x * 0.5, y * 0.5, z, 5)), spec: 0.6, gloss: 40, wrap: 0.3 }) };
  const ribs = { name: 'ribs', id: 1, step: 0.7, pos: [0, 0, 0], bounds: [46, 50, 4, 58, 68, 14],
    sdf: (x, y, z) => Math.min(...[-1, 1].flatMap((k) => [49, 52, 55].map((X, i) => sdRC(x, y, z, [X, 59 + k * 5, 8], [X + 1, 59 + k * (2.6 - i * 0.3), 11.5 + i * 0.4], 0.8, 0.5)))), mat: () => ({ alb: mix(L('#a09476'), C.blood, 0.4), spec: 0.2, gloss: 30 }) };
  const pool = { name: 'pool', id: 1, step: 0.5, pos: [0, 0, 0], bounds: [30, 40, -0.5, 96, 98, 1], noShadow: true,
    sdf: (x, y, z) => Math.max(z - 0.3, 24 * (Math.hypot((x - 62) / 25, (y - 72) / 19) - 0.72 - 0.5 * vn(x / 7, y / 7, 21))) * 0.5, mat: (m, x, y) => ({ alb: mix(mul(C.bloodD, 0.7), C.blood, vn(x / 5, y / 5, 4) * 0.6), spec: 0.15, gloss: 60, rim: 0 }) };
  const coat = spread({ x0: -30, y0: 0, x1: 160, y1: 130, f: [-60, 58], n: 60, hang: () => 0, colour: COURT,
    out: (x, y) => Math.max(26 - x + 4 * vn(y / 4, 1, 3), x - 88 - 6 * vn(y / 5, 2, 3), Math.abs(y - 58) - 11 - 0.16 * (x - 26) - 5 * vn(x / 8, y > 58 ? 1 : 2, 5)) });
  const objects = [body, guts, ribs, coat, pool, block(-60, 0, -12, 180, 140, 0)];
  // The whole of him askew on the floor.
  const a = 0.2, c = Math.cos(a), s = Math.sin(a), pos = [59 - c * 59 + s * 59, -s * 59 - c * 59, 0];
  for (const o of objects) Object.assign(o, { pos, yaw: a });
  return { objects, row: 62, lamp: [60, 0, 0], eyes: [], lights: [{ p: [120, 60, 40], c: CANDLE, I: 1.6, r0: 50, R: 200, soft: 6 }, { p: [20, 20, 110], c: COLD, I: 2.6, r0: 90, R: 300, soft: 8 }] };
});
