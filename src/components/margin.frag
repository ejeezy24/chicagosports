uniform float uA[96];
uniform float uB[96];
uniform float uSteps, uOrange, uSecond;
uniform vec2 uFocus;

vec3 trail(float height, vec3 hue, float phase, float spot) {
  float depth = height - vUv.y;
  float edge = abs(depth) / length(vec2(dFdx(depth), 1. / uResolution.y)) / uPixel;
  float d = max(depth, 0.);
  float flow = vUv.x * 14. - uTime * 1.4 + phase;
  float drift = sin(flow + d * 9.) + cos(flow * .63 - d * 6.);
  float wave = d * (11. + 1.8 * drift) - uTime * .32;
  float stripe = abs(fract(wave + .5) - .5);
  float width = max(fwidth(wave), .001);
  float contour = (1. - smoothstep(0., width, stripe)) * (1. - smoothstep(.12, .4, width));
  float gleam = .5 + .5 * cos(flow + drift * .5);
  float body = step(0., depth) * exp(-d * 4.) * (.22 + .24 * contour + .13 * gleam);
  float halo = exp(-edge * .11) * (.23 + .13 * gleam);
  return hue * (body + halo + spot * .35);
}
void main() {
  float p = vUv.x * uSteps;
  int i = min(int(p), int(uSteps) - 1);
  float a = mix(uA[i], uA[i + 1], p - float(i));
  float b = mix(uB[i], uB[i + 1], p - float(i));
  vec2 px = uResolution / uPixel;
  vec2 offset = (vUv - uFocus) * px;
  float rA = length(offset);
  float rB = length(vec2(offset.x, (vUv.y - uSecond) * px.y));
  vec3 orange = vec3(1., .32, .05), blue = vec3(.0, .63, 1.);
  vec3 c = trail(a, mix(blue, orange, uOrange), .0, exp(-rA * .044))
         + trail(b, mix(orange, blue, uOrange), 1.8, exp(-rB * .044));
  float ripple = exp(-abs(min(rA, rB) - uAge * 125.) * .11 - uAge * 2.4);
  c += vec3(.6,.82,1.) * (.14 * exp(-abs(offset.x) * .06) + .28 * ripple);
  float alpha = clamp(max(max(c.r, c.g), c.b), .001, 1.);
  fragColor = vec4(c / alpha, alpha);
}
