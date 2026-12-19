// Both clubs share the same integer thresholds. Keep a bounded sample count
// for the GPU, even with unusually wide score ranges. Cursor reads are exact.
export function marginCurves(samples) {
  const margins = samples.map(games => games.map(game => game.ourScore - game.theirScore).sort((a, b) => a - b))
  const min = Math.min(-1, ...margins.map(values => values[0]))
  const max = Math.max(2, ...margins.map(values => values.at(-1) + 1))
  const steps = Math.min(95, max - min)
  const curves = margins.map(values => {
    const n = values.length
    const mean = values.reduce((total, v) => total + v, 0) / n
    const median = (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2
    const deviation = Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / n)
    const count = threshold => values.filter(value => value >= threshold).length
    // A change can only occur at the first threshold above an observed margin.
    const points = new Set([min, max])
    for (const value of values) {
      points.add(value)
      points.add(value + 1)
    }
    const path = [...points].sort((a, b) => a - b).map(v =>
      (v - min) / (max - min) * 100 + ',' + (1 - count(v) / n) * 100).join(' ')
    const heights = Float32Array.from({ length: steps + 1 }, (_, i) =>
      count(min + Math.round(i / steps * (max - min))) / n)
    return { median, deviation, count, n, heights, path }
  })
  return { min, max, steps, curves }
}
