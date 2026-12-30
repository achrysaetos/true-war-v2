/** Light on everything: a soft sun, a paper-white sky, and shadows in two nested maps. */
export const LIGHT = /* wgsl */ `
@group(0) @binding(3) var reliefShade: texture_2d<f32>;  // 0 where a hill stands before the sun
@group(0) @binding(4) var reliefSampler: sampler;
fn shadowTap(uv: vec2f, z: f32, layer: i32, px: f32) -> f32 {
  var s = 0.0;
  for (var i = 0; i < 9; i++) {
    let o = vec2f(f32(i % 3) - 1.0, f32(i / 3) - 1.0) * px;
    s += textureSampleCompareLevel(shadowMap, shadowSampler, uv + o, layer, z);
  }
  return select(s / 9.0, 1.0, z <= 0.0 || z >= 1.0);
}
fn sunlight(world: vec3f, n: vec3f) -> f32 {
  let d = max(dot(n, F.sun), 0.0);
  let off = world + n * F.shadowSize.x * 1.6 + F.sun * F.shadowSize.x * 0.6;
  let a = F.shadow0 * vec4f(off, 1.0);
  let e0 = max(abs(a.x), abs(a.y));
  // a shadow at the sheet's edge does not run on for ever
  let past = length(max(abs(world.xy) - F.field.xy * 0.5, vec2f(0.0))); let hill = mix(textureSampleLevel(reliefShade, reliefSampler, world.xy / F.field.xy + 0.5, 0.0).r, 1.0, smoothstep(0.0, 500.0, past));
  var lit = 1.0;
  if (e0 < 0.97) { lit = shadowTap(vec2f(a.x * 0.5 + 0.5, 0.5 - a.y * 0.5), a.z, 0, 1.0 / 2048.0); }
  if (e0 > 0.80) {
    let q = world + n * F.shadowSize.y * 1.5 + F.sun * F.shadowSize.y;
    let b = F.shadow1 * vec4f(q, 1.0);
    let e1 = max(abs(b.x), abs(b.y));
    if (e1 < 0.99) {
      let far = mix(shadowTap(vec2f(b.x * 0.5 + 0.5, 0.5 - b.y * 0.5), b.z, 1, 0.8 / 2048.0), 1.0, smoothstep(0.85, 0.99, e1));
      lit = mix(lit, far, smoothstep(0.80, 0.96, e0));
    } else { lit = mix(lit, 1.0, smoothstep(0.80, 0.96, e0)); }
  }
  return lit * smoothstep(0.0, 1.0, hill);
}
fn cloudShade(p: vec2f) -> f32 {
  let q = p / 900.0 + vec2f(F.time * 0.0035, F.time * 0.0012);
  let c = noise2(q) * 0.62 + noise2(q * 2.3 + 7.0) * 0.38;
  return 1.0 - 0.16 * smoothstep(0.50, 0.72, c);
}
fn tone(c: vec3f) -> vec3f { return pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)); }
/** The haze that lies between the eye and what is far off. */
fn aerial(c: vec3f, world: vec3f) -> vec3f {
  let d = distance(world, F.eye);
  let f = 1.0 - exp(-pow(max(d - F.haze.w * 0.35, 0.0) / F.haze.w, 1.25));
  return mix(c, F.haze.rgb, clamp(f, 0.0, 1.0));
}
`;
