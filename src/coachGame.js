// A short, fictional game. All time advances at the snap, so taking time to
// choose a play is free. No roster, score or schedule data drives the odds.
export const OFFENSE = [
  { id: 'inside', name: 'Inside run', description: 'Short, steady gains against light boxes.' },
  { id: 'outside', name: 'Outside run', description: 'Race to the edge and try to get out of bounds.' },
  { id: 'slants', name: 'Quick slants', description: 'Beat pressure with a quick throw over the middle.' },
  { id: 'screen', name: 'Screen pass', description: 'Invite the blitz, then throw behind it.' },
  { id: 'playaction', name: 'Play action', description: 'Fake the run to open a throw downfield.' },
  { id: 'deep', name: 'Deep shot', description: 'Big gains against single coverage. Risk of a pick.' },
]

export const DEFENSE = [
  { id: 'run', name: 'Run stop', description: 'Crowd the line. Play action can beat you.' },
  { id: 'blitz', name: 'Blitz', description: 'Rush extra defenders. Watch for screens.' },
  { id: 'man', name: 'Man coverage', description: 'Challenge quick throws one on one.' },
  { id: 'zone', name: 'Zone coverage', description: 'Guard the short passing lanes and limit screens.' },
  { id: 'deepzone', name: 'Deep zone', description: 'Protect the end zone. Short plays stay open.' },
  { id: 'spy', name: 'QB spy', description: 'Keep a defender free to contain runs to the edge.' },
]

const offenseIds = OFFENSE.map(card => card.id)
const defenseIds = DEFENSE.map(card => card.id)
const other = state => state.possession === 'CHI' ? state.opponent : 'CHI'
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const roll = (random, low, high) => Math.min(high, low + Math.floor(random() * (high - low + 1)))
const kickRange = ball => ball >= 50
const late = s => s.quarter === 2 || s.quarter >= 4

export function createGame({ opponent = 'GB', mode = 'comeback' } = {}) {
  const full = mode === 'full'
  const defend = mode === 'defend'
  return {
    opponent, mode, quarter: full ? 1 : 4, seconds: full ? 180 : 120,
    chi: full ? 0 : defend ? 24 : 17, opp: full ? 0 : 20,
    possession: defend ? opponent : 'CHI', ball: 30, down: 1, distance: 10,
    timeouts: full ? 3 : 2, oppTimeouts: full ? 3 : 2,
    running: false, final: false, last: null, log: [],
  }
}

export function availableCalls(state) {
  if (state.final) return []
  const offense = state.possession === 'CHI'
  const calls = offense ? [...offenseIds] : [...defenseIds]
  if (offense) {
    if (state.ball <= 65) calls.push('punt')
    if (kickRange(state.ball)) calls.push('fieldgoal')
    if (state.running && state.down < 4) calls.push('spike')
    if (state.ball > 1) calls.push('kneel')
  }
  if (state.running && state.timeouts > 0) calls.push('timeout')
  return calls
}

function choose(ids, weights, random) {
  let target = random() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    target -= weights[i]
    if (target < 0) return ids[i]
  }
  return ids.at(-1)
}

// The CPU can react to field position, game situation and the previous
// call. It never sees the user's pending selection before choosing a play.
function cpuDefense(s, random) {
  const weights = s.distance <= 2 ? [40, 20, 15, 10, 2, 13]
    : s.distance >= 7 && (s.down >= 3 || (late(s) && s.seconds <= 35))
      ? [4, 17, 18, 22, 34, 5] : [18, 17, 19, 20, 14, 12]
  const counter = { inside: 0, outside: 5, slants: 2, screen: 3, playaction: 1, deep: 4 }
  if (s.last?.possession === 'CHI' && s.last.offense in counter) weights[counter[s.last.offense]] += 35
  return choose(defenseIds, weights, random)
}

function cpuOffense(s, random) {
  const deficit = s.chi - s.opp
  const hurry = late(s) && s.seconds <= 55 && deficit >= 0
  const mustScore = s.quarter >= 4 && s.seconds <= 95 && deficit > 0
  const canTieOrLead = deficit >= 0 && deficit <= 3
  const fieldGoal = kickRange(s.ball) && (!mustScore || canTieOrLead)
  const clockDrains = 3 - s.down + Number(s.running) - s.timeouts
  if (s.quarter === 4 && deficit < 0 && s.down < 4 && s.ball > 1 && s.seconds <= clockDrains * 35) return 'kneel'
  if (s.quarter === 5 && s.ball >= 75) return 'fieldgoal'
  if (late(s) && s.seconds <= 9 && fieldGoal && (s.quarter === 2 || canTieOrLead)) return 'fieldgoal'
  if (s.down === 4) {
    if (fieldGoal && (s.ball >= 58 || hurry || s.distance > 2)) return 'fieldgoal'
    if (!mustScore && !hurry && s.ball <= 65 && (s.ball < 42 || s.distance > 2)) return 'punt'
  }
  if (hurry && s.seconds <= 9 && s.ball < 80) return 'deep'
  const passing = (s.down >= 3 && s.distance >= 6) || hurry
  const protect = s.quarter === 4 && deficit < 0 && s.seconds <= 75
  const weights = passing ? [3, 6, 28, 12, 23, 28]
    : s.distance <= 2 || protect ? [42, 25, 14, 7, 10, 2] : [24, 18, 21, 11, 16, 10]
  if (s.last?.possession === s.opponent && !protect) {
    const counter = { run: 4, blitz: 3, man: 5, zone: 0, deepzone: 2, spy: 0 }
    if (s.last.defense in counter) weights[counter[s.last.defense]] += 25
  }
  if (s.ball >= 88) weights[5] = 0
  return choose(offenseIds, weights, random)
}

