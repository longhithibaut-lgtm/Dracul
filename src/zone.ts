import Phaser from 'phaser';
import type { Room } from './room.ts';
import { lightMap, type Look, type Quads } from './dark.ts';
import { T } from './tuning.ts';
import { runMask } from './logic.ts';
import * as Lantern from './lantern.ts';
import { WORLD, ZONES, around, gateOpen, quadOf, type ZoneData, type ZoneId } from './world.ts';

// The open zones (docs/extraction.md §4): la nécropole round the refuge, les catacombes under it. Each is baked offline by
// tools/art/zone.gen.mjs in chunks of one screen (src/<zone>/c<i>-<j>-*.webp), loaded round the camera as it goes and
// dropped behind it, so the GPU never holds a whole zone; its collisions, doors, gates, spawns are data
// (src/<zone>.data.ts). Lit by dark.ts like the crypts, chunk by chunk (quads()).
const URLS = import.meta.glob(['./necropolis/*.webp', './catacombs/*.webp'], { eager: true, import: 'default', query: '?url' }) as Record<string, string>;
const KEY: Record<ZoneId, string> = { necropolis: 'nec', catacombs: 'cat' };
type P = { x: number; y: number };

/** The crypts' look (room.ts CRYPT): their moonlit dark, the braziers guttering; the light is the chunks'. Its baked
 *  light warms what is drawn already lit only a little (`warm`: the Dawn is in it, the men would go flat beige by it). */
const LOOK: Look = { light: 'necropolis', texel: 2, torches: ZONES.necropolis.TORCHES, flicker: true, amb: '#000000', night: 0.2,
  lamp: [5, 40, 180], ys: 1 / 0.616, post: [3.3, 0.42, 0.18, 0.02], vig: [1.15, 0.4, 0.02, 0.004], pal: ZONES.necropolis.PALETTE, wY: 1.6, warm: 0.3,
  // the night under the vault cold (moonlit shadows, the fires warm against them), dust in the shafts
  dust: 0.35, grade: [[0.006, 0.012, 0.012], [0.01, 0.006, -0.01]] };
/** Each zone's look: the catacombs', the necropolis' own flames and palette: warm bone and fire underground. */
export const LOOKS: Record<ZoneId, Look> = { necropolis: LOOK, catacombs: { ...LOOK, light: 'catacombs', torches: ZONES.catacombs.TORCHES, pal: ZONES.catacombs.PALETTE,
  grade: [[0.018, 0.009, -0.005], [0.026, 0.014, -0.016]] } };

/** A chunk's images: its albedo, light (two bands), the light's geometry band, its sprites. */
const files = (z: ZoneId, i: number, j: number) => (['a', 'l', 'g', 'o'] as const).map((k) => [`${KEY[z]}-${i}-${j}-${k}`, URLS[`./${z}/c${i}-${j}-${k}.webp`]] as const);
/** What zone `z` needs loaded before it shows: the chunks round where the hero comes in (`p`), the gates. */
export function preload(scene: Phaser.Scene, z: ZoneId, p: P) {
  const { SW, SH } = ZONES[z];
  for (const [i, j] of around(z, p.x - SW / 2, p.y - SH / 2, SW, SH, SW / 3)) for (const [k, u] of files(z, i, j)) if (!scene.textures.exists(k)) scene.load.image(k, u);
  if (!scene.textures.exists(`${KEY[z]}-gates`)) scene.load.image(`${KEY[z]}-gates`, URLS[`./${z}/gates.webp`]);
}

