import { COMMON, HEIGHT, MEN } from "./common.ts";
import { LIGHT } from "./light.ts";

/** Most kinds of figure one battle may show: a model as worn by one kind of soldier on one side. */
export const FIGURES = 192;

/** Places every man for this moment, decides how closely he must be drawn, and queues him. */
export const CULL = /* wgsl */ `
${COMMON}
${MEN}
struct Sample { x: f32, y: f32, state: u32, mood: u32, on: u32, since: u32 };      // the recording's own six words
struct Slots { at: vec4u, bin: u32, per: f32, share: f32, gap: u32, reach: vec4f, first: array<vec4u, ${FIGURES}> };   // first: per figure, start of its list, horse figure, count, 2 for riders of elephants
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<uniform> S: Slots;
@group(0) @binding(2) var<storage, read> men: array<Man>;
@group(0) @binding(3) var<storage, read> samples: array<Sample>;
@group(0) @binding(4) var<storage, read> odo: array<vec2f>;
@group(0) @binding(5) var<storage, read_write> placed: array<Placed>;
@group(0) @binding(6) var<storage, read_write> list: array<vec2u>;
@group(0) @binding(7) var<storage, read_write> args: array<atomic<u32>>;
@group(0) @binding(8) var<storage, read_write> jobs: array<atomic<u32>>;
@group(0) @binding(9) var heights: texture_2d<f32>;
${HEIGHT}
const LIMIT = 24000u;
fn emit(figure: u32, lod: u32, i: u32, slot: u32) {
  let bin = figure * 5u + lod; let n = atomicAdd(&args[bin * 5u + 1u], 1u);
  let first = S.first[figure];
  list[first.x + lod * first.z + n] = vec2u(i, slot);
}
fn claim(i: u32, horse: u32) -> u32 {
  let n = atomicAdd(&jobs[0], 1u);
  if (n >= LIMIT) { atomicSub(&jobs[0], 1u); return 0xffffffffu; }
  if (n % 32u == 0u) { atomicAdd(&args[S.bin], 1u); }
  atomicStore(&jobs[2u + n * 2u], i); atomicStore(&jobs[3u + n * 2u], n | (horse << 31u));
  return n;
}
/** Which model suits a man so many pixels high. */
fn nearness(px: f32) -> u32 { if (px > 330.0) { return 0u; } if (px > 120.0) { return 1u; } if (px > 40.0) { return 2u; } if (px > 13.0) { return 3u; } return 4u; }
fn tall(p: vec3f) -> f32 { return F.focal * 1.8 / max(distance(p + vec3f(0.0, 0.0, 1.0), F.eye), 0.1) * S.reach.x; }                  // height on screen
/** Not at one distance for all men, which would draw a line across them. */
fn worth(P: Placed, look: u32) -> u32 {
  let px = tall(P.pos) * mix(0.8, 1.25, seed(look, 37u)); var lod = nearness(px);
  if (P.fallen > 2.0 && lod < 3u) { lod = lod + 1u; }
  if (P.fallen > 2.0 && lod == 3u && px < 22.0) { lod = 4u; }
  return lod;
}
fn inView(p: vec3f, r: f32) -> bool {
  for (var k = 0u; k < 5u; k++) { if (dot(F.planes[k].xyz, p + vec3f(0.0, 0.0, 1.0)) + F.planes[k].w < -r) { return false; } }
  return true;
}
fn curve(a: vec2f, b: vec2f, c: vec2f, d: vec2f, t: f32) -> vec2f {
  let t2 = t * t; let t3 = t2 * t;
  return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t2 + (3.0 * b - a - 3.0 * c + d) * t3);
}
fn act(state: u32) -> vec4f {
  let a = (state >> 8u) & 255u;
  var w = vec4f(0.0);
  if ((a >= 3u && a <= 10u) || (a >= 18u && a <= 20u) || a == 22u || a == 25u) { w.x = 1.0; }
  if (a == 12u) { w = vec4f(0.6, 1.0, 0.0, 0.0); }
  if (a == 11u || a == 32u) { w.z = 1.0; }
  if (a == 15u || a == 16u) { w.w = 1.0; }
  if (a == 17u) { w.w = 0.5; }
  return w;
}
/** Seconds before a horse whose rider has fallen is out of sight. The battle takes no more account of it. */
const BOLTED = 5.0;
/**
 * The horse of a rider, who may have parted from it. Killed, it lies where it went down while he fights on; when he is the one
 * who falls it turns away and runs for the rear. Without a horse, fallen is -2.
 */
fn steed(i: u32, P: Placed, M: Man, now: f32) -> Placed {
  var H = P; H.fallen = -1.0;
  if (now >= M.lost) {
    H.pos = spot(M.horseAt, 0.0); H.yaw = M.horseWay; H.fallen = now - M.lost; H.vel = vec2f(0.0); H.act = vec4f(0.0); H.flags = (H.flags & 0xff000000u) | 16u;
    // it goes down beside him, not on him
    let ahead = vec2f(sin(H.yaw), cos(H.yaw)); let side = select(-1.0, 1.0, seed(M.look, 11u) > 0.5); H.pos += vec3f((-1.2 * ahead - side * 1.15 * vec2f(ahead.y, -ahead.x)) * smooth01(H.fallen / 0.9), 0.0);
    H.pos.z = groundHeight(H.pos.xy);
  } else if ((P.flags & 1u) != 0u) { H.fallen = -2.0; }
  else if (P.fallen >= 0.0 && now >= M.fell) {
    let t = P.fallen; let side = select(-1.0, 1.0, seed(M.look, 12u) > 0.5);
    if (t > BOLTED) { H.fallen = -2.0; return H; }
    // a start, a sharp turn, then away at the gallop
    let run = max(t - 0.35, 0.0); let speed = 7.0 * smooth01(run / 1.6); let gone = 7.0 * select(run - 0.8, run * run * run / 2.56 - run * run * run * run / 8.192, run < 1.6);
    let turn = side * 2.7 * smooth01(run / 1.5); H.yaw = P.yaw + turn; let u = vec2f(sin(P.yaw + turn * 0.75), cos(P.yaw + turn * 0.75));
    H.pos += vec3f(u * gone, 0.0); H.pos.z = groundHeight(H.pos.xy); H.vel = vec2f(sin(H.yaw), cos(H.yaw)) * speed; H.odo = P.odo + gone / 3.4; H.act = vec4f(0.0); H.flags = (H.flags & 0xff000000u) | 16u; H.mood.y = 1.0; H.mood.w = t;
    if (t < 0.6) { H.flags |= 22u << 8u; }
  }
  return H;
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= F.count) { return; }
  let p0 = samples[S.at.x * F.count + i]; let a = samples[S.at.y * F.count + i]; let b = samples[S.at.z * F.count + i]; let p3 = samples[S.at.w * F.count + i];
  let t = F.blend; let M = men[i];
  var P: Placed;
  var at = curve(vec2f(p0.x, p0.y), vec2f(a.x, a.y), vec2f(b.x, b.y), vec2f(p3.x, p3.y), t);
  // a stride too long to be a step is a jump in the record, never a slide
  P.vel = (vec2f(b.x, b.y) - vec2f(a.x, a.y)) * S.reach.w;
  P.vel = mix(P.vel, (vec2f(p3.x, p3.y) - vec2f(a.x, a.y)) * S.reach.w * 0.5, t * 0.5);
  P.vel = mix(P.vel, (vec2f(b.x, b.y) - vec2f(p0.x, p0.y)) * S.reach.w * 0.5, (1.0 - t) * 0.5);
  let fa = f32(a.state & 255u); var turn = f32(b.state & 255u) - fa; turn -= round(turn / 256.0) * 256.0;
  P.yaw = (fa + turn * smooth01(t)) * 0.02454369; P.odo = mix(odo[i].x, odo[i].y, t);
  P.mood = mix(unpack4x8unorm(a.mood), unpack4x8unorm(b.mood), t);
  P.act = mix(act(a.state), act(b.state), smooth01(t));
  P.on = select(b.on, a.on, t < 0.5 || b.on == 0xffffffffu); 
  let action = (a.state >> 8u) & 255u; let life = (a.state >> 24u) & 15u; let throws = action == 8u || action == 9u;
  if (a.mood >> 30u == 0u) { P.flags |= 2u; } P.flags |= (a.mood >> 30u) << 5u;                                        // no shield
  if (throws || (F.time < M.drawn && M.arms > 0u && S.first[M.figure].w != 2u)) { P.flags |= 4u; }                // javelin still in hand
  P.fallen = max(F.time - M.fell, -1.0); P.spare = f32(M.fate & 255u) * 0.02454369;
  let lately = select(b.state, a.state, b.since > a.since && F.time * S.per < f32(b.since)); let since = select(b.since, a.since, b.since > a.since && F.time * S.per < f32(b.since));
  // a man thrown down who will rise again lies there as the fallen do
  let doing = (lately >> 8u) & 255u; let along = max(F.time - f32(since) / S.per, 0.0);
  if (life == 0u && (S.first[M.figure].y == 0xffffffffu || ((a.mood >> 29u) & 1u) != 0u) && P.fallen < 0.0) {
    if (doing == 13u) { P.fallen = min(along * 1.4, 1.0); } if (doing == 24u) { P.fallen = min(along, 1.0); } if (doing == 14u) { P.fallen = 1.3; }
    if (P.fallen >= 0.0) { P.flags |= 8u; P.spare = f32((lately >> 16u) & 255u) * 0.02454369; }
  }
  P.flags |= ((a.mood >> 29u) & 1u) * select(0u, 1u, S.first[M.figure].w == 1u);
  P.flags |= lately & 0xffff00u; P.mood.w = along;
  P.pos = vec3f(at, groundHeight(at));
  P.dirt = clamp(F.time / 14000.0 + 0.15 * seed(M.look, 21u), 0.0, 1.0);
  let horse = S.first[M.figure].y != 0xffffffffu; let beast = S.first[M.figure].w == 2u;
  // the crowd parts between the camera and its subject: each man is there or not, and takes a moment to change
  let was = f32(placed[i].flags >> 24u) / 255.0; var parted = false; var haste = 1.0;
  // a man struck down right before the lens stays out of sight until he lies on the ground
  if (S.reach.z > 0.0 && P.fallen < 1.6) {
    let v = P.pos + vec3f(0.0, 0.0, 1.2) - F.eye; let d = dot(v, F.forward); let side = length(v - F.forward * d);
    let slack = select(select(0.0, 1.0, horse && (P.flags & 1u) == 0u), 1.7, beast) + select(0.0, 0.35, was > 0.5);
    // right before the lens a head or a shoulder would fill the picture, so there the whole view is kept free; farther on, only the way to the subject
    let opening = mix(0.62, 0.13, smoothstep(0.5, 0.9, d / S.reach.z));
    // the marked man is never hidden where the camera looks at him, only where he passes before others
    parted = (i != F.witness || d < 0.85 * S.reach.z) && d < S.reach.z + select(slack, 0.0, beast) && side < 0.6 + slack + select(min(-d, 9.0) * 0.62, d * opening, d > 0.0);
    // those behind the lens make way unseen before it backs through them, and whoever still stands right in front of it goes at once
    haste = select(1.0, 1000.0, d < 4.5);
  }
  let thin = clamp(was + select(-S.reach.y, S.reach.y * haste, parted), 0.0, 1.0);
  P.flags |= u32(thin * 255.0 + 0.5) << 24u;
  placed[i] = P;
  var H = P; if (S.first[M.figure].w == 1u) { H = steed(i, P, M, F.time); if (H.fallen > 0.5) { H.flags &= 0x00ffffffu; } } if (horse) { placed[F.count + i] = H; }
  let hidden = thin > 0.996 && P.fallen < 1.6;
  if (life == 3u || (hidden && !(horse && H.fallen > 0.5))) { return; }     // has left the field, or stands in the way
  // a driver who has fallen from his elephant stays behind, seen or unseen by himself
  if (beast && F.time > M.drawn) {
    let at = unseated(M) + vec3f(0.0, 0.0, 1.0); var seen = true; for (var k = 0u; k < 5u; k++) { seen = seen && dot(F.planes[k].xyz, at) + F.planes[k].w > -7.6; }
    if (seen) {
      var l = nearness(F.focal * 1.8 / max(distance(at, F.eye), 0.1) * S.reach.x); if (l > 0u && l < 3u) { l++; }
      var s = 0xffffffffu; if (l < 4u) { s = claim(i, 0u); if (s == 0xffffffffu) { l = 4u; } } emit(M.figure, l, i, s);
    }
  }
  let r = select(select(7.6, 8.6, horse), 11.0, beast);
  if (!hidden && (!beast || F.time <= M.drawn) && inView(P.pos, r)) {
    let lod = worth(P, M.look); if (lod == 4u && seed(M.look, 31u) > S.share) { return; } var slot = 0xffffffffu; var l = lod; if (l < 4u) { slot = claim(i, 0u); if (slot == 0xffffffffu) { l = 4u; } }
    emit(M.figure, l, i, slot);
  }
  if (horse && H.fallen > -1.5 && inView(H.pos, r)) {
    var l = worth(H, M.look); if (l == 4u && seed(M.look, 31u) > S.share) { return; } if (beast) { l = nearness(tall(H.pos) * 1.6); } var slot = 0xffffffffu; if (l < 4u) { slot = claim(i, 1u); if (slot == 0xffffffffu) { l = 4u; } }
    emit(S.first[M.figure].y, l, i | MOUNT, slot);
  }
}
`;

