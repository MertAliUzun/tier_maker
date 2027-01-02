import type { CollectionGame } from '../app/collection/types'

export const RECAP_YEAR = 2026

export type RecapScope = 'year' | 'all'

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

const REQUIRED_RECAP_COLUMNS = [
  'name',
  'release_date',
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

function datePartsFromDate(parsed: Date): DateParts {
  const year = parsed.getUTCFullYear()
  return {
    year,
    monthIndex: parsed.getUTCMonth(),
    iso: `${year}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}-${String(parsed.getUTCDate()).padStart(2, '0')}`,
  }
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
  return datePartsFromDate(parsed)
}

function parseEpochDate(value: string): DateParts | null {
  const trimmed = value.trim()
  if (!/^\d{10,}$/.test(trimmed)) return null
  const parsed = new Date(Number(trimmed))
  if (Number.isNaN(parsed.getTime())) return null
  return datePartsFromDate(parsed)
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
  const missingColumns = REQUIRED_RECAP_COLUMNS.filter((column) => !headers.includes(column))
  if (missingColumns.length > 0) {
    throw new RecapCsvError(`CSV is missing required columns: ${missingColumns.join(', ')}.`)
  }

  const indexOf = (column: string) => headers.indexOf(column)

  const games: RecapGame[] = []

  rows.slice(1).forEach((row, rowIndex) => {
    const cell = (column: string) => row[indexOf(column)]?.trim() ?? ''
    const name = cell('name')
    if (!name) return

    // Completion date is the primary log date; older CSVs only carry added_on.
    const added =
      parseDate(cell('completion_date')) ?? parseDate(cell('added_on')) ?? parseEpochDate(cell('added_at'))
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
      platform: cell('platform') || splitList(cell('platforms'))[0] || 'Unknown',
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

export function collectionGamesToRecapGames(collectionGames: CollectionGame[]): RecapGame[] {
  return collectionGames.map((game) => {
    const logged = parseDate(game.completion_date) ?? parseEpochDate(String(game.added_at || ''))
    const released = parseDate(game.release_date)
    const rating =
      game.user_rating === null ? 0 : Math.round(Math.max(0, Math.min(10, game.user_rating)) * 10) / 10
    const playtimeMinutes =
      game.playtime_minutes === null ? 0 : Math.max(0, Math.round(game.playtime_minutes))

    return {
      id: `collection-${game.id}`,
      name: game.name,
      platform: game.platforms[0] ?? 'Unknown',
      releaseDate: released?.iso ?? null,
      addedOn: logged?.iso ?? null,
      addedYear: logged?.year ?? null,
      addedMonthIndex: logged?.monthIndex ?? null,
      userRating: rating,
      playtimeMinutes,
      genres: game.genres,
      developers: game.developers,
      imageUrl: normalizeImageUrl(game.image_url_medium),
    }
  })
}

export function getYearGames(games: RecapGame[], year = RECAP_YEAR) {
  return games.filter((game) => game.addedYear === year)
}

export function getScopedGames(games: RecapGame[], scope: RecapScope, year = RECAP_YEAR) {
  return scope === 'all' ? games : getYearGames(games, year)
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

export const MOVIE_CSV_COLUMNS = [
  'movie name',
  'director name',
  'release date',
  'plot',
  'runtime',
  'imdb rating',
  'watched',
  'image link',
  'watch date',
  'user score',
  'genres',
  'production company',
  'franchises',
] as const

export type RecapMovie = {
  id: string
  name: string
  director: string
  releaseDate: string | null
  releaseYear: number | null
  plot: string
  runtimeMinutes: number
  imdbRating: number
  watched: boolean
  imageUrl: string
  watchDate: string | null
  watchYear: number | null
  watchMonthIndex: number | null
  userScore: number
  genres: string[]
  productionCompany: string | null
  franchises: string[]
}

function normalizeScore(raw: number) {
  if (Number.isNaN(raw)) return 0
  const scaled = raw > 10 && raw <= 100 ? raw / 10 : raw
  return Math.round(Math.max(0, Math.min(10, scaled)) * 10) / 10
}

function parseWatched(value: string) {
  return /^(true|yes|y|1|watched|x)$/i.test(value.trim())
}

function parseRuntime(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return 0

  const hoursMatch = trimmed.match(/(\d+(?:[.,]\d+)?)\s*(?:hours?|hrs?|h)\b/i)
  const minutesMatch = trimmed.match(/(\d+)\s*(?:minutes?|mins?|m)\b/i)
  if (hoursMatch || minutesMatch) {
    const hours = hoursMatch ? Number(hoursMatch[1].replace(',', '.')) : 0
    const minutes = minutesMatch ? Number(minutesMatch[1]) : 0
    return Math.max(0, Math.round(hours * 60 + minutes))
  }

  const numeric = parseNumber(trimmed)
  return Number.isNaN(numeric) ? 0 : Math.max(0, Math.round(numeric))
}

export function parseRecapMoviesCsv(text: string): RecapMovie[] {
  const rows = parseCsvRows(text)
  if (rows.length < 2) {
    throw new RecapCsvError('That CSV does not contain any movie rows.')
  }

  const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, ' '))
  const missingColumns = MOVIE_CSV_COLUMNS.filter((column) => !headers.includes(column))
  if (missingColumns.length > 0) {
    throw new RecapCsvError(`CSV is missing required movie columns: ${missingColumns.join(', ')}.`)
  }

  const indexOf = (column: string) => headers.indexOf(column)
  const movies: RecapMovie[] = []

  rows.slice(1).forEach((row, rowIndex) => {
    const cell = (column: string) => row[indexOf(column)]?.trim() ?? ''
    const name = cell('movie name')
    if (!name) return

    const released = parseDate(cell('release date'))
    const watchedOn = parseDate(cell('watch date'))

    movies.push({
      id: `movie-${rowIndex}-${name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name,
      director: cell('director name') || 'Unknown director',
      releaseDate: released?.iso ?? null,
      releaseYear: released?.year ?? null,
      plot: cell('plot'),
      runtimeMinutes: parseRuntime(cell('runtime')),
      imdbRating: normalizeScore(parseNumber(cell('imdb rating'))),
      watched: parseWatched(cell('watched')),
      imageUrl: normalizeImageUrl(cell('image link')),
      watchDate: watchedOn?.iso ?? null,
      watchYear: watchedOn?.year ?? null,
      watchMonthIndex: watchedOn?.monthIndex ?? null,
      userScore: normalizeScore(parseNumber(cell('user score'))),
      genres: splitList(cell('genres')),
      productionCompany: splitList(cell('production company'))[0] ?? null,
      franchises: splitList(cell('franchises')),
    })
  })

  if (movies.length === 0) {
    throw new RecapCsvError('That CSV does not contain any movies with a name.')
  }

  return movies
}

export function getYearMovies(movies: RecapMovie[], year = RECAP_YEAR) {
  return movies.filter((movie) => movie.watched && movie.watchYear === year)
}

export function getScopedMovies(movies: RecapMovie[], scope: RecapScope, year = RECAP_YEAR) {
  return scope === 'all' ? movies.filter((movie) => movie.watched) : getYearMovies(movies, year)
}

export function formatRuntime(minutes: number) {
  const total = Math.max(0, Math.round(minutes))
  if (total === 0) return '—'
  const hours = Math.floor(total / 60)
  const mins = total % 60
  if (hours === 0) return `${mins}m`
  if (mins === 0) return `${hours}h`
  return `${hours}h ${String(mins).padStart(2, '0')}m`
}

export function getTopRatedMovies(movies: RecapMovie[], limit?: number) {
  return [...movies]
    .filter((movie) => movie.userScore > 0)
    .sort(
      (first, second) =>
        second.userScore - first.userScore ||
        (second.watchDate ?? '').localeCompare(first.watchDate ?? '') ||
        first.name.localeCompare(second.name),
    )
    .slice(0, limit)
}

export function getMovieRecapSummary(movies: RecapMovie[]) {
  const totalRuntimeMinutes = movies.reduce((sum, movie) => sum + movie.runtimeMinutes, 0)
  const ratedMovies = movies.filter((movie) => movie.userScore > 0)
  const averageScore =
    ratedMovies.length > 0 ? ratedMovies.reduce((sum, movie) => sum + movie.userScore, 0) / ratedMovies.length : 0

  return {
    movieCount: movies.length,
    totalRuntimeMinutes,
    averageScore,
    ratedCount: ratedMovies.length,
  }
}

export type MovieGenreEntry = {
  name: string
  count: number
  runtimeMinutes: number
  movies: RecapMovie[]
}

export function getMovieGenreBreakdown(movies: RecapMovie[]) {
  const totals = new Map<string, { name: string; runtimeMinutes: number; movies: Map<string, RecapMovie> }>()

  for (const movie of movies) {
    const primaryGenre = movie.genres[0]
    if (!primaryGenre) continue
    const key = primaryGenre.toLocaleLowerCase()
    const entry = totals.get(key) ?? { name: primaryGenre, runtimeMinutes: 0, movies: new Map<string, RecapMovie>() }
    entry.runtimeMinutes += movie.runtimeMinutes
    entry.movies.set(movie.id, movie)
    totals.set(key, entry)
  }

  return [...totals.values()]
    .map<MovieGenreEntry>((entry) => ({
      name: entry.name,
      count: entry.movies.size,
      runtimeMinutes: entry.runtimeMinutes,
      movies: [...entry.movies.values()].sort(
        (first, second) => second.userScore - first.userScore || first.name.localeCompare(second.name),
      ),
    }))
    .sort(
      (first, second) =>
        second.count - first.count ||
        second.runtimeMinutes - first.runtimeMinutes ||
        first.name.localeCompare(second.name),
    )
}

export type FranchiseEntry = {
  name: string
  count: number
  runtimeMinutes: number
  averageScore: number
  movies: RecapMovie[]
}

export function getFranchiseBreakdown(movies: RecapMovie[]) {
  const totals = new Map<string, { name: string; runtimeMinutes: number; movies: Map<string, RecapMovie> }>()

  for (const movie of movies) {
    if (movie.franchises.length === 0) continue
    const seen = new Set<string>()
    for (const franchise of movie.franchises) {
      const key = franchise.toLocaleLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      const entry = totals.get(key) ?? { name: franchise, runtimeMinutes: 0, movies: new Map<string, RecapMovie>() }
      entry.runtimeMinutes += movie.runtimeMinutes
      entry.movies.set(movie.id, movie)
      totals.set(key, entry)
    }
  }

  return [...totals.values()]
    .map<FranchiseEntry>((entry) => {
      const franchiseMovies = [...entry.movies.values()].sort(
        (first, second) =>
          second.userScore - first.userScore ||
          (first.watchDate ?? '').localeCompare(second.watchDate ?? '') ||
          first.name.localeCompare(second.name),
      )
      const rated = franchiseMovies.filter((movie) => movie.userScore > 0)
      const averageScore =
        rated.length > 0 ? rated.reduce((sum, movie) => sum + movie.userScore, 0) / rated.length : 0
      return {
        name: entry.name,
        count: franchiseMovies.length,
        runtimeMinutes: entry.runtimeMinutes,
        averageScore,
        movies: franchiseMovies,
      }
    })
    .sort(
      (first, second) =>
        second.count - first.count ||
        second.averageScore - first.averageScore ||
        second.runtimeMinutes - first.runtimeMinutes ||
        first.name.localeCompare(second.name),
    )
}

export type ProductionCompanyEntry = {
  name: string
  minutes: number
  movies: RecapMovie[]
}

export function getProductionCompanyBreakdown(movies: RecapMovie[]) {
  const totals = new Map<string, { name: string; minutes: number; movies: Map<string, RecapMovie> }>()

  for (const movie of movies) {
    if (!movie.productionCompany) continue
    const key = movie.productionCompany.toLocaleLowerCase()
    const entry = totals.get(key) ?? { name: movie.productionCompany, minutes: 0, movies: new Map<string, RecapMovie>() }
    entry.minutes += movie.runtimeMinutes
    entry.movies.set(movie.id, movie)
    totals.set(key, entry)
  }

  return [...totals.values()]
    .map<ProductionCompanyEntry>((entry) => ({
      name: entry.name,
      minutes: entry.minutes,
      movies: [...entry.movies.values()].sort(
        (first, second) => second.userScore - first.userScore || second.runtimeMinutes - first.runtimeMinutes,
      ),
    }))
    .sort(
      (first, second) =>
        second.movies.length - first.movies.length ||
        second.minutes - first.minutes ||
        first.name.localeCompare(second.name),
    )
}

export type MovieMonth = {
  monthIndex: number
  label: string
  name: string
  count: number
  runtimeMinutes: number
  movies: RecapMovie[]
}

export function getMovieMonthlyBreakdown(movies: RecapMovie[]) {
  const months: MovieMonth[] = MONTH_LABELS.map((label, monthIndex) => ({
    monthIndex,
    label,
    name: MONTH_NAMES[monthIndex],
    count: 0,
    runtimeMinutes: 0,
    movies: [],
  }))

  for (const movie of movies) {
    if (movie.watchMonthIndex === null || movie.watchMonthIndex < 0 || movie.watchMonthIndex > 11) continue
    const month = months[movie.watchMonthIndex]
    month.count += 1
    month.runtimeMinutes += movie.runtimeMinutes
    month.movies.push(movie)
  }

  for (const month of months) {
    month.movies.sort(
      (first, second) =>
        (first.watchDate ?? '').localeCompare(second.watchDate ?? '') || first.name.localeCompare(second.name),
    )
  }

  return months
}

export type MovieMonthSpotlight = {
  monthIndex: number
  label: string
  name: string
  count: number
  runtimeMinutes: number
  ratedCount: number
  averageScore: number
  timeline: RecapMovie[]
  featured: RecapMovie[]
  usingTopFallback: boolean
  topRated: RecapMovie[]
  longest: RecapMovie | null
  firstWatchedOn: string | null
  lastWatchedOn: string | null
}

function compareMoviesByScore(first: RecapMovie, second: RecapMovie) {
  return (
    second.userScore - first.userScore ||
    second.runtimeMinutes - first.runtimeMinutes ||
    (first.watchDate ?? '').localeCompare(second.watchDate ?? '') ||
    first.name.localeCompare(second.name)
  )
}

export function getMovieMonthSpotlights(months: MovieMonth[]): MovieMonthSpotlight[] {
  return months.map((month) => {
    const timeline = month.movies
    const rated = timeline.filter((movie) => movie.userScore > 0)
    const averageScore = rated.length > 0 ? rated.reduce((sum, movie) => sum + movie.userScore, 0) / rated.length : 0
    const qualified = timeline.filter((movie) => movie.userScore >= MONTH_HIGHLIGHT_MIN_RATING)
    const usingTopFallback = qualified.length < MONTH_HIGHLIGHT_MIN_COUNT
    const highlightedIds = new Set(
      (usingTopFallback ? [...timeline].sort(compareMoviesByScore).slice(0, MONTH_HIGHLIGHT_MIN_COUNT) : qualified).map(
        (movie) => movie.id,
      ),
    )
    const featured = timeline.filter((movie) => highlightedIds.has(movie.id))
    const longest =
      [...timeline].sort(
        (first, second) => second.runtimeMinutes - first.runtimeMinutes || first.name.localeCompare(second.name),
      )[0] ?? null

    return {
      monthIndex: month.monthIndex,
      label: month.label,
      name: month.name,
      count: month.count,
      runtimeMinutes: month.runtimeMinutes,
      ratedCount: rated.length,
      averageScore,
      timeline,
      featured,
      usingTopFallback,
      topRated: [...rated].sort(compareMoviesByScore).slice(0, 3),
      longest,
      firstWatchedOn: timeline[0]?.watchDate ?? null,
      lastWatchedOn: timeline[timeline.length - 1]?.watchDate ?? null,
    }
  })
}

export type MovieEraBucket = {
  id: ReleaseEraId
  movieCount: number
  runtimeMinutes: number
  movies: RecapMovie[]
}

export const ANIME_CSV_COLUMNS = [
  'title',
  'studio',
  'release date',
  'episodes',
  'episodes watched',
  'episode duration',
  'score',
  'status',
  'finish date',
  'genres',
  'image link',
] as const

export const ANIME_DEFAULT_EPISODE_MINUTES = 24

export type RecapAnime = {
  id: string
  malId: number | null
  name: string
  studio: string
  releaseDate: string | null
  releaseYear: number | null
  totalEpisodes: number
  episodesWatched: number
  episodeMinutes: number
  episodeMinutesKnown: boolean
  watchMinutes: number
  watched: boolean
  imageUrl: string
  watchDate: string | null
  watchYear: number | null
  watchMonthIndex: number | null
  userScore: number
  genres: string[]
  status: string
}

function normalizeHeaderKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/^entry[.\s_/]+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function parseAnimeDate(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return null

  const direct = parseDate(trimmed)
  if (direct) return direct

  const rangeStart = trimmed.split(/\s+(?:to|until|–|—)\s+/i)[0]?.trim()
  if (rangeStart && rangeStart !== trimmed) {
    const fromRange = parseDate(rangeStart)
    if (fromRange) return fromRange
  }

  const yearMatch = trimmed.match(/(?:19|20)\d{2}/)
  return yearMatch ? { year: Number(yearMatch[0]), monthIndex: 0, iso: `${yearMatch[0]}-01-01` } : null
}

function toWholeNumber(value: string) {
  const parsed = parseNumber(value)
  return Number.isNaN(parsed) ? 0 : Math.max(0, Math.round(parsed))
}

export function parseRecapAnimeCsv(text: string): RecapAnime[] {
  const rows = parseCsvRows(text)
  if (rows.length < 2) {
    throw new RecapCsvError('That CSV does not contain any anime rows.')
  }

  const headers = rows[0].map(normalizeHeaderKey)
  const indexOfAny = (...aliases: string[]) => {
    for (const alias of aliases) {
      const index = headers.indexOf(alias)
      if (index >= 0) return index
    }
    return -1
  }

  const titleIndex = indexOfAny('title', 'anime title', 'anime name', 'name', 'english title', 'series')
  if (titleIndex < 0) {
    throw new RecapCsvError('CSV is missing a title column: title, anime title, or name.')
  }

  const studioIndex = indexOfAny('studio', 'studios', 'studio name', 'animation studio', 'producer')
  const releaseIndex = indexOfAny('release date', 'aired', 'aired from', 'air date', 'premiered', 'premiere date', 'start date', 'year', 'release year', 'season year')
  const malIdIndex = indexOfAny('mal id', 'malid', 'myanimelist id', 'myanimelist anime id')
  const episodesIndex = indexOfAny('episodes', 'total episodes', 'episode count', 'num episodes')
  const watchedIndex = indexOfAny('episodes watched', 'watched episodes', 'episodes seen', 'num episodes watched', 'progress', 'episodes watched count')
  const durationIndex = indexOfAny('episode duration', 'duration', 'episode length', 'minutes per episode', 'runtime', 'runtime per episode')
  const scoreIndex = indexOfAny('score', 'user score', 'my score', 'rating', 'my rating', 'user rating', 'stars')
  const statusIndex = indexOfAny('status', 'watch status', 'my status')
  const watchedFlagIndex = indexOfAny('watched', 'completed', 'finished')
  const finishIndex = indexOfAny('finish date', 'finished date', 'completed date', 'date completed', 'date finished', 'watch date', 'watched date', 'end date', 'last watched', 'last updated')
  const startIndex = indexOfAny('watch start date', 'started watching', 'watching start date', 'started date')
  const genresIndex = indexOfAny('genres', 'genre', 'tags')
  const imageIndex = indexOfAny('image link', 'image url', 'image', 'cover', 'cover image', 'cover url', 'picture', 'poster', 'images jpg image url', 'images webp image url', 'main picture medium')

  const anime: RecapAnime[] = []

  rows.slice(1).forEach((row, rowIndex) => {
    const cellAt = (index: number) => (index >= 0 ? row[index]?.trim() ?? '' : '')
    const name = cellAt(titleIndex)
    if (!name) return

    const statusRaw = cellAt(statusIndex).toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '')
    const status = statusRaw || 'unknown'
    const explicitWatched = watchedFlagIndex >= 0 ? parseWatched(cellAt(watchedFlagIndex)) : null
    const released = parseAnimeDate(cellAt(releaseIndex))
    const finished = parseAnimeDate(cellAt(finishIndex))
    const started = parseAnimeDate(cellAt(startIndex))

    const totalEpisodes = toWholeNumber(cellAt(episodesIndex))
    let episodesWatched = watchedIndex >= 0 ? toWholeNumber(cellAt(watchedIndex)) : totalEpisodes
    const isCompleted = status === 'completed' || status === 'complete' || status === 'finished'
    const isActive = isCompleted || status === 'watching' || status === 'rewatching' || status === 'current'
    if (episodesWatched === 0 && totalEpisodes > 0 && (isCompleted || explicitWatched === true)) {
      episodesWatched = totalEpisodes
    }
    const resolvedTotalEpisodes = totalEpisodes > 0 ? totalEpisodes : episodesWatched

    const durationRaw = cellAt(durationIndex)
    const parsedDuration = parseRuntime(durationRaw)
    const episodeMinutesKnown = parsedDuration > 0
    const episodeMinutes = episodeMinutesKnown ? parsedDuration : ANIME_DEFAULT_EPISODE_MINUTES

    const watched =
      explicitWatched !== null
        ? explicitWatched || isCompleted
        : isActive || (episodesWatched > 0 && status !== 'plan_to_watch' && status !== 'dropped')

    const scoreRaw = parseNumber(cellAt(scoreIndex))
    const scoreHeader = scoreIndex >= 0 ? headers[scoreIndex] : ''
    let normalizedScoreRaw = scoreRaw
    if (!Number.isNaN(scoreRaw) && scoreRaw > 0 && scoreRaw <= 5 && scoreHeader.includes('star')) {
      normalizedScoreRaw = scoreRaw * 2
    }

    const watchedOn = finished ?? started
    const malIdRaw = toWholeNumber(cellAt(malIdIndex))

    anime.push({
      id: `anime-${rowIndex}-${name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      malId: malIdRaw > 0 ? malIdRaw : null,
      name,
      studio: cellAt(studioIndex) || 'Unknown studio',
      releaseDate: released?.iso ?? null,
      releaseYear: released?.year ?? null,
      totalEpisodes: resolvedTotalEpisodes,
      episodesWatched,
      episodeMinutes,
      episodeMinutesKnown,
      watchMinutes: episodesWatched * episodeMinutes,
      watched,
      imageUrl: normalizeImageUrl(cellAt(imageIndex)),
      watchDate: watchedOn?.iso ?? null,
      watchYear: watchedOn?.year ?? null,
      watchMonthIndex: watchedOn?.monthIndex ?? null,
      userScore: normalizeScore(normalizedScoreRaw),
      genres: splitList(cellAt(genresIndex)),
      status,
    })
  })

  if (anime.length === 0) {
    throw new RecapCsvError('That CSV does not contain any anime with a title.')
  }

  return anime
}

export function getYearAnime(anime: RecapAnime[], year = RECAP_YEAR) {
  return anime.filter(
    (entry) =>
      entry.watched &&
      entry.episodesWatched > 0 &&
      (entry.watchYear === year || (entry.watchYear === null && entry.watchMonthIndex === null)),
  )
}

export function getScopedAnime(anime: RecapAnime[], scope: RecapScope, year = RECAP_YEAR) {
  return scope === 'all'
    ? anime.filter((entry) => entry.watched && entry.episodesWatched > 0)
    : getYearAnime(anime, year)
}

export function getTopRatedAnime(anime: RecapAnime[], limit?: number) {
  return [...anime]
    .filter((entry) => entry.userScore > 0)
    .sort(
      (first, second) =>
        second.userScore - first.userScore ||
        second.episodesWatched - first.episodesWatched ||
        (second.watchDate ?? '').localeCompare(first.watchDate ?? '') ||
        first.name.localeCompare(second.name),
    )
    .slice(0, limit)
}

export function getMostWatchedAnime(anime: RecapAnime[], limit = 10) {
  return [...anime]
    .filter((entry) => entry.episodesWatched > 0)
    .sort(
      (first, second) =>
        second.watchMinutes - first.watchMinutes ||
        second.episodesWatched - first.episodesWatched ||
        second.userScore - first.userScore ||
        first.name.localeCompare(second.name),
    )
    .slice(0, limit)
}

export function getAnimeRecapSummary(anime: RecapAnime[]) {
  const hoursMinutes = anime.reduce((sum, entry) => sum + entry.watchMinutes, 0)
  const rated = anime.filter((entry) => entry.userScore > 0)
  const averageScore = rated.length > 0 ? rated.reduce((sum, entry) => sum + entry.userScore, 0) / rated.length : 0
  const totalEpisodes = anime.reduce((sum, entry) => sum + entry.episodesWatched, 0)

  return {
    animeCount: anime.length,
    totalWatchMinutes: hoursMinutes,
    totalEpisodes,
    averageScore,
    ratedCount: rated.length,
  }
}

export type AnimeGenreEntry = {
  name: string
  count: number
  watchMinutes: number
  anime: RecapAnime[]
}

export function getAnimeGenreBreakdown(anime: RecapAnime[]) {
  const totals = new Map<string, { name: string; watchMinutes: number; anime: Map<string, RecapAnime> }>()

  for (const entry of anime) {
    const primaryGenre = entry.genres[0]
    if (!primaryGenre) continue
    const key = primaryGenre.toLocaleLowerCase()
    const total = totals.get(key) ?? { name: primaryGenre, watchMinutes: 0, anime: new Map<string, RecapAnime>() }
    total.watchMinutes += entry.watchMinutes
    total.anime.set(entry.id, entry)
    totals.set(key, total)
  }

  return [...totals.values()]
    .map<AnimeGenreEntry>((entry) => ({
      name: entry.name,
      count: entry.anime.size,
      watchMinutes: entry.watchMinutes,
      anime: [...entry.anime.values()].sort(
        (first, second) => second.watchMinutes - first.watchMinutes || first.name.localeCompare(second.name),
      ),
    }))
    .sort(
      (first, second) =>
        second.watchMinutes - first.watchMinutes ||
        second.count - first.count ||
        first.name.localeCompare(second.name),
    )
}

export type AnimeMonth = {
  monthIndex: number
  label: string
  name: string
  count: number
  watchMinutes: number
  anime: RecapAnime[]
}

export function getAnimeMonthlyBreakdown(anime: RecapAnime[]) {
  const months: AnimeMonth[] = MONTH_LABELS.map((label, monthIndex) => ({
    monthIndex,
    label,
    name: MONTH_NAMES[monthIndex],
    count: 0,
    watchMinutes: 0,
    anime: [],
  }))

  for (const entry of anime) {
    if (entry.watchMonthIndex === null || entry.watchMonthIndex < 0 || entry.watchMonthIndex > 11) continue
    const month = months[entry.watchMonthIndex]
    month.count += 1
    month.watchMinutes += entry.watchMinutes
    month.anime.push(entry)
  }

  for (const month of months) {
    month.anime.sort(
      (first, second) =>
        (first.watchDate ?? '').localeCompare(second.watchDate ?? '') || first.name.localeCompare(second.name),
    )
  }

  return months
}

export type AnimeMonthSpotlight = {
  monthIndex: number
  label: string
  name: string
  count: number
  watchMinutes: number
  ratedCount: number
  averageScore: number
  timeline: RecapAnime[]
  featured: RecapAnime[]
  usingTopFallback: boolean
  topRated: RecapAnime[]
  longest: RecapAnime | null
  firstWatchedOn: string | null
  lastWatchedOn: string | null
}

function compareAnimeByScore(first: RecapAnime, second: RecapAnime) {
  return (
    second.userScore - first.userScore ||
    second.watchMinutes - first.watchMinutes ||
    (first.watchDate ?? '').localeCompare(second.watchDate ?? '') ||
    first.name.localeCompare(second.name)
  )
}

export function getAnimeMonthSpotlights(months: AnimeMonth[]): AnimeMonthSpotlight[] {
  return months.map((month) => {
    const timeline = month.anime
    const rated = timeline.filter((entry) => entry.userScore > 0)
    const averageScore = rated.length > 0 ? rated.reduce((sum, entry) => sum + entry.userScore, 0) / rated.length : 0
    const qualified = timeline.filter((entry) => entry.userScore >= MONTH_HIGHLIGHT_MIN_RATING)
    const usingTopFallback = qualified.length < MONTH_HIGHLIGHT_MIN_COUNT
    const highlightedIds = new Set(
      (usingTopFallback ? [...timeline].sort(compareAnimeByScore).slice(0, MONTH_HIGHLIGHT_MIN_COUNT) : qualified).map(
        (entry) => entry.id,
      ),
    )
    const featured = timeline.filter((entry) => highlightedIds.has(entry.id))
    const longest =
      [...timeline].sort(
        (first, second) => second.watchMinutes - first.watchMinutes || first.name.localeCompare(second.name),
      )[0] ?? null

    return {
      monthIndex: month.monthIndex,
      label: month.label,
      name: month.name,
      count: month.count,
      watchMinutes: month.watchMinutes,
      ratedCount: rated.length,
      averageScore,
      timeline,
      featured,
      usingTopFallback,
      topRated: [...rated].sort(compareAnimeByScore).slice(0, 3),
      longest,
      firstWatchedOn: timeline[0]?.watchDate ?? null,
      lastWatchedOn: timeline[timeline.length - 1]?.watchDate ?? null,
    }
  })
}

export type AnimeEraBucket = {
  id: ReleaseEraId
  animeCount: number
  watchMinutes: number
  anime: RecapAnime[]
}

export function getAnimeReleaseEraBreakdown(anime: RecapAnime[], year = RECAP_YEAR): AnimeEraBucket[] {
  const buckets: Record<ReleaseEraId, AnimeEraBucket> = {
    'this-year': { id: 'this-year', animeCount: 0, watchMinutes: 0, anime: [] },
    recent: { id: 'recent', animeCount: 0, watchMinutes: 0, anime: [] },
    older: { id: 'older', animeCount: 0, watchMinutes: 0, anime: [] },
    unknown: { id: 'unknown', animeCount: 0, watchMinutes: 0, anime: [] },
  }

  for (const entry of anime) {
    const releaseYear = entry.releaseYear ?? Number.NaN
    const id: ReleaseEraId = Number.isNaN(releaseYear)
      ? 'unknown'
      : releaseYear >= year
        ? 'this-year'
        : releaseYear >= year - RECENT_RELEASE_WINDOW_YEARS
          ? 'recent'
          : 'older'
    const bucket = buckets[id]
    bucket.animeCount += 1
    bucket.watchMinutes += entry.watchMinutes
    bucket.anime.push(entry)
  }

  for (const bucket of Object.values(buckets)) {
    bucket.anime.sort(
      (first, second) =>
        second.userScore - first.userScore ||
        second.episodesWatched - first.episodesWatched ||
        first.name.localeCompare(second.name),
    )
  }

  return (['this-year', 'recent', 'older', 'unknown'] as const)
    .map((id) => buckets[id])
    .filter((bucket) => bucket.animeCount > 0)
}

export function getMovieReleaseEraBreakdown(movies: RecapMovie[], year = RECAP_YEAR): MovieEraBucket[] {
  const buckets: Record<ReleaseEraId, MovieEraBucket> = {
    'this-year': { id: 'this-year', movieCount: 0, runtimeMinutes: 0, movies: [] },
    recent: { id: 'recent', movieCount: 0, runtimeMinutes: 0, movies: [] },
    older: { id: 'older', movieCount: 0, runtimeMinutes: 0, movies: [] },
    unknown: { id: 'unknown', movieCount: 0, runtimeMinutes: 0, movies: [] },
  }

  for (const movie of movies) {
    const releaseYear = movie.releaseYear ?? Number.NaN
    const id: ReleaseEraId = Number.isNaN(releaseYear)
      ? 'unknown'
      : releaseYear >= year
        ? 'this-year'
        : releaseYear >= year - RECENT_RELEASE_WINDOW_YEARS
          ? 'recent'
          : 'older'
    const bucket = buckets[id]
    bucket.movieCount += 1
    bucket.runtimeMinutes += movie.runtimeMinutes
    bucket.movies.push(movie)
  }

  for (const bucket of Object.values(buckets)) {
    bucket.movies.sort(
      (first, second) =>
        second.userScore - first.userScore ||
        second.runtimeMinutes - first.runtimeMinutes ||
        first.name.localeCompare(second.name),
    )
  }

  return (['this-year', 'recent', 'older', 'unknown'] as const)
    .map((id) => buckets[id])
    .filter((bucket) => bucket.movieCount > 0)
}
