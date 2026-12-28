'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties, ReactNode } from 'react'
import { AlertCircle, ArrowUpRight, ChevronDown, Layers3, RotateCcw, Upload } from 'lucide-react'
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
  getDeveloperBreakdown,
  getGenreBreakdown,
  getMonthlyBreakdown,
  getMostPlayedGames,
  getPlatformBreakdown,
  getRecapSummary,
  getTopRatedGames,
  getYearGames,
  RECAP_YEAR,
  RecapCsvError,
  parseRecapCsv,
  type DeveloperEntry,
  type GenreSlice,
  type RecapGame,
} from '../../lib/recap'

const DEFAULT_SOURCE = 'data/games.csv'

const GENRE_COLORS = ['#d7f35f', '#78a9f2', '#e4f3a0', '#a9c4f4', '#7d8795', '#4d5563', '#363c46']

type RecapDashboardProps = {
  initialGames: RecapGame[]
  initialError?: string
}

type GenreChartSlice = GenreSlice & { color: string; share: number; hours: string }

type MonthRect = {
  id: string
  kind: 'game' | 'other'
  name: string
  color: string
  minutes: number
  share: number
  games: { id: string; name: string; minutes: number }[]
}

type MonthColumn = {
  monthIndex: number
  label: string
  name: string
  minutes: number
  rects: MonthRect[]
}

const MONTH_RECT_COLORS = ['#d7f35f', '#78a9f2', '#a9c4f4']
const MONTH_OTHER_COLOR = '#4d5563'

type TooltipPayloadItem = { payload?: unknown }
type ChartTooltipProps = { active?: boolean; payload?: TooltipPayloadItem[] }

function gameCountLabel(count: number) {
  return `${count} ${count === 1 ? 'game' : 'games'}`
}

function initialsFor(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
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
  const [failed, setFailed] = useState(false)
  const imageRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    setFailed(false)
    const image = imageRef.current
    if (image && image.complete && image.naturalWidth === 0) {
      setFailed(true)
    }
  }, [game.imageUrl])

  if (!game.imageUrl || failed) {
    return (
      <span className={`recap-cover-fallback ${className}`} aria-hidden="true">
        {initialsFor(game.name)}
      </span>
    )
  }

  return (
    <img
      ref={imageRef}
      className={className}
      src={game.imageUrl}
      alt={decorative ? '' : `${game.name} cover art`}
      loading="lazy"
      decoding="async"
      aria-hidden={decorative || undefined}
      onError={() => setFailed(true)}
    />
  )
}

function ImportCsvButton({
  onFileChange,
  label = 'Import CSV',
}: {
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void
  label?: string
}) {
  return (
    <label className="recap-import-button">
      <Upload aria-hidden="true" />
      <span>{label}</span>
      <input type="file" accept=".csv,text/csv" onChange={onFileChange} />
    </label>
  )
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

function MonthOther({ monthName, games }: { monthName: string; games: RecapGame[] }) {
  const [open, setOpen] = useState(false)
  const popoverId = useId()
  const minutes = games.reduce((sum, game) => sum + game.playtimeMinutes, 0)

  return (
    <li
      className={`recap-month-other${open ? ' is-open' : ''}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={(event) => {
        if (!event.currentTarget.contains(document.activeElement)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false)
      }}
    >
      <button
        type="button"
        className="recap-month-other-trigger"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <span className="recap-month-other-label">Other</span>
        <span className="recap-month-other-count">{gameCountLabel(games.length)}</span>
        <span className="recap-month-other-hours">{formatHours(minutes)}h</span>
      </button>
      <div id={popoverId} role="tooltip" className="recap-month-popover">
        <p className="recap-month-popover-title">{monthName} · Other</p>
        <ul>
          {games.map((game) => (
            <li key={game.id}>
              <span>{game.name}</span>
              <strong>{formatHours(game.playtimeMinutes)}h</strong>
            </li>
          ))}
        </ul>
      </div>
    </li>
  )
}

function DeveloperCard({
  developer,
  maxMinutes,
  index,
}: {
  developer: DeveloperEntry
  maxMinutes: number
  index: number
}) {
  const [open, setOpen] = useState(false)
  const popoverId = useId()
  const barWidth = Math.max(6, Math.round((developer.minutes / maxMinutes) * 100))
  const gameCount = developer.games.length

  return (
    <article
      className={`recap-dev-card${open ? ' is-open' : ''}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false)
      }}
    >
      <div className="recap-dev-top">
        <div>
          <h3>{developer.name}</h3>
          <p>
            {gameCount} {gameCount === 1 ? 'game' : 'games'} played
          </p>
        </div>
        <span className="recap-dev-hours">{formatHours(developer.minutes)} hrs</span>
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
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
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

type TreemapEntry<T> = { item: T; value: number }
type TreemapBox<T> = { item: T; x: number; y: number; w: number; h: number }

const TREEMAP_FALLBACK_SIZE = { width: 820, height: 380 }
const MONTH_GAP = 2
const TILE_GAP = 1.5

function worstAspect(areas: number[], side: number) {
  const sum = areas.reduce((total, area) => total + area, 0)
  const max = Math.max(...areas)
  const min = Math.min(...areas)
  return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min))
}

