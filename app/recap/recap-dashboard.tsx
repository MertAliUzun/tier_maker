'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'

import type { ChangeEvent, CSSProperties, KeyboardEvent, ReactNode } from 'react'
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers3,
} from 'lucide-react'
import { toPng } from 'html-to-image'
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
  collectionGamesToRecapGames,
  formatHours,
  formatNumber,
  getDeveloperBreakdown,
  getGenreBreakdown,
  getMonthlyBreakdown,
  getMostPlayedGames,
  getMonthSpotlights,
  getPlatformBreakdown,
  getRecapSummary,
  getReleaseEraBreakdown,
  getScopedGames,
  getScopedMovies,
  getTopRatedGames,
  getYearGames,
  getYearMovies,
  MONTH_NAMES,
  RECAP_YEAR,
  RECENT_RELEASE_WINDOW_YEARS,
  RecapCsvError,
  parseRecapCsv,
  parseRecapMoviesCsv,
  type DeveloperEntry,
  type GenreSlice,
  type MonthSpotlight,
  type RecapAnime,
  type RecapGame,
  type RecapMovie,
  type RecapScope,
  type ReleaseEraBucket,
  type ReleaseEraId,
} from '../../lib/recap'
import { DEFAULT_ANIME_LIST_URL } from '../../lib/myanimelist'
import { COLLECTION_STORAGE_KEY, parseStoredGames } from '../collection/types'
import { AnimeRecap } from './recap-anime'
import { MoviesRecap } from './recap-movies'
import { RecapCover, RecapImportControls, RecapScopeSwitch, type RecapMode } from './recap-ui'

const DEFAULT_GAMES_SOURCE = 'data/games.csv'
const COLLECTION_SOURCE = 'Your collection'
const DEFAULT_MOVIES_SOURCE = 'data/movies.csv'
const DEFAULT_ANIME_SOURCE = DEFAULT_ANIME_LIST_URL

const GENRE_COLORS = ['#d7f35f', '#78a9f2', '#e4f3a0', '#a9c4f4', '#7d8795', '#4d5563', '#363c46']

type RecapDashboardProps = {
  initialGames: RecapGame[]
  initialMovies?: RecapMovie[]
  initialAnime?: RecapAnime[]
  initialError?: string
  initialMoviesError?: string
  initialAnimeError?: string
}

type GenreChartSlice = GenreSlice & { color: string; share: number; hours: string }

type MonthRect = {
  id: string
  kind: 'game' | 'other'
  name: string
  color: string
  minutes: number
  share: number
  game: RecapGame | null
  games: { id: string; name: string; minutes: number }[]
}

type MonthColumn = {
  monthIndex: number
  label: string
  name: string
  minutes: number
  rects: MonthRect[]
}

const MONTH_RECT_COLORS = ['#4f80d4', '#7ea6ea', '#2f4a74']
const MONTH_OTHER_COLOR = '#3a414d'

type TooltipPayloadItem = { payload?: unknown }
type ChartTooltipProps = { active?: boolean; payload?: TooltipPayloadItem[] }

function gameCountLabel(count: number) {
  return `${count} ${count === 1 ? 'game' : 'games'}`
}

function GameCover({
  game,
  className,
  decorative = true,
}: {
  game: RecapGame
  className: string
  decorative?: boolean
}) {
  return <RecapCover name={game.name} imageUrl={game.imageUrl} className={className} decorative={decorative} />
}

function MostPlayedTick({ x, y, payload, games }: { x?: number; y?: number; payload?: { value?: string }; games: RecapGame[] }) {
  const game = games.find((item) => item.id === payload?.value)
  if (!game || x === undefined || y === undefined) return null

  return (
    <foreignObject x={x - 22} y={y + 6} width={44} height={82}>
      <div className="recap-mp-tick">
        <GameCover key={game.id} game={game} className="recap-mp-tick-cover" />
        <span>{game.name}</span>
      </div>
    </foreignObject>
  )
}

function MostPlayedTooltip({ active, payload, games }: ChartTooltipProps & { games: RecapGame[] }) {
  if (!active || !payload?.length) return null
  const datum = payload[0].payload as { id?: string } | undefined
  const game = games.find((item) => item.id === datum?.id)
  if (!game) return null

  return (
    <div className="recap-tooltip">
      <p className="recap-tooltip-title">{game.name}</p>
      <p className="recap-tooltip-line">
        <strong>{formatHours(game.playtimeMinutes)} hours</strong> · rated {game.userRating.toFixed(1)}
      </p>
      <p className="recap-tooltip-sub">
        {game.developers.join(', ') || 'Unknown studio'} · {game.platform}
      </p>
    </div>
  )
}

function GenreTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  const slice = payload[0].payload as GenreChartSlice | undefined
  if (!slice) return null

  return (
    <div className="recap-tooltip">
      <p className="recap-tooltip-title">{slice.name}</p>
      <p className="recap-tooltip-line">
        <strong>{slice.hours} hours</strong> · {slice.share.toFixed(0)}% of genre hours
      </p>
    </div>
  )
}

const ERA_COLORS: Record<ReleaseEraId, string> = {
  'this-year': '#d7f35f',
  recent: '#78a9f2',
  older: '#55606f',
  unknown: '#363c46',
}

const ERA_LABELS: Record<ReleaseEraId, { name: string; range: string }> = {
  'this-year': { name: 'This year', range: `Released in ${RECAP_YEAR}` },
  recent: { name: 'Last 7 years', range: `${RECAP_YEAR - RECENT_RELEASE_WINDOW_YEARS}–${RECAP_YEAR - 1}` },
  older: { name: 'Older games', range: `${RECAP_YEAR - RECENT_RELEASE_WINDOW_YEARS - 1} or earlier` },
  unknown: { name: 'No release date', range: 'Missing from the CSV' },
}

type EraChartSlice = ReleaseEraBucket & {
  name: string
  range: string
  color: string
  share: number
  hours: string
}

const ERA_TIP_WIDTH = 244
const ERA_TIP_HALF_HEIGHT = 118
const ERA_TIP_MAX_GAMES = 5

