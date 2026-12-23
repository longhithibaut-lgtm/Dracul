// The game's rat (src/rats.ts): the prologue's guide, Vesna's, the gifts' and la Nuée's. A lean sewer rat, grey, its coat
// wet, its tail and feet bare, modelled as the refuge mockup's rats (tools/art/maquettes/hub3/chiefs3.mjs ratSdf) but
// jointed, posed by a few points, lit like the foes (tools/art/foes.gen.mjs) and snapped onto their palette. One model
// unit is one pixel, like them; so small a body is rendered SS times larger, then averaged down before the palette.
// Five views (the game mirrors them for the left), each: run (a gallop: stretched, both feet pairs gathered under the
// arched back, stretched again, the tail trailing a beat late), idle (breathing, nosing the air), back (stopped, looking
// over its shoulder: to its left, then its right), rise and sit (up on its haunches, sniffing), gnaw (crouched, paws and teeth on
// something before it).
// Writes src/rat.png and src/rat.data.ts. Usage: node tools/art/rat.gen.mjs; PREVIEW=1 writes shots/rat-preview.png (x4, on grey).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { camera, render, post, PALETTE, hex, L, mix, mul, vn3, lerp } from './maquettes/hub3/lib.mjs';
import { writePNG } from './grand/lib.mjs'; // keeps the alpha channel
import { builder, boundsOf, add } from './maquettes/hub3/chiefs3.mjs';
import { partsSdf } from './maquettes/hub3/lib.mjs';

const cam = camera(38 * Math.PI / 180), SS = 3, SIZE = 1.25, FW = 54, FH = 48, SOLE = 32, RUN = 6; // SIZE: sheet px a unit of the model
const VIEWS = { side: -Math.PI / 2, dside: -Math.PI / 4, down: 0, uside: -3 * Math.PI / 4, up: Math.PI }; // as foes.gen.mjs: the model looks down +y
const M = { FUR: 1, BARE: 2, EYE: 3, EAR: 4 };
const PAL = [...PALETTE, ...['#3a2624', '#5a3c38', '#7c564e', '#9e766a'].map((h) => hex(h).map((v) => v * 255))]; // and the bare skin's
const S = Math.sin, C = Math.cos;

