import Phaser from 'phaser';
import * as Save from './save.ts';
import * as Keys from './keys.ts';
import * as Rats from './rats.ts';
import * as Loot from './loot.ts';
import * as Sfx from './sfx.ts';
import * as Enemy from './enemy.ts';
import * as Hero from './hero.ts';
import * as Lantern from './lantern.ts';
import { ZOOM, lightMap, prelit, type Look } from './dark.ts';
import { runMask } from './logic.ts';
import type { Room } from './room.ts';
import * as Dawn from './crypt-dawn.data.ts';
import dawnLight from './crypt-dawn-light.webp';
import dawnStones from './crypt-dawn-stones.webp';
import type { Hud } from './hud.ts';
import type { Pose } from './ronge.ts';
import { ZONES } from './world.ts';
import { after, leaves, place, readMs, CRYPT, LINES, NECROPOLIS, REFUGE, SPOILS, type Beat, type Event } from './prologue.data.ts';
import { PATCHES } from './crypt-seals.data.ts';
import sealsSheet from './crypt-seals.png';
import type { Run } from './RoomScene.ts';

// The prologue (docs/histoire-proposition.md §2), played in the places that exist: the crypt (layout 'hall'), the
// necropolis from the crypt's door to the refuge's stairs, the refuge dark. RoomScene runs the game as ever and asks
// this director at a few hooks (update, a kill, a pickup, the basin, an exit, a death); the script is prologue.data.ts.
// The save begins at its end (Save.data.prologue).

type Sprite = Phaser.Physics.Arcade.Sprite;
type P = { x: number; y: number };
/** What the director may ask of the room. */
export type Ctx = {
  scene: Phaser.Scene; hero: Sprite; hud: Hud; layout: string; look: Look; bounds: Phaser.Geom.Rectangle;
  cut(on: boolean): void; // a scene plays: he stands, the world waits
  place(p: P, kind: 'ghoul' | 'crossbow'): Sprite; // a foe at its post, unaware
  lantern(p: P): void; // an Order's lantern planted, lit
  dashing(): boolean; // in his mist
  hurt(amount: number, from: P): boolean; // RoomScene.damageHero
  steps(to: P): number[]; cellOf(p: P): number; // the walk grid (RoomScene.stepsTo, cellOf)
};

/** The run that starts the prologue at `beat` (a new game: 'noir'; after a death: prologue.data.ts reform()). */
export const run = (beat: Beat): Run => ({ layout: 'hall', at: beat === 'noir' || beat === 'pieu' ? CRYPT.lie : CRYPT.rise, prologue: beat });

/** « Nouvelle partie »: a new save, the prologue from the black. */
export function startPrologue(game: Phaser.Game) {
  Save.reset();
  for (const s of game.scene.getScenes(true)) if (s.scene.key !== 'room') s.scene.stop();
  game.scene.start('room', run('noir'));
}

/** Played or passed: the save's real start, at the refuge's coffin. */
function finish(scene: Phaser.Scene) {
  Save.data.prologue = true;
  Save.store();
  scene.scene.restart({} satisfies Run);
}

/** The crypt `room` with the Dawn fallen in through its vault (tools/art/crypt-dawn.gen.mjs): its baked light, the lower
 *  rows changed, the stones that fell with it, the two braziers beside it out. The crypt's own images are left as they are. */
export function dawn(scene: Phaser.Scene, room: Room) {
  const key = 'crypt-dawn', { width: w, height: h } = room, img = (k: string) => scene.textures.get(k).getSourceImage() as HTMLImageElement, y = 2 * Dawn.Y0, H = 2 * h - y;
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, 2 * w, 6 * h)!;
    t.context.drawImage(img('crypt-light'), 0, 0);
    for (const b of [0, 1]) t.context.drawImage(img(`${key}-light`), 0, b * H, 2 * w, H, 0, b * 2 * h + y, 2 * w, H);
    t.refresh();
  }
  scene.add.image(0, Dawn.Y0, `${key}-stones`).setOrigin(0).setScale(0.5).setDepth(-998);
  room.look = { ...room.look, light: key, torches: room.look.torches.filter(([x, fy]) => !(fy > Dawn.Y0 && x > 104 && x < 376)), dust: 0.9 };
  room.light = lightMap(img(key), w, h, 2);
}

