import test from 'node:test'
import assert from 'node:assert/strict'
import { getSummary, getScoreboard, getStandings, getSchedule, getTeamStats, getBearsAnalytics, getPlayerLog } from '../src/api.js'

test('returning to a live feed expires stale client data and fresh refresh bypasses it',async()=>{
 const oldFetch=globalThis.fetch
 const oldNow=Date.now
 let clock=1_000_000
 let calls=0
 Date.now=()=>clock
 globalThis.fetch=async()=>({ok:true,text:async()=>JSON.stringify({version:++calls})})
 const team={sport:'baseball',league:'mlb',espnId:'4'}
 try{
  for(const load of [()=>getSummary(team,'cache-test'),()=>getScoreboard(team),()=>getSchedule(team,2026)]){
   const first=await load()
   assert.deepEqual(await load(),first)
   clock+=31_000
   assert.notDeepEqual(await load(),first)
  }
  const standings=await getStandings(team,2026)
  clock+=31_000
  assert.deepEqual(await getStandings(team,2026),standings)
  clock+=31_000
  assert.notDeepEqual(await getStandings(team,2026),standings)
  assert.notDeepEqual(await getSummary(team,'cache-test'),await getSummary(team,'cache-test',{fresh:true}))
  for (const load of [
    () => getTeamStats(team, 2026),
    () => getBearsAnalytics('impact', 2026),
    () => getPlayerLog(team, 2026, '12345', 'Hitting'),
  ]) {
    const first = await load()
    assert.deepEqual(await load(), first)
    clock += 61_000
    assert.notDeepEqual(await load(), first)
  }
 }finally{globalThis.fetch=oldFetch;Date.now=oldNow}
})

test('proxy failures surface directly without cross-origin direct fallback', async () => {
  const oldFetch = globalThis.fetch
  const requested = []
  globalThis.fetch = async (url) => {
    requested.push(String(url))
    return { ok: false, status: 502, text: async () => '' }
  }
  const team = { sport: 'baseball', league: 'mlb', espnId: '16' }
  try {
    await assert.rejects(() => getSummary(team, 'proxy-fail-test', { fresh: true }), /502/)
    assert.ok(requested.length >= 1)
    assert.ok(requested.every((url) => url.startsWith('/espn/')))
  } finally {
    globalThis.fetch = oldFetch
  }
})
