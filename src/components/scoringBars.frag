// Holographic dual-spectrum energy column shader for Scored vs Allowed per game.
// Matches the exact CSS bar-group layout: N equal-width groups, each with
// two centered columns (width ~31%, gap ~5%).
uniform float uScored[32];
uniform float uAllowed[32];
uniform float uCount;
uniform float uFocusIndex;
uniform float uInspect;
uniform vec2 uFocus;
uniform vec3 uPrimary;

void main() {
  vec2 p = vUv;
  vec2 px = uResolution / max(0.5, uPixel);
  float time = uTime * 0.85;
  float count = max(1.0, uCount);

  float slotF = p.x * count;
  int idx = clamp(int(floor(slotF)), 0, 31);
  float localX = fract(slotF);

  float hScored = uScored[idx];
  float hAllowed = uAllowed[idx];

  // Match the paired bar geometry inside each group slot.
  float barW = min(0.31, (36.0 * count) / max(1.0, px.x));
  float halfGap = 0.028;
  float c1 = 0.5 - halfGap - barW * 0.5;
  float c2 = 0.5 + halfGap + barW * 0.5;

  float dx1 = abs(localX - c1) - barW * 0.5;
  float dx2 = abs(localX - c2) - barW * 0.5;
  float slotPx = px.x / count;
  float d1x = dx1 * slotPx;
  float d2x = dx2 * slotPx;

  float in1 = (1.0 - smoothstep(-0.8, 0.8, d1x)) * step(p.y, hScored);
  float in2 = (1.0 - smoothstep(-0.8, 0.8, d2x)) * step(p.y, hAllowed);

  float isFocus = 1.0 - step(0.5, abs(float(idx) - uFocusIndex));
  float mute = mix(1.0, mix(0.42, 1.18, isFocus), uInspect);

  // Ascending plasma wave ticks inside each glowing column.
  float tick1 = pow(0.5 + 0.5 * sin(p.y * px.y * 0.42 - time * 2.6 + float(idx) * 0.7), 6.0);
  float tick2 = pow(0.5 + 0.5 * sin(p.y * px.y * 0.42 - time * 2.2 + float(idx) * 1.1 + 1.5), 6.0);

  // Glowing top meniscus cap at the exact value height.
  float cap1 = exp(-abs(p.y - hScored) * px.y * 0.24) * (1.0 - smoothstep(-1.0, 2.5, d1x)) * step(0.005, hScored);
  float cap2 = exp(-abs(p.y - hAllowed) * px.y * 0.24) * (1.0 - smoothstep(-1.0, 2.5, d2x)) * step(0.005, hAllowed);

  // Soft outer aura bleeding around the energy columns.
  float halo1 = exp(-max(0.0, d1x) * 0.14) * exp(-max(0.0, p.y - hScored) * px.y * 0.09) * step(0.005, hScored);
  float halo2 = exp(-max(0.0, d2x) * 0.14) * exp(-max(0.0, p.y - hAllowed) * px.y * 0.09) * step(0.005, hAllowed);

  vec3 cyan = vec3(0.07, 0.88, 1.0);
  vec3 clubBlue = mix(vec3(0.14, 0.45, 1.0), uPrimary, 0.38);
  vec3 scoredHue = mix(clubBlue, cyan, clamp(p.y / max(0.08, hScored), 0.0, 1.0));

  vec3 coral = vec3(1.0, 0.28, 0.46);
  vec3 ember = vec3(1.0, 0.56, 0.16);
  vec3 allowedHue = mix(coral, ember, clamp(p.y / max(0.08, hAllowed), 0.0, 1.0));

  // Subtle horizontal telemetry guide scanlines.
  float guide = (1.0 - smoothstep(0.0, 0.015, abs(fract(p.y * 5.0) - 0.5))) * 0.04;
  vec3 col = vec3(0.10, 0.28, 0.52) * guide;

  // Vertical volumetric spotlight behind the hovered/focused group.
  float spotBand = (1.0 - smoothstep(0.32, 0.52, abs(localX - 0.5))) * isFocus * uInspect;
  col += vec3(0.10, 0.62, 1.0) * spotBand * 0.15;

  // Bar plasma bodies + caps + atmospheric bloom.
  float grad1 = 0.28 + 0.72 * clamp(p.y / max(0.08, hScored), 0.0, 1.0);
  float grad2 = 0.28 + 0.72 * clamp(p.y / max(0.08, hAllowed), 0.0, 1.0);

  col += scoredHue * (in1 * (0.48 * grad1 + 0.34 * tick1) + halo1 * 0.22) * mute;
  col += allowedHue * (in2 * (0.46 * grad2 + 0.30 * tick2) + halo2 * 0.20) * mute;
  col += vec3(0.75, 0.98, 1.0) * cap1 * 0.85 * mute;
  col += vec3(1.0, 0.84, 0.72) * cap2 * 0.82 * mute;

  // Shockwave pulse radiating from the focused group's top edge.
  vec2 offset = (p - uFocus) * px;
  float r = length(offset);
  float ripple = uInspect * exp(-abs(r - uAge * 120.0) * 0.09 - uAge * 2.5);
  col += cyan * ripple * 0.32;

  float alpha = clamp(max(col.r, max(col.g, col.b)) * 1.24, 0.0, 1.0);
  fragColor = vec4(col / max(0.001, alpha), alpha);
}
