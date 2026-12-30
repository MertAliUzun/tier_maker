export const RECAP_YEAR = 2026

export const RECAP_CSV_COLUMNS = [
  'name',
  'platform',
  'release_date',
  'added_on',
  'user_rating',
  'playtime_minutes',
  'genres',
  'developers',
  'image_url_medium',
] as const

export const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export type RecapGame = {
  id: string
  name: string
  platform: string
  releaseDate: string | null
  addedOn: string | null
  addedYear: number | null
  addedMonthIndex: number | null
  userRating: number
  playtimeMinutes: number
  genres: string[]
  developers: string[]
  imageUrl: string
}

export class RecapCsvError extends Error {}

type DateParts = { year: number; monthIndex: number; iso: string }

function parseCsvRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  const input = text.replace(/^\uFEFF/, '')

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]

    if (inQuotes) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
      continue
    }

    if (char === ',') {
      row.push(field)
      field = ''
      continue
    }

    if (char === '\n' || char === '\r') {
      if (char === '\r' && input[index + 1] === '\n') {
        index += 1
      }
      row.push(field)
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push(row)
      }
      row = []
      field = ''
      continue
    }

    field += char
  }

  row.push(field)
  if (row.some((cell) => cell.trim() !== '')) {
    rows.push(row)
  }

  return rows
}

function normalizeImageUrl(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) return trimmed
  return ''
}

function parseDate(value: string): DateParts | null {
  const trimmed = value.trim()
  if (!trimmed) return null

  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (isoMatch) {
    const year = Number(isoMatch[1])
    const month = Number(isoMatch[2])
    const day = Number(isoMatch[3])
    if (year >= 1970 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        year,
        monthIndex: month - 1,
        iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      }
    }
  }

  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return null
  const year = parsed.getUTCFullYear()
  return {
    year,
    monthIndex: parsed.getUTCMonth(),
    iso: `${year}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}-${String(parsed.getUTCDate()).padStart(2, '0')}`,
  }
}

function parseNumber(value: string) {
  const cleaned = value.trim().replace(/%/g, '')
  if (!cleaned) return Number.NaN
  const normalized = cleaned.includes(',') && !cleaned.includes('.') ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '')
  return Number(normalized)
}

function splitList(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return []
  const separator = /[;|]/.test(trimmed) ? /[;|]/ : /,/
  const seen = new Set<string>()
  const items: string[] = []

  for (const rawItem of trimmed.split(separator)) {
    const item = rawItem.trim()
    if (!item) continue
    const key = item.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    items.push(item)
  }

  return items
}

