'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Download, Gamepad2, Plus, Search, X } from 'lucide-react'
import { toPng } from 'html-to-image'
import { AwardsListManager } from './list-manager'

type Game = { id: string; label: string; image?: string; tierId: string | null }
type Award = { id: string; title: string; game: Game | null }
type AwardsList = { id: string; title: string; awards: Award[] }

const starterTitles = [
  'Game of the Year',
  'Best Game Direction',
  'Best Narrative',
  'Best Art Direction',
  'Best Music/Score',
  'Best RPG',
  'Best Action',
  'Best Action/Adventure',
  'Best Strategy',
  'Best Sports/Racing',
  'Best Remake/Remaster',
  'Best Indie Game',
  'Best Co-op/Multiplayer',
  'Best Game Expansion',
  'Honorable Mention',
]

function createStarterAwards(listId: string): Award[] {
  return starterTitles.map((title, index) => ({
    id: `${listId}-award-${index + 1}`,
    title,
    game: null,
  }))
}

function createDefaultAwardsLists(): AwardsList[] {
  return [
    { id: '2026', title: '2026 Game Awards', awards: createStarterAwards('2026') },
    { id: '2025', title: '2025 Game Awards', awards: createStarterAwards('2025') },
  ]
}

function isStoredAward(value: unknown): value is Award {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const award = value as Record<string, unknown>
  if (typeof award.id !== 'string' || typeof award.title !== 'string') return false
  if (award.game === null) return true
  if (typeof award.game !== 'object' || award.game === null || Array.isArray(award.game)) return false

  const game = award.game as Record<string, unknown>
  return typeof game.id === 'string'
    && typeof game.label === 'string'
    && (game.image === undefined || typeof game.image === 'string')
    && (game.tierId === null || typeof game.tierId === 'string')
}

function isAwardsList(value: unknown): value is AwardsList {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const list = value as Record<string, unknown>
  return typeof list.id === 'string'
    && typeof list.title === 'string'
    && Array.isArray(list.awards)
    && list.awards.every(isStoredAward)
}

function migrateAwards(awards: Award[]) {
  const migrated = awards.map((award) => award.title === 'Best Horror'
    ? { ...award, title: 'Best Survival Horror' }
    : award)
  const additions: Award[] = [
    { id: 'award-coop-multiplayer', title: 'Best Co-op/Multiplayer', game: null },
    { id: 'award-honorable-mention', title: 'Honorable Mention', game: null },
  ].filter((addition) => !migrated.some((award) => award.title === addition.title))

  const indieIndex = migrated.findIndex((award) => award.title === 'Best Indie')
  migrated.splice(indieIndex >= 0 ? indieIndex + 1 : migrated.length, 0, ...additions)
  return migrated
}

