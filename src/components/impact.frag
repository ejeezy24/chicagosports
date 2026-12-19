uniform float uWP[192];
uniform float uLast;
uniform vec2 uFocus;

void main() {
  float t = vUv.x * uLast;
  int i = int(floor(t));
  float prob = mix(uWP[i], uWP[min(i + 1, int(uLast))], fract(t));
  vec2 size = uResolution / uPixel;
  float y = vUv.y - .5;
  float h = prob - .5;
  float d = abs(h - y);
  float inside = step(0., y * h) * step(abs(y), abs(h));
  vec3 color = mix(vec3(1.,.39,.10), vec3(.02,.78,1.), smoothstep(-.012,.012,h));

  // Sweep a set of luminous contours under the actual probability trace.
  float wave = .015 * sin(vUv.x * 18. - uTime * .9) + .009 * cos(vUv.x * 44. + uTime);
  float phase = abs(y) + wave + .08 * d - uTime * .021;
  float band = pow(.5 + .5 * cos(phase * 113.), 12.);
  float energy = (.13 + .25 * exp(-d * 6.) + .12 * band) * inside;
  energy += .36 * exp(-d * size.y * .13);
  vec2 offset = (vUv - uFocus) * size;
  float radius = length(offset);
  float ripple = exp(-abs(radius - uAge * 95.) * .46) * exp(-uAge * 3.);
  energy += .20 * exp(-abs(offset.x) * .09);
  vec3 glow = mix(vec3(1.,.45,.14), vec3(.04,.85,1.), step(.5, uFocus.y));
  fragColor = vec4(color * energy + glow * (.8 * exp(-radius * .058) + ripple), 1.);
}
