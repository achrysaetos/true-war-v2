import { COMMON } from "./common.ts";

/** Dust, as soft pale veils that hug the ground, billow downwind, and thin where the camera looks. */
export const DUST = /* wgsl */ `
${COMMON}
@group(0) @binding(0) var<uniform> F: Frame;
@group(1) @binding(0) var depthMap: texture_depth_multisampled_2d;
@group(1) @binding(1) var grainMap: texture_2d<f32>;
@group(1) @binding(2) var tiled: sampler;
struct Out { @builtin(position) at: vec4f, @location(0) uv: vec2f, @location(1) k: vec4f, @location(2) world: vec3f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> Out {     // a: place, size; b: strength, spin, seed, 1 for smoke, 2 for steam, 3 for flame, 4 for dark smoke
  let u = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2.0 - 1.0; var o: Out; let flat_ = mix(0.50, 1.0, clamp(F.forward.z * -1.0, 0.0, 1.0)) * select(1.0, 2.6, b.w == 3.0);
  o.world = a.xyz + (F.right * u.x + F.up * u.y * flat_) * a.w; o.uv = u; o.k = b; o.at = F.viewProj * vec4f(o.world, 1.0); return o;
}
@fragment fn fs(o: Out) -> @location(0) vec4f {
  let r = length(o.uv); if (r > 1.0) { discard; }
  let c = cos(o.k.y); let s = sin(o.k.y); let q = vec2f(o.uv.x * c - o.uv.y * s, o.uv.x * s + o.uv.y * c); let seed_ = vec2f(o.k.z, o.k.z * 3.7);
  let n = textureSample(grainMap, tiled, q * 0.10 + seed_).r * 0.50 + textureSample(grainMap, tiled, q * 0.27 + seed_ * 1.7).r * 0.32 + textureSample(grainMap, tiled, q * 0.70 - seed_).r * 0.18;
  let z = textureLoad(depthMap, vec2i(o.at.xy), 0); let behind = F.focus.w / max(z, 1e-7); let mine = F.focus.w / max(o.at.z, 1e-7);
  let soft = clamp((behind - mine) / (0.4 + mine * 0.006), 0.0, 1.0) * smoothstep(2.0, 16.0, mine);
  let watched = mix(0.38, 1.0, smoothstep(0.75, 1.25, mine / max(F.focus.x, 1.0)));     // never hide for long what the camera came to see
  let body = smoothstep(0.0, 0.85, (1.0 - r) + (n - 0.5) * 1.5 * (1.0 - r * r)) * smoothstep(0.0, 0.35, 1.0 - r);
  let lift = (n - 0.5) * 0.22 + 0.05 * o.uv.y; let sunny = F.sunColor / max(F.sunColor.r, 0.01);
  let steam = select(0.0, 1.0, o.k.w == 2.0); let dust = pow(F.haze.rgb, vec3f(1.0 / 2.2)) * vec3f(0.915, 0.895, 0.862) * mix(vec3f(1.0), vec3f(0.945, 0.975, 1.04), min(o.k.w, 1.0)) * mix(vec3f(1.0), sunny, 0.12) * (1.0 + lift);
  let col = mix(dust, vec3f(0.985, 0.99, 0.995) * (1.0 + lift * 0.7), steam);
  if (o.k.w == 3.0) {      // flame: pale at its root, then ochre and vermilion, torn into tongues
    let age = o.k.z; let up = o.uv.y * 0.5 + 0.5; let bend = 0.22 * sin(up * 4.0 + o.k.y) * up;
    let wide = 0.62 * sqrt(max(sin(3.14159 * pow(up, 0.62)), 0.0)) * (1.0 - 0.72 * up); let in_ = 1.0 - abs(o.uv.x - bend) / max(wide, 0.001);
    if (in_ <= 0.0) { discard; }
    let hot = mix(vec3f(0.80, 0.27, 0.13), mix(vec3f(0.94, 0.58, 0.18), vec3f(1.0, 0.88, 0.52), smoothstep(0.35, 0.85, in_ * (1.2 - up))), smoothstep(0.12, 0.45, in_ * (1.25 - 0.5 * age)));
    return vec4f(hot, smoothstep(0.0, 0.18, in_) * soft * o.k.x);
  }
  if (o.k.w == 4.0) { return vec4f(vec3f(0.37, 0.35, 0.34) * (1.0 + lift * 1.4), body * soft * watched * o.k.x); }
  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), body * soft * watched * o.k.x);
}
`;
