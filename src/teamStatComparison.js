import { statCategories } from './espn.js'

// The source keys are scoped to their category. For example, offensive sacks
// are sacks taken and defensive sacks are sacks made. Counts alone are divided
// by games played. A percentage, rate or average already has a denominator.
const fields = {
  nfl: {
    Passing: [
      ['passingYards', 'Pass yards'], ['passingAttempts', 'Attempts'], ['completions', 'Completions'],
      ['completionPct', 'Completion rate', '%'], ['yardsPerPassAttempt', 'Yards / attempt', 1],
      ['passingTouchdowns', 'Pass TDs'], ['interceptions', 'Interceptions'],
      ['sacks', 'Sacks taken'], ['QBRating', 'Passer rating', 1],
    ],
    Rushing: [
      ['rushingYards', 'Rush yards'], ['rushingAttempts', 'Carries'], ['yardsPerRushAttempt', 'Yards / carry', 1],
      ['rushingTouchdowns', 'Rush TDs'], ['rushingFirstDowns', 'First downs'], ['rushingFumblesLost', 'Fumbles lost'],
    ],
    Receiving: [
      ['receptions', 'Receptions'], ['receivingTargets', 'Targets'], ['receivingYards', 'Rec. yards'],
      ['yardsPerReception', 'Yards / catch', 1], ['receivingYardsAfterCatch', 'After catch'],
      ['receivingFirstDowns', 'First downs'], ['receivingTouchdowns', 'Receiving TDs'],
    ],
    Defense: [
      ['totalTackles', 'Tackles'], ['tacklesForLoss', 'Tackles for loss'], ['sacks', 'Sacks made'],
      ['passesDefended', 'Passes defended'], ['Defensive Interceptions.interceptions', 'Interceptions'],
      ['General.defensiveFumblesForced', 'Forced fumbles'], ['defensiveTouchdowns', 'Defensive TDs'],
    ],
    Kicking: [
      ['fieldGoalsMade', 'Field goals'], ['fieldGoalAttempts', 'FG attempts'], ['fieldGoalPct', 'FG rate', '%'],
      ['fieldGoalsMade50', 'FGs from 50+'], ['longFieldGoalMade', 'Longest FG', 0],
      ['extraPointsMade', 'Extra points'], ['extraPointPct', 'Extra point rate', '%'],
    ],
  },
  mlb: {
    Batting: [
      ['avg', 'Batting average', 3], ['onBasePct', 'On-base pct.', 3], ['slugAvg', 'Slugging', 3], ['OPS', 'OPS', 3],
      ['hits', 'Hits'], ['homeRuns', 'Home runs'], ['RBIs', 'RBIs'], ['stolenBases', 'Stolen bases'],
    ],
    Pitching: [
      ['ERA', 'ERA', 2], ['WHIP', 'WHIP', 2], ['strikeoutsPerNineInnings', 'Strikeouts / 9', 1],
      ['strikeouts', 'Strikeouts'], ['walks', 'Walks allowed'], ['homeRuns', 'HR allowed'], ['saves', 'Saves'],
    ],
    Fielding: [
      ['fieldingPct', 'Fielding pct.', 3], ['putouts', 'Putouts'], ['assists', 'Assists'],
      ['errors', 'Errors'], ['doublePlays', 'Double plays'], ['passedBalls', 'Passed balls'],
    ],
  },
  nba: {
    Offense: [
      ['Offensive.points', 'Points'], ['Offensive.assists', 'Assists'], ['Offensive.turnovers', 'Turnovers'],
      ['Offensive.offensiveRebounds', 'Offensive boards'], ['Offensive.fastBreakPoints', 'Fast break pts'],
      ['Offensive.pointsInPaint', 'Points in paint'], ['Offensive.paceFactor', 'Pace', 1],
    ],
    Shooting: [
      ['Offensive.fieldGoalPct', 'Field goal rate', '%'], ['Offensive.threePointPct', '3-point rate', '%'],
      ['Offensive.freeThrowPct', 'Free throw rate', '%'], ['Offensive.effectiveFGPct', 'Effective FG', '%'],
      ['Offensive.trueShootingPct', 'True shooting', '%'], ['Offensive.threePointFieldGoalsMade', 'Threes made'],
    ],
    Defense: [
      ['Defensive.defensiveRebounds', 'Defensive boards'], ['Defensive.blocks', 'Blocks'],
      ['Defensive.steals', 'Steals'], ['General.fouls', 'Fouls'], ['General.rebounds', 'Total rebounds'],
    ],
  },
  nhl: {
    Offense: [
      ['Offensive.goals', 'Goals'], ['Offensive.assists', 'Assists'], ['Offensive.shotsTotal', 'Shots'],
      ['Offensive.shootingPct', 'Shooting rate', '%'], ['Offensive.faceoffPercent', 'Faceoff win rate', '%'],
      ['Offensive.giveaways', 'Giveaways'],
    ],
    Defense: [
      ['Defensive.goalsAgainst', 'Goals against'], ['Defensive.shotsAgainst', 'Shots against'],
      ['Defensive.saves', 'Saves'], ['Defensive.savePct', 'Save pct.', 3],
      ['Defensive.blockedShots', 'Blocked shots'], ['Defensive.hits', 'Hits'], ['Defensive.takeaways', 'Takeaways'],
    ],
    'Special teams': [
      ['Offensive.powerPlayGoals', 'Power-play goals'], ['Offensive.powerPlayOpportunities', 'Power plays'],
      ['Offensive.powerPlayPct', 'Power-play rate', '%'], ['Defensive.penaltyKillPct', 'Penalty kill', '%'],
      ['Defensive.powerPlayGoalsAgainst', 'PP goals against'], ['Offensive.shortHandedGoals', 'Shorthanded goals'],
    ],
  },
}

