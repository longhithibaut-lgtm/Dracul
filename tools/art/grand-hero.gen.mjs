// The hero at full detail (« grand pixel », docs/decisions.md): the validated mockup's 3D vampire
// (tools/art/grand/hero.mjs) posed per frame, lit by his lantern, a cold back rim and a faint warm fill with real
// shadows and ambient occlusion (tools/art/grand/lib.mjs), then the mockup's post (filmic, desaturated, light dither,
// snapped onto its 67 colours). One model unit is one pixel at 960x540: he stands ~80 px tall; the game draws the
// sheet at half scale on its x2 view of that room (dark.ts). Views down / up / side and the diagonals downside /
// upside (the side ones face right, the game mirrors them): idle 2 frames (breathing, the lantern swaying), the walks
// (WALKS: run 8, the full bag's trudge, backpedal and the two side-steps 6), halt 1, a deep breath 1, then each action's
// steps (ACTS: the three claw strikes stepping into the blow and the finisher's recovery, the mist (impulse, dissolved,
// re-forming), the throw, the glyph, the bite (lunge, latch, drink and tear-away side-on), hurt from the front, back and
// either side, the bell's stagger, death, the idle gestures, the parry (guard, sparks, the miss's stumble), the charge
// and its release, the predator strike, the riposte, the turn round, setting off, the arrival out of the mist), posed
// from a few numbers each by rig().
// Writes src/grand-hero.png (four rows per view) and src/grand.data.ts. Usage: node tools/art/grand-hero.gen.mjs (~1 min
// on 4 cores); ONLY=claw0,bite renders just those actions to shots/grand-preview.png (x3, on grey), to try a pose.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { camera, render, post, writePNG, project, L, h2 } from './grand/lib.mjs';
import { hero, POSES } from './grand/hero.mjs';
import { WAKE } from './grand/wake.mjs';

const FW = 120, FH = 120, CX = FW / 2, SOLE = 102; // soles' contact line (sheet rows), the body's centre column
const cam = camera(38 * Math.PI / 180);
// Yaw: the model looks down +y, toward the camera; side faces right (the game mirrors it for the left). The diagonals
// face the floor's way under a screen diagonal (down-right, up-right): up and down the screen are foreshortened by
// cam.s, so that is atan(cam.s) off the front or back view, not 45 degrees.
const VIEWS = { down: 0, up: Math.PI, side: -Math.PI / 2, downside: -Math.atan(cam.s), upside: Math.atan(cam.s) - Math.PI };
// The walks, each a cycle of n frames tied to the floor (Hero.show turns them by the distance walked): `go`, the way he
// travels in his own frame (x his left, y ahead); `step`, how far each ankle reaches either side of the hips along it
// (model units); `lift`, how high the swinging foot rises. Forward the heavy stalk; backward a shorter, upright
// backpedal; sideways (to his right, to his left) cross-steps; `trudge`, the stalk bowed under a full bag of blood.
const WALKS = { run: { n: 8, go: [0, 1], step: 17, lift: 8 }, trudge: { n: 6, go: [0, 1], step: 13, lift: 5 }, back: { n: 6, go: [0, -1], step: 12, lift: 5 }, strafer: { n: 6, go: [-1, 0], step: 10, lift: 5 }, strafel: { n: 6, go: [1, 0], step: 10, lift: 5 } };

