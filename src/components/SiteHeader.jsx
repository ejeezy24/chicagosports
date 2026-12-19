import { useEffect, useRef } from 'react'
import {
  CalendarDays, ChartColumn, ChartNoAxesCombined, ChevronDown, CircleGauge,
  Flame, Headset, History, LayoutGrid, MapPin, Newspaper, Search, Swords,
  Trophy, UserRound, UsersRound, Vault,
} from 'lucide-react'
import { SportsIcon } from './SportsIcon.jsx'
import { TeamPicker } from './TeamPicker.jsx'
import { Venue } from './Venue.jsx'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import heroField from './heroField.frag?raw'
import { useFan } from '../FanContext.jsx'
import { GLOBAL_TABS, PRIMARY_TABS, moreTabsFor, tabSection } from '../tabs.js'
import { seasonLabel } from '../seasons.js'
import { coverageNote } from '../coverage.js'

const mobileLabels = { timemachine: 'History' }
const cityLabels = { tonight: 'Tonight', stadiums: 'Stadiums' }
const icons = {
  overview: LayoutGrid, coach: Headset, schedule: CalendarDays, greatgames: Search, news: Newspaper,
  roster: UsersRound, players: UserRound, stats: ChartColumn, standings: Trophy,
  heatmap: Flame, rivalry: Swords, archive: History, playoffrace: CircleGauge,
  showdown: ChartNoAxesCombined, lineup: Vault,
}

const clubs = {
  cubs: { photo: 'wrigley', division: 'NL Central', primary: [0.10, 0.48, 1.0], secondary: [0.95, 0.24, 0.34] },
  whitesox: { photo: 'rate', division: 'AL Central', primary: [0.68, 0.84, 1.0], secondary: [0.14, 0.78, 0.98] },
  bears: { photo: 'soldier-dusk', division: 'NFC North', primary: [1.0, 0.40, 0.08], secondary: [0.12, 0.52, 1.0] },
  bulls: { photo: 'united', division: 'Central Division', primary: [0.98, 0.14, 0.34], secondary: [0.10, 0.82, 1.0] },
  blackhawks: { photo: 'hawks', division: 'Central Division', primary: [0.98, 0.16, 0.28], secondary: [1.0, 0.72, 0.16] },
}
const cityPalette = { primary: [0.10, 0.78, 1.0], secondary: [0.98, 0.26, 0.38] }

export function SiteHeader({ team, overview, onTeam, season, seasons, onSeason, globalTab, onTab }) {
  const fan = useFan()
  return (
    <header>
      <div className="site-top">
        <div className="frame site-nav">
          <h1 className="site-wordmark">
            <button onClick={() => onTab('tonight')}>
              <img width="50" height="28" src="/flag.svg" alt="" />
              <span>Chicago <b>Sports</b></span>
            </button>
          </h1>
          <nav className="city-links" aria-label="Explore Chicago Sports">
            <button aria-label="Clubhouse" aria-pressed={!globalTab} onClick={() => onTab('overview')}><SportsIcon name="clubhouse" /><span className="city-full">Clubhouse</span><span className="city-brief">Home</span></button>
            {GLOBAL_TABS.map(({ id, label }) => (
              <button key={id} aria-label={label} aria-pressed={globalTab?.id === id}
                onClick={() => onTab(id)}>
                <SportsIcon name={id} />
                <span className="city-full">{cityLabels[id] ?? label}</span>
                <span className="city-brief">{mobileLabels[id] ?? cityLabels[id] ?? label}</span>
              </button>
            ))}
          </nav>
          <label className="score-switch">
            Spoiler-free
            <input type="checkbox" checked={fan.spoiler} onChange={(event) => fan.setSpoiler(event.target.checked)} />
          </label>
        </div>
      </div>
      <div className="club-strip">
        <div className="frame club-tools">
          <TeamPicker selected={globalTab ? null : team.key} onSelect={onTeam} overview={overview} />
          {!globalTab && <label className="year-select">
            <CalendarDays size={17} />
            <span>{seasonLabel(team, season)}<span className="year-suffix"> Season</span></span>
            <ChevronDown size={16} />
            <select id="season" aria-label="Season" value={season} onChange={(e) => onSeason(Number(e.target.value))}>
              {seasons.map(s => <option key={s} value={s}>{seasonLabel(team, s)}</option>)}
            </select>
          </label>}
        </div>
      </div>
      {fan.storageError && <div className="note" role="status">Device storage is unavailable. Tickets and preferences will last only for this visit.</div>}
    </header>
  )
}

