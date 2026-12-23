// What the four crypt rooms of a run share (la crypte, la nef, l'ossuaire, la chapelle), baked by tools/art/rooms.gen.mjs
// in the « grand pixel » style: one screen wide, 638 room px tall, the shell of the validated crypt (crypt.mjs): the
// back wall in ashlar with its two moonlit lancets, its ossuaries, pilasters and rotted banners of the Order, the two
// exits (a portcullis before a passage climbing to the moon, each), side walls at the room's edges (the floor fills the view's width),
// the front wall over the stairs, an unseen vault pierced by oculi above the floor's medallions; the refuge's grimy
// flagstones, medallions, grave slabs, old blood; the props on their footprints (pillars with their dying torches,
// broken stumps, braziers, coffins on stone biers); the moon, fills, fires and candles; the moon's shafts in the air.
import { sdBox, sdRC, clamp, vn, fbm, vn3, fbm3, h2, L, hex, mix, mul, mulberry32, PALETTE } from '../maquettes/hub3/lib.mjs';
import { pillar, portcullis, sconce, skull } from '../maquettes/grand/cast.mjs';
import { oldCoffin } from '../maquettes/hub3/props2.mjs';
import { candles2, brazier2 } from '../maquettes/hub3/props3.mjs';
import { cam, SN, CS, wx, wy, wz, rx, ry, C, scaled, broken, block, stage, flags, grime, ashlar, ossuary, stain, segDist, stone3, ironMat } from './common.mjs';

export const RW = 480, RH = 638, FX0 = 12, FX1 = 468, FY0 = 64, FY1 = RH - 14, CX = 240, CY = 160;
export const W = 2 * RW, H = 2 * RH, YW = wy(FY0); // the back wall's face
/** The two exits' middles (room px x), in the back wall either side of the lancets: the door the hero walks out of
 *  picks the next room's reward (RoomScene). */
export const EXITS = [CX - 100, CX + 100];
export const MOONC = L('#9ab0be'), FIRE = L('#e8782c'), CANDLE = L('#e6a458'); // the fires warm: amber candles, orange coals
const BRAZIER_TOP = 36; // z of the bowl's rim, where its flame stands
const SCONCE_Z = 100; // a dying torch on each whole pillar's face, this high
const row = (y, z) => Math.round(y * SN / 2 - z * CS / 2); // the screen row (room px) of a world point
const pillarFace = (o) => [wx(o.x), wy(o.y - o.h / 2) + 17]; // the middle of a pillar's south face

/** What the game needs (src/<id>.data.ts) from a crypt room's plan: its props' footprints, pits, start, spawns, the
 *  Order's lantern spots, sections and gift (as src/room.ts had them), and its flames. */
export function plan({ props, pits = [], start, spawns, spots, sections, gift = { x: CX, y: CY }, holy = false }) {
  return {
    RW, RH, FY1, BOUNDS: [FX0, FY0, FX1 - FX0, FY1 - FY0],
    BOXES: props.map((o) => [o.x - o.w / 2, o.y - o.h, o.w, o.h]), PITS: pits,
    START: start, SPAWNS: spawns, SPOTS: spots, SECTIONS: sections, GIFT: gift, EXITS: EXITS.map((x) => ({ x, y: FY0 })), STAIRS: { x: CX, y: FY1 + 10 },
    // The braziers' flames, drawn over the dark by dark.ts: x, the row under the flame, strength.
    TORCHES: [...props.filter((o) => o.kind === 'brazier').map((o) => [o.x, Math.round(o.y - 4 - BRAZIER_TOP * CS / 2), 1]),
      ...props.filter((o) => o.kind === 'pillar').map((o) => [o.x, row(pillarFace(o)[1] + 9, SCONCE_Z + 14), 0.6])],
    GATEBOXES: EXITS.map((x) => [x - 36, 0, x + 36, FY0]), GATE_RISE: 48, // room px: each portcullis' frames, how far it rises up the screen
    HOLY: holy,
  };
}

// ---------- the floor ----------
export const MOON = (() => { const d = [-0.42, -0.3, 0.86], l = Math.hypot(...d); return d.map((v) => v / l); })(); // toward the moon
export const VAULT = 340; // the vault's height: the oculi are cut in it above each medallion
/** The vault's oculi letting the moon fall onto the floor rows `rows` ([row, size]): world x, y, radius. */
export const oculi = (rows) => rows.map(([y, s]) => { const t = VAULT / MOON[2]; return [wx(CX) + MOON[0] * t, wy(y) + MOON[1] * t, 100 * s]; });