function squarify<T>(entries: TreemapEntry<T>[], x: number, y: number, w: number, h: number): TreemapBox<T>[] {
  const positive = entries.filter((entry) => entry.value > 0).sort((a, b) => b.value - a.value)
  const totalValue = positive.reduce((sum, entry) => sum + entry.value, 0)
  if (totalValue <= 0 || w <= 0 || h <= 0) return []

  const areas = positive.map((entry) => ({ item: entry.item, area: (entry.value / totalValue) * w * h }))
  const boxes: TreemapBox<T>[] = []
  let cx = x
  let cy = y
  let cw = w
  let ch = h
  let index = 0

  while (index < areas.length) {
    const side = Math.min(cw, ch)
    const row = [areas[index].area]
    let next = index + 1

    while (next < areas.length) {
      const candidate = [...row, areas[next].area]
      if (worstAspect(candidate, side) <= worstAspect(row, side)) {
        row.push(areas[next].area)
        next += 1
      } else {
        break
      }
    }

    const rowArea = row.reduce((total, area) => total + area, 0)
    let cursor = index
    if (cw >= ch) {
      const rowWidth = rowArea / ch
      let oy = cy
      for (const area of row) {
        const height = area / rowWidth
        boxes.push({ item: areas[cursor].item, x: cx, y: oy, w: rowWidth, h: height })
        oy += height
        cursor += 1
      }
      cx += rowWidth
      cw -= rowWidth
    } else {
      const rowHeight = rowArea / cw
      let ox = cx
      for (const area of row) {
        const width = area / rowHeight
        boxes.push({ item: areas[cursor].item, x: ox, y: cy, w: width, h: rowHeight })
        ox += width
        cursor += 1
      }
      cy += rowHeight
      ch -= rowHeight
    }
    index = next
  }

  return boxes
}

function treemapPercentStyle(box: { x: number; y: number; w: number; h: number }, width: number, height: number, inset = 0): CSSProperties {
  return {
    left: `${((box.x + inset) / width) * 100}%`,
    top: `${((box.y + inset) / height) * 100}%`,
    width: `${(Math.max(box.w - inset * 2, 0) / width) * 100}%`,
    height: `${(Math.max(box.h - inset * 2, 0) / height) * 100}%`,
  }
}

type TreemapHover = {
  key: string
  column: MonthColumn
  rect: MonthRect
  left: number
  top: number
  below: boolean
}

