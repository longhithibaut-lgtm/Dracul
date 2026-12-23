// The cloister's props (tools/art/rooms/cloister.mjs), over the validated mockup's shapes (../maquettes/cloitre/props.mjs):
// clipped box and yew left to die under a day that never ends. Leaves in clumps with flat tones, bleached where the Dawn
// strikes and still green behind; the clipped shape broken open on its branches. Every crown stays inside the mockup's own,
// whose shade on the ground is kept (cloister.mjs CASTERS): the floor that burns does not move.
import { sdRC, sdEll, sdBox, smin, clamp, vn, vn3, h2, L, mul } from '../maquettes/hub3/lib.mjs';
import * as M from '../maquettes/cloitre/props.mjs';

/** Leaf clumps: the nearest of jittered points `s` apart; f: its distance (in s), up: how high on it we are, id. */
function clump(x0, y0, z0, s, seed, sz = s) {
  z0 /= sz; const x = (x0 * 0.8 - y0 * 0.6) / s + z0 * 0.12, y = (x0 * 0.6 + y0 * 0.8) / s - z0 * 0.22, z = z0 + (x0 * 0.13 - y0 * 0.29) / s; // askew, so no face cuts them in rows
  const X = Math.floor(x - 0.5), Y = Math.floor(y - 0.5), Z = Math.floor(z - 0.5);
  let f = 9, up = 0, id = 0;
  for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const a = X + i, b = Y + j + (Z + k) * 57, r = h2(a, b, seed), q = h2(a, b, seed + 7), t = h2(a, b, seed + 13);
    const dx = x - a - 0.15 - r * 0.7, dy = y - Y - j - 0.15 - q * 0.7, dz = z - Z - k - 0.15 - t * 0.7, d = Math.hypot(dx, dy, dz);
    if (d < f) { f = d; up = dz; id = r; }
  }
  return { f, up, id };
}
/** The props' materials: `S` / `D` give the albedo of a colour as shown in the sun / in the shade (garth.mjs under()). */
export function props(S, D, SUN) {
  const dry = [S('#66563e'), S('#8f7e5a'), S('#b5a47a'), S('#d8cba4')], dead = [S('#4e3c30'), S('#766049'), S('#9c8264'), S('#c0a785')], live = [D('#0c120f'), D('#151d18'), D('#1f2a20'), D('#2e3b2a')];
  const bark = [S('#6e5a46'), S('#a08a6e'), S('#cbb898')], barkD = [D('#15110e'), D('#2a231c')];
  const toSun = (nx, ny, nz) => nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
  const leaf = (c, n, brown) => { // a clump: its brow catches the light, its foot and the gaps between are dark
    const lit = n > 0.12, t = (c.f > 0.62 ? 0 : c.up > 0.16 ? 3 : c.up > -0.12 ? 2 : 1) - (lit && n < 0.4 ? 1 : 0);
    return { alb: (lit ? (brown ? dead : dry) : live)[Math.max(0, t)], wrap: 0.1, rim: 0 };
  };
  const wood = (n, x, z) => ({ alb: n > 0.1 ? bark[n > 0.7 ? 2 : vn(x / 2, z / 7, 3) > 0.55 ? 0 : 1] : barkD[vn(x / 2, z / 7, 3) > 0.5 ? 1 : 0], rim: 0, wrap: 0.1 });
  const turned = (sdf, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (x, y, z) => sdf(c * x + s * y, -s * x + c * y, z); };
  const limbs = (list) => (x, y, z) => { let d = 1e9; for (const [a, b, r, q] of list) d = Math.min(d, sdRC(x, y, z, a, b, r, q)); return d; };

  /** A yew once clipped to a ball: what is left of its crown in pads, the rest its bare boughs. Returns [tree, twigs]. */
  function yew(seed, yaw) {
    const old = M.yew(seed), hull = turned(old.sdf, yaw), r = (k, s) => h2(k, s, seed * 7);
    const top = [2 * Math.cos(yaw) - Math.sin(yaw), 2 * Math.sin(yaw) + Math.cos(yaw), 26], boughs = [[[0, 0, 0], top, 5, 3.5]], twigs = [];
    for (let k = 0; k < 9; k++) {
      const a = k * 0.698 + r(k, 1) * 0.5, e = 0.35 + r(k, 2) * 0.85, R = 23, m = [Math.cos(a) * Math.cos(e) * R * 0.55, Math.sin(a) * Math.cos(e) * R * 0.55, 34 + Math.sin(e) * R * 0.6], t = [Math.cos(a + 0.2) * Math.cos(e) * R, Math.sin(a + 0.2) * Math.cos(e) * R, 44 + Math.sin(e) * R * 1.25];
      boughs.push([top, m, 2.6, 1.8], [m, t, 1.8, 1]);
      for (let j = 0; j < 4; j++) { const b = a + (r(k, 5 + j) - 0.5) * 1.8, f = e + (r(k, 9 + j) - 0.3) * 0.9, len = 9 + r(k, 13 + j) * 7, s = j < 2 ? m : t; twigs.push([s, [s[0] + Math.cos(b) * Math.cos(f) * len, s[1] + Math.sin(b) * Math.cos(f) * len, s[2] + Math.sin(f) * len + 2], 0.95, 0.5]); }
    }
    const pads = [[-13, -8, 54, 19, 19, 20], [4, 6, 68, 20, 18, 14], [15, 10, 41, 15, 15, 12], [-9, 14, 38, 15, 12, 11]].map((p, k) => [p[0] + (r(k, 21) - 0.5) * 9, p[1] + (r(k, 22) - 0.5) * 8, p[2] + (r(k, 23) - 0.5) * 7, ...p.slice(3)]);
    const wooden = limbs(boughs);
    const crown = (x, y, z) => {
      let d = 1e9; for (const p of pads) d = smin(d, sdEll(x, y, z, ...p), 5);
      return d > 6 ? d - 3 : Math.max(d - 3.4 * (0.72 - clump(x, y, z, 8, seed).f), hull(x, y, z) + 0.4);
    };
    const sdf = (x, y, z) => Math.min(crown(x, y, z), wooden(x, y, z));
    const mat = (m, x, y, z, nx, ny, nz) => { const n = toSun(nx, ny, nz); return wooden(x, y, z) < 0.12 ? wood(n, x + y, z) : leaf(clump(x, y, z, 8, seed), n, vn3(x * 0.05, y * 0.05, z * 0.05, seed + 5) > 0.56); };
    const bare = limbs(twigs);
    return [{ sdf, mat, bounds: old.bounds, step: 0.5 }, { sdf: bare, mat: (m, x, y, z, nx, ny, nz) => wood(toSun(nx, ny, nz), x + y, z), bounds: [-46, -46, 20, 46, 46, 104], step: 0.8, noShadow: true }];
  }
  /** A cypress burnt brown down its sunward side, its skirt gone. */
  function cypress(h, R, seed, yaw) {
    const old = M.cypress(h, R, seed), hull = turned(old.sdf, yaw);
    const c = (x, y, z) => clump(x, y, z + Math.hypot(x, y) * -1.2, 9, seed, 22); // its sprays run upward
    const trunk = limbs([[[0, 0, 0], [0, 0, 18], 3.2, 2.4], [[0, 0, 18], [0, 0, 60], 2.4, 1.6]]);
    const leaves = (x, y, z) => { const d = hull(x, y, z); return d > 5 ? d : Math.max(d + 5.5 * Math.max(0, c(x, y, z).f - 0.3), 20 + 9 * vn(Math.atan2(y, x) * 2.5 + 9, 1, seed) - z); };
    return [{ sdf: (x, y, z) => Math.min(leaves(x, y, z), trunk(x, y, z)), bounds: old.bounds, step: 0.5,
      mat: (m, x, y, z, nx, ny, nz) => { const n = toSun(nx, ny, nz); return trunk(x, y, z) < 0.1 ? wood(n, x, z) : leaf(c(x, y, z), n, vn3(x * 0.04, y * 0.04, z * 0.025, seed + 5) > 0.5); } }];
  }
  /** A box hedge no one has cut since: slumped, gone to sticks in places. Returns [hedge, sticks]. */
  function hedge(len, w, h, seed) {
    const old = M.hedge(len, w, h, seed), list = [], sticks = [];
    const top = (x) => h - 1 - 11 * clamp((vn(x / 17, 1, seed + 40) - 0.5) * 3.2); // where it slumps
    for (let x = -len / 2 + 5, k = 0; x < len / 2 - 3; x += 5 + h2(k, 1, seed) * 5, k++) {
      const y = (h2(k, 2, seed) - 0.5) * w * 0.7, l = (h2(k, 3, seed) - 0.5) * 9, t = h - 3 + h2(k, 5, seed) * 5;
      list.push([[x, y, 0], [x + l * 0.5, y, h * 0.55], 1.3, 0.9]);
      sticks.push([[x + l * 0.5, y, h * 0.5], [x + l, y + (h2(k, 6, seed) - 0.5) * 6, t], 0.9, 0.5], [[x + l * 0.6, y, h * 0.6], [x + l * 0.6 - 4 + 8 * h2(k, 7, seed), y + 2, t - 2], 0.7, 0.45]);
    }
    const stems = limbs(list), bare = limbs(sticks);
    const leaves = (x, y, z) => { const d = Math.max(sdBox(x, y, z, 0, 0, h / 2, len / 2 - 1, w / 2 - 1, h / 2, 5), (z - top(x)) * 0.75); return d > 5 ? d - 2 : Math.max(d - 3 * (0.6 - clump(x, y, z, 7.5, seed).f), old.sdf(x, y, z)); };
    return [{ sdf: (x, y, z) => Math.min(leaves(x, y, z), stems(x, y, z)), bounds: old.bounds, step: 0.55,
      mat: (m, x, y, z, nx, ny, nz) => { const n = toSun(nx, ny, nz); return stems(x, y, z) < 0.1 ? wood(n, x, z) : leaf(clump(x, y, z, 7.5, seed), n, vn(x / 26, 3, seed + 11) > 0.58); } },
    { sdf: bare, mat: (m, x, y, z, nx, ny, nz) => wood(toSun(nx, ny, nz), x, z), bounds: [-len / 2 - 6, -w, 8, len / 2 + 6, w, h + 6], step: 0.8, noShadow: true }];
  }
  // graves: weathered in broad flat patches, moss where the Dawn does not strike
  const gs = [S('#efe5cc'), S('#d6c9aa'), S('#b8a888')], gd = [D('#3f484c'), D('#343c41'), D('#293136')], moss = [D('#222c22'), D('#303d2a')];
  const stone = (x, y, z, n, seed, mossy = true) => {
    const v = vn3(x * 0.16, y * 0.16, z * 0.13, seed), lit = n > 0.1;
    if (mossy && !lit && z < 7 + 9 * vn(x / 4, y / 4, seed) && vn3(x * 0.3, y * 0.3, z * 0.3, seed + 2) > 0.42) return moss[z > 5 ? 1 : 0];
    return (lit ? gs : gd)[v > 0.62 ? 2 : v > 0.4 ? 1 : 0];
  };
  const grave = (m, seed, carve, mossy) => ({ ...m, mat: (id, x, y, z, nx, ny, nz) => ({ alb: carve?.(x, y, z) ? D('#141a1f') : stone(x + seed * 9, y, z, toSun(nx, ny, nz), seed, mossy), rim: 0, wrap: 0.1 }) });
  /** A block fallen from the arcades, half sunk, too low to cast a shade worth the name (its own is painted). */
  const rubble = (r, seed) => ({ ...grave({ sdf: (x, y, z) => sdBox(x, y, z + 0.5 * x * (h2(seed, 1, 3) - 0.5), 0, 0, r * 0.2, r, r * 0.66, r * 0.5, 1) - 0.7 * vn3(x * 0.3, y * 0.3, z * 0.3, seed), bounds: [-r - 2, -r - 2, 0, r + 2, r + 2, r + 2], step: 0.7 }, seed, undefined, false), noShadow: true });
  const cross = (h, seed) => grave(M.cross(h), seed);
  const stele = (h, seed) => grave(M.stele(h), seed, (x, y, z) => y > 2.4 && ((Math.abs(x) < 1 && z > 11 && z < h - 6) || (Math.abs(z - (h - 13)) < 1 && Math.abs(x) < 5)));
  /** The well, long dry: coursed kerb, black throat, its little roof losing its tiles. */
  function well(tile) {
    const old = M.well();
    const mat = (m, x, y, z, nx, ny, nz) => {
      const r = Math.hypot(x, y), n = toSun(nx, ny, nz), lit = n > 0.1;
      if (z > 78 && Math.abs(0.6 * Math.max(Math.abs(x), Math.abs(y)) + 0.8 * (z - 100)) < 3.9) { const q = Math.max(Math.abs(x), Math.abs(y)), u = Math.abs(x) > Math.abs(y) ? y : x; return { alb: tile(u + 40, q * 1.25, 5 + (Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 2) : y > 0 ? 3 : 4)), rim: 0, wrap: 0.1 }; }
      if (r < 17.2 && z < 26) return { alb: z < 11 ? L('#050404') : mul(D('#28313a'), clamp((z - 8) / 16)), ao: 0.6, rim: 0 }; // its throat
      if (Math.max(Math.abs(x), Math.abs(y)) > 15 && z > 30 || (z > 70 && z < 80)) return wood(n, x + y, z);
      if (Math.hypot(x - 3, y) < 5 && z < 80) return z < 41 ? wood(n, x * 3, 2) : { alb: S('#a8946a') };
      const a = Math.atan2(y, x) * 21, cop = z > 24.5, row = cop ? 9 : Math.floor(z / 8), bw = cop ? 15 : 13, u = ((a + row * 6 + 200) % bw), id = Math.floor((a + row * 6 + 200) / bw) * 7 + row;
      if (u < 1.2 || (!cop && z - row * 8 < 1.1)) return { alb: lit ? S('#8d7a5a') : D('#12171b'), rim: 0 };
      if (!lit && !cop && z < 12 && h2(id, 2, 5) < 0.5) return { alb: moss[h2(id, 3, 5) < 0.5 ? 0 : 1], rim: 0 };
      const t = Math.floor(h2(id, 1, 5) * 3); return { alb: (lit ? gs : gd)[t], rim: 0, wrap: 0.1 };
    };
    return { ...old, mat };
  }
  return { yew, cypress, hedge, cross, stele, rubble, well, clump };
}
