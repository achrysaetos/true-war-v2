export const UNFOLD_V = `#version 300 es
layout(location=0) in vec2 at; out vec2 uv;
void main() { uv = at * .5 + .5; gl_Position = vec4(at, 0, 1); }`;

export const UNFOLD_F = `#version 300 es
precision highp float; uniform sampler2D uPanels, uShore; in vec2 uv; out vec4 o;
float panel(float n) {
  float inset = 1. / float(textureSize(uPanels, 0).y);
  return texture(uPanels, vec2(uv.x, (n + clamp(uv.y, inset * 3., 1. - inset * 3.)) / 3.)).r;
}
void main() { o = vec4(panel(0.), panel(1.), texture(uShore, uv).r, panel(2.)); }`;

const SHARED = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec3 uEye, uRight, uUp, uForward, uSun;
uniform vec2 uHalf, uAt;
uniform vec4 uSheet[3], uFacts[3], uGrain;
uniform vec2 uSize[3];
uniform sampler2D uHeight0, uHeight1, uHeight2;
uniform float uSpan, uPoint, uMetre, uTaller, uTime, uLand;
vec2 on(int i, vec2 p) { return uSheet[i].xy + p * uSheet[i].zw; }
float inside(int i, vec2 p) { vec2 q = on(i, p); vec2 e = min(q, 1. - q); return smoothstep(.02, .16, min(e.x, e.y)) * uFacts[i].z * (1. - smoothstep(1.6, 3., uPoint / uFacts[i].y)); }
// How far the broad sheet reaches. Beyond its edge lies blank paper, unless a finer sheet covers the place.
float known(vec2 p) { vec2 q = on(0, p), e = min(q, 1. - q); return smoothstep(0., .05, min(e.x, e.y)); }
float height(vec2 p) {
  float h = texture(uHeight0, on(0, p)).r * known(p), a = inside(1, p), b = inside(2, p);
  if (a > 0.) h = mix(h, texture(uHeight1, on(1, p)).r, a);
  if (b > 0.) h = mix(h, texture(uHeight2, on(2, p)).r, b);
  return h;
}`;

export const VERTEX = `${SHARED}
layout(location=0) in vec2 at; out vec2 vAt; out float vFar;
void main() {
  vec3 ray = uForward + uRight * at.x * uHalf.x + uUp * at.y * uHalf.y;
  float down = min(ray.z, -.08);
  vec2 p = uEye.xy + ray.xy * (uEye.z / -down);
  vec3 d = vec3(p, height(p) * uMetre * uTaller) - uEye;
  float z = dot(d, uForward), n = uSpan * .02;
  vAt = p; vFar = z;
  gl_Position = vec4(dot(d, uRight) / uHalf.x, dot(d, uUp) / uHalf.y, z - 2. * n, z);
}`;

export const FRAGMENT = `${SHARED}
uniform sampler2D uGround0, uGround1, uGround2, uPaper;
in vec2 vAt; in float vFar; out vec4 o;

// smooth to the second degree, so contour lines run without corners
float cubic(sampler2D s, vec2 size, vec2 uv) {
  vec2 p = uv * size - .5, f = fract(p), i = floor(p);
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w2 = (1. + 3. * f + 3. * f2 - 3. * f3) / 6., w3 = f3 / 6.;
  vec2 a = w0 + w1, b = w2 + w3, x = (i - .5 + w1 / a) / size, y = (i + 1.5 + w3 / b) / size;
  return a.y * (a.x * texture(s, vec2(x.x, x.y)).r + b.x * texture(s, vec2(y.x, x.y)).r) + b.y * (a.x * texture(s, vec2(x.x, y.y)).r + b.x * texture(s, vec2(y.x, y.y)).r);
}
vec2 slope(vec2 g, float bend) { g = clamp(g * 2. - 1.004, -.985, .985); return g * bend / sqrt(1. - g * g); }
// A finer sheet knows the shore only nearby; farther out the broader sheet is right.
// Only a lake too small for the broader sheet is still water in its middle.
float nearer(float broad, float grey, float cell, float a) { float q = grey * 255. - 128.; if (q < -70.) broad = min(broad, q / 14. * cell); return mix(broad, mix(q / 14. * cell, broad, smoothstep(70., 118., abs(q))), a); }
float line(float v, float w) { float f = max(fwidth(v), 1e-6), d = abs(fract(v - .5) - .5) / f; return (1. - smoothstep(w - .5, w + .7, d)) * (1. - smoothstep(.12, .4, f)); }