// ---- poses: x its left, y forward, z up; feet at z 0. rump, chest, head (where the skull hangs), nose; the paws; the tail ----
/** Its tail: 7 points from the rump's end, `at(s)` (s 0-1) their offset from the straight line behind. */
const tail = (from, len, at) => Array.from({ length: 7 }, (_, i) => { const s = i / 6, [x, y, z] = at(s); return [from[0] + x, from[1] - len * s + y, Math.max(0.5, from[2] + z)]; });
/** The gallop at `k` of a stride: 0 stretched out, 0.5 gathered. */
function run(k) {
  const a = 2 * Math.PI * k, c = C(a), gather = (1 - c) / 2, up = 1.1 * C(a) ** 2, pitch = 0.7 * S(a);
  const rump = [0, -3.7 + 0.9 * gather, 4.5 + up + 0.7 * gather - pitch], chest = [0, 2.6 - 0.9 * gather, 4.3 + up + pitch], head = [0, chest[1] + 3.6, chest[2] + 1.1 - 0.3 * gather];
  // Each pair reaches ahead and drives back, the right foot a beat after the left; lifted on its way forward.
  const foot = (hip, swing, ph, lift, x) => { const b = a + ph, f = C(b) * swing; return [x, hip + f, 0.5 + lift * Math.max(0, S(b) * -Math.sign(swing)) + 0.6 * up]; };
  return { rump, chest, head, nose: add(head, [0, 4.2, -1.3]), arch: 1.5 * gather,
    fore: [foot(chest[1] + 0.6, 5.2, 0, 1.6, 1.2), foot(chest[1] + 0.6, 5.2, -0.55, 1.6, -1.2)], hind: [foot(rump[1] + 0.4, -5.4, 0.2, 1.4, 1.7), foot(rump[1] + 0.4, -5.4, -0.35, 1.4, -1.7)],
    tail: tail([0, rump[1] - 3, rump[2] + 0.2], 12.5, (s) => [0.8 * S(a - 3 * s) * s, 0, 1.5 * S(a + 0.9 - 3.4 * s) * s ** 0.8 - 1.6 * s]) };
}
/** On its four feet: `b` breath 0-1, the head `up`, turned `yaw` (rad, over its left > 0). */
function stand({ b = 0, up = 0, yaw = 0, sway = 0 } = {}) {
  const rump = [0, -3, 3.8 + 0.25 * b], chest = [0, 2.4, 3.5 + 0.2 * b], n = Math.min(1, Math.abs(yaw)), head = [S(yaw) * 1.8, chest[1] + 3.1 - 1.6 * (1 - C(yaw)) * n, chest[2] + 1.2 + up + 0.8 * n];
  return { rump, chest, head, nose: add(head, [S(yaw) * 4.1, C(yaw) * 4.1, -1.2 + 0.7 * up]), arch: 0.7,
    fore: [[1.3, 3.2, 0.5], [-1.3, 3.9, 0.5]], hind: [[2, -2, 0.5], [-2, -2.6, 0.5]],
    tail: tail([0, rump[1] - 3, 2.6], 10, (s) => [(3.2 + sway) * S(s * 3.4) * s, 2.2 * s * s, -2.2 * Math.min(1, s * 3)]) };
}
/** Up on its haunches, `k` of the way (0 on all fours); the nose working: `sniff` (up), `yaw`. */
function sit(k, { sniff = 0, yaw = 0 } = {}) {
  const A = stand(), v = (a, b) => a.map((q, i) => lerp(q, b[i], k));
  const chest = v(A.chest, [0, -1.3, 8.6]), head = v(A.head, [-0.6 * S(yaw), -0.2, 11.9 + 0.3 * sniff]);
  return { rump: v(A.rump, [0, -3, 3.2]), chest, head, nose: v(A.nose, add([0, -0.2, 11.9], [S(yaw) * 3.7, C(yaw) * 3.7, 0.3 + 1.6 * sniff])), arch: 0.7 * (1 - k),
    fore: [v(A.fore[0], [0.9, 2, 7.1 + 0.5 * sniff]), v(A.fore[1], [-0.9, 2.2, 6.7 + 0.5 * sniff])], hind: [v(A.hind[0], [2.1, 0.2, 0.5]), v(A.hind[1], [-2.1, 0.2, 0.5])], tail: A.tail };
}
/** Crouched on what it gnaws: `k` 0-1, the jaw driven in, the head wrenched aside. */
function gnaw(k) {
  const A = stand();
  return { ...A, rump: [0, -2.8, 4], chest: [0, 2, 4.4], head: [0.5 * k, 5.2 + 0.7 * k, 5.7 - 0.5 * k], nose: [-0.4 * k, 9 + 0.6 * k, 4.4 - 0.9 * k], arch: 1.3,
    fore: [[1.1, 6.6, 3.4 - 0.4 * k], [-1.1, 6.8, 2.8 + 0.4 * k]] };
}
const FRAMES = [
  ...Array.from({ length: RUN }, (_, k) => [`run${k}`, () => run(k / RUN)]),
  ['idle0', () => stand()], ['idle1', () => stand({ b: 1, up: 0.3 })], ['idle2', () => stand({ b: 0.4, up: 1.1, sway: 0.5 })], ['idle3', () => stand({ b: 1, up: 0.7, yaw: -0.35, sway: 0.5 })],
  ['backl', () => stand({ yaw: 2.1, up: 0.4 })], ['backr', () => stand({ yaw: -2.1, up: 0.4 })],
  ['rise', () => sit(0.5)], ['sit0', () => sit(1)], ['sit1', () => sit(1, { sniff: 1 })], ['sit2', () => sit(1, { sniff: 0.4, yaw: 0.6 })], ['sit3', () => sit(1, { sniff: 0.8, yaw: -0.6 })],
  ['gnaw0', () => gnaw(0)], ['gnaw1', () => gnaw(1)],
];

