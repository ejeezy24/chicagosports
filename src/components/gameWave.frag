// Samples are normalized to the same axis as the HTML ticks and markers.
// A monotone cubic stays inside each pair of actual game values.
uniform float uHeights[192];
uniform float uLast;
uniform float uZero;
uniform vec2 uFocus;
uniform float uInspect;
uniform float uDense;

float tangent(float a, float b) {
  return a * b > 0.0 ? 2.0 * a * b / (a + b) : 0.0;
}
float heightAt(float x) {
  float t = clamp(x, 0., 1.) * uLast;
  int i = min(int(t), int(uLast) - 1);
  float s = t - float(i);
  float start = uHeights[i], end = uHeights[i + 1];
  float delta = end - start;
  float m0 = i == 0 ? delta : tangent(start - uHeights[i - 1], delta);
  float m1 = i + 1 == int(uLast) ? delta : tangent(delta, uHeights[i + 2] - end);
  return mix(start, end, s * s * (3. - 2. * s))
       + s * (1. - s) * mix(m0, -m1, s);
}
float wire(float f) {
  float d = abs(fract(f + .5) - .5);
  float w = max(fwidth(f), .0001);
  return (1. - smoothstep(0., w * .88, d)) * (1. - smoothstep(.22, .62, w));
}

void main() {
  vec2 p = vUv;
  // For long seasons, draw one luminous column per appearance. Thin
  // connected lines would overlap at phone widths.
  float column = p.x * (uLast + 1.);
  float ridge = uDense > .5 ? uHeights[int(column)] : heightAt(p.x);
  float dy = ridge - p.y;
  float edge = abs(dy) / length(vec2(dFdx(dy), 1. / uResolution.y)) / uPixel;
  if (uDense > .5) edge = abs(dy) * uResolution.y / uPixel;
  float h = ridge - uZero;
  float depth = dy * sign(h);
  float fill = step(.00001, abs(h)) * step(0., depth) * step(depth, abs(h));
  vec2 offset = (p - uFocus) * uResolution / uPixel;
  float time = uTime * .72;
  float beam = exp(-abs(offset.x) * .025) * (1. - smoothstep(.26, .68, abs(p.y - uFocus.y)));
  float radius = length(offset);
  float ripple = uInspect * exp(-abs(radius - uAge * 115.) * .075 - uAge * 2.1);
  float spotlight = exp(-length(offset) * .025);
  float shift = .5 + .5 * sin(time * 1.5 - p.x * 10. + 1.6 * p.y);
  float wave = sin(15. * p.x - time + depth * 5.);
  float phase = cos(11. * p.x + depth * 7. + time * .8);

  // Refract the bands *below* the curve. The exact top edge never moves.
  float d = depth * (1. + .17 * wave + .14 * phase + .08 * beam + .25 * ripple);
  float bands = sqrt(max(.007, d + .012)) * 19. - time * .63;
  float contour = wire(bands);
  float ribs = wire(p.x * uResolution.x / (10. * uPixel) + depth * (1.6 * wave + 1.2 * phase));
  float sheen = pow(.5 + .5 * cos(26. * p.x + 6. * depth - time * 2.), 8.);
  vec3 cyan = vec3(.08, .95, 1.);
  vec3 blue = vec3(.11, .34, 1.);
  vec3 violet = vec3(.58, .27, 1.);
  vec3 hue = mix(blue, violet, smoothstep(.33, 1., shift + d * .6));
  hue = mix(hue, cyan, clamp(.76 - d * 2.1 + .25 * wave + .24 * beam, 0., 1.));
  if (h < 0.) hue = mix(vec3(1., .43, .16), vec3(.98, .21, .5), clamp(d * 2. + shift * .45, 0., 1.));

  float strength = exp(-max(d, 0.) * 3.);
  vec3 glow = hue * fill * (.43 + .52 * contour + .115 * ribs + .33 * sheen) * strength;
  if (uDense > .5) {
    float spacing = uResolution.x / (uLast + 1.);
    float line = smoothstep(0., .9, (.5 - abs(fract(column) - .5)) * spacing);
    glow = hue * fill * (.37 + .46 * strength + .09 * sheen + .06 * contour) * line;
    glow += hue * .21 * exp(-edge * .10);
  } else glow += hue * (.31 * exp(-edge * .104) + .42 * exp(-edge * .32));
  glow += cyan * (beam * (.034 + .085 * uInspect) + ripple * .23 + spotlight * (.24 + .08 * sin(time * 3.)));
  vec3 highlight = h < 0. ? vec3(1., .67, .5) : mix(vec3(.26, .87, 1.), vec3(.85, .99, 1.), shift);
  float stroke = 1. - smoothstep(.82, 1.78, edge);
  if (uDense > .5) stroke = 1. - smoothstep(.45, 1.3, edge);
  vec3 color = mix(glow, highlight, stroke);
  float alpha = clamp(max(color.r, max(color.g, color.b)) * 1.28, 0., 1.);
  fragColor = vec4(color / max(.001, alpha), alpha);
}