void main() {
  vec2 p = vAt;
  float point = uPoint * vFar / length(uEye);
  vec4 g = texture(uGround0, on(0, p));
  vec2 s = slope(g.xy, uFacts[0].x);
  float shore = (g.z * 255. - 128.) / 14. * uFacts[0].y, hollow = g.w * 2. - 1.;
  float a = inside(1, p), b = inside(2, p), broad = known(p);
  if (broad == 0.) { s = vec2(0.); shore = 9. * uFacts[0].y; hollow = 0.; }
  if (a > 0.) { vec4 q = texture(uGround1, on(1, p)); s = mix(s, slope(q.xy, uFacts[1].x), a); shore = nearer(shore, q.z, uFacts[1].y, a); hollow = mix(hollow, q.w * 2. - 1., a); }
  if (b > 0.) { vec4 q = texture(uGround2, on(2, p)); s = mix(s, slope(q.xy, uFacts[2].x), b); shore = nearer(shore, q.z, uFacts[2].y, b); hollow = mix(hollow, q.w * 2. - 1., b); }

  float fibre = mix(texture(uPaper, uGrain.xy + p * uGrain.z).r, texture(uPaper, (uGrain.xy + p * uGrain.z) * .5).r, uGrain.w) - .5;

  // the pressed sheet
  float close = smoothstep(2., 22., uSpan), steep = (uTaller * .82 + .6) * mix(.5, 1., close);
  vec3 n = normalize(vec3(-s * steep, 1.));
  float lit = dot(n, uSun) - uSun.z;
  float here = height(p), k = uMetre * uTaller, shade = 0.;
  for (int i = 1; i <= 7; i++) {
    float d = point * 3.2 * float(i * i) * .55;
    shade = max(shade, (height(p + normalize(uSun.xy) * d) - here) * k / d - uSun.z / .77 * .62);
  }
  shade = smoothstep(0., .5, shade);
  vec3 paper = vec3(.970, .955, .921);
  vec3 c = paper * mix(vec3(1.), vec3(.60, .605, .69), clamp(-lit * 1.25 + shade * mix(.2, .33, close), 0., .78));
  c += vec3(.035, .032, .026) * clamp(lit * 2.2, 0., 1.);
  c *= 1. - .13 * smoothstep(.1, .9, hollow) + .03 * smoothstep(.1, .9, -hollow);

  // printed contours, only where they can be told apart
  vec3 ink = vec3(.33, .28, .26);
  if (a > 0. && uSpan < 9.) {
    float h = b > .5 ? cubic(uHeight2, uSize[2], on(2, p)) : cubic(uHeight1, uSize[1], on(1, p));
    float wide = smoothstep(.5, .9, uSpan), pitch = 100.;
    float print = line(h / pitch, .35) * .16 + line(h / (pitch * 5.), .6) * .15;
    float fine = line((h + 2.) / 10., .3) * .15 + line((h + 2.) / 50., .5) * .13;
    c = mix(c, ink, mix(fine, print, wide) * a * smoothstep(9., 5., uSpan) * smoothstep(point * 2., point * 6., shore) * step(.5, h));
  }

  // water: a blue sheet lying under the cut edge of the land
  float land = smoothstep(-point * .75, point * .75, shore);
  float deep = -shore;
  if (land < 1.) {
    vec3 w = mix(vec3(.700, .785, .803), vec3(.600, .706, .738), smoothstep(0., min(point * 30., uFacts[0].y * 8.), deep));
    float rings = 0.;
    for (int i = 1; i <= 4; i++) { float d = point * (1.5 + float(i * i) * 1.25 + float(i) * 1.9); rings += (1. - smoothstep(.15, 1., abs(deep - d) / point)) * (.36 - .07 * float(i)); }
    w = mix(w, vec3(.27, .38, .43), rings * smoothstep(.25, 1.5, uSpan) * step(deep, uFacts[0].y * 8.6));
    // light wandering over open water
    float swell = texture(uPaper, p * .11 + vec2(uTime * .0011, uTime * .0007)).g * texture(uPaper, p * .17 - vec2(uTime * .0009, 0)).g;
    w *= .975 + .10 * swell;
    float cut = 1. - smoothstep(0., point * 7., deep);
    w *= 1. - .24 * cut * smoothstep(-.4, .6, dot(normalize(vec2(dFdx(shore), dFdy(shore)) + 1e-9), vec2(-.66, .75)));
    c = mix(w * (1. + fibre * .05), c, land);
  }
  c = mix(c, vec3(.24, .31, .35), (1. - smoothstep(.25, 1.1, abs(shore) / point)) * .6);

  // clouds pass over, seen only by their shade
  float cloud = texture(uPaper, p * .021 + vec2(uTime * .0016, uTime * .0004)).g * .65 + texture(uPaper, p * .047 + vec2(uTime * .0023, -uTime * .0003)).g * .35;
  c *= 1. - .085 * smoothstep(.52, .78, cloud) * smoothstep(.8, 4., uSpan);

  c *= 1. + fibre * .075;
  float away = max(1. - max(broad, max(a, b)), smoothstep(1.5, 3.4, vFar / length(uEye)));
  away = max(away, 1. - uLand);
  // the field below lies in morning light
  o = vec4(mix(c, paper, away) * mix(vec3(1.), vec3(.97, .94, .885), smoothstep(.35, .03, uSpan)), 1.);
}`;