const PAINT = /* wgsl */ `
const SKIN = 0u; const CLOTH = 1u; const CLOTH2 = 2u; const LEATHER = 3u; const BRONZE = 4u; const IRON = 5u; const MAIL = 6u; const HAIR = 7u; const WOOD = 8u;
const SHIELD = 9u; const BOARD = 10u; const RIM = 11u; const FEATHER = 12u; const FUR = 13u; const EYE = 14u; const COAT = 15u; const MANE = 16u; const HOOF = 17u; const SADDLE = 18u; const LINEN = 19u; const SCALE = 20u;
struct Look { cloth: vec4f, cloth2: vec4f, shield: vec4f, mark: vec4f, skin: vec4f, hair: vec4f, plume: vec4f, people: vec4f, code: vec4u };  // people: their color from above, and 1 for a mount; code: emblem family, hem, checks, 1 woven 2 camel 3 elephant or its driver
fn toLinear(c: vec3f) -> vec3f { return pow(c, vec3f(2.2)); }
`;

export const FIGURE = /* wgsl */ `
${COMMON}
${MEN}
${PAINT}
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var shadowMap: texture_depth_2d_array;
@group(0) @binding(2) var shadowSampler: sampler_comparison;
@group(1) @binding(0) var<storage, read> men: array<Man>;
@group(1) @binding(1) var<storage, read> placed: array<Placed>;
@group(1) @binding(2) var<storage, read> bones: array<vec4f>;
@group(1) @binding(3) var<storage, read> looks: array<Look>;
@group(2) @binding(0) var<uniform> cascade: vec4u;
${LIGHT}
struct In {
  @location(0) p: vec4f, @location(1) kind: vec4u, @location(2) n: vec4f, @location(3) skin: vec4u, @location(4) uv: vec4f, @location(5) who: vec2u,
};
struct Out {
  @builtin(position) at: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) local: vec3f,
  @location(3) uv: vec4f, @location(4) tone: vec4f, @location(5) @interpolate(flat) id: vec2u,
};
fn place(who: u32) -> u32 { return manOf(who) + select(0u, F.count, who >= MOUNT); }
fn bone(slot: u32, b: u32, p: vec4f) -> vec3f { let i = slot * 60u + b * 3u; return vec3f(dot(bones[i], p), dot(bones[i + 1u], p), dot(bones[i + 2u], p)); }
fn skinned(v: In) -> array<vec3f, 2> {
  let p = vec4f(v.p.xyz * 2.6, 1.0); let n = vec4f(v.n.xyz, 0.0); let w = f32(v.skin.z) / 255.0;
  var q = bone(v.who.y, v.skin.x, p); var m = bone(v.who.y, v.skin.x, n);
  if (v.skin.z < 255u) { q = mix(bone(v.who.y, v.skin.y, p), q, w); m = mix(bone(v.who.y, v.skin.y, n), m, w); }
  return array<vec3f, 2>(q, m);
}
/** A part can be absent: a shield thrown away, a javelin already gone. */
fn hidden(v: In) -> bool {
  let f = placed[place(v.who.x)].flags; let k = v.kind.w;
  return (k == 1u && (f & 4u) == 0u) || (k == 2u && (f & 4u) != 0u) || (k == 3u && (f & 2u) != 0u) || (k == 4u && (f & 6u) != 0u);   // a man with a bow in his hand has set his shield down
}
@vertex fn vs(v: In) -> Out {
  var o: Out; let s = skinned(v);
  o.world = s[0]; o.n = s[1]; o.local = v.p.xyz * 2.6; o.uv = v.uv; o.id = vec2u(v.who.x, v.kind.z);
  o.tone = vec4f(f32(v.skin.w) / 255.0, v.n.w, 0.0, 0.0);
  o.at = F.viewProj * vec4f(o.world, 1.0);
  if (hidden(v)) { o.at = vec4f(0.0, 0.0, -1.0, 0.0) * 0.0 + vec4f(2.0, 2.0, 2.0, 1.0); }
  return o;
}
@vertex fn vsShadow(v: In) -> @builtin(position) vec4f {
  // whoever makes way for the lens takes his shadow with him
  if (hidden(v) || (placed[place(v.who.x)].flags >> 24u) > 127u) { return vec4f(2.0, 2.0, 2.0, 1.0); }
  let p = vec4f(skinned(v)[0], 1.0);
  if (cascade.x == 0u) { return F.shadow0 * p; }
  return F.shadow1 * p;
}

fn seg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let q = p - a; let d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
/** Painted device of a shield. x: device, y: thin border line. Units are half widths of the board. */
fn device(family: u32, pick: u32, uv: vec2f) -> vec2f {
  var p = uv * 2.0 - 1.0; let r = length(p); var d = 9.0; var line = 9.0;
  if (family == 0u) {                                   // Roman and Italian boards
    let q = abs(p);
    if (pick == 0u) { for (var k = 0; k < 4; k++) { let f = f32(k); d = min(d, seg(q, vec2f(0.17, 0.13 + 0.10 * f), vec2f(0.78 - 0.10 * f, 0.30 + 0.17 * f)) - 0.030 + 0.010 * q.x); } }
    else if (pick == 1u) { d = abs(length(p * vec2f(1.0, 0.92)) - 0.66) - 0.045; d = min(d, abs(length(p * vec2f(1.0, 0.92)) - 0.50) - 0.02); }
    else { let a = atan2(q.x, q.y); d = min(seg(q, vec2f(0.0, 0.25), vec2f(0.0, 0.86)) - 0.05 * (1.0 - q.y * 0.8), min(seg(q, vec2f(0.12, 0.16), vec2f(0.62, 0.56)) - 0.05 * (1.0 - r * 0.7), abs(q.y - 0.62 + q.x * 0.55) - 0.025 + step(0.34, q.x))); line = a; }
    line = abs(max(q.x, q.y * 0.98) * 0.35 + r * 0.65 - 0.86) - 0.016;
  } else if (family == 1u) {                            // Gallic: whirls and lyres
    let q = vec2f(p.x, abs(p.y));
    if (pick == 0u) { for (var k = 0; k < 3; k++) { let a = f32(k) * 2.0944; let c = cos(a); let s = sin(a); let z = vec2f(p.x * c - p.y * s, p.x * s + p.y * c); let t = z - vec2f(0.0, 0.34); let u = atan2(t.y, t.x); let rr = length(t); d = min(d, abs(rr - 0.10 - 0.032 * (u + 3.14)) - 0.030); } }
    else if (pick == 1u) { let t = vec2f(abs(p.x), q.y) - vec2f(0.30, 0.46); d = abs(length(t) - 0.24) - 0.040; d = max(d, 0.10 - t.y - abs(t.x) * 0.2 - 0.25); d = min(d, seg(vec2f(abs(p.x), q.y), vec2f(0.10, 0.18), vec2f(0.14, 0.78)) - 0.034); d = min(d, length(t) - 0.075); }
    else { d = abs(p.x * 0.9 + 0.22 * sin(p.y * 5.2)) - 0.055; d = min(d, length(vec2f(abs(p.x) - 0.50, q.y - 0.34)) - 0.10); }
    line = abs(r - 0.88) - 0.014;
  } else if (family == 2u) {                            // Iberian: rings and dots
    let n = select(8.0, 12.0, pick == 1u); let a = atan2(p.y, p.x); let k = (fract(a / 6.2831853 * n) - 0.5) * 6.2831853 / n; let q = r * vec2f(cos(k), sin(k));
    d = min(length(q - vec2f(0.68, 0.0)) - 0.065, abs(r - 0.50) - 0.022); if (pick == 2u) { d = max(abs(fract(a / 6.2831853 * 8.0) - 0.5) - 0.17 , abs(r - 0.66) - 0.17) * 0.6; }
    line = abs(r - 0.86) - 0.020;
  } else if (family == 4u) {                            // Greek: one bold figure in the middle of a bronze disc
    if (pick == 0u) { for (var k = 0; k < 3; k++) { let a = f32(k) * 2.0944; let c = cos(a); let s = sin(a); let z = vec2f(p.x * c - p.y * s, p.x * s + p.y * c); d = min(d, min(seg(z, vec2f(0.0), vec2f(0.05, 0.34)) - 0.085, min(seg(z, vec2f(0.05, 0.34), vec2f(0.30, 0.46)) - 0.055, seg(z, vec2f(0.30, 0.46), vec2f(0.34, 0.62)) - 0.040))); } }      // three running legs
    else if (pick == 1u) { d = max(length(p - vec2f(0.0, -0.02)) - 0.56, 0.50 - length(p - vec2f(0.0, 0.20))); }                   // moon
    else if (pick == 2u) { d = abs(r - 0.42) - 0.12; d = min(d, r - 0.13); }                                                         // rings
    else if (pick == 3u) { let q = vec2f(abs(p.x), p.y); d = min(length(q * vec2f(1.0, 0.82) - vec2f(0.0, -0.12)) - 0.26, min(seg(q, vec2f(0.10, 0.10), vec2f(0.52, 0.50)) - 0.10 * (1.0 - q.x * 0.9), min(seg(q, vec2f(0.12, -0.10), vec2f(0.60, 0.12)) - 0.07 * (1.0 - q.x * 0.8), length(p - vec2f(0.0, 0.34)) - 0.11))); }  // a bird rising
    else if (pick == 4u) { let a = atan2(p.y, p.x); d = r - 0.30 - 0.34 * pow(abs(cos(a * 4.0)), 3.0); }                             // star
    else { let q = vec2f(abs(p.x), p.y); d = min(min(seg(q, vec2f(0.0, -0.62), vec2f(0.0, 0.56)) - 0.050, seg(q, vec2f(0.0, 0.10), vec2f(0.26, 0.16)) - 0.050), min(seg(q, vec2f(0.26, 0.16), vec2f(0.30, 0.50)) - 0.050, min(seg(q, vec2f(0.30, 0.52), vec2f(0.22, 0.40)), seg(q, vec2f(0.0, 0.62), vec2f(0.08, 0.46))) - 0.035)); }      // trident
    line = abs(r - 0.80) - 0.012;
  } else if (family == 5u) {                            // Persian wicker: withies threaded through a hide in stepped rows
    let q = p * vec2f(4.0, 9.0); let row = floor(q.y); let z = abs(fract(q.x + 0.5 * (row - 2.0 * floor(row * 0.5))) - 0.5) - 0.25; d = max(abs(fract(q.y) - 0.5 - z) - 0.13, abs(p.x) - 0.86) * 0.12;
    line = abs(max(abs(p.x), abs(p.y)) - 0.90) - 0.02;
  } else {                                              // Punic: crescent, sun, palm
    if (pick == 0u) { d = max(length(p - vec2f(0.0, 0.42)) - 0.23, 0.20 - length(p - vec2f(0.0, 0.52))); d = min(d, length(p - vec2f(0.0, 0.56)) - 0.07); let h = abs(p.y + 0.48); d = min(d, max(abs(p.x) - 0.30 + h * 0.9, h - 0.24)); }
    else { let a = atan2(p.y, abs(p.x)); d = abs(r - 0.62) - 0.03; d = min(d, max(abs(fract(a / 6.2831853 * 16.0) - 0.5) - 0.20, abs(r - 0.76) - 0.09) * 0.7); }
    line = abs(r - 0.92) - 0.012;
  }
  return vec2f(d, line);
}
fn ink(d: f32) -> f32 { let w = max(fwidth(d), 1e-4); return 1.0 - smoothstep(-w * 0.6, w * 0.6, d); }

fn painted(o: Out) -> vec4f {
  let M = men[manOf(o.id.x)]; let P = placed[place(o.id.x)]; let L = looks[M.figure]; let mat = o.id.y;
  let s0 = seed(M.look, 5u); let s1 = seed(M.look, 6u); let s2 = seed(M.look, 7u); let u0 = hash1(M.unit * 7u + 3u);
  let view = normalize(F.eye - o.world); let dist = distance(F.eye, o.world);
  var n = normalize(o.n); if (dot(n, view) < -0.25) { n = -n; }
  let ao = o.tone.x; let curv = o.tone.y;
  let near = 1.0 - smoothstep(9.0, 26.0, dist); let q = o.local;
  var c = vec3f(0.5); var gloss = 0.0; var sheen = 0.0; var edge = 0.55; var wash = 0.55;
  let brush = noise2(vec2f(q.x * 90.0 + q.z * 40.0, q.z * 26.0 + q.y * 70.0)) - 0.5;
  switch (mat) {
    case SKIN: {
      c = mix(L.skin.rgb, L.skin.rgb * vec3f(0.80, 0.72, 0.66), s0 * L.skin.a);
      let red = (o.uv.z - 0.5) * 2.0; c = mix(c, c * vec3f(1.02, 0.64, 0.58), max(red, 0.0) * 0.85); c = mix(c, L.hair.rgb * 0.8, max(-red, 0.0) * 0.8);
      c *= 1.0 + 0.10 * (1.0 - P.mood.x) * vec3f(0.6, -0.9, -0.9); sheen = 0.10 + 0.25 * (1.0 - P.mood.x); wash = 0.8;
    }
    case CLOTH: { c = mix(L.cloth.rgb, L.cloth.rgb * mix(vec3f(0.72, 0.70, 0.72), vec3f(1.22, 1.14, 1.02), s1), L.cloth.a);
      if (L.code.y == 1u) { let hem = smoothstep(0.012, 0.0, abs(q.z - 0.625 - 0.012 * s0) - 0.010); c = mix(c, L.mark.rgb, hem * near * step(q.z, 0.80)); }
      if (L.code.w == 1u) {                                // woven rosettes, and a band down the front
        let g = vec2f(atan2(q.x, q.y) * 5.0, q.z * 17.0); let cell = fract(g + vec2f(0.5 * f32(i32(floor(g.y)) & 1), 0.0)) - 0.5; let dot_ = 1.0 - smoothstep(0.16, 0.24, length(cell)); let band = 1.0 - smoothstep(0.022, 0.028, abs(q.x)); c = mix(c, L.mark.rgb, max(dot_ * 0.8 * (1.0 - band), band * 0.8 * step(0.0, q.y)) * near); }
      wash = 0.9; }
    case CLOTH2: { c = mix(L.cloth2.rgb, L.cloth2.rgb * mix(vec3f(0.7), vec3f(1.2), s2), L.cloth2.a);
      if (L.code.z == 1u) { let g = vec2f(fract(q.z * 14.0), fract(atan2(q.y, abs(q.x) - 0.105) * 1.6 + q.z * 2.0)); let band = step(0.72, g.x) * 0.5 + step(0.72, g.y) * 0.5; c = mix(c, L.mark.rgb, band * 0.62 * near); } wash = 0.9; }
    case LEATHER: { c = mix(vec3f(0.33, 0.21, 0.14), vec3f(0.48, 0.32, 0.20), s1); gloss = 0.10; }
    case BRONZE: { c = mix(vec3f(0.80, 0.60, 0.30), vec3f(0.62, 0.45, 0.24), s2 * 0.8); c = mix(c, vec3f(0.36, 0.48, 0.40), clamp(-curv, 0.0, 1.0) * 0.35 * s0); gloss = 1.0; edge = 0.9; wash = 1.0; }
    case IRON: { c = vec3f(0.60, 0.62, 0.65) * mix(0.82, 1.05, s1); c = mix(c, vec3f(0.45, 0.31, 0.22), 0.25 * s0 * step(0.15, brush)); gloss = 0.9; edge = 0.9; }
    case MAIL: { c = vec3f(0.47, 0.49, 0.53) * mix(0.85, 1.08, s1); let r = vec2f(atan2(q.y, q.x) * 26.0, q.z * 118.0); let ring = sin(r.x * 3.14159 + floor(r.y) * 1.5708) * sin(r.y * 3.14159); c *= 1.0 + 0.42 * ring * near; gloss = 0.45; }
    case HAIR: { c = L.hair.rgb * mix(0.65, 1.35, s2) * (1.0 + 0.5 * brush); sheen = 0.18; wash = 1.0; }
    case WOOD: { c = vec3f(0.60, 0.44, 0.28) * (0.9 + 0.28 * noise2(vec2f(q.x * 240.0 + q.z * 160.0, q.y * 9.0))); }
    case SHIELD: {
      c = L.shield.rgb * (0.94 + 0.12 * u0); let d = device(L.code.x, u32(select(u0 * 2.99, s2 * 5.99, L.code.x == 4u)), o.uv.xy);   // Greeks chose their own
      var m = L.mark.rgb; if (hash1(M.look ^ 77u) < 0.018) { let k = c; c = m; m = k; }             // the few men a viewer can find again
      c = mix(c, m, ink(d.x) * 0.95); c = mix(c, mix(m, c, 0.15), ink(d.y) * 0.85);
      if (L.code.x == 4u) { gloss = 0.55; edge = 0.9; }
      let wear = noise2(o.uv.xy * vec2f(38.0, 60.0) + s0 * 90.0) * 0.6 + noise2(o.uv.xy * 9.0 + s1 * 50.0) * 0.4; let age = 0.10 + 0.22 * P.dirt + 0.10 * s2;
      c = mix(c, vec3f(0.66, 0.55, 0.42), smoothstep(1.0 - age, 1.06 - age, wear) * 0.75);
      let spent = 3u - min((P.flags >> 5u) & 3u, 3u); let bare = select(vec3f(0.45, 0.33, 0.23), vec3f(0.40, 0.29, 0.13), L.code.x == 4u);
      c = mix(c, vec3f(0.66, 0.55, 0.42) * select(1.0, 0.55, L.code.x == 4u), smoothstep(0.86 - 0.17 * f32(spent), 0.92 - 0.17 * f32(spent), wear) * 0.85 * f32(min(spent, 1u)));
      // blows it has stopped: cuts, more as it wears, and by the end splits along the grain and a rim hacked away
      for (var k = 0u; k < 1u + 5u * min(spent, 2u); k++) { let h = vec3f(seed(M.look, 40u + k), seed(M.look, 60u + k), seed(M.look, 80u + k)); let from_ = vec2f(0.12) + 0.76 * h.xy; let cut = seg(o.uv.xy, from_, from_ + vec2f(0.26 * (h.z - 0.5), 0.05 + 0.08 * h.x)); c = mix(c, bare, (1.0 - smoothstep(0.004, 0.010, cut)) * near * step(0.3, s2 + f32(spent))); }
      if (spent > 0u) { for (var k = 0u; k < 2u * spent; k++) { let h = seed(M.look, 100u + k); let a = 6.283 * seed(M.look, 110u + k); let e = 0.5 + 0.5 * vec2f(sin(a), cos(a)); let bite = length((o.uv.xy - e) * vec2f(1.0, 1.7)) + 0.10 * (noise2(o.uv.xy * 34.0) - 0.5); c = mix(c, bare * (0.8 + 0.5 * noise2(o.uv.xy * vec2f(120.0, 9.0))), 1.0 - smoothstep(0.07 + 0.09 * h, 0.09 + 0.09 * h, bite)); } }
      if (spent > 1u) { let x = 0.25 + 0.5 * s1 + 0.012 * noise2(vec2f(o.uv.y * 30.0, s0 * 9.0)); let split = abs(o.uv.x - x) + 0.03 * smoothstep(0.35, 0.55, abs(o.uv.y - step(0.5, s2))); c = mix(c, vec3f(0.10, 0.07, 0.05), 1.0 - smoothstep(0.005, 0.012, split)); }
    }
    case BOARD: { c = vec3f(0.62, 0.48, 0.33) * (0.88 + 0.2 * noise2(vec2f(o.uv.x * 14.0, o.uv.y * 160.0))); }
    case RIM: { c = select(vec3f(0.40, 0.26, 0.17), vec3f(0.55, 0.42, 0.24), L.code.x == 0u); edge = 0.8; }
    case FEATHER: { c = L.plume.rgb; if (hash1(M.look ^ 77u) < 0.018) { c = vec3f(0.93, 0.91, 0.86); } let v = abs(fract(q.z * 46.0 + abs(q.x) * 30.0) - 0.5); c *= 0.88 + 0.35 * v * near; }
    case FUR: { c = mix(vec3f(0.44, 0.39, 0.34), vec3f(0.62, 0.54, 0.44), s1) * (0.85 + 0.6 * noise2(vec2f(q.x * 160.0, q.z * 60.0 + q.y * 50.0))); wash = 1.0; }
    case EYE: { let e = length(o.uv.xy - 0.5); c = vec3f(0.70, 0.64, 0.57); c = mix(c, mix(vec3f(0.20, 0.12, 0.07), vec3f(0.33, 0.42, 0.46), step(0.72, s2) * L.skin.r), 1.0 - smoothstep(0.22, 0.26, e)); c = mix(c, vec3f(0.02), 1.0 - smoothstep(0.09, 0.12, e));
      c *= mix(0.35, 1.0, smoothstep(0.72, 0.56, o.uv.y)); gloss = 0.35; if (q.y > 0.6) { c = vec3f(0.07, 0.05, 0.04); } }           // horses have dark eyes
    case COAT: {
      let h = hash1(M.look ^ 99u); c = mix(vec3f(0.40, 0.24, 0.14), vec3f(0.27, 0.17, 0.11), s1); if (h > 0.55) { c = vec3f(0.52, 0.33, 0.19); } if (h > 0.74) { c = vec3f(0.17, 0.13, 0.11); } if (h > 0.86) { c = vec3f(0.70, 0.67, 0.62) * (0.92 + 0.12 * noise2(q.yz * 14.0)); }
      let low = 1.0 - smoothstep(0.35, 0.75, q.z); c = mix(c, c * 0.45, low * step(h, 0.86) * 0.8);
      if (s2 > 0.6) { let sock = 1.0 - smoothstep(0.22, 0.26, q.z + 0.03 * s0); c = mix(c, vec3f(0.80, 0.76, 0.69), sock * step(0.0, q.x * q.y * (s0 - 0.5))); let blaze = smoothstep(0.018, 0.010, abs(q.x)) * step(1.02, q.y) * step(1.42, q.z + (q.y - 1.02) * 0.9); c = mix(c, vec3f(0.84, 0.80, 0.74), blaze); }
      // a horse ridden hard is dark with sweat on neck, shoulders and flanks, and white with lather where the reins and the cloth rub
      let sweat = smoothstep(0.15, 0.65, 1.0 - P.mood.x) * f32(L.code.w < 2u); let wet = smoothstep(0.35, 0.65, noise2(q.yz * 7.0 + s0 * 30.0) + 0.35 * smoothstep(0.1, 0.6, q.y)) * smoothstep(0.7, 0.95, q.z);
      c *= 1.0 - 0.42 * sweat * wet; gloss = max(gloss, 0.35 * sweat * wet);
      let rub = smoothstep(0.10, 0.0, abs(q.y - 0.52 + 0.25 * (q.z - 1.2))) * smoothstep(0.85, 1.05, q.z); c = mix(c, vec3f(0.90, 0.88, 0.83), sweat * rub * smoothstep(0.42, 0.62, noise2(q.yz * 90.0)) * 0.55 * near);
      if (L.code.w == 2u) { c = mix(vec3f(0.74, 0.58, 0.39), vec3f(0.56, 0.41, 0.27), h) * (0.88 + 0.24 * noise2(q.yz * 40.0)); c *= 1.0 - 0.25 * smoothstep(1.35, 1.65, q.z); }      // a camel
      if (L.code.w == 3u) {                                // an elephant: grey hide under red dust, crazed like dry mud, paler and freckled where it is thin
        c = mix(vec3f(0.40, 0.37, 0.35), vec3f(0.31, 0.285, 0.275), h) * (0.86 + 0.28 * noise2(q.yz * 5.0 + s0 * 20.0));
        let u = vec2f(q.y + 0.35 * q.x, q.z + 0.25 * q.x); let crack = min(abs(noise2(u * 21.0) - 0.5), abs(noise2(u.yx * 33.0 + 7.0) - 0.5)); c *= mix(1.0, 0.80 + 0.20 * smoothstep(0.0, 0.07, crack), near);
        let thin = max(smoothstep(0.42, 0.75, abs(q.x)) * step(0.7, q.y), smoothstep(1.72, 1.90, q.y)) * smoothstep(0.52, 0.72, noise2(q.xz * 26.0 + s1 * 9.0)); c = mix(c, vec3f(0.66, 0.50, 0.44), thin * 0.45);
        c = mix(c, vec3f(0.55, 0.42, 0.31), (0.16 + 0.34 * P.dirt) * smoothstep(-0.2, 0.9, n.z) + 0.30 * (1.0 - smoothstep(0.3, 1.1, q.z))); }
      sheen = 0.22; wash = 0.8; gloss = 0.08; }
    case MANE: { let h = hash1(M.look ^ 99u); c = select(vec3f(0.12, 0.09, 0.08), vec3f(0.62, 0.58, 0.52), h > 0.86); if (h > 0.55 && h < 0.74) { c = vec3f(0.60, 0.44, 0.27); } c *= 1.0 + 0.7 * brush; sheen = 0.2; }
    case SCALE: {                                          // rows of small plates, each lapping the one below
      let bronze = step(0.72, s1); c = mix(vec3f(0.50, 0.53, 0.58), vec3f(0.72, 0.54, 0.29), bronze) * mix(0.85, 1.08, s2);
      let round_ = max(length(q.xy), 0.09); let row = q.z * 44.0; let g = vec2f(atan2(q.y, q.x) * round(round_ * 40.0) + 0.5 * f32(i32(floor(row)) & 1), row); let f = fract(g) - vec2f(0.5, 0.0);
      let lap = smoothstep(0.10, 0.42, f.y - 0.55 * (1.0 - sqrt(max(0.0, 1.0 - 3.6 * f.x * f.x)))); c *= mix(1.0, 0.50 + 0.62 * lap, near); gloss = 0.7; edge = 0.8; }
    case LINEN: { c = mix(vec3f(0.90, 0.86, 0.77), vec3f(0.78, 0.71, 0.59), s1 * 0.8); let tie = step(0.94, fract(q.z * 7.0 + 0.2)); c = mix(c, L.shield.rgb * 0.8, tie * near * step(1.0, q.z) * 0.7); wash = 0.9; }
    case HOOF: { c = vec3f(0.24, 0.20, 0.17); if (L.code.w == 3u) { c = mix(vec3f(0.55, 0.48, 0.40), mix(vec3f(0.86, 0.79, 0.64), vec3f(0.70, 0.58, 0.42), smoothstep(1.35, 1.75, q.z)), step(0.5, q.z)); gloss = 0.35; } }
    default: { c = L.shield.rgb * mix(0.72, 1.0, s1); let b = min(abs(q.y - 0.24), abs(q.y + 0.28)); c = mix(c, L.mark.rgb, (1.0 - smoothstep(0.012, 0.018, b)) * 0.9); }
  }
  // wounds, as many as he has had, on the parts that were struck; the blood runs down and dries brown
  if ((M.scars & 0x7fffu) != 0u && near > 0.0 && (mat < HAIR || mat == LINEN || mat == SCALE || mat == COAT)) {
    var wet = 0.0; let of_horse = mat == COAT;
    for (var part = select(0u, 4u, of_horse); part < select(4u, 5u, of_horse); part++) {
      let n = min(u32(wounds(M, part)), 3u);
      for (var k = 0u; k < n; k++) {
        let h = vec3f(seed(M.look, 200u + part * 8u + k), seed(M.look, 240u + part * 8u + k), seed(M.look, 280u + part * 8u + k)); let m = select(-1.0, 1.0, h.x > 0.5); var at = vec3f(0.16 * sin(2.4 * (h.x - 0.5)), 0.12, 1.06 + 0.30 * h.y);
        if (part == 0u) { at = vec3f(0.07 * m, 0.07, 1.60 + 0.10 * h.y); } if (part == 2u) { let t = 0.12 + 0.36 * h.y; at = vec3f(m * (0.185 + 0.5227 * t), 0.03, 1.42 - 0.8525 * t); }
        if (part == 3u) { at = vec3f(0.105 * m, 0.06, 0.28 + 0.42 * h.y); } if (part == 4u) { at = vec3f(0.24 * m, 0.55 - 0.9 * h.y, 0.95 + 0.25 * h.z); }
        var d = q - at; if (part == 0u) { d.y *= 0.4; } let size = select(select(0.045, 0.026, part == 0u), 0.09, of_horse) * (0.8 + 0.7 * h.z); if (d.z < 0.0) { d.z *= 0.30; }
        wet = max(wet, 1.0 - smoothstep(0.75, 1.15, length(d) / size + 0.7 * (noise2(vec2f(q.x * 60.0 + q.y * 40.0, q.z * 22.0)) - 0.5)));
      }
    }
    c = mix(c, vec3f(0.33, 0.075, 0.06), wet * 0.80 * near); gloss = mix(gloss, 0.18, wet);
  }
  c = toLinear(c);
  // from afar a man settles into the pigment of his people, as the marks beyond him do
  let far = max(max(smoothstep(45.0, 240.0, dist) * 0.42, 0.75 - 0.75 * smoothstep(12.0, 26.0, F.focal * 1.8 / dist)), veiled(P.pos) * 0.9); if (far > 0.0 && mat < COAT) { c = mix(c, toLinear(L.people.rgb) * mix(0.85, 1.2, s1), far); }
  // brush, wash and edge, as on a painted model
  c *= 1.0 + 0.16 * brush * near;
  c *= 1.0 - clamp(-curv, 0.0, 1.0) * wash * 0.62 * vec3f(0.85, 1.0, 1.05);
  c = mix(c, c * 1.35 + 0.035, clamp(curv, 0.0, 1.0) * edge * 0.55);
  // the road and the day settle on everyone from the feet up
  let foot = o.world.z - P.pos.z; let dust = clamp(P.dirt * 1.1, 0.0, 1.0) * (1.0 - smoothstep(0.05, 0.75 + 0.5 * P.dirt, foot)) * (0.55 + 0.9 * noise2(q.xz * 18.0 + s0 * 30.0));
  c = mix(c, vec3f(0.50, 0.42, 0.31), clamp(dust * 0.62, 0.0, 0.7));
  // the fallen give their color back to the paper
  let gone = smoothstep(4.0, 90.0, coldness(M, P, F.time)); if (gone > 0.0) { let g = dot(c, vec3f(0.3, 0.55, 0.15)); c = mix(c, mix(vec3f(g), vec3f(0.62, 0.56, 0.48), 0.45), gone * 0.55); }

  let shade = sunlight(o.world, n) * cloudShade(o.world.xy);
  let wrap = clamp((dot(n, F.sun) + 0.22) / 1.22, 0.0, 1.0); let direct = mix(wrap * wrap, wrap, 0.4) * shade;
  let up = n.z * 0.5 + 0.5; let packed = 1.0 - 0.42 * P.mood.z * (1.0 - smoothstep(0.2, 1.5, foot));
  let ambient = mix(vec3f(0.34, 0.30, 0.25), F.skyColor, up) * ao * packed;
  var lit = c * (F.sunColor * direct * mix(0.55, 1.0, ao) + ambient);
  let h = normalize(view + F.sun); let nh = max(dot(n, h), 0.0); let rim = pow(1.0 - max(dot(n, view), 0.0), 3.0);
  if (gloss > 0.0) {
    let r = reflect(-view, n); let env = mix(vec3f(0.30, 0.25, 0.20), vec3f(1.0, 0.98, 0.94), smoothstep(-0.15, 0.55, r.z));
    lit = mix(lit, c * env * 1.25 * ao, 0.42 * gloss) + c * F.sunColor * shade * gloss * (pow(nh, 38.0) * 2.6 + pow(nh, 9.0) * 0.35);
  }
  lit += (c + 0.05) * rim * F.skyColor * (0.18 + sheen) * ao;
  lit = aerialAt(lit, o.world, kept(o.world));
  return vec4f(pow(clamp(lit, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)), 1.0);
}
@fragment fn fs(o: Out) -> @location(0) vec4f { return painted(o); }
/** For men near a camera that stands in the crowd: those in its way dissolve like a dry brush. Kept apart since discarding costs early depth tests. */
struct Coverage { @location(0) color: vec4f, @builtin(sample_mask) mask: u32 };
@fragment fn fsNear(o: Out) -> Coverage {
  // a spear that reaches across the lens goes with them, though the man who holds it stands to the side
  let thin = max(f32(placed[place(o.id.x)].flags >> 24u) / 255.0, 1.0 - smoothstep(2.2, 3.4, distance(o.world, F.eye))); let grain = fract(52.9829189 * fract(dot(floor(o.at.xy), vec2f(0.06711056, 0.00583715))));
  // the ink reads the first sample of every pixel, so that one goes all at once: among scattered pixels each would be ringed with ink
  let whole = thin < 0.5; let kept = (1u << min(u32(clamp(4.0 * (1.0 - thin) - f32(whole), 0.0, 3.0) + grain), 3u)) - 1u; let turn = u32(grain * 16.0) % 3u;
  return Coverage(painted(o), ((((kept << turn) | (kept >> (3u - turn))) & 7u) << 1u) | u32(whole));
}
`;

