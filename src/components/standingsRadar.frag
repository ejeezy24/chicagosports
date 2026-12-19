// Holographic Telemetry Radar for Standings Head-to-Head Comparison (3 to 6 axes).
// Renders concentric glowing radar rings, rotating telemetry sweep arm, axis spokes,
// dual luminous energy polygons (Chicago electric cyan vs Rival coral-orange),
// pulsing vertices, and an expanding shockwave ripple whenever uFocus changes.
uniform float uOwn[6];
uniform float uRival[6];
uniform float uCount;
uniform vec2 uFocus;

const float TAU = 6.28318530718;

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(0.00001, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}

float polyRadius(float vals[6], int count, float ang) {
  float sector = TAU / float(count);
  int i = clamp(int(floor(ang / sector)), 0, 5);
  int j = (i + 1) >= count ? 0 : (i + 1);
  float rA = clamp(vals[i], 0.05, 1.0);
  float rB = clamp(vals[j], 0.05, 1.0);
  float t = ang - float(i) * sector;
  float denom = max(0.0001, rA * sin(t) + rB * sin(sector - t));
  return (rA * rB * sin(sector)) / denom;
}

void main() {
  vec2 px = uResolution / max(0.5, uPixel);
  float radiusPx = max(1.0, min(px.x, px.y) * 0.37);
  vec2 p = ((vUv - 0.5) * px) / radiusPx;
  float pxUnit = 1.0 / radiusPx;

  int count = clamp(int(floor(uCount + 0.5)), 3, 6);
  float sector = TAU / float(count);
  float r = length(p);
  float ang = mod(atan(p.x, p.y), TAU);
  float focusAxis = uFocus.y;

  // Ambient holographic backdrop vignette + subtle polar scan grid.
  vec3 cyan = vec3(0.141, 0.863, 1.0);     // #24dcff Chicago electric cyan
  vec3 cyanCore = vec3(0.74, 0.98, 1.0);
  vec3 coral = vec3(1.0, 0.39, 0.22);      // #ff6438 Rival hot coral-orange
  vec3 coralCore = vec3(1.0, 0.80, 0.58);

  vec3 col = vec3(0.03, 0.11, 0.24) * exp(-r * 1.45) * 0.45;

  // Concentric glowing radar rings (25%, 50%, 75%, 100%).
  float ringDist = min(
    min(abs(r - 0.25), abs(r - 0.50)),
    min(abs(r - 0.75), abs(r - 1.00))
  );
  float ringLine = exp(-ringDist / (pxUnit * 1.15));
  float outerRing = exp(-abs(r - 1.0) / (pxUnit * 1.8));
  float outerGlow = exp(-abs(r - 1.0) * 14.0) * 0.22;
  // Fine degree tick marks along the outer telemetry bezel.
  float ticks = (1.0 - smoothstep(0.0, 0.09, abs(fract(ang * 36.0 / TAU) - 0.5)))
    * smoothstep(0.955, 0.99, r) * smoothstep(1.045, 1.01, r);

  col += vec3(0.24, 0.64, 0.96) * (ringLine * 0.28 + outerRing * 0.36 + outerGlow + ticks * 0.22);

  // Rotating futuristic telemetry sweep arm + decaying phosphor wake.
  float sweepAng = mod(uTime * 0.92, TAU);
  float behind = mod(sweepAng - ang, TAU);
  float inDisc = smoothstep(1.04, 0.98, r);
  float sweepWake = exp(-behind * 2.5) * inDisc * (0.06 + 0.16 * r);
  float sweepBeam = exp(-behind * 34.0) * inDisc * smoothstep(0.03, 0.12, r);
  col += cyan * (sweepWake + sweepBeam * 0.52);

  // Axis spokes, polygon edge SDFs, and pulsing vertex flares.
  float ownEdge = 10.0;
  float rivalEdge = 10.0;
  float ownVertGlow = 0.0;
  float rivalVertGlow = 0.0;
  float spokeGlow = 0.0;
  float activeSpokeGlow = 0.0;

  for (int i = 0; i < 6; i++) {
    if (i >= count) break;
    int j = (i + 1) >= count ? 0 : (i + 1);
    float a0 = float(i) * sector;
    float a1 = float(j) * sector;
    vec2 dir0 = vec2(sin(a0), cos(a0));
    vec2 dir1 = vec2(sin(a1), cos(a1));

    // Axis spoke from center to outer ring.
    float dSpoke = sdSegment(p, vec2(0.0), dir0);
    float isFocusAxis = step(-0.5, focusAxis) * (1.0 - step(0.5, abs(float(i) - focusAxis)));
    float spokeLine = exp(-dSpoke / (pxUnit * 1.1));
    spokeGlow = max(spokeGlow, spokeLine * 0.26);
    activeSpokeGlow = max(activeSpokeGlow, isFocusAxis * (exp(-dSpoke / (pxUnit * 2.2)) * 0.72 + exp(-dSpoke * 9.0) * 0.24));

    vec2 ownA = dir0 * clamp(uOwn[i], 0.05, 1.0);
    vec2 ownB = dir1 * clamp(uOwn[j], 0.05, 1.0);
    ownEdge = min(ownEdge, sdSegment(p, ownA, ownB));

    vec2 rivA = dir0 * clamp(uRival[i], 0.05, 1.0);
    vec2 rivB = dir1 * clamp(uRival[j], 0.05, 1.0);
    rivalEdge = min(rivalEdge, sdSegment(p, rivA, rivB));

    // Vertex radar ping when sweep passes this axis + gentle pulse.
    float vertBehind = mod(sweepAng - a0, TAU);
    float sweepPing = exp(-vertBehind * 3.8);
    float pulse = 0.78 + 0.22 * sin(uTime * 3.2 + float(i) * 1.25);
    float boost = 1.0 + 0.55 * sweepPing + 0.65 * isFocusAxis;

    float dOwnV = length(p - ownA);
    ownVertGlow += (exp(-dOwnV / (pxUnit * 3.8)) * 0.95 + exp(-dOwnV / (pxUnit * 10.5)) * 0.42) * pulse * boost;

    float dRivV = length(p - rivA);
    rivalVertGlow += (exp(-dRivV / (pxUnit * 3.8)) * 0.90 + exp(-dRivV / (pxUnit * 10.5)) * 0.38) * pulse * boost;
  }

  col += vec3(0.32, 0.70, 1.0) * spokeGlow;
  col += cyanCore * activeSpokeGlow;

  // Dual luminous filled energy polygons (exact polar ray boundary).
  float rOwn = polyRadius(uOwn, count, ang);
  float rRiv = polyRadius(uRival, count, ang);
  float fillOwn = 1.0 - smoothstep(-pxUnit * 1.2, pxUnit * 1.2, r - rOwn);
  float fillRiv = 1.0 - smoothstep(-pxUnit * 1.2, pxUnit * 1.2, r - rRiv);

  float scanOwn = 0.5 + 0.5 * sin(r * 26.0 - uTime * 2.6);
  float scanRiv = 0.5 + 0.5 * sin(r * 26.0 - uTime * 2.1 + 1.5);
  float gradOwn = 0.24 + 0.56 * clamp(r / max(0.08, rOwn), 0.0, 1.0);
  float gradRiv = 0.24 + 0.56 * clamp(r / max(0.08, rRiv), 0.0, 1.0);

  // Rival coral-orange polygon fill + luminous outline.
  col += coral * fillRiv * (0.24 * gradRiv + 0.08 * scanRiv);
  col += coral * exp(-rivalEdge / (pxUnit * 7.5)) * 0.34;
  col += mix(coral, coralCore, 0.62) * exp(-rivalEdge / (pxUnit * 1.65)) * 0.92;

  // Chicago electric cyan polygon fill + luminous outline.
  col += cyan * fillOwn * (0.28 * gradOwn + 0.09 * scanOwn);
  col += cyan * exp(-ownEdge / (pxUnit * 8.0)) * 0.38;
  col += mix(cyan, cyanCore, 0.65) * exp(-ownEdge / (pxUnit * 1.75)) * 0.98;

  // Pulsing polygon vertices.
  col += mix(coral, coralCore, 0.55) * rivalVertGlow;
  col += mix(cyan, cyanCore, 0.55) * ownVertGlow;

  // Expanding holographic shockwave ripple whenever uFocus changes (rival switch / axis focus).
  float waveR = uAge * 1.85;
  float shock1 = exp(-abs(r - waveR) * 14.5) * exp(-uAge * 2.4) * smoothstep(1.22, 0.96, r);
  float shock2 = exp(-abs(r - max(0.0, waveR - 0.16)) * 18.0) * exp(-uAge * 3.0) * smoothstep(1.16, 0.92, r);
  col += cyanCore * shock1 * 0.72 + coralCore * shock2 * 0.36;

  // Crisp center reticle origin dot.
  float originDot = exp(-r / (pxUnit * 2.4));
  col += cyanCore * originDot * 0.65;

  float alpha = clamp(max(col.r, max(col.g, col.b)) * 1.32, 0.0, 1.0);
  fragColor = vec4(min(vec3(1.0), col / max(0.001, alpha)), alpha);
}
