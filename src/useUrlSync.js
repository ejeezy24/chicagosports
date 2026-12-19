import { useEffect, useRef } from 'react'
import { resolveState, toSearch } from './urlState.js'

/**
 * Keeps the address bar and the app in step, in both directions.
 *
 * @param state      {teamKey, season, tab, range, archiveView, seasonType, gameId, includeOlder}
 * @param onRestore  called with a resolved state when the user goes back/forward
 * @param getStoredTeamKey  function or value returning localStorage club fallback
 */
export function useUrlSync(state, onRestore, getStoredTeamKey) {
  const { teamKey, season, tab, range, archiveView, seasonType, gameId, includeOlder } = state

  // The first write only tidies the URL someone arrived on, so it must not add
  // a history entry. Nor must the write that follows a back/forward, or popping
  // to a non-canonical old entry would push and destroy the forward stack.
  const firstWrite = useRef(true)
  const restoredSearch = useRef(null)
  const restore = useRef(onRestore)
  const storedRef = useRef(getStoredTeamKey)
  restore.current = onRestore
  storedRef.current = getStoredTeamKey

  useEffect(() => {
    // Deferred by a macrotask on purpose. Switching to a club whose seasons
    // start later produces two commits from one click — App clamps the season,
    // then snaps it into the visible list — and writing synchronously would
    // push two history entries, so one Back press would land on a state the app
    // immediately corrects again. The cleanup cancels the superseded write and
    // the cascade collapses into a single entry.
    const id = setTimeout(() => {
      const next = toSearch({ teamKey, season, tab, range, archiveView, seasonType, gameId, includeOlder }, window.location.search)
      const replace = firstWrite.current || next === restoredSearch.current
      firstWrite.current = false
      restoredSearch.current = null
      if (next === window.location.search) return

      const url = `${window.location.pathname}${next}${window.location.hash}`
      window.history[replace ? 'replaceState' : 'pushState'](null, '', url)
    }, 0)

    return () => clearTimeout(id)
  }, [teamKey, season, tab, range, archiveView, seasonType, gameId, includeOlder])

  useEffect(() => {
    const onPop = () => {
      const stored = typeof storedRef.current === 'function' ? storedRef.current() : storedRef.current
      const next = resolveState(window.location.search, stored)
      // A hash-only navigation may never trigger a render. Only suppress the
      // matching URL restoration, never the user's next team or season change.
      restoredSearch.current = toSearch(next, window.location.search)
      restore.current(next)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
}
