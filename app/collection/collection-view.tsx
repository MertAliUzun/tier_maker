'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  CircleCheck,
  CircleSlash,
  Download,
  GalleryVerticalEnd,
  Gamepad2,
  Heart,
  ImageDown,
  LayoutGrid,
  Layers3,
  Plus,
  Star,
  Upload,
} from 'lucide-react'
import { toPng } from 'html-to-image'
import { csvToGames, gamesToCsv, mergeCollectionGames } from './csv'
import { GameForm } from './game-form'
import { HypeHearts, PlatinumMark, RatingStars } from './rating-stars'
import {
  COLLECTION_STORAGE_KEY,
  createEmptyGame,
  createId,
  isSafeImageUrl,
  parseStoredGames,
  type CollectionGame,
  type PlayedStatus,
} from './types'

type FormTarget = { mode: 'add' } | { mode: 'edit'; gameId: string }
type SortKey = 'title' | 'release_date' | 'score' | 'playtime' | 'completion_date'
type SortDirection = 'asc' | 'desc'
type ViewMode = 'card' | 'poster'

type SectionTab = {
  value: PlayedStatus
  label: string
  icon: typeof CircleCheck
  emptyTitle: string
  emptyCopy: string
}

const SECTION_TABS: SectionTab[] = [
  {
    value: 'completed',
    label: 'Collection',
    icon: CircleCheck,
    emptyTitle: 'No completed games yet',
    emptyCopy: 'Finish a game and add it with the Completed status to start your shelf.',
  },
  {
    value: 'dropped',
    label: 'Dropped',
    icon: CircleSlash,
    emptyTitle: 'Nothing dropped yet',
    emptyCopy: 'Games you decide to set aside will show up here once you mark them as dropped.',
  },
  {
    value: 'backlog',
    label: 'Backlog',
    icon: Bookmark,
    emptyTitle: 'Your backlog is empty',
    emptyCopy: 'Add the games you want to play someday and mark them as backlog.',
  },
]

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'title', label: 'Title' },
  { key: 'release_date', label: 'Release date' },
  { key: 'score', label: 'User score' },
  { key: 'playtime', label: 'Playtime' },
  { key: 'completion_date', label: 'Completion date' },
]

const BACKLOG_SCORE_LABEL = 'Hype score'

function sortOptionLabel(option: { key: SortKey; label: string }, status: PlayedStatus) {
  return option.key === 'score' && status === 'backlog' ? BACKLOG_SCORE_LABEL : option.label
}

function sortTitle(game: CollectionGame) {
  return game.sorting_title.trim() || game.name
}

const VIEW_OPTIONS: { key: ViewMode; label: string; icon: typeof LayoutGrid }[] = [
  { key: 'card', label: 'Card', icon: LayoutGrid },
  { key: 'poster', label: 'Poster', icon: GalleryVerticalEnd },
]

function formatNumber(value: number) {
  return Math.round(value * 10) / 10
}

function sortValue(game: CollectionGame, key: SortKey, status: PlayedStatus) {
  switch (key) {
    case 'title':
      return sortTitle(game)
    case 'release_date':
      return game.release_date || null
    case 'completion_date':
      return game.completion_date || null
    case 'score':
      return status === 'backlog' ? game.hype_score : game.user_rating
    case 'playtime':
      return game.playtime_minutes
  }
}

function sortGames(
  games: CollectionGame[],
  key: SortKey,
  direction: SortDirection,
  status: PlayedStatus,
) {
  const factor = direction === 'asc' ? 1 : -1
  return [...games].sort((a, b) => {
    const aValue = sortValue(a, key, status)
    const bValue = sortValue(b, key, status)
    // Games without a value for the chosen field always sink to the bottom.
    if (aValue === null && bValue === null) return sortTitle(a).localeCompare(sortTitle(b))
    if (aValue === null) return 1
    if (bValue === null) return -1
    const comparison =
      typeof aValue === 'number' && typeof bValue === 'number'
        ? aValue - bValue
        : String(aValue).localeCompare(String(bValue), undefined, {
            sensitivity: 'base',
            numeric: true,
          })
    if (comparison === 0) return sortTitle(a).localeCompare(sortTitle(b))
    return comparison * factor
  })
}

