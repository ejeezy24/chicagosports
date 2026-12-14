import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { loadFootballWeeks } from '../src/nflWeekly.js'
import results from '../src/resultsSnapshot.json' with { type: 'json' }

const folder = new URL('../public/data/players/', import.meta.url)
await mkdir(folder, { recursive: true })
for (const season of Object.keys(results.seasons.bears)) {
  const stats = await loadFootballWeeks('CHI', season)
  assert.ok(stats.through && stats.players.some(p => p.attempts > 0))
  console.log(season, stats.players.length, 'players through week', stats.through)
  await writeFile(new URL('bears-' + season + '.json', folder), JSON.stringify({ ...stats, saved: new Date().toISOString() }) + '\n')
}
