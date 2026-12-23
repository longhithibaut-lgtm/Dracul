import Phaser from 'phaser';
import { T } from './tuning.ts';
import { ellipseDist } from './logic.ts';
import { prelit, ZOOM, type Pool } from './dark.ts';
import { shade } from './foes.ts';
import * as Fx from './fx.ts';
import { FH, FRAMES, FW, GLASS, SOLE } from './lantern.data.ts';
import sheet from './lantern.png';

// The Order's lanterns and what their holy light, or the Dawn's, does to the hero. A lantern: wrought iron on a spiked
// foot, crowned with the Order's sun, rendered offline already lit (tools/art/lantern.gen.mjs), at half scale like the
// foes; its pool of light is dark.ts's, cut sharp exactly where it burns. Gameplay owns hp and timing; this file shows
// them. The effects are drawn on the hero's fine grid (ZOOM px a room px), in their own colours (prelit).

type Scene = Phaser.Scene;
type G = Phaser.GameObjects.Graphics;
type P = { x: number; y: number };
export type Lantern = {
  x: number; y: number; // centre of its footprint and of its pool of light
  hp: number;
  lit: boolean; // false during the telegraph: not solid, burns nothing
  h: number; I: number; // its panes' glow in the room's air (dark.ts)
  pool: Pool; img?: Phaser.GameObjects.Image; shade?: Phaser.GameObjects.Image; zone?: Phaser.GameObjects.Zone; timer: Phaser.Time.TimerEvent; stutterUntil: number;
};

const FIRE = [0x5a2a0e, 0x8a4516, 0xc06a20, 0xe8a040, 0xffd890, 0xfff4d4]; // dull ember to white-hot
const SMOKE = 0x4a4338; // paler than a dark floor, darker than a lit one
const GLASSES = [0xece2c6, 0xd9cdae, 0xffd890], IRON = 0x3a3a3c;
const ABOVE = 9_000; // over characters
const FALL_MS = 190, FALL = 170; // it comes down out of the dark above, that long, from so high (room px)

const rnd = Phaser.Math.FloatBetween, pick = Phaser.Utils.Array.GetRandom<number>;

export function preload(scene: Scene) {
  if (!scene.textures.exists('lantern')) scene.load.image('lantern', sheet);
}

/** Clears and redraws a Graphics every frame with the elapsed ms, for `ms`, then destroys it. */
function animate(scene: Scene, depth: number, ms: number, draw: (g: G, t: number) => void) {
  const g = scene.add.graphics().setScale(1 / ZOOM).setDepth(depth).setBlendMode(prelit(scene));
  draw(g, 0);
  scene.tweens.addCounter({ from: 0, to: ms, duration: ms, onUpdate: (tw) => draw(g.clear(), tw.getValue() ?? 0), onComplete: () => g.destroy() });
}

// ---------- the pools of light ----------

const lit = new WeakMap<Scene, Pool[]>();
/** The scene's pools of holy light, the lanterns' and the zone's (dark.ts casts them). */
export function pools(scene: Scene) {
  let l = lit.get(scene);
  if (!l) {
    lit.set(scene, (l = []));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => lit.delete(scene));
  }
  return l;
}
function pool(scene: Scene, x: number, y: number, k: number): Pool {
  const p = { x, y, k, soft: 1.5 };
  pools(scene).push(p);
  return p;
}

// ---------- the lantern ----------

const image = (scene: Scene, x: number, y: number, frame: string) => {
  const tex = scene.textures.get('lantern');
  if (!tex.has('l3')) FRAMES.forEach((f, i) => tex.add(f, 0, i * FW, 0, FW, FH));
  return scene.add.image(x, y, 'lantern', frame).setOrigin(0.5, SOLE / FH).setScale(0.5).setDepth(y - 8).setBlendMode(prelit(scene)); // sorts like room props
};

/** A lantern that never goes out, on its baked pole (the zone's), and its pool. */
export function still(scene: Scene, x: number, y: number) {
  pool(scene, x, y, 1);
  image(scene, x, y - 46, 'head').setDepth(y - 7.9);
}