export function medallion(x, y, my, s) { // carved in the floor round (CX, my): a ring of voussoirs, a blood channel, an eight-point star, a drain
  const dx = x - wx(CX), dy = y - wy(my), d = Math.hypot(dx, dy) / s, a = Math.atan2(dy, dx);
  if (d > 130) return null;
  const R = 110, r0 = 92, n = 24;
  let c = null, N = null, wet = 0;
  if (d < R) {
    c = mix(C.stB, C.stA, vn(x / 9, y / 9, 3) * 0.6);
    if (d > r0) { const v = (((a / Math.PI) * (n / 2) + n + 0.5) % n); c = mul(mix(C.wall, C.stB, h2(Math.floor(v), 0, 6)), 0.9); if (Math.abs((v % 1) - 0.5) < 0.05 * (100 / d)) { c = C.mortar; N = [0, 0, 1]; } }
    const S = 74, ax = Math.abs(dx / s), ay = Math.abs(dy / s), star = ax + ay <= S || Math.max(ax, ay) <= S / Math.SQRT2;
    if (d <= r0 && star) c = mix(c, C.stC, 0.5);
    if (d <= r0 && star && (Math.abs(ax + ay - S) < 1.4 || Math.abs(Math.max(ax, ay) - S / Math.SQRT2) < 1.4)) c = C.mortar; // the star's edges, cut
    if (Math.abs(d - 84) < 2.6) { c = mix(C.bloodD, C.blood, vn(x / 4, y / 4, 5) > 0.55 ? 0.8 : 0.2); wet = 0.6; } // the blood channel
    if (Math.abs(d - 50) < 1.1 || Math.abs(d - 32) < 1.1 || Math.abs(d - R) < 1.4 || Math.abs(d - r0) < 1.1) c = C.mortar;
    if (d < 13) { c = mix(L('#0a0806'), C.bloodD, 0.4); N = [dx / (d * s + 0.1) * 0.6, dy / (d * s + 0.1) * 0.6, 1]; wet = 0.5; } // the drain
    c = mix(c, C.grime, clamp((fbm(x / 7, y / 7, 3, 9) - 0.45) * 2) * 0.6);
  } else if (Math.abs(d - 118) < 4) c = mix(C.wall, C.bloodD, 0.35); // an inlaid band of dark red stone
  return c && { c, N, wet };
}
function ledgerAt(ledgers, x, y) { // a grave slab set in the floor: raised edge, carved border, a skull; some split in two
  for (const [lx, ly, brk] of ledgers) {
    const u = rx(x) - lx, v = ry(y) - ly;
    if (u < 0 || v < 0 || u >= 28 || v >= 16) continue;
    let c = mul(mix(C.stB, C.wall, 0.35), 0.85 + 0.3 * vn(x / 6, y / 6, lx)), N = [0, 0, 1];
    const e = Math.min(u, 28 - u, v, 16 - v);
    if (e < 0.6) c = C.mortar; else if (e < 1.5) { N = [u < 1.5 ? -0.5 : u > 26.5 ? 0.5 : 0, v < 1.5 ? -0.5 : v > 14.5 ? 0.5 : 0, 1]; c = mul(c, 1.15); }
    else if (Math.abs(e - 3.2) < 0.45) c = mul(c, 0.5);
    else { const sk = ['.###.', '#####', '#.#.#', '.###.', '.#.#.'][Math.floor(v - 5)]?.[Math.floor(u - 11.5)]; if (sk === '#') c = mul(c, 0.5); }
    if (brk && Math.abs(u - 19 - Math.sin(v * 1.3) * 1.5) < 0.6) c = C.mortar;
    return { c: mix(c, C.grime, clamp((fbm(x / 7, y / 7, 3, 9) - 0.45) * 2) * 0.8), N };
  }
  return null;
}
// What the floor is strewn with besides blood: wax, the salt damp leaves, straw, rags.
const WAX = L('#746a58'), WAXD = L('#3e3628'), SALT = L('#605a4c'), STRAW = L('#76663a'), RAG = L('#3c2a20'), RAGL = L('#5a4632');
/** How worn by feet a floor room px is (0..1): the lane up the middle from the stairs, forking to each exit. */
function trodden(X, Y) {
  let d = Math.abs(X - CX);
  for (const g of EXITS) d = Math.min(d, Math.abs(X - (g + (CX - g) * clamp((Y - FY0) / 150))));
  return clamp(1 - d / 24) * clamp((Y - FY0) / 8);
}
/** A crypt floor: `meds` medallions down the middle ([row, size]), `ledgers` grave slabs (top left room px, broken),
 *  old blood `pools` (room px: x, y, rx, ry) and `drags` (polylines), `wax` the candle clusters' pools of wax ([x, y, n]
 *  as candles() takes them); `under(r, x, y)`: what a room lays on it instead of the flags ({ c, N, wet }, or nothing),
 *  before the blood. Every flag worn its own way: pitted, chipped at its edges, some cracked or sunk askew; damp in broad
 *  patches (darker, wet, water standing in the sunk flags), moss in the damp joints, salt blooming at the walls' feet; the
 *  lane the feet keep to worn paler and smooth; grit, straw, rags, droppings. */
