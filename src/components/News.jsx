import { useState } from 'react'
import { ArrowUpRight, Newspaper, RefreshCw } from 'lucide-react'
import { getNews } from '../api.js'
import { normalizeNews } from '../news.js'
import { useAsync } from '../useAsync.js'
import { SpoilerGate } from '../FanContext.jsx'
import { Async, Panel } from './ui.jsx'
import '../news.css'

const publishedDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago', timeZoneName: 'short',
})

const kinds = { HeadlineNews: 'News', Story: 'Story', Recap: 'Recap', Preview: 'Preview', Media: 'Media' }
const plural = { Story: 'Stories', Preview: 'Previews', Recap: 'Recaps', Report: 'Reports' }
const category = story => kinds[story.kind] ?? (story.kind || 'Report')

export function News({ team }) {
  return (
    <div className="club-news">
      <Panel>
        <SpoilerGate scope={`news:${team.key}`} label="news headlines (may include results)">
          <NewsFeed team={team} />
        </SpoilerGate>
      </Panel>
    </div>
  )
}

function NewsFeed({ team }) {
  const state = useAsync(async ({ fresh }) => normalizeNews(await getNews(team, { fresh }), team), [team.key])
  return (
    <>
      <div className="club-feed-toolbar">
        <div>
          <h2><Newspaper size={23} /> {team.short} news</h2>
          <p>ESPN headlines stay current when you switch seasons. Some stories require a subscription.</p>
        </div>
        <button type="button" onClick={state.refresh} disabled={state.loading}>
          <RefreshCw size={15} /> Refresh news
        </button>
      </div>
      {state.refreshError && <p className="note" role="status">News could not refresh. Showing the last successful update.</p>}
      <Async state={state} what="the news" rows={3} isEmpty={stories => !stories?.length}
        empty="No recent stories tagged for this team are available. Try another team or refresh later.">
        {stories => <NewsEdition stories={stories} team={team} />}
      </Async>
    </>
  )
}

function NewsEdition({ stories, team }) {
  const [kind, setKind] = useState(null)
  const categories = [...new Set(stories.map(category))]
  const active = categories.includes(kind) ? kind : null
  const [lead, ...others] = active ? stories.filter(story => category(story) === active) : stories
  const sidebar = others.slice(0, 3)
  const rest = others.slice(3)
  return (
    <>
      {categories.length > 1 && (
        <div className="club-feed-filters" role="group" aria-label="Filter coverage">
          {[null, ...categories].map(label => (
            <button type="button" key={label || 'all'} aria-pressed={label === active} onClick={() => setKind(label)}>
              {plural[label] || label || 'All coverage'}
              <span>{label ? stories.filter(story => category(story) === label).length : stories.length}</span>
            </button>
          ))}
        </div>
      )}
      <div className="club-feed-grid" key={active}>
        <div className="club-feed-front">
          <NewsStory team={team} story={lead} variant="lead" />
          {sidebar.length > 0 && (
            <section className="club-feed-rail">
              <h3>More headlines</h3>
              {sidebar.map(story => <NewsStory key={story.url} team={team} story={story} variant="brief" />)}
            </section>
          )}
        </div>
        {rest.length > 0 && (
          <div className="club-feed-more">
            {rest.map(story => <NewsStory key={story.url} team={team} story={story} variant="card" />)}
          </div>
        )}
      </div>
    </>
  )
}

function NewsStory({ team, story, variant }) {
  const [failed, setFailed] = useState(false)
  const featured = variant === 'lead'
  const Heading = variant === 'brief' ? 'h4' : 'h3'
  // The ESPN game preview and recap images are square matchup icons.
  const matchup = story.image?.includes('applewatch.awayhome')
  return (
    <article className={`club-feed-story club-feed-${variant}`}>
      <div className="club-feed-media" data-matchup={matchup} aria-hidden="true">
        {story.image && !failed ? (
          <img src={story.image} alt="" loading={featured ? 'eager' : 'lazy'} onError={() => setFailed(true)} />
        ) : <span className="club-feed-wordmark">{team.abbr}</span>}
      </div>
      <div className="club-feed-copy">
        <div className="club-feed-kicker">{featured ? 'Latest' : 'ESPN'} · {category(story)}</div>
        <Heading>
          <a href={story.url} target="_blank" rel="noopener noreferrer">
            {story.title}<span className="sr-only"> (opens on ESPN in a new tab)</span>
          </a>
          <ArrowUpRight aria-hidden="true" />
        </Heading>
        <div className="club-feed-meta">
          {story.byline && <span>{story.byline}</span>}
          {story.published
            ? <time dateTime={story.published}>{publishedDate.format(new Date(story.published))}</time>
            : <span>Publication date unavailable</span>}
        </div>
      </div>
    </article>
  )
}
