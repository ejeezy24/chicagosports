import test from 'node:test'
import assert from 'node:assert/strict'
import { OFFENSE, DEFENSE, availableCalls, createGame, play } from '../src/coachGame.js'

const state = changes => ({ ...createGame(), ...changes })
const sequence = (...draws) => () => draws.shift() ?? .5
const snap = (changes, call, ...draws) => play(state(changes), call, sequence(...draws))

test('scenario starts, card IDs and defensive play selection', () => {
  const comeback = createGame()
  const defend = createGame({ mode: 'defend', opponent: 'MIN' })
  const full = createGame({ mode: 'full' })
  const start = s => [s.chi, s.opp, s.possession, s.ball, s.quarter, s.seconds, s.timeouts]
  assert.deepEqual(start(comeback), [17, 20, 'CHI', 30, 4, 120, 2])
  assert.deepEqual(start(defend), [24, 20, 'MIN', 30, 4, 120, 2])
  assert.deepEqual(start(full), [0, 0, 'CHI', 30, 1, 180, 3])
  assert.deepEqual(OFFENSE.map(card => card.id), ['inside', 'outside', 'slants', 'screen', 'playaction', 'deep'])
  assert.deepEqual(DEFENSE.map(card => card.id), ['run', 'blitz', 'man', 'zone', 'deepzone', 'spy'])
  assert.deepEqual(availableCalls(defend), DEFENSE.map(card => card.id))
  assert.equal(play(defend, 'inside'), defend)
  assert.equal(play(comeback, 'blitz'), comeback)
  assert.equal(play(comeback, 'fieldgoal'), comeback)
})

test('only legal special teams, clock and endgame choices are offered', () => {
  const available = (call, changes) => availableCalls(state(changes)).includes(call)
  assert.ok(available('fieldgoal', { ball: 50 }))
  assert.ok(!available('fieldgoal', { ball: 49 }))
  assert.ok(available('punt', { ball: 65 }))
  assert.ok(!available('punt', { ball: 66 }))
  assert.ok(!available('kneel', { ball: 1 }))
  assert.ok(!available('timeout', { running: true, timeouts: 0 }))
  assert.ok(available('timeout', { running: true, possession: 'GB' }))
  assert.ok(!available('spike', { running: false }))
  assert.ok(!available('spike', { running: true, down: 4 }))
  assert.ok(available('spike', { running: true, down: 3 }))
  const final = state({ final: true })
  assert.deepEqual(availableCalls(final), [])
  assert.equal(play(final, 'inside'), final)
})

test('snaps preserve prior state, log pre-snap position and order plays newest first', () => {
  const previous = Object.freeze(state({ log: Object.freeze([]) }))
  const next = play(previous, 'inside', sequence())
  assert.equal(previous.ball, 30)
  assert.deepEqual(previous.log, [])
  assert.equal(next.ball, previous.ball + next.last.yards)
  assert.equal(next.down, 2)
  assert.equal(next.distance, 10 - next.last.yards)
  assert.equal(next.running, true)
  for (const key of ['quarter', 'seconds', 'possession', 'down', 'distance', 'ball']) {
    assert.equal(next.last[key], previous[key])
  }
  const after = play(next, 'inside', sequence())
  assert.deepEqual(after.log, [after.last, next.last])
  assert.equal(after.last.type, 'run')
  assert.ok(after.last.text)
})

test('defensive matchups matter without changing the CPU call on the same draw', () => {
  const defense = { possession: 'GB' }
  const stopped = snap(defense, 'run', .01)
  const soft = snap(defense, 'deepzone', .01)
  assert.equal(stopped.last.offense, 'inside')
  assert.equal(soft.last.offense, stopped.last.offense)
  assert.ok(stopped.last.yards < soft.last.yards)
  assert.equal(snap(defense, 'blitz', .96, .5, .12).last.type, 'sack')
  assert.equal(snap(defense, 'man', .96, .5, .12).last.type, 'interception')
  assert.ok(snap(defense, 'blitz', .65).last.yards > snap(defense, 'zone', .65).last.yards)
})

test('first down, goal to go, touchdown and kickoff from either direction', () => {
  const first = snap({ ball: 92, distance: 1, down: 4 }, 'inside')
  assert.equal(first.down, 1)
  assert.equal(first.distance, 100 - first.ball)
  assert.equal(first.possession, 'CHI')
  const td = snap({ ball: 99, distance: 1 }, 'inside')
  assert.equal(td.chi, 24)
  assert.equal(td.last.yards, 1)
  assert.equal(td.last.points, 7)
  assert.equal(td.last.scoringTeam, 'CHI')
  assert.deepEqual([td.possession, td.down, td.ball, td.distance, td.running], ['GB', 1, 30, 10, false])
  const conceded = snap({ possession: 'GB', ball: 99, distance: 1 }, 'deepzone', .01)
  assert.equal(conceded.opp, 27)
  assert.equal(conceded.possession, 'CHI')
})

test('a sack in the end zone concedes two points and the free kick', () => {
  const safety = snap({ ball: 4 }, 'deep', .5, .5, .01)
  assert.equal(safety.last.type, 'sack')
  assert.equal(safety.last.yards, -4)
  assert.equal(safety.last.points, 2)
  assert.deepEqual([safety.possession, safety.opp, safety.ball], ['GB', 22, 35])
  assert.equal(safety.running, false)
})

