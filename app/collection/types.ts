export const COLLECTION_STORAGE_KEY = 'tierly-collection'

export const DIFFICULTY_OPTIONS = ['Very easy', 'Easy', 'Normal', 'Hard', 'Very hard'] as const

export type CollectionGame = {
  id: string
  igdb_id: number | null
  name: string
  platforms: string[]
  release_date: string
  description: string
  genres: string[]
  franchises: string[]
  developers: string[]
  publishers: string[]
  image_url_medium: string
  user_rating: number | null
  completion_time: number | null
  difficulty: string
  playtime: number | null
  notes: string
  added_at: number
}

export function createEmptyGame(): CollectionGame {
  return {
    id: '',
    igdb_id: null,
    name: '',
    platforms: [],
    release_date: '',
    description: '',
    genres: [],
    franchises: [],
    developers: [],
    publishers: [],
    image_url_medium: '',
    user_rating: null,
    completion_time: null,
    difficulty: '',
    playtime: null,
    notes: '',
    added_at: 0,
  }
}

export function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `game-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function isSafeImageUrl(value: string) {
  return /^https?:\/\/\S+$/i.test(value.trim())
}

function asString(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function asStringArray(value: unknown) {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const entry of value) {
    if (typeof entry !== 'string') continue
    const trimmed = entry.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed.slice(0, 80))
    if (result.length >= 40) break
  }
  return result
}

function asOptionalNumber(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, value))
}

function parseStoredGame(value: unknown): CollectionGame | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const name = asString(raw.name).trim()
  if (!name) return null

  return {
    id: asString(raw.id) || createId(),
    igdb_id:
      typeof raw.igdb_id === 'number' && Number.isFinite(raw.igdb_id) ? raw.igdb_id : null,
    name: name.slice(0, 200),
    platforms: asStringArray(raw.platforms),
    release_date: asString(raw.release_date).slice(0, 20),
    description: asString(raw.description).slice(0, 4000),
    genres: asStringArray(raw.genres),
    franchises: asStringArray(raw.franchises),
    developers: asStringArray(raw.developers),
    publishers: asStringArray(raw.publishers),
    image_url_medium: asString(raw.image_url_medium).slice(0, 500),
    user_rating: asOptionalNumber(raw.user_rating, 0, 10),
    completion_time: asOptionalNumber(raw.completion_time, 0, 10000),
    difficulty: asString(raw.difficulty).slice(0, 40),
    playtime: asOptionalNumber(raw.playtime, 0, 10000),
    notes: asString(raw.notes).slice(0, 2000),
    added_at:
      typeof raw.added_at === 'number' && Number.isFinite(raw.added_at) ? raw.added_at : Date.now(),
  }
}

export function parseStoredGames(raw: string | null): CollectionGame[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    const games: CollectionGame[] = []
    for (const entry of parsed) {
      const game = parseStoredGame(entry)
      if (!game || seen.has(game.id)) continue
      seen.add(game.id)
      games.push(game)
    }
    return games
  } catch {
    return []
  }
}