// ---- the body on a pose ----
function rat(P) {
  const b = builder(), { rc, el } = b, mid = (p, q, t = 0.5) => p.map((v, i) => lerp(v, q[i], t));
  const waist = add(mid(P.rump, P.chest), [0, 0, P.arch]), at = (o) => add(P.head, o), f = P.nose.map((v, i) => v - P.head[i]), n = Math.hypot(...f), u = f.map((v) => v / n), h = Math.hypot(u[0], u[1]) || 1, side = [u[1] / h, -u[0] / h, 0]; // the skull's right
  rc(P.rump, waist, 2.7, 2.25, M.FUR, 0);
  rc(waist, P.chest, 2.25, 2.05, M.FUR, 1.2);
  el(add(P.rump, [0, -0.9, -0.1]), [2.5, 2.9, 2.7], M.FUR, 1.5);
  rc(P.chest, P.head, 1.9, 1.5, M.FUR, 1); // the neck
  rc(P.head, mid(P.head, P.nose, 0.86), 1.75, 0.62, M.FUR, 0.6); // the skull, drawn out to the muzzle
  el(P.nose, [0.55, 0.55, 0.5], M.BARE, 0.2);
  for (const s of [-1, 1]) {
    const ear = at(side.map((v, i) => v * s * 1.35 + u[i] * -0.5 + (i === 2 ? 1.55 : 0)));
    el(ear, [0.95, 0.95, 1.15], M.EAR, 0.2);
    el(at(side.map((v, i) => v * s * 1.3 + u[i] * 1.55 + (i === 2 ? 0.55 : 0))), [0.55, 0.55, 0.55], M.EYE, 0);
  }
  for (const [paw, k] of [[P.fore[0], 1], [P.fore[1], -1]]) { const sh = add(P.chest, [k * 1.2, 0.3, -0.6]); rc(sh, mid(sh, paw, 0.75), 1.05, 0.55, M.FUR, 0.6); rc(mid(sh, paw, 0.7), paw, 0.6, 0.55, M.BARE, 0.2); }
  for (const [paw, k] of [[P.hind[0], 1], [P.hind[1], -1]]) { // haunch, hock, the long bare foot
    const hip = add(P.rump, [k * 1.5, 0.4, -0.6]), hock = add(paw, [0, -1.5, 1]);
    rc(hip, mid(hip, hock, 0.6), 1.7, 1, M.FUR, 0.8); rc(mid(hip, hock, 0.55), hock, 0.8, 0.5, M.FUR, 0.4); rc(hock, add(paw, [0, 0.8, 0]), 0.62, 0.6, M.BARE, 0.2);
  }
  P.tail.slice(1).forEach((q, i) => rc(P.tail[i], q, 0.78 - i * 0.055, 0.78 - (i + 1) * 0.055, M.BARE, 0));
  const G = [L('#5c5a56'), L('#262524')];
  const mat = (m, x, y, z, nx, ny, nz) => m === M.BARE ? { alb: L('#80605a'), wrap: 0.35, sss: 0.3, spec: 0.1, gloss: 20 } : m === M.EAR ? { alb: L('#6a4c48'), wrap: 0.4, sss: 0.4 }
    : m === M.EYE ? { alb: L('#0a0808'), emi: [1, 1, 1], noShadow: true }
      : { alb: mul(mix(G[0], G[1], 0.55 * vn3(x * 0.9, y * 0.55, z * 0.9, 4) + 0.45 * Math.max(0, nz)), 0.75 + 0.25 * vn3(x * 2, y * 0.6, z * 2, 9)), wrap: 0.3, spec: 0.9, gloss: 34, rim: 1.6 }; // dark along the back, the wet coat's sheen
  const sdf = partsSdf(b.parts), B = boundsOf(b.parts, 1);
  const big = SS * SIZE;
  return { sdf: (x, y, z) => sdf(x / big, y / big, z / big) * big, mat: (m, x, y, z, ...k) => mat(m, x / big, y / big, z / big, ...k), bounds: B.map((v) => v * big) };
}

