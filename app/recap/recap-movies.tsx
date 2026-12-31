'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { AlertCircle, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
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
  formatRuntime,
  getFranchiseBreakdown,
  getMovieGenreBreakdown,
  getMovieMonthSpotlights,
  getMovieMonthlyBreakdown,
  getMovieRecapSummary,
  getMovieReleaseEraBreakdown,
  getProductionCompanyBreakdown,
  getScopedMovies,
  getTopRatedMovies,
  MONTH_NAMES,
  MOVIE_CSV_COLUMNS,
  RECAP_YEAR,
  RECENT_RELEASE_WINDOW_YEARS,
  type FranchiseEntry,
  type MovieEraBucket,
  type MovieGenreEntry,
  type MovieMonth,
  type MovieMonthSpotlight,
  type ProductionCompanyEntry,
  type RecapMovie,
  type RecapScope,
  type ReleaseEraId,
} from '../../lib/recap'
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

export type RecapKind = 'movie' | 'anime'

export type RecapWatchItem = RecapMovie & { episodesWatched?: number }

function movieCountLabel(count: number) {
  return `${count} ${count === 1 ? 'movie' : 'movies'}`
}

function watchCountLabel(count: number, kind: RecapKind) {
  if (kind === 'anime') return `${count} anime`
  return movieCountLabel(count)
}

function episodeCountLabel(count: number) {
  return `${count} ${count === 1 ? 'episode' : 'episodes'}`
}

function formatBeatDate(iso: string | null) {
  if (!iso) return ''
  const [, month, day] = iso.split('-')
  const name = MONTH_NAMES[Number(month) - 1] ?? ''
  return `${name.slice(0, 3)} ${Number(day)}`
}

function scoreText(movie: RecapMovie) {
  return movie.userScore > 0 ? movie.userScore.toFixed(1) : '—'
}

type TooltipPayloadItem = { payload?: unknown }
type ChartTooltipProps = { active?: boolean; payload?: TooltipPayloadItem[] }

export const ERA_COLORS: Record<ReleaseEraId, string> = {
  'this-year': '#d7f35f',
  recent: '#78a9f2',
  older: '#55606f',
  unknown: '#363c46',
}

export const ERA_LABELS: Record<ReleaseEraId, { name: string; range: string }> = {
  'this-year': { name: 'This year', range: `Released in ${RECAP_YEAR}` },
  recent: { name: 'Last 7 years', range: `${RECAP_YEAR - RECENT_RELEASE_WINDOW_YEARS}–${RECAP_YEAR - 1}` },
  older: { name: 'Older films', range: `${RECAP_YEAR - RECENT_RELEASE_WINDOW_YEARS - 1} or earlier` },
  unknown: { name: 'No release date', range: 'Missing from the CSV' },
}

export function getEraLabels(kind: RecapKind): Record<ReleaseEraId, { name: string; range: string }> {
  if (kind === 'movie') return ERA_LABELS
  return {
    'this-year': { name: 'This year', range: `Aired in ${RECAP_YEAR}` },
    recent: { name: 'Last 7 years', range: `${RECAP_YEAR - RECENT_RELEASE_WINDOW_YEARS}–${RECAP_YEAR - 1}` },
    older: { name: 'Older anime', range: `${RECAP_YEAR - RECENT_RELEASE_WINDOW_YEARS - 1} or earlier` },
    unknown: { name: 'No air date', range: 'Missing from the CSV' },
  }
}

export type MovieEraSlice = MovieEraBucket & {
  name: string
  range: string
  color: string
  share: number
  hours: string
}

const ERA_TIP_WIDTH = 244
const ERA_TIP_HALF_HEIGHT = 118
const ERA_TIP_MAX_MOVIES = 5

