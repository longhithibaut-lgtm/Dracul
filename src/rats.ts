import Phaser from 'phaser';
import { prelit } from './dark.ts';
import { blot } from './enemy.ts';
import { shade, viewOf } from './foes.ts';
import { FLOOR } from './foes.data.ts';
import { FW, FH, SOLE, RUN, VIEWS, FRAMES } from './rat.data.ts';
import sheet from './rat.png';

// How the Rat house shows: the rats of every gift, the hero turned into la Nuée, and la Peste (on enemies, on shards,
// leaping with Contagion). Gameplay decides what happens; this file only draws it.

type Scene = Phaser.Scene;
type Sprite = Phaser.Physics.Arcade.Sprite;

// Vesna's silver greys over the vampires' blood and night (docs/art.md); plague green-greys.
const SILVER = 0xd4cdd2, GREY = 0x948a91, DARK = 0x574e57;
const VOID = 0x0b0710;
const BLOOD = [0x5c0a1c, 0xa3122f, 0xe0284a];
const PLAGUE = [0xc2cc8f, 0x86935e, 0x4f5a3a];

/** Calls draw(seconds) every frame until the returned function is called (or the scene shuts down), which also
 *  destroys `objs`. */
export function loop(scene: Scene, draw: (t: number) => void, objs: Phaser.GameObjects.GameObject[]) {
  const born = scene.time.now, step = () => draw((scene.time.now - born) / 1000);
  const stop = () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, step);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, stop);
    objs.forEach((o) => o.destroy());
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, step);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
  step();
  return stop;
}

/** Pixels (`size` square) flung from (x, y): they rise or fly out, then fade. */
export function motes(scene: Scene, x: number, y: number, n: number, colors: readonly number[], depth: number, spread: number, rise: number, size = 1) {
  for (let i = 0; i < n; i++) {
    const p = scene.add.rectangle(x, y, size, size, colors[i % colors.length]).setDepth(depth);
    scene.tweens.add({ targets: p, x: x + Phaser.Math.Between(-spread, spread), y: y - Phaser.Math.Between(rise / 2, rise) + Phaser.Math.Between(-spread, spread) / 2,
      alpha: 0, duration: Phaser.Math.Between(400, 800), ease: 'Quad.easeOut', onComplete: () => p.destroy() });
  }
}

// ---------- the rats ----------

export function preload(scene: Scene) {
  if (!scene.textures.exists('rat')) scene.load.image('rat', sheet);
}

/** A rat at floor point (x, y): its sheet rendered offline already lit (tools/art/rat.gen.mjs), drawn at half scale like
 *  the foes, in the pool of shade they stand in (`shaded`; without: drawn unlit, over the lit world). */
export function rat(scene: Scene, x: number, y: number, shaded = true) {
  const tex = scene.textures.get('rat');
  if (!tex.has('side-run0')) VIEWS.forEach((v, j) => FRAMES.forEach((f, i) => tex.add(`${v}-${f}`, 0, i * FW, j * FH, FW, FH)));
  const s = scene.add.sprite(x, y, 'rat', 'side-idle0').setOrigin(0.5, SOLE / FH).setScale(0.5);
  if (!shaded) return s;
  s.setBlendMode(prelit(scene));
  const sh = scene.add.image(x, y, shade(scene, 22)).setScale(0.5), follow = () => sh.setPosition(s.x, s.y).setDepth(s.depth - 0.5);
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, follow);
  s.once(Phaser.GameObjects.Events.DESTROY, () => { scene.events.off(Phaser.Scenes.Events.POST_UPDATE, follow); sh.destroy(); });
  return s;
}

type Rat = Phaser.GameObjects.Sprite;
const STRIDE = 15; // room px of floor a gallop covers
/** Shows `pose`, turned toward `angle`: it swings round over a few frames and keeps its view till well past the next
 *  one's edge, so a path of small steps does not flicker it. Sorted like the characters (11 px above its feet). */