/** The chunks shown: loaded as the camera comes near (`near` px round the view), dropped once `far` behind it. */
export class Chunks {
  shown = new Map<number, Phaser.GameObjects.Image[]>();
  private lights = new Map<number, (x: number, y: number) => number>(); // each shown chunk's baked light, read back (dark.ts lightMap())
  private asked = new Set<number>();
  private scene: Phaser.Scene;
  private z: ZoneId;
  private D: ZoneData;
  private near: number;
  private far: number;
  constructor(scene: Phaser.Scene, z: ZoneId, near = 160, far = 420) {
    this.scene = scene;
    this.z = z;
    this.D = ZONES[z];
    this.near = near;
    this.far = far;
    if (!scene.textures.exists('zone-black')) scene.textures.createCanvas('zone-black', 1, 1)!.refresh(); // no light yet
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { for (const n of [...this.shown.keys()]) this.drop(n); });
  }
  private at = (i: number, j: number) => j * this.D.COLS + i;
  private key = (i: number, j: number) => `${KEY[this.z]}-${i}-${j}`;

  /** Each frame: asks for the chunks near the view `v`, shows those loaded, drops those far behind. */
  stream(v: Phaser.Geom.Rectangle) {
    const s = this.scene, keep = new Set(around(this.z, v.x, v.y, v.width, v.height, this.far).map(([i, j]) => this.at(i, j)));
    let asked = false;
    for (const [i, j] of around(this.z, v.x, v.y, v.width, v.height, this.near)) {
      const n = this.at(i, j), fs = files(this.z, i, j);
      if (this.shown.has(n)) continue;
      if (fs.every(([k]) => s.textures.exists(k))) this.show(i, j);
      else if (!this.asked.has(n)) {
        this.asked.add(n);
        for (const [k, u] of fs) if (!s.textures.exists(k)) s.load.image(k, u);
        asked = true;
      }
    }
    if (asked && !s.load.isLoading()) s.load.start();
    for (const n of [...this.shown.keys()]) if (!keep.has(n)) this.drop(n);
  }

  /** The light of the 2 x 2 chunks under the view (dark.ts), black where one is not shown yet. */
  quads: Quads = (v) => {
    const { i, j } = quadOf(this.z, v.x, v.y), { SW, SH } = this.D;
    return { quad: [i * SW, j * SH, SW, SH], keys: [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].map(([a, b]) => (this.shown.has(this.at(a, b)) ? `${this.key(a, b)}-L` : 'zone-black')) };
  };

  /** The baked light at floor point (x, y), 0 where its chunk is not shown. */
  light(x: number, y: number) {
    const { SW, SH } = this.D, i = Math.floor(x / SW), j = Math.floor(y / SH);
    return this.lights.get(this.at(i, j))?.(x - i * SW, y - j * SH) ?? 0;
  }

  private show(i: number, j: number) {
    const s = this.scene, k = this.key(i, j), n = this.at(i, j), { SW, SH } = this.D, CW = 2 * SW, CH = 2 * SH;
    // its light: the two images in one texture, the three bands dark.ts reads
    const c = s.textures.createCanvas(`${k}-L`, CW, 3 * CH)!;
    c.context.drawImage(s.textures.get(`${k}-l`).getSourceImage() as CanvasImageSource, 0, 0);
    c.context.drawImage(s.textures.get(`${k}-g`).getSourceImage() as CanvasImageSource, 0, 2 * CH);
    c.refresh();
    this.lights.set(n, lightMap(c.canvas, SW, SH, 2));
    s.textures.remove(`${k}-l`);
    s.textures.remove(`${k}-g`);
    const imgs = [s.add.image(i * SW, j * SH, `${k}-a`).setOrigin(0).setScale(0.5).setDepth(-1000)], tex = s.textures.get(`${k}-o`);
    this.D.OVER[n].forEach(([ax, ay, w, h, x, y, depth], f) => {
      tex.add(String(f), 0, ax, ay, w, h);
      imgs.push(s.add.image(x / 2, y / 2, `${k}-o`, String(f)).setOrigin(0).setScale(0.5).setDepth(depth));
    });
    this.shown.set(n, imgs);
    this.asked.delete(n);
  }

  private drop(n: number) {
    const k = this.key(n % this.D.COLS, Math.floor(n / this.D.COLS));
    for (const im of this.shown.get(n)!) im.destroy();
    this.shown.delete(n);
    this.lights.delete(n);
    for (const t of ['a', 'o', 'L']) this.scene.textures.remove(`${k}-${t}`);
  }
}

/** A shortcut (docs/extraction.md: la grille, la porte scellée, la grille du caveau): shut over its opening until raised
 *  from its side, then open for good (save.ts); or an arena's gate, open until a fight shuts it. `k`: its index. */