export function comparisonCategories(league) {
  return Object.keys(fields[league] ?? {})
}

export function validTeamFeed(payload, club, season) {
  if (!payload) return false
  const teamId = payload.team?.id ?? payload.team?.$ref?.match(/\/teams\/(\d+)/)?.[1]
  const year = payload.season?.year ?? payload.season?.$ref?.match(/\/seasons\/(\d+)/)?.[1]
  return (teamId == null || String(teamId) === String(club.espnId)) && (year == null || Number(year) === Number(season))
}

function sourceValues(payload) {
  const values = new Map()
  for (const group of statCategories(payload)) {
    for (const stat of group.stats) {
      const raw = String(stat.value).trim().replaceAll(',', '').replace(/%$/, '')
      if (raw && Number.isFinite(+raw)) values.set(group.name + '.' + stat.key, Number(raw))
    }
  }
  const games = ['General.gamesPlayed', 'General.teamGamesPlayed', 'Batting.gamesPlayed', 'Passing.teamGamesPlayed']
    .map(key => values.get(key)).find(n => Number.isInteger(n) && n > 0) ?? null
  return { values, games }
}

export function compareCategory(league, name, payloads, perGame) {
  const sources = payloads.map(sourceValues)
  const games = sources.map(source => source.games)
  const metrics = []
  for (const [key, label, style] of fields[league]?.[name] ?? []) {
    const field = key.includes('.') ? key : name + '.' + key
    const average = perGame && style == null
    const values = sources.map(({ values, games }) => {
      const n = values.get(field)
      if (n == null || (average && !games)) return null
      return average ? n / games : n
    })
    if (values.some(n => n == null)) continue
    const digits = style === '%' ? 1 : style ?? (average ? 2 : null)
    const format = n => digits == null ? n.toLocaleString('en-US') : n.toFixed(digits) + (style === '%' ? '%' : '')
    const scale = style === '%' ? 100 : Math.max(...values) || 1
    metrics.push({ label, values, scale, format })
  }
  return { games, metrics }
}
