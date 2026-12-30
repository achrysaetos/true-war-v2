import { COMMON } from "./common.ts";

/** The last touch: contact shade between bodies, a fine ink line around forms, gentle focus, and the grain of the sheet. */
export const PRINT = /* wgsl */ `
${COMMON}
@group(0) @binding(0) var<uniform> F: Frame;
@group(1) @binding(0) var picture: texture_2d<f32>;
@group(1) @binding(1) var depthMap: texture_depth_multisampled_2d;
@group(1) @binding(2) var grainMap: texture_2d<f32>;
@group(1) @binding(3) var smoothly: sampler;
@group(1) @binding(4) var tiled: sampler;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
/** What a pixel shows: 0 the ground, a third for grass, 1 for anything that stands on it. */
fn kindAt(p: vec2f) -> f32 { return textureLoad(picture, clamp(vec2i(p), vec2i(0), vec2i(F.size) - 1), 0).a; }
fn blade(kind: f32) -> bool { return kind > 0.2 && kind < 0.5; }
fn depthAt(p: vec2f) -> f32 { let q = clamp(vec2i(p), vec2i(0), vec2i(F.size) - 1); return F.focus.w / max(textureLoad(depthMap, q, 0), 1e-7); }
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = at.xy / F.size; let z = depthAt(at.xy); let raw = textureSampleLevel(picture, smoothly, uv, 0.0); var c = raw.rgb;
  let scale = F.size.y / 1080.0; let ang = hash2(at.xy) * 6.2831853;
  // focus: only for close company, never enough to hide who is there
  let blur = clamp(abs(z - F.focus.x) / max(z, 0.01) * F.focus.y, 0.0, F.focus.z) * scale;
  if (blur > 0.6) {
    var sum = c; var wsum = 1.0;
    for (var i = 1; i < 20; i++) { let r = sqrt(f32(i) / 20.0) * blur; let a = f32(i) * 2.39996 + ang; let o = vec2f(cos(a), sin(a)) * r; let zz = depthAt(at.xy + o);
      let b2 = clamp(abs(zz - F.focus.x) / max(zz, 0.01) * F.focus.y, 0.0, F.focus.z) * scale; let w = select(1.0, smoothstep(r - 1.0, r + 0.5, b2), zz < z + 0.3); sum += textureSampleLevel(picture, smoothly, (at.xy + o) / F.size, 0.0).rgb * w; wsum += w; }
    c = sum / wsum;
  }
  // a bank of fog rises into the sky instead of ending where the land does
  if (F.shadowSize.z > 0.0 && textureLoad(depthMap, vec2i(at.xy), 0) <= 0.0) {
    let ray = normalize(F.forward.xyz + (F.right.xyz * (at.x - F.size.x * 0.5) - F.up.xyz * (at.y - F.size.y * 0.5)) * F.pixel);
    let over = F.eye.z - F.shadowSize.w; let hides = 1.0 - exp(-F.shadowSize.z * max(-over, 3.0) / max(ray.z, 1e-3));
    c = mix(c, pow(fogWhite(F.haze.rgb, 0.0, 0.0), vec3f(1.0 / 2.2)), hides * (1.0 - aboveFog(over)));
  }
  // contact shade
  let world = clamp(0.42 / (z * F.pixel), 3.0 * scale, 70.0 * scale); let reach = max(0.42, world * z * F.pixel); var hid = 0.0;
  let bare = blade(raw.a);
  for (var i = 0; i < 7 && !bare && z < 220.0; i++) {        // opposite pairs, because one over depth is straight across any flat surface
    let r = (f32(i) + 0.6) / 7.0; let a = f32(i) * 2.39996 + ang; let o = vec2f(cos(a), sin(a)) * r * world;
    let near = kindAt(at.xy + o); let far = kindAt(at.xy - o);
    if (blade(near) || blade(far) || max(raw.a, max(near, far)) < 0.2) { continue; }   // grass is too fine to shade, and open ground seen edge on would shade itself in lines
    let dz = z * z * (1.0 / depthAt(at.xy + o) + 1.0 / depthAt(at.xy - o) - 2.0 / z);
    hid += smoothstep(0.06 * reach, 0.5 * reach, dz) * (1.0 - smoothstep(reach, reach * 3.2, dz));
  }
  let haze = exp(-z / max(F.haze.w * 1.1, 1.0)); let ao = 1.0 - hid / 7.0 * 0.72 * haze * (1.0 - smoothstep(70.0, 220.0, z)); c *= mix(vec3f(0.50, 0.42, 0.46), vec3f(1.0), ao);
  // ink where one form passes in front of another
  let t = max(1.0, 1.05 * scale); let iz = 1.0 / z;
  let e = z * z * max(2.0 * iz - 1.0 / depthAt(at.xy + vec2f(t, 0)) - 1.0 / depthAt(at.xy - vec2f(t, 0)), 2.0 * iz - 1.0 / depthAt(at.xy + vec2f(0, t)) - 1.0 / depthAt(at.xy - vec2f(0, t)));
  let line = smoothstep(0.10, 0.42, e / (0.25 + z * 0.035)) * (1.0 - smoothstep(18.0, 75.0, z)) * (1.0 - smoothstep(1.0, 4.0, blur)); c = mix(c, c * vec3f(0.30, 0.24, 0.23), line * 0.72 * raw.a);
  // the sheet
  let g = textureSampleLevel(grainMap, tiled, at.xy / (scale * 620.0), 0.0).r - 0.5; let v = uv - 0.5; c *= 1.0 + g * 0.05; c *= 1.0 - dot(v, v) * 0.13;
  c = mix(vec3f(dot(c, vec3f(0.3, 0.59, 0.11))), c, 1.06);
  return vec4f(c, 1.0);
}
`;