export type Gate = ZoneData['GATES'][number] & { k: number; open: boolean; img: Phaser.GameObjects.Image; body?: Phaser.GameObjects.Zone };
function gates(scene: Phaser.Scene, z: ZoneId, obstacles: Phaser.Physics.Arcade.StaticGroup, opened: readonly string[]): Gate[] {
  const tex = scene.textures.get(`${KEY[z]}-gates`);
  return ZONES[z].GATES.map((g, k) => {
    g.frames.forEach(([ax, ay], n) => tex.has(`g${k}-${n}`) || tex.add(`g${k}-${n}`, 0, ax, ay, g.w, g.h));
    const open = gateOpen(g, opened), [x, y, w, h] = g.box;
    const img = scene.add.image(g.at[0] / 2, g.at[1] / 2, `${KEY[z]}-gates`, `g${k}-0`).setOrigin(0).setScale(0.5).setDepth(g.depth).setVisible(!open); // open: the bake shows it
    const body = open ? undefined : scene.add.zone(x + w / 2, y + h / 2, w, h);
    if (body) obstacles.add(body);
    return { ...g, k, open, img, body };
  });
}
/** Winches gate `g` up over `ms` (its frames), and lets walkers through. */
export function raise(scene: Phaser.Scene, g: Gate, obstacles: Phaser.Physics.Arcade.StaticGroup, ms: number) {
  const n = g.frames.length - 1;
  g.open = true;
  scene.tweens.addCounter({ from: 0, to: n, duration: ms, ease: 'Sine.easeInOut', onUpdate: (tw) => g.img.setFrame(`g${g.k}-${Math.round(tw.getValue() ?? 0)}`),
    onComplete: () => g.img.setVisible(false) }); // raised, the bake shows the way open (and he may walk under it)
  if (g.body) obstacles.remove(g.body, true, true);
  g.body = undefined;
}

/** Lets gate `g` down over `ms` (its frames, raised to shut) and stops walkers there: an arena's, behind the hero. */
export function lower(scene: Phaser.Scene, g: Gate, obstacles: Phaser.Physics.Arcade.StaticGroup, ms: number) {
  const n = g.frames.length - 1, [x, y, w, h] = g.box;
  g.open = false;
  g.img.setVisible(true);
  scene.tweens.addCounter({ from: n, to: 0, duration: ms, ease: 'Quad.easeIn', onUpdate: (tw) => g.img.setFrame(`g${g.k}-${Math.round(tw.getValue() ?? 0)}`) });
  g.body = scene.add.zone(x + w / 2, y + h / 2, w, h);
  obstacles.add(g.body);
}

/** What opens once (Vesna's reliquary): its frames over the bake (which shows it shut), the last shown once it is open. */
export type Opening = NonNullable<ZoneData['OPENS']>[number] & { img: Phaser.GameObjects.Image };
function openings(scene: Phaser.Scene, z: ZoneId, opened: readonly string[]): Opening[] {
  const tex = scene.textures.get(`${KEY[z]}-gates`);
  return (ZONES[z].OPENS ?? []).map((o) => {
    o.frames.forEach(([ax, ay], n) => tex.has(`o-${o.id}-${n}`) || tex.add(`o-${o.id}-${n}`, 0, ax, ay, o.w, o.h));
    const img = scene.add.image(o.at[0] / 2, o.at[1] / 2, `${KEY[z]}-gates`, `o-${o.id}-${o.frames.length - 1}`).setOrigin(0).setScale(0.5).setDepth(o.depth).setVisible(opened.includes(o.id));
    return { ...o, img };
  });
}
/** Plays opening `o` over `ms`. */
export function open(scene: Phaser.Scene, o: Opening, ms: number) {
  o.img.setVisible(true);
  scene.tweens.addCounter({ from: 0, to: o.frames.length - 1, duration: ms, ease: 'Sine.easeInOut', onUpdate: (tw) => o.img.setFrame(`o-${o.id}-${Math.round(tw.getValue() ?? 0)}`) });
}

/** Zone `z`'s doors: its forward exits (in the order of WORLD[z].ahead), its ways up (WORLD[z].up). */
export const exits = (z: ZoneId) => WORLD[z].doors!.map((k) => ZONES[z].DOORS[k]);
export const ups = (z: ZoneId) => WORLD[z].up!.map((k) => ZONES[z].DOORS[k]);