export function parseRecapCsv(text: string): RecapGame[] {
  const rows = parseCsvRows(text)
  if (rows.length < 2) {
    throw new RecapCsvError('That CSV does not contain any game rows.')
  }

  const headers = rows[0].map((header) => header.trim().toLowerCase())
  const missingColumns = RECAP_CSV_COLUMNS.filter((column) => !headers.includes(column))
  if (missingColumns.length > 0) {
    throw new RecapCsvError(`CSV is missing required columns: ${missingColumns.join(', ')}.`)
  }

  const indexOf = (column: string) => headers.indexOf(column)

  const games: RecapGame[] = []

  rows.slice(1).forEach((row, rowIndex) => {
    const cell = (column: string) => row[indexOf(column)]?.trim() ?? ''
    const name = cell('name')
    if (!name) return

    const added = parseDate(cell('added_on'))
    const released = parseDate(cell('release_date'))
    const ratingRaw = parseNumber(cell('user_rating'))
    const rating = Number.isNaN(ratingRaw)
      ? 0
      : Math.max(0, Math.min(10, ratingRaw > 10 && ratingRaw <= 100 ? ratingRaw / 10 : ratingRaw))
    const minutesRaw = parseNumber(cell('playtime_minutes'))
    const playtimeMinutes = Number.isNaN(minutesRaw) ? 0 : Math.max(0, Math.round(minutesRaw))

    games.push({
      id: `recap-${rowIndex}-${name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name,
      platform: cell('platform') || 'Unknown',
      releaseDate: released?.iso ?? null,
      addedOn: added?.iso ?? null,
      addedYear: added?.year ?? null,
      addedMonthIndex: added?.monthIndex ?? null,
      userRating: Math.round(rating * 10) / 10,
      playtimeMinutes,
      genres: splitList(cell('genres')),
      developers: splitList(cell('developers')),
      imageUrl: normalizeImageUrl(cell('image_url_medium')),
    })
  })

  if (games.length === 0) {
    throw new RecapCsvError('That CSV does not contain any games with a name.')
  }

  return games
}

export function getYearGames(games: RecapGame[], year = RECAP_YEAR) {
  return games.filter((game) => game.addedYear === year)
}

export function formatNumber(value: number) {
  return Number.isInteger(value) ? value.toLocaleString('en-US') : value.toLocaleString('en-US', { maximumFractionDigits: 1 })
}

export function formatHours(minutes: number) {
  return formatNumber(minutes / 60)
}

export function getTopRatedGames(games: RecapGame[], limit?: number) {
  return [...games]
    .filter((game) => game.userRating > 0)
    .sort((first, second) => second.userRating - first.userRating || second.playtimeMinutes - first.playtimeMinutes)
    .slice(0, limit)
}

export function getMostPlayedGames(games: RecapGame[], limit = 10) {
  return [...games]
    .filter((game) => game.playtimeMinutes > 0)
    .sort((first, second) => second.playtimeMinutes - first.playtimeMinutes)
    .slice(0, limit)
}

export type GenreSlice = {
  name: string
  minutes: number
  gameCount: number
}

export function getGenreBreakdown(games: RecapGame[]) {
  const totals = new Map<string, { name: string; minutes: number; games: Set<string> }>()

  for (const game of games) {
    const primaryGenre = game.genres[0]
    if (!primaryGenre) continue
    const key = primaryGenre.toLocaleLowerCase()
    const entry = totals.get(key) ?? { name: primaryGenre, minutes: 0, games: new Set<string>() }
    entry.minutes += game.playtimeMinutes
    entry.games.add(game.id)
    totals.set(key, entry)
  }

  return [...totals.values()]
    .map((entry) => ({ name: entry.name, minutes: entry.minutes, gameCount: entry.games.size }))
    .sort((first, second) => second.minutes - first.minutes)
}

export type DeveloperEntry = {
  name: string
  minutes: number
  games: RecapGame[]
}

export function getDeveloperBreakdown(games: RecapGame[]) {
  const totals = new Map<string, { name: string; minutes: number; games: Map<string, RecapGame> }>()

  for (const game of games) {
    const primaryDeveloper = game.developers[0]
    if (!primaryDeveloper) continue
    const key = primaryDeveloper.toLocaleLowerCase()
    const entry = totals.get(key) ?? { name: primaryDeveloper, minutes: 0, games: new Map<string, RecapGame>() }
    entry.minutes += game.playtimeMinutes
    entry.games.set(game.id, game)
    totals.set(key, entry)
  }

  return [...totals.values()]
    .map((entry) => ({
      name: entry.name,
      minutes: entry.minutes,
      games: [...entry.games.values()].sort(
        (first, second) => second.playtimeMinutes - first.playtimeMinutes || second.userRating - first.userRating,
      ),
    }))
    .sort(
      (first, second) =>
        second.games.length - first.games.length || second.minutes - first.minutes || first.name.localeCompare(second.name),
    )
}

export function getMonthlyBreakdown(games: RecapGame[]) {
  const months = MONTH_LABELS.map((label, monthIndex) => ({
    monthIndex,
    label,
    name: MONTH_NAMES[monthIndex],
    minutes: 0,
    games: [] as RecapGame[],
  }))

  for (const game of games) {
    if (game.addedMonthIndex === null || game.addedMonthIndex < 0 || game.addedMonthIndex > 11) continue
    const month = months[game.addedMonthIndex]
    month.minutes += game.playtimeMinutes
    month.games.push(game)
  }

  for (const month of months) {
    month.games.sort((first, second) => second.playtimeMinutes - first.playtimeMinutes)
  }

  return months
}

export const MONTH_HIGHLIGHT_MIN_RATING = 7.5
export const MONTH_HIGHLIGHT_MIN_COUNT = 3

export type MonthSpotlight = {
  monthIndex: number
  label: string
  name: string
  minutes: number
  ratedCount: number
  averageRating: number
  timeline: RecapGame[]
  featured: RecapGame[]
  usingTopFallback: boolean
  topRated: RecapGame[]
  longest: RecapGame | null
  firstBeatenOn: string | null
  lastBeatenOn: string | null
}

function compareByBeatenDate(first: RecapGame, second: RecapGame) {
  return (
    (first.addedOn ?? '').localeCompare(second.addedOn ?? '') ||
    second.userRating - first.userRating ||
    second.playtimeMinutes - first.playtimeMinutes ||
    first.name.localeCompare(second.name)
  )
}

function compareByScore(first: RecapGame, second: RecapGame) {
  return (
    second.userRating - first.userRating ||
    second.playtimeMinutes - first.playtimeMinutes ||
    (first.addedOn ?? '').localeCompare(second.addedOn ?? '') ||
    first.name.localeCompare(second.name)
  )
}

export function getMonthSpotlights(months: ReturnType<typeof getMonthlyBreakdown>): MonthSpotlight[] {
  return months.map((month) => {
    const timeline = [...month.games].sort(compareByBeatenDate)
    const rated = timeline.filter((game) => game.userRating > 0)
    const averageRating = rated.length > 0 ? rated.reduce((sum, game) => sum + game.userRating, 0) / rated.length : 0
    const qualified = timeline.filter((game) => game.userRating >= MONTH_HIGHLIGHT_MIN_RATING)
    const usingTopFallback = qualified.length < MONTH_HIGHLIGHT_MIN_COUNT
    const highlightedIds = new Set(
      (usingTopFallback ? [...timeline].sort(compareByScore).slice(0, MONTH_HIGHLIGHT_MIN_COUNT) : qualified).map(
        (game) => game.id,
      ),
    )
    const featured = timeline.filter((game) => highlightedIds.has(game.id))
    const longest =
      [...timeline].sort(
        (first, second) => second.playtimeMinutes - first.playtimeMinutes || first.name.localeCompare(second.name),
      )[0] ?? null

    return {
      monthIndex: month.monthIndex,
      label: month.label,
      name: month.name,
      minutes: month.minutes,
      ratedCount: rated.length,
      averageRating,
      timeline,
      featured,
      usingTopFallback,
      topRated: [...rated].sort(compareByScore).slice(0, 3),
      longest,
      firstBeatenOn: timeline[0]?.addedOn ?? null,
      lastBeatenOn: timeline[timeline.length - 1]?.addedOn ?? null,
    }
  })
}

export const RECENT_RELEASE_WINDOW_YEARS = 7

export type ReleaseEraId = 'this-year' | 'recent' | 'older' | 'unknown'

export type ReleaseEraBucket = {
  id: ReleaseEraId
  gameCount: number
  minutes: number
  games: RecapGame[]
}

export function getReleaseEraBreakdown(games: RecapGame[], year = RECAP_YEAR): ReleaseEraBucket[] {
  const buckets: Record<ReleaseEraId, ReleaseEraBucket> = {
    'this-year': { id: 'this-year', gameCount: 0, minutes: 0, games: [] },
    recent: { id: 'recent', gameCount: 0, minutes: 0, games: [] },
    older: { id: 'older', gameCount: 0, minutes: 0, games: [] },
    unknown: { id: 'unknown', gameCount: 0, minutes: 0, games: [] },
  }

  for (const game of games) {
    const releaseYear = game.releaseDate ? Number(game.releaseDate.slice(0, 4)) : Number.NaN
    const id: ReleaseEraId = Number.isNaN(releaseYear)
      ? 'unknown'
      : releaseYear >= year
        ? 'this-year'
        : releaseYear >= year - RECENT_RELEASE_WINDOW_YEARS
          ? 'recent'
          : 'older'
    const bucket = buckets[id]
    bucket.gameCount += 1
    bucket.minutes += game.playtimeMinutes
    bucket.games.push(game)
  }

  for (const bucket of Object.values(buckets)) {
    bucket.games.sort(
      (first, second) =>
        second.playtimeMinutes - first.playtimeMinutes ||
        second.userRating - first.userRating ||
        first.name.localeCompare(second.name),
    )
  }

  return (['this-year', 'recent', 'older', 'unknown'] as const).map((id) => buckets[id]).filter((bucket) => bucket.gameCount > 0)
}

export function getPlatformBreakdown(games: RecapGame[]) {
  const totals = new Map<string, number>()
  for (const game of games) {
    totals.set(game.platform, (totals.get(game.platform) ?? 0) + game.playtimeMinutes)
  }
  return [...totals.entries()]
    .map(([name, minutes]) => ({ name, minutes }))
    .sort((first, second) => second.minutes - first.minutes)
}

export function getRecapSummary(games: RecapGame[]) {
  const totalMinutes = games.reduce((sum, game) => sum + game.playtimeMinutes, 0)
  const ratedGames = games.filter((game) => game.userRating > 0)
  const averageRating =
    ratedGames.length > 0 ? ratedGames.reduce((sum, game) => sum + game.userRating, 0) / ratedGames.length : 0

  return {
    gameCount: games.length,
    totalMinutes,
    averageRating,
  }
}