export function floor({ meds = [], ledgers = [], pools = [], drags = [], wax = [], under }) {
  return (x, y) => {
    const r = [rx(x), ry(y)];
    if (r[0] < FX0 - 12 || r[0] > FX1 + 12) return { alb: C.void, N: [0, 0, 1], noAO: true };
    if (r[1] > FY1) { // the stairs down, in the front wall's gap: steps sinking into the dark
      const k = Math.floor((r[1] - FY1) / 4), edge = (r[1] - FY1) % 4 < 1;
      return { alb: mul(mix(C.stB, C.stC, vn(x / 6, y / 6, 3)), (edge ? 1.2 : 0.8) * Math.max(0.1, 1 - k * 0.3)), N: edge ? [0, 0.4, 1] : [0, 0, 1] };
    }
    const f = flags(x, y, 46, 34, 7);
    let c = f.c, N = f.N, wet = 0, spec = 0.04, gloss = 12;
    const damp = fbm(x / 60, y / 46, 4, 51), sunk = f.e >= 1.3 && h2(f.id, 3, 77) < 0.16;
    if (f.e < 1.3) { // the joints: moss and black wet in the damp, crumbled lime elsewhere
      if (damp > 0.6 && vn(x / 3, y / 3, 52) > 0.5) c = mix(C.mortar, mul(C.moss, 0.6), 0.15 + 0.2 * vn(x / 2, y / 2, 53));
      else if (vn(x / 4, y / 4, 54) > 0.8) c = mix(C.mortar, C.stC, 0.22);
    } else {
      if (sunk) N = [N[0] + (h2(f.id, 4, 77) - 0.5) * 0.35, N[1] + (h2(f.id, 5, 77) - 0.5) * 0.35, 1];
      if (f.e < 2.8 && vn(x / 2.2, y / 2.2, 55 + (f.id & 3)) > 0.68) { c = mix(C.mortar, c, 0.4); N = [N[0] * 0.3, N[1] * 0.3, 1]; } // a chipped edge
      const p = vn(x * 1.3, y * 1.3, 56); if (p > 0.82) c = mul(c, 0.6); else if (p < 0.12) c = mul(c, 1.14); // pitted, grained
      if (h2(f.id, 6, 77) < 0.12 && Math.abs(fbm(x / 11, y / 11, 2, 57 + (f.id & 7)) - 0.5) < 0.02) c = mul(C.mortar, 0.9); // a crack across it
    }
    c = grime(c, x, y);
    const md = meds.map(([my, s]) => medallion(x, y, my, s)).find(Boolean), lg = !md && ledgerAt(ledgers, x, y), u = !md && !lg && under?.(r, x, y);
    if (md) { c = md.c; if (md.N) N = md.N; wet = md.wet; } else if (lg) { c = lg.c; N = lg.N; } else if (u) { c = u.c; N = u.N ?? N; wet = u.wet ?? 0; }
    else { // worn by the feet: paler, the grime scuffed off, a dull sheen
      const t = trodden(...r);
      if (t > 0 && f.e >= 1.3) { c = mix(c, mul(f.c, 1.18), t * 0.55); spec = 0.04 + 0.12 * t; gloss = 22; }
    }
    const m = fbm(x / 26, y / 22, 4, 33) + (damp - 0.5) * 0.5; if (m > 0.66) c = mix(c, h2(x | 0, y | 0, 5) < 0.3 ? C.mossL : C.moss, clamp((m - 0.66) * 4) * 0.65);
    // the damp: darker and wet, black water standing in a sunk flag
    if (damp > 0.58) { const k = clamp((damp - 0.58) * 7); c = mix(c, mul(c, 0.55), k * 0.75); spec = Math.max(spec, 0.08 * k); gloss = 30; }
    if (damp > 0.64 && sunk && !md) { c = mix(L('#121410'), c, 0.45); N = [0, 0, 1]; wet = 1; }
    // the dark creeps in from the walls
    const dw = Math.min(r[0] - FX0, FX1 - r[0], (r[1] - FY0) * 1.6); if (dw < 14) c = mix(c, C.grime, (1 - dw / 14) * 0.5);
    if (dw < 26 && vn(x / 1.7, y / 1.7, 58) > 0.45 + dw / 40 && fbm(x / 30, y / 30, 2, 62) > 0.5) c = mix(c, SALT, 0.35); // salt blooming at the walls' feet
    // wax run from the candles into pools, spattered round
    for (const [wx0, wy0, n] of wax) {
      const dx = r[0] - (wx0 + n * 1.5), dy = r[1] - wy0 - 0.6, d = Math.hypot(dx, dy * 1.5), R = 1.6 + n * 0.7;
      if (d > R * 2.2) continue;
      const v = 1 - d / R + (vn(x / 1.6, y / 1.6, 59) - 0.5) * 0.9;
      if (v > 0) { c = mix(WAXD, WAX, clamp(v * 1.8) * (0.7 + 0.3 * vn(x, y, 60))); N = [0, 0, 1]; spec = 0.05; gloss = 20; wet = 0; }
      else if (h2(x * 0.8 | 0, y * 0.8 | 0, 61) < 0.06 * (1 - d / (R * 2.2))) c = mix(WAX, c, 0.2);
    }
    let a = 0;
    for (const [px, py, sx, sy] of pools) a = Math.max(a, stain(r[0], r[1], px, py, sx * 1.3, sy * 1.3, 0.85, px + py));
    for (const d of drags) for (let k = 0; k < d.length - 1; k++) { const t = segDist(r[0], r[1], d[k], d[k + 1]); if (t < 2.4 && vn(x / 2.5, y / 2.5, 36 + k) > 0.3 + t / 6) a = Math.max(a, 0.8); }
    if (a > 0) { c = mix(c, mix(C.bloodD, C.blood, vn(x / 4, y / 4, 8) * 0.6), a); wet = Math.max(wet, a * 0.7); N = [0, 0, 1]; }
    // bone splinters and teeth
    { const cx = Math.floor(x / 7), cy = Math.floor(y / 7);
      if (h2(cx, cy, 300) < 0.012) { const an = h2(cx, cy, 301) * 3.14, lx = x - (cx * 7 + 3.5), ly = y - (cy * 7 + 3.5), u = lx * Math.cos(an) + ly * Math.sin(an), v = -lx * Math.sin(an) + ly * Math.cos(an);
        if (Math.abs(v) < 0.6 && Math.abs(u) < 3) { c = C.bone; N = [0, 0, 1]; } } }
    // grit, straw, droppings, off the medallions
    if (!md) { const cx = Math.floor(x / 6), cy = Math.floor(y / 6), q = h2(cx, cy, 310), lx = x - cx * 6 - 3, ly = (y - cy * 6 - 3) * 0.8;
      if (q < 0.03) { const rr = 0.9 + h2(cx, cy, 311) * 1.1; if (Math.hypot(lx, ly) < rr) { c = mul(mix(C.stB, C.stC, h2(cx, cy, 312)), 0.8 + h2(cx, cy, 313) * 0.6); N = [lx / rr * 0.7, ly / rr * 0.7, 1]; } } // a pebble
      else if (q < 0.045) { const an = h2(cx, cy, 314) * 3.14, u = lx * Math.cos(an) + ly * Math.sin(an), v = -lx * Math.sin(an) + ly * Math.cos(an) + Math.sin(u * 0.8) * 0.4; if (Math.abs(v) < 0.45 && Math.abs(u) < 3.5) c = mix(STRAW, mul(STRAW, 0.55), h2(cx, cy, 315)); } // straw
      else if (q < 0.05 && Math.hypot(lx * 1.6, ly) < 0.8) c = L('#0e0b08'); } // droppings
    // a few rags rotting where they were dropped
    { const cx = Math.floor(x / 60), cy = Math.floor(y / 44);
      if (h2(cx, cy, 320) < 0.1 && !md) { const lx = x - (cx + 0.5) * 60, ly = y - (cy + 0.5) * 44, v = 1 - Math.hypot(lx / 11, ly / 8) + (fbm(x / 4, y / 4, 3, cx * 7 + cy) - 0.5) * 1.2;
        if (v > 0) { c = mix(mix(RAG, RAGL, vn(x / 3, y / 3, 321)), C.grime, 0.3); if ((x + y) % 2 < 0.5) c = mul(c, 0.85); N = [(vn(x / 3, y / 5, 322) - 0.5) * 0.8, (vn(x / 5, y / 3, 323) - 0.5) * 0.8, 1]; spec = 0.02; } } }
    if (wet > 0.2) { spec = wet >= 1 ? 0.1 : 0.4 * wet; gloss = wet >= 1 ? 40 : 70; } // (a sharp white glint snaps to the palette's sick green)
    return { alb: c, N, spec, gloss };
  };
}
/** The scene's ground: the floor plane, or (`pit(x, y)`, room px: true in a hole) down a pit's sheer sides into the dark. */
export function ground(floorAt, pit) {
  return (ox, oy, oz) => {
    const t = oz / SN, y = oy - CS * t;
    if (!pit?.(rx(ox), ry(y))) return { t, P: [ox, y, 0], ...floorAt(ox, y), id: -1 };
    // in the hole: on down the ray (it runs north as it sinks) until it leaves the hole's outline, into its far side
    for (let k = 1; k < 400; k++) {
      const yy = y - k * 0.5, z = -k * 0.5 * SN / CS;
      if (pit(rx(ox), ry(yy))) continue;
      const d = clamp(1 + z / 140), n = vn(ox / 5, z / 7, 8);
      return { t: t + k * 0.5 / CS, P: [ox, yy, z], N: [(vn(ox / 3, z / 3, 9) - 0.5) * 0.8, 1, (n - 0.5) * 0.6],
        alb: mul(mix(C.stC, C.wallD, n), (0.25 + 0.75 * d * d) * (z > -6 ? 1.1 : 0.8)), ao: 0.4 + 0.6 * d, spec: 0.02, id: -1 };
    }
    return { t: t + 200, P: [ox, y - 200, -200], N: [0, 1, 0], alb: C.void, noAO: true, id: -1 };
  };
}
/** What the floor keeps from a light over a pit: none of it reaches below the floor but through the hole. */
export const pitShadow = (pit) => (px, py, pz, lx, ly, lz) => {
  if (pz >= 0 || lz <= 0) return 1;
  const k = -pz / (lz - pz);
  return pit(rx(px + (lx - px) * k), ry(py + (ly - py) * k)) ? 1 : 0;
};