/** Builds zone `z`: its collisions, its gates (`opened`: raised for good), what opens once (`done`: opened), the chunks round the camera. */
/** What is left of those above, coming down in the Dawn's breach (tools/art/rooms/necropolis.mjs SUNHOLES): black flakes against the light, a pale one here and there,
 *  drawn in the lit world, so the light alone shows them; each settles a while on the floor, then goes. */
function ash(scene: Phaser.Scene, cx: number, cy: number, rx: number, ry: number) {
  const g = scene.add.graphics(), rnd = new Phaser.Math.RandomDataGenerator(['ash']), HIGH = 170;
  const flakes = Array.from({ length: 130 }, () => {
    const a = rnd.angle() * Phaser.Math.DEG_TO_RAD, r = Math.sqrt(rnd.frac());
    return { x: cx + Math.cos(a) * r * rx, y: cy + Math.sin(a) * r * ry, at: rnd.frac(), ms: rnd.between(11000, 19000), sway: rnd.between(3, 9), wide: rnd.between(1, 3) / 2, tall: rnd.frac() < 0.4 ? 1 : 0.5, c: rnd.frac() < 0.12 ? 0xcfc4b0 : 0x060504 };
  });
  const draw = (time: number) => {
    g.clear();
    if (Phaser.Math.Distance.BetweenPoints(scene.cameras.main.midPoint, { x: cx, y: cy }) > 480) return;
    for (const f of flakes) {
      const t = (time / f.ms + f.at) % 1, up = Math.max(0, 1 - t / 0.85), z = up * HIGH; // the last of it lying there
      g.fillStyle(f.c, Math.min(1, t * 10, (1 - t) * 14)).fillRect(f.x + Math.sin(t * 17 + f.at * 40) * f.sway * Math.min(1, up * 6), f.y - z, 0.5 + Math.abs(Math.cos(time / 420 + f.at * 60)) * f.wide * Math.min(1, 0.4 + up), f.tall); // tumbling, seen edge-on in turn
    }
  };
  g.setDepth(cy + ry); // over the graves and those who stand in it
  scene.events.on(Phaser.Scenes.Events.UPDATE, draw);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, draw));
}

export function build(scene: Phaser.Scene, z: ZoneId, opened: readonly string[], done: readonly string[] = []): Room {
  const D = ZONES[z], obstacles = scene.physics.add.staticGroup(), pits = scene.physics.add.staticGroup();
  for (const [x, y, w, h] of D.BOXES) obstacles.add(scene.add.zone(x + w / 2, y + h / 2, w, h));
  for (const [x, y, w, h] of D.PITS) pits.add(scene.add.zone(x + w / 2, y + h / 2, w, h));
  const lit = runMask(D.HOLY, D.W, D.H), r = ups(z)[0], spawns = D.SPAWNS.map(([x, y]) => ({ x, y })), chunks = new Chunks(scene, z);
  const lamps = D.LANTERNS.map(([x, y]) => ({ x, y }));
  if (z === 'necropolis') ash(scene, 2620, 360, 120, 80);
  for (const l of lamps) Lantern.still(scene, l.x, l.y); // their pools burn like a planted lantern's (RoomScene)
  return {
    bounds: new Phaser.Geom.Rectangle(0, 0, D.W, D.H),
    obstacles,
    pits,
    heroStart: { x: r.x, y: r.y + 20 },
    spawns,
    spots: spawns,
    medallion: { x: r.x, y: r.y + 20 },
    exits: exits(z).map((d) => ({ x: d.x, y: d.y })),
    stairs: { x: r.x, y: r.y },
    holy: (x, y) => { x = Math.floor(x); y = Math.floor(y); return x >= 0 && y >= 0 && x < D.W && y < D.H && lit[y * D.W + x] === 1; },
    burn: T.dawn,
    light: (x, y) => chunks.light(x, y),
    width: D.W,
    height: D.H,
    sections: [],
    look: LOOKS[z],
    zone: { id: z, chunks, gates: gates(scene, z, obstacles, opened), lamps, opens: openings(scene, z, done) },
  };
}
