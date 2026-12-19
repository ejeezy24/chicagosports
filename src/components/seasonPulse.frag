uniform float uMargins[192], uCount;
uniform vec2 uFocus;

void main() {
  vec2 px = uResolution / uPixel;
  float t = clamp(vUv.x * uCount - .5, 0., uCount - 1.);
  int i = int(t);
  float a = uMargins[i], b = uMargins[min(i + 1, int(uCount) - 1)];
  float f = fract(t);
  float ridge = .42 * mix(a, b, smoothstep(0., 1., f));
  float y = vUv.y - .5;
  float slope = .42 * (b - a) * 6. * f * (1. - f) * uCount * px.y / px.x;
  float edge = abs(y - ridge) * px.y * inversesqrt(1. + slope * slope);
  float distanceY = abs(y) * px.y;
  float fill = step(y * (y - ridge), 0.);
  float phase = vUv.x * 23. - uTime * 1.25;
  float drift = sin(phase + y * 8.) + cos(phase * .6 - y * 4.);
  float bands = .5 + .5 * cos(distanceY * .72 + drift * 1.6 - uTime * 1.7);
  float contour = smoothstep(.69, 1., bands);
  vec3 win = mix(vec3(.04, .76, 1.), vec3(.09, 1., .65), smoothstep(0., .24, abs(y)));
  vec3 loss = mix(vec3(1., .12, .37), vec3(1., .42, .29), smoothstep(0., .32, abs(y)));
  vec3 hue = ridge < 0. ? loss : win;
  vec3 ice = vec3(.45, .91, 1.);
  vec3 c = hue * (fill * (.25 + .22 * contour + .06 * drift) + .44 * exp(-edge * .23));
  c += ice * (.62 * exp(-distanceY * 1.3) + .09 * exp(-distanceY * .12));

  vec2 d = (vUv - uFocus) * px;
  float ripple = exp(-abs(length(d) - uAge * 95.) * .14 - uAge * 2.5);
  float beam = .42 * exp(-abs(d.x) * 1.3) + .13 * exp(-abs(d.x) * .08);
  float cross = .45 * exp(-abs(d.y) * 1.4 - abs(d.x) * .03);
  c += ice * (beam + cross + .45 * ripple + .48 * exp(-length(d) * .1));
  float alpha = clamp(max(c.r, max(c.g, c.b)), .001, 1.);
  fragColor = vec4(c / alpha, alpha);
}