/** One cell: rendered large, averaged down where it covers enough of the pixel; its eye one lit pixel. */
function cell([view, [, pose]]) {
  const m = rat(pose()), W = FW * SS, H = FH * SS, X = W / 2, k = (v) => v * SS;
  const img = render({ W, H, cam, off: -k(SOLE), env: null, ambient: L('#1a1c1e').map((v) => v * 0.9),
    objects: [{ name: 'rat', pos: [X, 0, 0], yaw: VIEWS[view], sdf: m.sdf, mat: m.mat, bounds: m.bounds, id: 1, step: 0.7 }],
    lights: [
      { p: [X + k(30), k(-60), k(75)], c: L('#8098a2'), I: 1.6, r0: k(90), R: k(260), soft: 10 },
      { p: [X - k(70), k(70), k(140)], c: L('#a08a70'), I: 1.1, r0: k(130), R: k(420), soft: 12 },
      { p: [X + k(28), k(50), k(60)], c: L('#b8a68a'), I: 2.4, r0: k(40), R: k(170), soft: 6 }, // the vampire's lantern, off-frame
    ] });
  const N = FW * FH, out = new Float32Array(3 * N), cover = new Uint8Array(N), eye = new Uint8Array(N);
  for (let i = 0; i < W * H; i++) if (img.oid[i] >= 0) {
    const p = Math.floor(((i / W) | 0) / SS) * FW + Math.floor((i % W) / SS);
    if (img.emis[i] > 0) { eye[p]++; cover[p]++; continue; }
    cover[p]++;
    for (let c = 0; c < 3; c++) out[3 * p + c] += img.out[3 * i + c];
  }
  for (let p = 0; p < N; p++) for (let c = 0; c < 3; c++) out[3 * p + c] /= Math.max(1, cover[p] - eye[p]);
  const px = post({ out, W: FW, H: FH, emis: new Float32Array(N) }, { exposure: 2.2, vignette: 0, desat: 0.1, grain: 0, dither: 0, palette: PAL });
  const best = eye.indexOf(Math.max(...eye));
  for (let p = 0; p < N; p++) {
    px[4 * p + 3] = cover[p] >= 4 ? 255 : 0;
    if (eye[p] > cover[p] / 2 && p !== best) px.set([10, 8, 8], 4 * p);
  }
  if (eye[best] >= 2) px.set([255, 216, 144, 255], 4 * best); // the light caught in it (the palette's flame)
  return px;
}

const JOBS = Object.keys(VIEWS).flatMap((v) => FRAMES.map((f) => [v, f]));
if (!isMainThread) {
  parentPort.postMessage(JOBS.map((j, i) => (i % workerData.N === workerData.w ? [i, cell(j)] : 0)).filter(Boolean));
} else {
  const N = availableParallelism(), COLS = FRAMES.length, W = COLS * FW, H = Object.keys(VIEWS).length * FH, rgba = new Uint8ClampedArray(4 * W * H);
  const done = (await Promise.all(Array.from({ length: N }, (_, w) => new Promise((res, rej) => { const k = new Worker(new URL(import.meta.url), { workerData: { w, N } }); k.on('message', res); k.on('error', rej); })))).flat();
  for (const [i, px] of done) for (let y = 0; y < FH; y++) rgba.set(px.subarray(4 * y * FW, 4 * (y + 1) * FW), 4 * ((((i / COLS) | 0) * FH + y) * W + (i % COLS) * FW));
  if (process.env.PREVIEW) {
    for (let p = 0; p < W * H; p++) if (!rgba[4 * p + 3]) rgba.set([34, 32, 28, 255], 4 * p);
    mkdirSync('shots', { recursive: true });
    writePNG('shots/rat-preview.png', rgba, W, H, 4);
  } else {
    writePNG('src/rat.png', rgba, W, H);
    writeFileSync('src/rat.data.ts', `// Generated by tools/art/rat.gen.mjs: edit the rat there, not this table.
// The rat's sheet (src/rat.png): FW x FH cells, a row per view, a column per frame; the floor point under its middle on
// row SOLE, centred. RUN frames a gallop, which a game turns by the distance run.
export const FW = ${FW}, FH = ${FH}, SOLE = ${SOLE}, RUN = ${RUN};
export const VIEWS = ${JSON.stringify(Object.keys(VIEWS))}, FRAMES = ${JSON.stringify(FRAMES.map(([n]) => n))};
`);
  }
  console.log(`${done.length} cells ${FW}x${FH}`);
}
