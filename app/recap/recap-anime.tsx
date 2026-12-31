'use client'

import { useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  formatHours,
  getAnimeGenreBreakdown,
  getAnimeMonthSpotlights,
  getAnimeMonthlyBreakdown,
  getAnimeRecapSummary,
  getAnimeReleaseEraBreakdown,
  getMostWatchedAnime,
  getScopedAnime,
  getTopRatedAnime,
  MONTH_NAMES,
  RECAP_YEAR,
  type AnimeGenreEntry,
  type AnimeMonthSpotlight,
  type MovieMonth,
  type MovieMonthSpotlight,
  type RecapAnime,
  type RecapScope,
} from '../../lib/recap'
import {
  ERA_COLORS,
  getEraLabels,
  MovieMonthCarousel,
  MovieMonthPosterChart,
  MovieScorecard,
  ReleaseEraSection,
  type MovieEraSlice,
  type RecapWatchItem,
} from './recap-movies'
import { RecapCover, RecapScopeSwitch } from './recap-ui'

const GENRE_COLORS = ['#d7f35f', '#78a9f2', '#e4f3a0', '#a9c4f4', '#7d8795', '#4d5563', '#363c46']

const HERO_HAND_SLOTS: Record<number, number[]> = {
  1: [0],
  2: [0, 1],
  3: [1, 0, 2],
  4: [2, 0, 1, 3],
  5: [3, 2, 0, 1, 4],
  6: [4, 2, 0, 1, 3, 5],
  7: [6, 4, 2, 0, 1, 3, 5],
}

type TooltipPayloadItem = { payload?: unknown }
type ChartTooltipProps = { active?: boolean; payload?: TooltipPayloadItem[] }

type AnimeGenreSlice = AnimeGenreEntry & { color: string; share: number; hours: string }

type AnimeChartDatum = {
  id: string
  hours: number
  episodes: number
}

function animeCountLabel(count: number) {
  return `${count} anime`
}

function episodeCountLabel(count: number) {
  return `${count} ${count === 1 ? 'episode' : 'episodes'}`
}

function scoreText(entry: { userScore: number }) {
  return entry.userScore > 0 ? entry.userScore.toFixed(1) : '—'
}

function formatBeatDate(iso: string | null) {
  if (!iso) return ''
  const [, month, day] = iso.split('-')
  const name = MONTH_NAMES[Number(month) - 1] ?? ''
  return `${name.slice(0, 3)} ${Number(day)}`
}

function toWatchItem(entry: RecapAnime): RecapWatchItem {
  return {
    id: entry.id,
    name: entry.name,
    director: entry.studio,
    releaseDate: entry.releaseDate,
    releaseYear: entry.releaseYear,
    plot: '',
    runtimeMinutes: entry.watchMinutes,
    imdbRating: 0,
    watched: entry.watched,
    imageUrl: entry.imageUrl,
    watchDate: entry.watchDate,
    watchYear: entry.watchYear,
    watchMonthIndex: entry.watchMonthIndex,
    userScore: entry.userScore,
    genres: entry.genres,
    productionCompany: entry.studio,
    franchises: [],
    episodesWatched: entry.episodesWatched,
  }
}

function AnimeHoursTick({
  x,
  y,
  payload,
  anime,
}: {
  x?: number
  y?: number
  payload?: { value?: string }
  anime: RecapWatchItem[]
}) {
  const entry = anime.find((item) => item.id === payload?.value)
  if (!entry || x === undefined || y === undefined) return null

  return (
    <foreignObject x={x - 22} y={y + 6} width={44} height={82}>
      <div className="recap-mp-tick">
        <RecapCover key={entry.id} name={entry.name} imageUrl={entry.imageUrl} className="recap-mp-tick-cover" />
        <span>{entry.name}</span>
      </div>
    </foreignObject>
  )
}