/** Telegraphs the lantern for `ms` (its light coming down from above, brighter and sharper as it nears, then the lantern
 *  itself), then it strikes the floor: solid, lit, and added to `obstacles`. */
export function create(scene: Scene, obstacles: Phaser.Physics.Arcade.StaticGroup, x: number, y: number, ms: number): Lantern {
  const born = scene.time.now;
  const l: Lantern = { x, y, hp: T.lantern.hp, lit: false, h: GLASS / ZOOM, I: 0, pool: pool(scene, x, y, 0), stutterUntil: 0, timer: undefined! };
  let gutter = 0, tick = -1;
  const step = () => {
    const t = scene.time.now - born;
    if (Math.floor(t / 50) !== tick) [gutter, tick] = [Math.random(), Math.floor(t / 50)]; // a flame starts so often, whatever the frame rate
    if (t < ms) {
      const k = t / ms, fall = 1 - (ms - t) / FALL_MS;
      l.pool.k = (0.3 + 0.35 * k) * (gutter < 0.25 ? 0.75 : 1);
      l.pool.soft = 1.5 + 7 * (1 - k);
      if (fall > 0) (l.img ??= image(scene, x, y, 'l3')).y = y - FALL * (1 - fall * fall);
      return;
    }
    if (!l.lit) {
      l.lit = true;
      (l.img ??= image(scene, x, y, 'l3')).y = y;
      l.shade = scene.add.image(x, y, shade(scene, 34)).setScale(0.5).setDepth(y - 8.5);
      l.zone = scene.add.zone(x, y, 10, 6);
      obstacles.add(l.zone);
      l.pool.soft = 1.5;
      if (ms) { // driven into the floor
        scene.cameras.main.shake(90, new Phaser.Math.Vector2(0.5 / T.width, 1.3 / T.height));
        for (const dx of [-5, 0, 5]) Fx.step(scene, x + dx, y + 2, true);
      }
    }
    // It flares as it strikes, then breathes; a cracked one gutters, dimmer.
    const flare = ms ? Math.max(0, 1 - (t - ms) / 260) : 0, weak = l.hp < 2;
    l.pool.k = scene.time.now < l.stutterUntil ? 0.4 + 0.3 * gutter : (weak ? 0.72 : 1) * (0.97 + 0.03 * Math.sin(t / 260)) * (weak && gutter < 0.12 ? 0.7 : 1) + 0.7 * flare * flare;
    l.I = 0.55 * l.pool.k;
  };
  l.timer = scene.time.addEvent({ delay: 16, loop: true, callback: step });
  step();
  return l;
}

/** True when `p` (the hero's feet) stands in the lantern's light. */
export const lights = (l: Lantern, p: P) => l.lit && ellipseDist(l, p, T.lantern.radius, T.lantern.radius * T.lantern.squash) <= 1;

/** Glass and iron flung from the lantern's panes, away from the blow: they fly, land and lie there a moment. */
function shards(scene: Scene, l: Lantern, angle: number, n: number, power: number) {
  const Z = ZOOM, up = l.h * Z, fall = 600;
  const bits = Array.from({ length: n }, (_, i) => {
    const a = angle + rnd(-1.1, 1.1), v = rnd(40, 190) * power, vz = rnd(0, 150) * power;
    return { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz, land: (vz + Math.sqrt(vz ** 2 + 2 * fall * up)) / fall, lies: rnd(0.2, 0.7), w: i % 4 ? 1 : 2, c: i % 5 === 4 ? IRON : pick(GLASSES) };
  });
  animate(scene, ABOVE, 1300, (g, t) => {
    const s = t / 1000;
    for (const b of bits) {
      if (s > b.land + b.lies) continue;
      const u = Math.min(s, b.land), z = up + b.vz * u - (fall / 2) * u * u;
      g.fillStyle(b.c, s > b.land ? 1 - (s - b.land) / b.lies : 1).fillRect(Math.round(l.x * Z + b.vx * u), Math.round(l.y * Z + b.vy * u - z), b.w, 1);
    }
  });
}

