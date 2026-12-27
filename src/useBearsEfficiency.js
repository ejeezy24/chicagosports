import { useEffect, useMemo, useRef, useState } from 'react'
import { getSummary } from './api.js'
import { bearsEfficiency, extractBearsSummary, missingBearsEfficiencyGames } from './bearsData.js'
import { teamByKey } from './teams.js'

const bears = teamByKey('bears')
const liveSummaries = new Map()
const listeners = new Set()

function notifyListeners() {
  const next = new Map(liveSummaries)
  for (const listener of listeners) listener(next)
}

export function useBearsEfficiency(games = []) {
  const [extra, setExtra] = useState(() => new Map(liveSummaries))
  const settled = useRef(new Set())
  const active = useRef(new Set())

  useEffect(() => {
    listeners.add(setExtra)
    return () => { listeners.delete(setExtra) }
  }, [])

  useEffect(() => {
    const missing = missingBearsEfficiencyGames(games, liveSummaries)
      .filter(game => {
        const id = String(game.id)
        return !settled.current.has(id) && !active.current.has(id)
      })
    if (!missing.length) return undefined

    for (const game of missing) active.current.add(String(game.id))

    ;(async () => {
      let added = 0
      for (let i = 0; i < missing.length; i += 3) {
        const batch = missing.slice(i, i + 3)
        await Promise.all(batch.map(async game => {
          const id = String(game.id)
          try {
            const payload = await getSummary(bears, id)
            const extracted = extractBearsSummary(payload, game, bears.espnId)
            if (extracted) {
              liveSummaries.set(id, extracted)
              added++
            }
          } catch {
            /* Leave missing games out of efficiency totals instead of inventing stats. */
          } finally {
            active.current.delete(id)
            settled.current.add(id)
          }
        }))
      }
      if (added > 0) notifyListeners()
    })()

    return undefined
  }, [games])

  return useMemo(() => bearsEfficiency(games, extra), [games, extra])
}
