import { COMMON, HEIGHT } from "./common.ts";
import { LIGHT } from "./light.ts";

/** What every shader that touches the ground can read. */
export const GROUND = /* wgsl */ `
struct Place {
  paper: vec4f,
  earth: vec4f,                                          // and how green the grass is
  plotA: vec4f, plotB: vec4f, straw: vec4f,
  green: vec4f,                                          // and whether banks are faced with turf
  mix_: vec4f,                                           // farmed, grassy, stony, sandy
  field: vec4f,                                          // the armies' field in metres, finest mesh step, metres of country a cell
  wind: vec4f,                                           // metres a second, then its strength, then how wet the ground is
};
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var shadowMap: texture_depth_2d_array;
@group(0) @binding(2) var shadowSampler: sampler_comparison;
@group(1) @binding(0) var heights: texture_2d<f32>;
@group(1) @binding(1) var land: texture_2d<f32>;         // slope x, slope y, metres to the water, hollowness
@group(1) @binding(2) var worn: texture_2d<f32>;         // amount, first minute, blood, dust
@group(1) @binding(3) var smoothly: sampler;
@group(1) @binding(4) var grainMap: texture_2d<f32>;
@group(1) @binding(5) var tiled: sampler;
@group(1) @binding(6) var waters: texture_2d<f32>;       // depth, flow x, flow y, gravel
@group(1) @binding(7) var country: texture_2d<f32>;      // height above the sheet's edge, slope x, slope y
@group(1) @binding(8) var painted: texture_2d<f32>;      // road, litter under trees, trodden yard, scrub
@group(1) @binding(9) var<uniform> L: Place;
${HEIGHT}
fn uvOf(p: vec2f) -> vec2f { let n = vec2f(textureDimensions(land)); return (p / F.field.xy + 0.5) * (n - 1.0) / n + 0.5 / n; }
fn outside(p: vec2f) -> f32 { let q = max(abs(p) - F.field.xy * 0.5, vec2f(0.0)); return length(q); }
/** The place on the sheet whose ground runs on out here. It wanders, or a coast would go on dead straight to the horizon. */
fn origin(p: vec2f) -> vec2f {
  let q = p.yx; return p + 170.0 * smoothstep(0.0, 900.0, outside(p)) * (sin(q / 390.0 + 1.0) * 0.6 + sin(q / 167.0) * 0.4);
}
fn countryAt(p: vec2f) -> vec4f {
  let n = vec2f(textureDimensions(country)); let c = clamp(p / L.field.w + (n - 1.0) * 0.5, vec2f(0.0), n - 1.001); let i = vec2u(c); let f = c - vec2f(i);
  return mix(mix(textureLoad(country, i, 0), textureLoad(country, i + vec2u(1, 0), 0), f.x), mix(textureLoad(country, i + vec2u(0, 1), 0), textureLoad(country, i + vec2u(1, 1), 0), f.x), f.y);
}
fn standing(p: vec2f) -> f32 { let h = groundHeight(origin(p)); if (outside(p) > 0.0) { return h + countryAt(p).x; } return h; }
fn wearAt(p: vec2f) -> vec4f {
  let w = textureSampleLevel(worn, smoothly, p / L.field.xy + 0.5, 0.0); let q = abs(p) / L.field.xy;
  let on = smoothstep(0.0, 0.012, F.time / F.field.z - w.g + 0.002) * step(max(q.x, q.y), 0.498); return vec4f(w.r * on, w.g, w.b * on, w.a);
}
/** How trodden the ground looks. A line of men treads a track with ruled flanks, which from high up reads as a seam in the sheet, so there its edges fray and fade. */
fn troddenAt(p: vec2f, sharp: f32) -> f32 {
  let high = smoothstep(40.0, 230.0, F.height); if (high <= 0.0) { return sharp; }
  let q = p + (vec2f(noise2(p / 74.0), noise2(p / 74.0 + 31.0)) - 0.5) * 64.0 + (vec2f(noise2(p / 19.0 + 7.0), noise2(p / 19.0 + 53.0)) - 0.5) * 22.0;
  var sum = wearAt(q).r * 2.0; for (var i = 0; i < 8; i++) { let a = f32(i) * 0.785398; sum += wearAt(q + vec2f(cos(a), sin(a)) * select(13.0, 30.0, (i & 1) == 1)).r; }
  return mix(sharp, sum / 10.0, high);
}
fn grainAt(p: vec2f) -> f32 { return textureSampleLevel(grainMap, tiled, p, 0.0).r; }
fn parcel(p: vec2f) -> vec4f {                           // a quilt of small plots: random a, random b, metres to the edge, run of the furrows
  let bent = p + vec2f(sin(p.y / 310.0) + 0.6 * sin(p.y / 131.0), sin(p.x / 270.0 + 1.0) + 0.5 * sin(p.x / 97.0)) * 46.0;
  let w = vec2f(bent.x * 0.83 + bent.y * 0.56, -bent.x * 0.56 + bent.y * 0.83); let cell = vec2f(150.0, 92.0); let row = floor(w.y / cell.y);
  let v = vec2f(w.x + (hash2(vec2f(row, 5.3)) - 0.5) * cell.x, w.y); let id = floor(v / cell); let f = fract(v / cell);
  let a = hash2(id); let b = hash2(id + 3.7); let edge = min(min(f.x, 1.0 - f.x) * cell.x, min(f.y, 1.0 - f.y) * cell.y);
  return vec4f(a, b, edge, select(w.x, w.y, b > 0.5));
}
/** Mineral blue under the cut edge of the land. depth in metres, bank below 0 inside the water. */
fn waterColor(world: vec3f, depth: f32, bank: f32, flow: vec2f, shade: f32, d: f32) -> vec3f {
  let p = world.xy; let run = F.sway * flow * 0.5; let near = 1.0 - smoothstep(60.0, 420.0, d); let sea = 1.0 - min(length(flow) * 4.0, 1.0);
  let along = vec2f(dot(p, flow), dot(p, vec2f(-flow.y, flow.x))); let q = mix(vec2f(along.x * 0.35 - F.sway * 0.28, along.y), p + vec2f(F.sway * 0.2, F.sway * 0.31), sea);
  let r1 = textureSampleLevel(grainMap, tiled, q / 11.0, 0.0).r; let r2 = textureSampleLevel(grainMap, tiled, q / 3.1 + 0.4 - run * 0.02, 0.0).r; let ripple = (r1 + r2 - 1.0) * near;
  let v = normalize(F.eye - world); let n = normalize(vec3f(ripple * 0.30, (r2 - r1) * 0.30 * near, 1.0));
  let deep = smoothstep(0.05, mix(0.95, 5.0, sea), depth); var c = mix(vec3f(0.70, 0.77, 0.75), vec3f(0.540, 0.700, 0.725), deep); c = mix(c, vec3f(0.440, 0.600, 0.650), sea * smoothstep(4.0, 24.0, depth));
  c *= mix(vec3f(1.0), vec3f(1.05, 0.985, 0.90), L.wind.w);           // rain washes earth into it, and bog water is brown
  c *= 1.0 + ripple * 0.55 * (0.4 + deep);
  // the bank stands over the water and keeps the sun off its near side
  c *= F.sunColor * shade * 0.62 + F.skyColor * 0.72;
  let sheen = pow(1.0 - max(dot(v, n), 0.0), 4.0); c = mix(c, F.haze.rgb * 0.94, sheen * 0.62);
  c += F.sunColor * shade * pow(max(dot(n, normalize(v + F.sun)), 0.0), 180.0) * 0.40;
  // engraved lines: a pale one where the water meets the land, then a few that follow the shore
  let w = max(fwidth(bank), 0.02); let shore = 1.0 - smoothstep(0.0, 0.16 + w, abs(bank + 0.12)); c = mix(c, F.haze.rgb, shore * 0.55 * near);
  let ring = abs(fract(sqrt(max(-bank, 0.0)) * 1.1 - 0.2 * sea * F.sway * 0.12) - 0.5) * 2.0; let rw = fwidth(sqrt(max(-bank, 0.0)) * 1.1) * 2.0;
  c *= 1.0 - 0.10 * smoothstep(0.86 - rw, 0.97, ring) * (1.0 - smoothstep(0.25, 0.8, rw)) * (1.0 - smoothstep(4.0, 34.0, -bank));
  return c;
}
`;