/** A blow that did not break it: it shudders, its flame starting; cracks and a spray of glass. */
export function hit(scene: Scene, l: Lantern, angle: number) {
  const img = l.img!.setFrame(`l${Math.max(1, Math.ceil(l.hp))}`).setTint(0x40301a).setTintMode(Phaser.TintModes.ADD);
  scene.time.delayedCall(60, () => img.active && img.clearTint());
  scene.tweens.add({ targets: img, x: { from: l.x + 1.5 * Math.sign(Math.cos(angle) || 1), to: l.x }, duration: 220, ease: 'Elastic.easeOut' });
  l.stutterUntil = scene.time.now + 160;
  scene.cameras.main.shake(60, new Phaser.Math.Vector2(1.5 / T.width, 1.5 / T.height));
  shards(scene, l, angle, 12, 0.6);
}

/** It shatters: the light flares once and gutters out, glass flies, its head lies by the snapped foot, smoking. */
export function shatter(scene: Scene, l: Lantern, angle: number) {
  l.timer.remove();
  l.img?.destroy();
  l.zone?.destroy();
  image(scene, l.x, l.y, 'stub');
  scene.cameras.main.shake(120, new Phaser.Math.Vector2(3 / T.width, 3 / T.height));
  shards(scene, l, angle, 44, 1);
  const out = [1.7, 1.2, 0.35, 0.7, 0.25, 0.4, 0.12, 0];
  scene.tweens.addCounter({ from: 0, to: out.length - 1, duration: 320, onUpdate: (tw) => { l.pool.k = out[Math.floor(tw.getValue() ?? 0)]; },
    onComplete: () => Phaser.Utils.Array.Remove(pools(scene), l.pool) });
  const puffs = Array.from({ length: 28 }, (_, i) => puff({ x: l.x * ZOOM + 24, y: l.y * ZOOM - 14 }, i * 55));
  animate(scene, l.y, 2500, (g, t) => puffs.forEach((p) => smoke(g, p, t)));
}

// ---------- the hero burning ----------

// A puff of smoke let go at `at` ms from (x, y) (fine px), `life` ms long: thin, but let go in a row they run together
// into a wisp, rising, swaying, swelling and fraying out.
type Puff = P & { at: number; life: number };
const puff = ({ x, y }: P, at: number): Puff => ({ x, y, at, life: rnd(700, 1000) });
function smoke(g: G, p: Puff, now: number) {
  const k = (now - p.at) / p.life;
  if (k < 0 || k >= 1) return;
  const r = 1.2 + 2.2 * k, x = Math.round(p.x + Math.sin(p.at / 260 + p.x + k * 2.5) * 6 * k), y = Math.round(p.y - 0.055 * (now - p.at));
  g.fillStyle(SMOKE, 0.6 * (1 - k * k));
  for (let dy = -3; dy <= 3; dy++) { const w = r * r - dy * dy; if (w > 0) g.fillRect(x - Math.round(Math.sqrt(w)), y + dy, 2 * Math.round(Math.sqrt(w)) + 1, 1); }
}

// Where each of his frames can burn (sheet px), read back once: `up`, how late the fire reaches it (0 the hem, 1 the top
// of his head; sooner at the edges, unevenly, as cloth takes); `keep`, how long it goes on glowing after; `edge`, on his outline.
type Cloth = { x: number; y: number; up: number; keep: number; edge: boolean }[];
const cloths = new Map<string, Cloth>();
let canvas: CanvasRenderingContext2D | undefined;
const wave = (x: number, y: number) => 0.5 + 0.25 * (Math.sin(x * 0.42 + 1.9 * Math.sin(y * 0.19)) + Math.sin(y * 0.37 - 0.23 * x + 2.3 * Math.sin(x * 0.17 + 1))); // blotches a few px wide, 0-1
function clothOf(s: Phaser.GameObjects.Sprite): Cloth {
  const f = s.frame, w = f.cutWidth, h = f.cutHeight, had = cloths.get(f.name);
  if (had) return had;
  canvas ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  canvas.canvas.width = w; // (clears it)
  canvas.canvas.height = h;
  canvas.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, w, h, 0, 0, w, h);
  const d = canvas.getImageData(0, 0, w, h).data, on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[4 * (y * w + x) + 3] > 127;
  const [lx, ly] = (f.customData as { lamp?: [number, number] }).lamp ?? [-99, -99], r: Cloth = [];
  let top = h, foot = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y) || Math.hypot(x - lx, y - ly) < 9) continue; // (not his lantern)
    [top, foot] = [Math.min(top, y), y];
    const edge = !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1)), n = wave(x, y);
    if (edge || Math.abs(n - 0.5) < 0.05) r.push({ x, y, up: 0, keep: edge ? 0.15 + 0.6 * n : 0.45, edge }); // inside, only the cracks between them
  }
  for (const p of r) p.up = 0.8 * ((foot - p.y) / (foot - top)) + 0.3 * wave(p.x + 40, p.y * 1.3) - (p.edge ? 0.1 : 0);
  cloths.set(f.name, r);
  return r;
}
/** Where that frame stands (fine px): a sheet px to the world's. */
function placed(s: Phaser.GameObjects.Sprite) {
  const tl = s.getTopLeft(), x0 = Math.round(tl.x! * ZOOM), y0 = Math.round(tl.y! * ZOOM), w = s.frame.width;
  return (p: P) => ({ x: x0 + (s.flipX ? w - 1 - p.x : p.x), y: y0 + p.y });
}

