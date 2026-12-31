import { COMMON, MEN } from "./common.ts";

/**
 * Turns what the recording says about a man into bones.
 *
 * Nothing here is a canned clip. A pose is where the hips, chest, feet, shield and weapon want to be; the limbs are
 * then solved to reach them. That is what lets a blade meet the man it was recorded as hitting, feet stay planted at
 * any walking speed, and tiredness or fear bend every movement at once.
 *
 * Man space: +x his right, +y ahead of him, +z up, origin on the ground beneath him.
 */
export const POSE = /* wgsl */ `
${COMMON}
${MEN}
struct Blow { land: f32, other: u32, info: u32, windup: f32 };   // info: means | result << 8 | turn << 16 | part << 24
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> men: array<Man>;
@group(0) @binding(2) var<storage, read> placed: array<Placed>;
@group(0) @binding(3) var<storage, read> gave: array<Blow>;       // two for each man: last and next blow given
@group(0) @binding(4) var<storage, read> took: array<Blow>;       // two for each man: last and next blow received
@group(0) @binding(5) var<storage, read> jobs: array<vec2u>;      // man, slot | horse << 31
@group(0) @binding(6) var<storage, read_write> bones: array<vec4f>;
@group(0) @binding(7) var<storage, read> kinds: array<vec4u>;     // weapon, shield, mounted (2: on an elephant, 3: in a chariot), missile (2: a bow)

const PI = 3.14159265;
const NONE = 0xffffffffu;
const J_PELVIS = vec3f(0.0, 0.0, 0.95);
const J_SPINE = vec3f(0.0, 0.0, 1.05);
const J_CHEST = vec3f(0.0, -0.01, 1.20);
const J_HEAD = vec3f(0.0, -0.01, 1.50);
const SHOULDER = vec3f(0.185, 0.0, 1.42);
const ARM = vec3f(0.5227, 0.0, -0.8525);
const HIP = vec3f(0.095, 0.0, 0.92);
const KNEE = vec3f(0.105, 0.012, 0.50);
const ANKLE = vec3f(0.108, -0.012, 0.085);
const UPPER = 0.28; const FORE = 0.25; const PALM = 0.078;
const THIGH = 0.4203; const SHIN = 0.4157;

// weapons
const SWORD = 0u; const SPEAR = 1u; const CUTTER = 2u; const SLING = 3u; const DART = 4u; const POLE = 5u; const HORN = 6u; const CARNYX = 7u; const BOW = 8u; const LANCE = 9u; const PIKE = 10u;

struct Pose {
  hip: vec3f, hipYaw: f32,
  lean: f32, tilt: f32, twist: f32, crouch: f32,       // chest forward, chest sideways, chest turn against the hips, the right shoulder going forward
  look: vec2f, breathe: f32, spare: f32,               // head turn, head nod
  footL: vec4f,                                        // ankle x, y, height, turn
  footR: vec4f,
  heel: vec2f, shieldTurn: f32, shieldTip: f32,        // heels lifted; shield turned left, tipped back
  shield: vec3f, shieldRoll: f32,                      // board centre from the chest joint
  hand: vec3f, handFree: f32,                          // right grip from the chest joint
  aim: vec3f, spare2: f32,                             // where the weapon points
};
fn blendPose(a: Pose, b: Pose, t: f32) -> Pose {
  var r: Pose;
  r.hip = mix(a.hip, b.hip, t); r.hipYaw = mix(a.hipYaw, b.hipYaw, t);
  r.lean = mix(a.lean, b.lean, t); r.tilt = mix(a.tilt, b.tilt, t); r.twist = mix(a.twist, b.twist, t); r.crouch = mix(a.crouch, b.crouch, t);
  r.look = mix(a.look, b.look, t); r.breathe = mix(a.breathe, b.breathe, t);
  r.footL = mix(a.footL, b.footL, t); r.footR = mix(a.footR, b.footR, t); r.heel = mix(a.heel, b.heel, t);
  r.shield = mix(a.shield, b.shield, t); r.shieldTurn = mix(a.shieldTurn, b.shieldTurn, t); r.shieldTip = mix(a.shieldTip, b.shieldTip, t);
  r.shieldRoll = mix(a.shieldRoll, b.shieldRoll, t);
  r.hand = mix(a.hand, b.hand, t); r.handFree = mix(a.handFree, b.handFree, t);
  r.aim = normalize(mix(a.aim, b.aim, t) + vec3f(0.0, 0.0001, 0.0));
  return r;
}

fn rotX(a: f32) -> mat3x3f { let c = cos(a); let s = sin(a); return mat3x3f(vec3f(1, 0, 0), vec3f(0, c, s), vec3f(0, -s, c)); }
fn rotY(a: f32) -> mat3x3f { let c = cos(a); let s = sin(a); return mat3x3f(vec3f(c, 0, -s), vec3f(0, 1, 0), vec3f(s, 0, c)); }
fn rotZ(a: f32) -> mat3x3f { let c = cos(a); let s = sin(a); return mat3x3f(vec3f(c, s, 0), vec3f(-s, c, 0), vec3f(0, 0, 1)); }
/** Axes with the second along d and the third as near to r as it can be. */
fn axes(d: vec3f, r: vec3f) -> mat3x3f {
  let z = normalize(r - d * dot(r, d) + vec3f(1e-5, 2e-5, 1e-5));
  return mat3x3f(cross(d, z), d, z);
}
fn turnTo(fromDir: vec3f, fromRef: vec3f, toDir: vec3f, toRef: vec3f) -> mat3x3f {
  return axes(toDir, toRef) * transpose(axes(fromDir, fromRef));
}
struct Limb { a: vec3f, k: vec3f, t: vec3f, pole: vec3f };
fn solve(a: vec3f, t0: vec3f, l1: f32, l2: f32, pole: vec3f) -> Limb {
  var d = t0 - a; let full = l1 + l2 - 0.004;
  let len = max(length(d), 0.02); let dir = d / len; let l = clamp(len, abs(l1 - l2) + 0.02, full);
  let x = (l1 * l1 - l2 * l2 + l * l) / (2.0 * l);
  let h = sqrt(max(l1 * l1 - x * x, 0.0));
  let p = normalize(pole - dir * dot(pole, dir) + vec3f(1e-5, 1e-5, 0.0));
  return Limb(a, a + dir * x + p * h, a + dir * l, p);
}

var<private> base: u32;
var<private> root: mat3x3f;
var<private> rootPos: vec3f;
/** How far a pike is drawn out: figures hold no length beyond an arm's reach of 2.6 m. */
const DRAWN = 1.62;
var<private> piker: bool = false;
fn put(b: u32, r: mat3x3f, joint: vec3f, at: vec3f) {
  var m = root * r; let p = root * at + rootPos - m * joint;
  if (piker && b == 17u) { m[1] *= DRAWN; }
  let i = base + b * 3u;
  bones[i] = vec4f(m[0].x, m[1].x, m[2].x, p.x);
  bones[i + 1u] = vec4f(m[0].y, m[1].y, m[2].y, p.y);
  bones[i + 2u] = vec4f(m[0].z, m[1].z, m[2].z, p.z);
}

/** Speed along with the step it needs. A stride is one left and one right step. */
fn strideOf(v: f32) -> f32 { return 0.62 + 0.62 * v; }

struct Step { at: vec4f, heel: f32, load: f32 };
fn stepOf(phase: f32, v: f32, dir: vec2f, side: f32, wide: f32) -> Step {
  let run = ramp(1.9, 3.0, v);
  let duty = mix(0.61, 0.37, run);
  let len = strideOf(v) * duty;
  let p = fract(phase);
  var along: f32; var lift = 0.0; var heel = 0.0; var load = 1.0;
  if (p < duty) {
    let s = p / duty; along = len * (0.5 - s);
    heel = mix(0.22 * (1.0 - smooth01(s * 5.0)) * (1.0 - run), 0.0, 0.0) * -1.0 + ramp(0.62, 1.0, s) * mix(0.62, 0.9, run);
  } else {
    let s = (p - duty) / (1.0 - duty); let e = smooth01(s);
    along = len * (e - 0.5); load = 0.0;
    lift = sin(PI * pow(s, 0.8)) * mix(0.10, 0.30, run) * clamp(v * 1.2, 0.35, 1.0);
    heel = mix(mix(0.62, 0.9, run) * (1.0 - smooth01(s * 1.7)), -0.22 * (1.0 - run), ramp(0.55, 1.0, s));
  }
  let out = side * (wide - 0.03 * run);
  return Step(vec4f(out + dir.x * along, dir.y * along - 0.02, ANKLE.z + lift + max(heel, 0.0) * 0.10, side * 0.10), heel, load);
}

/** Standards and trumpets are never weapons: they stay up, whatever the rest of him is doing. */
fn carrying(p0: Pose, w: u32, s: f32) -> Pose {
  var p = p0;
  if (w == POLE) { p.hand = vec3f(0.27, 0.24, 0.02); p.aim = normalize(vec3f(0.02 * (s - 0.5), 0.07, 1.0)); }
  if (w == CARNYX) { p.hand = vec3f(0.24, 0.24, -0.08); p.aim = normalize(vec3f(0.05, 0.10, 1.0)); }
  if (w == HORN) { p.hand = vec3f(0.27, 0.16, -0.22); p.aim = normalize(vec3f(-0.55, 0.45, 0.60)); }
  return p;
}

/** Standing easy: weight on one leg, shield low, weapon at rest. */
fn easy(w: u32, s0: f32, s1: f32, s2: f32) -> Pose {
  var p: Pose; let hipSide = select(-1.0, 1.0, s0 > 0.5);
  let swayT = sin(F.sway * (0.35 + 0.2 * s1) + s0 * 40.0);
  p.hip = vec3f(0.028 * hipSide + 0.008 * swayT, 0.0, 0.925); p.hipYaw = (s1 - 0.5) * 0.25;
  p.lean = 0.02 + 0.02 * s2; p.tilt = -0.045 * hipSide; p.twist = (s2 - 0.5) * 0.18;
  p.look = vec2f((s2 - 0.5) * 0.8 + 0.25 * sin(F.sway * 0.23 + s1 * 50.0), 0.04 * swayT);
  p.footL = vec4f(-0.13 - 0.03 * s1, 0.05 * (s2 - 0.3) + select(0.07, 0.0, hipSide < 0.0), ANKLE.z, -0.22 - 0.2 * s0);
  p.footR = vec4f(0.13 + 0.03 * s2, 0.05 * (s1 - 0.5) + select(0.0, 0.07, hipSide < 0.0), ANKLE.z, 0.25 + 0.2 * s1);
  p.shield = vec3f(-0.31, 0.10, -0.54 + 0.03 * s0); p.shieldTurn = 1.05 + 0.2 * s2; p.shieldTip = 0.04;
  p.hand = vec3f(0.27, 0.04, -0.38); p.aim = normalize(vec3f(0.05, 0.75, -0.66));
  if (w == SPEAR) { p.hand = vec3f(0.31, 0.17, -0.12 + 0.05 * s1); p.aim = normalize(vec3f(0.06 * (s0 - 0.5), 0.05 + 0.08 * s2, 1.0)); }
  if (w == DART) { p.hand = vec3f(0.29, 0.14, -0.20); p.aim = normalize(vec3f(0.05, 0.25, 1.0)); }
  if (w == SLING) { p.hand = vec3f(0.26, 0.06, -0.36); p.aim = vec3f(0, 1, 0); }
  if (w == BOW) { p.shield = vec3f(-0.29, 0.20, -0.36); p.shieldTurn = 0.5; p.shieldTip = 0.30; p.hand = vec3f(0.20, 0.20, -0.30); p.aim = normalize(vec3f(-0.75, 0.55, -0.20)); }
  return carrying(p, w, s2);
}

/** On guard: left foot forward, knees bent, everything behind the shield. */
fn guard(w: u32, long: bool, s0: f32, s1: f32, s2: f32, tired: f32) -> Pose {
  var p: Pose;
  let bob = sin(F.sway * (1.5 + 0.9 * s1) + s0 * 60.0); let slow = sin(F.sway * (0.55 + 0.3 * s2) + s1 * 60.0);
  p.hip = vec3f(0.02 * slow, 0.05 + 0.02 * bob, 0.845 - 0.05 * s2); p.hipYaw = 0.42;
  p.lean = 0.27 + 0.12 * s1 + 0.12 * tired; p.tilt = 0.02 * slow; p.twist = -0.12 + 0.05 * slow;
  p.look = vec2f(-0.25 + 0.05 * slow, 0.06 - 0.05 * tired);
  p.footL = vec4f(-0.12, 0.26 + 0.05 * s0, ANKLE.z, -0.05); p.footR = vec4f(0.15, -0.24 - 0.06 * s1, ANKLE.z + 0.02, 0.65); p.heel = vec2f(0.0, 0.25);
  let drop = 0.10 * tired + 0.03 * (s2 - 0.5);
  if (long) { p.shield = vec3f(-0.05, 0.40 + 0.03 * bob, -0.27 - drop); p.shieldTurn = 0.12; p.shieldTip = -0.03 + 0.05 * bob; }
  else { p.shield = vec3f(-0.10, 0.47 + 0.05 * bob, -0.04 - drop * 1.2); p.shieldTurn = 0.10 + 0.12 * slow; p.shieldTip = 0.05; }
  p.hand = vec3f(0.32, -0.05 + 0.03 * bob, -0.28); p.aim = normalize(vec3f(-0.06, 1.0, 0.18 + 0.2 * (s1 - 0.4)));
  if (w == CUTTER) {                                    // a long blade waits over the shoulder, or point up before him once the arm is weary
    if (s2 + 0.5 * tired < 0.75) { p.hand = vec3f(0.31, 0.02 + 0.02 * bob, 0.24); p.aim = normalize(vec3f(-0.06 + 0.3 * (s0 - 0.5), -0.40 - 0.4 * s1, 0.90)); p.twist -= 0.22; }
    else { p.hand = vec3f(0.27, 0.24, -0.12 - 0.08 * tired); p.aim = normalize(vec3f(-0.12, 0.72, 0.68)); }
  }
  if (w == SPEAR) {
    if (s2 > 0.45) { p.hand = vec3f(0.27, -0.02 + 0.03 * bob, 0.22 - 0.16 * tired); p.aim = normalize(vec3f(-0.09, 1.0, -0.09)); }
    else { p.hand = vec3f(0.28, 0.03 + 0.03 * bob, -0.26); p.aim = normalize(vec3f(-0.08, 1.0, 0.13)); }
  }
  if (w == DART) { p.hand = vec3f(0.30, 0.03, -0.02); p.aim = normalize(vec3f(-0.03 + 0.1 * (s2 - 0.5), 0.55 + 0.3 * s1, 0.80)); }
  if (w == SLING) { p.hand = vec3f(0.24, 0.18, -0.20); p.aim = vec3f(0, 1, 0); }
  if (w == BOW) { p.shield = vec3f(-0.14, 0.46, -0.16); p.shieldTurn = 0.2; p.shieldTip = 0.10; p.hand = vec3f(-0.02, 0.32, -0.16); p.aim = normalize(vec3f(-0.20, 0.96, -0.05)); p.lean *= 0.5; }
  return carrying(p, w, s2);
}

/** What a man on guard does between blows: tests the other with a half thrust, looks over the rim, shifts his feet, lets his arms hang a moment. Nothing here touches anyone. */
fn restless(p0: Pose, w: u32, long: bool, s0: f32, s1: f32, tired: f32, watching: bool) -> Pose {
  var p = p0; let clock = F.sway / (2.1 + 1.6 * s1 + 1.4 * tired) + s0 * 100.0; let beat = floor(clock); let t = fract(clock); let pick = hash1(u32(beat) * 31u + u32(s1 * 9999.0));
  let swell = ramp(0.0, 0.30, t) * (1.0 - ramp(0.55, 0.95, t)); let snap = ramp(0.10, 0.20, t) * (1.0 - ramp(0.24, 0.50, t));
  if (pick < 0.26 && watching && w <= SPEAR) {          // a feint
    p.hand += vec3f(-0.05, 0.24, 0.05) * snap; p.twist += 0.26 * snap; p.hip += vec3f(0.0, 0.07, -0.02) * snap; p.lean += 0.08 * snap; if (w == CUTTER) { p.aim = normalize(mix(p.aim, vec3f(-0.1, 0.7, 0.7), 0.6 * snap)); }
  } else if (pick < 0.46) {                             // up on the board, eyes over the rim
    p.shield += vec3f(0.02, 0.05, select(0.10, 0.15, long)) * swell; p.shieldTip += 0.10 * swell; p.hip.z -= 0.06 * swell; p.look.y += 0.10 * swell; p.shieldTurn += 0.20 * (s0 - 0.5) * swell;
  } else if (pick < 0.68) {                             // finds better footing
    let side = select(-1.0, 1.0, fract(pick * 37.0) > 0.5); let l = sin(clamp(t / 0.35, 0.0, 1.0) * PI); let r = sin(clamp((t - 0.38) / 0.35, 0.0, 1.0) * PI);
    p.footL += vec4f(0.03 * side * l, 0.04 * l, 0.07 * l, 0.0); p.footR += vec4f(0.03 * side * r, -0.03 * r, 0.07 * r, 0.1 * r); p.hip += vec3f(0.05 * side * swell, 0.0, -0.02 * swell); p.tilt += 0.05 * side * swell;
  } else if (pick < 0.68 + 0.26 * tired) {              // breath before pride
    p.shield.z -= 0.14 * swell; p.hand = mix(p.hand, vec3f(0.27, 0.10, -0.36), 0.7 * swell); if (w <= CUTTER) { p.aim = normalize(mix(p.aim, vec3f(0.0, 0.7, -0.6), 0.7 * swell)); } p.lean += 0.14 * swell; p.look.y += 0.20 * swell; p.hip.z += 0.02 * swell;
  } else if (pick > 0.93) { p.look.x += select(-0.9, 0.9, s0 > 0.5) * swell; }      // are the others still there?
  return p;
}

fn pinned(w: u32, long: bool, s0: f32, s1: f32, s2: f32) -> Pose {
  var p = guard(w, long, s0, s1, s2, 0.4); let push = sin(F.sway * (0.8 + s0 * 0.5) + s1 * 40.0);
  p.hip = vec3f(0.03 * push, 0.02 * push, 0.905); p.hipYaw = 0.12 * push; p.lean = 0.05 + 0.05 * push; p.tilt = 0.06 * sin(F.sway * 0.7 + s2 * 30.0);
  p.footL = vec4f(-0.10, 0.10, ANKLE.z, -0.1); p.footR = vec4f(0.11, -0.09, ANKLE.z, 0.3); p.heel = vec2f(0.0, 0.15 + 0.15 * s0);
  p.shield = vec3f(-0.07, 0.25, select(-0.06, -0.17, long)); p.shieldTurn = 0.05 + 0.1 * push;
  p.look = vec2f(0.7 * sin(F.sway * 0.45 + s1 * 60.0), -0.22 - 0.12 * s2);
  if (s2 > 0.55) { p.hand = vec3f(0.20, 0.05, 0.36); p.aim = normalize(vec3f(0.12, 0.35, 0.93)); }
  else { p.hand = vec3f(0.21, 0.02, -0.33); p.aim = normalize(vec3f(-0.05, 0.35, -0.93)); }
  if (w == SPEAR) { p.hand = vec3f(0.22, 0.10, 0.12); p.aim = normalize(vec3f(0.03, 0.12, 1.0)); }
  return carrying(p, w, s2);
}

fn walking(p0: Pose, v: f32, phase: f32, dir: vec2f, w: u32, s0: f32, s1: f32, panic: f32, tired: f32, wide: f32) -> Pose {
  var p = p0; let run = ramp(1.9, 3.0, v); let k = ramp(0.08, 0.45, v);
  let l = stepOf(phase, v, dir, -1.0, wide); let r = stepOf(phase + 0.5, v, dir, 1.0, wide);
  var q = p; q.footL = l.at; q.footR = r.at; q.heel = vec2f(l.heel, r.heel);
  let c = cos(phase * 2.0 * PI); let d = cos(phase * 4.0 * PI + 0.6);
  q.hip = vec3f(-0.018 * sin(phase * 2.0 * PI), 0.0, mix(0.915 - 0.015 * d, 0.875 + 0.035 * d, run) - 0.02 * tired);
  q.hipYaw = p.hipYaw * 0.25 - 0.13 * c * dir.y; q.twist = p.twist * 0.4 - 0.22 * c * dir.y;
  q.lean = p.lean * 0.5 + 0.04 + 0.03 * v * dir.y + 0.10 * tired + 0.10 * panic; q.tilt = 0.02 * sin(phase * 2.0 * PI);
  q.look = vec2f(p.look.x * 0.5, 0.05 * tired);
  q.shield = p.shield + vec3f(0.0, 0.035 * c * (1.0 + run), 0.018 * d * (1.0 + run));
  q.hand = p.hand + vec3f(0.0, 0.10 * c * (1.0 + run), 0.03 * abs(c) + 0.10 * run);
  if (w == SPEAR || w >= DART) { q.hand = p.hand + vec3f(0.0, 0.04 * c, 0.02 * d); }
  return blendPose(p, q, k);
}

/** Running for his life: shield gone or trailing, arms pumping, looking back. */
fn flight(p0: Pose, phase: f32, s0: f32, s1: f32) -> Pose {
  var p = p0; let c = cos(phase * 2.0 * PI);
  p.lean = 0.30 + 0.12 * s0; p.hand = vec3f(0.26, 0.10 + 0.27 * c, -0.20 + 0.12 * abs(c)); p.aim = normalize(vec3f(0.1, 0.8 * c, 0.6));
  p.shield = vec3f(-0.33, 0.06 - 0.20 * c, -0.32); p.shieldTurn = 1.25; p.shieldTip = 0.35;
  let back = ramp(0.55, 0.9, sin(F.sway * 0.9 + s1 * 60.0)); p.look = vec2f(mix(0.1, select(-1.5, 1.5, s0 > 0.5), back), 0.1); p.twist = p.twist + back * select(0.35, -0.35, s0 > 0.5);
  return p;
}

/** One blow, timed so that the point arrives exactly at t = 0. */
fn strike(p0: Pose, t: f32, means: u32, w: u32, to: vec3f, s0: f32, s1: f32, quick: f32) -> Pose {
  let windup = select(select(0.46, 0.58, w == CUTTER || means == 1u), quick + 0.12, quick > 0.0);
  let coil = ramp(-windup, -0.17, t) * (1.0 - ramp(-0.17, 0.0, t));
  let drive = ramp(-0.17, 0.0, t) * (1.0 - ramp(0.10, 0.58, t));
  var a = p0; var b = p0; let high = to.z;      // to: the point struck, from the chest joint
  let dir = normalize(to + vec3f(0.0, 0.0001, 0.0));
  if (means == 9u) {                                     // a shove with the whole weight behind the board
    a.shield = p0.shield + vec3f(0.02, -0.20, 0.0); a.lean = p0.lean - 0.06; a.twist = p0.twist - 0.20; a.hip = p0.hip + vec3f(0.0, -0.08, -0.05);
    b = p0; b.shield = vec3f(0.0, min(length(to.xy) - 0.12, 0.62), p0.shield.z + 0.10); b.shieldTurn = 0.0; b.shieldTip = -0.22; b.lean = p0.lean + 0.34; b.twist = -0.30; b.hip = p0.hip + vec3f(0.0, 0.20, -0.07);
    b.hand = p0.hand + vec3f(0.03, -0.16, 0.05); b.look = vec2f(0.1, 0.30); b.footL = p0.footL + vec4f(0.0, 0.14, 0.0, 0.0); b.heel = vec2f(0.0, 0.6);
    return blendPose(blendPose(p0, a, coil), b, drive);
  }
  if (means == 1u) {
    let side = select(1.0, -0.4, s0 > 0.72);
    a.hand = vec3f(0.30 * side + 0.05, -0.12, 0.40); a.aim = normalize(vec3f(0.35 * side, -0.60, 0.72)); a.twist = p0.twist - 0.42; a.lean = p0.lean - 0.10;
    a.hip = p0.hip + vec3f(0.0, -0.05, 0.02);
    b.hand = dir * 0.50 + vec3f(0.05, 0.0, 0.04); b.aim = normalize(vec3f(-0.30 * side, 0.92, -0.16)); b.twist = p0.twist + 0.62; b.lean = p0.lean + 0.20; b.hip = p0.hip + vec3f(0.0, 0.13, -0.05);
  } else if (w == SPEAR) {
    let over = select(-1.0, 1.0, p0.hand.z > 0.0);
    a.hand = p0.hand + vec3f(0.03, -0.24, 0.06 * over); a.twist = p0.twist - 0.32; a.lean = p0.lean - 0.05; a.hip = p0.hip + vec3f(0.0, -0.05, 0.0);
    let shoulder = vec3f(0.17, 0.05, 0.18); let along = normalize(to - shoulder);
    b.twist = p0.twist + 0.50; b.hand = rotZ(-b.twist * 0.35) * (shoulder + along * 0.52); b.aim = along; b.lean = p0.lean + 0.18; b.hip = p0.hip + vec3f(0.0, 0.14, -0.04);
    a.aim = normalize(mix(p0.aim, along, 0.6));
  } else {
    a.hand = vec3f(0.33, -0.20, -0.24 + 0.12 * high); a.twist = p0.twist - 0.45; a.lean = p0.lean + 0.02; a.hip = p0.hip + vec3f(0.0, -0.06, -0.02);
    let shoulder = vec3f(0.17, 0.08, 0.16); let along = normalize(to - shoulder);
    a.aim = normalize(vec3f(-0.12, 1.0, 0.05 + 0.2 * high)); b.twist = p0.twist + 0.68; b.hand = shoulder + along * 0.50; b.aim = normalize(to - b.hand + vec3f(0.0, 0.15, 0.0)); b.hand = rotZ(-b.twist * 0.35) * b.hand;
    b.lean = p0.lean + 0.18; b.hip = p0.hip + vec3f(0.02, 0.17, -0.06);
  }
  // the shield clears the path of the blow and the rear foot drives it
  a.shield = p0.shield + vec3f(0.02, 0.03, 0.03); b.shield = p0.shield + vec3f(-0.13, -0.10, -0.03); b.shieldTurn = p0.shieldTurn + 0.45;
  b.footL = p0.footL + vec4f(0.0, 0.10, 0.0, 0.0); b.heel = p0.heel + vec2f(0.0, 0.40); b.footR = p0.footR + vec4f(0.0, 0.05, 0.05, 0.2); b.look = vec2f(p0.look.x * 0.4 - 0.3, 0.05);
  return blendPose(blendPose(p0, a, coil), b, drive);
}

/** Nock, draw to the cheek with the whole back, hold a breath, loose, reach for the next. t = 0 as the arrow leaves. yaw is the way he shoots from the way he sits or stands, clockwise. */
fn loose(p0: Pose, t: f32, s0: f32, yaw: f32, mounted: bool) -> Pose {
  var a = p0; let up = 0.34 + 0.10 * (s0 - 0.5); let u = vec2f(sin(yaw), cos(yaw)); let r = vec2f(u.y, -u.x);
  a.twist = -clamp(yaw + 0.85, -2.1, 2.1); a.lean = -0.04; a.look = vec2f(yaw + a.twist * 0.35, -0.10);
  if (!mounted) { a.hipYaw = 0.75; a.hip = p0.hip + vec3f(0.0, -0.02, 0.0); a.footL = vec4f(-0.10, 0.22, ANKLE.z, -0.2); a.footR = vec4f(0.14, -0.20, ANKLE.z, 1.1); a.heel = vec2f(0.0); }
  let bow = vec3f(u * 0.60 + r * 0.02, up - 0.02); let dir = normalize(vec3f(u, 0.28)); let string = vec3f(u * 0.02 + r * 0.13, 0.18);
  a.shield = rotZ(-a.twist * 0.5) * bow; a.shieldTurn = -yaw; a.shieldTip = -0.30; a.shieldRoll = 0.12;
  a.hand = rotZ(-a.twist * 0.35) * (bow - dir * 0.20); a.aim = dir;
  var b = a; b.hand = rotZ(-a.twist * 0.35) * string; b.aim = normalize(bow + vec3f(0.0, 0.0, 0.02) - string);
  let raise = ramp(-1.5, -1.0, t) * (1.0 - ramp(0.45, 1.0, t)); let draw = ramp(-1.0, -0.30, t) * (1.0 - ramp(0.0, 0.05, t));
  var p = blendPose(blendPose(p0, a, raise), b, draw);
  let after = ramp(0.0, 0.05, t) * (1.0 - ramp(0.25, 0.6, t)); p.hand = mix(p.hand, rotZ(-a.twist * 0.35) * vec3f(r * 0.30 - u * 0.12, 0.20), after); p.shield.z -= 0.05 * after;
  return p;
}

/** The long lance of an armoured rider, in both hands across the horse's neck: upright on the march, level at the gallop. */
fn lanced(p0: Pose, level: f32) -> Pose {
  var p = p0; p.aim = normalize(mix(vec3f(-0.10, 0.42, 0.90), vec3f(-0.20, 1.0, 0.02), level)); p.hand = mix(vec3f(0.22, 0.10, -0.28), vec3f(0.24, -0.10, -0.24), level);
  p.twist = p0.twist * 0.3 + 0.10 * level; p.lean = p0.lean + 0.10 * level; return grasped(p);
}
/** Puts the left hand on the same shaft. */
fn grasped(p0: Pose) -> Pose {
  var p = p0; p.shield = rotZ(-p.twist * 0.5) * (rotZ(p.twist * 0.35) * p.hand + p.aim * 0.50); p.shieldTurn = atan2(p.aim.y, p.aim.x); p.shieldTip = 0.0; p.shieldRoll = 0.0; return p;
}
/** The long pike in both hands at the hip: upright on the march, down in front of the enemy, slanting over their heads from the ranks behind. */
fn piked(p0: Pose, level: f32, s0: f32) -> Pose {
  var p = p0; p.aim = normalize(mix(vec3f(0.03 * (s0 - 0.5), 0.05, 1.0), vec3f(-0.08, 1.0, 0.03), level)); p.hand = mix(vec3f(0.21, 0.16, -0.36), vec3f(0.22, -0.14, -0.20), smooth01(level * 1.4));
  p.twist = p0.twist * 0.3 + 0.35 * level; p.lean = p0.lean + 0.06 * level; return grasped(p);
}
fn pikeThrust(p0: Pose, t: f32, to: vec3f, s0: f32) -> Pose {
  let coil = ramp(-0.60, -0.20, t) * (1.0 - ramp(-0.20, 0.0, t)); let drive = ramp(-0.20, 0.0, t) * (1.0 - ramp(0.12, 0.75, t)); var p = piked(p0, 1.0, s0);
  p.aim = normalize(mix(p.aim, normalize(to - p.hand), max(coil, drive))); p.hand += p.aim * (0.30 * drive - 0.16 * coil); p.lean += 0.14 * drive; p.twist += 0.20 * drive - 0.10 * coil; p.hip.y += 0.10 * drive; return grasped(p);
}
fn runThrough(p0: Pose, t: f32, to: vec3f) -> Pose {
  let coil = ramp(-0.55, -0.17, t) * (1.0 - ramp(-0.17, 0.0, t)); let drive = ramp(-0.17, 0.0, t) * (1.0 - ramp(0.12, 0.70, t)); var p = lanced(p0, 1.0);
  p.aim = normalize(mix(p.aim, normalize(to - vec3f(0.20, -0.1, -0.2)), 0.6 * max(coil, drive))); p.hand += p.aim * (0.30 * drive - 0.14 * coil); p.lean += 0.20 * drive - 0.06 * coil; p.twist += 0.28 * drive - 0.12 * coil; return grasped(p);
}

fn hurl(p0: Pose, t: f32, w: u32) -> Pose {          // t = 0 when it leaves the hand
  var a = p0; var b = p0;
  a.hand = vec3f(0.34, -0.42, 0.30); a.aim = normalize(vec3f(-0.08, 1.0, 0.24)); a.twist = -0.75; a.lean = -0.16; a.hip = p0.hip + vec3f(0.0, -0.10, -0.02); a.shield = vec3f(-0.22, 0.42, 0.12); a.shieldTurn = 0.35;
  a.footL = vec4f(-0.12, 0.42, ANKLE.z + 0.03, -0.05); a.footR = vec4f(0.14, -0.28, ANKLE.z, 0.9); a.heel = vec2f(0.0, 0.0);
  b.hand = vec3f(0.12, 0.50, 0.20); b.aim = normalize(vec3f(-0.05, 1.0, -0.10)); b.twist = 0.62; b.lean = 0.34; b.hip = p0.hip + vec3f(0.0, 0.16, -0.05); b.shield = vec3f(-0.30, 0.08, -0.16); b.shieldTurn = 0.9;
  b.footL = vec4f(-0.12, 0.44, ANKLE.z, -0.05); b.footR = vec4f(0.12, -0.10, ANKLE.z + 0.06, 0.5); b.heel = vec2f(0.0, 0.7);
  if (w == SLING) {
    let whirl = F.time * 0.0 + (t + 1.6) * 11.0;
    if (t < 0.0) { a.hand = vec3f(0.24 + 0.07 * cos(whirl), 0.02 + 0.07 * sin(whirl), 0.42); a.aim = normalize(vec3f(-sin(whirl), cos(whirl), 0.05)); a.twist = -0.3; a.lean = -0.05; }
  }
  let back = ramp(-0.95, -0.40, t) * (1.0 - ramp(-0.22, 0.04, t)); let go = ramp(-0.22, 0.04, t) * (1.0 - ramp(0.15, 0.80, t));
  return blendPose(blendPose(p0, a, back), b, go);
}

/** The man a blow comes at. t = 0 as it lands; way: which way it travels, in his own frame. */
fn struck(p0: Pose, t: f32, info: u32, way: vec2f, s0: f32) -> Pose {
  let result = (info >> 8u) & 255u; let means = info & 255u; let part = (info >> 24u) & 7u; let missile = means >= 4u && means <= 6u;
  var p = p0; let hit = ramp(-0.02, 0.06, t) * (1.0 - ramp(0.12, 0.60, t)); let raise = ramp(-0.26, -0.03, t) * (1.0 - ramp(0.12, 0.55, t));
  let side = select(-1.0, 1.0, s0 > 0.5);
  switch (result) {
    case 0u, 1u, 2u: {                                   // sees it coming: shield to the line of the blow
      let high = select(0.13, 0.34, missile || means == 1u || means == 8u || part == 0u);
      p.shield = mix(p.shield, vec3f(0.04 + 0.22 * way.x, 0.34 + 0.06 * way.y, p.shield.z + high), raise);
      p.shieldTurn = mix(p.shieldTurn, -0.8 * way.x, raise); p.shieldTip = p.shieldTip + (0.30 * raise * f32(missile)) - 0.20 * hit;
      p.look = mix(p.look, vec2f(p.look.x, 0.30), raise);
      if (result != 0u) { p.lean = p.lean + 0.10 * raise - 0.22 * hit; p.hip = p.hip + vec3f(way.x * 0.05, way.y * 0.09, -0.04) * hit; p.shield = p.shield + vec3f(way.x, way.y, 0.0) * 0.09 * hit; p.twist = p.twist + 0.16 * side * hit; }
    }
    case 5u: { p.lean = p.lean - 0.52 * raise; p.hip = p.hip + vec3f(0.0, -0.13, -0.03) * raise; p.look = p.look + vec2f(0.0, 0.28) * raise; p.hand = p.hand + vec3f(0.10, -0.04, 0.12) * raise; p.shield = p.shield + vec3f(-0.06, 0.02, 0.10) * raise; p.heel.x = p.heel.x - 0.25 * raise; }
    case 6u: { p.tilt = p.tilt + 0.36 * side * raise; p.hip = p.hip + vec3f(0.16 * side, -0.03, -0.09) * raise; p.twist = p.twist + 0.50 * side * raise; p.shield = p.shield + vec3f(0.0, 0.0, 0.10) * raise; }
    case 7u: {                                          // blade to blade
      p.hand = mix(p.hand, vec3f(0.16, 0.40, 0.10), raise); p.aim = normalize(mix(p.aim, vec3f(-0.85, 0.35, 0.55), raise)); p.twist = p.twist + 0.25 * raise; p.lean = p.lean - 0.12 * raise;
      p.hand = p.hand + vec3f(0.12, -0.10, -0.03) * hit; p.aim = normalize(p.aim + vec3f(0.3, 0.0, -0.3) * hit);
    }
    default: {
      // a wound folds him around the place it struck; a shove takes his feet
      let hard = select(1.0, 1.5, result == 9u); var fold = vec3f(-0.42, 0.40, -0.10);                       // trunk: lean, nod, drop
      if (part == 0u) { fold = vec3f(-0.55, -0.55, -0.04); } if (part == 2u) { fold = vec3f(-0.18, 0.25, -0.04); } if (part == 3u) { fold = vec3f(0.30, 0.30, -0.26); }
      if (part == 1u && way.y < 0.0 && result != 8u && s0 > 0.35) { fold = vec3f(0.45, 0.45, -0.13); }
      let late = ramp(0.02, 0.16, t) * (1.0 - ramp(0.25, 0.85, t));
      p.lean = p.lean + fold.x * hard * late * select(1.0, -way.y, fold.x < 0.0); p.tilt = p.tilt + 0.36 * hit * way.x * hard; p.twist = p.twist + 0.5 * side * hit;
      p.hip = p.hip + vec3f(way.x * 0.12, way.y * 0.14, fold.z) * hit * hard; p.look = p.look + vec2f(0.4 * (s0 - 0.5), fold.y) * hit;
      p.shield = p.shield + vec3f(-0.12, -0.08, -0.10) * hit; p.shieldTurn = p.shieldTurn + 0.5 * hit; p.hand = p.hand + vec3f(0.12, 0.05, 0.12) * hit * hard;
      if (part == 1u && result == 3u) { let clutch = ramp(0.10, 0.35, t) * (1.0 - ramp(0.45, 0.75, t)); p.hand = mix(p.hand, vec3f(0.06, 0.24, -0.16), clutch * 0.5); }
    }
  }
  return p;
}

/** A long wait: the shield set down before him with a hand on its rim, the weapon at rest, a look past the man in front now and then. */
fn waiting(p0: Pose, w: u32, long: bool, s0: f32, s1: f32, s2: f32) -> Pose {
  var p = p0; let clock = F.sway / (5.0 + 4.0 * s1) + s0 * 100.0; let t = fract(clock); let pick = hash1(u32(floor(clock)) * 31u + u32(s2 * 9999.0));
  let peer = ramp(0.0, 0.15, t) * (1.0 - ramp(0.45, 0.65, t)) * select(0.0, 1.0, pick < 0.45); let side = select(-1.0, 1.0, s0 > 0.5);
  p.shield = vec3f(-0.13 - 0.05 * s1, 0.30, select(-0.66, -0.72, long)); p.shieldTurn = 0.10 + 0.25 * s2; p.shieldTip = 0.10;
  p.lean += 0.05 + 0.05 * s1; p.hip.x += 0.06 * side * peer; p.hip.z += 0.012 * peer; p.tilt += 0.09 * side * peer; p.look = mix(p.look, vec2f(-0.15 * side, -0.05), peer);
  return p;
}

/** Knees bent behind the board while missiles come in. */
fn crouched(p0: Pose, long: bool, s0: f32) -> Pose {
  var p = p0; p.hip.z -= select(0.16, 0.22, long); p.hip.y -= 0.03; p.lean = 0.34 + 0.10 * s0; p.look.y = 0.10; p.footL.y += 0.05; p.footR.y -= 0.06; p.heel.y = 0.55;
  p.shield = vec3f(-0.03, 0.36, select(0.18, 0.02, long)); p.shieldTurn = 0.05; p.shieldTip = 0.34 + 0.12 * s0; p.hand = vec3f(0.25, -0.05, -0.30);
  return p;
}

/** Up a bank or over a palisade: chest to the slope, a knee and a hand at a time, the shield hung out of the way. */
fn climbing(p0: Pose, phase: f32, s0: f32) -> Pose {
  var p = p0; let beat = sin(phase * 2.0 * PI); let l = max(beat, 0.0); let r = max(-beat, 0.0);
  p.hip = vec3f(0.03 * beat, 0.02, 0.84); p.hipYaw = 0.12 * beat; p.lean = 0.52 + 0.08 * s0; p.twist = 0.22 * beat; p.tilt = 0.08 * beat; p.look = vec2f(0.0, -0.42);
  p.footL = vec4f(-0.15, 0.10 + 0.26 * l, ANKLE.z + 0.40 * l, -0.15); p.footR = vec4f(0.15, 0.10 + 0.26 * r, ANKLE.z + 0.40 * r, 0.15); p.heel = vec2f(0.55, 0.55);
  p.hand = vec3f(0.24, 0.40, 0.05 + 0.26 * l); p.aim = normalize(vec3f(0.35, 0.25, 1.0));
  p.shield = vec3f(-0.30, 0.20 + 0.10 * r, 0.02 + 0.16 * r); p.shieldTurn = 1.0; p.shieldTip = 0.30;
  return p;
}

fn riding(p0: Pose, w: u32, phase: f32, v: f32, s0: f32, s1: f32) -> Pose {
  var p = p0; let beat = cos(phase * 2.0 * PI);
  p.hip = vec3f(0.0, 0.0, 0.925 + 0.03 * beat * ramp(1.0, 5.0, v)); p.hipYaw = 0.0; p.heel = vec2f(-0.2, -0.2);
  p.lean = p0.lean * 0.6 + 0.02 + 0.03 * v; p.twist = p0.twist * 0.7;
  p.footL = vec4f(-0.31, 0.07, 0.26, -0.2); p.footR = vec4f(0.31, 0.07, 0.26, 0.2);
  p.shield = vec3f(-0.27, 0.20, -0.22); p.shieldTurn = 0.75; p.shieldTip = 0.08;
  return p;
}

/** Limbs of a man lying where he fell, in the frame of his own back. */
fn lying(p0: Pose, face: f32, s0: f32, s1: f32, s2: f32) -> Pose {
  var p = p0;
  p.hip = vec3f(0.0, 0.0, 0.92); p.hipYaw = 0.0; p.lean = 0.02; p.tilt = 0.28 * (s0 - 0.5); p.twist = 0.55 * (s1 - 0.5); p.breathe = 0.0;
  p.look = vec2f(1.9 * (s2 - 0.5), -0.25 * face);
  let bendL = ramp(0.45, 1.0, s0); let bendR = ramp(0.45, 1.0, s2);
  p.footL = vec4f(-0.13 - 0.16 * s1, face * 0.02 + bendL * 0.10 * face, 0.10 + 0.34 * bendL, -0.6); p.footR = vec4f(0.12 + 0.18 * s0, face * 0.02 + bendR * 0.08 * face, 0.10 + 0.30 * bendR, 0.7);
  p.heel = vec2f(0.75, 0.75);
  p.hand = vec3f(0.30 + 0.28 * s2, -0.05 * face, -0.30 + 0.75 * s1); p.aim = normalize(vec3f(0.4 + s0, 0.05, 1.0 - 2.0 * s2));
  p.shield = vec3f(-0.36 - 0.16 * s0, -0.06 * face, -0.16 + 0.35 * (s2 - 0.5)); p.shieldTurn = 0.0; p.shieldTip = 0.0; p.shieldRoll = 1.2 * (s1 - 0.5);
  return p;
}

/**
 * A man who cannot stand and is not dead. On his back he props himself on an arm and holds the wound, or lies with a knee
 * drawn up and reaches out now and then; on his face he lifts himself on his forearms and sinks again.
 */
fn wounded_(p0: Pose, face: f32, curled: bool, s0: f32, s1: f32, s2: f32) -> Pose {
  var p = p0; let slow = sin(F.sway * (0.45 + 0.3 * s1) + s0 * 40.0); let breath = sin(F.sway * (1.7 + s2) + s1 * 20.0);
  // he tries something, and gives it up for a while
  let clock = F.sway / (5.0 + 4.0 * s2) + s0 * 50.0; let t = fract(clock); let effort = ramp(0.0, 0.30, t) * (1.0 - ramp(0.55, 0.95, t));
  p.breathe = 0.03 * breath; p.twist = 0.10 * slow; p.tilt = 0.06 * slow; p.hip = vec3f(0.0, 0.0, 0.92);
  p.heel = vec2f(0.45, 0.45);
  if (curled) {
    p.lean = 0.55 + 0.10 * slow; p.look = vec2f(0.1 * slow, 0.45); p.hand = vec3f(0.02, 0.20, -0.16); p.shield = vec3f(-0.06, 0.22, -0.10);
    p.footL = vec4f(-0.09, 0.30 + 0.05 * slow, 0.36, -0.1); p.footR = vec4f(0.10, 0.20 - 0.10 * effort, 0.30 - 0.12 * effort, 0.1);
  } else if (face > 0.0) {
    let up = select(0.16 + 0.10 * effort, 0.72 + 0.10 * slow, s2 > 0.4);
    p.lean = up; p.look = vec2f(0.7 * (s1 - 0.5) + 0.35 * slow, 0.15 - 0.30 * effort);
    p.hand = vec3f(0.04, 0.17, -0.10); p.footL = vec4f(-0.15, 0.0, 0.10, -0.5); p.footR = vec4f(0.14, 0.02, 0.36 + 0.10 * effort, 0.2);
    if (up > 0.5) { p.shield = vec3f(-0.30, -0.18, 0.02); }
    else { p.shield = mix(vec3f(-0.34, -0.06, -0.20), vec3f(-0.20, 0.42, 0.16), effort); }
  } else {
    let up = 0.16 + 0.38 * effort; p.lean = -up; p.look = vec2f(0.4 * slow, -0.45 * effort - 0.05);
    p.shield = vec3f(-0.24, 0.16 + 0.26 * up, 0.26); p.hand = vec3f(0.22, 0.16 + 0.26 * up, 0.30 + 0.05 * slow);
    p.footL = vec4f(-0.13, -0.02, 0.12, -0.5); p.footR = vec4f(0.16, -0.02, 0.18 + 0.16 * effort, 0.6);
  }
  return p;
}

/** Puts a thing on the ground once it has been let go of: from where the hand had it to flat on the earth. */
fn drop_(b: u32, r: mat3x3f, at: vec3f, flat_: mat3x3f, height: f32, k: f32) {
  let m = root * r; let w = root * at + rootPos; let y = normalize(mix(m[1], flat_[1], k)); let z0 = mix(m[2], flat_[2], k); let z = normalize(z0 - y * dot(z0, y));
  let keep = root; let keepPos = rootPos; root = mat3x3f(cross(y, z), y, z); rootPos = vec3f(w.xy, mix(w.z, height, k));
  put(b, mat3x3f(vec3f(1, 0, 0), vec3f(0, 1, 0), vec3f(0, 0, 1)), vec3f(0.0), vec3f(0.0)); root = keep; rootPos = keepPos;
}
fn finish(p: Pose, mounted: bool, long: bool, lie: f32, face: f32, ground: f32, s: vec3f) {
  let hipR = rotZ(-p.hipYaw) * rotX(-p.lean * 0.25);
  let hipAt = p.hip + vec3f(0.0, 0.0, J_PELVIS.z - HIP.z);
  put(0u, hipR, J_PELVIS, hipAt);
  let spineR = rotZ(-p.hipYaw * 0.5 + p.twist * 0.4) * rotY(p.tilt * 0.5) * rotX(-p.lean * 0.6);
  let spineAt = hipAt + hipR * (J_SPINE - J_PELVIS);
  put(1u, spineR, J_SPINE, spineAt);
  let chestR = rotZ(p.twist) * rotY(p.tilt) * rotX(-p.lean + p.breathe);
  let chestAt = spineAt + spineR * (J_CHEST - J_SPINE);
  put(2u, chestR, J_CHEST, chestAt);
  let headAt = chestAt + chestR * (J_HEAD - J_CHEST);
  let headR = rotZ(-clamp(p.look.x, -1.5, 1.5) + p.twist * 0.35) * rotY(p.tilt * 0.3) * rotX(-p.lean * 0.35 - p.look.y);
  put(3u, headR, J_HEAD, headAt);
  put(18u, rotZ(p.twist * 0.5) * rotX(p.lean * 0.55 + p.spare), vec3f(0.0, -0.10, 1.38), chestAt + chestR * (vec3f(0.0, -0.10, 1.38) - J_CHEST));

  // legs
  for (var s = 0u; s < 2u; s++) {
    let m = select(-1.0, 1.0, s == 1u); let f = select(p.footL, p.footR, s == 1u); let heel = select(p.heel.x, p.heel.y, s == 1u);
    let mir = vec3f(m, 1.0, 1.0);
    let a = hipAt + hipR * (HIP * mir - J_PELVIS);
    let pole = normalize(vec3f(m * select(0.10, 0.9, mounted) + sin(f.w) * 0.6, select(1.0, 1.0, mounted) * select(1.0, face, lie > 0.5), select(0.0, 0.45, mounted)));
    let g = solve(a, f.xyz, THIGH, SHIN, pole);
    let bt = normalize((KNEE - HIP) * mir); let bs = normalize((ANKLE - KNEE) * mir);
    let b = select(10u, 13u, s == 1u);
    put(b, turnTo(bt, vec3f(0, 1, 0), normalize(g.k - g.a), g.pole), HIP * mir, g.a);
    put(b + 1u, turnTo(bs, vec3f(0, 1, 0), normalize(g.t - g.k), g.pole), KNEE * mir, g.k);
    put(b + 2u, rotZ(-f.w) * rotX(-heel), ANKLE * mir, g.t);
  }

  // shield, then the arm that carries it
  let sR = rotZ(p.shieldTurn) * rotX(p.shieldTip) * rotY(p.shieldRoll);
  var boardWorld = chestAt + rotZ(p.twist * 0.5) * p.shield;
  if (lie < 0.05 && !mounted) { boardWorld.z = max(boardWorld.z, select(0.36, 0.63, long)); }
  let shoulderL = chestAt + chestR * (SHOULDER * vec3f(-1, 1, 1) - J_CHEST);
  let gripL = boardWorld - sR * vec3f(0.0, 0.045, 0.0);
  arm(4u, -1.0, shoulderL, gripL, sR * vec3f(1, 0, 0), vec3f(-0.75, -0.35, -0.75), chestR, lie, face);
  let let_go = smooth01(lie * 1.6 - 0.6);
  if (let_go > 0.0) { let a = s.x * 6.28; let up = select(1.0, -1.0, s.y > 0.55); drop_(16u, sR, boardWorld, mat3x3f(vec3f(0.0), vec3f(0.05, 0.04, up), vec3f(cos(a), sin(a), 0.0)), ground + select(0.09, 0.04, up > 0.0), let_go); }
  else if (piker) { put(16u, chestR * rotZ(0.55) * rotX(-0.10), vec3f(0.0), chestAt + chestR * vec3f(-0.19, 0.17, 0.08)); }      // slung from the neck, over the left shoulder
  else { put(16u, sR, vec3f(0.0), boardWorld); }

  // weapon, then the arm that drives it
  let shoulderR = chestAt + chestR * (SHOULDER - J_CHEST) + chestR * vec3f(-0.01, clamp(p.hand.y - 0.2, 0.0, 0.3) * 0.25, 0.0);
  let gripR = chestAt + rotZ(p.twist * 0.35) * p.hand;
  let grip = arm(7u, 1.0, shoulderR, gripR, p.aim, vec3f(0.62, -0.65, -0.55), chestR, lie, face);
  let wR = axes(p.aim, normalize(grip - shoulderR));
  if (let_go > 0.0) { let a = s.z * 6.28; drop_(17u, wR, grip, mat3x3f(vec3f(0.0), vec3f(cos(a), sin(a), 0.0), vec3f(-sin(a), cos(a), 0.1)), ground + 0.025, let_go); }
  else { put(17u, wR, vec3f(0.0), grip); }
}

fn arm(b: u32, m: f32, a: vec3f, grip: vec3f, haft: vec3f, pole: vec3f, chestR: mat3x3f, lie: f32, face: f32) -> vec3f {
  let mir = vec3f(m, 1.0, 1.0); let dirB = ARM * mir; let po = select(chestR * pole, vec3f(m * 0.8, -0.1 * face, 0.3), lie > 0.5);
  var fore = normalize(grip - a);
  var hr: mat3x3f; var g: Limb;
  for (var i = 0; i < 2; i++) {
    hr = turnTo(vec3f(0, 1, 0), dirB, haft, fore);
    g = solve(a, grip - hr * dirB * PALM, UPPER, FORE, po);
    fore = normalize(g.t - g.k);
  }
  let pole0 = vec3f(0, -1, 0);
  put(b, turnTo(dirB, pole0, normalize(g.k - g.a), g.pole), SHOULDER * mir, g.a);
  put(b + 1u, turnTo(dirB, pole0, fore, g.pole), (SHOULDER + ARM * UPPER) * mir, g.k);
  put(b + 2u, hr, (SHOULDER + ARM * (UPPER + FORE)) * mir, g.t);
  return g.t + hr * dirB * PALM;
}

fn yawFrame(y: f32) -> mat3x3f { return rotZ(-y); }

/** How an elephant's body stands or moves at this moment, which its driver has to know too. Lengths are those of the figure, whose middle lies half a metre behind its origin. */
const BEAST = vec3f(0.0, -0.5, 1.55);
struct Beast { R: mat3x3f, at: vec3f, side: f32, high: f32, wind: f32, hit: f32, way: f32, down: f32, roll: f32, shy: f32, reel: f32 };
fn beastOf(i: u32) -> Beast {
  let P = placed[i]; let s0 = seed(men[i].look, 11u); let s1 = seed(men[i].look, 12u); var b: Beast; b.side = select(-1.0, 1.0, s0 > 0.5); b.way = 1.0;
  if (kinds[men[i].figure].z != 2u) { return b; }
  let v = length(P.vel); let go = ramp(0.05, 0.6, v); let fast = ramp(2.6, 4.6, v); let beat = P.odo * 2.0 * PI; let up = P.fallen < 0.0;
  let does = (P.flags >> 8u) & 255u; let held = P.mood.w;
  if (up && does == 22u) { b.shy = ramp(0.0, 0.5, held) * (1.0 - ramp(1.6, 2.8, held)); }
  if (up && does == 23u) { b.high = ramp(0.0, 0.6, held) * (1.0 - ramp(1.2, 2.2, held)); }
  if (up && does == 7u) { b.reel = ramp(0.0, 0.15, held) * (1.0 - ramp(0.7, 1.6, held)); }
  // a blow with the tusks: the head goes down and aside, then sweeps up and across as it lands
  for (var k = 0u; k < 2u && up; k++) {
    let g = gave[i * 2u + k]; let t = F.time - g.land; let w = max(g.windup, 0.6);
    if ((g.info & 255u) == 10u && g.other != 0xfffffffeu && t > -w && t < 1.3) { b.way = select(-1.0, 1.0, hash1(u32(g.land * 10.0) + i) > 0.5); b.wind = ramp(-w, -0.3 * w, t) * (1.0 - ramp(-0.3 * w, 0.06, t)); b.hit = ramp(-0.3 * w, 0.06, t) * (1.0 - ramp(0.25, 1.2, t)); }
  }
  let idle = sin(F.sway * 0.45 + s1 * 40.0) * (1.0 - go);
  let roll = 0.035 * go * sin(beat + 0.6) + 0.014 * idle + 0.09 * b.reel * sin(held * 6.0) - 0.05 * b.way * b.hit;
  let pitch = 0.016 * go * (1.0 + fast) * sin(2.0 * beat) + 0.42 * b.high - 0.06 * b.wind + 0.05 * b.hit + 0.04 * b.shy; let yaw = 0.10 * b.way * (b.wind - b.hit) + 0.30 * b.shy * b.side;
  b.at = BEAST + vec3f(0.035 * go * sin(beat + 0.6) + 0.02 * idle, 0.12 * b.hit - 0.45 * b.shy - 0.45 * b.high, -0.045 * go + 0.022 * go * (1.0 + fast) * cos(2.0 * beat) + 0.42 * b.high - 0.05 * b.reel);
  b.R = rotZ(yaw) * rotX(pitch) * rotY(roll);
  if (!up) {                                            // the forelegs give, then the hind legs; it settles, leans, and goes over on its side
    b.down = ramp(0.0, 1.25, P.fallen); let q = clamp((P.fallen - 1.0) / 1.9, 0.0, 1.0); b.roll = q * q * (1.0 + 0.6 * q) / 1.6 - 0.03 * sin(clamp((P.fallen - 2.9) / 0.5, 0.0, 1.0) * PI);
    b.R = rotY(b.side * b.roll * 1.52) * rotX(-0.17 * ramp(0.0, 0.7, P.fallen) * (1.0 - ramp(0.7, 1.8, P.fallen)));
    b.at = BEAST + vec3f(b.side * 0.85 * b.roll, 0.0, mix(-0.74 * b.down, -0.94, b.roll) + 0.012 * sin(F.sway * 1.4) * living(men[i], F.time) * b.roll);
  }
  return b;
}

fn s_(M: Man, k: u32) -> f32 { return seed(M.look, k); }
fn poseMan(i: u32, slot: u32) {
  var P = placed[i]; let M = men[i]; let K = kinds[M.figure];
  let s0 = seed(M.look, 1u); let s1 = seed(M.look, 2u); let s2 = seed(M.look, 3u); let s3 = seed(M.look, 4u);
  let w = select(K.x, select(DART, BOW, K.w == 2u), (P.flags & 4u) != 0u); let long = K.y == 1u && w != BOW; let driver = K.z == 2u; let aboard = K.z == 3u; piker = w == PIKE;
  // an elephant's driver falls when he is hit, and is thrown clear when it goes down
  let drop = select(P.fallen - 0.7, F.time - M.drawn, F.time > M.drawn); let thrown = driver && drop >= 0.0; let mounted = K.z != 0u && !thrown && (P.flags & 1u) == 0u;
  let beast = beastOf(i);
  if (thrown) {
    let seat = P.pos + yawFrame(P.yaw) * (beast.at + vec3f(0.0, 1.66, -0.03)); let air = clamp(drop / 0.65, 0.0, 1.0);
    if (F.time > M.drawn) { P.pos = unseated(M); } else { P.pos += yawFrame(P.yaw) * vec3f(2.7 * beast.side, 1.2, 0.0); }
    P.pos = vec3f(mix(seat.xy, P.pos.xy, air), mix(seat.z, P.pos.z, air * air)); P.fallen = drop; P.vel = vec2f(0.0); P.act = vec4f(0.0); P.on = NONE; P.flags = 0u; P.spare = P.yaw + 1.4 * beast.side;
  } else if (driver) { P.fallen = -1.0; P.flags &= 0xffff00ffu; P.act.y = 0.0; P.act.z = 0.0; }
  let tired = 1.0 - P.mood.x; let fear = P.mood.y;
  root = yawFrame(P.yaw); rootPos = P.pos; base = slot * 60u;
  let v = length(P.vel); let local = transpose(root) * vec3f(P.vel, 0.0);
  var dir = vec2f(0.0, 1.0); if (v > 0.05) { dir = local.xy / v; }
  // ranks that set off together step together, drilled men closely and the others loosely, until wheeling and fighting pull them apart
  let phase = P.odo + hash1(M.unit * 13u + 5u) + (s0 - 0.5) * select(0.55, 0.15, long && w != CUTTER);

  var p = easy(w, s0, s1, s2);
  if (P.act.x > 0.01) { p = blendPose(p, restless(guard(w, long, s0, s1, s2, tired), w, long, s0, s1, tired, P.on != NONE), P.act.x); }
  p.breathe = 0.018 * sin(F.sway * (1.3 + 2.6 * tired) + s0 * 30.0) * (0.5 + 1.5 * tired);
  if (P.act.w > 0.01) {          // a shout, weapon to the sky
    var c = p; let beat = sin(F.sway * 5.0 + s1 * 9.0); c.hand = vec3f(0.27, 0.12, 0.48 + 0.05 * beat); c.aim = normalize(vec3f(0.05, 0.3, 1.0)); c.look = vec2f(0.0, -0.35); c.lean = -0.08; c.shield = p.shield + vec3f(-0.05, 0.05, 0.12);
    if (w == POLE) { c.hand = vec3f(0.24, 0.26, 0.22 + 0.09 * beat); c.aim = normalize(vec3f(0.02, 0.10 + 0.14 * beat, 1.0)); c.look = vec2f(0.0, 0.05); }
    if (w == HORN) { c.hand = vec3f(0.05, 0.50, 0.34); c.aim = normalize(vec3f(-0.02, 1.0, 0.16)); c.look = vec2f(0.0, -0.05); }
    if (w == CARNYX) { c.hand = vec3f(0.04, 0.27, 0.50); c.aim = normalize(vec3f(0.0, 0.16, 1.0)); c.look = vec2f(0.0, -0.18); }
    p = blendPose(p, c, P.act.w);
  }
  if (P.act.y > 0.01) { p = blendPose(p, pinned(w, long, s0, s1, s2), P.act.y); }
  // what he has suffered: a hurt arm is held in, a hurt body bends over its wound
  let hurtArm = min(wounds(M, 2u), 2.0) * 0.5; let hurtTrunk = min(wounds(M, 1u), 2.0) * 0.5; let hurtLeg = min(wounds(M, 3u), 2.0) * 0.5;
  if (s1 > 0.5) { p.hand = mix(p.hand, vec3f(0.24, 0.12, -0.26), 0.40 * hurtArm); } else { p.shield.z -= 0.10 * hurtArm; }
  p.lean += 0.13 * hurtTrunk; p.tilt += select(-0.09, 0.09, s2 > 0.5) * hurtTrunk; p.look.y += 0.05 * hurtTrunk;
  // fear pulls the head down, the shield up and the weight back
  p.shield.z += 0.05 * fear * P.act.x; p.hip.y -= 0.05 * fear; p.look.y += 0.08 * fear;
  if (!mounted) {
    p = walking(p, v, phase, dir, w, s0, s1, P.act.z, tired, mix(0.095, 0.13, P.act.x));
    if (P.act.z > 0.01) { p = blendPose(p, flight(p, phase, s0, s1), P.act.z); }
    if (hurtLeg > 0.0) {                                 // he limps: off the bad leg as soon as he can, and dropping onto the good one
      let bad = select(0.0, 0.5, s0 > 0.5); let m = select(-1.0, 1.0, s0 > 0.5); let beat = sin((phase + bad) * 2.0 * PI + 0.5) * ramp(0.1, 0.6, v);
      p.hip.z -= hurtLeg * (0.030 + 0.045 * max(-beat, 0.0)); p.tilt -= m * hurtLeg * (0.05 + 0.13 * max(beat, 0.0)); p.hip.x -= m * hurtLeg * 0.045; p.lean += 0.07 * hurtLeg;
    }
  }
  let action = (P.flags >> 8u) & 255u; let held = P.mood.w;
  if (!mounted && action == 0u && w <= DART && v < 0.1 && s1 < 0.7) { p = blendPose(p, waiting(p, w, long, s0, s1, s2), ramp(5.0 + 9.0 * s0, 7.0 + 9.0 * s0, held)); }
  if (!mounted && action == 25u) { p = blendPose(p, crouched(p, long, s0), ramp(0.0, 0.35, held)); }
  if (!mounted && P.fallen < 0.0 && action == 30u) {
    p = blendPose(p, climbing(p, F.time * 0.75 + s0, s1), ramp(0.0, 0.25, held));
  }
  if (action == 7u) {                                   // off balance: arms out, feet searching
    let k = ramp(0.0, 0.12, held) * (1.0 - ramp(0.45, 0.85, held)); let reel = sin(held * 9.0 + s0 * 6.0);
    p.lean -= 0.22 * k; p.tilt += 0.22 * reel * k; p.hand += vec3f(0.18, 0.02, 0.22) * k; p.shield += vec3f(-0.16, -0.10, 0.08) * k; p.hip += vec3f(0.05 * reel, -0.08, -0.06) * k;
  }
  // turn the head to the man he is watching
  if (P.on != NONE && P.act.z < 0.5 && P.fallen < 0.0) {
    let to = transpose(root) * (placed[P.on].pos - P.pos); let a = atan2(to.x, to.y);
    if (abs(a) < 1.9) { p.look.x = mix(p.look.x, clamp(a + p.twist * 0.3, -1.3, 1.3), 0.75); }
  }
  if (w == PIKE && P.act.z < 0.5 && P.fallen < 0.0) {     // those who have an enemy before them level it, the rest hold it slanting
    let near = P.on != NONE && distance(placed[min(P.on, F.count - 1u)].pos, P.pos) < 14.0;
    p = piked(p, P.act.x * select(0.45 + 0.12 * s0, 1.0, near), s0);
  }
  if (aboard && P.fallen < 0.0) {                        // standing in the car behind the team, knees loose, reins and goad out in front
    let jolt = ramp(0.5, 5.0, v) * (0.5 * sin(P.odo * 12.6 + s0) + 0.5 * sin(P.odo * 29.0));
    p.footL = vec4f(-0.17, 0.16, ANKLE.z, -0.15); p.footR = vec4f(0.17, -0.10, ANKLE.z, 0.35); p.heel = vec2f(0.0); p.hip = vec3f(0.0, 0.02, p.hip.z - 0.07 + 0.02 * jolt); p.lean = 0.10 + 0.14 * ramp(2.0, 7.0, v);
    p.shield = vec3f(-0.10, 0.42, -0.14); p.hand = vec3f(0.18, 0.36, 0.02 + 0.03 * jolt); p.aim = normalize(vec3f(-0.05, 0.75, 0.70));
    rootPos += root * vec3f(0.0, -1.02, 0.62 + 0.02 * jolt);
  } else if (mounted) {
    p = riding(p, w, P.odo, v, s0, s1);
    if (w == LANCE) { p = lanced(p, max(P.act.x, ramp(3.5, 6.0, v))); }
    if (w == BOW) { p.shieldTurn = 0.25; }
    if (driver) {                                        // astride the neck, knees behind the ears, going with every move it makes
      p.footL = vec4f(-0.60, 0.16, 0.52, -0.1); p.footR = vec4f(0.60, 0.16, 0.52, 0.1); p.shield = vec3f(-0.16, 0.30, -0.26); p.lean += 0.05 + 0.25 * beast.high;
      rootPos += root * (beast.at + beast.R * (vec3f(0.0, 0.66, 1.52) - BEAST)); root = root * beast.R;
    } else { rootPos += vec3f(0.0, 0.0, 0.40) + root * vec3f(0.0, -0.05, 0.0); }
  }

  for (var k = 0u; k < 2u && !driver && !aboard; k++) {    // an elephant gives and takes the blows, not its driver
    let b = gave[i * 2u + k]; let t = F.time - b.land; let means = b.info & 255u;
    if (t > -1.6 && t < 0.9 && b.other != 0xfffffffeu) {
      if (means == 4u || means == 5u || means == 6u) { if (w == BOW) {
        // he turns in the saddle toward the man he aims at, over the horse's tail if need be, but never far across his own right side
        var yaw = 0.0; let mark = select(b.other, P.on, b.other == NONE);
        if (mounted && mark != NONE) { let to = transpose(root) * (placed[mark].pos - P.pos); yaw = atan2(to.x, to.y); if (yaw > 2.5) { yaw -= 2.0 * PI; } yaw = clamp(yaw, -2.95, 1.2); }
        p = loose(p, t, s0, yaw, mounted);
      } else { p = hurl(p, t, w); } }
      else {
        var to = vec3f(0.0, 1.0, 0.0);
        if (b.other != NONE) { to = transpose(root) * (placed[b.other].pos - P.pos); }
        let low = select(0.0, 1.15, placed[min(b.other, F.count - 1u)].fallen > 0.6);
        let part = (b.info >> 24u) & 7u; var aimed = 0.02 + 0.10 * (s3 - 0.5); if (part == 0u) { aimed = 0.36; } if (part == 3u) { aimed = -0.55; }
        let at = normalize(vec3f(to.xy, 0.001)) * max(length(to.xy) - select(0.14, 0.40, ((b.info >> 8u) & 255u) == 1u), 0.45);
        if (w == LANCE) { p = runThrough(p, t, vec3f(at.xy, aimed - low)); }
        else if (w == PIKE) { p = pikeThrust(p, t, vec3f(at.xy, aimed - low), s0); }
        else { p = strike(p, t, select(select(means, 0u, means == 3u), 9u, w >= POLE && w < BOW), w, vec3f(at.xy, aimed + 0.10 * (hash1(u32(b.land * 10.0)) - 0.5) - low), hash1(u32(b.land * 10.0) + i), s1, b.windup); }
      }
    }
    let h = took[i * 2u + k]; let u = F.time - h.land;
    if (u > -0.35 && u < 0.7 && h.other != 0xfffffffeu && P.fallen < 0.0) {
      let yaw = f32((h.info >> 16u) & 255u) / 256.0 * 2.0 * PI; let d = transpose(root) * vec3f(sin(yaw), cos(yaw), 0.0);
      p = struck(p, u, h.info, d.xy, hash1(u32(h.land * 10.0)));
    }
  }

  var lie = 0.0; var face = 1.0;
  if (P.fallen >= 0.0) {
    // buckle, topple, settle
    let t = P.fallen; let back = P.spare; // direction he is thrown, in the field frame
    let d = transpose(root) * vec3f(sin(back), cos(back), 0.0);
    face = select(-1.0, 1.0, d.y < 0.25);          // 1: on his back
    let turn = atan2(d.x * face * -1.0, abs(d.y) + 0.2) * 0.9;
    let knees = ramp(0.0, 0.42, t) * (1.0 - ramp(0.45, 0.95, t));
    let q = clamp((t - 0.12) / 0.82, 0.0, 1.0); var topple = q * q * (1.0 + 0.25 * q) / 1.25;
    topple += 0.035 * sin(clamp((t - 0.94) / 0.3, 0.0, 1.0) * PI);
    lie = ramp(0.25, 0.95, t);
    var c = p; c.hip.z = p.hip.z - mix(0.26, 0.50, s3) * knees; c.lean = p.lean + 0.35 * knees * face; c.look.y = 0.5;
    let alive = alive(M, P, F.time); let curled = s3 > 0.62 && (P.flags & 8u) == 0u;
    p = blendPose(c, blendPose(lying(p, face, s0, s1, s2), wounded_(p, face, curled, s0, s1, s2), alive), lie);
    if (K.z == 1u && (mounted || abs(F.time - t - M.lost) < 1.0)) { let drop = clamp(t / 0.55, 0.0, 1.0); rootPos.z += 0.40 * (1.0 + 0.5 * drop - 1.5 * drop * drop) - select(0.0, 0.40, mounted);
      let aside = select(-select(-1.0, 1.0, s_(M, 12u) > 0.5), select(-1.0, 1.0, s_(M, 11u) > 0.5), F.time >= M.lost); rootPos += root * vec3f(aside * 0.75 * smooth01(drop * 1.4), 0.0, 0.0); }      // off to the side that the horse leaves free
    let a = topple * PI * 0.5 * face;
    let roll = select(0.0, alive * ramp(0.8, 1.8, t) * select(-1.25, 1.25, s1 > 0.5), curled);        // onto his side
    let R = rotZ(turn) * rotX(a) * rotY(roll);
    let depth = 0.115 * topple + 0.065 * abs(roll);
    rootPos += root * (R * vec3f(0.0, 0.0, -0.92 * topple) * vec3f(1.0, 1.0, 0.0)) + vec3f(0.0, 0.0, depth);
    root = root * R;
  }
  if (action == 21u && P.fallen < 0.0 && !mounted) {     // up again
    let from_ = (P.flags >> 16u) & 255u; let k = 1.0 - ramp(0.10, 1.15, held);
    if (from_ == 0u) {                                   // from one knee
      p.hip.z -= 0.42 * smooth01(k * 1.6); p.lean += 0.45 * k; p.hand = mix(p.hand, vec3f(0.24, 0.30, -0.42), 0.6 * k);
    } else {                                             // from the ground, where he lay: he sits up or pushes himself off it, gets his feet under him and stands
      let back = f32(from_) * 0.02454369; let d = transpose(root) * vec3f(sin(back), cos(back), 0.0); face = select(-1.0, 1.0, d.y < 0.25);
      let topple = 1.0 - ramp(0.05, 0.85, held); let gather = ramp(0.0, 0.50, held) * (1.0 - ramp(0.55, 1.20, held)); let flat_ = 1.0 - ramp(0.0, 0.45, held);
      var c = p; c.hip.z -= 0.46 * gather; c.lean += select(0.35, 0.95, face > 0.0) * gather; c.look.y = -0.25 * gather; c.hand = mix(c.hand, vec3f(0.34, select(0.34, -0.22, face > 0.0), -0.50), gather); c.shield.z -= 0.12 * gather; c.twist -= 0.25 * gather * face;
      p = blendPose(c, lying(p, face, s0, s1, s2), flat_); lie = flat_;
      let R = rotZ(atan2(d.x * face * -1.0, abs(d.y) + 0.2) * 0.9 * topple) * rotX(topple * PI * 0.5 * face);
      rootPos += root * (R * vec3f(0.0, 0.0, -0.92 * topple) * vec3f(1.0, 1.0, 0.0)) + vec3f(0.0, 0.0, 0.115 * topple); root = root * R;
    }
  }
  finish(p, mounted, long, lie, face, P.pos.z, vec3f(s0, s1, s2));
}

fn hoofStep(phase: f32, len: f32, duty: f32, lift: f32) -> vec3f {
  let p = fract(phase);
  if (p < duty) { return vec3f(len * (0.5 - p / duty), 0.0, 0.0); }
  let s = (p - duty) / (1.0 - duty); return vec3f(len * (smooth01(s) - 0.5), sin(PI * s) * lift, sin(PI * min(s * 1.25, 1.0)));
}
/** One horse, or a chariot with its four horses abreast, whose middle is the seat of the driver. */
fn poseHorse(i: u32, slot: u32) {
  let P = placed[F.count + i]; let s0 = seed(men[i].look, 11u); let s1 = seed(men[i].look, 12u);
  let team = kinds[men[i].figure].z == 3u; piker = false;
  root = yawFrame(P.yaw); rootPos = P.pos + root * vec3f(0.0, select(0.0, 0.75, team), 0.0); base = slot * 60u;
  let v = length(P.vel); let gallop = ramp(3.6, 6.5, v); let trot = ramp(1.9, 2.8, v) * (1.0 - gallop); let go = ramp(0.05, 0.5, v);
  let ph = P.odo; let beat = ph * 2.0 * PI;
  let fallen = P.fallen >= 0.0; let restless = sin(F.sway * 0.6 + s0 * 50.0);
  // a horse held among fighting men is never still: he throws his head, paws, dances sideways, shows more of it the more there is to fear
  let hot = clamp(P.act.x * 0.55 + P.mood.y * 0.8 + P.mood.z * 0.3, 0.0, 1.0) * (1.0 - go) * (1.0 - f32(fallen)); let clock = F.sway / (1.5 + 1.3 * s1) + s0 * 90.0; let nth = floor(clock); let t = fract(clock);
  let pick = hash1(u32(nth) * 37u + u32(s0 * 9999.0)); let swell = ramp(0.0, 0.25, t) * (1.0 - ramp(0.5, 1.0, t)) * hot;
  let toss = swell * step(pick, 0.42) * (0.5 + 0.5 * sin(t * 22.0)); let shy = select(swell * step(0.80, pick), ramp(0.0, 0.3, P.mood.w) * (1.0 - ramp(0.9, 1.6, P.mood.w)), ((P.flags >> 8u) & 255u) == 22u) * select(-1.0, 1.0, s1 > 0.5); let paws = swell * step(0.42, pick) * step(pick, 0.80); let paw = select(0u, 1u, pick > 0.6);
  let duty = mix(mix(0.62, 0.46, trot), 0.28, gallop); let len = mix(1.3, mix(2.2, 4.8, gallop), max(trot, gallop)) * duty * go; let lift = mix(0.10, 0.26, max(trot, gallop)) * go;
  // footfall order: walk 4-beat, trot diagonal pairs, gallop gathered
  let walkO = vec4f(0.75, 0.25, 0.0, 0.5); let trotO = vec4f(0.625, 0.125, 0.125, 0.625); let galO = vec4f(0.55, 0.68, 0.0, 0.12);     // at a walk each fore foot lands after the hind foot of its own side
  let o = mix(mix(walkO, trotO, trot), galO, gallop);
  let pitch = gallop * 0.10 * sin(beat + 0.6) + 0.012 * trot * cos(2.0 * beat); let bob = gallop * 0.09 * cos(beat - 0.6) + trot * 0.035 * sin(-2.0 * beat) - 0.012 * go;
  let does = (P.flags >> 8u) & 255u; let up = ramp(0.0, 0.35, P.mood.w) * (1.0 - ramp(0.8, 1.5, P.mood.w));
  let rear = max(P.act.w * (0.5 + 0.5 * sin(F.sway * 1.6 + s1 * 20.0)) * 0.55 * (1.0 - go), up * (0.62 * f32(does == 23u) + 0.16 * f32(does == 22u)));
  var bodyR = rotZ(0.07 * shy) * rotX(pitch + rear + 0.05 * abs(shy)); let c = vec3f(0.0, -0.45 * rear * 1.6, 1.05); var bodyAt = vec3f(0.0, 0.0, 1.05 + bob + rear * 0.55);
  // killed, it goes down on its knees, its haunches follow, and it rolls over on its side; the neck comes down last
  let falls = fallen && !team; let side = select(-1.0, 1.0, s0 > 0.5); let knelt = f32(falls) * ramp(0.0, 0.42, P.fallen); let sunk = f32(falls) * ramp(0.25, 0.85, P.fallen);
  let over = f32(falls) * clamp((P.fallen - 0.55) / 0.75, 0.0, 1.0); let roll = over * over * (1.0 + 0.3 * over) / 1.3 - 0.03 * sin(clamp((P.fallen - 1.3) / 0.35, 0.0, 1.0) * PI) * f32(falls); let limp = f32(falls) * ramp(0.9, 1.7, P.fallen);
  if (falls) { bodyR = rotY(side * roll * 1.50) * rotX(-0.42 * knelt * (1.0 - sunk) - 0.05 * sunk * (1.0 - roll)); bodyAt = vec3f(side * 0.35 * roll, 0.25 * knelt, mix(1.05 - 0.30 * knelt - 0.27 * sunk, 0.37, roll)); }
  if (fallen) {
    let q = smooth01(P.fallen / 1.1);
    if (team) { rootPos.z -= 0.84 * q; root = root * rotZ(0.25 * side * q) * rotY(side * q * 0.12); }      // the horses go down in their traces and the car pitches over them
  }
  // a blown horse stands with its neck hanging and its flanks going like bellows
  let blown = smoothstep(0.22, 0.70, 1.0 - P.mood.x) * (1.0 - f32(fallen)); let heave = blown * sin(F.sway * 6.5 + s0 * 40.0);
  let barrel = mat3x3f(bodyR[0] * (1.0 + 0.035 * heave), bodyR[1], bodyR[2] * (1.0 + 0.012 * heave));
  put(0u, barrel, c, bodyAt);
  if (team) { let wreck = f32(fallen) * smooth01(P.fallen / 1.1); put(16u, rotY(0.012 * sin(ph * 31.0) * go) * rotX(0.10 * wreck), vec3f(0.0), vec3f(0.0, 0.0, 0.50 * wreck)); }
  let nod = 0.05 * sin(beat) * go + 0.04 * restless * (1.0 - go) - 0.25 * gallop - (0.10 * go + 0.62 * (1.0 - go) * (1.0 - hot)) * blown + 0.42 * toss + 0.22 * abs(shy) - 0.12 * paws - 0.35 * knelt * (1.0 - limp) + 0.25 * sunk * (1.0 - limp) - 0.18 * limp;
  let nJ = vec3f(0.0, 0.50, 1.22); let nAt = bodyAt + bodyR * (nJ - c); let nR = bodyR * rotZ(0.12 * restless * (1.0 - go) * (1.0 - knelt) + 0.45 * shy - 0.22 * side * limp) * rotX(nod - rear * 0.4);
  put(1u, nR, nJ, nAt);
  let hJ = vec3f(0.0, 0.96, 1.67); let hAt = nAt + nR * (hJ - nJ); put(2u, nR * rotX(-nod * 0.7 + 0.05 * sin(beat + 1.0) * go + 0.30 * gallop), hJ, hAt);
  for (var k = 0u; k < 4u; k++) {
    let front = k < 2u; let m = select(-1.0, 1.0, k % 2u == 1u); let mir = vec3f(m, 1.0, 1.0);
    let j0 = select(vec3f(0.145, -0.40, 0.98), vec3f(0.145, 0.44, 0.92), front) * mir;
    let j1 = select(vec3f(0.145, -0.74, 0.55), vec3f(0.145, 0.46, 0.47), front) * mir;
    let j2 = select(vec3f(0.145, -0.70, 0.18), vec3f(0.145, 0.455, 0.17), front) * mir;
    let l1 = distance(j0, j1); let l2 = distance(j1, j2);
    let st = hoofStep(ph + o[k], len, duty, lift);
    var foot = j2 + vec3f(-m * 0.02 * gallop, st.x, st.y); var curl = st.z * go;
    if (front && k == paw) { let up = max(sin(t * 25.0 + 1.0), 0.0) * paws; foot += vec3f(0.0, 0.16 * up, 0.26 * up); curl = max(curl, up); }
    if (shy != 0.0) { let up = max(sin(t * 18.0 + f32(k) * 1.57), 0.0) * abs(shy); foot += vec3f(0.05 * shy, 0.0, 0.10 * up); }
    if (rear > 0.01 && front) { foot = bodyAt + bodyR * (j0 - c) + vec3f(0.0, 0.32, -0.42 + 0.1 * restless); curl = 1.0; }
    if (falls) {
      // folded under it, then flung out to the side as it rolls, one leg over the other
      let under = vec3f(j0.x * 1.1, j0.y + select(0.25, -0.42, front), 0.10); let stiff = vec3f(j2.x * 0.7, j2.y + select(-0.16, 0.10, front) + 0.30 * (hash1(men[i].look + k) - 0.5), mix(0.30, 0.42, hash1(men[i].look + k + 9u)));
      foot = mix(mix(foot, under, select(sunk, knelt, front)), bodyAt + bodyR * (stiff - c), roll); foot.z = max(foot.z, 0.07); curl = mix(select(sunk, knelt, front), 0.35, roll);
    } else if (fallen) { foot = j2 + vec3f(0.0, select(-0.1, 0.12, front) + 0.15 * (s1 - 0.5), 0.10 + 0.12 * s0); curl = 0.5; }
    let a = bodyAt + bodyR * (j0 - c);
    let g = solve(a, foot, l1 + 0.012, l2 + 0.012, bodyR * vec3f(0.0, select(-1.0, 1.0, front), 0.05));
    let po = vec3f(0.0, select(-1.0, 1.0, front), 0.0); let b = 3u + k * 3u;
    put(b, turnTo(normalize(j1 - j0), po, normalize(g.k - g.a), g.pole), j0, g.a);
    put(b + 1u, turnTo(normalize(j2 - j1), po, normalize(g.t - g.k), g.pole), j1, g.k);
    put(b + 2u, rotX(-curl * 0.9), j2, g.t);
  }
  let tJ = vec3f(0.0, -0.80, 1.24);
  put(15u, bodyR * rotX(-0.10 - 0.55 * gallop - 0.12 * trot + 0.08 * sin(beat * 2.0) * go) * rotY(0.16 * sin(F.sway * 1.1 + s1 * 30.0)), tJ, bodyAt + bodyR * (tJ - c));
}

/**
 * An elephant never trots or gallops. At any speed its feet land one after another, hind then fore on each side, and it hurries by
 * taking longer and quicker steps with fewer feet on the ground.
 */
fn poseElephant(i: u32, slot: u32) {
  piker = false;
  let P = placed[i]; let M = men[i]; let s0 = seed(M.look, 11u); let s1 = seed(M.look, 12u); let s2 = seed(M.look, 13u); let b = beastOf(i);
  root = yawFrame(P.yaw); rootPos = P.pos + root * vec3f(0.0, 0.5, 0.0); base = slot * 60u;
  let v = length(P.vel); let go = ramp(0.05, 0.6, v); let fast = ramp(2.6, 4.6, v); let ph = P.odo; let beat = ph * 2.0 * PI; let fallen = P.fallen >= 0.0;
  let alive = select(1.0, max(1.0 - ramp(1.5, 3.5, P.fallen), living(M, F.time)), fallen);
  let wild = P.act.z * alive; let call = max(P.act.w, b.high) * alive; let hot = clamp(max(P.act.x * 0.6 + P.mood.y * 0.5, fast), 0.0, 1.0) * alive;
  put(0u, b.R, BEAST, b.at);

  // the head
  var look = 0.10 * sin(F.sway * 0.31 + s1 * 50.0) * (1.0 - hot);
  if (P.on != NONE && !fallen) { let to = transpose(root) * (placed[P.on].pos - P.pos); look = -clamp(atan2(to.x, to.y), -0.45, 0.45); }
  let toss = wild * sin(F.sway * 2.3 + s0 * 30.0);
  let nod = 0.05 * sin(2.0 * beat + 0.8) * go + 0.03 * sin(F.sway * 0.7 + s2 * 30.0) * (1.0 - go) + 0.16 * hot + 0.22 * wild + 0.10 * toss + 0.18 * call + 0.26 * b.shy - 0.42 * b.wind + 0.40 * b.hit + 0.25 * b.reel - 0.10 * (1.0 - P.mood.x) - 0.35 * b.down * (1.0 - b.roll);
  let turn = look + b.way * (0.50 * b.wind - 0.62 * b.hit) + 0.24 * toss + 0.55 * b.shy * b.side + 0.30 * b.reel * sin(P.mood.w * 7.0);
  let nJ = vec3f(0.0, 0.95, 1.95); let nAt = b.at + b.R * (nJ - BEAST);
  let nR = b.R * rotZ(mix(turn, -0.24 * b.side, b.roll)) * rotX(nod * (1.0 - b.roll)) * rotY(-0.25 * b.way * b.hit + 0.12 * b.way * b.wind);
  put(1u, nR, nJ, nAt);

  // the trunk hangs and swings as it walks, tucks under in a charge, and goes up when the elephant cries out or is beside itself
  let raise = clamp(max(call, wild * (0.75 + 0.25 * sin(F.sway * 1.3 + s2 * 20.0))) + 0.75 * b.hit + 0.7 * b.reel + 0.4 * b.shy, 0.0, 1.0); let tuck = clamp(max(fast * 0.8, b.wind), 0.0, 1.0) * (1.0 - raise);
  var at = nAt; var R = nR; var was = nJ;
  let joints = array<vec3f, 4>(vec3f(0.0, 1.70, 1.92), vec3f(0.0, 1.86, 1.52), vec3f(0.0, 1.92, 1.10), vec3f(0.0, 1.93, 0.70));
  let high = array<f32, 4>(1.05, 0.85, 0.45, -0.45); let under = array<f32, 4>(-0.30, -0.45, -0.75, -0.95);
  for (var k = 0u; k < 4u; k++) {
    let f = f32(k); at += R * (joints[k] - was); was = joints[k];
    let lazy = (0.05 + 0.05 * f) * sin(F.sway * (0.5 + 0.3 * s2) - f * 0.8 + s0 * 30.0) * (1.0 - go) + (0.05 + 0.03 * f) * sin(2.0 * beat - f * 0.7) * go;
    let curl = mix(mix(lazy + 0.04 * f - nod * select(0.0, 0.7, k == 0u), under[k], tuck), high[k] + 0.10 * sin(F.sway * 2.1 - f), raise) * (1.0 - b.roll) + b.roll * (0.10 + 0.10 * f * s1 + 0.18 * f * alive * sin(F.sway * 0.8 + s0 * 9.0));
    let aside = (0.05 * sin(F.sway * 0.37 - f * 0.6 + s1 * 40.0) + 0.05 * sin(beat - f * 0.6) * go + 0.12 * wild * sin(F.sway * 1.7 - f * 0.8) + 0.34 * b.way * (b.hit - 0.6 * b.wind)) * (1.0 - b.roll) - b.side * b.roll * select(0.02, 0.14, k == 0u);
    R = R * rotX(curl) * rotY(aside); put(2u + k, R, joints[k], at);
  }

  // ears fan the heat away at rest and stand out like sails when it threatens
  let clock = F.sway * (0.35 + 0.2 * s1) + s0 * 60.0; let fan = pow(max(sin(clock * PI), 0.0), 2.0) * (0.5 + 0.5 * sin(F.sway * 4.2));
  let open = clamp(max(max(0.10 + 0.45 * fan * (1.0 - go), 0.22 + 0.10 * sin(2.0 * beat)) * alive, max(max(hot, wild), max(max(b.shy, b.reel), call))) + 0.10 * hot * sin(F.sway * 5.0 + s2 * 9.0), 0.0, 1.0);
  for (var k = 0u; k < 2u; k++) {
    let m = select(-1.0, 1.0, k == 1u); let eJ = vec3f(0.30 * m, 1.27, 2.16);
    put(6u + k, nR * rotZ(m * mix(mix(-0.40, 0.72, open), select(-0.25, -0.62, m == b.side), b.roll)) * rotY(m * 0.10 * sin(2.0 * beat) * go), eJ, nAt + nR * (eJ - nJ));
  }

  let duty = mix(0.66, 0.42, fast); let len = (1.5 + 0.3 * v) * duty * go; let lift = mix(0.12, 0.24, fast) * go;
  let order = vec4f(0.78, 0.28, 0.0, 0.5);
  for (var k = 0u; k < 4u; k++) {
    let front = k < 2u; let m = select(-1.0, 1.0, k % 2u == 1u); let mir = vec3f(m, 1.0, 1.0);
    let j0 = select(vec3f(0.29, -1.62, 1.58), vec3f(0.32, 0.58, 1.55), front) * mir; let j1 = select(vec3f(0.30, -1.52, 0.90), vec3f(0.32, 0.62, 0.64), front) * mir; let j2 = select(vec3f(0.30, -1.66, 0.18), vec3f(0.32, 0.62, 0.17), front) * mir;
    let st = hoofStep(ph + order[k], len, duty, lift); let far = st.x / max(0.5 * len, 0.05);
    var foot = j2 + vec3f(-m * 0.05 * go, st.x, st.y + 0.05 * far * far * go); var bend = st.z * go * 0.55 + max(-far, 0.0) * max(-far, 0.0) * 0.30 * go;
    if (max(b.shy, b.reel) > 0.0) { let step_ = max(sin(P.mood.w * 5.0 + f32(k) * 2.2), 0.0) * max(b.shy, b.reel); foot += vec3f(0.0, -0.20 * step_, 0.12 * step_); bend = max(bend, step_ * 0.4); }
    var a = b.at + b.R * (j0 + vec3f(0.0, select(0.10, 0.22, front) * st.x, 0.0) - BEAST);
    if (front) { foot = mix(foot, a + vec3f(0.0, 0.42 + 0.1 * m, -0.86 - 0.12 * m), ramp(0.05, 0.6, b.high)); bend = max(bend, 0.7 * b.high); }
    if (fallen) { let loose_ = b.at + b.R * (j2 - BEAST + vec3f(0.0, select(-0.22, 0.26, front) + 0.10 * (s1 - 0.5) * m, 0.06 + 0.10 * s2 + 0.05 * alive * sin(F.sway * 1.1 + f32(k)))); foot = mix(foot, loose_, ramp(0.9, 1.8, P.fallen)); }
    let g = solve(a, foot, distance(j0, j1) + 0.01, distance(j1, j2) + 0.01, b.R * vec3f(0.0, 1.0, 0.05));
    let po = vec3f(0.0, 1.0, 0.0); let n = 8u + k * 2u;
    put(n, turnTo(normalize(j1 - j0), po, normalize(g.k - g.a), g.pole), j0, g.a);
    put(n + 1u, turnTo(normalize(j2 - j1), po, normalize(g.t - g.k), g.pole), j1, g.k);
    put(16u + k, rotY(b.side * b.roll * 1.52) * rotX(-bend), j2, g.t);
  }
}

@compute @workgroup_size(32)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = jobs[0].x;
  if (id.x >= n) { return; }
  let j = jobs[id.x + 1u];
  if ((j.y >> 31u) == 1u) { if (kinds[men[j.x].figure].z == 2u) { poseElephant(j.x, j.y & 0x7fffffffu); } else { poseHorse(j.x, j.y & 0x7fffffffu); } } else { poseMan(j.x, j.y); }
}
`;