// ---------- the shell: back wall (lancets, gate, ossuary, pilasters, banners), side walls, front wall, the vault ----------
const LANCETS = [wx(CX - 22), wx(CX + 22)]; // a pair between the middle pilasters, the exits either side
const inPointed = (u, z, hw, z0, r) => Math.abs(u) < hw && (z < z0 || Math.hypot(Math.abs(u) + (r - hw), z - z0) < r); // a pointed arch, springing at z0
const GATE_HW = 44, GATE_Z = 104;
/** World x from the middle of the nearest exit. */
const gateU = (x) => x - wx(x < wx(CX) ? EXITS[0] : EXITS[1]);
const archTop = (u, hw, z0, r) => z0 + Math.sqrt(Math.max(0, r * r - (Math.abs(u) + r - hw) ** 2)); // a pointed arch's crown over u
const stairUp = (y) => Math.max(0, Math.floor((YW - 70 - y) / 22) * 9); // the passage's steps, climbing north beyond the gate
/** How far inside the gate's opening and the passage beyond (> 0 inside): a carve. */
const inGate = (x, y, z) => { const u = gateU(x), f = stairUp(y); return Math.min(GATE_HW - Math.abs(u), z - f, archTop(u, GATE_HW, GATE_Z, 52) + f - z, y - (YW - 380)); };
function wallSdf(x, y, z) { // 40 deep, up to the vault; the lancets and the gate cut through it
  let d = sdBox(x, y, z, W / 2, YW - 20, 200, W / 2 + 40, 20, 200);
  for (const c of [wx(CX - 48), wx(CX + 48), wx(CX - 152), wx(CX + 152)]) d = Math.min(d, sdBox(x, y, z, c, YW, 200, 13, 9, 200, 1)); // pilasters
  for (const c of LANCETS) if (Math.abs(x - c) < 30) d = Math.max(d, Math.min(16 - Math.abs(x - c), z - 46, archTop(x - c, 16, 112, 22) - z));
  if (Math.abs(gateU(x)) < GATE_HW + 30) d = Math.max(d, inGate(x, y, z));
  return d;
}
function passageSdf(x, y, z) { // beyond a gate: a vaulted passage, its steps climbing to the moonlit way out
  return Math.max(sdBox(gateU(x), y, z, 0, YW - 220, 200, GATE_HW + 24, 180, 200), inGate(x, y, z));
}
function wallMat(m, x, y, z, nx, ny, nz) {
  const u = gateU(x);
  if (Math.abs(u) < GATE_HW + 1 && y < YW - 2) { // the passage: steps and walls in the moonlight's way
    const c = mul(mix(C.stB, C.stC, vn(x / 7, z / 7 + y / 9, 3)), ny < -0.5 ? 0.6 : 1);
    return { alb: mix(c, C.moss, clamp(vn(x / 9, y / 9, 4) - 0.5) * 0.8), spec: 0.04 };
  }
  if (ny < 0.7 && nz > 0.7) return { alb: mul(C.wallD, 0.5) }; // tops
  let r = ashlar(x, z, 24, 46, 5);
  const nearL = LANCETS.some((c) => Math.abs(x - c) < 24) && z > 40;
  if (!nearL && (Math.abs(x - wx(61)) < 30 || Math.abs(x - wx(419)) < 30) && z > 22 && z < 150) r = ossuary(x, z); // the ossuaries
  if (Math.abs(u) < GATE_HW + 12 && z < GATE_Z + 64 && !inPointed(u, z, GATE_HW, GATE_Z, 52)) { const k = inPointed(u, z, GATE_HW + 10, GATE_Z, 62); if (k) r = { c: mul(mix(C.stB, C.wall, 0.4), (Math.floor(Math.atan2(z - GATE_Z, u) * 4) & 1) ? 0.8 : 1.05), N: [0, 1, 0] }; } // voussoirs
  let c = r.c, N = r.N, spec = 0.03;
  const joint = c === C.mortar;
  if (!joint && !r.ao) { // ashlar: chipped arrises (paler, fresh), a crack running through the courses
    if (vn(x / 3, z / 3, 64) > 0.8) { c = mix(c, C.stC, 0.5); N = [(vn(x / 2, z / 2, 65) - 0.5) * 0.8, 1, (vn(z / 2, x / 2, 66) - 0.5) * 0.8]; }
    if (Math.abs(fbm(x / 22, z / 30, 2, 67) - 0.5) < 0.012 && vn(x / 60, 0, 68) > 0.45) c = C.mortar;
  }
  c = mix(c, C.grime, clamp((vn(x / 9, z / 60, 2) - 0.4) * 2) * 0.6);
  // damp seeping down from the vault in dark wet runs
  const run = vn(x / 3.5, z / 140, 61) * 0.75 + vn(x / 1.4, z / 30, 62) * 0.25;
  if (run > 0.6) { const k = clamp((run - 0.6) * 5); c = mix(c, mul(c, 0.45), k * 0.8); spec = 0.03 + 0.25 * k; }
  if (z < 26) c = mix(c, C.moss, clamp(fbm(x / 14, z / 10, 3, 5) - 0.45) * 2 * (1 - z / 26)); // damp at the foot
  if (joint && z < 60 && vn(x / 4, z / 4, 69) > 0.45) c = mix(c, C.mossL, 0.35 * (1 - z / 60)); // moss in the low joints
  if (z < 34 && vn(x / 24, 0, 70) > 0.5 && vn(x / 2.5, z / 2.5, 63) > 0.4 + z / 45) c = mix(c, SALT, 0.4); // salt crusted where the damp dries
  if (z < 40 && vn(x / 5, z / 12, 9) > 0.62 && h2(Math.floor(x / 30), 0, 9) < 0.4) c = mix(c, C.bloodD, 0.7); // smears where something was dragged in
  return { alb: mul(c, clamp(1.15 - z / 260)), N, spec, gloss: spec > 0.1 ? 40 : 10, ao: (r.ao || 1) * (0.55 + 0.45 * clamp(z / 22)) };
}
function sideSdf(x, y, z) { // the side walls, cut low at the room's edges so their tops catch the light, and the front wall with the stairs' gap
  const side = Math.min(sdBox(x, y, z, wx(FX0 - 6), wy(RH / 2), 30, 12, wy(RH / 2) + 40, 30), sdBox(x, y, z, wx(FX1 + 6), wy(RH / 2), 30, 12, wy(RH / 2) + 40, 30));
  const front = Math.max(sdBox(x, y, z, wx(RW / 2), (wy(FY1) + wy(RH + 6)) / 2, 7, wx(RW / 2), (wy(RH + 6) - wy(FY1)) / 2, 7, 1), -(Math.abs(x - wx(CX)) - 44));
  return Math.min(side, front);
}
function sideMat(m, x, y, z, nx, ny, nz) {
  const row = Math.floor((y * SN + 3) / 12), j = (x + row * 9) % 36;
  let c = nz > 0.6 ? mul(mix(C.wallD, C.stC, 0.3 + 0.4 * h2(Math.floor((x + row * 9) / 36), row, 4)), 0.9) : mul(C.wallD, 0.6);
  if (nz > 0.6 && (j < 1.4 || (y * SN + 3) % 12 < 1.4)) c = C.mortar;
  return { alb: mix(c, C.grime, clamp(fbm(x / 9, y / 9, 3, 4) - 0.4)), spec: 0.03 };
}
const GLASS = L('#8aa8b4');
function lancetGlass() { // leaded diamond panes, glowing with the moon behind
  return {
    sdf: (x, y, z) => Math.max(Math.abs(y) - 1, inPointed(x, z, 16, 112, 22) && z > 46 ? -1 : 1),
    mat: (m, x, y, z) => {
      const lead = (x + z + 400) % 7 < 1.1 || (x - z + 400) % 7 < 1.1 || Math.abs(x) < 1.4 || Math.abs(z - 92) < 1.2;
      const k = 0.35 + 0.65 * clamp((z - 46) / 100);
      return lead ? { alb: L('#141210'), rim: 0 } : { alb: mul(GLASS, 0.3), emi: mul(GLASS, 0.11 * k), noAO: true, rim: 0 };
    },
    bounds: [-18, -2, 44, 18, 2, 136], step: 0.8, noShadow: true,
  };
}
function banner(seed) { // the Order's banner, rotted, hung on a pilaster: a dull sun on red, torn at the foot
  const tear = (x) => 30 + 10 * vn(x / 3, 0, seed) + (Math.abs(x) < 3 ? 8 : 0);
  return {
    sdf: (x, y, z) => Math.max(sdBox(x, y, z, 0, 0, 100, 14, 0.8 + Math.sin(z * 0.2 + x * 0.1) * 0.3, 70), tear(x) - z),
    mat: (m, x, y, z) => {
      let c = mix(L('#4a0c10'), L('#26070a'), clamp(fbm(x / 4, z / 4, 3, seed) * 1.6 - 0.3));
      const r = Math.hypot(x, (z - 120) * 0.9);
      if (r < 7 || (r < 11 && Math.cos(Math.atan2(z - 120, x) * 8) > 0.4)) c = mix(L('#6a5228'), L('#3a2a12'), vn(x, z, 3));
      if (Math.abs(x) > 12.5 || z > 166) c = mix(L('#6a5228'), c, 0.5);
      return { alb: mix(c, C.grime, clamp((vn(x / 8, z / 12, seed + 2) - 0.45) * 2) * 0.7), wrap: 0.4 };
    },
    bounds: [-15, -3, 26, 15, 3, 171], step: 0.6, noShadow: false,
  };
}

