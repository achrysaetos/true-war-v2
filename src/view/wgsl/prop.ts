import { COMMON } from "./common.ts";
import { GROUND } from "./land.ts";
import { LIGHT } from "./light.ts";

/** Trees, houses, tents and walls: small paper models, each leaf and tile cut out and lit. */
export const PROP = /* wgsl */ `
${COMMON}
${GROUND}
${LIGHT}
@group(2) @binding(0) var<uniform> cascade: vec4u;
struct Out { @builtin(position) at: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) k: vec4f, @location(3) local: vec3f, @location(4) @interpolate(flat) stuff: u32 };
struct In { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) info: vec4u, @location(6) a: vec4f, @location(7) b: vec4f };   // a: place, size; b: turn, stretch along, stretch up, own number
/** The whole part of a thing's own number tells how far its crown is thinned, in fifteenths, plus 16 where the sun comes through it. */
fn thinned(i: In) -> f32 { return f32(u32(i.b.w) & 15u) / 15.0; }
fn placed(i: In) -> vec3f { let own = fract(i.b.w);
  let c = cos(i.b.x); let s = sin(i.b.x); let q = i.p * vec3f(i.b.y, 1.0, i.b.z) * i.a.w; var w = i.a.xyz + vec3f(q.x * c - q.y * s, q.x * s + q.y * c, q.z);
  let sway = f32(i.info.z) / 255.0; let wind = L.wind.xy; let gust = 0.35 + 0.65 * sin(F.sway * 1.1 - dot(i.a.xy, wind) * 0.03 + own * 3.0); let flutter = sin(F.sway * 5.3 + i.p.x * 3.1 + i.p.y * 4.7 + own * 20.0) * 0.18;
  return w + vec3f(wind * sway * (gust + flutter) * 0.55 * i.a.w, 0.0);
}
@vertex fn vs(i: In) -> Out {
  var o: Out; o.world = placed(i); let c = cos(i.b.x); let s = sin(i.b.x); let n = i.n.xyz / vec3f(i.b.y, 1.0, i.b.z); o.n = vec3f(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  o.k = vec4f(f32(i.info.y) / 255.0, f32(i.info.w) / 255.0, fract(i.b.w), thinned(i)); o.local = i.p * vec3f(i.b.y, 1.0, i.b.z); o.stuff = i.info.x; o.at = F.viewProj * vec4f(o.world, 1.0); return o;
}
@vertex fn vsShadow(i: In) -> @builtin(position) vec4f { if ((i.info.x == 0u || i.info.x == 13u) && i.b.w >= 16.0) { return vec4f(0.0, 0.0, -1.0, 1.0); } let w = vec4f(placed(i), 1.0); if (cascade.x == 0u) { return F.shadow0 * w; } return F.shadow1 * w; }
@fragment fn fs(o: Out, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  // a thinned crown loses its dark heart first, then leaf after leaf
  if (o.k.w > 0.0 && ((o.stuff == 13u && hash2(floor(o.at.xy)) < o.k.w * 2.0) || (o.stuff == 0u && hash1(u32(o.k.y * 255.0 + 0.5) * 31u + u32(o.k.z * 97.0)) < o.k.w * 0.9))) { discard; }
  // a trunk or a plant right before the eye melts into dots, so that it never shuts off the view
  // and so does a crown between the eye and what it looks at from a little way off
  let far = select(0.0, F.focus.x, F.focus.x > 25.0 && F.focus.x < 170.0);
  let d = distance(o.world, F.eye); let leafy = o.stuff == 0u || o.stuff == 13u; if ((leafy || o.stuff == 1u || o.stuff == 11u) && hash2(floor(o.at.xy)) > smoothstep(2.0 + 0.12 * far, select(6.0, 8.0, leafy) + 0.4 * far, d)) { discard; }
  var n = normalize(o.n); let px = d * F.pixel; let fine = 1.0 - smoothstep(0.006, 0.05, px); let own = o.k.z; let q = o.local;
  let u = q.x + q.y; let g = textureSampleLevel(grainMap, tiled, vec2f(u * 0.31 + own, q.z * 0.37), 0.0).r - 0.5; let g2 = textureSampleLevel(grainMap, tiled, vec2f(u * 0.05 + own * 3.0, q.z * 0.06 + q.y * 0.03), 0.0).r - 0.5;
  var c = vec3f(0.5); var glow = 0.0; var occ = 1.0;
  switch (o.stuff) {
    case 0u, 13u: { let hue = clamp(o.k.y, 0.0, 1.0); c = mix(mix(vec3f(0.815, 0.825, 0.775), vec3f(0.760, 0.785, 0.700), smoothstep(0.0, 0.5, hue)), vec3f(0.620, 0.672, 0.580), smoothstep(0.5, 1.0, hue)); c = mix(c, c * vec3f(1.04, 1.0, 0.93), own * 0.7) * (0.95 + 0.10 * fract(own * 7.0)); glow = 0.30; occ = mix(0.42, 1.12, o.k.x); }
    case 1u: { c = vec3f(0.715, 0.665, 0.605) * (1.0 + g * 0.35 * fine + g2 * 0.2); }
    case 2u: { c = vec3f(0.965, 0.950, 0.915) * (1.0 + g * 0.07 * fine + g2 * 0.09); c *= 1.0 - 0.12 * (1.0 - smoothstep(0.0, 0.9, q.z)); }
    case 3u: { let rows = abs(fract(select(q.x, q.y, abs(o.n.y) < 0.12) * 3.6) - 0.5) * 2.0; c = vec3f(0.845, 0.700, 0.600) * (0.95 + 0.14 * (rows - 0.5) * fine + g * 0.16 + g2 * 0.18); occ = 0.8 + 0.4 * o.k.x; }
    case 4u: { c = mix(vec3f(0.875, 0.835, 0.755), vec3f(0.800, 0.735, 0.645), fract(own * 5.0 + o.k.y * 0.6)) * (1.0 + g * 0.12 * fine + g2 * 0.14); glow = 0.10; occ = 0.74 + 0.5 * o.k.x; }
    case 5u: { c = vec3f(0.900, 0.835, 0.680) * (1.0 + (textureSampleLevel(grainMap, tiled, vec2f(u * 1.7, q.z * 0.12), 0.0).r - 0.5) * 0.4 * fine); occ = 0.7 + 0.5 * o.k.x; }
    case 6u: { c = vec3f(0.885, 0.872, 0.845) * (1.0 + g * 0.18 + g2 * 0.12); }
    case 7u: { c = vec3f(0.360, 0.325, 0.335); }
    case 8u: { c = vec3f(0.735, 0.665, 0.575) * (0.85 + 0.3 * o.k.x); }
    case 9u: { c = L.earth.rgb * (1.02 + g * 0.18 * fine + g2 * 0.16); }
    case 11u: { let bands = smoothstep(0.62, 0.70, textureSampleLevel(grainMap, tiled, vec2f(u * 0.5 + own, q.z * 2.3), 0.0).r) * fine; c = mix(vec3f(0.955, 0.945, 0.925), vec3f(0.40, 0.37, 0.36), bands * 0.8) * (1.0 - 0.25 * (1.0 - smoothstep(0.0, 1.4, q.z))); }
    case 12u: { let sag = q.z + g2 * 0.09 + g * 0.03; let rank = floor(sag / 0.095); let sod = q.x / 0.36 + rank * 0.37 + own; let course = min(fract(sag / 0.095), fract(sod) * 3.4); let turf = smoothstep(0.62, 0.9, o.k.x); c = mix(mix(L.earth.rgb * 0.88, L.green.rgb * 0.95, 0.45 + 0.45 * hash2(vec2f(rank, floor(sod)))), L.green.rgb * 1.08, turf) * (1.0 + g * 0.30 * fine + g2 * 0.16); c *= 1.0 - 0.15 * (1.0 - smoothstep(0.0, 0.30, course)) * fine * (1.0 - turf); }
    default: {
      // courses of dressed stone, each block a shade of its own
      let course = q.z / 0.42; let row = floor(course); let along = u / 0.95 + 0.5 * (row - 2.0 * floor(row * 0.5)) + hash2(vec2f(row, own)) * 0.3; let block = hash2(vec2f(row, floor(along)) + own); let joint = min(fract(course) * 0.42, min(fract(along), 1.0 - fract(along)) * 0.95);
      c = vec3f(0.915, 0.898, 0.862) * (0.93 + 0.10 * block + g * 0.12) * (1.0 - 0.22 * (1.0 - smoothstep(0.012, 0.03 + px, joint)) * (1.0 - smoothstep(0.03, 0.14, px)) * step(abs(o.n.z), 0.7));
    }
  }
  if (!front && o.stuff != 0u && o.stuff != 13u) { n = -n; }
  c = pow(max(c, vec3f(0.0)), vec3f(2.2));
  let shade = sunlight(o.world, n) * cloudShade(o.world.xy); let face = dot(n, F.sun); let wrap = clamp((face + glow) / (1.0 + glow), 0.0, 1.0); let through = clamp(-face, 0.0, 1.0) * glow * 0.8;
  let bounce = pow(L.paper.rgb, vec3f(2.2)) * F.sunColor * 0.20 * clamp(0.55 - n.z * 0.5, 0.0, 1.0);
  var lit = c * (F.sunColor * (wrap * 0.98 + through) * shade + (F.skyColor * (0.62 + 0.38 * n.z) + bounce) * 1.05) * occ;
  // from high up a wood is a pale stipple on the sheet, never darker than the men beside it
  if (o.stuff == 0u || o.stuff == 13u) { let high = smoothstep(120.0, 900.0, F.height); let print = mix(vec3f(0.80, 0.82, 0.76), vec3f(0.915, 0.915, 0.875), clamp(0.5 + 0.5 * n.z + 0.6 * dot(n.xy, F.sun.xy), 0.0, 1.0)) * (0.94 + 0.10 * own); lit = mix(lit, pow(print, vec3f(2.2)), high * 0.72); }
  let low = o.world.z - groundHeight(o.world.xy); lit *= 0.80 + 0.20 * smoothstep(0.0, 0.7, low);
  return vec4f(tone(aerial(lit, o.world)), select(0.85, 0.0, o.stuff == 0u || o.stuff == 13u));
}
`;