const SHEET = /* wgsl */ `
struct Out { @builtin(position) at: vec4f, @location(0) world: vec3f };
/** Nested square grids around the eye, each twice as coarse as the last, melting into the next at the rim so nothing cracks or crawls. */
fn sheetPoint(g: vec2f, level: u32) -> vec2f {
  let c = L.field.z * exp2(f32(level)); let mid = floor(F.eye.xy / (2.0 * c)) * 2.0 * c; let m = max(abs(g.x), abs(g.y));
  let k = clamp((m - 34.0) / 6.0, 0.0, 1.0); let odd = fract(g * 0.5) * 2.0; return mid + (g - odd * k) * c;
}
`;

/** The field itself: one sheet of heavy paper, pressed from behind, printed with fine contours, and worn by feet. */
export const LAND = /* wgsl */ `
${COMMON}
${GROUND}
${LIGHT}
${SHEET}
@vertex fn vs(@location(0) g: vec2f, @builtin(instance_index) level: u32) -> Out {
  let p = sheetPoint(g, level); var o: Out; o.world = vec3f(p, standing(p)); o.at = F.viewProj * vec4f(o.world, 1.0); return o;
}
fn printed(v: f32, w: f32) -> f32 { let f = fwidth(v); return (1.0 - smoothstep(w - 0.6, w + 0.6, abs(fract(v - 0.5) - 0.5) / max(f, 1e-6))) * (1.0 - smoothstep(0.12, 0.35, f)); }
/** Roughness of a rock face seen square on: its lean along the face, its lean up the face, and its own shade. Fades as its facets grow too small to see. */
fn crag(w: vec3f, turned: f32, size: f32, px: f32) -> vec3f {
  let seen = 1.0 - smoothstep(size * 0.012, size * 0.055, px); if (seen <= 0.0) { return vec3f(0.0); }
  let lod = max(0.0, log2(px * 512.0 / size)); let e = 0.012; var o = vec3f(0.0);
  for (var k = 0; k < 2; k++) {
    let part = select(turned, 1.0 - turned, k == 0); if (part <= 0.0) { continue; }
    let a = vec2f(select(w.y, w.x, k == 0), w.z * 1.7) / size + 0.3 + f32(k) * 0.4; let m = textureSampleLevel(grainMap, tiled, a, lod).r;
    o += part * vec3f(textureSampleLevel(grainMap, tiled, a + vec2f(e, 0.0), lod).r - m, textureSampleLevel(grainMap, tiled, a + vec2f(0.0, e), lod).r - m, m - 0.5);
  }
  return o * seen;
}
@fragment fn fs(o: Out) -> @location(0) vec4f {
  let p = o.world.xy; let d = distance(o.world, F.eye); let px = max(length(dpdx(p)), length(dpdy(p)));
  let uv = uvOf(origin(p)); let S = textureSampleLevel(land, smoothly, uv, 0.0); let wat = textureSampleLevel(waters, smoothly, uv, 0.0); let ink = textureSampleLevel(painted, smoothly, uv, 0.0);
  let off = outside(p); let grad = S.xy * exp(-off / 120.0) + countryAt(p).yz * smoothstep(0.0, 1400.0, off); let slope = length(grad); let inField = 1.0 - smoothstep(-60.0, 700.0, off);
  // the second grain fades from high up, where its tile is only a few dots wide and would show as a weave
  let g1 = textureSample(grainMap, tiled, p / 2.1).r - 0.5; let g2 = (textureSample(grainMap, tiled, p / 23.0 + 0.37).r - 0.5) * (1.0 - smoothstep(0.7, 2.4, px)); let g3 = textureSample(grainMap, tiled, p / 310.0 + 0.11).r - 0.5; let g0 = textureSample(grainMap, tiled, p / 0.7 + 0.61).r - 0.5;
  let nearK = 1.0 - smoothstep(0.004, 0.05, px); let closeK = 1.0 - smoothstep(0.0015, 0.012, px); let midK = 1.0 - smoothstep(0.25, 2.2, px); let bank = S.z; let depth = wat.x;
  let farm = L.mix_.x; let grassy = L.mix_.y; let stony = L.mix_.z; let sandy = L.mix_.w;

  // feet: straw broken first in patches, then all of it, down to the pale silt
  let W = wearAt(p); let tooth = 0.5 + g2 * 0.95 + g1 * 0.5 * nearK + g3 * 0.5; let trod = max(troddenAt(p, W.r), ink.z * 0.8 * (1.0 - L.green.w)); let bare = smoothstep(tooth - 0.30, tooth + 0.30, trod * 1.12) * smoothstep(0.0, 0.16, trod);

  var c = L.paper.rgb; var bump = vec2f(0.0); let steep = smoothstep(0.34, 0.62, slope + g2 * 0.16 + g3 * 0.10) * (0.35 + 0.65 * max(stony, 0.4)) * (1.0 - ink.z) * (1.0 - smoothstep(0.0, 900.0, off));
  let dry = smoothstep(4.0, 40.0, bank + g2 * 26.0); let level = 1.0 - smoothstep(0.07, 0.20, slope);

  // plots after the harvest: some stubble, some fallow, some ploughed again
  let q = parcel(p); let plot = farm * dry * level * inField * (1.0 - bare * 0.85); let hill = (1.0 - level) * inField;
  let fieldTint = mix(L.plotA.rgb, L.plotB.rgb, smoothstep(0.3, 0.7, q.x)); c = mix(c, fieldTint, plot * (0.35 + 0.65 * midK));
  let fw = fwidth(q.w); let row = abs(fract(q.w / 0.45) - 0.5) * 2.0; let lines = 1.0 - smoothstep(0.08, 0.34, fw / 0.45); let stubble = step(0.34, q.x) * plot;
  c *= 1.0 - (smoothstep(0.30, 0.95, row + g1 * 0.5) - 0.42) * 0.085 * lines * stubble;
  let broad = abs(fract(q.w / 11.0 + g3 * 0.6) - 0.5) * 2.0; c *= 1.0 - (smoothstep(0.35, 0.65, broad) - 0.5) * 0.018 * (1.0 - smoothstep(0.1, 0.6, fw / 11.0)) * stubble;
  // the balk between plots, left rough
  let balk = (1.0 - smoothstep(0.3 + px * 0.2, 1.2 + px * 0.7 + g2 * 1.6, q.z)) * plot * (1.0 - smoothstep(0.10, 0.9, px) * 0.72) * (1.0 - smoothstep(1.2, 4.0, px)); c = mix(c, mix(c, L.green.rgb, 0.5) * 0.975, balk * 0.7);

  // dry grass in drifts, greener toward the river, on slopes and where scrub grows
  let drift_ = smoothstep(0.40, 0.72, 0.5 + g3 * 1.1 + g2 * 0.9); let damp = (1.0 - smoothstep(6.0, 70.0, bank + g3 * 50.0)) * smoothstep(-1.0, 6.0, bank) * inField;
  let turf = clamp(grassy * (drift_ * 0.55 * (1.0 - plot * 0.8) + hill * 0.35 + L.earth.w * 0.45) + damp * 0.75 + ink.w * 0.9, 0.0, 1.0) * (1.0 - bare) * (1.0 - steep);
  let sward = mix(L.straw.rgb * 1.10, L.green.rgb * 1.16, clamp(damp + ink.w * 0.7 + q.y * 0.25 + L.earth.w * 0.7, 0.0, 1.0)); c = mix(c, sward, turf * (1.0 + L.earth.w * 0.9) * (0.34 + 0.22 * g2 + 0.25 * nearK * smoothstep(-0.05, 0.18, g1)));
  // stippling, as a printer lays a tint
  let dots = smoothstep(0.60, 0.70, textureSample(grainMap, tiled, p / 6.3 + 0.13).r + g2 * 0.15) * (1.0 - smoothstep(0.02, 0.22, px)); c *= 1.0 - dots * turf * 0.16;

  // stone: pale faces and thin strata where the slope is too steep to hold soil
  let beds = o.world.z / 1.35 + g3 * 5.0 + g2 * 1.6; let bed = abs(fract(beds) - 0.5) * 2.0; let bedW = fwidth(beds); let big = o.world.z / 9.0 + g3 * 3.0; let ledge = abs(fract(big) - 0.5) * 2.0;
  var stone = mix(vec3f(0.885, 0.872, 0.845), L.paper.rgb, 0.35) * (1.0 + (hash2(vec2f(floor(beds), 2.0)) - 0.5) * 0.10 * (1.0 - smoothstep(0.3, 0.9, bedW))); stone *= 1.0 - 0.20 * smoothstep(0.80, 1.0, bed) * (1.0 - smoothstep(0.2, 0.6, bedW)) - 0.16 * smoothstep(0.86, 1.0, ledge) * (1.0 - smoothstep(0.1, 0.5, fwidth(big)));
  stone *= 1.0 + g2 * 0.10; c = mix(c, stone, steep);
  // wind ripples in open sand
  let along = dot(p, normalize(L.wind.xy + 1e-4)); let wave = along / 0.17 + g2 * 4.0 + g1 * 0.8; let rip = sin(wave * 6.2831853); let ripK = sandy * (1.0 - smoothstep(0.15, 0.5, fwidth(wave))) * (1.0 - bare * 0.9) * (1.0 - steep) * smoothstep(0.35, 0.6, 0.5 + g3 * 0.8 + g2 * 0.5);
  bump += normalize(L.wind.xy + 1e-4) * rip * 0.16 * ripK; let dune = sin(along / 46.0 + g3 * 5.0 + sin(dot(p, vec2f(-L.wind.y, L.wind.x)) / 160.0) * 1.4); c *= 1.0 + dune * 0.022 * sandy * inField;

  // crags: broken facets where rock shows, laid on the face itself so that they do not smear down it
  if (steep > 0.01) {
    let turned = smoothstep(0.35, 0.65, abs(S.x) / (abs(S.x) + abs(S.y) + 1e-4)); let big_ = crag(o.world, turned, 61.0, px) * 3.4; let small = crag(o.world, turned, 17.0, px) * 1.3; let chips = crag(o.world, turned, 4.6, px) * 0.9; let f = big_ + small + chips;
    bump += (vec2f(f.x * (1.0 - turned), f.x * turned) + S.xy * f.y) * steep; c *= 1.0 + (big_.z + small.z * 2.0 + chips.z * 2.5) * 0.022 * steep;
  }
  // underfoot the sheet warms a little
  c *= mix(vec3f(1.0), 0.32 + 0.64 * L.earth.rgb / max(L.earth.r, 0.01) , nearK * 0.8);
  // clods and small stones, each with its own small shadow
  let gc = p / 0.42; let gi = floor(gc); let gh = hash2(gi + 2.9); let gv = fract(gc) - 0.5 - (vec2f(hash2(gi + 6.1), hash2(gi + 8.3)) - 0.5) * 0.7; let gr = 0.035 + 0.10 * gh * gh; let some = step(hash2(gi + 5.5), 0.10 + 0.30 * stony + 0.12 * bare) * closeK;
  let clod = (1.0 - smoothstep(gr * 0.8, gr, length(gv))) * some; let under = (1.0 - smoothstep(gr * 0.7, gr * 1.5, length(gv + normalize(F.sun.xy) * gr * 0.9))) * some * (1.0 - clod); c *= 1.0 + clod * (0.10 * hash2(gi + 1.1) - 0.07) - under * 0.20; bump += gv * clod * 5.0;
  // paper's own tooth and pulp
  c *= 1.0 + g1 * 0.13 * nearK + g0 * 0.10 * closeK + g2 * 0.075 + g3 * 0.055;

  // worn ground: warm silt showing through, scuffed by feet up close
  let silt = L.earth.rgb * (1.0 + g1 * 0.24 * nearK + g2 * 0.16 + g0 * 0.16 * closeK); c = mix(c, mix(silt, L.paper.rgb * vec3f(0.900, 0.868, 0.822) * (1.0 + g2 * 0.08 + g3 * 0.06), smoothstep(0.02, 0.30, px)), bare * mix(0.86, 0.66, smoothstep(0.01, 0.12, px)));
  let fp = p / 0.34; let fid = floor(fp); var dent = 0.0; var dir_ = vec2f(0.0);
  if (closeK > 0.01 && bare + ripK > 0.02) {
    let jit = vec2f(hash2(fid), hash2(fid + 9.1)) * 0.5 + 0.25; let turn_ = hash2(fid + 4.4) * 6.283; let e = (fract(fp) - jit) * mat2x2f(cos(turn_), sin(turn_), -sin(turn_), cos(turn_)); let r = length(e * vec2f(2.1, 4.6)); dent = (1.0 - smoothstep(0.55, 1.0, r)) * step(hash2(fid + 7.7), bare * 0.85) * closeK; dir_ = (fract(fp) - jit);
    bump += dir_ * dent * 1.5; c *= 1.0 - dent * 0.09;
  }
  // earth that men have shaped: raw where it was dug, streaked down the slope, darker in the ditch; or grown over
  let worked = smoothstep(0.3, 0.7, ink.z); let face = worked * smoothstep(0.30, 0.85, slope); let sunk = worked * smoothstep(-0.25, -1.1, S.w);
  if (worked > 0.01) {
    let level_ = vec2f(-grad.y, grad.x) / max(slope, 0.01); let u = dot(p, level_); let streak = textureSampleLevel(grainMap, tiled, vec2f(u / 1.3, o.world.z / 9.0), 0.0).r - 0.5;
    let raw = L.earth.rgb * (0.93 + streak * 0.30 * midK + g1 * 0.16 * nearK); c = mix(c, raw, max(face * 0.75, sunk * 0.8) * (1.0 - L.green.w)); c *= 1.0 - 0.17 * sunk;
    c = mix(c, L.green.rgb * (1.02 + g2 * 0.15 + g1 * 0.2 * nearK), max(face, worked * smoothstep(0.1, 0.6, S.w)) * L.green.w * 0.8);
  }
  // roads
  let lane = smoothstep(0.35, 0.65, ink.x + g2 * 0.35 + g1 * 0.12 * nearK); c = mix(c, mix(L.paper.rgb, L.earth.rgb, 0.45) * (1.0 + g1 * 0.14 * nearK + g2 * 0.10), lane * 0.85);
  // needles and shade under trees
  c = mix(c, mix(L.earth.rgb, L.green.rgb, 0.45) * 0.86, ink.y * 0.42 * (1.0 + g2));
  let wood = smoothstep(0.35, 0.6, ink.y); let fallen = smoothstep(0.52, 0.60, hash2(floor(p / 0.11)) * 0.5 + g1 * 0.6 + 0.30) * closeK; c = mix(c, vec3f(0.835, 0.745, 0.640) * (1.0 + g1 * 0.25 * nearK + g2 * 0.22), wood * mix(0.58, 0.26, smoothstep(80.0, 600.0, F.height)) * (1.0 - damp * 0.8)); c *= 1.0 + (fallen * 0.16 - 0.05 * closeK) * wood;
  // the bank and its gravel
  let bankCut = smoothstep(0.10, 0.34, slope) * (1.0 - smoothstep(10.0, 40.0, bank)) * step(-1.0, bank); c = mix(c, L.earth.rgb * (0.94 + 0.12 * g2 + 0.10 * g1 * nearK), bankCut * 0.6 * (1.0 - steep));
  let pebbles = clamp(wat.w * 1.25 + g2 * 0.5 * wat.w, 0.0, 1.0); let stoneCell = p / 0.16; let sid = floor(stoneCell); let sr = length(fract(stoneCell) - 0.5 - (vec2f(hash2(sid), hash2(sid + 3.3)) - 0.5) * 0.4) - 0.18 - 0.22 * hash2(sid + 8.8); let round_ = (1.0 - smoothstep(-0.10, 0.04, sr)) * closeK;
  var gravel = vec3f(0.915, 0.905, 0.880) * (1.0 + g1 * 0.22 * nearK + g2 * 0.12); gravel *= mix(1.0, 0.84 + 0.30 * hash2(sid + 1.7), round_) * (1.0 - 0.18 * closeK * smoothstep(0.0, 0.12, sr)); c = mix(c, gravel, pebbles * 0.92);
  let wet = (1.0 - smoothstep(0.0, 0.32, -depth + g2 * 0.12)) * step(bank, 60.0) * step(-8.0, depth); c *= 1.0 - 0.15 * clamp(wet, 0.0, 1.0);
  // blood sinks in and dries brown
  let soaked = clamp(W.b * (1.35 + g2 * 2.4 + g1 * 1.2) - 0.10, 0.0, 1.0); c = mix(c, vec3f(0.43, 0.215, 0.17), soaked * 0.60);
  c *= 1.0 - 0.22 * L.wind.w * (0.6 + 0.8 * g2);
  // rain: trodden ground turns to dark mud
  c = mix(c, c * vec3f(0.60, 0.55, 0.50) * (1.0 + g1 * 0.3 * nearK), bare * L.wind.w);
  c = pow(max(c, vec3f(0.0)), vec3f(2.2));

  // contours, printed in sepia
  let gap = F.field.w; let h = groundHeight(p); let show = smoothstep(0.0012, 0.0040, slope) * smoothstep(0.10, 0.65, d * F.pixel) * smoothstep(0.06, 0.30, (F.eye.z - h) / d) * (1.0 - smoothstep(-150.0, 250.0, off)) * smoothstep(2.0, 14.0, bank);
  let line = printed(h / gap, 0.55) * 0.20 + printed(h / (gap * 5.0), 0.85) * 0.24; c = mix(c, vec3f(0.11, 0.075, 0.055), clamp(line, 0.0, 0.36) * show * (1.0 - 0.6 * bare));

  // relief: true slopes, drawn a little deeper from high above, with the tooth of the paper up close
  let lift = 1.0 + 1.5 * smoothstep(300.0, 3000.0, F.height) * (1.0 - smoothstep(0.10, 0.45, slope));
  let e = 0.004; let teeth = vec2f(textureSample(grainMap, tiled, p / 2.1 + vec2f(e, 0.0)).r - g1 - 0.5, textureSample(grainMap, tiled, p / 2.1 + vec2f(0.0, e)).r - g1 - 0.5);
  let n = normalize(vec3f(-grad * lift * 1.5 - teeth * 1.2 * nearK * (1.0 + bare) - bump, 1.0));
  // leaves let some light through, and from high up the ground between crowns stays pale
  let shade = mix(sunlight(o.world, vec3f(0, 0, 1)), 1.0, wood * mix(0.30, 0.85, smoothstep(120.0, 900.0, F.height))) * cloudShade(p);
  let direct = clamp((dot(n, F.sun) / max(F.sun.z, 0.10) - 1.0) * 0.85 + 1.0, mix(0.10, 0.60, smoothstep(0.0, 500.0, off)), mix(1.40, 1.06, smoothstep(0.0, 500.0, off))) * (0.74 + 0.26 * smoothstep(0.05, 0.5, F.sun.z));
  var lit = c * (F.sunColor * direct * shade * 0.72 + F.skyColor * 0.72 * (1.0 + 0.45 * (1.0 - n.z) + clamp(S.w * 0.35, -0.20, 0.08)));
  if (depth > 0.0) { lit = mix(lit, waterColor(o.world, depth, bank, wat.yz, shade, d), smoothstep(0.0, 0.05 + px * 0.03, depth)); }
  // beyond the surveyed field the print grows faint and the bare sheet goes on
  lit = mix(lit, F.haze.rgb * (F.sunColor * direct * 0.62 + F.skyColor * 0.86), smoothstep(0.0, 2600.0, off) * 0.75);
  // the farthest ridges stay as a faint pressed edge against the blank page, unless fog hides them
  lit = mix(aerial(lit, o.world), lit * vec3f(0.93, 0.95, 1.0), 0.24 * smoothstep(0.0, 600.0, off) * throughFog(o.world, d));
  return vec4f(tone(lit), 0.0);        // alpha 0: the pen outlines men and things, never open ground
}
`;

