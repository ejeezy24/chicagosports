uniform float uStart;
uniform float uTone;
uniform vec2 uFocus;
uniform float uRows;

void main() {
  vec2 px = uResolution / uPixel;
  float row = (vUv.y - uFocus.y) * px.y;
  float from = uStart * px.x;
  float to = uFocus.x * px.x;
  float x = vUv.x * px.x;
  vec3 tint = uTone < 0. ? vec3(1., .21, .32) :
    (uTone > 0. ? vec3(.1, .85, 1.) : vec3(1., .49, .09));

  // The sweep covers only the recorded gain. The SVG/CSS layer keeps
  // the exact snap and endpoint in place when animation is disabled.
  float phase = smoothstep(0., .68, uAge);
  float head = mix(from, to, phase);
  float dist = length(vec2(x - head, row));
  float outside = max(0., max(min(from, head) - x, x - max(from, head)));
  float trail = exp(-length(vec2(outside, row)) * .115);
  float beam = exp(-abs(x - to) * .09);
  float pulse = .5 + .5 * cos((x - from) * .075 - sign(to - from) * uTime * 3.);
  float band = 1. - smoothstep(.42, .50, abs(vUv.y - uFocus.y) * uRows);
  float intensity = .12 * beam + .08 * band + (.31 + .15 * pulse) * trail;
  float ring = exp(-abs(dist - max(0., uAge - .65) * 75.) * .4) * exp(-max(0., uAge - .65) * 4.);
  fragColor = vec4(tint * (intensity + .76 * exp(-dist * .064) + .62 * ring), 1.);
}
