// Le cloître sous l'Aube (layout 'cloister'), in the « grand pixel » style of its validated mockup
// (docs/maquettes/cloitre.png, tools/art/maquettes/cloitre/): the monks' garden gone wild under a day that never ends.
// Its harsh holy sun from the upper left, hard cool shade; arcades of pale and red voussoirs on paired colonnettes, ivy
// and the last tiles of the walks' roofs on them; the dry well, dead clipped box and yew, stone crosses and steles over
// turned earth, the monks' beds, a sundial before the church, a body the Dawn burnt; the ground painted in flat tones
// (garth.mjs): parched where the Dawn always falls, alive where the shade always is. On the painted cloister's
// plan (src/room.ts LAYOUT.cloister): the same arcades, piers, well, hedges, graves, spawns and parts, but far fewer
// trees. The walks' roofs are cut away to show who walks under them; they still cast their shade, where the sun sees
// them. The floor the Dawn burns is that render's own shade (rooms.gen.mjs dawn()).
import { existsSync, readFileSync } from 'node:fs';
import { sdBox, clamp, vn, fbm, h2, L, hex, mix, mul, PALETTE } from '../maquettes/hub3/lib.mjs';
import { yew, hedge, cypress, burnt } from '../maquettes/cloitre/props.mjs';
import { skull } from '../maquettes/cloitre/cast.mjs';
import { portcullis } from '../maquettes/grand/cast.mjs';
import { cam, SN, CS, wx, wy, wz, ry, stage } from './common.mjs';
import { paint, under, tone } from './garth.mjs';
import { props } from './garth.props.mjs';

const RW = 480, RH = 810, FY0 = 64, FY1 = RH - 14, CX = 240, CM = 8;
const W = 2 * RW, H = 2 * RH, YW = wy(FY0);
// The painted cloister's plan (src/room.ts): arcades' feet lines, the walks, bays, the well, hedges, graves.
const ARC = { n: 100, s: FY1 - 36, d: 6, walk: 30 };
const CROSS = [560, 330];
const ARCADES = [ARC.n, ...CROSS.flatMap((c) => [c - ARC.walk + ARC.d, c]), ARC.s];
const WALKS = [[FY0, ARC.n], ...CROSS.map((c) => [c - ARC.walk, c]), [ARC.s - ARC.d, FY1]]; // under the walks' roofs
const BAYS = Array.from({ length: 11 }, (_, k) => 40 + k * 40);
const WELL = { x: CX, y: 662 };
const HEDGES = [
  { x: 124, y: WELL.y - 18, w: 80, h: 8 }, { x: 276, y: WELL.y - 18, w: 80, h: 8 }, { x: 124, y: WELL.y + 16, w: 80, h: 8 }, { x: 276, y: WELL.y + 16, w: 80, h: 8 },
  { x: 168, y: 180, w: 48, h: 8 }, { x: 264, y: 180, w: 48, h: 8 },
];
const GRAVES = [36, 76, 116, 156, 324, 364, 404, 444].flatMap((x) => [400, 456].map((y) => ({ x, y: y + (x % 3) * 2 })));
// Far fewer trees than the painted cloister's fifty (the user's ask): two great yews before the church, a yew and two
// cypresses among the graves, a yew and a cypress in the well's garden. Trunk foot, kind, seed.
const TREES = [[142, 158, 'yew', 40], [367, 236, 'yew', 43], [94, 430, 'yew', 34], [CX - 32, 382, 'cypress', 10], [CX + 32, 500, 'cypress', 21], [84, 616, 'yew', 1], [404, 712, 'cypress', 5]];
const BURNT = [330, 470]; // a body the Dawn caught in the open, in the graves' garden
// The church's two doors, the run's exits (room px x): each under a bay of the north arcade, between buttresses.
const EXITS = [CX - 120, CX + 120];