export function CollectionView() {
  const [games, setGames] = useState<CollectionGame[]>(() => {
    if (typeof window === 'undefined') return []
    return parseStoredGames(window.localStorage.getItem(COLLECTION_STORAGE_KEY))
  })
  const [isMounted, setIsMounted] = useState(false)
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null)
  const [activeStatus, setActiveStatus] = useState<PlayedStatus>('completed')
  const [sortKey, setSortKey] = useState<SortKey>('title')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const [viewMode, setViewMode] = useState<ViewMode>('card')
  const [transferStatus, setTransferStatus] = useState<{ text: string; isError: boolean } | null>(
    null,
  )
  const [isCapturing, setIsCapturing] = useState(false)
  const csvInputRef = useRef<HTMLInputElement>(null)
  const captureRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    if (!transferStatus) return
    const timer = window.setTimeout(() => setTransferStatus(null), 5000)
    return () => window.clearTimeout(timer)
  }, [transferStatus])

  useEffect(() => {
    if (!isMounted) return
    try {
      window.localStorage.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(games))
    } catch {
      // Storage can be unavailable in private mode; the collection still works for this session.
    }
  }, [games, isMounted])

  function handleSave(game: CollectionGame) {
    const isNewGame = !game.id
    setGames((current) => {
      if (current.some((entry) => entry.id === game.id)) {
        return current.map((entry) => (entry.id === game.id ? game : entry))
      }
      return [{ ...game, id: createId(), added_at: Date.now() }, ...current]
    })
    if (isNewGame) setActiveStatus(game.played_status)
    setFormTarget(null)
  }

  function handleDelete(id: string) {
    setGames((current) => current.filter((entry) => entry.id !== id))
    setFormTarget(null)
  }

  function handleExportCsv() {
    if (games.length === 0) return
    const blob = new Blob([gamesToCsv(games)], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'game-collection.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    setTransferStatus({
      text: `Exported ${games.length} ${games.length === 1 ? 'game' : 'games'} to game-collection.csv.`,
      isError: false,
    })
  }

  async function handleLoadCsv(file: File | undefined, input: HTMLInputElement) {
    if (!file) return
    try {
      const imported = csvToGames(await file.text())
      const result = mergeCollectionGames(games, imported)
      setGames(result.games)
      setTransferStatus({
        text:
          result.added === 0
            ? `All ${imported.length} ${imported.length === 1 ? 'game' : 'games'} in that CSV ${
                imported.length === 1 ? 'is' : 'are'
              } already in your collection.`
            : `Loaded ${result.added} ${result.added === 1 ? 'game' : 'games'}${
                result.skipped > 0 ? ` (${result.skipped} already in your collection)` : ''
              }.`,
        isError: false,
      })
    } catch (error) {
      setTransferStatus({
        text:
          error instanceof Error
            ? error.message
            : 'That CSV could not be read. Check the file and try again.',
        isError: true,
      })
    } finally {
      input.value = ''
    }
  }

  async function handleSaveImage() {
    const element = captureRef.current
    if (!element || isCapturing) return

    setIsCapturing(true)
    setTransferStatus(null)
    await new Promise((resolve) => window.setTimeout(resolve, 100))

    try {
      const captureImages = Array.from(element.querySelectorAll('img'))
      await Promise.all(captureImages.map((image) => image.decode().catch(() => undefined)))

      const capturePadding = 24
      const captureWidth = element.scrollWidth + capturePadding * 2
      const captureHeight = element.scrollHeight + capturePadding * 2
      const dataUrl = await toPng(element, {
        pixelRatio: 2,
        width: captureWidth,
        height: captureHeight,
        backgroundColor: '#0f1115',
        imagePlaceholder:
          'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        style: {
          padding: `${capturePadding}px`,
          maxHeight: 'none',
          height: `${captureHeight}px`,
          overflow: 'visible',
        },
      })

      const slug = activeStatus === 'completed' ? 'collection' : activeStatus
      const link = document.createElement('a')
      link.download = `zen-${slug}.png`
      link.href = dataUrl
      link.click()
      setTransferStatus({ text: `Saved your ${slug === 'collection' ? 'collection' : slug} as an image.`, isError: false })
    } catch (error) {
      console.error('Collection image export failed:', error)
      setTransferStatus({
        text: 'Could not create the image. Please try again.',
        isError: true,
      })
    } finally {
      setIsCapturing(false)
    }
  }

  function handleSortSelect(key: SortKey) {
    if (key === sortKey) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'))
      return
    }
    setSortKey(key)
    setSortDirection(key === 'title' ? 'asc' : 'desc')
  }

  const statusCounts = useMemo(() => {
    const counts: Record<PlayedStatus, number> = { completed: 0, dropped: 0, backlog: 0 }
    for (const game of games) counts[game.played_status] += 1
    return counts
  }, [games])

  const statusGames = useMemo(
    () => games.filter((game) => game.played_status === activeStatus),
    [games, activeStatus],
  )

  const sortedGames = useMemo(
    () => sortGames(statusGames, sortKey, sortDirection, activeStatus),
    [statusGames, sortKey, sortDirection, activeStatus],
  )

  if (!isMounted) return null

  const activeTab = SECTION_TABS.find((tab) => tab.value === activeStatus) ?? SECTION_TABS[0]
  const ActiveTabIcon = activeTab.icon

  const editingGame =
    formTarget?.mode === 'edit' ? games.find((game) => game.id === formTarget.gameId) ?? null : null
  const formGame = formTarget ? (formTarget.mode === 'edit' ? editingGame : createEmptyGame()) : null
  const isPosterView = viewMode === 'poster'

  return (
    <main className="app dark collection-app">
      <header className="site-header">
        <a className="brand" href="/" aria-label="Zen Game Collection home">
          <span className="brand-mark">
            <Layers3 aria-hidden="true" />
          </span>
          <span>Zen Game Collection</span>
        </a>
        <nav className="topbar-switch" aria-label="Main navigation">
          <a className="topbar-active" href="/" aria-current="page">
            Collection
          </a>
          <a href="/tiers">Tiers</a>
          <a href="/list">Lists</a>
          <a href="/recap">Recap</a>
        </nav>
      </header>

      <div className="workspace collection-workspace">
        <section className="collection-hero">
          <h1 className="sr-only">Your game collection</h1>

          <div className="collection-hero-actions">
            <button
              type="button"
              className="collection-transfer-button"
              onClick={handleExportCsv}
              disabled={games.length === 0}
              title={
                games.length === 0
                  ? 'Add a game before exporting your collection'
                  : 'Download your collection as a CSV file'
              }
            >
              <Download aria-hidden="true" size={15} />
              Export collection
            </button>

            <button
              type="button"
              className="collection-transfer-button is-load"
              onClick={() => csvInputRef.current?.click()}
              title="Load games from a CSV file"
            >
              <Upload aria-hidden="true" size={15} />
              Load collection
            </button>

            <button
              type="button"
              className="collection-transfer-button is-load"
              onClick={handleSaveImage}
              disabled={statusGames.length === 0 || isCapturing}
              title={
                statusGames.length === 0
                  ? `Add a game to your ${activeTab.label.toLowerCase()} before saving an image`
                  : `Save your ${activeTab.label.toLowerCase()} as a PNG image`
              }
            >
              <ImageDown aria-hidden="true" size={15} />
              {isCapturing ? 'Creating image…' : 'Save image'}
            </button>

            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                void handleLoadCsv(event.target.files?.[0], event.target)
              }}
            />
          </div>

          <div className="collection-tabs" role="group" aria-label="Collection sections">
            {SECTION_TABS.map((tab) => {
              const Icon = tab.icon
              const isActive = activeStatus === tab.value
              return (
                <button
                  key={tab.value}
                  type="button"
                  className="collection-tab"
                  aria-pressed={isActive}
                  onClick={() => setActiveStatus(tab.value)}
                >
                  <Icon aria-hidden="true" size={15} />
                  {tab.label}
                  <span className="collection-tab-count">{statusCounts[tab.value]}</span>
                </button>
              )
            })}
          </div>
        </section>

        {transferStatus && (
          <p
            className={`collection-transfer-status${transferStatus.isError ? ' is-error' : ''}`}
            role={transferStatus.isError ? 'alert' : 'status'}
          >
            {transferStatus.text}
          </p>
        )}

        {games.length === 0 ? (
          <section className="collection-empty">
            <span className="collection-empty-icon" aria-hidden="true">
              <Gamepad2 size={26} />
            </span>
            <h2>Nothing on the shelf yet</h2>
            <p>Add your first game to start the collection. Search IGDB or type the details in yourself.</p>
          </section>
        ) : statusGames.length === 0 ? (
          <section className="collection-empty">
            <span className="collection-empty-icon" aria-hidden="true">
              <ActiveTabIcon size={26} />
            </span>
            <h2>{activeTab.emptyTitle}</h2>
            <p>{activeTab.emptyCopy}</p>
          </section>
        ) : (
          <>
            <div className="collection-toolbar">
              <div className="collection-sort" role="group" aria-label="Sort collection">
                <span className="collection-sort-label" aria-hidden="true">
                  Sort
                </span>
                {SORT_OPTIONS.map((option) => {
                  const isActive = option.key === sortKey
                  const label = sortOptionLabel(option, activeStatus)
                  const directionLabel = sortDirection === 'asc' ? 'ascending' : 'descending'
                  return (
                    <button
                      key={option.key}
                      type="button"
                      className={`collection-sort-button${isActive ? ' is-active' : ''}`}
                      aria-pressed={isActive}
                      title={
                        isActive
                          ? `Sorted by ${label}, ${directionLabel}. Select again to reverse.`
                          : `Sort by ${label}`
                      }
                      onClick={() => handleSortSelect(option.key)}
                    >
                      {label}
                      {isActive &&
                        (sortDirection === 'asc' ? (
                          <ArrowUp aria-hidden="true" size={12} />
                        ) : (
                          <ArrowDown aria-hidden="true" size={12} />
                        ))}
                    </button>
                  )
                })}
              </div>

              <div className="collection-view-toggle" role="group" aria-label="Collection view">
                {VIEW_OPTIONS.map((option) => {
                  const Icon = option.icon
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={viewMode === option.key}
                      onClick={() => setViewMode(option.key)}
                    >
                      <Icon aria-hidden="true" size={15} />
                      {option.label} view
                    </button>
                  )
                })}
              </div>
            </div>

            <ul
              ref={captureRef}
              className={`collection-grid${isPosterView ? ' is-poster' : ''}`}
              aria-label={`${activeTab.label} games`}
            >
              {sortedGames.map((game) => {
                const isBacklog = activeStatus === 'backlog'
                const scoreValue = isBacklog ? game.hype_score : game.user_rating
                return (
                  <li key={game.id}>
                    <button
                      type="button"
                      className={`collection-card${isPosterView ? ' collection-card-poster' : ''}`}
                      aria-label={`Edit ${game.name}${
                        scoreValue !== null
                          ? isBacklog
                            ? `, hype ${formatNumber(scoreValue)} out of 5`
                            : `, rated ${formatNumber(scoreValue)} out of 10`
                          : ''
                      }${game.platinum ? ', platinum' : ''}`}
                      onClick={() => setFormTarget({ mode: 'edit', gameId: game.id })}
                    >
                      <span className="collection-card-media">
                        {isSafeImageUrl(game.image_url_medium) ? (
                          <img
                            src={game.image_url_medium}
                            alt=""
                            loading="lazy"
                            crossOrigin="anonymous"
                            onError={(event) => {
                              event.currentTarget.style.display = 'none'
                            }}
                          />
                        ) : (
                          <span className="collection-card-placeholder" aria-hidden="true">
                            <Gamepad2 size={26} />
                          </span>
                        )}
                        {isPosterView && game.platinum && <PlatinumMark />}
                        {isPosterView && scoreValue !== null && (
                          <span
                            className={`collection-card-rating${isBacklog ? ' is-hype' : ''}`}
                          >
                            {isBacklog ? (
                              <Heart aria-hidden="true" size={11} />
                            ) : (
                              <Star aria-hidden="true" size={11} />
                            )}
                            {formatNumber(scoreValue)}
                          </span>
                        )}
                      </span>
                      {!isPosterView && (
                        <span className="collection-card-body">
                          <span className="collection-card-title">{game.name}</span>
                          {(scoreValue !== null || game.platinum) && (
                            <span className="collection-card-meta">
                              {scoreValue !== null &&
                                (isBacklog ? (
                                  <HypeHearts value={scoreValue} />
                                ) : (
                                  <RatingStars value={scoreValue} />
                                ))}
                              {game.platinum && <PlatinumMark />}
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>

      <button
        className="collection-fab"
        type="button"
        aria-label="Add new game"
        title="Add new game"
        onClick={() => setFormTarget({ mode: 'add' })}
      >
        <Plus aria-hidden="true" size={24} />
      </button>

      {formTarget && formGame && (
        <GameForm
          key={formTarget.mode === 'edit' ? formTarget.gameId : 'new'}
          game={formGame}
          isNew={formTarget.mode === 'add'}
          onSave={handleSave}
          onDelete={formTarget.mode === 'edit' ? handleDelete : undefined}
          onClose={() => setFormTarget(null)}
        />
      )}
    </main>
  )
}
