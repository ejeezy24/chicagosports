// ESPN team box scores, collected by scripts/snapshot-bears.mjs. Join only
// verified finals to the selected schedule, which may be newer than this file.
import snapshot from './bearsSnapshot.json' with { type: 'json' }

export const bearsSnapshotDate = snapshot.asOf

function totals(rows, side) {
  const result = {
    thirdDown: { made: 0, attempts: 0 }, fourthDown: { made: 0, attempts: 0 },
    redZone: { made: 0, attempts: 0 }, quarters: [],
    yards: 0, plays: 0, firstDowns: 0, rushingAttempts: 0, rushingYards: 0,
    passingYards: 0, sacks: 0, sacksAllowed: 0, takeaways: 0, giveaways: 0,
  }
  for (const row of rows) {
    const offense = row[side]
    const other = side === 'bears' ? row.opponents : row.bears
    for (const key of ['thirdDown', 'fourthDown', 'redZone']) {
      result[key].made += offense[key][0]
      result[key].attempts += offense[key][1]
    }
    for (const key of ['yards', 'plays', 'firstDowns', 'rushingAttempts', 'rushingYards', 'passingYards', 'sacksAllowed', 'giveaways']) {
      result[key] += offense[key]
    }
    result.sacks += other.sacksAllowed
    result.takeaways += other.giveaways
    offense.quarters.forEach((points, i) => { result.quarters[i] = (result.quarters[i] ?? 0) + points })
  }
  // Weight by plays, including sacks, instead of averaging per-game ratios.
  result.yardsPerPlay = result.yards / result.plays
  result.turnoverMargin = result.takeaways - result.giveaways
  return result
}

const scoresMatch = (side, score) => String(side.quarters.reduce((sum, points) => sum + points, 0)) === String(score)

export function bearsEfficiency(games = []) {
  const rows = []
  const seen = new Set()
  for (const game of games) {
    if (!game?.completed || (game.state && game.state !== 'post') || seen.has(String(game.id))) continue
    const row = snapshot.games[game.id]
    if (!row || String(game.opponent?.id) !== row.opponentId) continue
    if (game.season != null && Number(game.season) !== row.season) continue
    if (!scoresMatch(row.bears, game.ourScore) || !scoresMatch(row.opponents, game.theirScore)) continue
    seen.add(String(game.id))
    rows.push({ ...row, game })
  }
  if (!rows.length) return null
  return {
    played: rows.length,
    bears: totals(rows, 'bears'),
    opponents: totals(rows, 'opponents'),
    games: rows.map(row => ({ game: row.game, bears: totals([row], 'bears'), opponents: totals([row], 'opponents') })),
  }
}
