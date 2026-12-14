import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatDate } from '../format.js'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import '../quarter-matrix.css'

// Address each quarter separately. Contours stay inside the game they describe
// so a big scoring swing never changes the color of a neighboring tie.
const fragment = `
uniform float uBins[100];
uniform vec2 uGrid;
uniform vec2 uFocus;
uniform float uSelected;

void main() {
  vec2 grid = vec2(vUv.x, 1. - vUv.y) * uGrid;
  vec2 cell = floor(grid);
  int bin = int(cell.y * uGrid.x + cell.x);
  float margin = uBins[bin];
  if (margin < -900.) { fragColor = vec4(0.); return; }

  vec2 size = uResolution / uGrid;
  vec2 uv = fract(grid);
  float unit = min(size.x, size.y);
  // A rounded, antialiased tile with a dark gutter.
  vec2 d = abs(uv - .5) * size - (size * .5 - .20 * unit);
  float edge = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - .14 * unit;
  float mask = 1. - smoothstep(-.75, .75, edge);

  // Brighter cells mean a bigger margin. The contour source switches sides
  // with the scoring advantage, and ties have no source at all.
  float strength = sqrt(min(1., abs(margin) / 21.));
  vec3 tint = margin > 0. ? vec3(1.,.365,.065) : vec3(.13,.555,1.);
  vec3 light = margin > 0. ? vec3(1.,.775,.36) : vec3(.31,.90,1.);
  vec2 offset = vec2(margin > 0. ? uv.x : 1. - uv.x, uv.y);
  float field = length(offset * vec2(.74,1.) - vec2(.02,-.13));
  float focus = 1. - step(.5, length(cell - uFocus));
  float selected = 1. - step(.5, abs(cell.x - uSelected));
  float trace = field * (2.5 + 2. * strength) - focus * uTime * .42;
  float contour = 1. - smoothstep(.01,.11,abs(fract(trace) - .5));
  float glow = exp(-2.5 * field) * strength;
  float rim = exp(-abs(edge) * 19. / unit);
  float sweep = 1. - smoothstep(0.,.12,abs(vUv.x + .16 * vUv.y + .2 - 1.3 * uTime));
  vec3 base = vec3(.094,.166,.26);
  vec3 color = mix(base, tint, min(.86, .13 + strength * .56 + .32 * glow));
  color += light * (glow * (.5 + .6 * contour) + rim * (.13 + .14 * strength));
  if (margin == 0.) color = base + vec3(.025 + rim * .055);
  color += vec3(.11,.16,.2) * (focus * .3 + selected * .18 + sweep * .55);
  color += rim * (focus * .68 + selected * .25);
  color *= .74 + .26 * smoothstep(.10,.43,length((uv - .5) * vec2(.75,1.)));
  fragColor = vec4(color, mask);
}
`

const periodName = index => index === 4 ? 'OT' : 'Q' + (index + 1)
const signed = value => value > 0 ? '+' + value : String(value).replace('-', '−')
const weekName = game => game.week ? 'Week ' + game.week : formatDate(game.date)

function quarters(rows) {
  const periods = Math.max(...rows.map(row => row.bears.quarters.length))
  const bins = new Float32Array(100).fill(-999)
  const cells = []
  rows.forEach(({ game, bears, opponents }, x) => {
    bears.quarters.forEach((ours, y) => {
      const theirs = opponents.quarters[y]
      if (ours == null || theirs == null) return
      const margin = ours - theirs
      const index = y * rows.length + x
      bins[index] = margin
      cells[index] = { x, y, game, ours, theirs, margin, index }
    })
  })
  return { periods, bins, cells }
}