function show(r: Rat, angle: number, pose: string) {
  const { ShortestBetween, Wrap } = Phaser.Math.Angle, deg = Phaser.Math.RadToDeg, was: number = r.getData('dir') ?? angle;
  const dir = Wrap(was + Phaser.Math.DegToRad(ShortestBetween(deg(was), deg(angle))) * (1 - Math.exp(-r.scene.game.loop.delta / 60)));
  let eye: number = r.getData('view') ?? dir;
  if (Math.abs(Wrap(dir - eye)) > 0.55) eye = Math.round(dir / (Math.PI / 4)) * (Math.PI / 4);
  const [view, flip] = viewOf(eye);
  r.setData({ dir, view: eye }).setFrame(`${view}-${pose}`).setFlipX(flip ?? false).setDepth(r.y - 11);
}

/** The rat runs along `angle`, its gallop turned by the floor it covers, one frame a call at most; `now` 0: it stands. */
export function scurry(r: Rat, angle: number, now: number) {
  if (!now) return show(r, angle, `idle${Math.floor(r.scene.time.now / 260) % 4}`);
  const [x, y]: [number, number] = r.getData('at') ?? [r.x, r.y], k = (r.getData('stride') ?? 0) + Math.min(1, (Math.hypot(r.x - x, (r.y - y) / FLOOR) / STRIDE) * RUN);
  r.setData({ at: [r.x, r.y], stride: k % RUN, still: 0 });
  show(r, angle, `run${Math.floor(k) % RUN}`);
}

const SNIFF = [0, 1, 0, 1, 2, 2, 1, 0, 3, 3, 1]; // sitting up: which frame, 170 ms each
/** Stopped: it looks back over its shoulder at what is along `look` (none: straight ahead), then turns to it, and now and
 *  then sits up to sniff the air; `up`: up at once, and stays so. */
export function wait(r: Rat, now: number, look?: number, up = false) {
  if (!r.getData('still')) r.setData({ still: now, at: undefined });
  const t = now - r.getData('still'), dir: number = r.getData('dir') ?? 0, off = look === undefined ? 0 : Phaser.Math.Angle.Wrap(look - dir);
  if (!up && t < 700 && Math.abs(off) > 1) return show(r, dir, off < 0 !== r.flipX ? 'backl' : 'backr'); // (mirrored, its left is its right)
  // Turned to it, but never square to us or away: end on, so small a body is a blot; its silhouette reads from three quarters.
  const a = look === undefined ? dir : Math.abs(Math.cos(look)) > 0.4 ? look : Math.atan2(Math.sign(Math.sin(look)), Math.cos(look) < 0 ? -1 : 1);
  const s = up ? t : ((t - 700) % 4600) - 900; // ms since it began to sit up
  show(r, a, s < 0 || (s > 2600 && !up) ? `idle${Math.floor(now / 260) % 4}` : s < 100 || (s > 2500 && !up) ? 'rise' : `sit${SNIFF[Math.floor(s / 170) % SNIFF.length]}`);
}

/** It gnaws at what lies along `angle`, in bursts, its head up between them. */
export function gnaw(r: Rat, angle: number, now: number) {
  r.setData('dir', angle);
  show(r, angle, now % 900 < 640 ? `gnaw${Math.floor(now / 80) % 2}` : 'idle2');
}

/** The rat is gone: a puff of grey. */
export function vanish(scene: Scene, r: Phaser.GameObjects.Sprite) {
  motes(scene, r.x, r.y - 2, 5, [GREY, SILVER, DARK], r.y, 4, 5);
  r.destroy();
}

// ---------- la Peste ----------

/** Éclats pestilents: a shard in flight (its floor point; drawn 11 px above it, see Fx.shard) sheds wisps of plague,
 *  over it, until it is spent. */
export function plagueShard(scene: Scene, b: Phaser.GameObjects.Zone) {
  b.once(Phaser.GameObjects.Events.DESTROY, loop(scene, () =>
    motes(scene, b.x, b.y - 11, 1, [Math.random() < 0.6 ? PLAGUE[0] : PLAGUE[1]], b.y + 4, 3, 8, 2), []));
}