export function ClubBanner({ team, globalTab, info, season, includeOlder, onOlderChange }) {
  const fan = useFan()
  const club = clubs[team.key]
  const archive = coverageNote(team, season)
  const photo = globalTab ? 'chicago' : club.photo
  const palette = globalTab ? cityPalette : club
  return (
    <section className="team-dashboard" data-photo={photo}
      aria-label={globalTab ? 'Chicago citywide view' : team.name + ' season controls'}>
      <div className="banner-image">
        <img src={'/heroes/' + photo + '.webp'} alt="" fetchPriority="high" />
        <ShaderCanvas className="hero-gl" fragment={heroField} uniforms={{
          uPrimary: palette.primary,
          uSecondary: palette.secondary,
        }} />
      </div>
      <div className="frame banner-inner">
        {globalTab ? <div className="banner-text">
          <div className="banner-kicker">Chicago Sports</div>
          <h2>{globalTab.label}</h2>
        </div> : <>
          <img className="banner-crest" src={'/clubs/' + team.key + '.png'} alt="" />
          <div className="banner-text">
            <div className="banner-kicker">{team.leagueLabel}<span />{club.division}</div>
            <h2>{team.name}</h2>
            <details className="club-details" key={team.key}>
                <summary><MapPin size={16} /> {team.venue}<span />Club details <ChevronDown size={15} /></summary>
                <div className="club-options">
                  <div><small>Current club</small>{fan.spoiler ? 'Record hidden' : info?.record ?? team.name}</div>
                  <div><small>Next up</small>{(fan.spoiler ? info?.safeNext : info?.next) ?? 'No upcoming game listed'}</div>
                  <div><small>Home venue</small><Venue name={team.venue} /></div>
                  <label>
                    <input type="checkbox" checked={includeOlder} onChange={(e) => onOlderChange(e.target.checked)} />
                    Explore back to {team.oldestSeason}
                  </label>
                  {archive && <p><strong>{archive.label}</strong> {archive.detail}</p>}
                </div>
            </details>
          </div>
        </>}
      </div>
    </section>
  )
}

export function TeamTabs({ team, tab, onTab, onMove }) {
  const menu = useRef(null)
  const section = tabSection(tab)
  const moreTabs = moreTabsFor(team)
  const inMore = moreTabs.some((item) => item.id === tab)
  useEffect(() => {
    function dismiss(event) {
      if (event.key === 'Escape' && menu.current.open) {
        menu.current.open = false
        menu.current.querySelector('summary').focus()
      }
      if (!menu.current.contains(event.target)) menu.current.open = false
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', dismiss)
    }
  }, [])

  return (
    <div className="club-nav">
      <div className="frame tab-frame">
        <div className="tabs" role="tablist" aria-label="Team views">
          {PRIMARY_TABS.map((item, index) => {
            const Icon = icons[item.id]
            const active = section === item.id
            return (
              <button key={item.id} id={'tab-' + item.id} role="tab"
                aria-selected={active} aria-controls={'panel-' + tab}
                aria-label={item.label} tabIndex={active ? 0 : -1}
                onClick={() => onTab(item.id)} onKeyDown={event => onMove(event, index)}>
                <Icon size={17} />{item.shortLabel}
              </button>
            )
          })}
        </div>
        <details className="views-menu" ref={menu}>
          <summary data-active={inMore || undefined}>More <ChevronDown size={16} /></summary>
          <div>
            {moreTabs.map(item => {
              const Icon = icons[item.id]
              return <button key={item.id} aria-pressed={tab === item.id} onClick={() => {
                menu.current.open = false
                onTab(item.id)
                menu.current.querySelector('summary')?.focus({ preventScroll: true })
              }}><Icon size={17} />{item.label}</button>
            })}
          </div>
        </details>
      </div>
    </div>
  )
}