export function QuarterMatrix({ rows, sample, onSelect }) {
  const [cursor, setCursor] = useState(null)
  const scroller = useRef(null)
  const { periods, bins, cells } = quarters(rows)
  const count = rows.length
  const selected = rows.findIndex(({ game }) => String(game.id) === sample.id)
  const current = selected >= 0 ? selected : count - 1
  // A fresh menu selection invalidates any earlier hover, even if the user
  // returns to that same game. Keep the WebGL context mounted throughout.
  const preview = cursor?.sample === sample ? cells[cursor.index] : null
  const active = preview ?? cells[(sample.quarter ?? 3) * count + current] ?? cells[current]
  const labels = Array.from({ length: periods }, (_, i) => periodName(i))
  const scrollToWeek = useCallback(column => {
    const element = scroller.current
    const width = element.scrollWidth / count
    const start = column * width
    if (start < element.scrollLeft || start + width > element.scrollLeft + element.clientWidth) {
      element.scrollLeft = start + (width - element.clientWidth) / 2
    }
  }, [count])
  useEffect(() => { scrollToWeek(current) }, [current, sample, scrollToWeek])
  const revealActive = useEffectEvent(() => scrollToWeek(active.x))
  useEffect(() => {
    const element = scroller.current
    let width = element.clientWidth
    const watch = new ResizeObserver(() => {
      if (width === element.clientWidth) return
      width = element.clientWidth
      revealActive()
    })
    watch.observe(element)
    return () => watch.disconnect()
  }, [])

  function navigate(event, cell) {
    const { x, y } = cell
    const target = {
      ArrowLeft: [x - 1, y], ArrowRight: [x + 1, y],
      ArrowUp: [x, y - 1], ArrowDown: [x, y + 1],
      Home: [0, y], End: [count - 1, y],
    }[event.key]
    if (!target) return
    event.preventDefault()
    const [col, row] = target
    if (col < 0 || col >= count || row < 0 || row >= periods) return
    // Overtime is sparse. Fall back to the last regulation quarter when
    // crossing from overtime to a game that ended in regulation.
    const dest = cells[row * count + col] ?? (x !== col ? cells[3 * count + col] : null)
    if (dest) scroller.current.querySelector(`[data-index="${dest.index}"]`)?.focus()
  }

  function step(direction) {
    const col = active.x + direction
    setCursor({ sample, index: (cells[active.y * count + col] ?? cells[3 * count + col]).index })
    scrollToWeek(col)
  }

  const opponent = active.game.opponent
  const uniforms = { uBins: bins, uGrid: [count, periods], uFocus: [active.x, active.y], uSelected: selected }
  return <section className="quarter-matrix" aria-label="Scoring margins by quarter"
    style={{ '--weeks': count, '--periods': periods }}>
    <div className="quarter-title">
      <h4>Scoring margins by quarter</h4>
      <div className="quarter-key">
        <span>Bears won quarter</span><span>Tied</span><span>Opponent won quarter</span>
      </div>
    </div>
    <div className="quarter-board">
      <div className="quarter-axis" aria-hidden="true">
        {labels.map(label => <b key={label}>{label}</b>)}
      </div>
      <div className="quarter-scroll" ref={scroller}>
        <div className="quarter-table">
          <div className="quarter-headings" aria-hidden="true">
            {rows.map(({ game }, x) => <span key={game.id} data-marked={selected === x}>
              <b>{game.opponent.abbr}</b>{game.week ? 'W' + game.week : formatDate(game.date)}
            </span>)}
          </div>
          <div className="quarter-cells">
            {count * periods <= bins.length && <ShaderCanvas className="quarter-gl" fragment={fragment} uniforms={uniforms} />}
            {cells.map(cell => {
              const { x, y, game, ours, theirs, margin, index } = cell
              const marked = selected === x
              return <button key={game.id + '-' + y}
                className="quarter-cell" data-index={index} data-marked={marked}
                data-side={margin > 0 ? 'chi' : margin < 0 ? 'opp' : 'even'}
                style={{ gridColumn: x + 1, gridRow: y + 1, '--tone': 25 + Math.min(1, Math.abs(margin) / 21) * 54 + '%' }}
                aria-label={`${weekName(game)} ${labels[y]}, Bears ${ours}, ${game.opponent.name} ${theirs}, margin ${signed(margin)}`}
                tabIndex={index === active.index ? 0 : -1} aria-current={marked}
                onPointerEnter={() => setCursor({ sample, index })} onFocus={() => setCursor({ sample, index })}
                onClick={() => onSelect({ id: String(game.id), quarter: y })}
                onKeyDown={event => navigate(event, cell)}
              >{signed(margin)}</button>
            })}
          </div>
        </div>
      </div>
    </div>
    <div className="quarter-inspect">
      <button type="button" aria-label="Previous game in quarter chart" disabled={active.x === 0} onClick={() => step(-1)}><ChevronLeft size={17} /></button>
      <div>
        <span>{weekName(active.game)} · {labels[active.y]}</span>
        <strong>Bears {active.ours}–{active.theirs} {opponent.name}</strong>
      </div>
      <button type="button" aria-label="Next game in quarter chart" disabled={active.x === count - 1} onClick={() => step(1)}><ChevronRight size={17} /></button>
      <span>{selected < 0 ? 'Select a game to update the stats above.' :
        <button className="analytics-link" onClick={() => onSelect({ id: '' })}>Show season totals</button>}</span>
    </div>
  </section>
}