/** Nothing threatens him yet: the HUD waits for the ghoul. */
const CALM: readonly Beat[] = ['noir', 'pieu', 'rat'];

export type Director = ReturnType<typeof play>;

/** Black over the world, under the HUD's words (on the HUD's own camera: a camera's fade leaves the room's glows lit). */
function curtain(scene: Phaser.Scene, alpha: number) {
  const r = scene.add.rectangle(0, 0, 8000, 8000, 0x000000).setOrigin(0).setScrollFactor(0).setDepth(-1).setAlpha(alpha);
  const hud = scene.cameras.cameras.find((k) => k !== scene.cameras.main && k.name !== 'dark-over');
  if (hud) r.cameraFilter &= ~hud.id; // (dark.ts keeps what the HUD's camera draws off the world's)
  return r;
}

/** What only the prologue's crypt needs loaded. */
export function preload(scene: Phaser.Scene) {
  for (const [k, u] of [['crypt-seals', sealsSheet], ['crypt-dawn-light', dawnLight], ['crypt-dawn-stones', dawnStones]]) if (!scene.textures.exists(k)) scene.load.image(k, u);
}

// The Order's chalk hand, seven rows a letter, a room texel a dot.
const CHALK: Record<string, string> = {
  S: '.###.|#....|#....|.##..|...#.|...#.|###..', A: '..#..|..#..|.#.#.|.#.#.|.###.|#...#|#...#', N: '#..#|##.#|##.#|#.##|#.##|#..#|#..#', M: '#...#|##.##|##.##|#.#.#|#...#|#...#|#...#',
  I: '#|#|#|#|#|#|#', O: '.##.|#..#|#..#|#..#|#..#|#..#|.##.', P: '###.|#..#|#..#|###.|#...|#...|#...', D: '##..|#.#.|#..#|#..#|#..#|#.#.|##..', E: '####|#...|#...|###.|#...|#...|####',
  C: '.##.|#..#|#...|#...|#...|#..#|.##.', R: '###.|#..#|#..#|###.|#.#.|#.#.|#..#', '.': '.|.|.|.|.|.|#', ' ': '..|..|..|..|..|..|..',
};
/** « SANS MAISON. PAS DE CIRE. » chalked by hand on his sarcophagus' side: the letters uneven, rubbed thin here and there. */
function chalk(scene: Phaser.Scene) {
  const key = 'prologue-chalk';
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 70, 19)!;
  LINES.chalk.forEach((line, j) => {
    let x = j * 3;
    [...line].forEach((l, k) => {
      const rows = CHALK[l].split('|'), y = j * 9 + ((k * 7 + j * 5) % 3 === 0 ? 1 : 0);
      rows.forEach((r, v) => [...r].forEach((c, u) => {
        if (c !== '#') return;
        t.context.fillStyle = `rgba(216,208,188,${(u * 5 + v * 3 + k * 11 + j) % 7 ? 0.85 : 0.4})`;
        t.context.fillRect(x + u, y + v, 1, 1);
      }));
      x += rows[0].length + 1;
    });
  });
  t.refresh();
  return key;
}

