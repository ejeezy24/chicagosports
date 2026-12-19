import { dayKey } from './fan.js'

// A schedule correction must never attach a replay to a different game.
export function matchImpact(games, archive) {
  return games.filter(g => {
    const match = archive?.games[g.week]
    return match && g.completed && g.opponent.abbr === match.opponent && dayKey(g.date) === match.date &&
      Number(g.ourScore) === match.scored && Number(g.theirScore) === match.allowed
  })
}

export function decodePlays(rows) {
  return rows.map(([quarter, clock, bears, down, distance, type, description, yards, before, after, scored, allowed, epa, over, toGoal, drive], index) =>
    ({ quarter, clock, bears: !!bears, down, distance, type, description, yards, before, after, scored, allowed, epa, over, toGoal, drive, index, swing: after - before }))
}

export const situations = {
  'All downs': () => true,
  'Early downs': p => p.down === 1 || p.down === 2,
  '3rd & 4th': p => p.down === 3 || p.down === 4,
  'Red zone': p => p.toGoal != null && p.toGoal <= 20,
}

function mean(plays, value) {
  return plays.length ? plays.reduce((sum, p) => sum + Number(value(p)), 0) / plays.length : null
}

export function impactStats(plays, bears, situation) {
  const snaps = plays.filter(p => p.bears === bears && p.type && situations[situation](p))
  return {
    count: snaps.length,
    epa: mean(snaps, p => p.epa),
    success: mean(snaps, p => p.epa > 0),
    explosive: mean(snaps, p => p.yards >= (p.type === 'P' ? 20 : 10)),
    proe: mean(snaps.filter(p => p.over != null), p => p.over),
  }
}

// Keep the original play index so switching charts never has to match a clock
// (multiple snaps can share the same timestamp).
export function driveSeries(plays, results) {
  const drives = new Map()
  for (const play of plays) {
    if (!play.type || !results?.[play.drive]) continue
    const id = play.drive
    if (!drives.has(id)) drives.set(id, {
      id, bears: play.bears, result: results[id], snaps: [], yards: 0, epa: 0, successes: 0,
    })
    const d = drives.get(id)
    d.snaps.push(play)
    d.yards += play.yards
    d.epa += play.epa
    if (play.epa > 0) d.successes++
  }
  return [...drives.values()]
}

export function bestDrive(drives) {
  return drives.reduce((best, drive) => !best || drive.epa > best.epa ? drive : best, null)
}