export default function AwardsListPage() {
  const [lists, setLists] = useState<AwardsList[]>(createDefaultAwardsLists)
  const [activeListId, setActiveListId] = useState('2026')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [ready, setReady] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)
  const [captureError, setCaptureError] = useState('')
  const [pendingDeleteAward, setPendingDeleteAward] = useState<Award | null>(null)
  const cancelAwardDeleteRef = useRef<HTMLButtonElement>(null)
  const awardDeleteTriggerRef = useRef<HTMLButtonElement | null>(null)
  const listCaptureRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (pendingDeleteAward) {
      cancelAwardDeleteRef.current?.focus()
      return
    }

    const trigger = awardDeleteTriggerRef.current
    awardDeleteTriggerRef.current = null
    if (!trigger) return
    if (trigger.isConnected) trigger.focus()
    else document.querySelector<HTMLButtonElement>('.award-add-card')?.focus()
  }, [pendingDeleteAward])

  useEffect(() => {
    let restoredLists: AwardsList[] | null = null
    let restoredActiveListId: string | null = null

    try {
      const savedCollection = window.localStorage.getItem('tierly-game-awards-lists')
      if (savedCollection) {
        let parsedCollection: { lists?: unknown; activeListId?: unknown } | null = null
        try {
          parsedCollection = JSON.parse(savedCollection) as { lists?: unknown; activeListId?: unknown }
        } catch {
          parsedCollection = null
        }

        if (parsedCollection && Array.isArray(parsedCollection.lists)) {
          const validLists = parsedCollection.lists.filter(isAwardsList)
          if (validLists.length > 0) {
            restoredLists = validLists
            if (typeof parsedCollection.activeListId === 'string' && validLists.some((list) => list.id === parsedCollection?.activeListId)) {
              restoredActiveListId = parsedCollection.activeListId
            }
          }
        }
      }

      if (!restoredLists) {
        const defaults = createDefaultAwardsLists()
        const savedAwards = window.localStorage.getItem('tierly-game-awards')
        let legacyAwards = defaults[0].awards

        if (savedAwards) {
          try {
            const parsedAwards: unknown = JSON.parse(savedAwards)
            if (Array.isArray(parsedAwards)) {
              const filteredAwards = parsedAwards.filter(isStoredAward).filter((award) => award.title !== 'Best Puzzle')
              const savedVersion = window.localStorage.getItem('tierly-game-awards-version')
              legacyAwards = savedVersion === '2' ? filteredAwards : migrateAwards(filteredAwards)
            }
          } catch {
            legacyAwards = defaults[0].awards
          }
        }

        const savedTitle = window.localStorage.getItem('tierly-game-awards-title')
        restoredLists = [
          { ...defaults[0], title: savedTitle ?? defaults[0].title, awards: legacyAwards },
          defaults[1],
        ]
        restoredActiveListId = '2026'
      }
    } catch {
      restoredLists = createDefaultAwardsLists()
      restoredActiveListId = '2026'
    }

    const availableLists = restoredLists ?? createDefaultAwardsLists()
    setLists(availableLists)
    setActiveListId(
      restoredActiveListId && availableLists.some((list) => list.id === restoredActiveListId)
        ? restoredActiveListId
        : availableLists[0].id,
    )
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    const savedActiveListId = lists.some((list) => list.id === activeListId) ? activeListId : lists[0]?.id ?? '2026'
    window.localStorage.setItem('tierly-game-awards-lists', JSON.stringify({
      version: 1,
      activeListId: savedActiveListId,
      lists,
    }))
  }, [activeListId, lists, ready])

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(timeout)
  }, [query])

  const { data, isLoading, error } = useSWR(
    debouncedQuery.length >= 2 ? ['/api/igdb/games', debouncedQuery] : null,
    async ([url, gameName]: [string, string]) => {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'search', gameName }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Game search failed.')
      return result as { items: Game[] }
    },
    { keepPreviousData: false, revalidateOnFocus: false },
  )

  const activeList = lists.find((list) => list.id === activeListId) ?? lists[0]
  const awards = activeList?.awards ?? []
  const listTitle = activeList?.title ?? '2026 Game Awards'
  const selectedAward = awards.find((award) => award.id === selectedId)

  function selectList(id: string) {
    setActiveListId(id)
    setSelectedId(null)
    setQuery('')
  }

  function moveList(id: string, direction: -1 | 1) {
    setLists((current) => {
      const currentIndex = current.findIndex((list) => list.id === id)
      const nextIndex = currentIndex + direction
      if (currentIndex < 0 || nextIndex < 0 || nextIndex >= current.length) return current

      const reordered = [...current]
      ;[reordered[currentIndex], reordered[nextIndex]] = [reordered[nextIndex], reordered[currentIndex]]
      return reordered
    })
  }

  function addList(title: string) {
    const id = `custom-${crypto.randomUUID()}`
    const nextList = { id, title, awards: createStarterAwards(id) }
    setLists((current) => [...current, nextList])
    setActiveListId(id)
    setSelectedId(null)
    setQuery('')
  }

  function deleteList(id: string) {
    if (lists.length <= 1) return
    const deletedIndex = lists.findIndex((list) => list.id === id)
    if (deletedIndex < 0) return

    const remainingLists = lists.filter((list) => list.id !== id)
    setLists(remainingLists)

    if (activeListId === id) {
      setActiveListId(remainingLists[Math.min(deletedIndex, remainingLists.length - 1)].id)
      setSelectedId(null)
      setQuery('')
    }
  }

  function updateListTitle(title: string) {
    setLists((current) => current.map((list) => list.id === activeListId ? { ...list, title } : list))
  }

  function updateAward(id: string, updates: Partial<Award>) {
    setLists((current) => current.map((list) => list.id === activeListId
      ? { ...list, awards: list.awards.map((award) => award.id === id ? { ...award, ...updates } : award) }
      : list))
  }

  function addAward() {
    const award = { id: `award-${crypto.randomUUID()}`, title: 'New category', game: null }
    setLists((current) => current.map((list) => list.id === activeListId
      ? { ...list, awards: [...list.awards, award] }
      : list))
  }

  function deleteAward(id: string) {
    setLists((current) => current.map((list) => list.id === activeListId
      ? { ...list, awards: list.awards.filter((award) => award.id !== id) }
      : list))
    if (selectedId === id) setSelectedId(null)
  }

  function requestDeleteAward(award: Award, trigger: HTMLButtonElement) {
    awardDeleteTriggerRef.current = trigger
    setPendingDeleteAward(award)
  }

  function handleAwardDeleteDialogKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      setPendingDeleteAward(null)
      return
    }

    if (event.key === 'Tab') {
      event.preventDefault()
      const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
      const nextIndex = Array.from(buttons).indexOf(document.activeElement as HTMLButtonElement) === 0 ? 1 : 0
      buttons[nextIndex]?.focus()
    }
  }

  function confirmDeleteAward() {
    if (!pendingDeleteAward) return
    deleteAward(pendingDeleteAward.id)
    setPendingDeleteAward(null)
  }

  async function captureAwardsList() {
    const element = listCaptureRef.current
    if (!element || isCapturing) return

    setIsCapturing(true)
    setCaptureError('')
    await new Promise((resolve) => window.setTimeout(resolve, 100))

    const addCategoryButton = element.querySelector<HTMLElement>('.award-add-card')
    const originalAddButtonDisplay = addCategoryButton?.style.display

    try {
      if (addCategoryButton) addCategoryButton.style.display = 'none'
      const captureWidth = element.scrollWidth
      const captureHeight = element.scrollHeight
      const captureImages = Array.from(element.querySelectorAll('img'))
      await Promise.all(captureImages.map((image) => image.decode().catch(() => undefined)))
      const dataUrl = await toPng(element, {
        pixelRatio: 2,
        width: captureWidth,
        height: captureHeight,
        filter: (node) => !(node instanceof HTMLElement && (
          node.classList.contains('awards-save-image') ||
          node.classList.contains('award-card-delete') ||
          node.classList.contains('award-add-card')
        )),
        style: {
          maxHeight: 'none',
          height: `${captureHeight}px`,
          overflow: 'visible',
        },
      })
      const fileName = listTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      const link = document.createElement('a')
      link.download = `${fileName || 'game-awards'}.png`
      link.href = dataUrl
      link.click()
    } catch (error) {
      console.error('Awards list image export failed:', error)
      setCaptureError('Could not create the image. Please try again.')
    } finally {
      if (addCategoryButton) addCategoryButton.style.display = originalAddButtonDisplay ?? ''
      setIsCapturing(false)
    }
  }

  if (!ready) return null

  return (
    <main className="app dark awards-app">
      <header className="site-header awards-header">
        <a className="brand" href="/" aria-label="Zen Game Collection home">
          <span className="brand-mark"><Gamepad2 aria-hidden="true" /></span>
          <span>Zen Game Collection</span>
        </a>
        <nav className="topbar-switch" aria-label="Main navigation">
          <a href="/">Collection</a>
          <a href="/tiers">Tiers</a>
          <a className="topbar-active" href="/list" aria-current="page">Lists</a>
          <a href="/recap">Recap</a>
        </nav>
      </header>

      <div className="workspace awards-workspace">
        <section className="awards-intro">
          <div className="awards-title-row">
            <div>
              <p className="awards-eyebrow">YOUR YEAR IN GAMES</p>
              <h1>Build your awards list.</h1>
              <p className="awards-lede">Pick a winner for every category. Make the list yours by editing, adding, or removing awards.</p>
            </div>
            <span className="awards-count">{awards.filter((award) => award.game).length} / {awards.length} picked</span>
          </div>
        </section>

        <AwardsListManager
          lists={lists.map(({ id, title }) => ({ id, title }))}
          activeListId={activeList?.id ?? activeListId}
          onSelectList={selectList}
          onMoveList={moveList}
          onCreateList={addList}
          onDeleteList={deleteList}
        />

        <div className="awards-list-capture" ref={listCaptureRef}>
          <div className="awards-board-heading">
            <input
              className="awards-board-title"
              aria-label="Edit list title"
              value={listTitle}
              maxLength={64}
              onChange={(event) => updateListTitle(event.target.value)}
            />
            <button className="capture-button awards-save-image" type="button" onClick={captureAwardsList} disabled={isCapturing}>
              <span className="capture-button-icon"><Download aria-hidden="true" size={15} /></span>
              <span>{isCapturing ? 'Creating Image...' : 'Save as Image'}</span>
            </button>
          </div>
          <section className="awards-grid" aria-label="Game award categories">
          {awards.map((award) => (
            <article className={`award-card ${award.game ? 'has-game' : ''}`} key={award.id}>
              <button
                type="button"
                className="award-card-art"
                onClick={() => { setSelectedId(award.id); setQuery('') }}
                aria-label={`Choose a game for ${award.title}`}
              >
                {award.game?.image && <img className="award-card-image" src={award.game.image} alt="" crossOrigin="anonymous" />}
                {!award.game && <span className="award-card-empty"><Gamepad2 aria-hidden="true" /><span>Choose a winner</span></span>}
                {award.game && <span className="award-game-name">{award.game.label}</span>}
              </button>
              <input
                className="award-card-title"
                aria-label={`Edit category ${award.title || 'award'}`}
                value={award.title}
                maxLength={48}
                onChange={(event) => updateAward(award.id, { title: event.target.value })}
              />
              <button
                type="button"
                className="award-card-delete"
                onClick={(event) => requestDeleteAward(award, event.currentTarget)}
                aria-label={`Delete ${award.title || 'category'}`}
                title={`Delete ${award.title || 'category'}`}
              ><X aria-hidden="true" /></button>
            </article>
          ))}
          <button className="award-add-card" type="button" onClick={addAward}>
            <span className="award-add-icon"><Plus aria-hidden="true" /></span>
            <span>Add a category</span>
          </button>
          </section>
        </div>
        {captureError && <p className="awards-export-status" role="status">{captureError}</p>}

        {selectedAward && (
          <div className="award-picker-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null) }}>
            <section className="award-picker" role="dialog" aria-modal="true" aria-labelledby="award-picker-title">
              <div className="award-picker-header">
                <div>
                  <p className="awards-eyebrow">SELECT A WINNER</p>
                  <h2 id="award-picker-title">{selectedAward.title || 'Untitled category'}</h2>
                </div>
                <button className="award-close" type="button" onClick={() => setSelectedId(null)} aria-label="Close game search"><X aria-hidden="true" /></button>
              </div>
              <label className="award-search">
                <Search aria-hidden="true" />
                <input type="search" role="combobox" aria-label="Search games on IGDB" aria-expanded={query.trim().length > 0} aria-controls="award-game-results" aria-autocomplete="list" placeholder="Search games by title on IGDB" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              <div className="award-results" id="award-game-results" role="listbox" aria-label="IGDB game search results">
                {query.trim().length < 2 ? <p>Type at least 2 characters to search IGDB.</p>
                  : isLoading ? <p role="status">Searching IGDB games…</p>
                    : error ? <p role="status">{error.message}</p>
                      : data?.items.length ? data.items.map((game) => (
                        <button className="award-result" type="button" role="option" aria-selected={selectedAward.game?.id === game.id} key={game.id} onClick={() => { updateAward(selectedAward.id, { game }); setSelectedId(null) }}>
                          {game.image ? <img src={game.image} alt="" loading="lazy" /> : <span className="award-result-placeholder"><Gamepad2 aria-hidden="true" /></span>}
                          <span>{game.label}</span><Plus aria-hidden="true" />
                        </button>
                      )) : <p>No games found. Try another title.</p>}
              </div>
              {selectedAward.game && <button className="award-clear-winner" type="button" onClick={() => { updateAward(selectedAward.id, { game: null }); setSelectedId(null) }}>Remove selected winner</button>}
            </section>
          </div>
        )}
        {pendingDeleteAward && (
          <div
            className="list-delete-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPendingDeleteAward(null)
            }}
          >
            <section
              className="list-delete-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="award-delete-title"
              aria-describedby="award-delete-description"
              onKeyDown={handleAwardDeleteDialogKeyDown}
            >
              <p className="awards-eyebrow">REMOVE CATEGORY</p>
              <h2 id="award-delete-title">Delete “{pendingDeleteAward.title || 'Untitled category'}”?</h2>
              <p id="award-delete-description">This category and its selected game will be removed from this list. This can&apos;t be undone.</p>
              <div className="list-delete-actions">
                <button
                  ref={cancelAwardDeleteRef}
                  className="list-delete-cancel"
                  type="button"
                  onClick={() => setPendingDeleteAward(null)}
                >
                  Keep category
                </button>
                <button className="list-delete-confirm" type="button" onClick={confirmDeleteAward}>
                  Delete category
                </button>
              </div>
            </section>
          </div>
        )}
        <footer className="awards-footer">Your lists and picks save automatically on this device.</footer>
      </div>
    </main>
  )
}