/** What the game needs (src/cloister.data.ts): gameplay as in src/room.ts LAYOUT.cloister, but for the trees. */
export const PLAN = {
  RW, RH, FY1, BOUNDS: [CM, FY0, RW - 2 * CM, FY1 - FY0],
  BOXES: [
    ...ARCADES.flatMap((y) => [{ x: 12, w: 24 }, ...BAYS.slice(1).map((c) => ({ x: c - 20, w: 8 })), { x: RW - 12, w: 24 }].map((b) => [b.x - b.w / 2, y - ARC.d, b.w, ARC.d])),
    ...TREES.map(([x, y]) => [x - 3, y - 2, 6, 4]),
    ...GRAVES.map((g) => [g.x - 3, g.y - 2, 6, 4]),
    [WELL.x - 13, WELL.y - 8, 26, 16],
  ],
  PITS: HEDGES,
  START: { x: CX, y: FY1 - 28 },
  SPAWNS: [{ x: 168, y: 612 }, { x: 348, y: 610 }, { x: 450, y: 690 }, { x: 120, y: 500 }, { x: 360, y: 494 }, { x: CX, y: 466 }, { x: 120, y: 214 }, { x: 406, y: 236 }, { x: CX, y: 240 }],
  SPOTS: [{ x: 132, y: 118 }, { x: 348, y: 118 }, { x: 132, y: 348 }, { x: 348, y: 348 }, { x: 132, y: 578 }, { x: 348, y: 578 }, { x: 108, y: 778 }, { x: 372, y: 778 }],
  SECTIONS: CROSS.map((c) => c - ARC.d), GIFT: { x: CX, y: 112 }, EXITS: EXITS.map((x) => ({ x, y: FY0 })), STAIRS: { x: CX, y: FY1 + 10 },
  TORCHES: [], GATEBOXES: EXITS.map((x) => [x - 36, 0, x + 36, FY0]), GATE_RISE: 48,
  HOLY: true,
};

// ---------- the light: the Dawn, and the cool of the shade ----------
const SUN = (() => { const d = [-0.55, -0.5, 0.67], l = Math.hypot(...d); return d.map((v) => v / l); })(); // toward the Dawn (the mockup's)
const FAR = 1e5, SUNC = L('#fff3d2'), SUNI = 3.6; // ivory, almost white: the light of the prologue's shaft and of the Order's lanterns
const AMB = L('#44556e').map((v) => v * 0.8);
const FLOORLIT = AMB.map((a, k) => a + (SUNC[k] * SUNI * (SUN[2] + 0.2)) / 1.2); // on flat ground
const S = under(FLOORLIT), D = under(AMB); // what a colour must reflect to show so in the sun, in the shade
const P = props(S, D, SUN);

// ---------- the ground, painted (garth.mjs) ----------
// Where the Dawn falls, from the last bake: the ground's life follows the shade.
const DATA = new URL('../../../src/cloister.data.ts', import.meta.url);
const burns = (() => {
  const m = new Uint8Array(RW * RH), runs = existsSync(DATA) && readFileSync(DATA, 'utf8').match(/HOLY = '([^']+)'/)?.[1];
  if (runs) runs.split(';').forEach((r, y) => { let x = 0, v = 0; for (const n of r.split(',')) { const k = parseInt(n, 36); if (v) m.fill(1, y * RW + x, y * RW + x + k); x += k; v ^= 1; } });
  return (x, y) => m[y * RW + x] === 1;
})();
const DIAL = { x: CX, y: 228, r: 44 }; // a sundial laid in the garth before the church
const BEDS = [{ x: 292, y: 604, w: 76, h: 26 }, { x: 128, y: 700, w: 72, h: 32 }, { x: 292, y: 700, w: 84, h: 32 }]; // the monks' beds
// Dry grass left standing where the scythe never passed: along the arcades and the hedges, round the graves, the trees, the well (room px, tufts, half width).
const STANDS = [...HEDGES.flatMap((b) => [[b.x + 2, b.y + b.h + 3, 9, 13], [b.x + b.w * 0.8, b.y - 1, 7, 12]]), ...GRAVES.filter((_, i) => i % 5 !== 2).map((g) => [g.x - 5, g.y + 1, 6, 7]), ...TREES.map(([x, y]) => [x + 2, y + 1, 9, 9]),
  [WELL.x - 14, WELL.y + 6, 7, 6], [WELL.x + 15, WELL.y - 6, 5, 5], ...CROSS.flatMap((c) => [70, 150, 188, 296, 330, 412, 452].map((x, k) => [x, c - 34 - (k & 1), 8, 15])), ...CROSS.flatMap((c) => [92, 172, 268, 372, 432].map((x) => [x, c + 7, 6, 12])), ...[58, 104, 196, 330, 408].map((x) => [x, ARC.s - 12, 9, 16]), [30, 700, 9, 14], [446, 600, 12, 18], [420, 204, 12, 18], [98, 262, 10, 16]];