/** The burn lands: tongues of fire run up his outline, embers and a gout of smoke go up. */
export function sizzle(scene: Scene, hero: Phaser.GameObjects.Sprite) {
  const outline = () => clothOf(hero).filter((p) => p.edge && p.up > 0.12), rim = outline(), at = placed(hero);
  if (!rim.length) return;
  const some = () => Phaser.Utils.Array.GetRandom(rim), now = scene.time.now;
  const tongues = Array.from({ length: 24 }, some).map((p) => ({ p, h: rnd(7, 17) * (1.2 - 0.6 * p.up), w: rnd(2, 4.4), at: rnd(0, 160), life: rnd(190, 360), ph: rnd(0, 6) }));
  const puffs = [some(), some(), some()].flatMap((p) => Array.from({ length: 9 }, (_, i) => puff(at(p), 60 + i * 40)));
  const embers = Array.from({ length: 12 }, () => ember(at(some()), rnd(0, 250)));
  animate(scene, hero.depth - 0.1, 1450, (g, t) => puffs.forEach((p) => smoke(g, p, t)));
  let pose = hero.frame.name;
  animate(scene, hero.depth + 0.6, 1150, (g, t) => {
    const q = placed(hero);
    if (hero.frame.name !== pose) { // he moved (the blow's recoil): each tongue keeps to his outline
      pose = hero.frame.name;
      const now = outline(), d = (a: P, b: P) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
      if (now.length) for (const f of tongues) f.p = now.reduce((a, b) => (d(b, f.p) < d(a, f.p) ? b : a));
    }
    for (const f of tongues) {
      const k = (t - f.at) / f.life;
      if (k < 0 || k >= 1) continue;
      const h = f.h * Math.sin(Math.PI * Math.sqrt(k)), o = q(f.p);
      for (let j = 0; j < h; j++) {
        const u = j / h, w = Math.max(1, Math.round(f.w * (1 - u) ** 0.7 * (1 - 0.5 * k)));
        g.fillStyle(FIRE[Math.max(1, Math.round(4.6 - 3.4 * u - 1.4 * k))]).fillRect(Math.round(o.x + Math.sin((now + t) / 45 + f.ph + j * 0.45) * j * 0.16 - w / 2), o.y - j, w, 1);
      }
    }
    for (const e of embers) spark(g, e, t);
  });
}

type Ember = P & { at: number; life: number; up: number; dx: number; ph: number };
const ember = ({ x, y }: P, at: number): Ember => ({ x, y, at, life: rnd(450, 900), up: rnd(24, 60), dx: rnd(-9, 9), ph: rnd(0, 6) });
function spark(g: G, e: Ember, now: number) {
  const k = (now - e.at) / e.life;
  if (k < 0 || k >= 1) return;
  g.fillStyle(FIRE[Math.max(0, Math.round(4.4 - 4 * k))]).fillRect(Math.round(e.x + e.dx * k + Math.sin(now / 110 + e.ph) * 2), Math.round(e.y - e.up * k), 1, k < 0.35 ? 2 : 1);
}