/** The river's or the sea's own surface, drawn near the eye so that men and horses stand in it. */
export const WATER = /* wgsl */ `
${COMMON}
${GROUND}
${LIGHT}
${SHEET}
@vertex fn vs(@location(0) g: vec2f, @builtin(instance_index) level: u32) -> Out {
  let p = sheetPoint(g, level); let w = textureSampleLevel(waters, smoothly, uvOf(origin(p)), 0.0).x; var o: Out; o.world = vec3f(p, standing(p) + w); o.at = F.viewProj * vec4f(o.world, 1.0);
  if (w < -1.0) { o.at = vec4f(0.0, 0.0, -1.0, 0.0); } return o;
}
@fragment fn fs(o: Out) -> @location(0) vec4f {
  let p = o.world.xy; let w = textureSampleLevel(waters, smoothly, uvOf(origin(p)), 0.0); let bank = textureSampleLevel(land, smoothly, uvOf(origin(p)), 0.0).z; if (w.x <= 0.0) { discard; }
  let shade = sunlight(o.world, vec3f(0, 0, 1)) * cloudShade(p); return vec4f(tone(aerial(waterColor(o.world, w.x, bank, w.yz, shade, distance(o.world, F.eye)), o.world)), 0.0);
}
`;

/** Finds the tufts of grass that are in the picture, so that only those are drawn. */
export const SOW = /* wgsl */ `
${COMMON}
${GROUND}
const SIDE = 128;
/** Where it stands and how tall; its turn, a chance number, how coarse and how thin; its color and how straight it holds itself; how the wind leans it. */
struct Tuft { at: vec4f, make: vec4f, color: vec4f, lean: vec4f };
struct Draw { corners: u32, tufts: atomic<u32>, a: u32, b: u32 };
@group(2) @binding(0) var<storage, read_write> tufts: array<Tuft>;
@group(2) @binding(1) var<storage, read_write> draw: Draw;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) me: vec3u) {
  let ii = me.x + me.y * SIDE; let ring = i32(ii) / (SIDE * SIDE); let c = vec2i(i32(ii) % SIDE, (i32(ii) / SIDE) % SIDE) - SIDE / 2; let cell = (0.115 + F.height * 0.0022) * pow(2.9, f32(ring));
  let ahead = normalize(F.forward.xy + vec2f(1e-5)); let reach = f32(SIDE) * cell * 0.5; let mid = floor((F.eye.xy + ahead * reach * 0.72) / cell); let id = mid + vec2f(c);
  let r = hash2(id * 0.731); let r2 = hash2(id + 17.3); let r3 = hash2(id + 41.9); let r4 = hash2(id + 71.3); var p = (id + vec2f(r, r2)) * cell;
  let away = p - F.eye.xy; let d = length(away); let inner = select(0.0, reach / 2.9 * 1.45, ring > 0); let fade = (1.0 - smoothstep(reach * 1.10, reach * 1.55, d)) * smoothstep(inner * 0.7, inner, d + r4 * inner * 0.3 + 0.001);
  if (fade < 0.03) { return; }
  // nine in ten tufts are out of the picture; leave before reading anything about their ground
  let probe = vec4f(p, F.eye.z - F.height, 1.0); let slack = 2.0 + d * 0.12; if (dot(F.planes[0], probe) < -slack || dot(F.planes[1], probe) < -slack || dot(F.planes[2], probe) < -slack - 3.0 || dot(F.planes[3], probe) < -slack - 3.0) { return; }
  let uv = uvOf(origin(p)); let S = textureSampleLevel(land, smoothly, uv, 0.0); let ink = textureSampleLevel(painted, smoothly, uv, 0.0); let wat = textureSampleLevel(waters, smoothly, uv, 0.0); if (S.z < 0.4) { return; }
  let q = parcel(p); let w = wearAt(p); let trod = max(w.r * 1.25, max(ink.x * 1.3, ink.z)); if (r4 < trod * 0.98 || r3 < wat.w * 0.96) { return; }
  let g2 = grainAt(p / 23.0 + 0.37) - 0.5; let g3 = grainAt(p / 310.0 + 0.11) - 0.5; let slope = length(S.xy); if (slope > 0.5 && r < 0.93) { return; }
  let dry = smoothstep(4.0, 40.0, S.z + g2 * 26.0); let plot = L.mix_.x * dry * (1.0 - smoothstep(0.07, 0.20, slope)); let damp = (1.0 - smoothstep(6.0, 70.0, S.z + g3 * 50.0)) * smoothstep(0.4, 3.0, S.z);
  let balk = 1.0 - smoothstep(0.6, 2.0, q.z); let reaped = plot * step(0.34, q.x) * (1.0 - balk); let coarse = pow(1.7, f32(ring));
  var tall = 0.0; var thin = 1.0; var straight = 0.0; var col = L.straw.rgb;
  if (reaped > 0.5) {
    // stubble stands in the sower's rows
    if (ring == 2) { return; }
    let ax = 0.55902; let across = select(vec2f(0.83, 0.56), vec2f(-0.56, 0.83), q.y > 0.5); let run = fract(q.w / 0.45) - 0.5; p -= across * run * 0.45 * 0.80; tall = (0.10 + 0.09 * r3) * step(r, 0.80); straight = 1.0; thin = 0.75; col = mix(L.straw.rgb * 1.10, L.straw.rgb * 0.90, r2);
  } else {
    let drift_ = smoothstep(0.40, 0.72, 0.5 + g3 * 1.1 + g2 * 0.9); let thick = clamp(L.mix_.y * (0.10 + drift_ * 0.75 + L.earth.w * 0.3) + damp * 0.9 + balk * plot + ink.w, 0.0, 1.0);
    let clump = smoothstep(0.38, 0.66, noise2(p * 0.8) * 0.6 + noise2(p * 2.7) * 0.4 + (thick - 0.5) * 0.55); tall = (0.09 + 0.22 * r3) * (0.55 + 0.9 * thick) * clump * step(r, 0.25 + 0.75 * thick); if (r4 > 0.985) { tall *= 1.9; }
    col = mix(mix(L.straw.rgb, L.straw.rgb * vec3f(1.05, 1.04, 1.1), r2), L.green.rgb, clamp(damp * 0.9 + balk * 0.4 + ink.w * 0.6 + L.earth.w * 0.6, 0.0, 0.9) * (0.4 + 0.6 * r3));
  }
  tall *= fade * coarse * (1.0 - trod * 0.6); if (tall < 0.012) { return; }
  let wind = normalize(L.wind.xy + 1e-4); let gust = (0.5 + 0.5 * sin(F.sway * 1.7 - dot(p, wind) * 0.22 + g3 * 9.0)) * L.wind.z * (1.0 - 0.7 * straight);
  tufts[atomicAdd(&draw.tufts, 1u)] = Tuft(vec4f(p, groundHeight(p), tall), vec4f(r2 * 6.283, hash2(id * 1.37 + 0.5), coarse, thin), vec4f(col * (0.93 + 0.14 * r4), straight), vec4f(wind * (gust + 0.03 * sin(F.sway * 7.0 + r * 40.0)), 0.0, 0.0));
}
`;