// Stones fallen from the arcades (room px, size, turn), beside their feet.
const FALLEN = [[66, 109, 10, 0.4], [79, 112, 6, 1.6], [385, 339, 10, 2.8], [399, 343, 6, 0.6], [118, 340, 8, 0.9], [302, 570, 11, 0.7], [317, 575, 6, 2.1], [446, 749, 9, 2.5], [433, 751, 6, 0.8], [450, 117, 8, 1.1], [180, 216, 6, 2.2]];
const GROUND = paint(W, H, { lit: burns, WALKS, CX, WELL, GRAVES, BURNT, DIAL, BEDS, STANDS, FALLEN, FY0, FY1 }, FLOORLIT, AMB);
function floorAt(x, y) {
  const Y = ry(y);
  if (Y >= FY1) { // the stairs down, in the front wall's gap
    const k = Math.floor((Y - FY1) / 4), edge = (Y - FY1) % 4 < 1;
    return { alb: mul(S(edge ? '#8f8470' : '#6a604f'), Math.max(0.1, 1 - k * 0.3)), N: [0, 0, 1] };
  }
  const i = clamp(Math.floor(y * SN), 0, H - 1) * W + clamp(Math.floor(x), 0, W - 1);
  // dirt lies on it in broad drifts, thicker at the foot of the arcades and round the beds
  const foot = Math.min(...ARCADES.map((a) => Math.abs(Y - a + 3))), k = 0.7 + 0.6 * fbm(x / 120, y / 90, 3, 44) - 0.22 * clamp(1 - foot / 16) * vn(x / 22, y / 14, 45);
  return { alb: mul(GROUND.tones[GROUND.idx[i]], k), N: [0, 0, 1], rim: 0 };
}
const env = (ox, oy, oz) => { const t = oz / SN, y = oy - CS * t; return { t, P: [ox, y, 0], ...floorAt(ox, y), id: -1 }; };

