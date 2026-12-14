import { memo, useId, useMemo, useState } from 'react'
import { lanes, zoneTotals } from '../passingStats.js'
import { ChartSurface } from './AnalyticsCharts.jsx'
import { ShaderCanvas } from './ShaderCanvas.jsx'

// A single scale feeds the legend, WebGL and SVG color transfer. Unit radii
// end exactly at the adjacent bin centers, so a zero count stays dark there.
const colors = [
  [8, 24, 52], [20, 65, 134], [12, 118, 192], [6, 172, 194], [45, 209, 183],
  [177, 231, 142], [255, 196, 75], [255, 113, 38], [242, 55, 41],
]
const gradient = 'linear-gradient(90deg,' + colors.map(rgb => 'rgb(' + rgb.join(',') + ')').join(',') + ')'
const fragment = `
  uniform float uBins[12];
  uniform vec2 uFocus;
  uniform float uPeak;

  const vec3 ramp[9] = vec3[9](
    ${colors.map(rgb => 'vec3(' + rgb.join(',') + ')/255.0').join(',')}
  );

  void main() {
    // Play-by-play provides categorical thirds and four depth bands.
    // Evaluate in bin coordinates, reversing WebGL's bottom-up y axis.
    vec2 p = vec2(vUv.x * 3.0, (1.0 - vUv.y) * 4.0);
    float count = 0.0;
    for (int i = 0; i < 12; ++i) {
      vec2 d = p - vec2(float(i % 3), float(i / 3)) - 0.5;
      float w = max(0.0, 1.0 - dot(d, d));
      count += uBins[i] * w * w * sqrt(w);
    }
    float intensity = clamp(count / uPeak, 0.0, 1.0);
    float t = intensity * 8.0;
    int segment = min(7, int(t));
    vec3 rgb = mix(ramp[segment], ramp[segment + 1], t - float(segment));

    // Constant-width contours. Only the reflected light moves, leaving
    // the count field and its boundaries unchanged throughout the animation.
    float bands = intensity * 12.0;
    float edge = abs(fract(bands + 0.5) - 0.5);
    float aa = max(fwidth(bands), 0.002);
    float contour = (1.0 - smoothstep(aa * 0.15, aa * 1.05, edge)) * smoothstep(0.1, 0.9, bands);
    float glow = 0.5 + 0.5 * sin(0.96 * uTime + p.x * 2.9 + p.y * 1.9);
    rgb = mix(rgb, vec3(0.93, 0.99, 1.0), contour * (0.16 + 0.23 * glow));

    vec2 focus = (vUv - uFocus) * uResolution;
    float radius = length(focus) / min(uResolution.x / 3.0, uResolution.y / 4.0);
    float pulse = fract(uTime * 0.43);
    float ring = abs(radius - 0.26 - pulse * 0.36);
    rgb += vec3(0.2, 0.28, 0.3) * (1.0 - smoothstep(0.0, 0.028, ring)) * sin(3.14159 * pulse);
    fragColor = vec4(rgb, 1.0);
  }
`

// Add the same radial kernels in sRGB, then color the scalar field once.
// The fallback remains visible during startup and after a lost GL context.
const DensityBackdrop = memo(function DensityBackdrop({ bins, peak }) {
  const id = useId()
  return <svg className="density-backdrop" aria-hidden="true" viewBox="0 0 3 4" preserveAspectRatio="none">
    <defs>
      <radialGradient id={id + '-kernel'}>
        {Array.from({ length: 17 }, (_, i) => <stop key={i} offset={i / 16} stopColor="white"
          stopOpacity={(1 - (i / 16) ** 2) ** 2.5} />)}
      </radialGradient>
      <filter id={id + '-color'} colorInterpolationFilters="sRGB">
        <feComponentTransfer>
          <feFuncR type="table" tableValues={colors.map(rgb => rgb[0] / 255).join(' ')} />
          <feFuncG type="table" tableValues={colors.map(rgb => rgb[1] / 255).join(' ')} />
          <feFuncB type="table" tableValues={colors.map(rgb => rgb[2] / 255).join(' ')} />
        </feComponentTransfer>
      </filter>
    </defs>
    <g filter={'url(#' + id + '-color)'}>
      <rect width="3" height="4" fill="black" />
      {Array.from(bins, (count, i) => count > 0 && <circle key={i} r="1" cx={i % 3 + .5} cy={Math.floor(i / 3) + .5}
        style={{ mixBlendMode: 'plus-lighter' }} opacity={count / peak} fill={'url(#' + id + '-kernel)'} />)}
    </g>
  </svg>
})