function MonthTreemap({ columns, ariaLabel }: { columns: MonthColumn[]; ariaLabel: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const tooltipId = useId()
  const [size, setSize] = useState(TREEMAP_FALLBACK_SIZE)
  const [hovered, setHovered] = useState<TreemapHover | null>(null)

  useEffect(() => {
    const node = containerRef.current
    if (!node) return
    const measure = () => {
      const bounds = node.getBoundingClientRect()
      if (bounds.width <= 0 || bounds.height <= 0) return
      setSize((current) =>
        Math.abs(current.width - bounds.width) < 0.5 && Math.abs(current.height - bounds.height) < 0.5
          ? current
          : { width: bounds.width, height: bounds.height },
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const layout = useMemo(() => {
    const { width, height } = size
    const monthBoxes = squarify(
      columns.map((column) => ({ item: column, value: column.minutes })),
      0,
      0,
      width,
      height,
    )

    return monthBoxes.map((monthBox) => {
      const column = monthBox.item
      const innerX = monthBox.x + MONTH_GAP
      const innerY = monthBox.y + MONTH_GAP
      const innerW = Math.max(monthBox.w - MONTH_GAP * 2, 0)
      const innerH = Math.max(monthBox.h - MONTH_GAP * 2, 0)
      const showLabel = innerW >= 56 && innerH >= 40
      const labelHeight = showLabel ? 19 : 0
      const tiles = squarify(
        column.rects.map((rect) => ({ item: rect, value: rect.minutes })),
        innerX,
        innerY + labelHeight,
        innerW,
        Math.max(innerH - labelHeight, 0),
      ).map((box) => ({ rect: box.item, box }))

      return { column, monthBox, showLabel, tiles }
    })
  }, [columns, size])

  if (layout.length === 0) {
    return (
      <p className="recap-month-treemap is-empty" role="group" aria-label={ariaLabel}>
        No playtime recorded yet.
      </p>
    )
  }

  function showTip(column: MonthColumn, rect: MonthRect, box: TreemapBox<MonthRect>) {
    const { width, height } = size
    const centerX = box.x + box.w / 2
    const centerY = (box.y + box.h / 2) / height * 100
    const tipHalf = Math.min(105, Math.max(width / 2 - 8, 0))
    const leftPx = Math.min(Math.max(centerX, tipHalf + 4), Math.max(width - tipHalf - 4, tipHalf + 4))

    setHovered({
      key: `${column.monthIndex}-${rect.id}`,
      column,
      rect,
      left: (leftPx / width) * 100,
      top: centerY,
      below: centerY < 42,
    })
  }

  return (
    <div
      ref={containerRef}
      className="recap-month-treemap"
      role="group"
      aria-label={ariaLabel}
      onMouseLeave={() => setHovered(null)}
      onClick={() => setHovered(null)}
    >
      {layout.map(({ column, monthBox, showLabel }) => (
        <div
          key={column.monthIndex}
          className="recap-month-block"
          style={treemapPercentStyle(monthBox, size.width, size.height, MONTH_GAP)}
        >
          {showLabel ? (
            <span className="recap-month-block-label">
              <span>{column.label}</span>
              <strong>{formatHours(column.minutes)}h</strong>
            </span>
          ) : null}
        </div>
      ))}
      {layout.flatMap(({ column, tiles }) =>
        tiles.map(({ rect, box }) => {
          const key = `${column.monthIndex}-${rect.id}`
          const isOpen = hovered?.key === key
          const hours = formatHours(rect.minutes)
          const ariaLabelRect =
            rect.kind === 'game'
              ? `${rect.name}, ${hours} hours in ${column.name}`
              : `Other in ${column.name}: ${gameCountLabel(rect.games.length)}, ${hours} hours`

          return (
            <button
              key={key}
              type="button"
              className={`recap-month-tile is-${rect.kind}${isOpen ? ' is-open' : ''}`}
              style={{ ...treemapPercentStyle(box, size.width, size.height, TILE_GAP), backgroundColor: rect.color }}
              aria-label={ariaLabelRect}
              aria-describedby={isOpen ? tooltipId : undefined}
              onMouseEnter={() => showTip(column, rect, box)}
              onFocus={() => showTip(column, rect, box)}
              onBlur={() => setHovered(null)}
              onClick={(event) => {
                event.stopPropagation()
                showTip(column, rect, box)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setHovered(null)
              }}
            />
          )
        }),
      )}
      {hovered ? (
        <div
          id={tooltipId}
          role="tooltip"
          className={`recap-treemap-tip ${hovered.below ? 'is-below' : 'is-above'}`}
          style={{ left: `${hovered.left}%`, top: `${hovered.top}%` }}
        >
          {hovered.rect.kind === 'game' ? (
            <>
              <p className="recap-treemap-tip-title">{hovered.rect.name}</p>
              <p className="recap-treemap-tip-line">
                <strong>{formatHours(hovered.rect.minutes)} hours</strong> · {hovered.rect.share.toFixed(0)}% of{' '}
                {hovered.column.name}
              </p>
            </>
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

export function RecapDashboard({ initialGames, initialError = '' }: RecapDashboardProps) {
  const [games, setGames] = useState(initialGames)
  const [source, setSource] = useState(DEFAULT_SOURCE)
  const [importError, setImportError] = useState(initialError)

  const yearGames = useMemo(() => getYearGames(games), [games])
  const excludedCount = games.length - yearGames.length

  const summary = useMemo(() => getRecapSummary(yearGames), [yearGames])
  const topRated = useMemo(() => getTopRatedGames(yearGames, 10), [yearGames])
  const mostPlayed = useMemo(() => getMostPlayedGames(yearGames, 10), [yearGames])
  const genreBreakdown = useMemo(() => getGenreBreakdown(yearGames), [yearGames])
  const developerBreakdown = useMemo(() => getDeveloperBreakdown(yearGames), [yearGames])
  const months = useMemo(() => getMonthlyBreakdown(yearGames), [yearGames])
  const platforms = useMemo(() => getPlatformBreakdown(yearGames), [yearGames])

  const featureGame = mostPlayed[0]
  const topGenre = genreBreakdown[0]
  const topPlatform = platforms[0]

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
  const topDevelopers = developerBreakdown.slice(0, 6)
  const maxDeveloperMinutes = topDevelopers[0]?.minutes || 1
  const maxGameHours = Math.max(...mostPlayed.map((game) => game.playtimeMinutes / 60), 1)

  const mostPlayedChartData = mostPlayed.map((game) => ({
    id: game.id,
    hours: Number((game.playtimeMinutes / 60).toFixed(1)),
  }))

  async function handleCsvUpload(event: ChangeEvent<HTMLInputElement>) {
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
    } catch (error) {
      setImportError(error instanceof RecapCsvError ? error.message : 'That CSV could not be read. Check the file and try again.')
    } finally {
      input.value = ''
    }
  }

  function resetToDefault() {
    setGames(initialGames)
    setSource(DEFAULT_SOURCE)
    setImportError(initialError)
  }

  const topRatedLabel = topRated.length > 0 ? topRated.map((game) => `${game.name} ${game.userRating.toFixed(1)}`).join(', ') : 'No rated games'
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
        <a className="brand" href="/" aria-label="tierly home">
          <span className="brand-mark">
            <Layers3 aria-hidden="true" />
          </span>
          <span>tierly</span>
        </a>
        <nav className="topbar-switch" aria-label="Main navigation">
          <a href="/">Tier maker</a>
          <a href="/list">Lists</a>
          <a className="topbar-active" href="/recap" aria-current="page">
            Recap
          </a>
        </nav>
      </header>

      <div className="workspace recap-workspace">
        {yearGames.length === 0 || !featureGame ? (
          <section className="recap-empty">
            <p className="recap-kicker">Nothing to recap yet</p>
            <h1>No {RECAP_YEAR} games found.</h1>
            <p>
              Add rows with an <code>added_on</code> date in {RECAP_YEAR} to <code>data/games.csv</code>, or import a
              CSV with the same columns to build your recap.
            </p>
            <div className="recap-hero-actions">
              <ImportCsvButton onFileChange={handleCsvUpload} />
              {source !== DEFAULT_SOURCE ? (
                <button type="button" className="recap-reset-button" onClick={resetToDefault}>
                  <RotateCcw aria-hidden="true" />
                  Use default CSV
                </button>
              ) : null}
            </div>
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
                {RECAP_YEAR}
              </span>
              <div className="recap-hero-copy">
                <p className="recap-eyebrow">Your year in games · {RECAP_YEAR}</p>
                <h1 id="recap-title">
                  Your year,
                  <br />
                  <em>leveled up.</em>
                </h1>
                <p className="recap-lede">
                  {gameCountLabel(summary.gameCount)} added and {formatHours(summary.totalMinutes)} hours logged in{' '}
                  {RECAP_YEAR}. Here is the year, sorted by the scores you gave and the time you actually spent.
                </p>
                <div className="recap-hero-actions">
                  <ImportCsvButton onFileChange={handleCsvUpload} />
                  {source !== DEFAULT_SOURCE ? (
                    <button type="button" className="recap-reset-button" onClick={resetToDefault}>
                      <RotateCcw aria-hidden="true" />
                      Use default CSV
                    </button>
                  ) : null}
                </div>
                <p className="recap-source" aria-live="polite">
                  {source} · {gameCountLabel(yearGames.length)} from {RECAP_YEAR}
                  {excludedCount > 0
                    ? ` · ${excludedCount} row${excludedCount === 1 ? '' : 's'} outside ${RECAP_YEAR} ignored`
                    : ''}
                </p>
                {importError ? (
                  <p className="recap-import-error" role="alert">
                    <AlertCircle aria-hidden="true" />
                    {importError}
                  </p>
                ) : null}
              </div>

              <aside className="recap-hero-feature" aria-label="Most played game of the year">
                <div className="recap-feature-poster">
                  <GameCover key={featureGame.id} game={featureGame} className="recap-feature-cover" decorative={false} />
                  <span className="recap-feature-tag">Most played</span>
                </div>
                <div className="recap-feature-info">
                  <p className="recap-feature-eyebrow">Your year in one save file</p>
                  <h2>{featureGame.name}</h2>
                  <p className="recap-feature-dev">{featureGame.developers.join(' · ') || 'Unknown studio'}</p>
                  <div className="recap-feature-numbers">
                    <div>
                      <strong>{formatHours(featureGame.playtimeMinutes)}</strong>
                      <span>hours</span>
                    </div>
                    <div>
                      <strong>{featureGame.userRating.toFixed(1)}</strong>
                      <span>your score</span>
                    </div>
                    <div>
                      <strong>{featureGame.platform}</strong>
                      <span>platform</span>
                    </div>
                  </div>
                </div>
              </aside>
            </section>

            <section className="recap-stats" aria-label={`${RECAP_YEAR} at a glance`}>
              <div className="recap-stat">
                <span className="recap-stat-label">Games added</span>
                <strong className="recap-stat-value">{summary.gameCount}</strong>
                <span className="recap-stat-note">in {RECAP_YEAR}</span>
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
                  Your top scores from games added in {RECAP_YEAR}. Bar length maps to your rating, so the games you loved
                  most sit at the top.
                </p>
              </header>
              <div className="recap-card recap-fav-card">
                <div className="recap-card-head">
                  <div>
                    <h3>The scorecard</h3>
                    <p>Ranked by your personal rating{topRated[0] ? ` · #1 is ${topRated[0].name}` : ''}</p>
                  </div>
                  <span className="recap-card-badge">Top {topRated.length}</span>
                </div>
                <ol className="recap-fav-list" aria-label={topRatedLabel}>
                  {topRated.map((game, index) => (
                    <li
                      key={game.id}
                      className="recap-fav-row"
                      style={{ '--delay': `${index * 45}ms` } as CSSProperties}
                    >
                      <span className="recap-fav-rank" aria-label={`Rank ${index + 1}`}>
                        {String(index + 1).padStart(2, '0')}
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
                  ))}
                </ol>
              </div>
            </section>

            <div className="recap-split">
              <section className="recap-section" aria-labelledby="recap-hours-title">
                <header className="recap-section-head">
                  <p className="recap-kicker">Time well spent</p>
                  <h2 id="recap-hours-title">Where your hours went.</h2>
                  <p>Your most-played games of the year, measured by total time on the clock.</p>
                </header>
                <div className="recap-card recap-chart-card">
                  <div className="recap-card-head">
                    <div>
                      <h3>Hours by game</h3>
                      <p>Top {mostPlayed.length} games by playtime</p>
                    </div>
                    <span className="recap-card-badge">{formatHours(summary.totalMinutes)} hrs total</span>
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
                  <p>Each game is grouped by its first-listed genre, so the hours add up to your full year.</p>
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
            </div>

            <section className="recap-section" aria-labelledby="recap-studios-title">
              <header className="recap-section-head">
                <p className="recap-kicker">Studio loyalty</p>
                <h2 id="recap-studios-title">The developers behind your year.</h2>
                <p>
                  Each game counts once, toward its first-listed studio. Bars are scaled to your most-played studio —
                  hover a studio to see which games made up its hours.
                </p>
              </header>
              <div className="recap-dev-grid">
                {topDevelopers.map((developer, index) => (
                  <DeveloperCard
                    key={developer.name}
                    developer={developer}
                    maxMinutes={maxDeveloperMinutes}
                    index={index}
                  />
                ))}
              </div>
            </section>

            <section className="recap-section" aria-labelledby="recap-months-title">
              <header className="recap-section-head">
                <p className="recap-kicker">Month by month</p>
                <h2 id="recap-months-title">How the year unfolded.</h2>
                <p>
                  Each month gets a block sized by its total hours, and inside it every game gets a block sized by its
                  playtime — bigger months and bigger games take up more space. Hover a tile for the details, or hover
                  &ldquo;Other&rdquo; for the smaller games.
                </p>
              </header>
              <div className="recap-card recap-chart-card recap-month-chart-card">
                <div className="recap-card-head">
                  <div>
                    <h3>Playtime by month added</h3>
                    <p>Block area is proportional to hours — months and games both scale with playtime</p>
                  </div>
                  <span className="recap-card-badge">{gameCountLabel(yearGames.length)}</span>
                </div>
                <MonthTreemap
                  columns={monthColumns}
                  ariaLabel={`Treemap of playtime by month, where block area is proportional to hours: ${monthlyLabel}`}
                />
              </div>

              <div className="recap-month-grid">
                {months.map((month) => {
                  const visibleGames = month.games.slice(0, 3)
                  const otherGames = month.games.slice(3)

                  return (
                    <article
                      key={month.monthIndex}
                      className={`recap-month-card${month.games.length === 0 ? ' is-empty' : ''}`}
                    >
                      <header className="recap-month-head">
                        <h3>{month.name}</h3>
                        <span className="recap-month-hours">
                          {month.games.length > 0 ? `${formatHours(month.minutes)}h` : '—'}
                        </span>
                      </header>
                      {month.games.length > 0 ? (
                        <ul className="recap-month-games" aria-label={`${month.name} games and playtime`}>
                          {visibleGames.map((game) => (
                            <li key={game.id} className="recap-month-game-row">
                              <GameCover game={game} className="recap-month-game-cover" />
                              <span className="recap-month-game-name" title={game.name}>
                                {game.name}
                              </span>
                              <span className="recap-month-game-hours">{formatHours(game.playtimeMinutes)}h</span>
                            </li>
                          ))}
                          {otherGames.length > 0 ? <MonthOther monthName={month.name} games={otherGames} /> : null}
                        </ul>
                      ) : (
                        <p className="recap-month-empty">No games added this month.</p>
                      )}
                    </article>
                  )
                })}
              </div>
            </section>

            <footer className="recap-footer">
              <span>
                Built from {source} · only games added in {RECAP_YEAR} count toward this recap.
                {topPlatform ? ` Most hours on ${topPlatform.name}.` : ''}
              </span>
              <a href="/list">
                Turn it into an awards list
                <ArrowUpRight aria-hidden="true" />
              </a>
            </footer>
          </>
        )}
      </div>
    </main>
  )
}