test('incompletions stop the clock, fourth-down failures, picks and fumbles flip the field', () => {
  const dropped = snap({ running: true }, 'deep', .5, .5, .98)
  assert.deepEqual([dropped.last.type, dropped.running, dropped.ball, dropped.down], ['incomplete', false, 30, 2])
  const downs = snap({ down: 4 }, 'deep', .5, .5, .98)
  assert.deepEqual([downs.possession, downs.ball, downs.down, downs.distance], ['GB', 70, 1, 10])
  const picked = snap({}, 'slants', .5, .5, .03)
  assert.equal(picked.last.type, 'interception')
  assert.equal(picked.possession, 'GB')
  assert.equal(picked.ball, 70 - picked.last.yards)
  const touchback = snap({ ball: 99, distance: 1 }, 'slants', .01, .5, .03)
  assert.deepEqual([touchback.possession, touchback.ball, touchback.chi], ['GB', 20, 17])
  const fumble = snap({}, 'inside', .5, .5, .5, .001)
  assert.equal(fumble.last.type, 'fumble')
  assert.equal(fumble.possession, 'GB')
  assert.equal(fumble.ball, 70 - fumble.last.yards)
})

test('clock management, spike, kneel and CPU timeouts', () => {
  const start = state({ running: true })
  const timeout = play(start, 'timeout', () => assert.fail('timeouts are deterministic'))
  assert.deepEqual([timeout.timeouts, timeout.seconds, timeout.running, timeout.down], [1, 120, false, 1])
  assert.ok(play(timeout, 'inside', sequence()).seconds > play(start, 'inside', sequence()).seconds)
  assert.equal(play(timeout, 'timeout'), timeout)
  const spike = snap({ running: true }, 'spike')
  assert.deepEqual([spike.down, spike.running, spike.ball, spike.seconds], [2, false, 30, 118])
  const late = { chi: 24, seconds: 24, running: true, oppTimeouts: 1 }
  const kneel = snap(late, 'kneel')
  assert.deepEqual([kneel.oppTimeouts, kneel.seconds, kneel.last.cpuTimeout, kneel.ball], [0, 22, true, 29])
  assert.equal(play(kneel, 'kneel', sequence()).final, true)
  assert.equal(snap({ possession: 'GB', seconds: 19, timeouts: 0, running: true }, 'run').last.type, 'kneel')
})

test('punts, field goals and misses leave the right team with the ball', () => {
  const punt = snap({}, 'punt')
  assert.deepEqual([punt.last.type, punt.possession, punt.ball], ['punt', 'GB', 70 - punt.last.yards])
  assert.equal(snap({ ball: 60 }, 'punt').ball, 20)
  const kick = snap({ ball: 80 }, 'fieldgoal')
  assert.deepEqual([kick.last.kickDistance, kick.chi, kick.possession, kick.ball], [37, 20, 'GB', 30])
  const miss = snap({ ball: 50 }, 'fieldgoal', .5, .99)
  assert.deepEqual([miss.chi, miss.opp, miss.possession, miss.ball], [17, 20, 'GB', 57])
  const cpu = snap({ possession: 'GB', down: 4, ball: 75, chi: 22, seconds: 4 }, 'man')
  assert.equal(cpu.last.type, 'fieldgoal')
  assert.equal(cpu.opp, 23)
  assert.equal(cpu.final, true)
  const mustScore = snap({ possession: 'GB', down: 4, ball: 75, chi: 24, seconds: 4 }, 'man')
  assert.equal(mustScore.last.offense, 'deep')
})

test('end of a quarter carries downs, halftime resets possession and timeouts', () => {
  const next = snap({ quarter: 1, seconds: 1 }, 'inside')
  assert.deepEqual([next.quarter, next.seconds, next.down, next.running], [2, 180, 2, false])
  const half = snap({ quarter: 2, seconds: 1, timeouts: 0, oppTimeouts: 0 }, 'inside')
  assert.deepEqual([half.quarter, half.seconds, half.down, half.possession, half.ball], [3, 180, 1, 'GB', 30])
  assert.deepEqual([half.timeouts, half.oppTimeouts], [3, 3])
})

test('regulation ties get a single sudden-death period, which can also end level', () => {
  const overtime = snap({ ball: 80, seconds: 4 }, 'fieldgoal', .5, .5, .1)
  assert.deepEqual([overtime.quarter, overtime.seconds, overtime.final, overtime.possession], [5, 120, false, 'CHI'])
  const winner = play({ ...overtime, ball: 70 }, 'fieldgoal', sequence())
  assert.equal(winner.final, true)
  assert.equal(winner.chi, 23)
  const tie = play({ ...overtime, seconds: 1 }, 'inside', sequence())
  assert.equal(tie.final, true)
  assert.equal(tie.chi, tie.opp)
  assert.equal(tie.quarter, 5)
})

test('seeded games are reproducible, legal throughout, and always terminate', () => {
  function simulate(mode, seed) {
    const random = () => {
      seed = (1664525 * seed + 1013904223) >>> 0
      return seed / 2 ** 32
    }
    let s = createGame({ mode, opponent: 'DET' })
    while (!s.final) {
      const calls = availableCalls(s)
      const call = calls[Math.floor(random() * calls.length)]
      s = play(s, call, random)
      assert.ok(s.possession === 'CHI' || s.possession === 'DET')
      assert.ok(s.ball >= 1 && s.ball <= 99)
      assert.ok(s.distance > 0 && s.distance <= 100 - s.ball)
      assert.ok(s.down >= 1 && s.down <= 4)
      assert.ok(s.timeouts >= 0 && s.oppTimeouts >= 0)
      assert.ok(s.seconds >= 0 && s.seconds <= 180 && s.quarter <= 5)
      assert.ok(s.log.length < 250)
    }
    return s
  }
  for (const mode of ['comeback', 'defend', 'full']) {
    assert.deepEqual(simulate(mode, 123), simulate(mode, 123))
    for (let seed = 1; seed <= 100; seed++) simulate(mode, seed)
  }
})