// ---------- the arcades: the mockup's, on the game's bays (an opening every 40 room px, 8 px piers, solid end piers) ----------
const A = { spring: 64, r: 32, top: 112, t: 7 }; // world z of the arches' springing, their radius, the cornice; half thickness
const LIME = ['#454b4e', '#3e4447', '#363c40'].map(D), LIMES = ['#e4dac6', '#d5cab3', '#c2b6a0'].map(S), MORTAR = D('#20272b'), WALLJ = S('#94805e');
const IVY = ['#0c120f', '#151d17', '#1f2a1f', '#2e3b29'].map(D), RED = ['#442a27', '#382220'].map(D), GONE = D('#20262b');
/** Coursed blocks on a face (u along it, z up): each a flat tone, its lit upper edge, its joint. */
const blocks = (u, z, rh, bw, seed, lit) => {
  const row = Math.floor(z / rh), x = u + (row & 1) * bw * 0.5 + h2(row, 1, seed) * 8, k = Math.floor(x / bw), dx = x - k * bw, dz = z - row * rh, id = h2(k, row, seed);
  if (dx < 1.1 || dz < 1.2) return lit ? WALLJ : MORTAR;
  const t = id < 0.5 ? 0 : id < 0.82 ? 1 : 2;
  return (lit ? LIMES : LIME)[dz > rh - 1.6 && t ? t - 1 : t];
};
/** Roof tiles: half-rounds in rows (u across them, v down the slope), each lit along one side, some broken or gone. */
const TILE = ['#563a2d', '#775643', '#99765d', '#b99c80'].map(S), LATH = S('#3c2c24');
const tile = (u, v, seed) => {
  const k = Math.floor(u / 8), r = Math.floor((v + (h2(k, 1, seed) - 0.5) * 3) / 11), du = u - k * 8, dv = v - r * 11, id = h2(k, r, seed);
  if (id < 0.07 || (id < 0.16 && dv > 5 + du * 0.6)) return LATH;
  const t = du < 1.2 ? 0 : du < 3.6 ? 3 : du < 5.6 ? 2 : 1;
  return TILE[Math.max(0, t - (id > 0.7 ? 1 : 0) - (dv > 9.6 ? 1 : 0))];
};
function arcade(seed) {
  const inner = (x) => x > 48 && x < W - 48; // the bays between the end piers
  const sdf = (x, y, z) => {
    let d = sdBox(x, y, z, W / 2, 0, A.top / 2, W / 2, A.t, A.top / 2);
    if (inner(x)) {
      const u = x - 80 * Math.round(x / 80), v = x - 40 - 80 * Math.round((x - 40) / 80);
      d = Math.max(d, -(z < A.spring ? Math.abs(u) - A.r : Math.hypot(u, z - A.spring) - A.r)); // the arch
      d = Math.max(d, -Math.max(Math.abs(v) - 10, z - A.spring + 6)); // the pier's shaft, cut away...
      d = Math.min(d, Math.max(Math.hypot(Math.abs(v) - 4.6, y) - 2.9, z - A.spring + 6)); // ...for paired colonnettes
      d = Math.min(d, sdBox(v, y, z, 0, 0, A.spring - 3, 10, A.t, 3, 0.5)); // their capital
      d = Math.min(d, sdBox(v, y, z, 0, 0, 2, 8.5, A.t - 1, 2, 0.5)); // their base
    }
    return Math.min(d, sdBox(x, y, z, W / 2, 0, A.top + 3, W / 2, A.t + 2.5, 3, 0.8)); // cornice
  };
  const mat = (m, x, y, z, nx, ny, nz) => {
    const lit = nx * SUN[0] + ny * SUN[1] + nz * SUN[2] > 0.15 && ny < 0.5;
    if (z > A.top - 0.2) { // the eaves: what is left of the walk's roof
      if (nz > 0.6) return { alb: tile(x, y + 12, seed + 3), rim: 0, wrap: 0.1, noAO: true };
      const u = ((x % 8) + 8) % 8 - 4; return { alb: D(Math.hypot(u, z - A.top - 0.5) < 2.6 ? '#0d0c0c' : z > A.top + 4 ? '#6a4236' : '#4a2c26'), rim: 0 };
    }
    let c = blocks(x, z, 14, 30, seed * 9, lit);
    if (inner(x)) {
      const u = x - 80 * Math.round(x / 80), v = x - 40 - 80 * Math.round((x - 40) / 80), r = Math.hypot(u, z - A.spring);
      if (z > A.spring - 1 && r > A.r - 1 && r < A.r + 9) { // alternating pale and red voussoirs, a few fallen
        const a = (Math.atan2(z - A.spring, u) / Math.PI) * 11, k = Math.floor(a), id = h2(k, Math.round(x / 80), seed + 5);
        c = r > A.r + 7.6 || a - k < 0.1 ? (lit ? WALLJ : MORTAR) : id < 0.1 ? GONE : (k & 1 ? RED : LIME)[r > A.r + 4 ? 0 : 1];
      } else if (z < A.spring - 6 && Math.abs(v) < 12) c = (lit ? LIMES : LIME)[z < 5 ? 1 : vn(v / 3, z / 9, seed) > 0.62 ? 2 : 0]; // the colonnettes
      else if (z < A.spring && Math.abs(v) < 12) c = (lit ? LIMES : LIME)[z > A.spring - 2 ? 0 : 1]; // their capital
    }
    // ivy fallen from the eaves: thick over some piers, in clumps of leaves, its own shade under it
    if (ny > 0.5) {
      const hang = A.top + 4 - 130 * clamp(vn(x / 46, seed * 3.1, 77) * 0.7 + vn(x / 11, seed, 78) * 0.3 - 0.56), q = P.clump(x, 0, z, 7, seed + 50), edge = hang + (q.id - 0.5) * 16;
      if (z > edge) c = IVY[q.f > 0.66 ? 0 : q.up > 0.14 ? 3 : q.up > -0.12 ? 2 : 1]; else if (z > edge - 4 && hang < A.top) c = MORTAR;
      if (z < 9 + 12 * vn(x / 9, seed, 79) && vn(x / 5, z / 3, 80 + seed) > 0.5) c = IVY[z < 6 ? 1 : 2]; // moss at the foot
    }
    return { alb: c, rim: 0, wrap: 0.1 };
  };
  return { sdf, mat, bounds: [-2, -A.t - 4, 0, W + 2, A.t + 4, A.top + 8], step: 0.75 };
}
// ---------- the church's south wall at the back: buttresses, two tall windows dark from outside, the two doors ----------
const DOOR = { hw: 40, z0: 100 };
const doorU = (x) => x - wx(x < wx(CX) ? EXITS[0] : EXITS[1]); // world x from the nearest door's middle
const inDoor = (x, z) => { const u = doorU(x); return Math.min(DOOR.hw - Math.abs(u), z - 0.5, DOOR.z0 + Math.sqrt(Math.max(0, DOOR.hw * DOOR.hw - u * u)) - z); };
function churchSdf(x, y, z) {
  let d = sdBox(x, y, z, W / 2, YW - 100, 220, W / 2 + 60, 100, 220);
  for (const c of [CX - 76, CX + 76, CX - 172, CX + 172]) d = Math.min(d, sdBox(x, y, z, wx(c), YW, 220, 12, 10, 220, 1)); // buttresses
  if (Math.abs(doorU(x)) < DOOR.hw + 4) d = Math.max(d, Math.min(inDoor(x, z), y - YW + 150)); // the doors, into the dark nave
  return Math.min(d, Math.max(sdBox(x, y, z, W / 2, (wy(FY1) + wy(RH + 6)) / 2, 7, W / 2 + 4, (wy(RH + 6) - wy(FY1)) / 2, 7, 1), 44 - Math.abs(x - wx(CX)))); // the front wall, the stairs' gap
  return d;
}
const WALL = ['#292a2c', '#252628', '#202224'].map(D), WALLM = D('#141618'), COPE = ['#94876f', '#8b7e67', '#9d907a'].map(S), COPEJ = S('#5c4f3f'), COPEL = S('#aa9d86'), WEED = ['#5c5038', '#7f7050', '#a39470'].map(S);
function churchMat(m, x, y, z, nx, ny, nz) {
  if (y > YW + 20) { // the front wall: broken coping stones on it, the weeds that split them
    if (nz < 0.6) return { alb: blocks(x, z, 14, 30, 3, false), rim: 0 };
    const v = (y - wy(FY1)) * SN, q = P.clump(x, y, 0, 9, 31), row = Math.floor(v / 15), X = x + h2(row, 1, 7) * 40, k = Math.floor(X / 46), du = X - k * 46, dv = v - row * 15;
    if (vn(x / 34, v / 12, 9) > 0.66) return { alb: WEED[q.f > 0.62 ? 0 : q.id > 0.5 ? 2 : 1], rim: 0 };
    return { alb: du < 1.2 || dv < 1.2 ? COPEJ : du < 2.4 || dv < 2.4 ? COPEL : COPE[Math.floor(h2(k, row, 8) * 3)], rim: 0 };
  }
  const u = doorU(x), inside = Math.abs(u) < DOOR.hw + 1 && y < YW - 2;
  if (inside) return { alb: mul(L('#2a241c'), 0.6), ao: 0.5 };
  const row = Math.floor(z / 18), xx = x + (row & 1) * 22 + h2(row, 1, 9) * 9, k = Math.floor(xx / 44), dx = xx - k * 44, dz = z - row * 18, id = h2(k, row, 9);
  let c = dx < 1.2 || dz < 1.2 ? WALLM : WALL[id < 0.5 ? 0 : id < 0.8 ? 1 : 2];
  if (vn(x / 9, z / 60, 44) > 0.68 && c !== WALLM) c = WALL[2]; // the damp running down it
  for (const w of [CX - 36, CX + 36]) { const v = x - wx(w), r = (R) => z > 60 && Math.abs(v) < R && z < 150 + Math.sqrt(Math.max(0, R * R - v * v)); if (r(16)) c = r(12) ? L('#050506') : LIME[1]; } // tall windows
  if (Math.abs(u) < DOOR.hw + 12 && inDoor(x, z) > -12 && inDoor(x, z) < 0) c = Math.floor(Math.atan2(z - DOOR.z0, u) * 5) & 1 ? RED[0] : LIME[0]; // voussoirs
  if (z < 12) c = z > 10 ? LIME[1] : mul(c, 0.7); // its plinth
  return { alb: c, rim: 0, noAO: z > 100 && z < 140 }; // (the walk's unseen roof would darken it there)
}

