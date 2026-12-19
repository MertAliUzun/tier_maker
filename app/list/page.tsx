'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Download, Gamepad2, Plus, Search, X } from 'lucide-react'
import { toPng } from 'html-to-image'

type Game = { id: string; label: string; image?: string; tierId: string | null }
type Award = { id: string; title: string; game: Game | null }

const starterTitles = [
  'Game of the Year',
  'Best Game Direction',
  'Best Narrative',
  'Best Art Direction',
  'Best Music',
  'Best RPG',
  'Best Action',
  'Best Action/Adventure',
  'Best Strategy',
  'Best Sports/Racing',
  'Best Survival Horror',
  'Best Indie',
  'Best Co-op/Multiplayer',
  'Honorable Mention',
]

const starterAwards: Award[] = starterTitles.map((title, index) => ({
  id: `award-${index + 1}`,
  title,
  game: null,
}))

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
  const [awards, setAwards] = useState<Award[]>(starterAwards)
  const [listTitle, setListTitle] = useState('2026 Game Awards')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [ready, setReady] = useState(false)
  const [needsMigration, setNeedsMigration] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)
  const [captureError, setCaptureError] = useState('')
  const listCaptureRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('tierly-game-awards')
      const savedVersion = window.localStorage.getItem('tierly-game-awards-version')
      const shouldMigrate = savedVersion !== '2'
      if (saved) {
        const parsed = JSON.parse(saved) as Award[]
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((award) => award.title !== 'Best Puzzle')
          setAwards(shouldMigrate ? migrateAwards(filtered) : filtered)
        }
      }
      if (shouldMigrate) setNeedsMigration(true)
      const savedTitle = window.localStorage.getItem('tierly-game-awards-title')
      if (savedTitle !== null) setListTitle(savedTitle)
    } catch {
      // Keep the starter categories if saved browser data is invalid.
    }
    setReady(true)
  }, [])

  useEffect(() => {
    if (ready) {
      window.localStorage.setItem('tierly-game-awards', JSON.stringify(awards))
      window.localStorage.setItem('tierly-game-awards-title', listTitle)
      if (needsMigration) {
        window.localStorage.setItem('tierly-game-awards-version', '2')
        setNeedsMigration(false)
      }
    }
  }, [awards, listTitle, needsMigration, ready])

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

  const selectedAward = awards.find((award) => award.id === selectedId)

  function updateAward(id: string, updates: Partial<Award>) {
    setAwards((current) => current.map((award) => award.id === id ? { ...award, ...updates } : award))
  }

  function addAward() {
    const id = `award-${crypto.randomUUID()}`
    setAwards((current) => [...current, { id, title: 'New category', game: null }])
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
        <a className="brand" href="/" aria-label="tierly home">
          <span className="brand-mark"><Gamepad2 aria-hidden="true" /></span>
          <span>tierly</span>
        </a>
        <nav className="topbar-switch" aria-label="Main navigation">
          <a href="/">Tier maker</a>
          <a className="topbar-active" href="/list" aria-current="page">Lists</a>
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

        <div className="awards-list-capture" ref={listCaptureRef}>
          <div className="awards-board-heading">
            <input
              className="awards-board-title"
              aria-label="Edit list title"
              value={listTitle}
              maxLength={64}
              onChange={(event) => setListTitle(event.target.value)}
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
                style={award.game?.image ? { backgroundImage: `linear-gradient(180deg, transparent 22%, rgba(8, 10, 12, .91) 100%), url("${award.game.image}")` } : undefined}
                onClick={() => { setSelectedId(award.id); setQuery('') }}
                aria-label={`Choose a game for ${award.title}`}
              >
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
                onClick={() => { setAwards((current) => current.filter((item) => item.id !== award.id)); if (selectedId === award.id) setSelectedId(null) }}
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
        <footer className="awards-footer">Your picks save automatically on this device.</footer>
      </div>
    </main>
  )
}
