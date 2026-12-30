import { COMMON } from "./common.ts";

/** Fine slanting strokes, as an engraver would rule them: faint one by one, and gone when seen from far above. */
export const RAIN = /* wgsl */ `
${COMMON}
struct Shower { wind: vec2f, heavy: f32, spare: f32 };
@group(0) @binding(0) var<uniform> F: Frame;
@group(1) @binding(0) var<uniform> S: Shower;
struct Out { @builtin(position) at: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) ink: f32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Out {
  var o: Out; let r = vec4f(hash1(ii * 4u + 1u), hash1(ii * 4u + 2u), hash1(ii * 4u + 3u), hash1(ii * 4u + 4u));
  // most drops near, the rest thinning into the distance
  let ring = f32(ii % 3u); let wide = 14.0 * pow(2.6, ring); let box = vec3f(wide, wide, wide * 0.7); let fall = vec3f(S.wind * 0.8, -8.5 - 1.5 * r.w);
  let mid = F.eye + F.forward * wide * 0.42; let start = r.xyz * box + fall * F.time; let p = mid + (fract((start - mid) / box) - 0.5) * box;
  let d = distance(p, F.eye); let dir = normalize(fall); let long = 0.34 + 0.22 * r.w + 0.10 * ring; let side = normalize(cross(dir, p - F.eye)); let half = max(0.0016, d * F.pixel * 0.55);
  let u = f32(vi & 1u) * 2.0 - 1.0; let v = f32(vi >> 1u);
  o.at = F.viewProj * vec4f(p + side * u * half + dir * long * (v - 0.5), 1.0); o.uv = vec2f(u, v);
  let edge = max(max(abs(p.x - mid.x) / box.x, abs(p.y - mid.y) / box.y), abs(p.z - mid.z) / box.z) * 2.0;
  o.ink = 0.26 * (0.5 + 0.5 * S.heavy) * smoothstep(0.7, 2.5, d) * (1.0 - smoothstep(0.75, 1.0, edge)) * (1.0 - smoothstep(60.0, 220.0, F.height)); return o;
}
@fragment fn fs(o: Out) -> @location(0) vec4f { return vec4f(0.60, 0.635, 0.665, o.ink * sin(o.uv.y * 3.14159) * (1.0 - o.uv.x * o.uv.x * 0.5)); }
`;