function ReleaseEraChart({
  data,
  totalGames,
  scope,
}: {
  data: EraChartSlice[]
  totalGames: number
  scope: RecapScope
}) {
  const layoutRef = useRef<HTMLDivElement>(null)
  const tipId = useId()
  const [hover, setHover] = useState<{ id: ReleaseEraId; left: number; top: number; width: number } | null>(null)
  const active = hover ? data.find((slice) => slice.id === hover.id) ?? null : null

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
          aria-label={`Donut chart of when your games were released: ${data
            .map((slice) => `${slice.name}, ${slice.share.toFixed(0)} percent, ${gameCountLabel(slice.gameCount)}`)
            .join('; ')}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="gameCount"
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
          <strong>{active ? `${active.share.toFixed(0)}%` : totalGames}</strong>
          <span>{active ? active.name : 'games added'}</span>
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
                    {slice.range} · {gameCountLabel(slice.gameCount)}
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
            <strong>{active.share.toFixed(0)}%</strong> of your {scope === 'all' ? 'games' : `${RECAP_YEAR} games`} ·{' '}
            {gameCountLabel(active.gameCount)}
          </p>
          <p className="recap-era-tip-line">{active.hours} hours logged in this group</p>
          <ul className="recap-era-tip-games">
            {active.games.slice(0, ERA_TIP_MAX_GAMES).map((game) => (
              <li key={game.id}>
                <GameCover game={game} className="recap-era-tip-cover" />
                <span>{game.name}</span>
                <strong>{formatHours(game.playtimeMinutes)}h</strong>
              </li>
            ))}
          </ul>
          {active.gameCount > ERA_TIP_MAX_GAMES ? (
            <p className="recap-era-tip-more">+ {active.gameCount - ERA_TIP_MAX_GAMES} more in this group</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function DeveloperCard({
  developer,
  maxGames,
  index,
}: {
  developer: DeveloperEntry
  maxGames: number
  index: number
}) {
  const [open, setOpen] = useState(false)
  const [openUp, setOpenUp] = useState(false)
  const cardRef = useRef<HTMLElement>(null)
  const popoverId = useId()
  const gameCount = developer.games.length
  const barWidth = Math.max(8, Math.round((gameCount / maxGames) * 100))

  function revealGames() {
    const rect = cardRef.current?.getBoundingClientRect()
    if (rect && typeof window !== 'undefined') {
      const popoverHeight = Math.min(gameCount * 44 + 46, 220) + 22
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
      onMouseEnter={revealGames}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false)
      }}
    >
      <div className="recap-dev-top">
        <div>
          <h3>{developer.name}</h3>
          <p>{formatHours(developer.minutes)} hrs played</p>
        </div>
        <span className="recap-dev-count" aria-label={`${gameCount} ${gameCount === 1 ? 'game' : 'games'} played`}>
          <strong>{gameCount}</strong>
          <span>{gameCount === 1 ? 'game' : 'games'}</span>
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
        aria-label={`Games played from ${developer.name}`}
        onFocus={revealGames}
        onBlur={() => setOpen(false)}
        onClick={revealGames}
      >
        <span>{gameCount === 1 ? 'View game' : `View ${gameCount} games`}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      <div id={popoverId} role="tooltip" className="recap-dev-popover">
        <div className="recap-dev-popover-inner">
          <p className="recap-dev-popover-title">Played from {developer.name}</p>
          <ul>
            {developer.games.map((game) => (
              <li key={game.id}>
                <GameCover game={game} className="recap-dev-cover" />
                <span className="recap-dev-game-name">{game.name}</span>
                <span className="recap-dev-game-hours">{formatHours(game.playtimeMinutes)}h</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  )
}

const STACK_TIP_HALF_WIDTH = 105
const STACK_TIP_COVER_HALF_WIDTH = 70

type StackHover = {
  key: string
  column: MonthColumn
  rect: MonthRect
  left: number
  top: number
  below: boolean
}

function MonthStackChart({ columns, ariaLabel }: { columns: MonthColumn[]; ariaLabel: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const tooltipId = useId()
  const [hovered, setHovered] = useState<StackHover | null>(null)
  const maxMinutes = Math.max(...columns.map((column) => column.minutes), 0)

  function showTip(column: MonthColumn, rect: MonthRect, target: HTMLElement) {
    const container = containerRef.current
    if (!container) return
    const bounds = container.getBoundingClientRect()
    const tile = target.getBoundingClientRect()
    if (bounds.width <= 0 || bounds.height <= 0) return

    const centerX = tile.left + tile.width / 2 - bounds.left
    const tipHalf = Math.min(
      rect.kind === 'game' ? STACK_TIP_COVER_HALF_WIDTH : STACK_TIP_HALF_WIDTH,
      Math.max(bounds.width / 2 - 8, 0),
    )
    const leftPx = Math.min(Math.max(centerX, tipHalf + 4), Math.max(bounds.width - tipHalf - 4, tipHalf + 4))
    const centerY = ((tile.top + tile.height / 2 - bounds.top) / bounds.height) * 100

    setHovered({
      key: `${column.monthIndex}-${rect.id}`,
      column,
      rect,
      left: (leftPx / bounds.width) * 100,
      top: centerY,
      below: centerY < 42,
    })
  }

  return (
    <div
      ref={containerRef}
      className="recap-stack-chart"
      role="group"
      aria-label={ariaLabel}
      onMouseLeave={() => setHovered(null)}
      onClick={() => setHovered(null)}
    >
      {columns.map((column) => {
        const heightShare = maxMinutes > 0 ? (column.minutes / maxMinutes) * 100 : 0
        const isEmpty = column.rects.length === 0

        return (
          <div key={column.monthIndex} className="recap-stack-col">
            <span className={`recap-stack-col-hours${isEmpty ? ' is-empty' : ''}`}>
              {column.minutes > 0 ? `${formatHours(column.minutes)}h` : '—'}
            </span>
            <div className={`recap-stack-col-track${isEmpty ? ' is-empty' : ''}`}>
              {isEmpty ? null : (
                <div className="recap-stack-bars" style={{ height: `${Math.max(heightShare, 2)}%` }}>
                  {column.rects.map((rect) => {
                    const key = `${column.monthIndex}-${rect.id}`
                    const isOpen = hovered?.key === key
                    const hours = formatHours(rect.minutes)
                    const tileLabel =
                      rect.kind === 'game'
                        ? `${rect.name}, ${hours} hours in ${column.name}`
                        : `Other in ${column.name}: ${gameCountLabel(rect.games.length)}, ${hours} hours`

                    return (
                      <div
                        key={rect.id}
                        className="recap-stack-segment"
                        style={{ flexGrow: Math.max(rect.minutes, 0.01) }}
                      >
                        <button
                          type="button"
                          className={`recap-stack-tile is-${rect.kind}${isOpen ? ' is-open' : ''}`}
                          style={{ backgroundColor: rect.color }}
                          aria-label={tileLabel}
                          aria-describedby={isOpen ? tooltipId : undefined}
                          onMouseEnter={(event) => showTip(column, rect, event.currentTarget)}
                          onFocus={(event) => showTip(column, rect, event.currentTarget)}
                          onBlur={() => setHovered(null)}
                          onClick={(event) => {
                            event.stopPropagation()
                            showTip(column, rect, event.currentTarget)
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') setHovered(null)
                          }}
                        />
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            <span className="recap-stack-col-label">{column.label}</span>
          </div>
        )
      })}
      {hovered ? (
        <div
          id={tooltipId}
          role="tooltip"
          className={`recap-treemap-tip${hovered.rect.kind === 'game' ? ' is-cover' : ''} ${
            hovered.below ? 'is-below' : 'is-above'
          }`}
          style={{ left: `${hovered.left}%`, top: `${hovered.top}%` }}
        >
          {hovered.rect.kind === 'game' && hovered.rect.game ? (
            <div className="recap-month-tip-media">
              <GameCover game={hovered.rect.game} className="recap-month-tip-cover" />
              <span className="recap-month-tip-shade" aria-hidden="true" />
              <span className="recap-month-tip-playtime">{formatHours(hovered.rect.minutes)}h</span>
              <span className="recap-month-tip-share">
                {hovered.rect.share > 0 && hovered.rect.share < 1 ? '<1' : Math.round(hovered.rect.share)}% of{' '}
                {hovered.column.name}
              </span>
            </div>
          ) : (
            <>
              <p className="recap-treemap-tip-title">{hovered.column.name} · Other</p>
              <p className="recap-treemap-tip-line">
                <strong>{formatHours(hovered.rect.minutes)} hours</strong> · {gameCountLabel(hovered.rect.games.length)}
              </p>
              <ul className="recap-treemap-tip-list">
                {hovered.rect.games.map((game) => (
                  <li key={game.id}>
                    <span>{game.name}</span>
                    <strong>{formatHours(game.minutes)}h</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}

function formatBeatDate(iso: string | null) {
  if (!iso) return ''
  const [, month, day] = iso.split('-')
  const name = MONTH_NAMES[Number(month) - 1] ?? ''
  return `${name.slice(0, 3)} ${Number(day)}`
}

type MonthStatKind = 'playtime' | 'score'

function MonthStatCell({
  kind,
  month,
  open,
  onOpen,
  onClose,
}: {
  kind: MonthStatKind
  month: MonthSpotlight
  open: boolean
  onOpen: () => void
  onClose: () => void
}) {
  const popoverId = useId()
  const isPlaytime = kind === 'playtime'
  const valueFor = (game: MonthSpotlight['timeline'][number]) =>
    isPlaytime
      ? `${formatHours(game.playtimeMinutes)}h`
      : game.userRating > 0
        ? game.userRating.toFixed(1)
        : '—'
  const rows = [...month.timeline].sort((a, b) =>
    isPlaytime ? b.playtimeMinutes - a.playtimeMinutes : b.userRating - a.userRating,
  )
  const average = month.averageRating > 0 ? month.averageRating.toFixed(1) : '—'
  const gameCount = month.timeline.length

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
      className={`recap-month-overview-cell is-hoverable${isPlaytime ? '' : ' is-score'}${open ? ' is-open' : ''}`}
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
        <span className="recap-month-overview-label">{isPlaytime ? 'Playtime' : 'Average score'}</span>
        <span className="recap-month-overview-value">{isPlaytime ? `${formatHours(month.minutes)}h` : average}</span>
        <span className="recap-month-overview-note">
          {isPlaytime ? (
            <>
              {gameCount === 1 ? '1 game' : `${gameCount} games`} beaten
              <span className="recap-month-overview-subnote">{formatHours(month.minutes / 30)} hrs/day</span>
            </>
          ) : month.ratedCount === 1 ? (
            '1 rated game'
          ) : (
            `${month.ratedCount} rated games`
          )}
        </span>
      </button>
      <div id={popoverId} role="tooltip" className="recap-month-stat-popover">
        <div className="recap-month-stat-popover-inner">
          <p className="recap-month-stat-popover-title">
            {month.name} · {isPlaytime ? 'Playtime by game' : 'Scores by game'}
          </p>
          <ul>
            {rows.map((game) => (
              <li key={game.id}>
                <span>{game.name}</span>
                <strong className={!isPlaytime && game.userRating <= 0 ? 'is-unrated' : undefined}>
                  {valueFor(game)}
                </strong>
              </li>
            ))}
          </ul>
          <p className="recap-month-stat-popover-total">
            <span>{isPlaytime ? `Total across ${gameCount === 1 ? '1 game' : `${gameCount} games`}` : 'Average of rated games'}</span>
            <strong>{isPlaytime ? `${formatHours(month.minutes)}h` : average}</strong>
          </p>
        </div>
      </div>
    </div>
  )
}

const SCORECARD_PAGE_SIZE = 10

const HERO_HAND_SLOTS: Record<number, number[]> = {
  1: [0],
  2: [0, 1],
  3: [1, 0, 2],
  4: [2, 0, 1, 3],
  5: [3, 2, 0, 1, 4],
  6: [4, 2, 0, 1, 3, 5],
  7: [6, 4, 2, 0, 1, 3, 5],
}

function Scorecard({ games }: { games: RecapGame[] }) {
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(games.length / SCORECARD_PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const start = currentPage * SCORECARD_PAGE_SIZE
  const visible = games.slice(start, start + SCORECARD_PAGE_SIZE)
  const firstRank = start + 1
  const lastRank = start + visible.length
  const hasPager = pageCount > 1

  return (
    <div className="recap-card recap-fav-card">
      <div className="recap-card-head">
        <div>
          <h3>The scorecard</h3>
          <p>Ranked by your personal rating{games[0] ? ` · #1 is ${games[0].name}` : ''}</p>
        </div>
        <div className="recap-fav-controls">
          <span className="recap-card-badge">{games.length} rated</span>
          {hasPager ? (
            <div className="recap-fav-pager">
              <button
                type="button"
                className="recap-month-arrow"
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage === 0}
                aria-label="Previous 10 games"
              >
                <ChevronLeft aria-hidden="true" />
              </button>
              <span className="recap-fav-page" aria-live="polite">
                {firstRank}–{lastRank} of {games.length}
              </span>
              <button
                type="button"
                className="recap-month-arrow"
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage >= pageCount - 1}
                aria-label="Next 10 games"
              >
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <ol
        key={currentPage}
        className="recap-fav-list"
        aria-label={visible.length > 0 ? `Rated games, ranks ${firstRank} to ${lastRank}` : 'No rated games'}
      >
        {visible.map((game, index) => {
          const rank = start + index + 1
          return (
            <li
              key={game.id}
              className="recap-fav-row"
              style={{ '--delay': `${index * 45}ms` } as CSSProperties}
            >
              <span className="recap-fav-rank" aria-label={`Rank ${rank}`}>
                {String(rank).padStart(2, '0')}
              </span>
              <GameCover game={game} className="recap-fav-cover" />
              <div className="recap-fav-main">
                <div className="recap-fav-title-row">
                  <div className="recap-fav-copy">
                    <h4>{game.name}</h4>
                    <p>
                      {game.developers[0] ?? 'Unknown studio'} · {game.platform} · {formatHours(game.playtimeMinutes)} hrs
                    </p>
                  </div>
                  <span className="recap-fav-score" aria-label={`Rated ${game.userRating.toFixed(1)} out of 10`}>
                    {game.userRating.toFixed(1)}
                  </span>
                </div>
                <div className="recap-fav-track" aria-hidden="true">
                  <span
                    className={`recap-fav-fill${game.userRating >= 9 ? ' is-top' : ''}`}
                    style={{ width: `${game.userRating * 10}%` }}
                  />
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function MonthCarousel({ months }: { months: MonthSpotlight[] }) {
  const [activeIndex, setActiveIndex] = useState(() => {
    const firstPlayed = months.findIndex((month) => month.minutes > 0)
    return firstPlayed >= 0 ? firstPlayed : 0
  })
  const [openStat, setOpenStat] = useState<MonthStatKind | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const pickerId = useId()
  const panelId = `${pickerId}-panel`
  const active = months[Math.min(activeIndex, months.length - 1)]

  if (!active) return null

  const previous = months[activeIndex - 1]
  const next = months[activeIndex + 1]
  const dateRange =
    active.firstBeatenOn && active.lastBeatenOn && active.firstBeatenOn !== active.lastBeatenOn
      ? `${formatBeatDate(active.firstBeatenOn)} – ${formatBeatDate(active.lastBeatenOn)}`
      : formatBeatDate(active.firstBeatenOn)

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
              ? `${active.timeline.length === 1 ? '1 game' : `${active.timeline.length} games`} beaten${dateRange ? ` · ${dateRange}` : ''}`
              : `Nothing beaten in ${active.name} yet`}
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
            No games were added in {active.name}. Pick another month below or use the arrows.
          </p>
        ) : (
          <>
            <div className="recap-month-list-head">
              <h4>{active.usingTopFallback ? `Top 3 of ${active.name}` : 'Rated 7.5 or higher'}</h4>
            </div>
            <ol className="recap-month-timeline" aria-label={`${active.name} highlights in the order you beat them`}>
              {active.featured.map((game) => (
                <li key={game.id} className="recap-month-timeline-row">
                  <time className="recap-month-timeline-date" dateTime={game.addedOn ?? undefined}>
                    {formatBeatDate(game.addedOn)}
                  </time>
                  <span className="recap-month-timeline-dot" aria-hidden="true" />
                  <div className="recap-month-timeline-card">
                    <GameCover game={game} className="recap-month-timeline-cover" />
                    <div className="recap-month-timeline-info">
                      <p className="recap-month-timeline-name">{game.name}</p>
                      <p className="recap-month-timeline-meta">
                        {[game.developers[0], game.platform, `${formatHours(game.playtimeMinutes)}h`]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <span
                      className="recap-month-timeline-score"
                      aria-label={game.userRating > 0 ? `Rated ${game.userRating.toFixed(1)} out of 10` : 'Not rated'}
                    >
                      {game.userRating > 0 ? game.userRating.toFixed(1) : '—'}
                    </span>
                  </div>
                </li>
              ))}
            </ol>

            <div className="recap-month-overview">
              <p className="recap-kicker">{active.name} at a glance</p>
              <div className="recap-month-overview-grid">
                <MonthStatCell
                  kind="playtime"
                  month={active}
                  open={openStat === 'playtime'}
                  onOpen={() => setOpenStat('playtime')}
                  onClose={() => setOpenStat((current) => (current === 'playtime' ? null : current))}
                />
                <MonthStatCell
                  kind="score"
                  month={active}
                  open={openStat === 'score'}
                  onOpen={() => setOpenStat('score')}
                  onClose={() => setOpenStat((current) => (current === 'score' ? null : current))}
                />
                <div className="recap-month-overview-cell">
                  <p className="recap-month-overview-label">Highest rated</p>
                  <ul className="recap-month-ranked">
                    {active.topRated.map((game) => (
                      <li key={game.id}>
                        <span>{game.name}</span>
                        <strong>{game.userRating.toFixed(1)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="recap-month-overview-cell">
                  <p className="recap-month-overview-label">Longest played</p>
                  {active.longest ? (
                    <div className="recap-month-longest">
                      <GameCover game={active.longest} className="recap-month-longest-cover" />
                      <div>
                        <p className="recap-month-longest-name">{active.longest.name}</p>
                        <p className="recap-month-longest-hours">{formatHours(active.longest.playtimeMinutes)}h</p>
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
              tabIndex={isActive ? 0 : -1}
              className={`recap-month-tab${isActive ? ' is-active' : ''}${month.timeline.length === 0 ? ' is-empty' : ''}`}
              onClick={() => selectMonth(index)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <span className="recap-month-tab-label">{month.label}</span>
              <span className="recap-month-tab-hours">{month.minutes > 0 ? `${formatHours(month.minutes)}h` : '—'}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function RecapDashboard({
  initialGames,
  initialMovies = [],
  initialAnime = [],
  initialError = '',
  initialMoviesError = '',
  initialAnimeError = '',
}: RecapDashboardProps) {
  const [mode, setMode] = useState<RecapMode>(
    initialGames.length > 0 ? 'games' : initialMovies.length > 0 ? 'movies' : 'anime',
  )
  const [scope, setScope] = useState<RecapScope>('year')
  const [games, setGames] = useState(initialGames)
  const [movies, setMovies] = useState(initialMovies)
  const [anime, setAnime] = useState(initialAnime)
  const [source, setSource] = useState(DEFAULT_GAMES_SOURCE)
  const [movieSource, setMovieSource] = useState(DEFAULT_MOVIES_SOURCE)
  const [animeSource, setAnimeSource] = useState(DEFAULT_ANIME_SOURCE)
  const [importError, setImportError] = useState(initialError)
  const [movieImportError, setMovieImportError] = useState(initialMoviesError)
  const [animeImportError, setAnimeImportError] = useState(initialAnimeError)
  const [animeImporting, setAnimeImporting] = useState(false)
  const [animeProfile, setAnimeProfile] = useState('')
  const [activeHandCard, setActiveHandCard] = useState<number | null>(null)
  const [isCapturing, setIsCapturing] = useState(false)
  const [captureError, setCaptureError] = useState('')
  const animeImportRun = useRef(0)
  const recapCaptureRef = useRef<HTMLDivElement>(null)

  const yearGames = useMemo(() => getScopedGames(games, scope), [games, scope])

  const summary = useMemo(() => getRecapSummary(yearGames), [yearGames])
  const topRated = useMemo(() => getTopRatedGames(yearGames), [yearGames])
  const heroTopGames = topRated.slice(0, 7)
  const mostPlayed = useMemo(() => getMostPlayedGames(yearGames, 10), [yearGames])
  const genreBreakdown = useMemo(() => getGenreBreakdown(yearGames), [yearGames])
  const releasedSameYear = useMemo(
    () =>
      yearGames.filter(
        (game) => game.releaseDate !== null && Number(game.releaseDate.slice(0, 4)) === game.addedYear,
      ).length,
    [yearGames],
  )
  const eraData = useMemo<EraChartSlice[]>(() => {
    const buckets = getReleaseEraBreakdown(yearGames)
    const total = buckets.reduce((sum, bucket) => sum + bucket.gameCount, 0) || 1
    return buckets.map((bucket) => ({
      ...bucket,
      ...ERA_LABELS[bucket.id],
      color: ERA_COLORS[bucket.id],
      share: (bucket.gameCount / total) * 100,
      hours: formatHours(bucket.minutes),
    }))
  }, [yearGames])
  const developerBreakdown = useMemo(() => getDeveloperBreakdown(yearGames), [yearGames])
  const months = useMemo(() => getMonthlyBreakdown(yearGames), [yearGames])
  const monthSpotlights = useMemo(() => getMonthSpotlights(months), [months])
  const platforms = useMemo(() => getPlatformBreakdown(yearGames), [yearGames])

  const topGenre = genreBreakdown[0]
  const topPlatform = platforms[0]
  const totalHours = summary.totalMinutes / 60
  const dailyPlaytimeHours = totalHours / 365
  const straightThroughDays = totalHours / 24
  const periodPhrase = scope === 'all' ? 'across all time' : `in ${RECAP_YEAR}`
  const addedPhrase = scope === 'all' ? 'across all time' : `added in ${RECAP_YEAR}`

  const genreData = useMemo(() => {
    const top = genreBreakdown.slice(0, 6)
    const rest = genreBreakdown.slice(6)
    const combined: GenreSlice[] = [...top]
    if (rest.length > 0) {
      combined.push({
        name: 'Other',
        minutes: rest.reduce((sum, entry) => sum + entry.minutes, 0),
        gameCount: 0,
      })
    }
    const total = combined.reduce((sum, entry) => sum + entry.minutes, 0) || 1
    return combined.map<GenreChartSlice>((entry, index) => ({
      ...entry,
      color: GENRE_COLORS[index % GENRE_COLORS.length],
      share: (entry.minutes / total) * 100,
      hours: formatHours(entry.minutes),
    }))
  }, [genreBreakdown])

  const monthColumns = useMemo<MonthColumn[]>(
    () =>
      months.map((month) => {
        const total = month.minutes
        const played = month.games.filter((game) => game.playtimeMinutes > 0)
        const topGames = played.slice(0, 3)
        const restGames = month.games.filter((game) => !topGames.includes(game))
        const rects: MonthRect[] = topGames.map((game, index) => ({
          id: game.id,
          kind: 'game',
          name: game.name,
          color: MONTH_RECT_COLORS[index % MONTH_RECT_COLORS.length],
          minutes: game.playtimeMinutes,
          share: total > 0 ? (game.playtimeMinutes / total) * 100 : 0,
          game,
          games: [],
        }))
        const restMinutes = restGames.reduce((sum, game) => sum + game.playtimeMinutes, 0)
        if (restGames.length > 0 && restMinutes > 0) {
          rects.push({
            id: `other-${month.monthIndex}`,
            kind: 'other',
            name: 'Other',
            color: MONTH_OTHER_COLOR,
            minutes: restMinutes,
            share: total > 0 ? (restMinutes / total) * 100 : 0,
            game: null,
            games: restGames.map((game) => ({ id: game.id, name: game.name, minutes: game.playtimeMinutes })),
          })
        }
        return {
          monthIndex: month.monthIndex,
          label: month.label,
          name: month.name,
          minutes: total,
          rects,
        }
      }),
    [months],
  )

  const shownGenreCount = Math.min(genreBreakdown.length, 6)
  const topDevelopers = developerBreakdown.slice(0, 10)
  const maxDeveloperGames = topDevelopers[0]?.games.length || 1
  const maxGameHours = Math.max(...mostPlayed.map((game) => game.playtimeMinutes / 60), 1)

  const mostPlayedChartData = mostPlayed.map((game) => ({
    id: game.id,
    hours: Number((game.playtimeMinutes / 60).toFixed(1)),
  }))

  async function handleGamesUpload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return

    try {
      const text = await file.text()
      const parsed = parseRecapCsv(text)
      const recapGames = getYearGames(parsed)
      if (recapGames.length === 0) {
        throw new RecapCsvError(`No games added in ${RECAP_YEAR} were found in ${file.name}.`)
      }
      setGames(parsed)
      setSource(file.name)
      setImportError('')
      setMode('games')
    } catch (error) {
      setImportError(error instanceof RecapCsvError ? error.message : 'That CSV could not be read. Check the file and try again.')
      setMode('games')
    } finally {
      input.value = ''
    }
  }

  function handleCollectionImport() {
    try {
      const collectionGames = parseStoredGames(window.localStorage.getItem(COLLECTION_STORAGE_KEY))
      if (collectionGames.length === 0) {
        throw new RecapCsvError('No games found in your collection yet. Add games on the Collection page first.')
      }
      const converted = collectionGamesToRecapGames(collectionGames)
      setGames(converted)
      setSource(COLLECTION_SOURCE)
      setImportError('')
      setMode('games')
      setScope(getYearGames(converted).length > 0 ? 'year' : 'all')
    } catch (error) {
      setImportError(
        error instanceof RecapCsvError ? error.message : 'Your collection could not be read. Try again.',
      )
      setMode('games')
    }
  }

  async function handleMoviesUpload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return

    try {
      const text = await file.text()
      const parsed = parseRecapMoviesCsv(text)
      const watchedMovies = getYearMovies(parsed)
      if (watchedMovies.length === 0) {
        throw new RecapCsvError(`No movies watched in ${RECAP_YEAR} were found in ${file.name}.`)
      }
      setMovies(parsed)
      setMovieSource(file.name)
      setMovieImportError('')
      setMode('movies')
    } catch (error) {
      setMovieImportError(
        error instanceof RecapCsvError ? error.message : 'That CSV could not be read. Check the file and try again.',
      )
      setMode('movies')
    } finally {
      input.value = ''
    }
  }

  async function handleAnimeLinkImport() {
    const profile = animeProfile.trim()
    if (!profile) {
      setAnimeImportError('Enter a MyAnimeList username or list link, like myanimelist.net/animelist/Beastxen.')
      setMode('anime')
      return
    }

    const runId = animeImportRun.current + 1
    animeImportRun.current = runId
    setAnimeImporting(true)
    setAnimeImportError('')
    setMode('anime')

    try {
      const response = await fetch(`/api/myanimelist/recap?list=${encodeURIComponent(profile)}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'MyAnimeList import failed.')
      if (animeImportRun.current !== runId) return

      const items = (data.items ?? []) as RecapAnime[]
      if (items.length === 0) throw new Error('That MyAnimeList list has no anime to recap.')

      setAnime(items)
      setAnimeSource(`myanimelist.net/animelist/${data.username}`)
    } catch (error) {
      if (animeImportRun.current !== runId) return
      setAnimeImportError(error instanceof Error ? error.message : 'MyAnimeList import failed.')
    } finally {
      if (animeImportRun.current === runId) setAnimeImporting(false)
    }
  }

  async function captureRecapImage() {
    const element = recapCaptureRef.current
    if (!element || isCapturing) return

    setIsCapturing(true)
    setCaptureError('')
    await new Promise((resolve) => window.setTimeout(resolve, 100))

    const restoreForeignObjectStyles: Array<() => void> = []

    try {
      // html-to-image deep-clones <svg> subtrees without inlining their styles, so
      // HTML rendered inside chart <foreignObject> ticks would lose its CSS.
      element.querySelectorAll('foreignObject').forEach((foreignObject) => {
        foreignObject.querySelectorAll<HTMLElement>('*').forEach((node) => {
          const previousStyle = node.getAttribute('style')
          const computed = window.getComputedStyle(node)
          for (const property of Array.from(computed)) {
            const value = computed.getPropertyValue(property)
            if (value) node.style.setProperty(property, value)
          }
          restoreForeignObjectStyles.push(() => {
            if (previousStyle === null) node.removeAttribute('style')
            else node.setAttribute('style', previousStyle)
          })
        })
      })

      const captureWidth = element.scrollWidth
      const captureHeight = element.scrollHeight
      const dataUrl = await toPng(element, {
        pixelRatio: 2,
        width: captureWidth,
        height: captureHeight,
        backgroundColor: '#0f1115',
        filter: (node) =>
          !(
            node instanceof HTMLElement &&
            (node.classList.contains('recap-import-area') ||
              node.classList.contains('recap-import-error') ||
              node.classList.contains('recap-import-status'))
          ),
        style: {
          maxHeight: 'none',
          height: `${captureHeight}px`,
          overflow: 'visible',
        },
      })
      const modeSlug = mode === 'anime' ? 'anime' : mode === 'movies' ? 'movies' : 'games'
      const scopeSlug = scope === 'all' ? 'all-time' : String(RECAP_YEAR)
      const link = document.createElement('a')
      link.download = `zen-${modeSlug}-recap-${scopeSlug}.png`
      link.href = dataUrl
      link.click()
    } catch (error) {
      console.error('Recap image export failed:', error)
      setCaptureError('Could not create the image. Please try again.')
    } finally {
      restoreForeignObjectStyles.forEach((restore) => restore())
      setIsCapturing(false)
    }
  }

  function resetToDefault() {
    if (mode === 'anime') {
      animeImportRun.current += 1
      setAnime(initialAnime)
      setAnimeSource(DEFAULT_ANIME_SOURCE)
      setAnimeImportError(initialAnimeError)
      setAnimeImporting(false)
      setAnimeProfile('')
      return
    }
    if (mode === 'movies') {
      setMovies(initialMovies)
      setMovieSource(DEFAULT_MOVIES_SOURCE)
      setMovieImportError(initialMoviesError)
      return
    }
    setGames(initialGames)
    setSource(DEFAULT_GAMES_SOURCE)
    setImportError(initialError)
  }

  const controls = (
    <RecapImportControls
      mode={mode}
      onModeChange={setMode}
      onGamesFile={handleGamesUpload}
      onCollectionImport={handleCollectionImport}
      onMoviesFile={handleMoviesUpload}
      animeProfile={animeProfile}
      onAnimeProfileChange={setAnimeProfile}
      onAnimeImport={handleAnimeLinkImport}
      animeLoading={animeImporting}
      onCapture={captureRecapImage}
      capturing={isCapturing}
      captureError={captureError}
      onReset={resetToDefault}
      showReset={
        mode === 'movies'
          ? movieSource !== DEFAULT_MOVIES_SOURCE
          : mode === 'anime'
            ? animeSource !== DEFAULT_ANIME_SOURCE
            : source !== DEFAULT_GAMES_SOURCE
      }
    />
  )

  const mostPlayedLabel =
    mostPlayed.length > 0
      ? mostPlayed.map((game) => `${game.name}, ${formatHours(game.playtimeMinutes)} hours`).join('; ')
      : 'No playtime data'
  const genreLabel = genreData.map((slice) => `${slice.name}, ${slice.hours} hours`).join('; ')
  const monthlyLabel = monthColumns
    .filter((column) => column.rects.length > 0)
    .map(
      (column) =>
        `${column.name}: ${formatHours(column.minutes)} hours — ${column.rects
          .map((rect) =>
            rect.kind === 'game'
              ? `${rect.name} ${formatHours(rect.minutes)} hours`
              : `other ${rect.games.map((game) => `${game.name} ${formatHours(game.minutes)} hours`).join(', ')}`,
          )
          .join(', ')}`,
    )
    .join('; ')

  return (
    <main className="app dark recap-app">
      <header className="site-header">
        <a className="brand" href="/" aria-label="Zen Game Collection home">
          <span className="brand-mark">
            <Layers3 aria-hidden="true" />
          </span>
          <span>Zen Game Collection</span>
        </a>
        <nav className="topbar-switch" aria-label="Main navigation">
          <a href="/">Collection</a>
          <a href="/tiers">Tiers</a>
          <a href="/list">Lists</a>
          <a className="topbar-active" href="/recap" aria-current="page">
            Recap
          </a>
        </nav>
      </header>

      <div className="workspace recap-workspace" ref={recapCaptureRef}>
        {mode === 'movies' ? (
          <MoviesRecap
            movies={movies}
            controls={controls}
            importError={movieImportError}
            scope={scope}
            onScopeChange={setScope}
          />
        ) : mode === 'anime' ? (
          <AnimeRecap
            anime={anime}
            controls={controls}
            importError={animeImportError}
            importing={animeImporting}
            scope={scope}
            onScopeChange={setScope}
          />
        ) : yearGames.length === 0 || heroTopGames.length === 0 ? (
          <section className="recap-empty">
            <p className="recap-kicker">Nothing to recap yet</p>
            <h1>{scope === 'all' ? 'No games found.' : `No ${RECAP_YEAR} games found.`}</h1>
            <p>
              {scope === 'all' ? (
                <>
                  Add rows to <code>data/games.csv</code>, or import a CSV with the same columns to build your recap.
                </>
              ) : (
                <>
                  Add rows with a <code>completion_date</code> in {RECAP_YEAR} to <code>data/games.csv</code>, or import
                  a CSV with the same columns to build your recap.
                </>
              )}
            </p>
            <div className="recap-empty-scope">
              <RecapScopeSwitch scope={scope} onScopeChange={setScope} />
            </div>
            {controls}
            {importError ? (
              <p className="recap-import-error" role="alert">
                <AlertCircle aria-hidden="true" />
                {importError}
              </p>
            ) : null}
          </section>
        ) : (
          <>
            <section className="recap-hero" aria-labelledby="recap-title">
              <span className="recap-year" aria-hidden="true">
                {scope === 'all' ? 'ALL' : RECAP_YEAR}
              </span>
              <div className="recap-hero-copy">
                <div className="recap-scope-slot">
                  <RecapScopeSwitch scope={scope} onScopeChange={setScope} />
                </div>
                <h1 id="recap-title">
                  Your year,
                  <br />
                  <em>leveled up.</em>
                </h1>
                <p className="recap-lede">
                  {gameCountLabel(summary.gameCount)} added and {formatHours(summary.totalMinutes)} hours logged{' '}
                  {periodPhrase}.{' '}
                  {scope === 'year'
                    ? releasedSameYear === 0
                      ? `None of them were released in ${RECAP_YEAR}.`
                      : `${releasedSameYear} of them ${releasedSameYear === 1 ? 'was' : 'were'} released in ${RECAP_YEAR} — the same year ${releasedSameYear === 1 ? 'it was' : 'they were'} logged.`
                    : `${releasedSameYear} of them ${releasedSameYear === 1 ? 'was' : 'were'} released the same year ${releasedSameYear === 1 ? 'it was' : 'they were'} logged.`}{' '}
                  To fit it all in, that&apos;s{' '}
                  {scope === 'year' ? `${formatNumber(dailyPlaytimeHours)} hours a day — or ` : ''}
                  {formatNumber(straightThroughDays)} days straight without sleep.
                </p>
                {controls}
                {importError ? (
                  <p className="recap-import-error" role="alert">
                    <AlertCircle aria-hidden="true" />
                    {importError}
                  </p>
                ) : null}
              </div>

              <aside
                className="recap-hero-hand recap-hero-hand-games"
                aria-label="Your highest-rated games"
              >
                <ol
                  className="recap-hand-deck"
                  data-count={heroTopGames.length}
                  onMouseLeave={() => setActiveHandCard(null)}
                >
                  {(HERO_HAND_SLOTS[heroTopGames.length] ?? heroTopGames.map((_, index) => index)).map(
                    (gameIndex, slotIndex) => {
                      const game = heroTopGames[gameIndex]
                      if (!game) return null
                      const slotOffset = slotIndex - (heroTopGames.length - 1) / 2
                      const cardLift = Math.round(Math.abs(slotOffset) * 4.5)
                      return (
                        <li
                          key={game.id}
                          className="recap-hand-card"
                          style={
                            {
                              '--rank': gameIndex,
                              '--slot': slotOffset,
                              '--shift-y': `${cardLift}px`,
                            } as CSSProperties
                          }
                          tabIndex={0}
                          data-active={activeHandCard === gameIndex ? 'true' : undefined}
                          onClick={() =>
                            setActiveHandCard((current) => (current === gameIndex ? null : gameIndex))
                          }
                        >
                          <span className="sr-only">
                            Rank {gameIndex + 1}: {game.name}, score {game.userRating.toFixed(1)} out of 10,{' '}
                            {formatHours(game.playtimeMinutes)} hours played.
                          </span>
                          <GameCover game={game} className="recap-hand-cover" />
                          <div className="recap-hand-shade" aria-hidden="true" />
                          <div className="recap-hand-meta" aria-hidden="true">
                            <div className="recap-hand-metrics">
                              <div className="recap-hand-metric">
                                <span>Playtime</span>
                                <strong>{formatHours(game.playtimeMinutes)}h</strong>
                              </div>
                              <div className="recap-hand-metric is-score">
                                <span>Score</span>
                                <strong>{game.userRating.toFixed(1)}</strong>
                              </div>
                            </div>
                          </div>
                        </li>
                      )
                    },
                  )}
                </ol>
              </aside>
            </section>

            <section
              className="recap-stats"
              aria-label={scope === 'all' ? 'All time at a glance' : `${RECAP_YEAR} at a glance`}
            >
              <div className="recap-stat">
                <span className="recap-stat-label">Games added</span>
                <strong className="recap-stat-value">{summary.gameCount}</strong>
                <span className="recap-stat-note">{scope === 'all' ? 'all time' : `in ${RECAP_YEAR}`}</span>
              </div>
              <div className="recap-stat">
                <span className="recap-stat-label">Hours played</span>
                <strong className="recap-stat-value">{formatHours(summary.totalMinutes)}</strong>
                <span className="recap-stat-note">across {gameCountLabel(summary.gameCount)}</span>
              </div>
              <div className="recap-stat">
                <span className="recap-stat-label">Average score</span>
                <strong className="recap-stat-value">{summary.averageRating.toFixed(1)}</strong>
                <span className="recap-stat-note">out of 10</span>
              </div>
              <div className="recap-stat">
                <span className="recap-stat-label">Top genre</span>
                <strong className="recap-stat-value is-text">{topGenre?.name ?? '—'}</strong>
                <span className="recap-stat-note">
                  {topGenre ? `${formatHours(topGenre.minutes)} hours across ${gameCountLabel(topGenre.gameCount)}` : 'No genre data'}
                </span>
              </div>
            </section>

            <section className="recap-section" aria-labelledby="recap-favorites-title">
              <header className="recap-section-head">
                <p className="recap-kicker">The favorites</p>
                <h2 id="recap-favorites-title">Your highest-rated games.</h2>
                <p>
                  Every score you gave games {addedPhrase}, ranked highest first. Bar length maps to your rating, and
                  the arrows page through 10 games at a time.
                </p>
              </header>
              <Scorecard games={topRated} />
            </section>

            <section className="recap-section" aria-labelledby="recap-era-title">
              <header className="recap-section-head">
                <p className="recap-kicker">Release radar</p>
                <h2 id="recap-era-title">Fresh drops, or a deep backlog?</h2>
                <p>
                  Every game {addedPhrase}, grouped by when it first came out: this year&apos;s releases, the last{' '}
                  {RECENT_RELEASE_WINDOW_YEARS} years, and everything older. Hover a slice — or a row — to see the
                  most-played games in that group.
                </p>
              </header>
              <div className="recap-card recap-chart-card recap-era-card">
                <div className="recap-card-head">
                  <div>
                    <h3>When your games were released</h3>
                    <p>
                      Share of the {gameCountLabel(summary.gameCount)} {addedPhrase}
                    </p>
                  </div>
                  <span className="recap-card-badge is-accent">
                    {scope === 'all'
                      ? `${summary.gameCount} games`
                      : `${releasedSameYear}/${summary.gameCount} released in ${RECAP_YEAR}`}
                  </span>
                </div>
                <ReleaseEraChart data={eraData} totalGames={summary.gameCount} scope={scope} />
              </div>
            </section>

            <section className="recap-section" aria-labelledby="recap-hours-title">
                <header className="recap-section-head">
                  <p className="recap-kicker">Time well spent</p>
                  <h2 id="recap-hours-title">Where your hours went.</h2>
                  <p>
                    Your most-played games {scope === 'all' ? 'of all time' : 'of the year'}, measured by total time on
                    the clock.
                  </p>
                </header>
                <div className="recap-card recap-chart-card">
                  <div className="recap-card-head">
                    <div>
                      <h3>Hours by game</h3>
                      <p>Top {mostPlayed.length} games by playtime</p>
                    </div>
                    <span className="recap-card-badge is-accent">{formatHours(summary.totalMinutes)} hrs total</span>
                  </div>
                  <div
                    className="recap-mp-chart"
                    role="img"
                    aria-label={`Column chart of most played games: ${mostPlayedLabel}`}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={mostPlayedChartData}
                        margin={{ top: 24, right: 4, left: 4, bottom: 4 }}
                        barCategoryGap="8%"
                      >
                        <YAxis
                          hide
                          domain={[0, Number((maxGameHours * 1.18).toFixed(1))]}
                        />
                        <XAxis
                          dataKey="id"
                          type="category"
                          tickLine={false}
                          axisLine={false}
                          interval={0}
                          height={82}
                          tick={<MostPlayedTick games={mostPlayed} />}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                          content={<MostPlayedTooltip games={mostPlayed} />}
                        />
                        <Bar dataKey="hours" radius={[7, 7, 2, 2]} maxBarSize={38} isAnimationActive={false}>
                          {mostPlayedChartData.map((entry, index) => (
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
                  <ul className="recap-mp-mobile" aria-label={`Most played games: ${mostPlayedLabel}`}>
                    {mostPlayed.map((game, index) => (
                      <li key={game.id}>
                        <GameCover game={game} className="recap-mp-mobile-cover" />
                        <div className="recap-mp-mobile-main">
                          <div className="recap-mp-mobile-top">
                            <span className="recap-mp-mobile-name">{game.name}</span>
                            <strong>{formatHours(game.playtimeMinutes)}h</strong>
                          </div>
                          <div className="recap-mp-mobile-track" aria-hidden="true">
                            <span
                              className={index === 0 ? 'is-top' : undefined}
                              style={{ width: `${Math.max(5, ((game.playtimeMinutes / 60) / maxGameHours) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              <section className="recap-section" aria-labelledby="recap-genres-title">
                <header className="recap-section-head">
                  <p className="recap-kicker">Taste check</p>
                  <h2 id="recap-genres-title">The genres you lived in.</h2>
                  <p>
                    Each game is grouped by its first-listed genre, so the hours add up to your{' '}
                    {scope === 'all' ? 'full history' : 'full year'}.
                  </p>
                </header>
                <div className="recap-card recap-chart-card recap-genre-card">
                  <div className="recap-card-head">
                    <div>
                      <h3>Hours by main genre</h3>
                      <p>Share of your {formatHours(summary.totalMinutes)} hours</p>
                    </div>
                    <span className="recap-card-badge">Top {shownGenreCount}</span>
                  </div>
                  <div className="recap-genre-layout">
                    <div className="recap-donut-wrap">
                      <div role="img" aria-label={`Donut chart of genres by hours: ${genreLabel}`} className="recap-donut-chart">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Tooltip content={<GenreTooltip />} wrapperStyle={{ zIndex: 8 }} />
                            <Pie
                              data={genreData}
                              dataKey="minutes"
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
                        <strong>{formatHours(summary.totalMinutes)}</strong>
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
                </div>
              </section>

            <section className="recap-section" aria-labelledby="recap-studios-title">
              <header className="recap-section-head">
                <p className="recap-kicker">Studio loyalty</p>
                <h2 id="recap-studios-title">The developers behind your year.</h2>
                <p>
                  Studios ranked by how many games you added from each, with playtime breaking ties. Each game counts
                  once, toward its first-listed studio — hover a studio to see its games.
                </p>
              </header>
              <div className="recap-dev-grid">
                {topDevelopers.map((developer, index) => (
                  <DeveloperCard
                    key={developer.name}
                    developer={developer}
                    maxGames={maxDeveloperGames}
                    index={index}
                  />
                ))}
              </div>
            </section>

            <section className="recap-section" aria-labelledby="recap-months-title">
              <header className="recap-section-head">
                <p className="recap-kicker">Month by month</p>
                <h2 id="recap-months-title">{scope === 'all' ? 'How it all unfolded.' : 'How the year unfolded.'}</h2>
                <p>
                  Every month is one column, scaled to its total hours, and games stack on top of each other — each
                  block is sized by its own playtime, and hovering a block shows the details.
                  {scope === 'year'
                    ? ' Below the chart, flip through the months one at a time to see what you beat and how the month added up.'
                    : ''}
                </p>
              </header>
              <div className="recap-card recap-chart-card recap-month-chart-card">
                <div className="recap-card-head">
                  <div>
                    <h3>Playtime by month</h3>
                  </div>
                  <span className="recap-card-badge">{gameCountLabel(yearGames.length)}</span>
                </div>
                <MonthStackChart
                  columns={monthColumns}
                  ariaLabel={`Scaled stacked bar chart of playtime by month: ${monthlyLabel}`}
                />
              </div>

              {scope === 'year' ? <MonthCarousel months={monthSpotlights} /> : null}
            </section>

            
          </>
        )}
      </div>
    </main>
  )
}
