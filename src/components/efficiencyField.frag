// Plasma Tug-of-War Efficiency Field for Bears vs Opponents (5 lanes).
// Bears solar orange (#ff6e27) surges left-to-center; Opponents electric cyan
// (#24dcff) surges right-to-center, with animated plasma pulses, glowing center
// divider telemetry, and an energy flare + shockwave on hovered/focused rows.
uniform float uLeft[5];
uniform float uRight[5];
uniform vec2 uFocus;

void main() {
  vec2 px = uResolution / max(0.5, uPixel);
  float rows = 5.0;
  float yTop = 1.0 - vUv.y;
  float rowF = yTop * rows;
  int row = clamp(int(floor(rowF)), 0, 4);
  float localY = fract(rowF);
  float rowH = px.y / rows;
  float dy = abs(localY - 0.5);
  float dyPx = dy * rowH;

  float lv = clamp(uLeft[row], 0.0, 1.0);
  float rv = clamp(uRight[row], 0.0, 1.0);
  float rf = float(row);

  float hasFocus = clamp(uFocus.y, 0.0, 1.0);
  float isFocus = hasFocus * (1.0 - step(0.5, abs(rf - uFocus.x)));
  float rowBoost = mix(1.0, mix(0.68, 1.36, isFocus), hasFocus);

  // Subtle dark telemetry grid and lane separator hairlines.
  float edgePx = min(localY, 1.0 - localY) * rowH;
  float laneSep = exp(-edgePx * 1.35) * step(0.015, yTop) * step(yTop, 0.985);
  float ruler = (1.0 - smoothstep(0.0, 0.032, abs(fract(vUv.x * 20.0) - 0.5))) * exp(-dyPx * 0.14);
  vec3 col = vec3(0.09, 0.24, 0.44) * (laneSep * 0.16 + ruler * 0.055);

  // Bears solar orange plasma stream surging from left (0.0) toward center (0.5).
  float reachL = 0.485 * lv;
  float hasL = step(0.004, lv);
  float maskL = (1.0 - smoothstep(reachL - 0.014, reachL + 0.010, vUv.x)) * hasL;
  float progL = clamp(vUv.x / max(0.035, reachL), 0.0, 1.0);
  float waveL1 = 0.5 + 0.5 * sin(vUv.x * 38.0 - uTime * 4.4 + rf * 1.45);
  float waveL2 = 0.5 + 0.5 * sin(vUv.x * 74.0 - uTime * 6.8 - dy * 7.5 + rf * 2.3);
  float pulseL = pow(waveL1, 3.0) * 0.65 + pow(waveL2, 5.0) * 0.42;
  float coreL = exp(-dyPx * 0.30);
  float auraL = exp(-dyPx * 0.095);
  float tipDistL = length(vec2((vUv.x - reachL) * px.x, dyPx * 1.35));
  float tipL = exp(-tipDistL * 0.085) * hasL;

  vec3 bearsCore = vec3(1.0, 0.431, 0.153);   // #ff6e27 solar orange
  vec3 bearsHot  = vec3(1.0, 0.78, 0.42);     // solar gold filament
  vec3 bearsHue = mix(bearsCore, bearsHot, 0.25 + 0.55 * progL * coreL);

  float bodyL = maskL * ((0.30 + 0.34 * progL) * auraL + (0.42 + 0.46 * pulseL) * coreL);
  col += bearsHue * bodyL * rowBoost;
  col += bearsHot * tipL * (0.68 + 0.25 * waveL1) * rowBoost;

  // Opponents electric cyan plasma stream surging from right (1.0) toward center (0.5).
  float rx = 1.0 - vUv.x;
  float reachR = 0.485 * rv;
  float hasR = step(0.004, rv);
  float maskR = (1.0 - smoothstep(reachR - 0.014, reachR + 0.010, rx)) * hasR;
  float progR = clamp(rx / max(0.035, reachR), 0.0, 1.0);
  float waveR1 = 0.5 + 0.5 * sin(rx * 38.0 - uTime * 4.4 + rf * 1.85 + 1.2);
  float waveR2 = 0.5 + 0.5 * sin(rx * 74.0 - uTime * 6.8 - dy * 7.5 + rf * 2.9);
  float pulseR = pow(waveR1, 3.0) * 0.65 + pow(waveR2, 5.0) * 0.42;
  float coreR = exp(-dyPx * 0.30);
  float auraR = exp(-dyPx * 0.095);
  float tipDistR = length(vec2((rx - reachR) * px.x, dyPx * 1.35));
  float tipR = exp(-tipDistR * 0.085) * hasR;

  vec3 oppDeep = vec3(0.08, 0.48, 1.0);
  vec3 oppCyan = vec3(0.141, 0.863, 1.0);     // #24dcff electric cyan
  vec3 oppHot  = vec3(0.76, 0.98, 1.0);
  vec3 oppHue = mix(oppDeep, oppCyan, 0.35 + 0.65 * progR);
  oppHue = mix(oppHue, oppHot, 0.35 * coreR * progR);

  float bodyR = maskR * ((0.30 + 0.34 * progR) * auraR + (0.42 + 0.46 * pulseR) * coreR);
  col += oppHue * bodyR * rowBoost;
  col += oppHot * tipR * (0.64 + 0.25 * waveR1) * rowBoost;

  // Ambient opposing energy haze inside each row so empty lanes stay legible.
  float sideGlowL = exp(-vUv.x * 5.5) * exp(-dy * 4.5) * 0.08 * hasL;
  float sideGlowR = exp(-rx * 5.5) * exp(-dy * 4.5) * 0.08 * hasR;
  col += bearsCore * sideGlowL + oppCyan * sideGlowR;

  // Glowing vertical center divider telemetry line + per-row nexus beacon.
  float centerPx = abs(vUv.x - 0.5) * px.x;
  float scan = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 2.8);
  float centerLine = exp(-centerPx * 0.85) * (0.36 + 0.16 * scan) + exp(-centerPx * 0.12) * 0.11;
  vec3 leaderHue = lv > rv + 0.02 ? bearsCore : (rv > lv + 0.02 ? oppCyan : vec3(0.70, 0.90, 1.0));
  float nodeDist = length(vec2(centerPx, dyPx));
  float node = exp(-nodeDist * 0.17) * (0.24 + 0.48 * isFocus);
  col += vec3(0.45, 0.82, 1.0) * centerLine;
  col += mix(leaderHue, vec3(0.95, 0.98, 1.0), 0.35) * node;

  // Bright energy flare + outward shockwave on hovered/focused row.
  float shockPx = abs(vUv.x - 0.5) * px.x;
  float shockWave = isFocus * exp(-abs(shockPx - uAge * 360.0) * 0.042 - uAge * 2.6) * exp(-dy * 3.2);
  float flareBand = isFocus * (0.11 + 0.20 * exp(-dy * 4.2));
  vec3 flareHue = mix(bearsHot, oppCyan, smoothstep(0.32, 0.68, vUv.x));
  col += flareHue * (flareBand + shockWave * 0.72);

  float alpha = clamp(max(col.r, max(col.g, col.b)) * 1.32, 0.0, 1.0);
  fragColor = vec4(min(vec3(1.0), col / max(0.001, alpha)), alpha);
}