// ---------- the scene ----------
const { add, light, objects, lights } = stage();
add('church', { sdf: churchSdf, mat: churchMat, bounds: [-70, YW - 210, 0, W + 70, wy(RH + 8), 440], step: 0.8 }, [0, 0, 0]);
// the west range's wall, just off the left edge: only its shade shows (as in the painted cloister)
add('westwall', { sdf: (x, y, z) => sdBox(x, y, z, 0, 0, 66, 10, wy(RH), 66), mat: () => ({ alb: LIME[0] }), bounds: [-12, -wy(RH) - 2, 0, 12, wy(RH) + 2, 134], step: 0.9 }, [-14, 0, 0]);
ARCADES.forEach((a, k) => add('arcade', arcade(k), [0, wy(a - ARC.d / 2), 0]));
// The walks' roofs, cut away from view, as the Dawn sees them: a slab shading exactly its walk, laid where the sun's
// rays to that walk cross the roof's height.
const ROOF = 120, shift = [SUN[0] / SUN[2] * ROOF, SUN[1] / SUN[2] * ROOF];
for (const [a, b] of WALKS) add('roof', { sdf: (x, y, z) => sdBox(x, y, z, W / 2, (wy(a) + wy(b)) / 2, 4, W / 2 + 130, (wy(b) - wy(a)) / 2 + 2, 4), mat: () => ({ alb: LIME[0] }),
  bounds: [-140, wy(a) - 4, -1, W + 140, wy(b) + 4, 9], step: 0.9 }, [shift[0], shift[1], ROOF], 0, { ghost: true });