/** Plays the prologue from `beat` in the room `c` describes. */
export function play(c: Ctx, beat: Beat) {
  const { scene, hero, hud } = c, said = new Set<string>(), timers: Phaser.Time.TimerEvent[] = [];
  const S = {
    beat, posed: false, ronge: 'beast' as Pose | undefined, shade: 1, // posed: the hero drawn here (lying, rising), not by Hero.show; ronge: his pose (none: as ever); shade: how much of him shows in the dark
    lights: [] as { x: number; y: number; lit: boolean; h: number; I: number }[], // the coffins' candles', for dark.ts
  };
  const at = (ms: number, fn: () => void) => timers.push(scene.time.delayedCall(ms, fn));
  const move = (e: Event) => (S.beat = after(S.beat, e));
  const dist = (a: P, b: P) => Phaser.Math.Distance.BetweenPoints(a, b);
  const feet = () => hero.body!.center;
  /** Lines of the voice one after the other at the top (`mid`: cards in the middle); returns when the last is gone. */
  const voice = (lines: readonly string[], mid = false, from = 0) => {
    let t = from;
    for (const l of lines) { at(t, () => hud.title(l, { ms: readMs(l), mid })); t += readMs(l) + 150; }
    return t;
  };
  const once = (key: string, fn: () => void) => { if (!said.has(key)) { said.add(key); fn(); } };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => timers.forEach((t) => t.remove()));

  // Échap twice: the prologue passed (for those who played it before).
  let escAt = -1e9;
  scene.input.keyboard!.on('keydown-ESC', Keys.once(() => {
    if (scene.time.now - escAt < 2500) return finish(scene);
    escAt = scene.time.now;
    hud.title(LINES.skip, { ms: 2500 });
  }));
  let fDown = () => {}; // what F does now
  scene.input.keyboard!.on('keydown-F', Keys.once((ev: KeyboardEvent) => !ev.repeat && fDown()));

  // ---- the guide rat: it runs on its walk grid to a point, waits for him when he lags, goes on when he comes ----
  type Guide = { s: Phaser.GameObjects.Sprite; way: P[]; then?: () => void; heading: number; alone?: boolean }; // alone: it goes, waiting for no one
  let rat: Guide | undefined;
  const ratAt = (p: P) => { rat?.s.destroy(); rat = { s: Rats.rat(scene, p.x, p.y), way: [], heading: 0 }; Rats.motes(scene, p.x, p.y - 2, 5, [0x948a91, 0xd4cdd2], p.y, 4, 5); };
  const ratTo = (to: P, then?: () => void, alone = false) => {
    if (!rat) return;
    const b = c.bounds, steps = c.steps(to), cols = Math.ceil(b.width / 8), way: P[] = [];
    let k = c.cellOf(rat.s);
    for (let n = 0; n < 2000 && steps[k] > 0 && steps[k] < Infinity; n++) {
      const x = k % cols, next = [k - cols, k + cols, k - 1, k + 1, k - cols - 1, k - cols + 1, k + cols - 1, k + cols + 1]
        .filter((m) => Math.abs((m % cols) - x) <= 1 && steps[m] < steps[k]).sort((m, o) => steps[m] - steps[o])[0];
      if (next === undefined) break;
      way.push({ x: b.x + (next % cols) * 8 + 4, y: b.y + Math.floor(next / cols) * 8 + 4 });
      k = next;
    }
    rat.way = [...way, to];
    [rat.then, rat.alone] = [then, alone];
  };
  const stepRat = (time: number, delta: number) => {
    if (!rat) return;
    const r = rat.s, d = dist(r, feet()), next = rat.way[0];
    const lag = !rat.alone && (d > 80 || (d > 50 && r.getData('waiting'))); // it waits till he comes within 50 px
    r.setData('waiting', lag);
    if (!next || lag) {
      if (!next && rat.then) { const t = rat.then; rat.then = undefined; t(); }
      if (!rat?.s.active) return;
      const look = Phaser.Math.Angle.BetweenPoints(r, feet()); // stopped, it turns to him
      Rats.wait(r, time, look, !!r.getData('high'));
      return void (r.getData('high') && r.setDepth(r.getData('high'))); // up on a lid
    }
    const step = (75 * delta) / 1000, a = Phaser.Math.Angle.BetweenPoints(r, next);
    if (dist(r, next) <= step) { r.setPosition(next.x, next.y); rat.way.shift(); } else r.setPosition(r.x + Math.cos(a) * step, r.y + Math.sin(a) * step);
    Rats.scurry(r, a, time);
    if (r.getData('high')) r.setDepth(r.getData('high'));
  };
  const ratGone = () => { if (rat) Rats.vanish(scene, rat.s); rat = undefined; };

  // ---- the places ----
  let ghoul: Sprite | undefined, guard: Sprite | undefined, guardDead = false, lying: (() => void) | undefined;
  const update: ((time: number, delta: number) => void)[] = [];
  /** `o`'s alpha to `to` over `ms` of the game's clock (a tween runs on the wall clock). */
  const fade = (o: Phaser.GameObjects.Rectangle, to: number, ms: number) => { const from = o.alpha, t0 = scene.time.now; update.push((time) => void (o.active && o.setAlpha(from + (to - from) * Math.min(1, (time - t0) / ms)))); };

  if (place(beat) === 'hall') {
    // Chalk on his sarcophagus' flank, always under him (its sprites sort at 221 at most); the pall that hung there gone,
    // the planks beside it laid in its place (texels of the room's own image). The three others emptied, their red wax
    // seals broken, their chains cut.
    scene.add.image(12, -0.5, 'crypt-albedo').setOrigin(0).setScale(0.5).setCrop(158, 439, 23, 18).setDepth(222); // (24 texels to the right)
    scene.add.image(76, 218.5, chalk(scene)).setOrigin(0).setScale(0.5).setDepth(222);
    const seals = scene.textures.get('crypt-seals'); // (tools/art/crypt-seals.gen.mjs: rendered in the crypt itself, over its albedo, under its light)
    PATCHES.forEach(([sx, x, y, w, h, depth], n) => {
      if (!seals.has(String(n))) seals.add(String(n), 0, sx, 0, w, h);
      scene.add.image(x / 2, y / 2, 'crypt-seals', String(n)).setOrigin(0).setScale(0.5).setDepth(depth);
    });
    // In the Dawn on foot (the floor its light falls on, dawn()), he burns and is thrown back the way he came; in his mist
    // he goes through (ending it inside, on).
    const [y0, y1] = CRYPT.ray, sky = runMask(Dawn.HOLY, Dawn.W, Dawn.H);
    const burns = (x: number, y: number) => sky[Math.floor(y) * Dawn.W + Math.floor(x)] === 1;
    let side = feet().y < y0 ? -1 : 1, misted = false, burntAt = -1e9;
    update.push((time) => {
      const f = feet();
      if (!burns(f.x, f.y - 2) && !burns(f.x, f.y + 2)) { if (f.y < y0 || f.y > y1) [side, misted] = [f.y < y0 ? -1 : 1, false]; return; } // (in the pillar's shade: still where he came from)
      if (c.dashing()) return void (misted = true);
      const to = misted ? -side : side;
      let edge = to < 0 ? y0 : y1;
      while (!burns(f.x, edge)) edge -= to; // the light's edge there, on that side
      const b = hero.body as Phaser.Physics.Arcade.Body; // back out (or on, out of his mist); not body.reset(): it puts his feet a body off for a frame, across the light or into the wall
      hero.setPosition(hero.x, hero.y + edge + to * (to < 0 ? 6 : 8) - f.y);
      b.stop().updateFromGameObject();
      b.prevFrame.copy(b.prev.copy(b.position));
      if (misted) return void ([side, misted] = [to, false]);
      if (time - burntAt > 600) {
        burntAt = time;
        c.hurt(5, { x: f.x, y: to < 0 ? y1 + 20 : y0 - 20 });
        Lantern.sizzle(scene, hero);
        Sfx.play(scene, 'burn');
        once('light', () => hud.title(LINES.light, { ms: readMs(LINES.light) }));
      }
    });

    if (beat === 'noir' || beat === 'pieu') { // lying under the stake, the rat gnawing it
      S.posed = true;
      c.cut(true);
      hero.body!.checkCollision.none = true;
      hero.setDepth(CRYPT.lie.y);
      scene.cameras.main.setZoom(2 * ZOOM); // close on him, until his lantern catches
      Hero.pose(hero, 'wake-0', 0); // his images from here to his feet: grand-hero.gen.mjs, grand/wake.mjs
      const sx = CRYPT.lie.x - 7, sy = CRYPT.lie.y - 14; // the stake at his chest; its head 11 px over it
      ratAt({ x: sx + 6, y: sy });
      rat!.s.setDepth(CRYPT.lie.y + 4);
      const gnaw = (time: number) => { if (S.beat === 'pieu' || S.beat === 'noir') { Rats.gnaw(rat!.s, Math.PI, time); rat!.s.setDepth(CRYPT.lie.y + 4); if (time % 900 < 20) Sfx.play(scene, 'chew', 0.2); } };
      update.push(gnaw);
      let label: Loot.Label | undefined;
      const words = () => { Hero.pose(hero, 'wake-1', 0); label = Loot.label(scene, sx + 1, sy - 11, 'le pieu (F)'); label.near(true); }; // his eyes open
      // F: his hand closes on the stake, he strains, tears it out; bowed over it, it crumbles in his hands; to the edge, to
      // his feet, a hand to the wound; he lifts his dead lantern, it spits, catches, and the crypt comes back.
      lying = () => {
        if (S.beat !== 'pieu') return;
        move('stake');
        label?.destroy();
        rat!.s.setData('high', CRYPT.lie.y + 4); // it leaps off, over the edge
        Object.assign(rat!, { way: [{ x: CRYPT.lie.x + 24, y: CRYPT.lie.y + 21 }], alone: true, then: () => rat!.s.setData('high', undefined) });
        const rot = (n: number, x: number, y: number) => Rats.motes(scene, x, y, n, [0x24170e, 0x3d2a1a, 0x5a4a3a], CRYPT.lie.y + 4, 7, 5);
        const show = (ms: number, frame: string, lamp = 0, then?: () => void) => at(ms, () => { Hero.pose(hero, frame, lamp, ms >= 4400); then?.(); });
        show(0, 'wake-2');
        show(600, 'wake-3', 0, () => { rot(5, sx + 2, sy - 4); update.push((time) => void (hero.frame.name === 'wake-3' && hero.setX(CRYPT.lie.x + (Math.floor(time / 45) % 2) / 4))); }); // he shakes with it
        show(1150, 'wake-4', 0, () => { hero.setX(CRYPT.lie.x); Sfx.play(scene, 'crack', 200); rot(18, sx + 2, sy - 6); });
        show(1700, 'wake-5');
        show(2700, 'wake-6', 0, () => rot(22, CRYPT.lie.x + 14, CRYPT.lie.y - 17)); // rotten through: dust
        show(3400, 'wake-7');
        show(4400, 'wake-8', 0, () => { hero.body!.reset(CRYPT.rise.x, CRYPT.rise.y); hero.setDepth(hero.y); });
        show(5100, 'wake-9');
        show(5500, 'down-lift-1', 0.35); // a spark, gone
        show(5570, 'wake-9');
        show(5800, 'down-lift-1', 0.3, () => { // it holds: its light grows, and the view draws back with it
          const t0 = scene.time.now;
          update.push((time) => {
            const t = time - t0, k = Math.min(1, t / 1700);
            if (k === 1 && scene.cameras.main.zoom === ZOOM) return;
            hero.setData('lamp', Math.min(1, 0.3 + t / 900));
            scene.cameras.main.setZoom(ZOOM * (2 - Phaser.Math.Easing.Sine.InOut(k)));
          });
        });
        show(7100, 'down-lift-0', 1);
        voice(LINES.stake, false, 1800);
        at(7250, () => {
          [S.posed, hero.body!.checkCollision.none] = [false, false];
          c.cut(false);
          ratTo(CRYPT.way[0], () => ratTo(CRYPT.way[1], () => ratTo(CRYPT.way[2])));
        });
      };
      if (beat === 'noir') {
        const black = curtain(scene, 1);
        const end = voice(LINES.noir, true, 600);
        at(end, () => {
          move('captions');
          fade(black, 0, 2400);
          at(2600, words);
        });
      } else at(500, words);
    } else { // re-formed after a death: standing at his sarcophagus, the rat waiting by it
      ratAt({ x: CRYPT.rise.x + 24, y: CRYPT.rise.y + 4 });
      if (beat === 'rat') ratTo(CRYPT.way[0], () => ratTo(CRYPT.way[1], () => ratTo(CRYPT.way[2])));
      else ratTo(CRYPT.slit);
    }
    // The ghoul at its meal (a vampire's body), back to the way in, hunched over it; until the ray, then the stairs.
    if (S.beat !== 'rai') {
      const m = CRYPT.meal;
      scene.add.image(m.x, m.y, 'hero', 'corpse').setScale(0.5).setDepth(m.y - 30).setBlendMode(prelit(scene));
      Enemy.bleed(scene, m.x, m.y, Math.PI / 2, 14, 1.6, 0.4);
      ghoul = c.place(CRYPT.ghoul, 'ghoul').setData({ feeding: true, turnAt: Infinity, facing: Phaser.Math.Angle.BetweenPoints(CRYPT.ghoul, m), spoils: SPOILS.ghoul });
    }
    update.push(() => {
      const f = feet();
      for (const s of CRYPT.seals) if (S.beat === 'rat' && dist(f, s) < 75) once('seal', () => hud.title(LINES.seal, { ms: readMs(LINES.seal) }));
      if (S.beat === 'rat' && ghoul?.active && (dist(f, ghoul) < 115 || ghoul.getData('alert'))) { // it turns from its meal, slowly
        move('ghoul');
        if (rat) { const r = rat; r.way = []; ratTo(CRYPT.hide, () => { ratGone(); }); }
        ghoul.setData({ facing: Phaser.Math.Angle.BetweenPoints(ghoul, f), turnAt: Infinity });
        at(700, () => ghoul?.active && ghoul.setData({ alert: true, seenAt: scene.time.now, feeding: false }));
      }
    });
  }

  if (place(beat) === 'necropolis') {
    const D = ZONES.necropolis.DOORS, R = D.refuge, H = D.hall, off = (o: { dx: number; dy: number }, d: P) => ({ x: d.x + o.dx, y: d.y + o.dy });
    guard = c.place(off(NECROPOLIS.guard, R), 'crossbow').setData({ facing: -Math.PI / 2, turnAt: Infinity, spoils: SPOILS.crossbow });
    c.lantern(off(NECROPOLIS.lantern, R));
    for (const o of NECROPOLIS.ghouls) c.place(off(o, H), 'ghoul');
    ratAt({ x: H.x + 10, y: H.y + 14 });
    ratTo(off(NECROPOLIS.wait, R));
    at(1400, () => hud.title(LINES.tomb, { ms: readMs(LINES.tomb) }));
  }

  if (place(beat) === 'refuge') {
    // Every flame out (dark.ts Look.out): he is a shape and two eyes till he comes near. Then what catches again, one thing at a
    // time: le Rongé's corner, each chief's coffin while he stands by it, his own.
    const out = c.look.out!, wake = REFUGE.coffins.map(() => 0), lit = { corner: 0, bier: 0 }, L = REFUGE.lid;
    S.shade = 0;
    update.push((_, delta) => {
      const f = feet(), to = (k: number, on: boolean, ms: number) => Phaser.Math.Clamp(k + ((on ? 1 : -1.6) * delta) / ms, 0, 1);
      lit.corner = to(lit.corner, S.beat !== 'refuge' || S.ronge !== 'beast', 2600);
      lit.bier = to(lit.bier, ['cercueil', 'fin'].includes(S.beat), 3200);
      REFUGE.coffins.forEach((p, i) => (wake[i] = to(wake[i], S.beat === 'cercueils' && dist(f, p) < REFUGE.near, 900)));
      const up = Phaser.Math.Clamp((540 - f.y) / 80, 0, 1); // from the hall's cold to the crypt's
      out.cold = REFUGE.cold.hall.map((v, i) => v + (REFUGE.cold.crypt[i] - v) * up) as typeof out.cold;
      const seen = Phaser.Math.Clamp((92 - dist(f, REFUGE.ronge)) / 40, 0, 1);
      S.shade = Math.max(lit.corner, seen);
      out.relit = [...([['corner', REFUGE.corner], ['bier', REFUGE.bier]] as const).map(([n, p]): [number, number, number, number] => [p.x, p.y, p.r * (0.35 + 0.65 * lit[n]), Math.min(1, 2 * lit[n])]),
        ...REFUGE.coffins.map((p, i): [number, number, number, number] => [p.x, p.y + L.dy, L.r, wake[i]])].filter((r) => r[3] > 0);
      S.lights = REFUGE.coffins.flatMap((p, i) => (wake[i] > 0 ? [-L.dx, L.dx].map((dx) => ({ x: p.x + dx, y: p.y + L.dy, lit: true, h: L.h, I: L.I * wake[i] })) : []));
    });
    ratAt({ x: 852, y: 820 });
    ratTo({ x: 880, y: 700 });
    update.push(() => {
      const f = feet();
      if (S.beat === 'refuge' && f.y < 760) once('beast', () => { Sfx.play(scene, 'growl'); hud.say('le Rongé', LINES.beast, readMs(LINES.beast)); });
      if (S.beat !== 'cercueils') return;
      REFUGE.coffins.forEach((p, i) => dist(f, p) < 40 && once(`house${i}`, () => hud.title(LINES.houses[i], { ms: 1800 })));
      if (REFUGE.coffins.every((_, i) => said.has(`house${i}`))) once('nobles', () => {
        const end = voice(LINES.nobles, false, 1900);
        at(end - 1500, () => ratTo(REFUGE.sign, () => (rat?.s.setData('high', REFUGE.sign.y + 60), at(1600, () => { // up on the lid, sat on the sign; then gone through a crack
          ratGone();
          at(400, () => hud.say('le Rongé', LINES.ratGone, readMs(LINES.ratGone)));
          move('coffins');
          at(9000, () => S.beat === 'cercueil' && Loot.label(scene, REFUGE.mine.x, REFUGE.mine.y - 30, 'ton cercueil (F)').near(true)); // only if he lingers
        })), true));
      });
    });
    lying = () => { // F at his coffin: he lies in it, the dark, the title, the save begins
      if (S.beat !== 'cercueil' || dist(feet(), REFUGE.mine) > 34) return;
      move('lay');
      c.cut(true);
      S.posed = true; // his lantern dies in his hand; he lies, it on his chest; his eyes shut; the dark
      const t0 = scene.time.now;
      update.push((time) => void (hero.getData('lamp') && hero.setData('lamp', Math.max(0, 1 - (time - t0) / 450))));
      hero.setData('lamp', 1);
      at(550, () => {
        hero.body!.checkCollision.none = true;
        hero.body!.reset(REFUGE.bed.x, REFUGE.bed.y);
        hero.setDepth(REFUGE.bed.y + 2);
        Hero.pose(hero, 'bed-0', 0);
      });
      at(1900, () => Hero.pose(hero, 'bed-1', 0));
      at(1300, () => { const z0 = scene.time.now; update.push((time) => void scene.cameras.main.setZoom(ZOOM * (1 + Phaser.Math.Easing.Sine.InOut(Math.min(1, (time - z0) / 2500))))); }); // the view closes in on him, as it opened
      at(2200, () => fade(curtain(scene, 0), 1, 1600));
      at(4000, () => hud.title(LINES.title, { ms: 4200, size: 72, mid: true }));
      at(8400, () => finish(scene));
    };
  }
  fDown = () => lying?.();

  return {
    get beat() { return S.beat; }, get calm() { return CALM.includes(S.beat); }, get posed() { return S.posed; }, get ronge() { return S.ronge; }, get shade() { return S.shade; }, lights: () => S.lights,
    update(time: number, delta: number) { stepRat(time, delta); for (const u of update) u(time, delta); },
    /** A foe killed: the ghoul (the rat back, to the ray), the crossbowman. */
    killed(e: Sprite) {
      if (e === ghoul) {
        move('ghoulDead');
        at(900, () => { ratAt({ x: CRYPT.hide.x, y: CRYPT.hide.y }); ratTo(CRYPT.slit, () => { ratGone(); at(500, () => { ratAt(CRYPT.beyond); ratTo(CRYPT.stairs); }); }); });
      }
      if (e === guard) guardDead = true;
    },
    /** Blood picked up: the ghoul's dead blood; the crossbowman's, heavy (the rat on to the refuge's stairs). */
    picked() {
      if (c.layout === 'hall') once('blood', () => hud.title(LINES.blood, { ms: readMs(LINES.blood) }));
      if (c.layout === 'necropolis' && guardDead && S.beat === 'necropole') {
        move('guardDead');
        hud.title(LINES.heavy, { ms: 2200 });
        const R = ZONES.necropolis.DOORS.refuge;
        at(600, () => ratTo({ x: R.x, y: R.y + 14 }, () => at(300, ratGone)));
      }
    },
    /** At the basin: le Rongé drinks it all (nothing banked), comes to, speaks. */
    poured() {
      if (S.beat !== 'refuge') return;
      c.cut(true);
      Sfx.play(scene, 'drain');
      at(300, () => (S.ronge = 'lap')); // into the basin, his hands, his mouth
      at(1900, () => {
        S.ronge = undefined;
        let t = 600;
        for (const l of LINES.ronge) { at(t, () => hud.say('le Rongé', l, readMs(l))); t += readMs(l) + 250; }
        at(t, () => { move('poured'); c.cut(false); ratTo({ x: 840, y: 400 }); });
      });
    },
    /** The beat he leaves `exit` into, or undefined: not now (prologue.data.ts leaves()). */
    leave(exit: number): Beat | undefined {
      return leaves(S.beat, exit) ? after(S.beat, S.beat === 'rai' ? 'out' : 'up') : undefined;
    },
  };
}