/** A crypt room's stage with its shell built: `holes` the vault's oculi (oculi()). Returns the stage, its two
 *  portcullises and the random the props draw from. */
export function shell(holes) {
  const S = stage();
  const { add } = S;
  add('backwall', { sdf: wallSdf, mat: wallMat, bounds: [-60, YW - 42, 0, W + 60, YW + 12, 400], step: 0.8 }, [0, 0, 0]);
  for (const g of EXITS) add('passage', { sdf: passageSdf, mat: wallMat, bounds: [wx(g) - GATE_HW - 26, YW - 402, 0, wx(g) + GATE_HW + 26, YW - 38, 400], step: 0.7 }, [0, 0, 0]);
  add('sides', { sdf: sideSdf, mat: sideMat, bounds: [wx(FX0 - 20), wy(FY0) - 60, 0, wx(FX1 + 20), wy(RH + 8), 320], step: 0.8 }, [0, 0, 0]);
  // The vault and the side walls up to it: never seen (the view cuts them away), they keep the moon out but for the oculi.
  add('vault', { sdf: (x, y, z) => Math.min(Math.max(sdBox(x, y, z, W / 2, wy(RH / 2), VAULT + 20, W / 2 + 40, wy(RH / 2) + 400, 20), ...holes.map(([ox, oy, r]) => r - Math.hypot(x - ox, y - oy))),
    sdBox(x, y, z, wx(FX0 - 30), wy(RH / 2), VAULT / 2, 36, wy(RH / 2) + 400, VAULT / 2), sdBox(x, y, z, wx(FX1 + 30), wy(RH / 2), VAULT / 2, 36, wy(RH / 2) + 400, VAULT / 2)),
    mat: () => ({ alb: C.void }), bounds: [-40, -400, 0, W + 40, wy(RH) + 400, VAULT + 40], step: 0.9 }, [0, 0, 0], 0, { ghost: true });
  for (const c of LANCETS) add('glass', lancetGlass(), [c, YW - 20, 0]);
  const ports = EXITS.map((g) => add('portcullis', portcullis(2 * GATE_HW + 6, GATE_Z + 52), [wx(g), YW - 20, 0]));
  [wx(CX - 48), wx(CX + 48)].forEach((c, k) => add('banner', banner(5 + k), [c, YW + 10, 0]));
  return { S, ports, R: mulberry32(7) };
}