const ports = EXITS.map((x) => add('portcullis', portcullis(2 * DOOR.hw + 6, DOOR.z0 + DOOR.hw), [wx(x), YW - 14, 0]));
add('well', P.well(tile), [wx(WELL.x), wy(WELL.y), 0]);
// The dead crowns, inside the living ones of the mockup, whose whole shade the ground keeps (CASTERS): the floor that
// burns is the plan's, whatever they have lost.
const CASTERS = [];
const crown = (name, parts, whole, pos, yaw = 0) => {
  parts.forEach((m, k) => add(k ? 'twigs' : name, m, pos));
  const c = Math.cos(yaw), s = Math.sin(yaw), [x0, y0, z0, x1, y1, z1] = whole.bounds, P4 = [[x0, y0], [x0, y1], [x1, y0], [x1, y1]].map(([x, y]) => [c * x - s * y, s * x + c * y]);
  const mm = (k) => [Math.min(...P4.map((q) => q[k])), Math.max(...P4.map((q) => q[k]))];
  CASTERS.push({ sdf: whole.sdf, pos, c, s, box: [mm(0), mm(1), [z0, z1]] });
};
HEDGES.forEach((b, k) => crown('hedge', P.hedge(2 * b.w, 26, 26, k + 1), hedge(2 * b.w, 26, 26, k + 1), [wx(b.x + b.w / 2), wy(b.y + b.h / 2), 0]));
for (const [x, y, kind, seed] of TREES) { const yaw = h2(seed, 1, 3) * 6; crown(kind, kind === 'yew' ? P.yew(seed, yaw) : P.cypress(200, 17, seed, yaw), kind === 'yew' ? yew(seed) : cypress(200, 17, seed), [wx(x), wy(y), 0], yaw); }
GRAVES.forEach((g, i) => add('grave', i % 3 === 1 ? P.stele(32 + (i % 4) * 2, i) : P.cross(40 + (i % 5) * 2, i), [wx(g.x), wy(g.y), 0], (h2(i, 0, 3) - 0.5) * 0.3));
for (const [x, y, z, a] of FALLEN) add('grave', P.rubble(z, x + y), [wx(x), wy(y), 0], a);
add('burnt', burnt(), [wx(BURNT[0]), wy(BURNT[1]), 0], 0.12);
for (const [x, y, a] of [[300, 418, 0.5], [418, 520, -0.8], [126, 506, 2.4], [348, 470, 0.9], [60, 760, 1.4], [176, 268, 0.3]]) add('skull', skull(), [wx(x), wy(y), 0], a);

