uniform float uA[192], uB[192];
uniform float uLast, uIntervals, uSecond;
uniform vec2 uFocus;

float grid(float t) {
  float w = max(.0001, fwidth(t));
  return 1. - smoothstep(0., w, abs(fract(t + .5) - .5));
}

float shock(vec2 offset, float y) {
  float r = length(offset);
  return step(0., y) * (.35 * exp(-r * .075)
       + .42 * exp(-abs(r - uAge * 105.) * .13 - uAge * 2.5));
}

void main() {
  vec2 px = uResolution / uPixel;
  float t = vUv.x * uLast;
  int i = min(int(t), max(0, int(uLast) - 1));
  int j = min(i + 1, int(uLast));
  vec2 a = vec2(uA[i], uB[i]), b = vec2(uA[j], uB[j]);
  vec2 valid = step(vec2(0.), min(a, b)) * step(1., uLast);
  vec2 h = mix(a, b, t - float(i));
  vec2 dy = (vUv.y - h) * px.y;
  vec2 slope = (b - a) * (uLast * px.y / px.x);
  vec2 edge = abs(dy) * inversesqrt(1. + slope * slope);
  vec3 cyan = vec3(.094, .847, 1.), coral = vec3(1., .416, .169);
  float phase = vUv.x * 19. - uTime * 1.6;
  float lattice = grid(vUv.x * ceil(px.x / 48.)) + grid(vUv.y * uIntervals * 2.);
  vec3 light = cyan * lattice * (.055 + .025 * cos(phase));

  // The surface moves only inside the differential. SVG draws the exact paths.
  float inside = valid.x * valid.y * step(dy.x * dy.y, 0.);
  float depth = abs(dy.x) / max(.001, abs(dy.x) + abs(dy.y));
  float wave = sin(phase + depth * 5.) + cos(phase * .55 - depth * 4.);
  float folds = .5 + .5 * cos(depth * 26. + wave * 1.6 - uTime);
  light += inside * mix(cyan, coral, depth) * (.14 + .055 * wave + .14 * folds);
  vec2 glow = valid * (.24 * exp(-edge * .13) + .26 * exp(-edge * .46));
  light += cyan * glow.x + coral * glow.y;
  float crossing = valid.x * valid.y * exp(-.095 * (abs(dy.x) + abs(dy.y)));
  light += crossing * (.44 + .21 * cos(vec3(.1, 2.1, 4.2) + phase + vUv.y * 26.));

  vec2 offset = (vUv - uFocus) * px;
  float scan = exp(-abs(offset.x) * .09) * (.15 + .045 * sin(uTime * 3.));
  light += cyan * (scan + shock(offset, uFocus.y));
  light += coral * shock(vec2(offset.x, (vUv.y - uSecond) * px.y), uSecond);
  float alpha = clamp(max(light.r, max(light.g, light.b)), .001, 1.);
  fragColor = vec4(light / alpha, alpha);
}