const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const sc = (a, k) => a.map((v) => v * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nz = (a) => sc(a, 1 / (Math.hypot(...a) || 1));
const rotX = (q, a) => [q[0], q[1] * Math.cos(a) + q[2] * Math.sin(a), q[2] * Math.cos(a) - q[1] * Math.sin(a)]; // a > 0 tips what is above forward
const rotY = (q, a) => [q[0] * Math.cos(a) + q[2] * Math.sin(a), q[1], q[2] * Math.cos(a) - q[0] * Math.sin(a)]; // a > 0 tips what is above to his left
const rotZ = (q, a) => [q[0] * Math.cos(a) - q[1] * Math.sin(a), q[0] * Math.sin(a) + q[1] * Math.cos(a), q[2]]; // a > 0 turns the chest to his right
// Rotates p about o in the y-z plane (a > 0 swings what hangs below o forward).
const swing = (p, o, a) => { const y = p[1] - o[1], z = p[2] - o[2]; return [p[0], o[1] + y * Math.cos(a) - z * Math.sin(a), o[2] + y * Math.sin(a) + z * Math.cos(a)]; };
// Two-bone IK: [the middle joint, the end] from root R toward target T, bent toward `pole`; out of reach, the limb
// points straight at T (a leg warns: its foot leaves the floor).
function ik(R, T, L1, L2, pole, what) {
  let d = sub(T, R), n = Math.hypot(...d);
  if (n > L1 + L2 - 0.3) {
    if (n > L1 + L2 + 1 && isMainThread && what.endsWith('leg')) console.warn(`${what}: out of reach by ${(n - L1 - L2).toFixed(1)}`);
    d = sc(d, (L1 + L2 - 0.3) / n);
    n = L1 + L2 - 0.3;
  }
  const u = sc(d, 1 / n), a = (L1 * L1 - L2 * L2 + n * n) / (2 * n), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  return [add(R, add(sc(u, a), sc(nz(sub(pole, sc(u, dot(pole, u)))), h))), add(R, d)];
}

const I = POSES.idle;
// A pose from a few numbers: the idle torso tipped forward by `lean` about the hips, sideways by `roll`, turned by `turn`,
// lowered by `drop` and moved by `at`; the head turned by `yaw`; each hand put at a point (r / l: [wrist, elbow pole, hand direction]), else carried as at idle;
// ankles at `feet` ([x, y, lift, toe pitch], right then left), else idle's; the coat's flare, swing back and sideways,
// `wing` (its skirts thrown open like wings, the violet lining out); `hair`, the curtain swung [to his left, ahead];
// `glow`, the claw hand's claws smouldering (the charge); `knee`, the way the knees bend (forward).
// A step may override any of these for one view (`up: {...}`).
function rig(o, what) {
  const p0 = I.pelvis, pel = add(p0, [...(o.at ?? [0, 0]), -(o.drop ?? 0)]);
  const tf = (p) => add(pel, rotZ(rotX(rotY(sub(p, p0), o.roll ?? 0), o.lean ?? 0), o.turn ?? 0));
  const P = {
    ...I, tilt: o.tilt ?? I.tilt, yaw: o.yaw ?? 0, pelvis: pel, head: add(tf(I.head), o.head ?? [0, 0, 0]), neck: tf(I.neck), chest: tf(I.chest), Sr: tf(I.Sr), Sl: tf(I.Sl),
    coatFlare: o.flare ?? 0, coatBack: o.back ?? 0, coatSide: o.side ?? 0, curl: o.curl ?? I.curl, spread: o.spread ?? I.spread, lanSway: o.sway ?? [0, 0],
    coatWing: o.wing ?? 0, hairSwing: o.hair, clawGlow: o.glow ?? 0,
  };
  const arm = (S, [W, pole, hand], s) => { const [E, w] = ik(S, W, 18.1, 15.2, pole, `${what} ${s} arm`); return [E, w, add(w, sc(nz(hand), 4.3))]; };
  [P.Er, P.Wr, P.Kr_] = o.r ? arm(P.Sr, o.r, 'right') : [tf(I.Er), tf(I.Wr), tf(I.Kr_)];
  [P.El, P.Wl, P.Kl_] = o.l ? arm(P.Sl, o.l, 'left') : [tf(I.El), tf(I.Wl), tf(I.Kl_)];
  for (const [s, x, f] of [['r', -1, o.feet?.[0]], ['l', 1, o.feet?.[1]]]) {
    const [fx, fy, lift = 0, p = 0] = f ?? [x * 4, -0.6], A = [fx, fy, 5 + lift], H = add(pel, rotZ([x * 3.5, 0, -1.5], (o.turn ?? 0) * 0.5));
    const ty = 6.8 * Math.cos(p) + 3.8 * Math.sin(p), tz = 6.8 * Math.sin(p) - 3.8 * Math.cos(p);
    Object.assign(P, { [`H${s}`]: H, [`K${s}`]: ik(H, A, 22.6, 22.5, o.knee ?? [x * 0.15, 1, 0], `${what} ${s} leg`)[0],[`A${s}`]: A, [`T${s}`]: [A[0] + x * 0.8, A[1] + ty, Math.max(1.2, A[2] + tz)] });
  }
  return P;
}

// The fighting stance: right foot ahead. The claw arm is his right; the lantern stays in his left hand. He walks on at
// 30 % while he strikes, so each blow steps into it: the front foot lifts on the anticipation, lands with the strike, the
// back heel peels off on the follow-through and the back foot is drawn up on the recovery.
const LUNGE = [[-5, 22], [5, -14, 1, -0.5]];
const STEP = [{ feet: [[-5, 8, 3, 0.3], [5, -6]], at: [0, -1] }, { feet: [[-5, 14, 0, 0.25], [5, -6, 0, -0.3]], at: [0, 3] },
  { feet: [[-5, 14], [5, -6, 0, -0.55]], at: [0, 4] }, { feet: [[-5, 13], [5, -2, 1.5, -0.3]], at: [0, 3] }];
const stepped = (steps) => steps.map((s, k) => ({ ...STEP[k], ...s }));
// Kneeling: the shins on the floor behind the knees, the toes curled under (pitch -2.2).
const KNEEL = [[-6, -12, 0, -2.2], [6, -13, 0, -2.2]];
const SLUMP = { drop: 33, lean: 0.75, feet: KNEEL, r: [[-9, 16, 6], [-1, 0, 0.3], [0, 1, -0.3]], l: [[21, 4, 15], [1, 0, 0], [0.3, 0.3, -1]], tilt: 0.7, head: [0, 2, -1], flare: 0.7, back: 0.3, curl: 1 };
const ACTS = {
  // The combo, three strikes of four steps each (anticipation, strike, follow-through, recovery: Hero.show's timing).
  // 1: a rake from high on his right down across to his left.
  claw0: stepped([
    { turn: 0.45, lean: 0.05, r: [[-15, -8, 96], [-1, -0.6, 0], [-0.2, 0.3, 1]], curl: 0.4, spread: 1.4 },
    { turn: -0.2, lean: 0.25, drop: 2, r: [[-4, 28, 66], [-1, 0, -0.4], [0.4, 1, -0.5]], spread: 1.9, curl: 0, flare: 0.3 },
    { turn: -0.5, lean: 0.3, drop: 3, r: [[14, 19, 46], [-0.4, 0.4, -1], [0.7, 0.4, -0.7]], spread: 1.9, curl: 0, flare: 0.4, side: 0.2 },
    { turn: -0.2, lean: 0.15, drop: 1.5, r: [[-7, 14, 52], [-1, 0, -0.5], [0, 0.6, -1]], spread: 1.2 },
  ]),
  // 2: the backhand, from his left shoulder out to his right.
  claw1: stepped([
    { turn: -0.45, lean: 0.1, r: [[8, 10, 74], [-0.2, 0.6, -1], [1, 0.2, 0.3]], curl: 0.6 },
    { turn: 0.15, lean: 0.25, drop: 2, r: [[-17, 25, 70], [0, 0, -1], [-0.7, 0.7, 0]], spread: 1.9, curl: 0, flare: 0.3 },
    { turn: 0.45, lean: 0.2, drop: 2, r: [[-28, 4, 70], [0, -0.3, -1], [-1, -0.3, 0.1]], spread: 1.9, curl: 0, flare: 0.4, side: -0.2 },
    { turn: 0.2, lean: 0.15, drop: 1, r: [[-16, 8, 56], [-0.3, 0, -1], [-0.3, 0.6, -1]] },
  ]),
  // 3, the finisher: he rears up on the back foot, the front knee lifted, claws high, and lunges into a tear down to the
  // floor, the lantern flung back.
  claw2: [
    { lean: -0.12, drop: 1, at: [0, -2], turn: 0.15, feet: [[-5, 9, 6, 0.4], [5, -6]], r: [[-7, -4, 108], [-1, -0.5, 0.3], [0, -0.3, 1]], l: [[16, 10, 66], [1, -0.3, -0.3], [0.3, 0.5, -1]], curl: 0.8, tilt: -0.15 },
    { lean: 0.55, drop: 8, at: [0, 6], turn: -0.1, feet: [[-5, 22, 0, 0.3], LUNGE[1]], r: [[-13, 38, 30], [-1, 0.3, -0.2], [-0.2, 0.4, -1]], l: [[20, -4, 50], [1, 0, 0], [0.3, -0.5, -1]], spread: 2, curl: 0, flare: 1, back: 1, tilt: 0.25 },
    { lean: 0.65, drop: 10, at: [0, 7], turn: -0.1, feet: LUNGE, r: [[-12, 34, 13], [-1, 0.3, 0], [-0.2, 0.3, -1]], l: [[21, -6, 48], [1, 0, 0], [0.3, -0.5, -1]], spread: 2, curl: 0.2, flare: 1, back: 0.8, tilt: 0.3 },
    { lean: 0.4, drop: 6, at: [0, 5], feet: LUNGE, r: [[-7, 28, 34], [-1, 0.2, -0.3], [0, 0.4, -1]], spread: 1.4, flare: 0.6, back: 0.6, tilt: 0.15 },
  ],
  // Its recovery (the finisher's wait before the next blow): the weight still low on the front foot, the claw hanging
  // heavy and dripping, the head bowed; then he pushes back off it, the front foot lifting back toward the stance.
  fin: [
    { lean: 0.45, drop: 7, at: [0, 6], feet: [[-5, 22], [5, -12, 0, -0.4]], r: [[-9, 26, 30], [-1, 0.2, -0.3], [0, 0.3, -1]], l: [[16, 0, 52], [1, 0, 0], [0.3, 0, -1]], tilt: 0.4, flare: 0.4, back: 0.4, spread: 1.4, curl: 0.3 },
    { lean: 0.2, drop: 3, at: [0, 3], feet: [[-5, 12, 2, -0.2], [5, -8]], r: [[-9, 12, 44], [-1, 0, -0.5], [0, 0.4, -1]], tilt: 0.2, back: 0.1, flare: 0.2, curl: 0.5 },
  ],
  // The mist: the impulse (a crouch on the push-off foot, the coat flaring, the vapour rising off his heels), leaning hard
  // into the dash, arms and coat streaming back, then re-forming where he lands (arms out, the coat swinging on ahead,
  // the vapour still clinging to his trailing side); `mist`: how far mist() dissolves him.
  dash: [
    { lean: 0.35, drop: 9, at: [0, -2], feet: [[-5, 7, 0, 0.1], [5, -11, 0, -0.7]], r: [[-11, -7, 52], [-1, 0, 0], [0, -0.6, -0.6]], l: [[11, -8, 53], [1, 0, 0], [0, -0.6, -0.7]], flare: 1.2, back: 0.3, tilt: 0.15, mist: 0.12 },
    { lean: 0.6, drop: 6, at: [0, 6], feet: [[-4, 10, 8], [4, -20, 10, -0.8]], r: [[-12, -20, 52], [-1, 0, 0], [0, -1, 0]], l: [[12, -20, 54], [1, 0, 0], [0, -1, -0.3]], back: 1, flare: 1, tilt: 0.15, mist: 0.75 },
    { lean: 0.15, drop: 6, at: [0, 1], feet: [[-6, 5], [6, -5, 0, -0.3]], r: [[-14, 6, 50], [-1, 0, 0], [-0.3, 0.4, -1]], l: [[14, 4, 50], [1, 0, 0], [0.3, 0.4, -1]], flare: 0.5, back: -0.4, tilt: 0.1, mist: 0.35 },
  ],
  // Le Tir: the hand cocked by the ear on the back foot, the left foot stepping in; flicked out ahead as it lands; the
  // back heel peeling off on the follow-through.
  throw: [
    { turn: 0.45, lean: -0.05, at: [0, -1], feet: [[-5, 1], [5, 3, 4, 0.2]], r: [[-12, -8, 86], [-1, -0.3, -0.5], [0.2, 0.6, 0.6]], curl: 0.9 },
    { turn: -0.25, lean: 0.15, drop: 1, at: [0, 3], feet: [[-5, 0, 0, -0.4], [5, 11, 0, 0.2]], r: [[-5, 32, 76], [-0.5, 0, -1], [0, 1, -0.1]], curl: 0, spread: 1.9 },
    { turn: -0.35, lean: 0.2, drop: 1, at: [0, 4], feet: [[-5, 1, 0, -0.7], [5, 11]], r: [[0, 27, 60], [-0.5, 0, -1], [0.2, 0.8, -0.6]], curl: 0.2, spread: 1.5 },
  ],
  // The glyph: he drops into a crouch and presses his palm to the floor, then looks up at it.
  cast: [
    { lean: 0.35, drop: 12, feet: [[-6, 6], [6, -4]], r: [[-7, 24, 34], [-1, 0, 0], [0, 0.5, -1]], tilt: 0.2, flare: 0.3 },
    // A squat, bowed to put the palm down; from behind, upright (bowing away rises on screen and reads standing).
    { up: { lean: 0.35, drop: 33 }, lean: 0.85, drop: 30, feet: [[-10, 8], [10, -6]], r: [[-8, 28, 4], [-1, 0, 0.5], [0, 1, -0.15]], l: [[16, 16, 15], [1, 0, 0], [0, 0.5, -1]], spread: 2, curl: 0, tilt: 0.3, flare: 0.8 },
    { up: { lean: 0.35, drop: 33 }, lean: 0.85, drop: 30, feet: [[-10, 8], [10, -6]], r: [[-8, 28, 4], [-1, 0, 0.5], [0, 1, -0.15]], l: [[16, 16, 15], [1, 0, 0], [0, 0.5, -1]], spread: 2, curl: 0, tilt: -0.45, head: [0, 0, 1.5], flare: 0.8 },
  ],
  // The bite: the lunge, then latched, head down at the throat, claws gripping, the lantern held out of the way; drinking
  // (hunched deeper over the kneeling prey); torn away, the head yanked back, the claw ripping out. The latch only ever
  // shows side-on (RoomScene.bite), so the last two are drawn for that view alone; a bite at nothing is the first two.
  bite: [
    { lean: 0.45, drop: 5, at: [0, 5], feet: [[-5, 18], [5, -12, 0, -0.4]], r: [[-6, 30, 72], [-1, 0, -0.3], [0, 1, 0]], l: [[24, -6, 64], [1, -0.2, -0.4], [0.4, 0, -1]], head: [0, 2, 0], tilt: 0.3, flare: 0.5, back: 0.6, spread: 1.9, curl: 0.2 },
    { lean: 0.55, drop: 7, at: [0, 6], feet: [[-5, 18], [5, -12, 0, -0.4]], r: [[-7, 26, 70], [-1, 0, -0.5], [0.3, 1, 0]], l: [[26, 4, 62], [1, -0.2, -0.4], [0.4, 0, -1]], head: [0, 3, -1], tilt: 0.65, flare: 0.4, back: 0.4, curl: 1.2 },
    { views: ['side'], lean: 0.62, drop: 9, at: [0, 6], feet: [[-5, 18], [5, -12, 0, -0.5]], r: [[-6, 26, 64], [-1, 0, -0.5], [0.3, 1, -0.2]], l: [[26, 4, 60], [1, -0.2, -0.4], [0.4, 0, -1]], head: [0, 3.5, -1.5], tilt: 0.8, flare: 0.35, back: 0.4, curl: 1.5, spread: 1.2 },
    { views: ['side'], lean: 0.2, drop: 4, at: [0, 3], feet: [[-5, 16], [5, -10, 0, -0.3]], r: [[-20, 4, 70], [-1, 0, 0], [-0.5, -0.5, 0.4]], l: [[22, -2, 60], [1, 0, 0], [0.4, 0, -1]], head: [0, -1, 1], tilt: -0.45, flare: 0.5, back: 0.2, spread: 1.9, curl: 0.3 },
  ],
  // Hit from the front: a flinch behind a raised forearm, then knocked back a step.
  hurt: [
    { lean: -0.18, drop: 1, turn: 0.2, head: [0, -2, 0], tilt: -0.35, feet: [[-4, 2], [4, -5]], r: [[-6, 12, 86], [-1, 0.3, -0.6], [0.3, 0.2, 1]], l: [[16, -4, 56], [1, 0, 0], [0.3, 0, -1]], curl: 1.2 },
    { lean: -0.3, drop: 3, at: [0, -3], turn: 0.3, head: [0, -3, -0.5], tilt: -0.45, feet: [[-4, 4], [4, -10]], r: [[-20, -4, 66], [-1, 0, 0], [-0.6, -0.2, 0.6]], l: [[20, -8, 60], [1, 0, 0], [0.5, -0.2, -0.8]], back: -0.3, flare: 0.3, spread: 1.9, curl: 0 },
  ],
  // From behind: the back arched, the head snapped back, the arms flung out; then thrown forward a stumbling step.
  hurtb: [
    { lean: -0.12, at: [0, 3], head: [0, -1.5, 0], tilt: -0.4, feet: [[-4, 3], [4, -4, 0, -0.4]], r: [[-20, -8, 64], [-1, 0, 0], [-0.4, -0.5, 0.5]], l: [[20, -8, 62], [1, 0, 0], [0.4, -0.5, -0.5]], back: -0.4, flare: 0.3, spread: 1.9, curl: 0 },
    { lean: 0.35, drop: 3, at: [0, 5], feet: [[-5, 15, 0, 0.2], [5, -5, 0, -0.6]], r: [[-10, 22, 54], [-1, 0, -0.5], [0, 1, -0.5]], l: [[16, 14, 54], [1, 0, -0.3], [0.3, 0.5, -1]], tilt: 0.3, back: 0.5, flare: 0.3 },
  ],
  // From his left (hurtl) or his right (hurtr): bent away from the blow, the chest twisted by it, then a step to catch himself.
  hurtl: [
    { roll: -0.22, turn: 0.3, at: [-2, 0], head: [-1.5, 0, 0], yaw: -0.3, tilt: -0.15, feet: [[-5, 1], [5, -2, 0, -0.4]], r: [[-10, 10, 84], [-1, 0.3, -0.6], [0.3, 0.2, 1]], l: [[22, -2, 58], [1, 0, 0], [0.5, -0.2, -0.8]], side: 0.3, flare: 0.3, curl: 1.2 },
    { roll: -0.12, turn: 0.2, at: [-4, 0], drop: 2, feet: [[-12, 0], [3, -2, 0, -0.5]], r: [[-18, 4, 64], [-1, 0, 0], [-0.4, 0, -0.8]], l: [[18, 0, 56], [1, 0, 0], [0.4, 0, -0.9]], tilt: 0.1, side: 0.2, flare: 0.2, spread: 1.9 },
  ],
  hurtr: [
    { roll: 0.22, turn: -0.3, at: [2, 0], head: [1.5, 0, 0], yaw: 0.3, tilt: -0.15, feet: [[-5, -2, 0, -0.4], [5, 1]], r: [[-22, -2, 62], [-1, 0, 0], [-0.5, -0.2, 0.6]], l: [[14, 8, 64], [1, 0, -0.3], [0.3, 0.4, -1]], side: -0.3, flare: 0.3, spread: 1.9, curl: 0 },
    { roll: 0.12, turn: -0.2, at: [4, 0], drop: 2, feet: [[-3, -2, 0, -0.5], [12, 0]], r: [[-18, 4, 60], [-1, 0, 0], [-0.4, 0, -0.8]], l: [[18, 0, 56], [1, 0, 0], [0.4, 0, -0.9]], tilt: 0.1, side: -0.2, flare: 0.2 },
  ],
  // Stunned by a bell (Hero.show loops it): he reels, a claw at his temple, the head lolling, the feet shuffling to keep him up.
  stagger: [
    { roll: 0.12, lean: 0.1, at: [2, 0], drop: 4, feet: [[-6, 1], [6, -2]], r: [[-4, 8, 90], [-1, -0.3, -0.5], [0.3, -0.2, 1]], yaw: 0.2, tilt: 0.25, side: -0.2, sway: [1.5, 0] },
    { lean: 0.22, at: [0, 2], drop: 6, feet: [[-6, 2], [6, -2, 0, -0.3]], r: [[-3, 10, 86], [-1, -0.3, -0.5], [0.3, -0.2, 1]], head: [0, 1, -1], tilt: 0.5, sway: [0, 2] },
    { roll: -0.14, lean: 0.08, at: [-2, 0], drop: 4, feet: [[-9, 3], [5, -2]], r: [[-14, 6, 52], [-1, 0, 0], [-0.2, 0.3, -1]], yaw: -0.25, tilt: 0.2, side: 0.2, sway: [-1.5, 0] },
    { lean: -0.06, at: [0, -1], drop: 3, feet: [[-7, 2], [6, -3]], r: [[-12, 4, 54], [-1, 0, 0], [-0.2, 0.3, -1]], tilt: -0.3, sway: [0, -1.5] },
  ],
  // Death: the knees give, arms flung out; on his knees, the lantern set down on the floor; slumped, sitting back on his
  // heels; then the body dissolves upward into blood vapour (mist(), rising), leaving the lantern burning on the floor.
  death: [
    { lean: -0.15, drop: 10, at: [0, -2], feet: [[-5, 5], [5, -6, 0, -0.5]], r: [[-17, 7, 46], [-1, 0, 0], [-0.3, 0.2, -1]], l: [[17, 3, 46], [1, 0, 0], [0.3, 0.2, -1]], tilt: -0.45, head: [0, -1.5, 0], flare: 0.4, back: -0.2, spread: 1.9, curl: 0 },
    { drop: 24, lean: 0.2, feet: [[-6, -14, 0, -2.2], [6, -15, 0, -2.2]], r: [[-10, 8, 24], [-1, 0, 0], [0, 0.2, -1]], l: [[18, 6, 15], [1, 0, 0], [0.3, 0.3, -1]], tilt: 0.45, head: [0, 1, -1], flare: 0.6, curl: 0.6 },
    SLUMP,
    { ...SLUMP, mist: 0.4, rise: true },
    { ...SLUMP, mist: 0.75, rise: true },
    { ...SLUMP, mist: 1.15, rise: true },
  ],
  // La parade (Hero.show): the guard raised (a glimpse), then held: crouched, the claw forearm across before his face, the
  // claws spread like a cage, the lantern drawn back behind his hip, the coat drawn round him.
  guard: [
    { lean: 0.08, drop: 3, at: [0, -1], turn: 0.2, feet: [[-6, 5], [6, -7, 0, -0.3]], r: [[-6, 10, 74], [-1, -0.2, -0.6], [0.3, 0.6, 0.6]], l: [[13, -6, 56], [1, 0, 0], [0.2, -0.3, -1]], curl: 0.5, spread: 1.6, flare: -0.15, back: 0.15, tilt: 0.1 },
    { lean: 0.15, drop: 6, at: [0, -1], turn: 0.3, feet: [[-7, 6], [7, -8, 0, -0.4]], r: [[2, 13, 84], [-1, -0.2, -0.8], [0.5, 0.6, 0.6]], l: [[12, -9, 54], [1, 0, 0], [0.2, -0.4, -1]], curl: 0.6, spread: 2, flare: -0.25, back: 0.25, side: 0.1, tilt: 0.15, sway: [0, -1.5] },
  ],
  // The blow turned aside (the sparks): the claw swept out to his right and up, the body rocked back by it, the coat and
  // the hair swung out.
  parry: [
    { lean: -0.05, drop: 4, at: [0, -2], turn: -0.25, feet: [[-7, 4], [7, -9, 0, -0.5]], r: [[-24, 14, 82], [-0.5, -0.3, -1], [-0.6, 0.6, 0.5]], l: [[14, -8, 55], [1, 0, 0], [0.2, -0.4, -1]], spread: 2, curl: 0.2, flare: 0.3, back: -0.1, side: -0.3, tilt: -0.1, hair: [-1.5, 0.5], sway: [1.5, -1] },
  ],
  // A parry at nothing: the claw swung through empty air down to his left, he lurches a step on, off balance; then
  // catches himself, hunched, the claw hanging, the back foot dragged up (the 420 ms he stands open).
  stumble: [
    { lean: 0.4, drop: 6, at: [0, 4], turn: -0.4, roll: -0.1, feet: [[-5, 16, 0, 0.2], [5, -9, 1, -0.6]], r: [[10, 18, 44], [-0.3, 0.4, -1], [0.6, 0.4, -0.7]], l: [[16, -4, 46], [1, 0, 0], [0.4, -0.3, -0.8]], spread: 1.6, curl: 0.3, flare: 0.4, back: 0.5, tilt: 0.35, hair: [0, 1.5], sway: [0, 2.5] },
    { lean: 0.3, drop: 5, at: [0, 3], feet: [[-5, 14], [5, -4, 1.5, -0.3]], r: [[-9, 16, 42], [-1, 0, -0.4], [0, 0.3, -1]], l: [[16, 2, 52], [1, 0, 0], [0.3, 0, -1]], tilt: 0.4, curl: 0.7, flare: 0.2, back: 0.3, hair: [0, 1], sway: [0, 1] },
  ],
  // Le coup chargé: the weight drawn onto the back foot, the claw drawn back low behind his hip, the coat drawing back,
  // the claws starting to smoulder; then reared right back, the claw cocked high behind his head, crouched, the coat
  // dragged back and flaring, the claws dark red (held until let go).
  charge: [
    { lean: 0.1, drop: 5, at: [0, -2], turn: 0.5, feet: [[-6, -4, 0, -0.3], [6, 8]], r: [[-16, -16, 62], [-1, 0.2, 0], [-0.2, -0.6, 0.6]], l: [[12, 10, 58], [1, -0.2, -0.3], [0.3, 0.5, -1]], curl: 0.9, spread: 1.4, back: 0.6, flare: 0.3, side: 0.2, tilt: 0.25, glow: 0.4, hair: [0, -0.6] },
    { lean: 0.2, drop: 8, at: [0, -3], turn: 0.7, roll: 0.06, feet: [[-7, -7, 0, -0.4], [7, 10]], r: [[-16, -18, 92], [-1, 0.3, 0.2], [0, -0.3, 1]], l: [[14, 14, 54], [1, -0.2, -0.3], [0.3, 0.6, -1]], curl: 1.2, spread: 1.9, back: 1, flare: 0.6, side: 0.3, tilt: 0.35, glow: 1, hair: [0, -1.2] },
  ],
  // Its release: the claw smashed down and across as the right foot lands far ahead, the coat flung out; carried through
  // low to his left; then he rises and draws it back.
  heavy: [
    { lean: 0.6, drop: 10, at: [0, 7], turn: -0.35, feet: [[-5, 24, 0, 0.3], [5, -14, 0, -0.6]], r: [[2, 36, 28], [-1, 0.3, -0.2], [0.3, 0.6, -1]], l: [[18, -10, 44], [1, 0, 0], [0.3, -0.5, -1]], spread: 2, curl: 0, flare: 1.1, back: 1, side: -0.2, tilt: 0.3, glow: 0.6, hair: [0, 2] },
    { lean: 0.65, drop: 12, at: [0, 7], turn: -0.6, feet: [[-5, 24], [5, -14, 0, -0.6]], r: [[14, 26, 16], [-0.3, 0.4, -1], [0.6, 0.3, -1]], l: [[20, -10, 42], [1, 0, 0], [0.3, -0.5, -1]], spread: 1.9, curl: 0.2, flare: 0.8, back: 0.7, side: -0.4, tilt: 0.35, glow: 0.2, hair: [1, 1.5] },
    { lean: 0.35, drop: 6, at: [0, 5], turn: -0.2, feet: [[-5, 20], [5, -8, 1.5, -0.3]], r: [[-6, 24, 36], [-1, 0.2, -0.3], [0, 0.4, -1]], flare: 0.4, back: 0.4, tilt: 0.2, curl: 0.5 },
  ],
  // L'attaque dans l'ombre: a lunge out of the dark, long and low, the claw reaching, the back foot trailing off the
  // floor, the coat thrown open behind him like wings (the violet lining out); the claws in, hunched over the prey; rising
  // off it, the coat settling.
  pounce: [
    { lean: 0.8, drop: 12, at: [0, 9], turn: -0.1, feet: [[-5, 22, 3, 0.2], [5, -18, 6, -0.9]], r: [[-6, 50, 46], [-1, 0, -0.3], [0, 1, -0.2]], l: [[16, -16, 46], [1, -0.3, 0.2], [0.3, -0.6, -0.5]], spread: 2, curl: 0.4, flare: 1.4, back: 1.2, wing: 1.5, tilt: 0.1, hair: [0, -3], sway: [0, -3] },
    { lean: 0.6, drop: 12, at: [0, 8], turn: -0.25, feet: [[-6, 22], [6, -12, 0, -0.6]], r: [[-2, 36, 28], [-1, 0.3, -0.3], [0.2, 0.5, -1]], l: [[20, -6, 50], [1, 0, 0], [0.3, -0.4, -1]], curl: 1, spread: 1.6, flare: 1, back: 0.6, wing: 0.8, tilt: 0.55, hair: [0, 1.5] },
    { lean: 0.3, drop: 6, at: [0, 5], feet: [[-5, 18], [5, -8, 1, -0.3]], r: [[-9, 20, 40], [-1, 0, -0.4], [0, 0.4, -1]], flare: 0.4, back: 0.2, wing: 0.3, tilt: 0.3, curl: 0.6 },
  ],
  // The riposte, on a foe reeling from the parry: the claw driven in straight at its belly; torn up out of it over his
  // head, the body arching back; flung out to his side, shaking the blood off.
  riposte: [
    { lean: 0.4, drop: 6, at: [0, 6], turn: -0.3, feet: [[-5, 20, 0, 0.2], [5, -10, 0, -0.5]], r: [[-4, 40, 58], [-1, 0, -0.3], [0, 1, 0]], l: [[18, -6, 56], [1, 0, 0], [0.3, -0.4, -1]], spread: 0.6, curl: 0, flare: 0.6, back: 0.6, tilt: 0.2, hair: [0, -1] },
    { lean: -0.1, drop: 2, at: [0, 6], turn: 0.1, feet: [[-5, 20], [5, -8, 0, -0.6]], r: [[-8, 26, 102], [-1, 0, 0.3], [0, 0.4, 1]], spread: 2, curl: 0.3, flare: 0.5, back: 0.3, tilt: -0.3, head: [0, -1, 0.5], hair: [0, -1.5] },
    { lean: 0.05, drop: 2, at: [0, 5], turn: 0.4, feet: [[-5, 18], [5, -6, 1.5, -0.3]], r: [[-26, 10, 84], [-0.5, -0.3, -1], [-0.8, 0.3, 0.3]], spread: 1.9, flare: 0.4, side: -0.3, tilt: 0.05, hair: [-1, 0] },
  ],
  // Turning round on the spot (Gait: the view between), toward his left (pivot-0) or his right (pivot-1): the body twisted
  // ahead of the coat, which swings out the other way with the hair and the lantern.
  pivot: [
    { lean: 0.1, drop: 3, turn: -0.45, roll: 0.05, feet: [[-5, 2], [6, -2, 2, -0.3]], flare: 0.35, side: -0.45, back: 0.2, hair: [-2, 0], sway: [-2.5, 0.5], tilt: 0.05 },
    { lean: 0.1, drop: 3, turn: 0.45, roll: -0.05, feet: [[-6, -2, 2, -0.3], [5, 2]], flare: 0.35, side: 0.45, back: 0.2, hair: [2, 0], sway: [2.5, 0.5], tilt: 0.05 },
  ],
  // Setting off (Gait, the first steps from standing): leaning into it off the back foot, the coat, hair and lantern
  // left behind.
  go: [{ lean: 0.28, drop: 3.5, at: [0, 2], feet: [[-4, 10, 4, 0.2], [4, -10, 0, -0.7]], back: 0.6, flare: 0.3, hair: [0, -1.5], sway: [0, -2.5], tilt: 0.12 }],
  // Arriving out of the mist, standing: crouched low, a claw touching the floor ahead, the coat settling round him.
  land: [{ lean: 0.45, drop: 16, at: [0, 2], feet: [[-7, 8], [7, -8, 0, -0.5]], r: [[-9, 22, 12], [-1, 0, 0.2], [0, 0.5, -1]], l: [[12, 6, 30], [1, 0, 0], [0.3, 0, -1]], flare: 0.8, back: -0.3, tilt: -0.1, hair: [0, 1.5], sway: [0, 2] }],
  // Idle, once in a while (Hero.show): a glance aside; the lantern raised to his face, peering into the dark.
  glance: [{ yaw: 0.35, turn: 0.06 }, { yaw: 0.8, turn: 0.12, tilt: 0.02 }],
  lift: [
    { l: [[12, 12, 70], [1, 0, -0.4], [0, 0.3, -1]], yaw: 0.1 },
    { l: [[9, 16, 92], [1, 0, -0.6], [0, 0.4, -1]], yaw: 0.2, tilt: 0.08, lean: 0.03 },
  ],
};

function pose(name, k, view) {
  // Breathing: the chest and shoulders rise, the lantern sways; `breath`, once in a while, a deep one, the chin up.
  if (name === 'idle' || name === 'breath') {
    const deep = name === 'breath', up = deep ? 1.6 : k ? 0.6 : 0, u = (p) => add(p, [0, 0, up]);
    return { ...I, head: u(I.head), neck: u(I.neck), chest: add(I.chest, [0, deep ? 0.8 : 0.3 * k, up]), Sr: u(I.Sr), Sl: u(I.Sl), Er: u(I.Er), El: u(I.El), Wr: u(I.Wr), Wl: u(I.Wl), Kr_: u(I.Kr_), Kl_: u(I.Kl_),
      lanSway: deep ? [0.4, -1] : k ? [0.6, -0.8] : [-0.3, 0.4], tilt: deep ? -0.16 : I.tilt };
  }
  // Stopping: the last step planted, his weight rocking back onto it, the coat and the lantern swinging on ahead.
  if (name === 'halt') return rig({ lean: 0.02, drop: 1.5, feet: [[-5, 5], [5, -5]], back: -0.3, flare: 0.15, sway: [0, 2], tilt: 0.04 }, 'halt');
  const W = WALKS[name];
  if (!W) return rig({ ...ACTS[name][k], ...ACTS[name][k][view] }, `${name}-${k}`);
  // Each foot is planted half the cycle (it slides back along `go` under the hips) and swings ahead along it the other
  // half, lifted; the body sinks onto each foot as it lands.
  const ph = (2 * Math.PI * k) / W.n, bob = 1.5 * Math.cos(2 * ph) - 1.0, [gx, gy] = W.go;
  const feet = [1, -1].map((s, i) => {
    const x = i ? 1 : -1, f = s * Math.sin(ph), lift = W.lift * Math.max(0, s * Math.cos(ph)) ** 1.5;
    const toe = lift < 0.5 ? 0 : name === 'run' || name === 'trudge' ? (f < 0 ? -0.75 : 0.25) : name === 'back' ? (f < 0 ? -0.2 : -0.5) : -0.3;
    // Side-stepping, the trailing foot crosses on the camera's side of the other, so the coat never hides it.
    return [x * 4 + gx * W.step * f, -0.6 + gy * W.step * f + (gx ? (x === -gx ? 3.5 : -2) * (view.startsWith('up') ? -1 : 1) : 0), lift, toe];
  });
  if (name === 'run') { // the heavy stalk: long steps, leaning in, the claw arm against the legs, the lantern lagging, the coat flaring behind
    const P = rig({ lean: 0.11, drop: 2.5 - bob, feet, back: 0.35, flare: 0.3, side: 0.25 * Math.sin(ph), tilt: 0.08, hair: [0.5 * Math.sin(ph), -1] }, `run${k}`);
    const ar = -0.55 * Math.sin(ph), al = 0.12 * Math.sin(ph);
    return Object.assign(P, { Er: swing(P.Er, P.Sr, ar), Wr: swing(P.Wr, P.Sr, ar), Kr_: swing(P.Kr_, P.Sr, ar), El: swing(P.El, P.Sl, al), Wl: swing(P.Wl, P.Sl, al), Kl_: swing(P.Kl_, P.Sl, al), lanSway: [0, -2.2 * Math.cos(ph)] });
  }
  if (name === 'trudge') { // bowed under the blood he carries: hunched, the head low, heavier on each foot, the arms hanging
    const P = rig({ lean: 0.36, drop: 5 - bob * 1.4, feet, back: 0.2, flare: 0.15, side: 0.2 * Math.sin(ph), tilt: 0.35, head: [0, 1.2, -1.2], hair: [0.4 * Math.sin(ph), 0.8] }, `trudge${k}`);
    const ar = -0.3 * Math.sin(ph), al = 0.08 * Math.sin(ph);
    return Object.assign(P, { Er: swing(P.Er, P.Sr, ar), Wr: swing(P.Wr, P.Sr, ar), Kr_: swing(P.Kr_, P.Sr, ar), El: swing(P.El, P.Sl, al), Wl: swing(P.Wl, P.Sl, al), Kl_: swing(P.Kl_, P.Sl, al), lanSway: [0, -1.4 * Math.cos(ph)] });
  }
  // Backing off or side-stepping he faces what he fights: upright, the claw raised on guard, spread; the coat and the
  // lantern lag behind the way he goes.
  const guard = [[-7, 17, 68], [-0.6, -0.3, -1], [0.1, 1, 0.5]];
  return rig({ lean: gy ? -0.03 : 0.05, drop: (gy ? 1.5 : 2.5) - bob * 0.6, at: [0.8 * gx * Math.cos(2 * ph), 0], feet, r: guard, curl: 0.3, spread: 1.4,
    back: gy ? -0.3 : 0.1, flare: 0.2, side: -gx * 0.35, sway: [-gx * 1.5, gy ? 1.5 : -0.5], tilt: 0.02, hair: [-gx * 1.2, -gy * 0.8] }, `${name}${k}`);
}

// The dash's dissolve, on the rendered cell: the body breaks into clotted blood vapour from the feet and its trailing
// side (tx, ty: the trail's way on the sheet), in ragged 2x2 clumps, and wisps stream off the trailing edge; `keep`, a
// sheet point (the lantern) left whole.
function mist(px, amount, tx, ty, keep) {
  const light = [0x5a, 0x0a, 0x10], dark = [0x3e, 0x06, 0x0b], far = [0x26, 0x04, 0x07]; // clotted blood vapour (fx-blood.ts, mockup « A. Sang »)
  let x0 = FW, x1 = 0, y0 = FH, y1 = 0;
  for (let i = 0; i < FW * FH; i++) if (px[i * 4 + 3]) { const x = i % FW, y = (i / FW) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  // The lantern is kept only where it shows (its glass lit), else the body round it would hang there as a clot.
  if (keep && ![0, 1, 2, 3].some((d) => [[d, 0], [-d, 0], [0, d], [0, -d]].some(([dx, dy]) => { const i = ((Math.round(keep[1]) + dy) * FW + Math.round(keep[0]) + dx) * 4; return px[i] + px[i + 1] > 300; }))) keep = null;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2 + 1, hh = (y1 - y0) / 2 + 1, at = (x, y) => (y * FW + x) * 4;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = at(x, y);
    if (!px[i + 3] || (keep && Math.hypot(x - keep[0], y - keep[1]) < 4)) continue;
    const a = amount + ((y - cy) / hh) * 0.35 + ((tx * (x - cx)) / hw + (ty * (y - cy)) / hh) * 0.45 + (h2(x >> 1, y >> 1, 7) - 0.5) * 0.55;
    if (a > 0.95) px[i + 3] = 0;
    else if (a > 0.55) px.set([...(px[i] + px[i + 1] + px[i + 2] > 150 ? light : dark), 200], i);
  }
  const lines = tx ? FH : FW, along = tx ? FW : FH;
  for (let l = 0; l < lines; l++) {
    if (h2(l >> 1, 3, 5) < 0.45) continue;
    const pos = (k) => { const v = (tx || ty) < 0 ? k : along - 1 - k; return tx ? at(v, l) : at(l, v); };
    let k = 0;
    while (k < along && !px[pos(k) + 3]) k++;
    if (k === along) continue;
    const len = Math.min(k, Math.floor(amount * (6 + h2(l >> 1, 9, 5) * 22)));
    for (let j = 1; j <= len; j++) px.set([...(j < 4 ? dark : far), Math.max(0, 190 - j * 9)], pos(k - j));
  }
}

// Every cell of the sheet, a row per view: idle 0-1, run 0-7, then each action's steps.
const ONLY = process.env.ONLY?.split(',');
const NAMES = [['idle', 2], ...Object.entries(WALKS).map(([n, w]) => [n, w.n]), ['halt', 1], ['breath', 1], ...Object.entries(ACTS).map(([n, a]) => [n, a.length])].filter(([n]) => !ONLY || ONLY.includes(n));
const CELLS = Object.keys(VIEWS).flatMap((view) => NAMES.flatMap(([name, n]) => Array.from({ length: n }, (_, k) => [view, name, k])))
  .filter(([view, name, k]) => ACTS[name]?.[k].views?.includes(view) ?? true); // a step drawn for some views only
const COLS = Math.ceil(CELLS.length / (4 * Object.keys(VIEWS).length)) || 6; // four rows per view: the sheet stays under 4096 px wide
CELLS.push(...WAKE.filter(([name]) => !ONLY || ONLY.includes(name.split('-')[0])).map(([name, make]) => [name, make])); // after them, each its own scene (grand/wake.mjs)

function scene(view, name, k) {
  if (typeof name === 'function') {
    const { objects, row, lights, lamp, eyes } = name(rig, ACTS), at = (p) => project(cam, ...p, -row);
    return { sc: { W: FW, H: FH, cam, off: -row, objects, lights, env: null, ambient: L('#1a1c1e').map((v) => v * 0.6) }, lamp: at(lamp), eyes: eyes.map(at) };
  }
  const yaw = VIEWS[view], behind = view.startsWith('up') ? 1 : view === 'side' ? 0.5 : 0, h = hero({ ...pose(name, k, view), behind }), c = Math.cos(yaw), s = Math.sin(yaw), l = h.P._lantern;
  const lan = [CX + c * l[0] - s * l[1], s * l[0] + c * l[1], l[2]];
  const lights = [
    { p: lan, c: L('#d0cc78'), I: 3.6, r0: 24, R: 95, pad: 3.6, soft: 5 },
    { p: [CX + 30, -60, 75], c: L('#8098a2'), I: 10.5, r0: 90, R: 260, soft: 10 }, // the cold rim from behind (a touch up: his edge against the dark)
    { p: [CX - 70, 70, 140], c: L('#a08a70'), I: 0.9 - 0.3 * behind, r0: 130, R: 420, soft: 12 },
    // His back, black on black: a cold light raking it from high on the right draws the shoulders, the folds and the hem;
    // the lantern's pool on the floor sends its green back up the side it is held on.
    ...(behind ? [
      { p: [CX + 95, 45, 150], c: L('#8098a2'), I: 0.65 * behind, r0: 130, R: 420, soft: 8, body: true },
      { p: [lan[0] - 10, lan[1] + 26, 22], c: L('#d0cc78'), I: 0.8 * behind, r0: 16, R: 60, soft: 6, body: true },
    ] : []),
  ];
  const objects = [{ name: 'hero', pos: [CX, 0, 0], yaw, sdf: h.sdf, mat: h.mat, bounds: h.bounds, id: 1, step: 0.6 }];
  const on = (q) => project(cam, CX + c * q[0] - s * q[1], s * q[0] + c * q[1], q[2], -SOLE); // a model point on the cell
  return { sc: { W: FW, H: FH, cam, off: -SOLE, objects, lights, env: null, ambient: L('#1a1c1e').map((v) => v * 0.6) }, lamp: project(cam, ...lan, -SOLE),
    eyes: h.P._eyes.map(on), profile: on(h.P._hp(-1.5, 4.4, 0)), claw: h.P.clawGlow ? on(h.P.Kr_) : undefined };
}

if (isMainThread) {
  for (const [view, name, k] of CELLS) if (k !== undefined) pose(name, k, view); // warns of a hand or foot out of reach
  const t0 = Date.now(), N = Math.min(availableParallelism(), 8);
  const done = await Promise.all(Array.from({ length: N }, (_, w) => new Promise((res, rej) => {
    const wk = new Worker(new URL(import.meta.url), { workerData: { w, N } });
    wk.on('message', res);
    wk.on('error', rej);
  })));
  const all = new Map(done.flat().map((f) => [f.i, f]));
  const W = FW * COLS, H = FH * Math.ceil(CELLS.length / COLS), rgba = new Uint8ClampedArray(W * H * 4), frames = {};
  for (const [i, [view, name, k]] of CELLS.entries()) {
    const half = (p) => p.map((v) => Math.round(v * 2) / 2), f = all.get(i), ox = (i % COLS) * FW, oy = Math.floor(i / COLS) * FH;
    const at = { cell: i, lamp: half(f.lamp), ...(f.eyes.length ? { eyes: f.eyes.map(half) } : {}), ...(f.claw ? { claw: half(f.claw) } : {}) };
    for (let y = 0; y < FH; y++) rgba.set(f.px.subarray(y * FW * 4, (y + 1) * FW * 4), ((oy + y) * W + ox) * 4);
    // The game's frame names (Hero.show): idle and blink 0-3 on the two breaths, run0-7, back0-5, strafer0-5,
    // strafel0-5, halt0, dash0-2, the steps of the others as <action>-<step> (breath-0 too).
    if (name === 'idle') for (const n of [`idle${2 * k}`, `idle${2 * k + 1}`, `blink${2 * k}`, `blink${2 * k + 1}`]) frames[`${view}-${n}`] = at;
    else if (k === undefined) frames[view] = at;
    else frames[`${view}-${name}${WALKS[name] || name === 'dash' || name === 'halt' ? '' : '-'}${k}`] = at;
  }
  if (ONLY) { // on grey, to see the silhouettes
    for (let p = 0; p < W * H; p++) if (!rgba[p * 4 + 3]) rgba.set([70, 70, 74, 255], p * 4);
    writePNG('shots/grand-preview.png', rgba, W, H, 3);
    writeFileSync('shots/grand-preview.json', JSON.stringify({ FW, FH, COLS, FRAMES: frames })); // (its cells, x3)
    console.log(`shots/grand-preview.png: ${ONLY} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    process.exit(0);
  }
  writePNG('src/grand-hero.png', rgba, W, H);
  writeFileSync('src/grand.data.ts', `// Generated by tools/art/grand-hero.gen.mjs: edit the model there, not this table.
// The hero's sheet (src/grand-hero.png): FW x FH cells, ${COLS} per row; each game frame's cell and its
// lantern glass centre (sheet px, where dark.ts hangs his light), the eyes that show and, smouldering (the charge), the
// claw hand. Soles on row ${SOLE}, centred on column ${CX}.
// GAIT: each walk's frames and the room px walked across the floor per cycle (the planted foot's travel: two steps of
// 2 x step model units, a model unit half a room px), and SQUASH, how much shorter the floor is up and down the screen.
export const FW = ${FW}, FH = ${FH}, COLS = ${COLS}, SOLE = ${SOLE}, SQUASH = ${Math.round(cam.s * 1000) / 1000};
export const GAIT: Record<string, { n: number; stride: number }> = ${JSON.stringify(Object.fromEntries(Object.entries(WALKS).map(([w, { n, step }]) => [w, { n, stride: 2 * step }])))};
export const FRAMES: Record<string, { cell: number; lamp: [number, number]; eyes?: [number, number][]; claw?: [number, number] }> = ${JSON.stringify(frames)};
`);
  console.log(`src/grand-hero.png ${W}x${H}, ${CELLS.length} cells, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
} else {
  const { w, N } = workerData, out = [];
  for (let i = w; i < CELLS.length; i += N) {
    const [view, name, k] = CELLS[i], { sc, lamp, eyes, profile, claw } = scene(view, name, k), img = render(sc);
    // The eyes that show (their embers rendered within a px of where they project), for Hero.show's glow over the dark.
    const seen = eyes.filter(([x, y]) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => { const e = img.emis[(Math.round(y) + dy) * FW + Math.round(x) + dx]; return e > 0.8 && e < 1.6; })));
    // Side-on the socket hides it from the camera: his near eye glows at the brow's edge anyway (where it shows by day).
    if (!seen.length && view === 'side' && !ACTS[name]?.[k].mist && img.oid[Math.round(profile[1]) * FW + Math.round(profile[0])] >= 0) seen.push(profile);
    const px = post(img, { exposure: 3.2, vignette: 0, desat: 0.15, ...(view.startsWith('up') || view === 'side' ? { grain: 0, dither: 0 } : { grain: 0.004, dither: 0.015 }) });
    for (let p = 0; p < FW * FH; p++) px[p * 4 + 3] = img.oid[p] >= 0 ? 255 : 0;
    // The trail streams away from where he goes: left of the side view (he faces right), up the screen facing down.
    // Rising (death), the vapour streams up off him and the lantern stays.
    const m = ACTS[name]?.[k];
    if (m?.rise) mist(px, m.mist, 0, -1, lamp);
    else if (m?.mist) mist(px, m.mist, view.endsWith('side') ? -1 : 0, { down: -1, up: 1 }[view] ?? 0);
    out.push({ i, px, lamp, eyes: seen, claw });
  }
  parentPort.postMessage(out);
}