/** Javelins and arrows that a man's shield has caught, as many as the battle counted. They stay in it. */
export const SHAFTS = 8;
export const SHAFT = /* wgsl */ `
${COMMON}
${MEN}
${PAINT}
@group(0) @binding(0) var<uniform> F: Frame;
@group(1) @binding(0) var<storage, read> men: array<Man>;
@group(1) @binding(1) var<storage, read> placed: array<Placed>;
@group(1) @binding(2) var<storage, read> bones: array<vec4f>;
@group(1) @binding(3) var<storage, read> looks: array<Look>;
@group(1) @binding(4) var<storage, read> jobs: array<vec2u>;
@group(1) @binding(5) var<storage, read> kinds: array<vec4u>;
struct Out { @builtin(position) at: vec4f, @location(0) k: vec2f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) n: u32) -> Out {
  var o: Out; o.at = vec4f(2.0, 2.0, 2.0, 1.0); let job = jobs[n + 1u]; if ((job.y & MOUNT) != 0u) { return o; }
  let M = men[job.x]; let P = placed[job.x]; let k = vi / 6u; if (k >= ((M.scars >> 15u) & 15u) || (P.flags & 2u) != 0u || (P.flags >> 24u) > 90u) { return o; }
  let K = kinds[M.figure]; if (K.w == 2u && (P.flags & 4u) != 0u) { return o; }                       // his shield is on his back while he shoots
  if (K.y == 0u && looks[M.figure].code.x == 4u && k > 2u) { return o; }      // most glance off a bronze face
  let arrow = ((M.scars >> 19u) & 1u) == 1u; let h = vec3f(seed(M.look, 300u + k), seed(M.look, 320u + k), seed(M.look, 340u + k)); let half_ = select(vec2f(0.17, 0.17), vec2f(0.22, 0.42), K.y == 1u);
  let root = vec4f((h.x * 2.0 - 1.0) * half_.x, 0.03, (h.y * 2.0 - 1.0) * half_.y, 1.0); let out = vec4f(0.5 * (h.z - 0.5), 1.0, select(-0.35 - 0.4 * h.x, 0.15 + 0.35 * h.x, arrow), 0.0);
  let b = job.y * 60u + 48u; let a = vec3f(dot(bones[b], root), dot(bones[b + 1u], root), dot(bones[b + 2u], root)); let d = normalize(vec3f(dot(bones[b], out), dot(bones[b + 1u], out), dot(bones[b + 2u], out)));
  let corner = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(0, 1), vec2f(0, 1), vec2f(1, 0), vec2f(1, 1))[vi % 6u]; let dist = distance(a, F.eye); if (dist < 1.6) { return o; } let side = normalize(cross(d, normalize(F.eye - a)) + vec3f(1e-5, 0, 0));
  let w = max(select(0.010, 0.005, arrow), dist * F.pixel * 0.5) + select(0.0, 0.010, arrow && corner.y > 0.5); let long = select(1.05, 0.60, arrow);
  o.at = F.viewProj * vec4f(a + d * long * corner.y + side * (corner.x - 0.5) * 2.0 * w, 1.0); o.k = vec2f(corner.x, corner.y + select(0.0, 2.0, arrow)); return o;
}
@fragment fn fs(o: Out) -> @location(0) vec4f {
  let arrow = o.k.y > 1.5; let y = o.k.y - select(0.0, 2.0, arrow); var c = mix(vec3f(0.36, 0.26, 0.18), vec3f(0.55, 0.42, 0.28), 1.0 - 2.0 * abs(o.k.x - 0.4)); if (!arrow && y < 0.45) { c = vec3f(0.40, 0.41, 0.43); } if (arrow && y > 0.80) { c = vec3f(0.86, 0.83, 0.76); }
  return vec4f(c, 1.0);
}
`;