// Positive matchups add yards and, for passes, improve the completion chance.
// Columns follow the order of DEFENSE.
const advantage = {
  inside:     [-3, -1,  1,  0,  3,  0],
  outside:    [-2,  2,  0,  0,  3, -4],
  slants:     [ 2,  2, -3, -1,  2,  0],
  screen:     [ 0,  5, -1, -3,  2, -1],
  playaction: [ 5, -2,  0,  1, -2,  0],
  deep:       [ 3,  0,  2,  0, -5,  1],
}
const passes = {
  slants: { catch: .73, sack: .025, pick: .016, min: 3, max: 12 },
  screen: { catch: .82, sack: .01, pick: .01, min: -3, max: 12 },
  playaction: { catch: .56, sack: .075, pick: .028, min: 7, max: 21 },
  deep: { catch: .35, sack: .095, pick: .051, min: 16, max: 39 },
}

function scrimmage(offense, defense, random) {
  const edge = advantage[offense][defenseIds.indexOf(defense)]
  const pass = passes[offense]
  let yards
  if (pass) {
    const slow = offense === 'deep' || offense === 'playaction'
    const sack = pass.sack + (defense === 'blitz' ? (slow ? .16 : .025) : 0)
    const pick = pass.pick + Math.max(0, -edge) * .006
    const chance = random()
    if (chance < sack) return { type: 'sack', yards: -roll(random, 3, 10) }
    if (chance < sack + pick) return { type: 'interception', yards: roll(random, 1, pass.max) }
    if (chance >= sack + pick + pass.catch + edge * .04) return { type: 'incomplete', yards: 0 }
    yards = roll(random, pass.min, pass.max) + edge
  } else {
    yards = (offense === 'inside' ? roll(random, -1, 8) : roll(random, -3, 11)) + edge
  }
  if (random() < .015) return { type: 'fumble', yards }
  if (yards > 0 && random() < .055) yards += roll(random, 8, 24)
  const out = (pass || offense === 'outside') && random() < .25
  return { type: pass ? 'pass' : 'run', yards, out }
}

function firstDown(s, team, ball = 30) {
  s.possession = team
  s.ball = ball
  s.down = 1
  s.distance = Math.min(10, 100 - ball)
  s.running = false
}

function score(s, event, team, points) {
  s[team === 'CHI' ? 'chi' : 'opp'] += points
  event.points = points
  event.scoringTeam = team
  s.running = false
  if (s.quarter === 5) s.final = true
  else if (points === 2) firstDown(s, team, 35)
  else firstDown(s, team === 'CHI' ? s.opponent : 'CHI')
}

function kick(s, event, random) {
  const receiving = other(s)
  const toGoal = 100 - s.ball
  if (event.type === 'punt') {
    const distance = roll(random, 34, 52)
    event.yards = Math.min(toGoal, distance)
    const touchback = distance >= toGoal
    firstDown(s, receiving, touchback ? 20 : toGoal - distance)
    event.text = touchback ? 'Punt goes for a touchback.' : 'Punt of ' + distance + ' yards.'
    event.text += ' ' + receiving + ' starts at its ' + s.ball + '.'
    return
  }
  const distance = toGoal + 17
  event.kickDistance = distance
  const accuracy = distance <= 34 ? .97 : distance <= 44 ? .90 : distance <= 52 ? .82
    : distance <= 57 ? .65 : distance <= 62 ? .4 : .16
  const good = random() < accuracy
  event.text = distance + '-yard field goal ' + (good ? 'is good! +3.' : 'misses. ' + receiving + ' takes over.')
  if (good) score(s, event, s.possession, 3)
  else firstDown(s, receiving, Math.max(20, toGoal + 7))
}