function AnimeHoursTooltip({ active, payload, anime }: ChartTooltipProps & { anime: RecapWatchItem[] }) {
  if (!active || !payload?.length) return null
  const datum = payload[0].payload as { id?: string } | undefined
  const entry = anime.find((item) => item.id === datum?.id)
  if (!entry) return null

  return (
    <div className="recap-tooltip">
      <p className="recap-tooltip-title">{entry.name}</p>
      <p className="recap-tooltip-line">
        <strong>{episodeCountLabel(entry.episodesWatched ?? 0)}</strong> · {formatHours(entry.runtimeMinutes)} hours
      </p>
      <p className="recap-tooltip-sub">
        {entry.director} · {entry.releaseYear ?? 'Year unknown'}
      </p>
    </div>
  )
}

function AnimeGenreTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  const slice = payload[0].payload as AnimeGenreSlice | undefined
  if (!slice) return null

  return (
    <div className="recap-tooltip">
      <p className="recap-tooltip-title">{slice.name}</p>
      <p className="recap-tooltip-line">
        <strong>{slice.hours} hours</strong> · {slice.share.toFixed(0)}% of watch time
      </p>
      {slice.count > 0 ? <p className="recap-tooltip-sub">{animeCountLabel(slice.count)}</p> : null}
    </div>
  )
}

type AnimeRecapProps = {
  anime: RecapAnime[]
  controls: ReactNode
  importError: string
  importing: boolean
  scope: RecapScope
  onScopeChange: (scope: RecapScope) => void
}