// ---------- lights (the mockup's) ----------
light({ name: 'sun', mask: true, p: [W / 2 + SUN[0] * FAR, wy(RH / 2) + SUN[1] * FAR, SUN[2] * FAR], c: SUNC, I: SUNI, r0: 1e9, R: 1e12, soft: 150, pad: 10 });
const PROPS = ['hedge', 'well', 'yew', 'cypress', 'grave', 'twigs'];
light({ name: 'bounce', p: [W / 2, wy(RH / 2), 14], c: L('#a9b0b4'), I: 0.45, r0: 600, R: 2400, soft: 2, noShadow: true, only: ['arcade', ...PROPS] }); // what the garth throws back
for (const x of EXITS) light({ p: [wx(x), YW - 110, 40], c: L('#d89048'), I: 1.4, r0: 30, R: 160, soft: 4 }); // the church's candles, beyond each door

/** The shade the whole crowns cast on the ground, marched as render()'s shadow() does. */
function envShadow(px, py, pz, lx, ly, lz) {
  if (pz > 0.5 || lz < 1e4) return 1;
  const dx = lx - px, dy = ly - py, dz = lz - pz, dist = Math.hypot(dx, dy, dz), ux = dx / dist, uy = dy / dist, uz = dz / dist;
  let res = 1;
  for (const o of CASTERS) {
    const O = [px - o.pos[0], py - o.pos[1], pz], U = [ux, uy, uz];
    let t = 0.8, end = dist;
    for (let k = 0; k < 3; k++) { const a = (o.box[k][0] - O[k]) / U[k], b = (o.box[k][1] - O[k]) / U[k]; t = Math.max(t, Math.min(a, b)); end = Math.min(end, Math.max(a, b)); }
    for (let i = 0; i < 90 && t < end; i++) {
      const x = O[0] + ux * t, y = O[1] + uy * t, d = o.sdf(o.c * x + o.s * y, -o.s * x + o.c * y, pz + uz * t);
      if (d < 0.05) return 0;
      res = Math.min(res, (150 * d) / t);
      t += Math.max(d * 0.8, 0.25);
    }
  }
  return res;
}
const SC = { W, H, cam, off: 0, objects, lights, env, envShadow, ambient: AMB };
export async function scene() { return SC; }
export function raise(sc, d) { for (const p of ports) p.pos[2] = wz(d); }
/** The Dawn's edge is where its light stops: no line drawn along it (rooms.gen.mjs dawn()). */
export const RIM = [1, 1, 1];
/** The cool light the garth throws into the walks: it fades from the open side in, dimmed behind each pier. */
export function finish(img) {
  for (let i = 0; i < W * H; i++) {
    const t = img.depth[i]; if (t > 1e8 || img.sun[i] > 0.5) continue;
    const sy = ((i / W) | 0) + 0.5, z = -sy * CS + SN * 4000 - SN * t, X = (i % W) / 2, Y = ((sy * SN + CS * 4000 - CS * t) * SN) / 2;
    if (z > A.top + 5) { if (img.nrm[i * 3 + 2] > 0.6 && Y < FY1 && Y > FY0 + 9) for (let j = 0; j < 3; j++) img.out[i * 3 + j] += img.alb[i * 3 + j] * AMB[j] * 1.6; continue; } // the eaves under the open sky
    if (z > 1) continue;
    const w = WALKS.find(([a, b]) => Y >= a - 1 && Y < b + 1); if (!w) continue;
    const south = w[1] - Y, north = w[0] === FY0 ? 99 : Y - w[0], open = (d, sx) => { const u = Math.abs((((X - sx * d * 0.5 + 20) % 40) + 40) % 40 - 20) / 20; return Math.max(0, 1 - d / 30) * (0.45 + 0.55 * clamp((0.95 - u) * 4)); };
    const k = 1.5 * Math.max(open(south, 0), open(north, 0.6)), c = [0.052, 0.054, 0.05];
    for (let j = 0; j < 3; j++) img.out[i * 3 + j] += img.alb[i * 3 + j] * c[j] * k;
  }
}
// The palette: the mockups', then every tone of the ground and the props as the sun and the shade show it, so flat stays flat.
const ramp = (stops, n) => { const c = stops.map(hex), r = []; for (let i = 0; i < n; i++) { const t = i / (n - 1) * (c.length - 1), k = Math.min(c.length - 2, Math.floor(t)); r.push(mix(c[k], c[k + 1], t - k)); } return r; };
const shown = (alb, l) => { const q = alb.map((v, k) => tone(v * l[k])), y = 0.3 * q[0] + 0.59 * q[1] + 0.11 * q[2]; return q.map((v) => v + (y - v) * 0.2 + 0.012 * (1 - y)); };
export const PAL = [...PALETTE.map((c) => c.map((v) => v / 255)),
  ...ramp(['#6a5844', '#a08e6e', '#cdbf9e', '#e9dfc6', '#f8f3e4', '#fffdf6'], 9),
  ...ramp(['#0d1012', '#191d20', '#282d30', '#383e41', '#495053', '#5e6465', '#7a807f', '#989b96'], 15), // the shaded stone, neutral: else it falls into the greens
  ...ramp(['#1e120d', '#3b231a', '#5a3a2b', '#79533f', '#9a7359'], 7), // its dull reds: the voussoirs, the tiles
  ...ramp(['#0c1014', '#171e25', '#232d37', '#323f4b', '#465460', '#5f6e78'], 9),
  ...GROUND.tones.map((c, k) => shown(c, k < GROUND.shade ? FLOORLIT : AMB)),
].map((c) => c.map((v) => clamp(v) * 255));
export const POST = { exposure: 3.0, vignette: 0.22, desat: 0.2, grain: 0.01, dither: 0.022 };