function resolvePlay(s, event, result) {
  const defense = other(s)
  const { type, out } = result
  const yards = clamp(result.yards, -s.ball, 100 - s.ball)
  const spot = s.ball + yards
  event.type = type
  event.yards = yards
  if (type === 'interception' || type === 'fumble') {
    const touchback = spot === 100
    event.text = type === 'interception' ? 'Interception!' : 'Fumble recovered by ' + defense + '!'
    if (spot === 0) {
      event.text += ' Touchdown for ' + defense + '! +7.'
      score(s, event, defense, 7)
    } else {
      firstDown(s, defense, touchback ? 20 : 100 - spot)
      event.text += touchback ? ' Touchback for ' + defense + '.' : ' ' + defense + ' takes over.'
    }
    return
  }
  const descriptions = { pass: 'Completion', run: 'Run', sack: 'Sack', kneel: 'Kneel-down' }
  event.text = type === 'spike' ? 'Spike stops the clock.' : type === 'incomplete' ? 'Incomplete pass.'
    : descriptions[type] + (yards ? ' for ' + yards + (Math.abs(yards) === 1 ? ' yard.' : ' yards.') : ' for no gain.')
  if (spot >= 100 || spot <= 0) {
    const touchdown = spot >= 100
    event.text += touchdown ? ' Touchdown ' + s.possession + '! +7.' : ' Safety! ' + defense + ' +2.'
    score(s, event, touchdown ? s.possession : defense, touchdown ? 7 : 2)
    return
  }
  if (yards >= s.distance) {
    firstDown(s, s.possession, spot)
    event.text += ' First down.'
  } else if (s.down === 4) {
    firstDown(s, defense, 100 - spot)
    event.text += ' Turnover on downs. ' + defense + ' ball.'
    return
  } else {
    s.ball = spot
    s.down++
    s.distance -= yards
  }
  s.running = !out && type !== 'incomplete' && type !== 'spike'
  if (out) event.text += ' Out of bounds.'
}

function finishPeriod(s, event, random) {
  s.running = false
  if (s.quarter === 5 || (s.quarter === 4 && s.chi !== s.opp)) {
    s.final = true
    return
  }
  s.quarter++
  s.seconds = s.quarter === 5 ? 120 : 180
  if (s.quarter === 3) {
    firstDown(s, s.opponent)
    s.timeouts = s.oppTimeouts = 3
    event.text += ' Halftime. ' + s.opponent + ' receives.'
  } else if (s.quarter === 5) {
    firstDown(s, random() < .5 ? 'CHI' : s.opponent)
    s.timeouts = s.oppTimeouts = 2
    event.text += ' Sudden death. ' + s.possession + ' receives.'
  } else event.text += ' End of Q' + event.quarter + '.'
}

// When the clock was left running, a timeout erases the pre-snap runoff.
// Hurry-up leaves time for a final snap. A lead lets the offense drain time.
function advanceClock(s, event, random) {
  const { possession, offense } = event
  const chicago = possession === 'CHI'
  const lead = chicago ? s.chi - s.opp : s.opp - s.chi
  const hurry = late(s) && lead <= 0
  if (s.running) {
    if (late(s) && s.oppTimeouts && s.seconds <= 70 && (chicago ? lead > 0 : lead <= 0)) {
      s.oppTimeouts--
      event.cpuTimeout = true
    } else {
      const delay = offense === 'spike' ? 1 : offense === 'kneel' ? 35
        : hurry ? 5 : late(s) && lead > 0 && s.seconds <= 90 ? 25 : 11
      s.seconds = Math.max(1, s.seconds - delay)
    }
  }
  const elapsed = offense === 'spike' ? 1 : offense === 'kneel' ? 2
    : offense === 'fieldgoal' ? 5 : offense === 'punt' ? 8
      : offense === 'deep' ? roll(random, 7, 11) : roll(random, 4, 8)
  s.seconds = Math.max(0, s.seconds - elapsed)
}

export function play(state, callId, random = Math.random) {
  if (!availableCalls(state).includes(callId)) return state
  const s = { ...state }
  const { quarter, seconds, possession, ball, down, distance } = s
  const event = {
    quarter, seconds, possession, ball, down, distance, offense: callId, defense: null,
    type: callId, yards: 0, text: '', points: 0, scoringTeam: null, cpuTimeout: false, kickDistance: null,
  }
  if (callId === 'timeout') {
    s.running = false
    s.timeouts--
    event.text = 'Chicago timeout. ' + s.timeouts + ' remaining.'
  } else {
    if (possession === 'CHI') event.defense = cpuDefense(s, random)
    else {
      event.defense = callId
      event.offense = cpuOffense(s, random)
    }
    advanceClock(s, event, random)
    event.type = event.offense
    if (event.type === 'punt' || event.type === 'fieldgoal') kick(s, event, random)
    else {
      const result = event.type === 'kneel' ? { type: 'kneel', yards: -1 }
        : event.type === 'spike' ? { type: 'spike', yards: 0 }
          : scrimmage(event.offense, event.defense, random)
      resolvePlay(s, event, result)
    }
    if (event.cpuTimeout) event.text = s.opponent + ' timeout. ' + event.text
    if (!s.seconds && !s.final) finishPeriod(s, event, random)
    if (s.final) event.text += ' Final.'
  }
  s.last = event
  s.log = [event, ...state.log]
  return s
}
