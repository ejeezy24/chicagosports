export const lanes = { l: 'Left', m: 'Middle', r: 'Right' }
export const results = { C: 'Complete', I: 'Incomplete', TD: 'Touchdown', INT: 'Intercepted' }
const levels = [
  [20, Infinity, '20+'], [10, 20, '10–19'], [0, 10, '0–9'], [-Infinity, 0, '< 0'],
]

export function zoneTotals(throws) {
  return levels.flatMap(([min, max, label]) => Object.keys(lanes).map(side => {
    const passes = throws.filter(([lane, depth]) => lane === side && depth >= min && depth < max)
    const attempts = passes.length
    const caught = passes.filter(t => t[2] === 'C' || t[2] === 'TD').length
    const epa = attempts ? passes.reduce((sum, t) => sum + t[7], 0) / attempts : null
    return { side, label, attempts, caught, epa }
  }))
}

// The play file reports lateral thirds, never an exact x coordinate. Within
// each third, maximize space between marks without moving their air depth.
export function layoutThrows(throws) {
  const depths = throws.map(t => t[1])
  const top = Math.max(30, Math.ceil(Math.max(...depths) / 10) * 10)
  const bottom = Math.min(-10, Math.floor(Math.min(...depths) / 10) * 10)
  const y = depth => 100 * (top - depth) / (top - bottom)
  const marks = []
  for (const [lane, depth] of throws) {
    const column = Object.keys(lanes).indexOf(lane)
    const prev = marks.filter(p => p.lane === lane)
    let best = -1
    let x
    for (let n = 0; n <= 24; n++) {
      const test = 100 * (column + .09 + .82 * n / 24) / 3
      const gap = Math.min(50, ...prev.map(p => Math.hypot((test - p.x) * 1.6, p.y - y(depth))))
      const score = gap - Math.abs(n - 12) * .15
      if (score > best) {
        x = test
        best = score
      }
    }
    marks.push({ x, y: y(depth), lane })
  }
  const lines = Array.from({ length: 1 + (top - bottom) / 10 }, (_, i) => top - i * 10)
  return { lines, marks, y }
}