export function AnimeRecap({ anime, controls, importError, importing, scope, onScopeChange }: AnimeRecapProps) {
  const [activeHandCard, setActiveHandCard] = useState<number | null>(null)

  const yearAnime = useMemo(() => getScopedAnime(anime, scope), [anime, scope])
  const views = useMemo(() => yearAnime.map(toWatchItem), [yearAnime])
  const viewById = useMemo(() => new Map(views.map((view) => [view.id, view])), [views])
  const summary = useMemo(() => getAnimeRecapSummary(yearAnime), [yearAnime])
  const topRated = useMemo(() => getTopRatedAnime(yearAnime).map(toWatchItem), [yearAnime])
  const heroAnime = useMemo(() => {
    const top = topRated.slice(0, 7)
    if (top.length > 0) return top
    return getMostWatchedAnime(yearAnime, 7).map(toWatchItem)
  }, [topRated, yearAnime])
  const genreBreakdown = useMemo(() => getAnimeGenreBreakdown(yearAnime), [yearAnime])
  const mostWatched = useMemo(() => getMostWatchedAnime(yearAnime, 10), [yearAnime])
  const mostWatchedViews = useMemo(
    () => mostWatched.map((entry) => viewById.get(entry.id) ?? toWatchItem(entry)),
    [mostWatched, viewById],
  )
  const releasedInYear = useMemo(
    () => yearAnime.filter((entry) => entry.releaseYear === RECAP_YEAR).length,
    [yearAnime],
  )
  const eraData = useMemo<MovieEraSlice[]>(() => {
    const buckets = getAnimeReleaseEraBreakdown(yearAnime)
    const labels = getEraLabels('anime')
    const total = buckets.reduce((sum, bucket) => sum + bucket.animeCount, 0) || 1
    return buckets.map((bucket) => ({
      id: bucket.id,
      movieCount: bucket.animeCount,
      runtimeMinutes: bucket.watchMinutes,
      movies: bucket.anime.map((entry) => viewById.get(entry.id) ?? toWatchItem(entry)),
      ...labels[bucket.id],
      color: ERA_COLORS[bucket.id],
      share: (bucket.animeCount / total) * 100,
      hours: formatHours(bucket.watchMinutes),
    }))
  }, [yearAnime, viewById])
  const genreData = useMemo<AnimeGenreSlice[]>(() => {
    const top = genreBreakdown.slice(0, 6)
    const rest = genreBreakdown.slice(6)
    const combined: AnimeGenreEntry[] = [...top]
    if (rest.length > 0) {
      combined.push({
        name: 'Other',
        count: rest.reduce((sum, entry) => sum + entry.count, 0),
        watchMinutes: rest.reduce((sum, entry) => sum + entry.watchMinutes, 0),
        anime: [],
      })
    }
    const total = combined.reduce((sum, entry) => sum + entry.watchMinutes, 0) || 1
    return combined.map<AnimeGenreSlice>((entry, index) => ({
      ...entry,
      color: GENRE_COLORS[index % GENRE_COLORS.length],
      share: (entry.watchMinutes / total) * 100,
      hours: formatHours(entry.watchMinutes),
    }))
  }, [genreBreakdown])
  const rawMonths = useMemo(() => getAnimeMonthlyBreakdown(yearAnime), [yearAnime])
  const months = useMemo<MovieMonth[]>(
    () =>
      rawMonths.map((month) => ({
        monthIndex: month.monthIndex,
        label: month.label,
        name: month.name,
        count: month.count,
        runtimeMinutes: month.watchMinutes,
        movies: month.anime.map((entry) => viewById.get(entry.id) ?? toWatchItem(entry)),
      })),
    [rawMonths, viewById],
  )
  const rawSpotlights = useMemo(() => getAnimeMonthSpotlights(rawMonths), [rawMonths])
  const monthSpotlights = useMemo<MovieMonthSpotlight[]>(
    () =>
      rawSpotlights.map((spotlight: AnimeMonthSpotlight) => {
        const resolve = (entry: RecapAnime) => viewById.get(entry.id) ?? toWatchItem(entry)
        return {
          monthIndex: spotlight.monthIndex,
          label: spotlight.label,
          name: spotlight.name,
          count: spotlight.count,
          runtimeMinutes: spotlight.watchMinutes,
          ratedCount: spotlight.ratedCount,
          averageScore: spotlight.averageScore,
          timeline: spotlight.timeline.map(resolve),
          featured: spotlight.featured.map(resolve),
          usingTopFallback: spotlight.usingTopFallback,
          topRated: spotlight.topRated.map(resolve),
          longest: spotlight.longest ? resolve(spotlight.longest) : null,
          firstWatchedOn: spotlight.firstWatchedOn,
          lastWatchedOn: spotlight.lastWatchedOn,
        }
      }),
    [rawSpotlights, viewById],
  )

  if (yearAnime.length === 0) {
    return (
      <section className="recap-empty">
        <p className="recap-kicker">Nothing to recap yet</p>
        <h1>{scope === 'all' ? 'No anime watched yet.' : `No ${RECAP_YEAR} anime watched.`}</h1>
        <p>
          Paste a public MyAnimeList list link above — like <code>myanimelist.net/animelist/Beastxen</code> — and we
          build your {scope === 'all' ? 'all-time' : RECAP_YEAR} recap from it. The default list is that same link.
        </p>
        <div className="recap-empty-scope">
          <RecapScopeSwitch scope={scope} onScopeChange={onScopeChange} />
        </div>
        {controls}
        {importing ? (
          <p className="recap-import-status" role="status">
            Loading your anime list from MyAnimeList…
          </p>
        ) : null}
        {importError ? (
          <p className="recap-import-error" role="alert">
            <AlertCircle aria-hidden="true" />
            {importError}
          </p>
        ) : null}
      </section>
    )
  }

  const topGenre = genreBreakdown[0]
  const shownGenreCount = Math.min(genreBreakdown.length, 6)
  const genreLabel = genreData.map((slice) => `${slice.name}, ${slice.hours} hours`).join('; ')
  const mostWatchedLabel =
    mostWatched.length > 0
      ? mostWatched
          .map((entry) => `${entry.name}, ${formatHours(entry.watchMinutes)} hours, ${episodeCountLabel(entry.episodesWatched)}`)
          .join('; ')
      : 'No episode data'
  const monthlyLabel = months
    .filter((month) => month.count > 0)
    .map(
      (month) =>
        `${month.name}: ${animeCountLabel(month.count)} — ${month.movies.map((movie) => movie.name).join(', ')}`,
    )
    .join('; ')
  const totalHours = formatHours(summary.totalWatchMinutes)
  const maxHours = Math.max(...mostWatched.map((entry) => entry.watchMinutes / 60), 1)
  const mostWatchedChartData: AnimeChartDatum[] = mostWatched.map((entry) => ({
    id: entry.id,
    hours: Number((entry.watchMinutes / 60).toFixed(1)),
    episodes: entry.episodesWatched,
  }))

  return (
    <>
      <section className="recap-hero" aria-labelledby="recap-anime-title">
        <span className="recap-year" aria-hidden="true">
          {scope === 'all' ? 'ALL' : RECAP_YEAR}
        </span>
        <div className="recap-hero-copy">
          <div className="recap-scope-slot">
            <RecapScopeSwitch scope={scope} onScopeChange={onScopeChange} />
          </div>
          <h1 id="recap-anime-title">
            Your year,
            <br />
            <em>in full swing.</em>
          </h1>
          <p className="recap-lede">
            {animeCountLabel(summary.animeCount)} watched and {totalHours} hours across{' '}
            {episodeCountLabel(summary.totalEpisodes)}{' '}
            {scope === 'all' ? 'across all time.' : `in ${RECAP_YEAR}.`}{' '}
            {scope === 'all'
              ? `${releasedInYear} of them aired in ${RECAP_YEAR}.`
              : releasedInYear === 0
                ? `None of them aired in ${RECAP_YEAR}.`
                : `${releasedInYear} of them aired in ${RECAP_YEAR}.`}{' '}
            {summary.averageScore > 0
              ? `Across the anime you scored, you averaged ${summary.averageScore.toFixed(1)} out of 10.`
              : 'None of them have a personal score yet.'}
          </p>
          {controls}
          {importing ? (
            <p className="recap-import-status" role="status">
              Loading your anime list from MyAnimeList…
            </p>
          ) : null}
          {importError ? (
            <p className="recap-import-error" role="alert">
              <AlertCircle aria-hidden="true" />
              {importError}
            </p>
          ) : null}
        </div>

        <aside className="recap-hero-hand" aria-label="Your highest-rated anime">
          <ol
            className="recap-hand-deck"
            data-count={heroAnime.length}
            onMouseLeave={() => setActiveHandCard(null)}
          >
            {(HERO_HAND_SLOTS[heroAnime.length] ?? heroAnime.map((_, index) => index)).map((animeIndex, slotIndex) => {
              const entry = heroAnime[animeIndex]
              if (!entry) return null
              const slotOffset = slotIndex - (heroAnime.length - 1) / 2
              const cardLift = Math.round(Math.abs(slotOffset) * 4.5)
              return (
                <li
                  key={entry.id}
                  className="recap-hand-card"
                  style={
                    {
                      '--rank': animeIndex,
                      '--slot': slotOffset,
                      '--shift-y': `${cardLift}px`,
                    } as CSSProperties
                  }
                  tabIndex={0}
                  data-active={activeHandCard === animeIndex ? 'true' : undefined}
                  onClick={() => setActiveHandCard((current) => (current === animeIndex ? null : animeIndex))}
                >
                  <span className="sr-only">
                    {entry.userScore > 0 ? `Rank ${animeIndex + 1}: ` : ''}
                    {entry.name}, score {scoreText(entry)} out of 10, {episodeCountLabel(entry.episodesWatched ?? 0)} watched.
                  </span>
                  <RecapCover name={entry.name} imageUrl={entry.imageUrl} className="recap-hand-cover" />
                  <div className="recap-hand-shade" aria-hidden="true" />
                  <div className="recap-hand-meta" aria-hidden="true">
                    <div className="recap-hand-metrics">
                      <div className="recap-hand-metric">
                        <span>Episodes</span>
                        <strong>{entry.episodesWatched}</strong>
                      </div>
                      <div className="recap-hand-metric is-score">
                        <span>Score</span>
                        <strong>{scoreText(entry)}</strong>
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        </aside>
      </section>

      <section
        className="recap-stats"
        aria-label={scope === 'all' ? 'All time at a glance' : `${RECAP_YEAR} at a glance`}
      >
        <div className="recap-stat">
          <span className="recap-stat-label">Anime watched</span>
          <strong className="recap-stat-value">{summary.animeCount}</strong>
          <span className="recap-stat-note">{scope === 'all' ? 'all time' : `in ${RECAP_YEAR}`}</span>
        </div>
        <div className="recap-stat">
          <span className="recap-stat-label">Hours watched</span>
          <strong className="recap-stat-value">{totalHours}</strong>
          <span className="recap-stat-note">across {episodeCountLabel(summary.totalEpisodes)}</span>
        </div>
        <div className="recap-stat">
          <span className="recap-stat-label">Average score</span>
          <strong className="recap-stat-value">{summary.averageScore.toFixed(1)}</strong>
          <span className="recap-stat-note">out of 10</span>
        </div>
        <div className="recap-stat">
          <span className="recap-stat-label">Top genre</span>
          <strong className="recap-stat-value is-text">{topGenre?.name ?? '—'}</strong>
          <span className="recap-stat-note">
            {topGenre
              ? `${formatHours(topGenre.watchMinutes)} hours across ${animeCountLabel(topGenre.count)}`
              : 'No genre data'}
          </span>
        </div>
      </section>

      <section className="recap-section" aria-labelledby="recap-anime-favorites-title">
        <header className="recap-section-head">
          <p className="recap-kicker">The favorites</p>
          <h2 id="recap-anime-favorites-title">Your highest-rated anime.</h2>
          <p>
            Every score you gave anime watched {scope === 'all' ? 'across all time' : `in ${RECAP_YEAR}`}, ranked
            highest first. Bar length maps to your score, and the arrows page through 10 anime at a time.
          </p>
        </header>
        <MovieScorecard movies={topRated} kind="anime" scope={scope} />
      </section>

      <ReleaseEraSection
        eraData={eraData}
        totalMovies={summary.animeCount}
        releasedInYear={releasedInYear}
        kind="anime"
        scope={scope}
      />

      <section className="recap-section" aria-labelledby="recap-anime-hours-title">
        <header className="recap-section-head">
          <p className="recap-kicker">Time well spent</p>
          <h2 id="recap-anime-hours-title">Where your hours went.</h2>
          <p>
            Your most-watched anime {scope === 'all' ? 'of all time' : 'of the year'}, ranked by hours watched.
          </p>
        </header>
        <div className="recap-card recap-chart-card">
          <div className="recap-card-head">
            <div>
              <h3>Hours by anime</h3>
              <p>Top {mostWatched.length} anime, sorted by hours watched</p>
            </div>
            <span className="recap-card-badge is-accent">{totalHours} hrs total</span>
          </div>
          <div
            className="recap-mp-chart"
            role="img"
            aria-label={`Column chart of most-watched anime, sorted by hours watched: ${mostWatchedLabel}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={mostWatchedChartData}
                margin={{ top: 24, right: 4, left: 4, bottom: 4 }}
                barCategoryGap="8%"
              >
                <YAxis hide domain={[0, Number((maxHours * 1.18).toFixed(1))]} />
                <XAxis
                  dataKey="id"
                  type="category"
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  height={82}
                  tick={<AnimeHoursTick anime={mostWatchedViews} />}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                  content={<AnimeHoursTooltip anime={mostWatchedViews} />}
                />
                <Bar dataKey="hours" radius={[7, 7, 2, 2]} maxBarSize={38} isAnimationActive={false}>
                  {mostWatchedChartData.map((entry, index) => (
                    <Cell
                      key={entry.id}
                      fill={index === 0 ? '#d7f35f' : '#78a9f2'}
                      fillOpacity={index === 0 ? 1 : Math.max(0.45, 0.9 - index * 0.05)}
                    />
                  ))}
                  <LabelList
                    dataKey="hours"
                    position="top"
                    offset={8}
                    fill="#f1f3f5"
                    fontSize={10}
                    fontWeight={700}
                    formatter={(value: ReactNode) => `${value}h`}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="recap-mp-mobile" aria-label={`Most-watched anime by hours watched: ${mostWatchedLabel}`}>
            {mostWatched.map((entry, index) => (
              <li key={entry.id}>
                <RecapCover name={entry.name} imageUrl={entry.imageUrl} className="recap-mp-mobile-cover" />
                <div className="recap-mp-mobile-main">
                  <div className="recap-mp-mobile-top">
                    <span className="recap-mp-mobile-name">{entry.name}</span>
                    <strong>{formatHours(entry.watchMinutes)}h</strong>
                  </div>
                  <div className="recap-mp-mobile-track" aria-hidden="true">
                    <span
                      className={index === 0 ? 'is-top' : undefined}
                      style={{
                        width: `${Math.max(5, (entry.watchMinutes / 60 / maxHours) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="recap-section" aria-labelledby="recap-anime-genres-title">
        <header className="recap-section-head">
          <p className="recap-kicker">Taste check</p>
          <h2 id="recap-anime-genres-title">The genres you lived in.</h2>
          <p>
            Each anime is grouped by its first-listed genre, so the hours add up to your{' '}
            {scope === 'all' ? 'full watch history' : 'full year'}.
          </p>
        </header>
        <div className="recap-card recap-chart-card recap-genre-card">
          <div className="recap-card-head">
            <div>
              <h3>Hours by main genre</h3>
              <p>Share of your {totalHours} hours</p>
            </div>
            <span className="recap-card-badge">Top {shownGenreCount}</span>
          </div>
          {genreData.length === 0 ? (
            <p className="recap-month-empty-note">
              No genres were found for these anime yet. Import a CSV with a genres column or add a few titles so
              MyAnimeList can fill them in.
            </p>
          ) : (
            <div className="recap-genre-layout">
              <div className="recap-donut-wrap">
                <div
                  role="img"
                  aria-label={`Donut chart of anime genres by hours: ${genreLabel}`}
                  className="recap-donut-chart"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip content={<AnimeGenreTooltip />} wrapperStyle={{ zIndex: 8 }} />
                      <Pie
                        data={genreData}
                        dataKey="watchMinutes"
                        nameKey="name"
                        innerRadius="68%"
                        outerRadius="92%"
                        paddingAngle={3}
                        cornerRadius={5}
                        stroke="#17191f"
                        strokeWidth={2}
                        isAnimationActive={false}
                      >
                        {genreData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="recap-donut-center" aria-hidden="true">
                  <strong>{totalHours}</strong>
                  <span>hours</span>
                </div>
              </div>
              <ul className="recap-genre-legend">
                {genreData.map((slice) => (
                  <li key={slice.name}>
                    <span className="recap-genre-dot" style={{ backgroundColor: slice.color }} aria-hidden="true" />
                    <span className="recap-genre-name">{slice.name}</span>
                    <span className="recap-genre-hours">
                      <strong>{slice.hours}h</strong> · {slice.share.toFixed(0)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className="recap-section" aria-labelledby="recap-anime-months-title">
        <header className="recap-section-head">
          <p className="recap-kicker">Month by month</p>
          <h2 id="recap-anime-months-title">
            {scope === 'all' ? 'How it all unfolded.' : 'How the year unfolded.'}
          </h2>
          <p>
            Every month is one column sized by how many anime you watched, with posters stacked at the same size. When
            a month has more than 5 anime, the rest fold into Other — hover a poster for details.
            {scope === 'year' ? ' Below the chart, flip through the months one at a time.' : ''}
          </p>
        </header>
        <div className="recap-card recap-chart-card recap-month-chart-card">
          <div className="recap-card-head">
            <div>
              <h3>Anime watched by month</h3>
            </div>
            <span className="recap-card-badge">{animeCountLabel(summary.animeCount)}</span>
          </div>
          <MovieMonthPosterChart
            months={months}
            kind="anime"
            ariaLabel={`Poster chart of anime watched by month: ${monthlyLabel}`}
          />
        </div>

        {scope === 'year' ? <MovieMonthCarousel months={monthSpotlights} kind="anime" /> : null}
      </section>
    </>
  )
}