type Burn = { ms: number; grace: number; every: number; front: number; puffAt: number; wisps: { p?: P; until: number }[]; puffs: Puff[]; embers: Ember[] };
const burns = new WeakMap<Scene, Burn>();
/**
 * Holy light on the hero, `ms` into it (0: in the shade), free for `graceMs`, then burning every `everyMs`. He is the
 * gauge: his coat smoulders from the hem up, the line of fire on his outline reaching his head as the grace runs out;
 * smoke and embers rise off what has caught, thicker and thicker. Then all of him glows, whiter up to each burn.
 */
export function exposure(scene: Scene, hero: Phaser.GameObjects.Sprite, ms: number, graceMs: number, everyMs: number) {
  const b = burns.get(scene);
  if (b) return void Object.assign(b, { ms, grace: graceMs, every: everyMs });
  if (ms <= 0) return;
  const s: Burn = { ms, grace: graceMs, every: everyMs, front: 0, puffAt: 0, wisps: [], puffs: [], embers: [] };
  burns.set(scene, s);
  const [back, g] = [0, 1].map(() => scene.add.graphics().setScale(1 / ZOOM).setBlendMode(prelit(scene))); // the smoke behind him, the fire on him
  const draw = (_: number, delta: number) => smoulder(scene, back, g, hero, s, delta);
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, draw); // once physics has moved him
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { scene.events.off(Phaser.Scenes.Events.POST_UPDATE, draw); burns.delete(scene); });
}

function smoulder(scene: Scene, back: G, g: G, hero: Phaser.GameObjects.Sprite, s: Burn, delta: number) {
  if (scene.time.paused) return;
  back.clear();
  g.clear();
  const now = scene.time.now, k = Math.min(1, s.ms / s.grace), burning = s.ms >= s.grace;
  s.front = s.ms > 0 ? k : Math.max(0, s.front - delta / 250); // out of the light, it dies at once
  if (!s.front && !s.puffs.length && !s.embers.length) return;
  back.setDepth(hero.depth - 0.1);
  g.setDepth(hero.depth + 0.5);
  const at = placed(hero), cloth = hero.visible && hero.alpha > 0 ? clothOf(hero) : [], heat = burning ? (((s.ms - s.grace) % s.every) / s.every) ** 2 : 0;
  // What has caught smokes and throws embers: more of it, and faster, as the fire climbs.
  if (s.ms > 0 && cloth.length) {
    const from = () => { for (let i = 0; i < 20; i++) { const p = Phaser.Utils.Array.GetRandom(cloth); if (p.edge && p.up <= k && p.up > k - 0.4) return p; } };
    if (Math.random() < (delta / 1000) * (3 + 20 * k * k)) { const p = from(); if (p) s.embers.push(ember(at(p), now)); }
    if (now - s.puffAt > 38) { // one wisp, then two, three, four
      s.puffAt = now;
      for (let i = 0; i < 1 + 3 * k; i++) {
        const w = (s.wisps[i] ??= { p: undefined, until: 0 });
        if (now > w.until) [w.p, w.until] = [from(), now + rnd(350, 900)];
        if (w.p) s.puffs.push(puff(at(w.p), now));
      }
    }
  }
  s.puffs = s.puffs.filter((p) => now - p.at < p.life);
  s.embers = s.embers.filter((e) => now - e.at < e.life);
  for (const p of s.puffs) smoke(back, p, now);
  for (const p of cloth) {
    const past = 1.02 * s.front - p.up; // how long ago the fire reached here
    if (past < 0) continue;
    // The line of fire, then embers dying as each patch burns out; all of it stirred up again before each burn.
    const glow = (p.edge ? 4.2 : 3) - (past / p.keep) * 5 * (1 - 0.8 * heat) + 0.9 * heat + 0.45 * Math.sin(now / 110 + p.x * 0.3 + p.y * 0.17);
    if (glow < 0) continue;
    const q = at(p);
    g.fillStyle(FIRE[Phaser.Math.Clamp(Math.round(glow), 0, 5)], hero.alpha).fillRect(q.x, q.y, 1, 1);
  }
  for (const e of s.embers) spark(g, e, now);
}