// Paler pillars, so they stand out of the dark floor.
const pale = (m, k = 1.7) => ({ ...m, mat: (...a) => { const r = m.mat(...a); return { ...r, alb: mix(mul(r.alb, k), C.grime, clamp(0.3 - a[3] / 400)) }; } });
/** Pillars (with their dying torch), broken stumps (their rubble strewn on the side they broke), braziers, coffins
 *  (shut, or open on their bones) on stone biers with candles burnt down, each on its footprint. */
export function furnish({ S, R }, props) {
  const { add, light } = S;
  for (const o of props) {
    const X = wx(o.x), Y = wy(o.y - o.h / 2);
    if (o.kind === 'pillar') {
      add('pillar', pale(pillar(48, 34, VAULT + 10)), [X, Y, 0], 0);
      const [fx, fy] = pillarFace(o);
      add('sconce', sconce(0.8), [fx, fy, SCONCE_Z]);
    }
    else if (o.kind === 'stump') {
      const top = wz(o.tall - 10), f = o.flip ? -1 : 1;
      add('stump', broken(pale(pillar(48, 34, top + 30)), (x, y) => top - 10 + f * x * 0.35 + 9 * vn(x / 5, y / 5, o.x)), [X, Y, 0]);
      for (let k = 0; k < 4; k++) add('rubble', block(-5, -4, 0, 5, 4, 6 + R() * 4, (m, x, y, z) => ({ alb: stone3(x + o.x, y, z) }), 1.5), [X + f * (30 + R() * 24), Y + (R() - 0.3) * 30, 0], R() * 3);
      if (h2(o.x, o.y, 81) < 0.6) stumpCandles(S, o, X, Y, (x, y) => top - 10 + f * x * 0.35 + 9 * vn(x / 5, y / 5, o.x));
    } else if (o.kind === 'brazier') add('brazier', brazier2(true), [X, wy(o.y - 4), 0]);
    else if (o.kind === 'coffin' || o.kind === 'coffinOpen') {
      const open = o.kind === 'coffinOpen', side = o.x < CX ? -1 : 1, cx = open ? X - side * 12 : X;
      add('bier', block(-46, -20, 0, 46, 20, 9, (m, x, y, z) => ({ alb: mul(stone3(x + o.x * 3, y, z, C.stB), 1.4) }), 1.5), [cx, Y, 0]);
      add(open ? 'coffinOpen' : 'coffin', pale(scaled(oldCoffin(3 + o.x % 7, open ? 1 + (o.y > 300 ? 1 : 0) : 0), 0.86, 1.15, 1.1), 1.5), [cx, Y, 9], (R() - 0.5) * 0.06);
      add('shroud', open ? spilt(o.x) : pall(o.x), [cx + (open ? side * 8 : 0), Y, open ? 0 : 9], open ? 0 : (h2(o.x, o.y, 86) - 0.5) * 0.3); // a pall over the shut one; the open one's shroud dragged out over the bier
      // candles burnt down on the lid, or on the bier's edge by an open one
      const cz = open ? 9 : 9 + 28, cs = [[-20, -4, 7], [-12, 3, 4], [24, -2, 9]].map(([dx, dy, h], k) => [cx + dx * (open ? -side : 1) + (open ? side * 10 : 0), Y + dy + (open ? 14 : 0), cz, h, 1.2, (h2(o.x, k, 7) - 0.5) * 0.6, 0]);
      add('candlesT', candles2(open ? cs.slice(0, 2) : cs), [0, 0, 0]);
      light({ p: [cx, Y + (open ? 14 : 0), cz + 14], c: CANDLE, I: 1.9, r0: 24, R: 240, soft: 4, pad: 3, haze: 0.012, hazeR: 3, skip: ['candlesT'] });
      if (open) add('lid', block(-42, -15, 0, 42, 15, 3, (m, x, y, z) => ({ alb: mix(mix(C.wood, C.woodD, vn(x * 0.08, y * 1.2, 4)), L('#3a3a2a'), clamp(vn(x * 0.2, y * 0.2, 9) - 0.5)) }), 1),
        [X + side * 18, Y + 8, 33], side * 0.3); // pushed aside
    }
  }
}
// ---------- what the props are dressed with: cloth, wax, iron ----------
const LINEN = L('#706a5e'), LINEND = L('#38322a'), MOULD = L('#3a3e2a');
/** Old linen: yellowed, a coarse weave, mould and old blood soaked up from below. */
const linen = (seed) => (m, x, y, z) => {
  let c = mix(LINEN, LINEND, clamp(fbm3(x * 0.15, y * 0.15, z * 0.15, 3, seed) * 1.7 - 0.45));
  if (((Math.floor(x * 1.6) + Math.floor(z * 1.6 + y * 1.6)) & 1) === 0) c = mul(c, 0.88);
  c = mix(c, MOULD, clamp((vn3(x * 0.25, y * 0.25, z * 0.25, seed + 1) - 0.62) * 3) * 0.7);
  c = mix(c, C.bloodD, clamp((vn3(x * 0.12, y * 0.2, z * 0.3, seed + 2) - 0.6) * 3) * clamp(1.2 - z / 30) * 0.8);
  return { alb: c, wrap: 0.45, spec: 0.02 };
};
/** A pall laid over the middle of a shut coffin's lid (coffin local, the bier's top at z 0), hanging down both sides,
 *  its hem torn. */
