export const COLLECTION_STORAGE_KEY = 'tierly-collection'

export const DIFFICULTY_OPTIONS = ['Very easy', 'Easy', 'Normal', 'Hard', 'Very hard'] as const

export const PLAYED_STATUS_OPTIONS = [
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
  { value: 'backlog', label: 'Backlog' },
] as const

export type PlayedStatus = (typeof PLAYED_STATUS_OPTIONS)[number]['value']

export const DEFAULT_PLAYED_STATUS: PlayedStatus = 'completed'

export function asPlayedStatus(value: unknown): PlayedStatus {
  // Collections saved before Backlog replaced Wishlist still store "wishlist".
  if (value === 'wishlist') return 'backlog'
  return PLAYED_STATUS_OPTIONS.some((option) => option.value === value)
    ? (value as PlayedStatus)
    : DEFAULT_PLAYED_STATUS
}

export const OWNERSHIP_OPTIONS = [
  { value: 'digital', label: 'Digital' },
  { value: 'owned', label: 'Owned' },
  { value: 'borrowed', label: 'Borrowed' },
  { value: 'watched', label: 'Watched' },
] as const

export type Ownership = (typeof OWNERSHIP_OPTIONS)[number]['value']

export const DEFAULT_OWNERSHIP: Ownership = 'digital'

export function asOwnership(value: unknown): Ownership {
  return OWNERSHIP_OPTIONS.some((option) => option.value === value)
    ? (value as Ownership)
    : DEFAULT_OWNERSHIP
}

function asBoolean(value: unknown) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value === 1
  if (typeof value === 'string') {
    return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase())
  }
  return false
}

export type CollectionGame = {
  id: string
  igdb_id: number | null
  name: string
  sorting_title: string
  platforms: string[]
  release_date: string
  description: string
  genres: string[]
  franchises: string[]
  developers: string[]
  publishers: string[]
  image_url_medium: string
  user_rating: number | null
  hype_score: number | null
  platinum: boolean
  played_status: PlayedStatus
  ownership: Ownership
  completion_date: string
  difficulty: string
  playtime_minutes: number | null
  notes: string
  added_at: number
}

export const MAX_PLAYTIME_MINUTES = 9999 * 60 + 59

export function createEmptyGame(): CollectionGame {
  return {
    id: '',
    igdb_id: null,
    name: '',
    sorting_title: '',
    platforms: [],
    release_date: '',
    description: '',
    genres: [],
    franchises: [],
    developers: [],
    publishers: [],
    image_url_medium: '',
    user_rating: null,
    hype_score: null,
    platinum: false,
    played_status: DEFAULT_PLAYED_STATUS,
    ownership: DEFAULT_OWNERSHIP,
    completion_date: '',
    difficulty: '',
    playtime_minutes: null,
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

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const DISPLAY_DATE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

function parseIsoDate(value: string) {
  const match = ISO_DATE_PATTERN.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return date
}

export function asIsoDate(value: unknown) {
  const text = asString(value).trim()
  return parseIsoDate(text) ? text : ''
}

export function formatDisplayDate(value: string) {
  const date = parseIsoDate(value)
  return date ? DISPLAY_DATE_FORMATTER.format(date) : ''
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

function asHalfStepNumber(value: unknown, max: number) {
  const parsed = asOptionalNumber(value, 0, max)
  return parsed === null ? null : Math.round(parsed * 2) / 2
}

function parsePlaytimeMinutes(raw: Record<string, unknown>) {
  if (typeof raw.playtime_minutes === 'number') {
    return asOptionalNumber(Math.round(raw.playtime_minutes), 0, MAX_PLAYTIME_MINUTES)
  }
  // Older saved collections stored playtime as decimal hours (2.5 -> 150 minutes).
  if (typeof raw.playtime === 'number') {
    return asOptionalNumber(Math.round(raw.playtime * 60), 0, MAX_PLAYTIME_MINUTES)
  }
  return null
}

export function parseCollectionGame(value: unknown): CollectionGame | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const name = asString(raw.name).trim()
  if (!name) return null

  return {
    id: asString(raw.id) || createId(),
    igdb_id:
      typeof raw.igdb_id === 'number' && Number.isFinite(raw.igdb_id) ? raw.igdb_id : null,
    name: name.slice(0, 200),
    sorting_title: asString(raw.sorting_title).trim().slice(0, 200),
    platforms: asStringArray(raw.platforms),
    release_date: asString(raw.release_date).slice(0, 20),
    description: asString(raw.description).slice(0, 4000),
    genres: asStringArray(raw.genres),
    franchises: asStringArray(raw.franchises),
    developers: asStringArray(raw.developers),
    publishers: asStringArray(raw.publishers),
    image_url_medium: asString(raw.image_url_medium).slice(0, 500),
    user_rating: asOptionalNumber(raw.user_rating, 0, 10),
    hype_score: asHalfStepNumber(raw.hype_score, 5),
    platinum: asBoolean(raw.platinum),
    played_status: asPlayedStatus(raw.played_status),
    ownership: asOwnership(raw.ownership),
    completion_date: asIsoDate(raw.completion_date),
    difficulty: asString(raw.difficulty).slice(0, 40),
    playtime_minutes: parsePlaytimeMinutes(raw),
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
      const game = parseCollectionGame(entry)
      if (!game || seen.has(game.id)) continue
      seen.add(game.id)
      games.push(game)
    }
    return games
  } catch {
    return []
  }
}