/** Dry grass, stubble and reeds: three rings of tufts, each coarser and farther than the last. */
export const GRASS = /* wgsl */ `
${COMMON}
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var shadowMap: texture_depth_2d_array;
@group(0) @binding(2) var shadowSampler: sampler_comparison;
${LIGHT}
struct Tuft { @location(0) at: vec4f, @location(1) make: vec4f, @location(2) color: vec4f, @location(3) lean: vec4f };
struct Out { @builtin(position) at: vec4f, @location(0) color: vec3f, @location(1) world: vec3f, @location(2) up: f32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, T: Tuft) -> Out {
  var o: Out; let p = T.at.xy; let tall = T.at.w; let coarse = T.make.z; let straight = T.color.w;
  let bladeN = vi / 9u; let k = vi % 9u; let br = fract(T.make.y + f32(bladeN) * 0.618); let a = T.make.x + f32(bladeN) * 1.571 + br; let dir = vec2f(cos(a), sin(a)); let len = tall * (0.65 + 0.5 * br); let bend = mix(0.25 + 0.65 * br, 0.10, straight);
  // each blade is a stem piece and a tip piece
  let t = array<f32, 9>(0.0, 0.0, 0.55, 0.55, 0.0, 0.55, 0.55, 0.55, 1.0)[k]; let s = array<f32, 9>(-1.0, 1.0, -0.8, -0.8, 1.0, 0.8, -0.8, 0.8, 0.0)[k];
  let width = (0.0035 + 0.0088 * tall) * T.make.w * coarse + length(p - F.eye.xy) * F.pixel * 0.32; let root = p + dir * 0.022 * coarse; let side = vec2f(-dir.y, dir.x);
  let at = vec3f(root + dir * len * bend * t * t + T.lean.xy * len * t * t + side * s * width, T.at.z + len * t * (1.0 - 0.25 * bend * t) - 0.01);
  o.world = at; o.up = t; o.color = T.color.rgb; o.at = F.viewProj * vec4f(at, 1.0); return o;
}
@fragment fn fs(o: Out) -> @location(0) vec4f {
  let shade = sunlight(o.world, vec3f(0, 0, 1)) * cloudShade(o.world.xy); let c = pow(o.color * (0.82 + 0.26 * o.up), vec3f(2.2));
  return vec4f(tone(aerial(c * (F.sunColor * shade * 0.72 + F.skyColor * 0.70), o.world)), 0.334);        // a third: neither pen nor contact shade should follow single blades
}
`;

