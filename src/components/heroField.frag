uniform vec3 uPrimary;
uniform vec3 uSecondary;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);
  float t = uTime * 0.42;

  // Sweeping stadium aurora ribbons across the upper skyline.
  float w1 = sin(uv.x * 5.2 - t * 1.15 + cos(uv.y * 3.1 + t * 0.6) * 0.8);
  float w2 = cos(uv.x * 8.4 + t * 0.85 - uv.y * 4.2);
  float ribbon1 = exp(-abs(uv.y - (0.62 + 0.14 * w1)) * 7.5);
  float ribbon2 = exp(-abs(uv.y - (0.36 + 0.11 * w2)) * 9.0);

  // Subtle futuristic stadium floodlight beams sweeping diagonally from top corners.
  float beamL = exp(-pow(abs((uv.x - 0.14) * 1.45 - (1.0 - uv.y) * 0.52 + 0.04 * sin(t)), 1.6) * 11.0);
  float beamR = exp(-pow(abs((uv.x - 0.86) * 1.55 + (1.0 - uv.y) * 0.48 - 0.04 * cos(t * 0.8)), 1.6) * 13.0);

  // Receding perspective telemetry grid hugging the lower horizon.
  float horizonMask = smoothstep(0.58, 0.0, uv.y);
  float depth = 1.0 / (uv.y + 0.14);
  vec2 gridUv = vec2((uv.x - 0.5) * depth * 1.85, depth * 0.52 - t * 0.65);
  vec2 g = abs(fract(gridUv - 0.5) - 0.5) / max(fwidth(gridUv), vec2(0.002));
  float gridLine = (1.0 - min(min(g.x, g.y), 1.0)) * horizonMask * 0.55;

  // Fine holographic scanline sweep traveling left-to-right.
  float scanPos = fract(uTime * 0.075);
  float scan = exp(-abs(uv.x - scanPos) * 26.0) * (0.28 + 0.35 * horizonMask);

  // Crisp micro-sparkle telemetry nodes along grid intersections.
  vec2 cell = floor(gridUv);
  float nodeRand = hash(cell);
  vec2 f = fract(gridUv) - 0.5;
  float node = step(0.84, nodeRand) * exp(-dot(f, f) * 42.0) * horizonMask * (0.55 + 0.45 * sin(t * 3.0 + nodeRand * 18.0));

  vec3 cyan = vec3(0.08, 0.86, 1.0);
  vec3 tintA = mix(uPrimary, cyan, 0.42);
  vec3 tintB = mix(uSecondary, vec3(0.45, 0.58, 1.0), 0.32);

  vec3 col = vec3(0.0);
  col += tintA * (ribbon1 * 0.32 + beamL * 0.19 + gridLine * 0.55);
  col += tintB * (ribbon2 * 0.28 + beamR * 0.16);
  col += mix(tintA, vec3(0.82, 0.96, 1.0), 0.55) * (scan * 0.42 + node * 0.72);

  // Keep left side clean for typography legibility, let right & bottom glow shine.
  float edgeGlow = exp(-uv.y * 14.0) * 0.35;
  col += mix(tintA, tintB, uv.x) * edgeGlow;

  // Faint CRT-inspired telemetry hairline scanlines.
  float microScan = 0.94 + 0.06 * sin(gl_FragCoord.y * 1.5);
  col *= microScan;

  float alpha = clamp(max(col.r, max(col.g, col.b)) * 0.88, 0.0, 0.72);
  fragColor = vec4(col / max(0.001, alpha), alpha);
}