/** Contagion: a clot of plague leaps in an arc from floor point (x, y), where a sick enemy died, onto `e`, and bursts. */
export function leap(scene: Scene, x: number, y: number, e: Sprite) {
  const blob = scene.add.rectangle(x - 1, y - 7, 3, 3, PLAGUE[0]).setOrigin(0).setDepth(9_000); // over the characters
  scene.tweens.addCounter({ from: 0, to: 1, duration: 320, onUpdate: (tw) => {
    const k = tw.getValue() ?? 0;
    blob.setPosition(Math.round(x + (e.x - x) * k) - 1, Math.round(y + (e.y - y) * k - 6 - Math.sin(k * Math.PI) * 16) - 1);
    motes(scene, blob.x + 1, blob.y + 1, 1, [Math.random() < 0.5 ? PLAGUE[0] : PLAGUE[1]], blob.depth - 1, 2, 4, 2);
  }, onComplete: () => {
    blob.destroy();
    motes(scene, e.x, e.y - 6, 8, PLAGUE, e.y + 1, 6, 8);
  } });
}

/** An infected enemy: a sickly cast that throbs, and wisps of plague rising off it. Called every frame while it lasts. */
export function plagued(scene: Scene, e: Sprite, now: number) {
  e.setTint(Math.floor(now / 220) % 2 ? PLAGUE[0] : PLAGUE[1]);
  if (now < (e.getData('miasmaAt') ?? 0)) return;
  e.setData('miasmaAt', now + 90);
  motes(scene, e.x + Phaser.Math.Between(-5, 5), e.y + Phaser.Math.Between(-14, -4), 1, [Math.random() < 0.7 ? PLAGUE[0] : PLAGUE[1]], e.y + 1, 3, 14, 2);
}

/** The plague strikes: its cast lifts in a burst of sick green. */
export function plague(scene: Scene, e: Sprite) {
  e.clearTint();
  motes(scene, e.x, e.y - 2, 14, PLAGUE, e.y + 1, 12, 14);
}

// ---------- la Nuée: the hero become a swarm ----------

export type Swarm = { move(x: number, y: number, now: number): void; end(): void };
const SWARM = 8_900; // over the lit world, under the effects (dark.ts)

/** La Nuée: the hero, at floor point (x, y), bursts into `n` rats that mill round where he goes (move(), every frame),
 *  `radius` across at most, over a stepped pool of shadow that makes them one mass, shedding grey dust; end() puffs
 *  them back into one body. Drawn unlit over the room, like the effects (dark.ts), so his own lantern does not bleach
 *  them. */
export function swarm(scene: Scene, x: number, y: number, n: number, radius: number): Swarm {
  motes(scene, x, y - 8, 24, [GREY, SILVER, DARK, BLOOD[1]], y + 1, 14, 16);
  // Each rat runs its own loop round the pack's middle, at its own distance and pace, half of them the other way.
  const pack = Array.from({ length: n }, (_, i) => ({ s: rat(scene, x, y, false), a: (i / n) * 2 * Math.PI, r: 4 + ((i * 7) % (radius + 3)), w: (i % 2 ? 1 : -1) * (3 + (i % 4)) }));
  const shade = scene.add.graphics().setDepth(SWARM - 1);
  let dustAt = 0, at = { x, y };
  return {
    move(x, y, now) {
      at = { x, y };
      shade.clear();
      for (const [k, a] of [[1.4, 0.35], [1, 0.45]]) {
        shade.fillStyle(VOID, a);
        blot(x, y + 2, radius * k, radius * k * 0.6, (bx, by, w) => shade.fillRect(bx, by, w, 1));
      }
      for (const p of pack) {
        const a = p.a + (now / 1000) * p.w, nx = x + Math.cos(a) * p.r, ny = y + Math.sin(a) * p.r * 0.7;
        const heading = Math.atan2(ny - p.s.y, nx - p.s.x);
        p.s.setPosition(nx, ny);
        scurry(p.s, heading, now);
        p.s.setDepth(SWARM + ny / 1000);
      }
      if (now < dustAt) return;
      dustAt = now + 60;
      motes(scene, x + Phaser.Math.Between(-radius, radius), y + Phaser.Math.Between(-4, 4), 1, [GREY, DARK], y + 1, 3, 6);
    },
    end() {
      shade.destroy();
      pack.forEach((p) => vanish(scene, p.s));
      motes(scene, at.x, at.y - 8, 18, [GREY, SILVER, DARK], at.y + 1, 10, 14);
    },
  };
}

/** The swarm bites an enemy at floor point (x, y): a spray of blood. */
export function gnawed(scene: Scene, x: number, y: number) {
  motes(scene, x, y - 6, 6, BLOOD, y + 1, 6, 8);
}
