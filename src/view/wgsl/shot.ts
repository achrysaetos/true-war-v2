import { COMMON } from "./common.ts";

/** Javelins, stones and arrows on their way, and the ones left standing in the ground. */
export const SHOT = /* wgsl */ `
${COMMON}
@group(0) @binding(0) var<uniform> F: Frame;
struct Out { @builtin(position) at: vec4f, @location(0) k: vec2f, @location(1) world: vec3f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> Out {      // a: tip, length; b: direction, and 0 stuck, 1 flying alone to 2 flying among many
  let u = vec2f(f32(vi & 1u), f32(vi >> 1u)); let d = normalize(b.xyz); let view = normalize(F.eye - a.xyz); let side = normalize(cross(d, view) + vec3f(1e-5, 0, 0)); let dist = distance(F.eye, a.xyz);
  // far off, a shaft in flight is a stroke of ink, as long as the eye would see it streak
  let far = smoothstep(18.0, 110.0, dist) * min(b.w, 1.0); let many = max(b.w - 1.0, 0.0);
  let w = max(0.011, dist * F.pixel * (0.55 + 0.35 * far * (0.4 + 0.6 * many))); var o: Out; o.world = a.xyz - d * u.y * a.w * (1.0 + far * (0.6 + 1.0 * many)) + side * (u.x - 0.5) * 2.0 * w * select(1.0, 0.55, u.y < 0.5); o.k = vec2f(u.y, far); o.at = F.viewProj * vec4f(o.world, 1.0); return o;
}
@fragment fn fs(o: Out) -> @location(0) vec4f {
  let iron = step(o.k.x, 0.30); let c = mix(vec3f(0.42, 0.31, 0.22), vec3f(0.40, 0.42, 0.45), iron); return vec4f(mix(c, vec3f(0.17, 0.13, 0.12), o.k.y * 0.85), 1.0);
}
`;