function pall(seed) {
  const hem = (x, y) => 4 + 5 * vn(x / 4, y, seed) + (vn(x / 1.5, y, seed + 1) > 0.7 ? 3 : 0);
  return {
    sdf: (x, y, z) => { const fold = (0.9 * Math.sin(x * 0.9 + 0.3 * Math.sin(z * 0.4)) + 0.4 * Math.sin(x * 2.1)) * clamp((24 - z) / 8) + 0.25 * Math.sin(x * 1.3 + y * 0.8) * clamp((z - 22) / 3);
      return Math.max(Math.abs(sdBox(x, y, z, 2, 0, 13, 12, 18.2 + fold, 12.4, 1.5)) - 0.6, Math.abs(x - 2 - 1.5 * Math.sin(y * 0.15)) - 11.2 - 1.6 * vn(y / 3, z / 3, seed + 4), hem(x, y) - z); },
    mat: linen(seed), bounds: [-13, -20.5, 3, 17, 20.5, 27], step: 0.6,
  };
}
/** An open coffin's shroud dragged out over the bier's front edge and fallen in a heap on the floor. */
function spilt(seed) {
  return {
    sdf: (x, y, z) => {
      const hang = Math.max(Math.abs(y - 21.2 - 0.4 * Math.sin(x * 0.5)) - 0.6, Math.abs(x) - 13 + 3 * vn(z / 3, 0, seed), z - 9.6, -z);
      const top = Math.max(Math.abs(z - 9.6) - 0.6, Math.abs(x) - 12, Math.abs(y - 14) - 7);
      const heap = Math.max(Math.hypot(x / 15, (y - 27) / 6) - 1 + 0.25 * vn(x / 3, y / 3, seed), z - 1.6 - 1.2 * vn(x / 4, y / 2, seed + 3), -z);
      return Math.min(hang, top, heap * 4);
    },
    mat: linen(seed + 5), bounds: [-17, 6, -0.5, 17, 34, 11], step: 0.6,
  };
}
/** Candles stuck on a broken stump's top `top(x, y)` (stump local), their wax run down its south face, lit. */
function stumpCandles(S, o, X, Y, top) {
  const spots = [[-7, -3, 9], [1, 4, 5], [8, -1, 12], [-2, -6, 4]].slice(0, 2 + (o.x % 3)), cs = [], runs = [];
  for (const [dx, dy, h] of spots) cs.push([X + dx, Y + dy, top(dx, dy) - 0.4, h, 1.3, (h2(o.x, dx, 5) - 0.5) * 0.6, 0]);
  for (let k = 0, x = -15 + h2(o.x, 9, 82) * 4; x < 15; k++, x += 3 + h2(o.x, k, 82) * 9) runs.push([x, top(x, 16.5) - 0.5, 2 + h2(o.x, k, 83) ** 2 * 16, 0.8 + h2(o.x, k, 84) * 0.8]); // uneven: a few long, most short
  S.add('candlesS', candles2(cs), [0, 0, 0]);
  S.add('waxRuns', { sdf: (x, y, z) => { let d = 1e9; for (const [rx0, z0, l, w] of runs) d = Math.min(d, sdRC(x, y, z, [rx0, 17.2, z0], [rx0 + 0.6, 17.6, z0 - l], 0.6 + w, 0.3 + w * 0.4)); return d; },
    mat: () => ({ alb: C.wax, sss: 0.6, wrap: 0.5, spec: 0.25, gloss: 35 }), bounds: [-17, 14, 0, 17, 20, top(0, 0) + 14], step: 0.7 }, [X, Y, 0]);
  S.light({ p: [X, Y + 2, top(0, 0) + 14], c: CANDLE, I: 0.9 + 0.35 * spots.length, r0: 24, R: 240, soft: 4, pad: 3, haze: 0.012, hazeR: 3, skip: ['candlesS', 'waxRuns'] });
}
/** An iron chain hung on the back wall from a ring bolt at height z0, ending in an open manacle. */
function chain(n, z0, seed) {
  return {
    sdf: (x, y, z) => {
      const sway = (z0 - z) * 0.04 * (h2(seed, 0, 84) - 0.5);
      let d = Math.hypot(Math.hypot(x, z - z0 - 2) - 3, y - 1) - 0.8; // the ring bolt
      for (let k = 0; k < n; k++) {
        const cz = z0 - 3 - k * 4.4, lx = x - sway, lz = (z - cz) * 0.72;
        d = Math.min(d, k & 1 ? Math.hypot(Math.hypot(y - 2, lz) - 1.8, lx) - 0.55 : Math.hypot(Math.hypot(lx, lz) - 1.8, y - 2) - 0.55);
      }
      const mz = z0 - 6 - n * 4.4; // the manacle, open
      return Math.min(d, Math.max(Math.hypot(Math.hypot(x - sway, (z - mz) * 1.1) - 3.4, y - 2) - 0.95, -(z - mz + 1.5) - Math.abs(x - sway) * 0.4));
    },
    mat: (m, x, y, z) => ironMat(x, y + seed, z), bounds: [-6, -1, z0 - 14 - n * 4.4, 6, 5, z0 + 6], step: 0.5,
  };
}
/** Chains on the back wall's bare stretches, between the ossuaries, gates, pilasters and lancets (room px x). */
export function chains({ S }, xs = [28, 104, 178, 302, 376, 452]) {
  xs.forEach((x, k) => S.add('chain', chain(9 + (k * 5) % 7, 128 + (k % 3) * 10, k + 1), [wx(x), YW + 1, 0]));
}
/** A funerary urn of dark clay, `broken`: its neck snapped off, a shard by it. */
function urn(seed, broken) {
  const top = broken ? 9 + 4 * h2(seed, 1, 85) : 17;
  return {
    sdf: (x, y, z) => {
      const r = Math.hypot(x, y), prof = z < 13 ? 3.2 + 3.4 * Math.sin(clamp(z / 13) * Math.PI * 0.95) : 2.4 + (z > 16 ? 0.9 : 0);
      let d = Math.max((r - prof) * 0.8, -z, z - top + (broken ? 1.2 * vn(x, y, seed) : 0));
      if (broken) d = Math.max(d, -(r - prof + 1.1)); // hollow
      return broken ? Math.min(d, Math.max(Math.hypot(x - 8, y - 1) - 2.6, -z, z - 1.2)) : d;
    },
    mat: (m, x, y, z) => { let c = mix(L('#4e3020'), L('#24160e'), clamp(fbm3(x * 0.3, y * 0.3, z * 0.3, 3, seed) * 1.6 - 0.3));
      if (Math.abs(z - 9) < 0.7 || Math.abs(z - 11.5) < 0.5) c = mul(c, 0.55); // incised bands
      return { alb: mix(c, C.grime, clamp((vn3(x * 0.2, y * 0.2, z * 0.4, seed + 3) - 0.5) * 2) * 0.6), spec: 0.12, gloss: 25 }; },
    bounds: [-8, -8, -0.5, 12, 8, 19], step: 0.6,
  };
}
/** What stands on the low side walls' tops, never in the way: urns whole and broken, skulls, candles burnt down (lit). */
export function ledges({ S }, seed = 1) {
  const R = mulberry32(seed * 31 + 5), TOP = 60, list = [];
  for (const side of [FX0 - 6, FX1 + 6]) for (let y = FY0 + 30; y < FY1 - 20; y += 56 + R() * 40) {
    const X = wx(side), Y = wy(y), k = R();
    if (k < 0.4) S.add('urn', urn(Math.floor(R() * 99), R() < 0.5), [X, Y, TOP], R() * 6.28);
    else if (k < 0.65) S.add('skull', skull(), [X + (R() - 0.5) * 6, Y, TOP], R() * 6.28);
    if (k > 0.3) list.push([X + (R() - 0.5) * 8, Y + 6, 1 + Math.floor(R() * 3)]);
  }
  const cs = list.flatMap(([x, y, n]) => [...Array(n)].map((_, k) => [x + k * 2.6 - n, y + (k % 2) * 3, TOP, 3 + h2(x | 0, k, 3) * 7, 1.1 + h2(y | 0, k, 4) * 0.3, (h2(x | 0, k, 5) - 0.5) * 0.6, 0]));
  S.add('candlesL', candles2(cs), [0, 0, 0]);
  for (const [x, y, n] of list) S.light({ p: [x, y + 2, TOP + 14], c: CANDLE, I: 0.9 + 0.4 * n, r0: 26, R: 230, soft: 4, pad: 3, haze: 0.014, hazeR: 3, skip: ['candlesL'] });
}
/** Candles in clusters on the floor ([x, y, n], room px). */
export function candles({ S }, list) {
  const out = [];
  for (const [x, y, n] of list) for (let k = 0; k < n; k++) out.push([wx(x + k * 3 + 1), wy(y) + (k % 2) * 4, 0, 4 + h2(x, k, 3) * 9, 1.2 + h2(x, k, 4) * 0.3, (h2(x, k, 5) - 0.5) * 0.8, 0]);
  S.add('candles', candles2(out), [0, 0, 0]);
}
/** The moon through the oculi, the cold fills, the lancets and the ways out beyond the gates; the torches, braziers and
 *  candles of `props` and `candleList`. `fill`: the fills' strength. */