/** Where hills keep the sun off the ground, worked out again each time the sun has moved. */
export const RELIEF_SHADE = /* wgsl */ `
struct Sun { dir: vec4f, size: vec4f };
@group(0) @binding(0) var heights: texture_2d<f32>;
@group(0) @binding(1) var shade: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(2) var<uniform> S: Sun;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(shade)); if (f32(id.x) >= n.x || f32(id.y) >= n.y) { return; }
  let m = vec2f(textureDimensions(heights)); let at = (vec2f(id.xy) + 0.5) / n * m; let h = textureLoad(heights, vec2u(at), 0).r; let flat_ = normalize(S.dir.xy); let climb = S.dir.z / max(length(S.dir.xy), 0.001); let cell = S.size.x;
  var clear = 1.0; var d = cell * 1.5;
  for (var i = 0; i < 34; i++) {
    let q = at + flat_ * d / cell; if (q.x < 0.0 || q.y < 0.0 || q.x >= m.x || q.y >= m.y) { break; }
    let over = h + 0.4 + d * climb - textureLoad(heights, vec2u(q), 0).r; clear = min(clear, over / (0.8 + d * 0.035) + 0.5); d *= 1.17; if (d * climb > S.size.y) { break; }
  }
  textureStore(shade, id.xy, vec4f(clamp(clear, 0.0, 1.0), 1.0, 1.0, 1.0));
}
`;
