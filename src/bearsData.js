// ESPN team box scores, collected by scripts/snapshot-bears.mjs. Join only
// verified finals to the selected schedule, which may be newer than this file.
import snapshot from './bearsSnapshot.json' with { type: 'json' }
import { currentSeasonFor } from './seasons.js'
import { teamByKey } from './teams.js'

export const bearsSnapshotDate = snapshot.asOf

function count(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value)
  return /^\d+$/.test(text) ? Number(text) : null
}

function pair(value) {
  if (typeof value !== 'string' || !/^\d+[-/]\d+$/.test(value)) return null
  return value.split(/[-/]/).map(Number)
}

function scoreText(value) {
  if (value && typeof value === 'object') return scoreText(value.displayValue ?? value.value)
  if (value == null) return ''
  return String(value)
}

function extractSide(data, teamId, expectedScore) {
  const team = data?.boxscore?.teams?.find(t => String(t?.team?.id) === String(teamId))
  const line = data?.header?.competitions?.[0]?.competitors?.find(t => String(t?.team?.id) === String(teamId))
  if (!team || !line || !Array.isArray(team.statistics) || !Array.isArray(line.linescores)) return null
  const fields = Object.fromEntries(team.statistics.map(stat => [stat.name, stat.displayValue]))
  const expected = count(expectedScore)
  if (expected == null || scoreText(line.score) !== String(expected)) return null
  const quarters = line.linescores.map(period => count(period?.displayValue))
  if ((quarters.length !== 4 && quarters.length !== 5) || quarters.some(q => q == null)) return null
  if (quarters.reduce((sum, points) => sum + points, 0) !== expected) return null

  const thirdDown = pair(fields.thirdDownEff)
  const fourthDown = pair(fields.fourthDownEff)
  const redZone = pair(fields.redZoneAttempts)
  const completionAttempts = pair(fields.completionAttempts)
  const sacksYardsLost = pair(fields.sacksYardsLost)
  const firstDowns = count(fields.firstDowns)
  const plays = count(fields.totalOffensivePlays)
  const yards = count(fields.totalYards)
  const passingYards = count(fields.netPassingYards)
  const rushingYards = count(fields.rushingYards)
  const rushingAttempts = count(fields.rushingAttempts)
  const giveaways = count(fields.turnovers)
  const interceptions = count(fields.interceptions)
  const fumblesLost = count(fields.fumblesLost)
  if ([thirdDown, fourthDown, redZone, completionAttempts, sacksYardsLost].some(v => v == null)) return null
  if ([firstDowns, plays, yards, passingYards, rushingYards, rushingAttempts, giveaways, interceptions, fumblesLost].some(v => v == null)) return null

  const sacksAllowed = sacksYardsLost[0]
  for (const [made, attempts] of [thirdDown, fourthDown, redZone]) {
    if (made > attempts) return null
  }
  if (plays <= 0) return null
  if (plays !== rushingAttempts + completionAttempts[1] + sacksAllowed) return null
  if (yards !== passingYards + rushingYards) return null
  if (giveaways !== interceptions + fumblesLost) return null

  return {
    thirdDown,
    fourthDown,
    redZone,
    firstDowns,
    plays,
    yards,
    passingYards,
    rushingYards,
    rushingAttempts,
    sacksAllowed,
    giveaways,
    quarters,
  }
}

export function extractBearsSummary(data, game, bearsId = '3') {
  if (!data || !game || game.id == null) return null
  if (String(data?.header?.id) !== String(game.id)) return null
  if (Number(data?.header?.season?.type) !== 2) return null
  if (data?.header?.competitions?.[0]?.status?.type?.completed !== true) return null
  const season = Number(data?.header?.season?.year)
  if (!Number.isInteger(season)) return null
  if (game.season != null && Number(game.season) !== season) return null
  const opponentId = String(game.opponent?.id ?? '')
  if (!opponentId || opponentId === String(bearsId)) return null
  const chicago = extractSide(data, bearsId, game.ourScore)
  const opponents = extractSide(data, opponentId, game.theirScore)
  if (!chicago || !opponents || chicago.quarters.length !== opponents.quarters.length) return null
  return { season, opponentId, bears: chicago, opponents }
}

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

function lookupExtra(gameId, extraGames) {
  if (!extraGames) return undefined
  if (extraGames instanceof Map) return extraGames.get(gameId)
  return Object.hasOwn(extraGames, gameId) ? extraGames[gameId] : undefined
}

function matchesRow(row, game) {
  if (!row || String(game.opponent?.id) !== String(row.opponentId)) return false
  if (game.season != null && Number(game.season) !== row.season) return false
  if (!scoresMatch(row.bears, game.ourScore) || !scoresMatch(row.opponents, game.theirScore)) return false
  return true
}

export function bearsEfficiency(games = [], extraGames = null) {
  const rows = []
  const seen = new Set()
  for (const game of games) {
    const id = String(game?.id ?? '')
    if (!id || !game?.completed || (game.state && game.state !== 'post') || seen.has(id)) continue
    const row = lookupExtra(id, extraGames) ?? snapshot.games[id]
    if (!matchesRow(row, game)) continue
    seen.add(id)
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

export function missingBearsEfficiencyGames(games = [], extraGames = null, now = new Date()) {
  const eligibleSeasons = new Set(Object.values(snapshot.games).map(row => row.season))
  const current = currentSeasonFor(teamByKey('bears'), now)
  const missing = []
  const seen = new Set()
  for (const game of games) {
    const id = String(game?.id ?? '').trim()
    if (!id || !game?.completed || (game.state && game.state !== 'post') || seen.has(id)) continue
    if (game.seasonType != null && Number(game.seasonType) !== 2) continue
    const season = game.season != null ? Number(game.season) : null
    if (season == null || (!eligibleSeasons.has(season) && season < current)) continue
    seen.add(id)
    if (matchesRow(lookupExtra(id, extraGames), game)) continue
    if (matchesRow(snapshot.games[id], game)) continue
    missing.push(game)
  }
  return missing
}
