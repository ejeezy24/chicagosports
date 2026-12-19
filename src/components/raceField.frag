uniform float uValues[32], uCount, uHome;
uniform vec2 uFocus;

void main() {
  vec2 px = uResolution / uPixel;
  float row = min(floor((1. - vUv.y) * uCount), uCount - 1.);
  float center = 1. - (row + .5) / uCount;
  float home = 1. - step(.5, abs(row - uHome));
  float focus = 1. - step(.5, abs(center - uFocus.y) * uCount);
  float value = uValues[int(row)];
  float x = vUv.x * px.x;
  float y = (vUv.y - center) * px.y;
  float dx = (value - vUv.x) * px.x;

  float time = uTime * (1. + .15 * cos(row * 5.));
  float phase = x * .064 - time * 3.4 + row * 2.7;
  float strand = y - 2.7 * sin(phase) * cos(.36 * phase + row);
  float flow = exp(-abs(strand) * .88) + .6 * exp(-abs(y + 2.8 * sin(.8 * phase)) * 1.4);
  float cycle = fract(x / 115. - time * .69 + .37 * row);
  float spark = exp(-12. * (1. - cycle) - abs(strand) * .6);
  float body = step(0., dx) * (.19 * exp(-abs(y) * .12) + .34 * flow + .73 * spark);
  float flare = exp(-abs(dx) * .18 - abs(y) * .14) * (.93 + .18 * sin(phase));
  float flash = focus * exp(-length((vUv - uFocus) * px) * .04 - uAge * 3.);
  vec3 hue = mix(vec3(.28, .52, 1.), vec3(.08, .93, 1.), home);
  hue = mix(hue, vec3(.56, .93, 1.), .45 * focus);
  vec3 c = hue * (body + flare + .5 * flash) * (.82 + .55 * home + .48 * focus);
  c += vec3(.83, .98, 1.) * exp(-abs(dx) * .9 - abs(y) * .18);
  c *= step(.00001, value);
  float alpha = clamp(max(c.r, max(c.g, c.b)), .001, 1.);
  fragColor = vec4(c / alpha, alpha);
}