const depth = zone => zone.label === '< 0' ? 'Behind the line' : zone.label + ' air yards'
const attempts = n => n + (n === 1 ? ' throw' : ' throws')

function navigate(event, index) {
  const moves = {
    ArrowLeft: index % 3 ? index - 1 : index,
    ArrowRight: index % 3 < 2 ? index + 1 : index,
    ArrowUp: index >= 3 ? index - 3 : index,
    ArrowDown: index < 9 ? index + 3 : index,
    Home: 0, End: 11,
  }
  if (!Object.hasOwn(moves, event.key)) return
  event.preventDefault()
  event.currentTarget.parentElement.children[moves[event.key]].focus()
}

export function PassDensity({ throws, total }) {
  const zones = useMemo(() => zoneTotals(throws), [throws])
  const bins = useMemo(() => Float32Array.from(zones, z => z.attempts), [zones])
  const peak = Math.max(1, ...bins)
  const [active, setActive] = useState(() => Math.max(0, bins.indexOf(peak)))
  const current = zones[active]
  const uniforms = useMemo(() => ({
    uBins: bins, uPeak: peak,
    uFocus: [(active % 3 + .5) / 3, 1 - (Math.floor(active / 3) + .5) / 4],
  }), [bins, peak, active])
  return <>
    <div className="pass-key density-key">
      <span>Throw count</span>
      <span>0 <i style={{ background: gradient }} /> {peak}</span>
      <span>{throws.length} of {total} charted</span>
    </div>
    <ChartSurface className="density-field">
      <div className="pass-lanes" aria-hidden="true"><span>Left</span><span>Middle</span><span>Right</span></div>
      <span className="density-axis">Air yards</span>
      <div className="density-map">
        <ShaderCanvas fragment={fragment} uniforms={uniforms} className="density-gl" />
        <DensityBackdrop bins={bins} peak={peak} />
        <div className="density-grid" role="group" aria-label="Throws by lane and air yards">
          {zones.map((zone, i) => <button type="button" key={i}
            tabIndex={i === active ? 0 : -1} aria-pressed={i === active}
            aria-label={[lanes[zone.side], depth(zone), attempts(zone.attempts),
              zone.attempts ? zone.caught + ' complete' : ''].filter(Boolean).join(', ')}
            onPointerMove={e => e.pointerType !== 'touch' && setActive(i)}
            onFocus={() => setActive(i)} onClick={() => setActive(i)}
            onKeyDown={event => navigate(event, i)}>
            {i % 3 === 0 && <span aria-hidden="true">{zone.label}</span>}
            <b data-empty={!zone.attempts} style={{ '--step': i }}>{zone.attempts}</b>
          </button>)}
        </div>
      </div>
    </ChartSurface>
    <div className="throw-details density-readout">
      <div>
        <b>{lanes[current.side]} · {depth(current)}</b>
        <span>{current.attempts
          ? current.caught + '/' + current.attempts + ' complete · ' + (current.epa > 0 ? '+' : '') + current.epa.toFixed(2) + ' EPA/throw'
          : 'No throws in this zone'}</span>
      </div>
      <div><b>{throws.length ? (100 * current.attempts / throws.length).toFixed(1) + '%' : '\u2014'}</b><span>Throw share</span></div>
    </div>
    <p className="passing-note">Numbers show exact counts. Colors interpolate between zones, scaled to this passer’s busiest zone in the game.</p>
  </>
}