export function lights({ S }, props, candleList, fill = 1) {
  const { light } = S, FAR = 1e5;
  light({ name: 'moon', p: [wx(CX) + MOON[0] * FAR, wy(300) + MOON[1] * FAR, MOON[2] * FAR], c: MOONC, I: 0.9, r0: 1e9, R: 1e12, soft: 60, pad: 10 });
  // what the moon and the fires leave in the air: a faint cold fill over the whole crypt, so shapes read in the dark
  light({ p: [wx(CX), wy(RH / 2), 600], c: MOONC, I: 0.24 * fill, r0: 900, R: 3000, noShadow: true });
  light({ p: [wx(CX), wy(RH) + 900, 500], c: MOONC, I: 0.34 * fill, r0: 1400, R: 4000, noShadow: true }); // and on what faces us
  for (const c of LANCETS) light({ p: [c - 40, YW - 160, 210], c: MOONC, I: 5, r0: 120, R: 700, soft: 20, noEnv: true });
  for (const g of EXITS) light({ p: [wx(g), YW - 320, stairUp(YW - 320) + 70], c: MOONC, I: 9, r0: 90, R: 700, soft: 12, haze: 0.01, hazeR: 14 }); // up the stairs, beyond each gate
  for (const o of props.filter((o) => o.kind === 'pillar')) { const [fx, fy] = pillarFace(o); light({ p: [fx, fy + 10, SCONCE_Z + 16], c: FIRE, I: 2.2, r0: 36, R: 360, soft: 6, pad: 6, haze: 0.015, hazeR: 5, skip: ['sconce'] }); }
  for (const o of props.filter((o) => o.kind === 'brazier')) light({ p: [wx(o.x), wy(o.y - 4), BRAZIER_TOP + 12], c: FIRE, I: 4, r0: 40, R: 420, soft: 6, pad: 8, haze: 0.02, hazeR: 7, skip: ['brazier'] });
  for (const [x, y, n] of candleList) light({ p: [wx(x + n * 1.5), wy(y) + 2, 16], c: CANDLE, I: 1.0 + 0.5 * n, r0: 26, R: 250, soft: 4, pad: 3, haze: 0.016, hazeR: 4, skip: ['candles'] });
}
export const scene = (S, env, envShadow) => ({ W, H, cam, off: 0, objects: S.objects, lights: S.lights, env, envShadow, ambient: L('#3a4450').map((v) => v * 0.05) });

/** The moon's shafts in the dusty air through `holes`: along each pixel's sight line, the air lit through an oculus,
 *  faint toward the vault, stronger near the floor. Added to the render before it is baked. */
export const shafts = (holes) => (img) => {
  const T0 = 4000;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const i = py * W + px, t = Math.min(img.depth[i], 1e5), sy = py + 0.5;
    const P = [px + 0.5, sy * SN + CS * T0 - CS * t, -sy * CS + SN * T0 - SN * t];
    if (P[2] > VAULT) continue;
    let k = 0;
    for (let s = 0; P[2] + s * SN < VAULT; s += 3) {
      const qx = P[0], qy = P[1] + s * CS, qz = P[2] + s * SN, u = (VAULT - qz) / MOON[2], hx = qx + MOON[0] * u, hy = qy + MOON[1] * u;
      for (const [ox, oy, r] of holes) { const e = r - Math.hypot(hx - ox, hy - oy); if (e > 0) k += Math.min(1, e / 8) * (0.4 + 0.6 * (1 - qz / VAULT)) * clamp(fbm(qx / 26, qz / 18 + qy / 40, 3, 7) * 2.4 - 0.7); }
    }
    if (k > 0) for (let c = 0; c < 3; c++) img.out[i * 3 + c] += MOONC[c] * k * 0.001;
  }
};
// The refuge's palette (tools/art/maquettes/hub3/complex.mjs PAL): the validated one with its cold moon ramp.
export const PAL = [...PALETTE, ...['#141a26', '#1e283a', '#2c3a52', '#2a2830', '#3e3a46', '#58525f', '#6e6680', '#9a92aa', '#3a1a16', '#5a2a20'].map((h) => hex(h).map((v) => v * 255))];
export const POST = { exposure: 3.3, vignette: 0.2, desat: 0.18, grain: 0.012, dither: 0.02 };