/** Men too small to be figures: a small painted mark that never covers more ground than the man holds. */
export const MARK = /* wgsl */ `
${COMMON}
${MEN}
${PAINT}
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var shadowMap: texture_depth_2d_array;
@group(0) @binding(2) var shadowSampler: sampler_comparison;
@group(1) @binding(0) var<storage, read> men: array<Man>;
@group(1) @binding(1) var<storage, read> placed: array<Placed>;
@group(1) @binding(2) var<storage, read> bones: array<vec4f>;
@group(1) @binding(3) var<storage, read> looks: array<Look>;
${LIGHT}
struct Out { @builtin(position) at: vec4f, @location(0) color: vec3f, @location(1) world: vec3f, @location(2) n: vec3f, @location(3) far: f32 };
fn place(who: u32) -> u32 { return manOf(who) + select(0u, F.count, who >= MOUNT); }
fn frameOf(i: u32) -> mat3x3f { let P = placed[i]; let c = cos(P.yaw); let s = sin(P.yaw); return mat3x3f(vec3f(c, -s, 0), vec3f(s, c, 0), vec3f(0, 0, 1)); }
@vertex fn vs(@location(0) p: vec4f, @location(1) n: vec4f, @location(5) who: vec2u) -> Out {
  let P = placed[place(who.x)]; let M = men[manOf(who.x)]; let L = looks[M.figure]; let R = frameOf(place(who.x)); let mount = who.x >= MOUNT; var o: Out;
  let d = distance(P.pos, F.eye); let px = F.focal / d; let part = u32(p.w + 0.5);
  // the higher the view, the more a man's mark fills the ground he holds, until ranks close into one shape and only a broken body shows paper between its men
  let high = smoothstep(110.0, 420.0, d); let ridden = mount; var grow = mix(vec2f(1.0), select(vec2f(1.75, 2.9), vec2f(1.9, 1.05), ridden), high) * clamp(1.5 / max(px * 1.0, 0.01), 1.0, 1.35);
  // leaders and messengers ride alone, so from high up each is drawn large enough to be found
  let staff = ((M.place >> 16u) & 255u) >= 5u; if (staff) { grow = mix(vec2f(1.0), vec2f(1.9, 1.3) * clamp(9.0 / max(px * 2.4, 0.01), 1.0, 5.0), high); }
  let s0 = seed(M.look, 5u); var q = p.xyz; var m = n.xyz;
  let v = length(P.vel); let bob = sin((P.odo + s0) * 12.566) * min(v, 1.5) * 0.05;
  q.x *= grow.x; q.y *= grow.y; if (P.act.w > 0.5) { q.z *= 1.04; }
  let own = mix(L.shield.rgb, L.people.rgb, smoothstep(40.0, 120.0, d)); var color = own;
  if (part == 1u) { color = mix(L.cloth.rgb, own, 0.30); } if (part == 2u) { color = mix(L.skin.rgb, L.hair.rgb, 0.45); if (L.plume.a > 0.0) { color = mix(vec3f(0.74, 0.57, 0.32), L.plume.rgb, 0.35); } }
  if (part == 3u) { color = mix(vec3f(0.36, 0.23, 0.15), vec3f(0.62, 0.55, 0.47), step(0.86, hash1(M.look ^ 99u))); }
  let beast = L.code.w == 3u; let thrown = beast && part != 3u && (F.time > M.drawn || P.fallen > 0.8);
  if (beast && part == 3u) { color = vec3f(0.37, 0.34, 0.325); }
  if (beast) { q = p.xyz * mix(1.0, 1.12, high); if (part != 3u && !thrown) { q += vec3f(0.0, 1.16, 1.52); } }
  if ((P.flags & 2u) != 0u && part == 0u) { q *= vec3f(0.3, 0.3, 0.5); color = L.skin.rgb; }
  // far off, every man settles into the pigment of his people
  let far = smoothstep(130.0, 520.0, d); color = toLinear(color * (1.0 + 0.16 * (s0 - 0.5) * (1.0 - far))); color = mix(color, toLinear(L.people.rgb) * select(1.0, 1.12, part == 2u) * (0.94 + 0.16 * s0), max(far, veiled(P.pos)) * 0.90); if (staff) { color *= mix(1.0, 0.30, high); }
  if (thrown) {
    let at = select(P.pos + R * vec3f(select(-2.7, 2.7, seed(M.look, 11u) > 0.5), 1.2, 0.0), unseated(M), F.time > M.drawn);
    o.world = at + vec3f(q.x, q.z - 0.9, 0.12 + 0.5 * q.y); m = vec3f(n.x, n.z, n.y);
  } else if (beast && P.fallen >= 0.0) {
    let k = ramp(1.0, 2.9, P.fallen) * select(-1.55, 1.55, seed(M.look, 11u) > 0.5); let z = q.z - 1.55;
    o.world = P.pos + R * vec3f(cos(k) * q.x + sin(k) * z + 0.55 * k, q.y, cos(k) * z - sin(k) * q.x + mix(1.55, 0.62, abs(k) / 1.55)); m = R * vec3f(cos(k) * n.x + sin(k) * n.z, n.y, cos(k) * n.z - sin(k) * n.x);
    let g = dot(color, vec3f(0.3, 0.55, 0.15)); color = mix(color, mix(vec3f(g), vec3f(0.60, 0.54, 0.46), 0.5), 0.40 * smoothstep(4.0, 90.0, coldness(M, P, F.time)));
  } else if (P.fallen >= 0.0) {
    let breath = alive(M, P, F.time); let k = smooth01(P.fallen / 0.9) * (1.0 - 0.25 * breath); let a = P.spare; let back = vec3f(sin(a), cos(a), 0.0); let side = vec3f(back.y, -back.x, 0.0);
    let up = mix(vec3f(0, 0, 1), back, k); let out = mix(R[1], vec3f(0, 0, 1), k); let h = q.z - 0.9 * k;
    o.world = P.pos + up * h + out * (q.y * mix(1.0, 0.5, k) + 0.10 * k) + side * q.x * 0.9; m = normalize(side * n.x + out * n.y + up * n.z);
    let gone = smoothstep(4.0, 90.0, coldness(M, P, F.time)); let g = dot(color, vec3f(0.3, 0.55, 0.15)); color = mix(color, mix(vec3f(g), vec3f(0.60, 0.54, 0.46), 0.5), mix(0.25, 0.06, breath) + gone * 0.40);
  } else { q.z += abs(bob); q.y += 0.12 * v * 0.2 * q.z; o.world = P.pos + R * q; m = R * n.xyz; }
  o.far = far; o.color = color; o.n = m; o.at = F.viewProj * vec4f(o.world, 1.0);
  return o;
}
@fragment fn fs(o: Out) -> @location(0) vec4f {
  let n = normalize(o.n); let shade = sunlight(o.world, n) * cloudShade(o.world.xy); let wrap = clamp((dot(n, F.sun) + 0.3) / 1.3, 0.0, 1.0);
  var c = o.color * (F.sunColor * mix(wrap, 0.86, o.far * 0.75) * mix(shade, 1.0, o.far * 0.5) + mix(vec3f(0.34, 0.30, 0.25), F.skyColor, n.z * 0.5 + 0.5) * 0.92);
  c = aerialAt(c, o.world, kept(o.world)); return vec4f(pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)), 1.0);
}
struct Shade { @builtin(position) at: vec4f, @location(0) uv: vec2f, @location(1) k: f32 };
/** His shadow on the paper, laid flat along the sun. */
@vertex fn vsShade(@builtin(vertex_index) vi: u32, @location(5) who: vec2u) -> Shade {
  let P = placed[place(who.x)]; var o: Shade; let u = vec2f(f32(vi & 1u), f32(vi >> 1u)); let beast = looks[men[manOf(who.x)].figure].code.w == 3u; let tall = select(1.75, 0.35, P.fallen > 0.5) * select(1.0, 1.7, beast);
  let away = -normalize(F.sun.xy + vec2f(1e-4)); let side = vec2f(-away.y, away.x); let len = min(tall * length(F.sun.xy) / max(F.sun.z, 0.08), 9.0); let w = select(0.34, 0.5, P.fallen > 0.5) * select(1.0, 2.4, beast);
  let at = P.pos + vec3f(side * (u.x - 0.5) * 2.0 * w + away * (u.y * (len + 0.3) - 0.2), 0.03 + 0.0006 * distance(P.pos, F.eye));
  let far = distance(P.pos, F.eye); o.uv = u; o.k = (1.0 - smoothstep(2600.0, 5200.0, far)) * straightSun(P.pos) * throughFog(P.pos, far); o.at = F.viewProj * vec4f(at, 1.0); return o;
}
@fragment fn fsShade(o: Shade) -> @location(0) vec4f {
  let x = abs(o.uv.x - 0.5) * 2.0; let a = (1.0 - smoothstep(0.55, 1.0, x)) * (1.0 - smoothstep(0.55, 1.0, o.uv.y)) * o.k * 0.46;
  return vec4f(vec3f(0.42, 0.40, 0.50) * a, a);
}
`;