function MovieEraChart({
  data,
  totalMovies,
  kind = 'movie',
  scope = 'year',
}: {
  data: MovieEraSlice[]
  totalMovies: number
  kind?: RecapKind
  scope?: RecapScope
}) {
  const layoutRef = useRef<HTMLDivElement>(null)
  const tipId = useId()
  const [hover, setHover] = useState<{ id: ReleaseEraId; left: number; top: number; width: number } | null>(null)
  const active = hover ? data.find((slice) => slice.id === hover.id) ?? null : null
  const countLabel = (count: number) => watchCountLabel(count, kind)
  const subjectPlural = kind === 'anime' ? 'anime' : 'movies'

  function placeTip(id: ReleaseEraId, clientX: number, clientY: number) {
    const layout = layoutRef.current
    if (!layout) return
    const bounds = layout.getBoundingClientRect()
    if (bounds.width <= 0 || bounds.height <= 0) return
    const width = Math.min(ERA_TIP_WIDTH, bounds.width)
    const left = Math.min(Math.max(clientX - bounds.left + 16, 0), Math.max(bounds.width - width, 0))
    const top = Math.min(
      Math.max(clientY - bounds.top, ERA_TIP_HALF_HEIGHT),
      Math.max(bounds.height - ERA_TIP_HALF_HEIGHT, ERA_TIP_HALF_HEIGHT),
    )
    setHover({ id, left, top, width })
  }

  function placeTipOnElement(id: ReleaseEraId, element: HTMLElement) {
    const rect = element.getBoundingClientRect()
    placeTip(id, rect.left + rect.width * 0.6, rect.top + rect.height / 2)
  }

  return (
    <div ref={layoutRef} className="recap-era-layout" onMouseLeave={() => setHover(null)}>
      <div className="recap-era-donut">
        <div
          className="recap-donut-chart"
          role="img"
          aria-label={`Donut chart of when your ${subjectPlural} were released: ${data
            .map((slice) => `${slice.name}, ${slice.share.toFixed(0)} percent, ${countLabel(slice.movieCount)}`)
            .join('; ')}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="movieCount"
                nameKey="name"
                innerRadius="68%"
                outerRadius="92%"
                paddingAngle={3}
                cornerRadius={6}
                stroke="#17191f"
                strokeWidth={2}
                isAnimationActive={false}
                onMouseEnter={(_, index, event) => {
                  const slice = data[index]
                  if (slice) placeTip(slice.id, event.clientX, event.clientY)
                }}
                onMouseLeave={() => setHover(null)}
              >
                {data.map((slice) => (
                  <Cell key={slice.id} fill={slice.color} fillOpacity={active && active.id !== slice.id ? 0.3 : 1} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="recap-donut-center" aria-hidden="true">
          <strong>{active ? `${active.share.toFixed(0)}%` : totalMovies}</strong>
          <span>{active ? active.name : `${subjectPlural} watched`}</span>
        </div>
      </div>

      <ul className="recap-era-legend">
        {data.map((slice) => {
          const isActive = active?.id === slice.id
          return (
            <li key={slice.id}>
              <button
                type="button"
                className={`recap-era-row${isActive ? ' is-active' : ''}`}
                aria-describedby={isActive ? tipId : undefined}
                onMouseEnter={(event) => placeTip(slice.id, event.clientX, event.clientY)}
                onMouseLeave={() => setHover((current) => (current?.id === slice.id ? null : current))}
                onFocus={(event) => placeTipOnElement(slice.id, event.currentTarget)}
                onBlur={() => setHover((current) => (current?.id === slice.id ? null : current))}
                onClick={(event) => placeTipOnElement(slice.id, event.currentTarget)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setHover(null)
                }}
              >
                <span className="recap-era-dot" style={{ backgroundColor: slice.color }} aria-hidden="true" />
                <span className="recap-era-copy">
                  <strong>{slice.name}</strong>
                  <span>
                    {slice.range} · {countLabel(slice.movieCount)}
                  </span>
                </span>
                <span className="recap-era-share">{slice.share.toFixed(0)}%</span>
              </button>
            </li>
          )
        })}
      </ul>

      {hover && active ? (
        <div
          id={tipId}
          role="tooltip"
          className="recap-era-tip"
          style={{ left: hover.left, top: hover.top, width: hover.width }}
        >
          <p className="recap-era-tip-title">{active.name}</p>
          <p className="recap-era-tip-line">
            <strong>{active.share.toFixed(0)}%</strong> of your {scope === 'all' ? subjectPlural : `${RECAP_YEAR} ${subjectPlural}`}{' '}
            · {countLabel(active.movieCount)}
          </p>
          <p className="recap-era-tip-line">
            {active.hours} hours of {kind === 'anime' ? 'watch time' : 'runtime'} in this group
          </p>
          <ul className="recap-era-tip-games">
            {active.movies.slice(0, ERA_TIP_MAX_MOVIES).map((movie) => (
              <li key={movie.id}>
                <RecapCover name={movie.name} imageUrl={movie.imageUrl} className="recap-era-tip-cover" />
                <span>{movie.name}</span>
                <strong>{scoreText(movie)}</strong>
              </li>
            ))}
          </ul>
          {active.movieCount > ERA_TIP_MAX_MOVIES ? (
            <p className="recap-era-tip-more">+ {active.movieCount - ERA_TIP_MAX_MOVIES} more in this group</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

const SCORECARD_PAGE_SIZE = 10

export function MovieScorecard({
  movies,
  kind = 'movie',
  scope = 'year',
}: {
  movies: RecapWatchItem[]
  kind?: RecapKind
  scope?: RecapScope
}) {
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(movies.length / SCORECARD_PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const start = currentPage * SCORECARD_PAGE_SIZE
  const visible = movies.slice(start, start + SCORECARD_PAGE_SIZE)
  const firstRank = start + 1
  const lastRank = start + visible.length
  const hasPager = pageCount > 1
  const subjectPlural = kind === 'anime' ? 'anime' : 'movies'

  return (
    <div className="recap-card recap-fav-card">
      <div className="recap-card-head">
        <div>
          <h3>The scorecard</h3>
          <p>Ranked by your personal score{movies[0] ? ` · #1 is ${movies[0].name}` : ''}</p>
        </div>
        <div className="recap-fav-controls">
          <span className="recap-card-badge">{movies.length} scored</span>
          {hasPager ? (
            <div className="recap-fav-pager">
              <button
                type="button"
                className="recap-month-arrow"
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage === 0}
                aria-label={`Previous 10 ${subjectPlural}`}
              >
                <ChevronLeft aria-hidden="true" />
              </button>
              <span className="recap-fav-page" aria-live="polite">
                {firstRank}–{lastRank} of {movies.length}
              </span>
              <button
                type="button"
                className="recap-month-arrow"
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage >= pageCount - 1}
                aria-label={`Next 10 ${subjectPlural}`}
              >
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {visible.length === 0 ? (
        <p className="recap-month-empty-note">
          No {subjectPlural} watched {scope === 'all' ? 'so far' : `in ${RECAP_YEAR}`} have a personal score yet.
        </p>
      ) : (
        <ol
          key={currentPage}
          className="recap-fav-list"
          aria-label={
            visible.length > 0 ? `Scored ${subjectPlural}, ranks ${firstRank} to ${lastRank}` : `No scored ${subjectPlural}`
          }
        >
          {visible.map((movie, index) => {
            const rank = start + index + 1
            return (
              <li key={movie.id} className="recap-fav-row" style={{ '--delay': `${index * 45}ms` } as CSSProperties}>
                <span className="recap-fav-rank" aria-label={`Rank ${rank}`}>
                  {String(rank).padStart(2, '0')}
                </span>
                <RecapCover name={movie.name} imageUrl={movie.imageUrl} className="recap-fav-cover" />
                <div className="recap-fav-main">
                  <div className="recap-fav-title-row">
                    <div className="recap-fav-copy">
                      <h4>{movie.name}</h4>
                      <p>
                        {movie.director} · {movie.releaseYear ?? 'Year unknown'} ·{' '}
                        {kind === 'anime'
                          ? episodeCountLabel(movie.episodesWatched ?? 0)
                          : formatRuntime(movie.runtimeMinutes)}
                      </p>
                    </div>
                    <span className="recap-fav-score" aria-label={`Scored ${movie.userScore.toFixed(1)} out of 10`}>
                      {movie.userScore.toFixed(1)}
                    </span>
                  </div>
                  <div className="recap-fav-track" aria-hidden="true">
                    <span
                      className={`recap-fav-fill${movie.userScore >= 9 ? ' is-top' : ''}`}
                      style={{ width: `${movie.userScore * 10}%` }}
                    />
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

export function ReleaseEraSection({
  eraData,
  totalMovies,
  releasedInYear,
  kind = 'movie',
  scope = 'year',
}: {
  eraData: MovieEraSlice[]
  totalMovies: number
  releasedInYear: number
  kind?: RecapKind
  scope?: RecapScope
}) {
  const isAnime = kind === 'anime'
  const subjectPlural = isAnime ? 'anime' : 'movies'
  return (
    <section className="recap-section" aria-labelledby={`recap-${kind === 'anime' ? 'anime' : 'movies'}-era-title`}>
      <header className="recap-section-head">
        <p className="recap-kicker">Release radar</p>
        <h2 id={`recap-${kind === 'anime' ? 'anime' : 'movies'}-era-title`}>New releases, or a deep watchlist?</h2>
        <p>
          Every {isAnime ? 'anime' : 'movie'} you watched {scope === 'all' ? 'across all time' : `in ${RECAP_YEAR}`},
          grouped by when it first came out: this year&apos;s releases, the last {RECENT_RELEASE_WINDOW_YEARS} years, and
          everything older. Hover a slice — or a row — to see the {subjectPlural} in that group.
        </p>
      </header>
      <div className="recap-card recap-chart-card recap-era-card">
        <div className="recap-card-head">
          <div>
            <h3>{isAnime ? 'When your anime aired' : 'When your movies were released'}</h3>
            <p>
              Share of the {watchCountLabel(totalMovies, kind)} watched{' '}
              {scope === 'all' ? 'across all time' : `in ${RECAP_YEAR}`}
            </p>
          </div>
          <span className="recap-card-badge is-accent">
            {scope === 'all'
              ? `${watchCountLabel(totalMovies, kind)} total`
              : `${releasedInYear}/${totalMovies} ${isAnime ? 'aired' : 'released'} in ${RECAP_YEAR}`}
          </span>
        </div>
        <MovieEraChart data={eraData} totalMovies={totalMovies} kind={kind} scope={scope} />
      </div>
    </section>
  )
}

type FranchiseChartRow = { id: string; count: number; franchise: FranchiseEntry }

function FranchiseTick({ x, y, payload, rows }: { x?: number; y?: number; payload?: { value?: string }; rows: FranchiseChartRow[] }) {
  const row = rows.find((item) => item.id === payload?.value)
  const topMovie = row?.franchise.movies[0]
  if (!row || !topMovie || x === undefined || y === undefined) return null

  return (
    <foreignObject x={x - 27} y={y + 6} width={54} height={82}>
      <div className="recap-mp-tick">
        <RecapCover name={topMovie.name} imageUrl={topMovie.imageUrl} className="recap-mp-tick-cover" />
        <span>{row.franchise.name}</span>
      </div>
    </foreignObject>
  )
}

function FranchiseTooltip({ active, payload, rows }: ChartTooltipProps & { rows: FranchiseChartRow[] }) {
  if (!active || !payload?.length) return null
  const datum = payload[0].payload as { id?: string } | undefined
  const row = rows.find((item) => item.id === datum?.id)
  if (!row) return null
  const { franchise } = row
  const names = franchise.movies.map((movie) => movie.name)
  const listed = names.slice(0, 4).join(', ')
  const more = names.length > 4 ? ` +${names.length - 4} more` : ''

  return (
    <div className="recap-tooltip">
      <p className="recap-tooltip-title">{franchise.name}</p>
      <p className="recap-tooltip-line">
        <strong>{movieCountLabel(franchise.count)} watched</strong>
        {franchise.averageScore > 0 ? ` · avg score ${franchise.averageScore.toFixed(1)}` : ''}
      </p>
      <p className="recap-tooltip-sub">
        {listed}
        {more}
      </p>
    </div>
  )
}

const MOBILE_FRANCHISE_COVERS_MAX = 10

function FranchiseChart({ franchises }: { franchises: FranchiseEntry[] }) {
  const rows = useMemo<FranchiseChartRow[]>(
    () => franchises.map((franchise, index) => ({ id: `franchise-${index}`, count: franchise.count, franchise })),
    [franchises],
  )
  if (rows.length === 0) {
    return <p className="recap-month-empty-note">No franchises found in this CSV.</p>
  }

  const maxCount = Math.max(...rows.map((row) => row.count), 1)
  const listed = franchises.slice(0, MOBILE_FRANCHISE_COVERS_MAX)
  const franchiseLabel = rows
    .map((row) => `${row.franchise.name}, ${movieCountLabel(row.franchise.count)}`)
    .join('; ')

  return (
    <>
      <div className="recap-mp-chart" role="img" aria-label={`Column chart of movies by franchise: ${franchiseLabel}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 24, right: 4, left: 4, bottom: 4 }} barCategoryGap="8%">
            <YAxis hide domain={[0, Math.ceil(maxCount * 1.22)]} />
            <XAxis
              dataKey="id"
              type="category"
              tickLine={false}
              axisLine={false}
              interval={0}
              height={82}
              padding={{ left: 20, right: 20 }}
              tick={<FranchiseTick rows={rows} />}
            />
            <Tooltip
              cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
              content={<FranchiseTooltip rows={rows} />}
            />
            <Bar dataKey="count" radius={[7, 7, 2, 2]} maxBarSize={38} isAnimationActive={false}>
              {rows.map((row, index) => (
                <Cell
                  key={row.id}
                  fill={index === 0 ? '#d7f35f' : '#78a9f2'}
                  fillOpacity={index === 0 ? 1 : Math.max(0.45, 0.9 - index * 0.05)}
                />
              ))}
              <LabelList
                dataKey="count"
                position="top"
                offset={8}
                fill="#f1f3f5"
                fontSize={10}
                fontWeight={700}
                formatter={(value: ReactNode) => `${value}`}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="recap-mp-mobile" aria-label={`Movies by franchise: ${franchiseLabel}`}>
        {listed.map((franchise, index) => {
          const topMovie = franchise.movies[0]
          return (
            <li key={franchise.name}>
              {topMovie ? (
                <RecapCover name={topMovie.name} imageUrl={topMovie.imageUrl} className="recap-mp-mobile-cover" />
              ) : null}
              <div className="recap-mp-mobile-main">
                <div className="recap-mp-mobile-top">
                  <span className="recap-mp-mobile-name">{franchise.name}</span>
                  <strong>{franchise.count}</strong>
                </div>
                <div className="recap-mp-mobile-track" aria-hidden="true">
                  <span
                    className={index === 0 ? 'is-top' : undefined}
                    style={{ width: `${Math.max(5, (franchise.count / maxCount) * 100)}%` }}
                  />
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

type MovieGenreSlice = MovieGenreEntry & { color: string; share: number }

function MovieGenreTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  const slice = payload[0].payload as MovieGenreSlice | undefined
  if (!slice) return null

  return (
    <div className="recap-tooltip">
      <p className="recap-tooltip-title">{slice.name}</p>
      <p className="recap-tooltip-line">
        <strong>{movieCountLabel(slice.count)}</strong> · {slice.share.toFixed(0)}% of movies watched
      </p>
    </div>
  )
}

const MONTH_POSTER_SLOTS = 5

type PosterHover = {
  key: string
  month: MovieMonth
  movie: RecapMovie | null
  others: RecapMovie[]
  left: number
  top: number
  below: boolean
}

export function MovieMonthPosterChart({
  months,
  ariaLabel,
  kind = 'movie',
}: {
  months: MovieMonth[]
  ariaLabel: string
  kind?: RecapKind
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const tooltipId = useId()
  const [hovered, setHovered] = useState<PosterHover | null>(null)

  function showTip(month: MovieMonth, movie: RecapMovie | null, others: RecapMovie[], target: HTMLElement) {
    const container = containerRef.current
    if (!container) return
    const bounds = container.getBoundingClientRect()
    const tile = target.getBoundingClientRect()
    if (bounds.width <= 0 || bounds.height <= 0) return

    const centerX = tile.left + tile.width / 2 - bounds.left
    const centerY = tile.top + tile.height / 2 - bounds.top
    const tipHalf = Math.min(76, Math.max(bounds.width / 2 - 8, 0))

    setHovered({
      key: `${month.monthIndex}-${movie?.id ?? 'other'}`,
      month,
      movie,
      others,
      left: Math.min(Math.max(centerX, tipHalf + 4), Math.max(bounds.width - tipHalf - 4, tipHalf + 4)),
      top: centerY,
      below: centerY < 150,
    })
  }

  return (
    <div
      ref={containerRef}
      className="recap-poster-chart"
      role="group"
      aria-label={ariaLabel}
      onMouseLeave={() => setHovered(null)}
      onClick={() => setHovered(null)}
    >
      {months.map((month) => {
        const isEmpty = month.count === 0
        const ranked = [...month.movies].sort(
          (first, second) => second.userScore - first.userScore || first.name.localeCompare(second.name),
        )
        const fitsAll = ranked.length <= MONTH_POSTER_SLOTS
        const visible = fitsAll ? ranked : ranked.slice(0, MONTH_POSTER_SLOTS - 1)
        const overflow = month.movies.filter((movie) => !visible.includes(movie))

        return (
          <div key={month.monthIndex} className="recap-poster-col">
            <div className={`recap-poster-col-track${isEmpty ? ' is-empty' : ''}`}>
              {isEmpty ? null : (
                <div className="recap-poster-stack">
                  <span className="recap-poster-col-count">{month.count}</span>
                  {visible.map((movie) => {
                    const key = `${month.monthIndex}-${movie.id}`
                    const isOpen = hovered?.key === key
                    return (
                      <button
                        key={movie.id}
                        type="button"
                        className={`recap-poster-tile${isOpen ? ' is-open' : ''}`}
                        aria-label={`${movie.name}, ${movie.userScore > 0 ? `score ${movie.userScore.toFixed(1)}` : 'unrated'}, watched ${formatBeatDate(movie.watchDate)} in ${month.name}`}
                        aria-describedby={isOpen ? tooltipId : undefined}
                        onMouseEnter={(event) => showTip(month, movie, [], event.currentTarget)}
                        onFocus={(event) => showTip(month, movie, [], event.currentTarget)}
                        onBlur={() => setHovered(null)}
                        onClick={(event) => {
                          event.stopPropagation()
                          showTip(month, movie, [], event.currentTarget)
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') setHovered(null)
                        }}
                      >
                        <RecapCover name={movie.name} imageUrl={movie.imageUrl} className="recap-poster-img" />
                      </button>
                    )
                  })}
                  {overflow.length > 0 ? (
                    <button
                      type="button"
                      className={`recap-poster-tile is-other${hovered?.key === `${month.monthIndex}-other` ? ' is-open' : ''}`}
                      aria-label={`Other in ${month.name}: ${watchCountLabel(overflow.length, kind)}`}
                      aria-describedby={hovered?.key === `${month.monthIndex}-other` ? tooltipId : undefined}
                      onMouseEnter={(event) => showTip(month, null, overflow, event.currentTarget)}
                      onFocus={(event) => showTip(month, null, overflow, event.currentTarget)}
                      onBlur={() => setHovered(null)}
                      onClick={(event) => {
                        event.stopPropagation()
                        showTip(month, null, overflow, event.currentTarget)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') setHovered(null)
                      }}
                    >
                      <strong>+{overflow.length}</strong>
                      <span>more</span>
                    </button>
                  ) : null}
                </div>
              )}
            </div>
            <span className="recap-poster-col-label">{month.label}</span>
          </div>
        )
      })}
      {hovered ? (
        <div
          id={tooltipId}
          role="tooltip"
          className={`recap-treemap-tip is-cover recap-poster-tip ${hovered.below ? 'is-below' : 'is-above'}`}
          style={{ left: hovered.left, top: hovered.top }}
        >
          {hovered.movie ? (
            <>
              <div className="recap-month-tip-media">
                <RecapCover name={hovered.movie.name} imageUrl={hovered.movie.imageUrl} className="recap-month-tip-cover" />
                <span className="recap-month-tip-shade" aria-hidden="true" />
                <span className="recap-month-tip-playtime">{scoreText(hovered.movie)}</span>
                <span className="recap-month-tip-share">{hovered.month.name}</span>
              </div>
              <div className="recap-poster-tip-body">
                <p className="recap-treemap-tip-title">{hovered.movie.name}</p>
                <p className="recap-treemap-tip-line">
                  {kind === 'anime'
                    ? `${hovered.movie.director} · ${episodeCountLabel((hovered.movie as RecapWatchItem).episodesWatched ?? 0)}`
                    : `${hovered.movie.director} · ${formatRuntime(hovered.movie.runtimeMinutes)}`}
                </p>
                <p className="recap-treemap-tip-line">
                  {kind === 'anime' ? 'Finished' : 'Watched'} {formatBeatDate(hovered.movie.watchDate)}
                </p>
              </div>
            </>
          ) : (
            <div className="recap-poster-tip-body">
              <p className="recap-treemap-tip-title">
                {hovered.month.name} · Other
              </p>
              <p className="recap-treemap-tip-line">
                <strong>{watchCountLabel(hovered.others.length, kind)}</strong> didn&apos;t fit in the stack
              </p>
              <ul className="recap-treemap-tip-list">
                {hovered.others.map((movie) => (
                  <li key={movie.id}>
                    <span>{movie.name}</span>
                    <strong>{scoreText(movie)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

type MovieMonthStatKind = 'count' | 'score'

function MovieMonthStatCell({
  kind,
  month,
  open,
  onOpen,
  onClose,
  subject = 'movie',
}: {
  kind: MovieMonthStatKind
  month: MovieMonthSpotlight
  open: boolean
  onOpen: () => void
  onClose: () => void
  subject?: RecapKind
}) {
  const popoverId = useId()
  const isCount = kind === 'count'
  const isAnime = subject === 'anime'
  const rows = [...month.timeline].sort((first, second) =>
    isCount
      ? second.runtimeMinutes - first.runtimeMinutes || first.name.localeCompare(second.name)
      : second.userScore - first.userScore || first.name.localeCompare(second.name),
  )
  const average = month.averageScore > 0 ? month.averageScore.toFixed(1) : '—'
  const movieCount = month.timeline.length

  useEffect(() => {
    if (!open) return
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  return (
    <div
      className={`recap-month-overview-cell is-hoverable${isCount ? '' : ' is-score'}${open ? ' is-open' : ''}`}
      onMouseEnter={onOpen}
      onMouseLeave={(event) => {
        if (!event.currentTarget.contains(document.activeElement)) onClose()
      }}
    >
      <button
        type="button"
        className="recap-month-stat"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={onOpen}
        onFocus={onOpen}
        onBlur={onClose}
      >
        <span className="recap-month-overview-label">
          {isCount ? (isAnime ? 'Anime watched' : 'Movies watched') : 'Average score'}
        </span>
        <span className="recap-month-overview-value">{isCount ? movieCount : average}</span>
        {isCount ? (
          <span className="recap-month-overview-note">
            {watchCountLabel(movieCount, subject)} watched
            <span className="recap-month-overview-subnote">
              {formatHours(month.runtimeMinutes)} hrs {isAnime ? 'watched' : 'runtime'}
            </span>
          </span>
        ) : (
          <span className="recap-month-overview-note">
            {isAnime
              ? `${month.ratedCount} scored anime`
              : month.ratedCount === 1
                ? '1 scored movie'
                : `${month.ratedCount} scored movies`}
          </span>
        )}
      </button>
      <div id={popoverId} role="tooltip" className="recap-month-stat-popover">
        <div className="recap-month-stat-popover-inner">
          <p className="recap-month-stat-popover-title">
            {month.name} · {isCount ? (isAnime ? 'Watch time by anime' : 'Runtime by movie') : isAnime ? 'Scores by anime' : 'Scores by movie'}
          </p>
          <ul>
            {rows.map((movie) => (
              <li key={movie.id}>
                <span>{movie.name}</span>
                <strong className={!isCount && movie.userScore <= 0 ? 'is-unrated' : undefined}>
                  {isCount ? formatRuntime(movie.runtimeMinutes) : scoreText(movie)}
                </strong>
              </li>
            ))}
          </ul>
          <p className="recap-month-stat-popover-total">
            <span>
              {isCount
                ? `Total across ${watchCountLabel(movieCount, subject)}`
                : isAnime
                  ? 'Average of scored anime'
                  : 'Average of scored movies'}
            </span>
            <strong>{isCount ? formatRuntime(month.runtimeMinutes) : average}</strong>
          </p>
        </div>
      </div>
    </div>
  )
}

export function MovieMonthCarousel({
  months,
  kind = 'movie',
}: {
  months: MovieMonthSpotlight[]
  kind?: RecapKind
}) {
  const isAnime = kind === 'anime'
  const [activeIndex, setActiveIndex] = useState(() => {
    const firstWatched = months.findIndex((month) => month.count > 0)
    return firstWatched >= 0 ? firstWatched : 0
  })
  const [openStat, setOpenStat] = useState<MovieMonthStatKind | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const pickerId = useId()
  const panelId = `${pickerId}-panel`
  const active = months[Math.min(activeIndex, months.length - 1)]

  if (!active) return null

  const previous = months[activeIndex - 1]
  const next = months[activeIndex + 1]
  const dateRange =
    active.firstWatchedOn && active.lastWatchedOn && active.firstWatchedOn !== active.lastWatchedOn
      ? `${formatBeatDate(active.firstWatchedOn)} – ${formatBeatDate(active.lastWatchedOn)}`
      : formatBeatDate(active.firstWatchedOn)

  function selectMonth(index: number, focusTab = false) {
    const bounded = Math.min(Math.max(index, 0), months.length - 1)
    setActiveIndex(bounded)
    setOpenStat(null)
    if (focusTab) tabRefs.current[bounded]?.focus()
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const lastIndex = months.length - 1
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      selectMonth(index === lastIndex ? 0 : index + 1, true)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      selectMonth(index === 0 ? lastIndex : index - 1, true)
    } else if (event.key === 'Home') {
      event.preventDefault()
      selectMonth(0, true)
    } else if (event.key === 'End') {
      event.preventDefault()
      selectMonth(lastIndex, true)
    }
  }

  return (
    <section className="recap-month-carousel" aria-roledescription="carousel" aria-label="Month by month highlights">
      <header className="recap-month-carousel-head">
        <div>
          <p className="recap-month-step">
            Month {active.monthIndex + 1} of {months.length}
          </p>
          <h3>{active.name}</h3>
          <p className="recap-month-range">
            {active.timeline.length > 0
              ? `${watchCountLabel(active.timeline.length, kind)} watched${dateRange ? ` · ${dateRange}` : ''}`
              : `Nothing watched in ${active.name} yet`}
          </p>
        </div>
        <div className="recap-month-arrows">
          <button
            type="button"
            className="recap-month-arrow"
            onClick={() => selectMonth(activeIndex - 1)}
            disabled={!previous}
            aria-label={previous ? `Previous month: ${previous.name}` : 'Previous month'}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            className="recap-month-arrow"
            onClick={() => selectMonth(activeIndex + 1)}
            disabled={!next}
            aria-label={next ? `Next month: ${next.name}` : 'Next month'}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        key={active.monthIndex}
        id={panelId}
        className="recap-month-slide"
        role="tabpanel"
        aria-labelledby={`${pickerId}-tab-${active.monthIndex}`}
      >
        {active.timeline.length === 0 ? (
          <p className="recap-month-empty-note">
            {isAnime
              ? `No anime watched in ${active.name}. Pick another month below or use the arrows.`
              : `No movies were watched in ${active.name}. Pick another month below or use the arrows.`}
          </p>
        ) : (
          <>
            <div className="recap-month-list-head">
              <h4>{active.usingTopFallback ? `Top 3 of ${active.name}` : 'Scored 7.5 or higher'}</h4>
            </div>
            <ol className="recap-month-timeline" aria-label={`${active.name} highlights in the order you watched them`}>
              {active.featured.map((movie) => (
                <li key={movie.id} className="recap-month-timeline-row">
                  <time className="recap-month-timeline-date" dateTime={movie.watchDate ?? undefined}>
                    {formatBeatDate(movie.watchDate)}
                  </time>
                  <span className="recap-month-timeline-dot" aria-hidden="true" />
                  <div className="recap-month-timeline-card">
                    <RecapCover name={movie.name} imageUrl={movie.imageUrl} className="recap-month-timeline-cover" />
                    <div className="recap-month-timeline-info">
                      <p className="recap-month-timeline-name">{movie.name}</p>
                      <p className="recap-month-timeline-meta">
                        {(isAnime
                          ? [movie.director, episodeCountLabel((movie as RecapWatchItem).episodesWatched ?? 0)]
                          : [movie.director, formatRuntime(movie.runtimeMinutes)]
                        )
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <span
                      className="recap-month-timeline-score"
                      aria-label={movie.userScore > 0 ? `Scored ${movie.userScore.toFixed(1)} out of 10` : 'Not scored'}
                    >
                      {scoreText(movie)}
                    </span>
                  </div>
                </li>
              ))}
            </ol>

            <div className="recap-month-overview">
              <p className="recap-kicker">{active.name} at a glance</p>
              <div className="recap-month-overview-grid">
                <MovieMonthStatCell
                  kind="count"
                  subject={kind}
                  month={active}
                  open={openStat === 'count'}
                  onOpen={() => setOpenStat('count')}
                  onClose={() => setOpenStat((current) => (current === 'count' ? null : current))}
                />
                <MovieMonthStatCell
                  kind="score"
                  subject={kind}
                  month={active}
                  open={openStat === 'score'}
                  onOpen={() => setOpenStat('score')}
                  onClose={() => setOpenStat((current) => (current === 'score' ? null : current))}
                />
                <div className="recap-month-overview-cell">
                  <p className="recap-month-overview-label">Highest rated</p>
                  <ul className="recap-month-ranked">
                    {active.topRated.map((movie) => (
                      <li key={movie.id}>
                        <span>{movie.name}</span>
                        <strong>{movie.userScore.toFixed(1)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="recap-month-overview-cell">
                  <p className="recap-month-overview-label">{isAnime ? 'Biggest binge' : 'Longest movie'}</p>
                  {active.longest ? (
                    <div className="recap-month-longest">
                      <RecapCover name={active.longest.name} imageUrl={active.longest.imageUrl} className="recap-month-longest-cover" />
                      <div>
                        <p className="recap-month-longest-name">{active.longest.name}</p>
                        <p className="recap-month-longest-hours">{formatRuntime(active.longest.runtimeMinutes)}</p>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="recap-month-picker" role="tablist" aria-label="Choose a month">
        {months.map((month, index) => {
          const isActive = index === activeIndex
          return (
            <button
              key={month.monthIndex}
              ref={(node) => {
                tabRefs.current[index] = node
              }}
              type="button"
              role="tab"
              id={`${pickerId}-tab-${month.monthIndex}`}
              aria-selected={isActive}
              aria-controls={panelId}
              aria-label={`${month.name}: ${watchCountLabel(month.count, kind)} watched`}
              tabIndex={isActive ? 0 : -1}
              className={`recap-month-tab${isActive ? ' is-active' : ''}${month.count === 0 ? ' is-empty' : ''}`}
              onClick={() => selectMonth(index)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <span className="recap-month-tab-label">{month.label}</span>
              <span className="recap-month-tab-hours">{month.count > 0 ? month.count : '—'}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function MovieCompanyCard({
  company,
  maxMovies,
  index,
}: {
  company: ProductionCompanyEntry
  maxMovies: number
  index: number
}) {
  const [open, setOpen] = useState(false)
  const [openUp, setOpenUp] = useState(false)
  const cardRef = useRef<HTMLElement>(null)
  const popoverId = useId()
  const movieCount = company.movies.length
  const barWidth = Math.max(8, Math.round((movieCount / maxMovies) * 100))

  function revealMovies() {
    const rect = cardRef.current?.getBoundingClientRect()
    if (rect && typeof window !== 'undefined') {
      const popoverHeight = Math.min(movieCount * 44 + 46, 220) + 22
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      setOpenUp(spaceBelow < popoverHeight && spaceAbove > spaceBelow)
    }
    setOpen(true)
  }

  return (
    <article
      ref={cardRef}
      className={`recap-dev-card${open ? ' is-open' : ''}${openUp ? ' is-up' : ''}`}
      onMouseEnter={revealMovies}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false)
      }}
    >
      <div className="recap-dev-top">
        <div>
          <h3>{company.name}</h3>
          <p>{formatHours(company.minutes)} hrs runtime</p>
        </div>
        <span className="recap-dev-count" aria-label={`${movieCountLabel(movieCount)} watched`}>
          <strong>{movieCount}</strong>
          <span>{movieCount === 1 ? 'movie' : 'movies'}</span>
        </span>
      </div>
      <div className="recap-dev-track" aria-hidden="true">
        <span className="recap-dev-fill" style={{ width: `${barWidth}%`, animationDelay: `${index * 55}ms` }} />
      </div>
      <button
        type="button"
        className="recap-dev-hint"
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={`Movies watched from ${company.name}`}
        onFocus={revealMovies}
        onBlur={() => setOpen(false)}
        onClick={revealMovies}
      >
        <span>{movieCount === 1 ? 'View movie' : `View ${movieCount} movies`}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      <div id={popoverId} role="tooltip" className="recap-dev-popover">
        <div className="recap-dev-popover-inner">
          <p className="recap-dev-popover-title">Watched from {company.name}</p>
          <ul>
            {company.movies.map((movie) => (
              <li key={movie.id}>
                <RecapCover name={movie.name} imageUrl={movie.imageUrl} className="recap-dev-cover" />
                <span className="recap-dev-game-name">{movie.name}</span>
                <span className="recap-dev-game-hours">{scoreText(movie)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  )
}

type MoviesRecapProps = {
  movies: RecapMovie[]
  controls: ReactNode
  importError: string
  scope: RecapScope
  onScopeChange: (scope: RecapScope) => void
}

export function MoviesRecap({ movies, controls, importError, scope, onScopeChange }: MoviesRecapProps) {
  const [activeHandCard, setActiveHandCard] = useState<number | null>(null)

  const yearMovies = useMemo(() => getScopedMovies(movies, scope), [movies, scope])
  const summary = useMemo(() => getMovieRecapSummary(yearMovies), [yearMovies])
  const topRated = useMemo(() => getTopRatedMovies(yearMovies), [yearMovies])
  const heroMovies = useMemo(() => {
    const top = topRated.slice(0, 7)
    if (top.length > 0) return top
    return [...yearMovies].sort((first, second) => second.runtimeMinutes - first.runtimeMinutes).slice(0, 7)
  }, [topRated, yearMovies])
  const genreBreakdown = useMemo(() => getMovieGenreBreakdown(yearMovies), [yearMovies])
  const franchiseBreakdown = useMemo(() => getFranchiseBreakdown(yearMovies).slice(0, 10), [yearMovies])
  const releasedInYear = useMemo(
    () => yearMovies.filter((movie) => movie.releaseYear === RECAP_YEAR).length,
    [yearMovies],
  )
  const eraData = useMemo<MovieEraSlice[]>(() => {
    const buckets = getMovieReleaseEraBreakdown(yearMovies)
    const total = buckets.reduce((sum, bucket) => sum + bucket.movieCount, 0) || 1
    return buckets.map((bucket) => ({
      ...bucket,
      ...ERA_LABELS[bucket.id],
      color: ERA_COLORS[bucket.id],
      share: (bucket.movieCount / total) * 100,
      hours: formatHours(bucket.runtimeMinutes),
    }))
  }, [yearMovies])
  const companyBreakdown = useMemo(() => getProductionCompanyBreakdown(yearMovies).slice(0, 10), [yearMovies])
  const months = useMemo(() => getMovieMonthlyBreakdown(yearMovies), [yearMovies])
  const monthSpotlights = useMemo(() => getMovieMonthSpotlights(months), [months])
  const genreData = useMemo<MovieGenreSlice[]>(() => {
    const top = genreBreakdown.slice(0, 6)
    const rest = genreBreakdown.slice(6)
    const combined: MovieGenreEntry[] = [...top]
    if (rest.length > 0) {
      combined.push({
        name: 'Other',
        count: rest.reduce((sum, entry) => sum + entry.count, 0),
        runtimeMinutes: rest.reduce((sum, entry) => sum + entry.runtimeMinutes, 0),
        movies: [],
      })
    }
    const total = combined.reduce((sum, entry) => sum + entry.count, 0) || 1
    return combined.map<MovieGenreSlice>((entry, index) => ({
      ...entry,
      color: GENRE_COLORS[index % GENRE_COLORS.length],
      share: (entry.count / total) * 100,
    }))
  }, [genreBreakdown])

  if (yearMovies.length === 0) {
    return (
      <section className="recap-empty">
        <p className="recap-kicker">Nothing to recap yet</p>
        <h1>{scope === 'all' ? 'No movies watched yet.' : `No ${RECAP_YEAR} movies watched.`}</h1>
        <p>
          Import a movies CSV with the columns{' '}
          {MOVIE_CSV_COLUMNS.map((column, index) => (
            <span key={column}>
              {index > 0 ? ', ' : ''}
              <code>{column}</code>
            </span>
          ))}
          {scope === 'all' ? (
            <>
              , or add rows where <code>watched</code> is true to <code>data/movies.csv</code>.
            </>
          ) : (
            <>
              , or add rows where <code>watched</code> is true and <code>watch date</code> falls in {RECAP_YEAR} to{' '}
              <code>data/movies.csv</code>.
            </>
          )}
        </p>
        <div className="recap-empty-scope">
          <RecapScopeSwitch scope={scope} onScopeChange={onScopeChange} />
        </div>
        {controls}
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
  const topGenreShare = topGenre ? Math.round((topGenre.count / summary.movieCount) * 100) : 0
  const topFranchise = franchiseBreakdown[0]
  const topCompanies = companyBreakdown
  const maxCompanyMovies = topCompanies[0]?.movies.length || 1
  const shownGenreCount = Math.min(genreBreakdown.length, 6)
  const genreLabel = genreData.map((slice) => `${slice.name}, ${movieCountLabel(slice.count)}`).join('; ')
  const monthlyLabel = months
    .filter((month) => month.count > 0)
    .map((month) => `${month.name}: ${movieCountLabel(month.count)} — ${month.movies.map((movie) => movie.name).join(', ')}`)
    .join('; ')

  return (
    <>
      <section className="recap-hero" aria-labelledby="recap-movies-title">
        <span className="recap-year" aria-hidden="true">
          {scope === 'all' ? 'ALL' : RECAP_YEAR}
        </span>
        <div className="recap-hero-copy">
          <div className="recap-scope-slot">
            <RecapScopeSwitch scope={scope} onScopeChange={onScopeChange} />
          </div>
          <h1 id="recap-movies-title">
            Your year,
            <br />
            <em>in focus.</em>
          </h1>
          <p className="recap-lede">
            {movieCountLabel(summary.movieCount)} watched and {formatHours(summary.totalRuntimeMinutes)} hours in the
            dark {scope === 'all' ? 'across all time.' : `in ${RECAP_YEAR}.`}{' '}
            {scope === 'all'
              ? `${releasedInYear} of them came out in ${RECAP_YEAR}.`
              : releasedInYear === 0
                ? `None of them came out in ${RECAP_YEAR}.`
                : `${releasedInYear} of them came out in ${RECAP_YEAR}.`}{' '}
            {summary.averageScore > 0
              ? `Across the movies you scored, you averaged ${summary.averageScore.toFixed(1)} out of 10.`
              : 'None of them have a personal score yet.'}
          </p>
          {controls}
          {importError ? (
            <p className="recap-import-error" role="alert">
              <AlertCircle aria-hidden="true" />
              {importError}
            </p>
          ) : null}
        </div>

        <aside className="recap-hero-hand" aria-label="Your highest-rated movies">
          <ol
            className="recap-hand-deck"
            data-count={heroMovies.length}
            onMouseLeave={() => setActiveHandCard(null)}
          >
            {(HERO_HAND_SLOTS[heroMovies.length] ?? heroMovies.map((_, index) => index)).map((movieIndex, slotIndex) => {
              const movie = heroMovies[movieIndex]
              if (!movie) return null
              const slotOffset = slotIndex - (heroMovies.length - 1) / 2
              const cardLift = Math.round(Math.abs(slotOffset) * 4.5)
              return (
                <li
                  key={movie.id}
                  className="recap-hand-card"
                  style={
                    {
                      '--rank': movieIndex,
                      '--slot': slotOffset,
                      '--shift-y': `${cardLift}px`,
                    } as CSSProperties
                  }
                  tabIndex={0}
                  data-active={activeHandCard === movieIndex ? 'true' : undefined}
                  onClick={() => setActiveHandCard((current) => (current === movieIndex ? null : movieIndex))}
                >
                  <span className="sr-only">
                    {movie.userScore > 0 ? `Rank ${movieIndex + 1}: ` : ''}
                    {movie.name}, score {scoreText(movie)} out of 10, {formatRuntime(movie.runtimeMinutes)} runtime.
                  </span>
                  <RecapCover name={movie.name} imageUrl={movie.imageUrl} className="recap-hand-cover" />
                  <div className="recap-hand-shade" aria-hidden="true" />
                  <div className="recap-hand-meta" aria-hidden="true">
                    <div className="recap-hand-metrics">
                      <div className="recap-hand-metric">
                        <span>Runtime</span>
                        <strong>{formatHours(movie.runtimeMinutes)}h</strong>
                      </div>
                      <div className="recap-hand-metric is-score">
                        <span>Score</span>
                        <strong>{scoreText(movie)}</strong>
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
          <span className="recap-stat-label">Movies watched</span>
          <strong className="recap-stat-value">{summary.movieCount}</strong>
          <span className="recap-stat-note">{scope === 'all' ? 'all time' : `in ${RECAP_YEAR}`}</span>
        </div>
        <div className="recap-stat">
          <span className="recap-stat-label">Hours watched</span>
          <strong className="recap-stat-value">{formatHours(summary.totalRuntimeMinutes)}</strong>
          <span className="recap-stat-note">across {movieCountLabel(summary.movieCount)}</span>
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
              ? `${movieCountLabel(topGenre.count)} · ${topGenreShare}% of your ${scope === 'all' ? 'watches' : 'year'}`
              : 'No genre data'}
          </span>
        </div>
      </section>

      <section className="recap-section" aria-labelledby="recap-movies-favorites-title">
        <header className="recap-section-head">
          <p className="recap-kicker">The favorites</p>
          <h2 id="recap-movies-favorites-title">Your highest-rated movies.</h2>
          <p>
            Every score you gave movies watched {scope === 'all' ? 'across all time' : `in ${RECAP_YEAR}`}, ranked
            highest first. Bar length maps to your score, and the arrows page through 10 movies at a time.
          </p>
        </header>
        <MovieScorecard movies={topRated} scope={scope} />
      </section>

      <ReleaseEraSection
        eraData={eraData}
        totalMovies={summary.movieCount}
        releasedInYear={releasedInYear}
        scope={scope}
      />

      <div className="recap-split">
        <section className="recap-section" aria-labelledby="recap-franchises-title">
          <header className="recap-section-head">
            <p className="recap-kicker">Sequels &amp; series</p>
            <h2 id="recap-franchises-title">The franchises you ran through.</h2>
            <p>
              Franchises ranked by how many of their movies you watched{' '}
              {scope === 'all' ? 'across all time' : `in ${RECAP_YEAR}`}, with your average score breaking ties. Only
              movies with a franchise in the CSV count toward a bar.
            </p>
          </header>
          <div className="recap-card recap-chart-card">
            <div className="recap-card-head">
              <div>
                <h3>Movies by franchise</h3>
                <p>
                  Top {franchiseBreakdown.length} {franchiseBreakdown.length === 1 ? 'franchise' : 'franchises'} by
                  watches
                </p>
              </div>
              <span className="recap-card-badge is-accent">
                {topFranchise ? `${topFranchise.name} leads` : `${movieCountLabel(summary.movieCount)}`}
              </span>
            </div>
            <FranchiseChart franchises={franchiseBreakdown} />
          </div>
        </section>

        <section className="recap-section" aria-labelledby="recap-movies-genres-title">
          <header className="recap-section-head">
            <p className="recap-kicker">Taste check</p>
            <h2 id="recap-movies-genres-title">The genres you lived in.</h2>
            <p>Each movie is grouped by its first-listed genre, so every watch lands in exactly one slice.</p>
          </header>
          <div className="recap-card recap-chart-card recap-genre-card">
            <div className="recap-card-head">
              <div>
                <h3>Movies by main genre</h3>
                <p>Share of your {movieCountLabel(summary.movieCount)}</p>
              </div>
              <span className="recap-card-badge">Top {shownGenreCount}</span>
            </div>
            {genreData.length === 0 ? (
              <p className="recap-month-empty-note">No genres were listed for these movies.</p>
            ) : (
              <div className="recap-genre-layout">
                <div className="recap-donut-wrap">
                  <div role="img" aria-label={`Donut chart of genres by movies watched: ${genreLabel}`} className="recap-donut-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Tooltip content={<MovieGenreTooltip />} wrapperStyle={{ zIndex: 8 }} />
                        <Pie
                          data={genreData}
                          dataKey="count"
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
                    <strong>{summary.movieCount}</strong>
                    <span>movies</span>
                  </div>
                </div>
                <ul className="recap-genre-legend">
                  {genreData.map((slice) => (
                    <li key={slice.name}>
                      <span className="recap-genre-dot" style={{ backgroundColor: slice.color }} aria-hidden="true" />
                      <span className="recap-genre-name">{slice.name}</span>
                      <span className="recap-genre-hours">
                        <strong>{slice.count}</strong> · {slice.share.toFixed(0)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="recap-section" aria-labelledby="recap-companies-title">
        <header className="recap-section-head">
          <p className="recap-kicker">Studio loyalty</p>
          <h2 id="recap-companies-title">The production companies behind your year.</h2>
          <p>
            Companies ranked by how many movies you watched from each, with total runtime breaking ties. Each movie
            counts once, toward its first-listed production company — hover a company to see its films.
          </p>
        </header>
        <div className="recap-dev-grid">
          {topCompanies.map((company, index) => (
            <MovieCompanyCard
              key={company.name}
              company={company}
              maxMovies={maxCompanyMovies}
              index={index}
            />
          ))}
        </div>
      </section>

      <section className="recap-section" aria-labelledby="recap-movies-months-title">
        <header className="recap-section-head">
          <p className="recap-kicker">Month by month</p>
          <h2 id="recap-movies-months-title">
            {scope === 'all' ? 'How it all unfolded.' : 'How the year unfolded.'}
          </h2>
          <p>
            Every month is one column sized by how many movies you watched, with posters stacked at the same size. When
            a month has more than {MONTH_POSTER_SLOTS} movies, the rest fold into Other — hover a poster for details.
            {scope === 'year' ? ' Below the chart, flip through the months one at a time.' : ''}
          </p>
        </header>
        <div className="recap-card recap-chart-card recap-month-chart-card">
          <div className="recap-card-head">
            <div>
              <h3>Movies watched by month</h3>
            </div>
            <span className="recap-card-badge">{movieCountLabel(summary.movieCount)}</span>
          </div>
          <MovieMonthPosterChart
            months={months}
            ariaLabel={`Poster chart of movies watched by month: ${monthlyLabel}`}
          />
        </div>

        {scope === 'year' ? <MovieMonthCarousel months={monthSpotlights} /> : null}
      </section>
    </>
  )
}
