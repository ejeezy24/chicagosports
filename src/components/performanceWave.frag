// Holographic season performance telemetry field:
// Plots exact Games Over .500 (uActual) alongside Expected Over .500 (uExpected)
// with luminous differential plasma, topographic energy contours, and scanline focus.
uniform float uActual[192];
uniform float uExpected[192];
uniform float uLast;
uniform float uZero;
uniform vec2 uFocus;
uniform float uFocusExp;
uniform float uInspect;
uniform vec3 uPrimary;

float sampleLine(float arr[192], float x) {
  float t = clamp(x, 0.0, 1.0) * uLast;
  int i = min(int(t), max(0, int(uLast) - 1));
  float s = t - float(i);
  return mix(arr[i], arr[i + 1], s);
}

float wire(float f) {
  float d = abs(fract(f + 0.5) - 0.5);
  float w = max(fwidth(f), 0.0004);
  return (1.0 - smoothstep(0.0, w * 0.92, d)) * (1.0 - smoothstep(0.24, 0.65, w));
}

void main() {
  vec2 p = vUv;
  vec2 px = uResolution / max(0.5, uPixel);
  float time = uTime * 0.78;

  float actual = sampleLine(uActual, p.x);
  float expected = sampleLine(uExpected, p.x);

  float dyAct = actual - p.y;
  float dyExp = expected - p.y;

  float edgeAct = abs(dyAct) / max(0.0001, length(vec2(dFdx(dyAct), 1.0 / uResolution.y))) / uPixel;
  float edgeExp = abs(dyExp) / max(0.0001, length(vec2(dFdx(dyExp), 1.0 / uResolution.y))) / uPixel;

  // Fill region between actual curve and the .500 baseline (uZero).
  float h = actual - uZero;
  float depth = dyAct * sign(h);
  float fill = step(0.00001, abs(h)) * step(0.0, depth) * step(depth, abs(h));

  // Differential plasma ribbon between Actual and Expected.
  float lo = min(actual, expected);
  float hi = max(actual, expected);
  float inBand = step(lo, p.y) * step(p.y, hi);
  float outperform = step(expected, actual);

  // Subtle telemetry background micro-grid.
  vec2 grid = abs(fract(p * vec2(24.0, 8.0) - 0.5) - 0.5) / max(fwidth(p * vec2(24.0, 8.0)), vec2(0.002));
  float bgGrid = (1.0 - min(min(grid.x, grid.y), 1.0)) * 0.055;

  // Focus beam, orbital halo, and shockwave ripple on game selection.
  vec2 offset = (p - uFocus) * px;
  vec2 expOffset = (p - vec2(uFocus.x, uFocusExp)) * px;
  float radius = length(offset);
  float expRadius = length(expOffset);
  float beam = exp(-abs(offset.x) * 0.032) * (0.45 + 0.55 * uInspect);
  float ripple = uInspect * exp(-abs(radius - uAge * 130.0) * 0.08 - uAge * 2.3);
  float spot = exp(-radius * 0.032);
  float expSpot = exp(-expRadius * 0.055) * (0.4 + 0.6 * uInspect);

  // Flowing contour refraction underneath the curve without shifting the true edge.
  float wave = sin(16.0 * p.x - time * 1.1 + depth * 6.0);
  float phase = cos(10.0 * p.x + depth * 8.0 + time * 0.7);
  float d = depth * (1.0 + 0.16 * wave + 0.12 * phase + 0.18 * ripple);
  float contour = wire(sqrt(max(0.006, d + 0.01)) * 18.0 - time * 0.55);
  float sheen = pow(0.5 + 0.5 * cos(22.0 * p.x + 5.0 * depth - time * 1.8), 7.0);

  vec3 cyan = vec3(0.08, 0.90, 1.0);
  vec3 royal = mix(vec3(0.14, 0.44, 1.0), uPrimary, 0.42);
  vec3 emerald = vec3(0.06, 0.95, 0.68);
  vec3 crimson = vec3(1.0, 0.26, 0.42);
  vec3 amber = vec3(1.0, 0.56, 0.18);
  vec3 violet = vec3(0.62, 0.42, 1.0);

  // Above .500 glows electric cyan/royal; below .500 glows hot coral/crimson.
  vec3 posHue = mix(royal, cyan, clamp(0.75 - d * 2.0 + 0.2 * wave + 0.25 * beam, 0.0, 1.0));
  vec3 negHue = mix(crimson, amber, clamp(0.65 - d * 1.8 + 0.22 * phase, 0.0, 1.0));
  vec3 hue = h >= 0.0 ? posHue : negHue;

  float atten = exp(-max(d, 0.0) * 3.1);
  vec3 glow = vec3(0.06, 0.14, 0.26) * bgGrid;
  glow += hue * fill * (0.32 + 0.48 * contour + 0.26 * sheen) * atten;

  // Differential ribbon shimmer between actual and expected.
  float diag = wire((p.x * 16.0 - p.y * 8.0) - time * 0.6);
  vec3 bandHue = outperform > 0.5 ? emerald : crimson;
  glow += bandHue * inBand * (0.14 + 0.22 * diag);

  // Luminous aura along the actual line and subtle dashed aura along expected.
  glow += hue * (0.34 * exp(-edgeAct * 0.095) + 0.46 * exp(-edgeAct * 0.30));
  float dash = smoothstep(-0.1, 0.15, sin(p.x * px.x * 0.26 - time * 1.4));
  glow += violet * (0.20 * exp(-edgeExp * 0.16) + 0.26 * exp(-edgeExp * 0.45)) * (0.35 + 0.65 * dash);

  // Baseline zero horizon hairline.
  float zeroEdge = abs(p.y - uZero) * px.y;
  glow += vec3(0.42, 0.68, 0.96) * 0.18 * exp(-zeroEdge * 0.55);

  // Interactive telemetry beam, ripple & focus node bloom.
  vec3 focusHue = h >= 0.0 ? cyan : amber;
  glow += focusHue * (beam * 0.14 + ripple * 0.34 + spot * (0.36 + 0.1 * sin(time * 3.2)));
  glow += violet * expSpot * 0.34;

  // Crisp glowing laser stroke on top of the actual trajectory.
  vec3 laser = h >= 0.0 ? vec3(0.65, 0.97, 1.0) : vec3(1.0, 0.72, 0.58);
  float stroke = 1.0 - smoothstep(0.75, 1.75, edgeAct);
  vec3 color = mix(glow, laser, stroke);

  float alpha = clamp(max(color.r, max(color.g, color.b)) * 1.22, 0.0, 1.0);
  fragColor = vec4(color / max(0.001, alpha), alpha);
}
