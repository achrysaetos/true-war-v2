/** Shared by every shader: the frame's constants, helpers, and the state of each man. */
export const COMMON = /* wgsl */ `
struct Frame {
  viewProj: mat4x4f,
  shadow0: mat4x4f,
  shadow1: mat4x4f,
  eye: vec3f, time: f32,
  sun: vec3f, sway: f32,
  right: vec3f, pixel: f32,
  up: vec3f, focal: f32,
  forward: vec3f, blend: f32,
  sunColor: vec3f, count: u32,
  skyColor: vec3f, height: f32,
  haze: vec4f,
  field: vec4f,
  shadowSize: vec4f,                                     // a texel of each shadow map in metres; then the fog: light lost a metre, and its upper edge
  focus: vec4f,
  size: vec2f, speed: f32, witness: u32,
  planes: array<vec4f, 6>,
};
fn hash1(n: u32) -> f32 {
  var x = n * 747796405u + 2891336453u;
  x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
  return f32((x >> 22u) ^ x) / 4294967295.0;
}
fn hash2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn seed(look: u32, k: u32) -> f32 { return hash1(look ^ (k * 0x9E3779B9u)); }
fn smooth01(x: f32) -> f32 { let t = clamp(x, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
fn ramp(a: f32, b: f32, x: f32) -> f32 { return smooth01((x - a) / (b - a)); }
/** What a bank of fog looks like at a distance where nothing shows through it: white, but from above it the far end of it fades into the air. */
fn fogWhite(haze: vec3f, above: f32, d: f32) -> vec3f { return mix(haze, vec3f(0.95, 0.965, 0.98), 0.75 * (1.0 - above * (1.0 - exp(-d / 450.0)))); }
/** Whether an eye is above a bank of fog, 0 to 1, so many metres over its upper edge. */
fn aboveFog(over: f32) -> f32 { return smoothstep(0.0, 8.0, over); }
fn noise2(p: vec2f) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2f(1, 0)), u.x), mix(hash2(i + vec2f(0, 1)), hash2(i + vec2f(1, 1)), u.x), u.y);
}
`;

/** A man's fixed traits, his four recorded samples, and the place the first compute pass gives him this frame. */
export const MEN = /* wgsl */ `
struct Man {
  figure: u32, look: u32, unit: u32, place: u32,         // place: file | rank << 8 | role << 16 | side << 24
  fell: f32, fate: u32, drawn: f32, arms: u32,           // when he fell; which way in 256ths of a turn | tenths of a second at which he died << 8; when he drew his sword; missiles carried. See also unseated()
  lost: f32, horseAt: u32, horseWay: f32, scars: u32,      // when his horse went down, and where; wounds so far to head, trunk, arms, legs and horse, 3 bits each | shafts in his shield << 15 | 1 if they are arrows << 19
};
/** Badly wounded: he will not rise again, and has not died yet. */
fn wounded(M: Man) -> bool { return (M.fate >> 8u) == 0xffffffu; }
/** How much life is left in a man on the ground, 1 to 0. Those killed outright are written down as dead from the start. */
fn living(M: Man, now: f32) -> f32 { let died = M.fate >> 8u; if (died == 0u) { return 0.0; } return select(1.0 - smoothstep(0.0, 4.0, now - f32(died) * 0.1), 1.0, wounded(M)); }
/** Seconds a man on the ground has been dead. */
fn cold(M: Man, now: f32, fallen: f32) -> f32 { let died = M.fate >> 8u; if (died == 0u) { return fallen; } return select(max(now - f32(died) * 0.1, 0.0), 0.0, wounded(M)); }
fn wounds(M: Man, part: u32) -> f32 { return f32((M.scars >> (part * 3u)) & 7u); }
/** Where an elephant's driver fell off, and when: drawn, arms and place hold the time, the place and its height. */
fn spot(at: u32, z: f32) -> vec3f { return vec3f(f32(at & 65535u) * 0.1 - 3276.8, f32(at >> 16u) * 0.1 - 3276.8, z); }
fn unseated(M: Man) -> vec3f { return spot(M.arms, bitcast<f32>(M.place)); }
/** Every man's place, and after all of those, at F.count + i, the place of the horse or beast he came with. */
const MOUNT = 0x80000000u;      // marks a man's number when his mount is meant
fn manOf(who: u32) -> u32 { return who & 0x7fffffffu; }
struct Placed {
  pos: vec3f, yaw: f32,
  vel: vec2f, odo: f32, fallen: f32,      // fallen: seconds since he fell, below 0 while he stands
  mood: vec4f,                            // breath, fear, crowd, seconds spent in the present action
  act: vec4f,                             // weights: guard, pinned, flight, call
  on: u32, flags: u32, dirt: f32, spare: f32,   // flags: 1 a rider on foot, 2 no shield, 4 missile in hand, 8 knocked down but able to rise, 16 a horse without its rider, how sound his shield is (0 to 3) << 5, action << 8, its detail << 16, how far dissolved before the camera << 24
};
fn alive(M: Man, P: Placed, now: f32) -> f32 { return select(living(M, now), 1.0, (P.flags & 8u) != 0u); }
fn coldness(M: Man, P: Placed, now: f32) -> f32 { return select(select(cold(M, now, P.fallen), P.fallen, (P.flags & 16u) != 0u), 0.0, (P.flags & 8u) != 0u); }
`;

export const HEIGHT = /* wgsl */ `
fn groundHeight(p: vec2f) -> f32 {
  let n = vec2f(textureDimensions(heights));
  let c = clamp((p / F.field.xy + 0.5) * (n - 1.0), vec2f(0.0), n - 1.001);
  let i = vec2u(c); let f = c - vec2f(i);
  let a = textureLoad(heights, i, 0).r; let b = textureLoad(heights, i + vec2u(1, 0), 0).r;
  let d = textureLoad(heights, i + vec2u(0, 1), 0).r; let e = textureLoad(heights, i + vec2u(1, 1), 0).r;
  return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
}
`;
