import { ANIME_DEFAULT_EPISODE_MINUTES, RECAP_YEAR, type RecapAnime } from './recap'

export const DEFAULT_ANIME_LIST_USERNAME = 'Beastxen'
export const DEFAULT_ANIME_LIST_URL = `myanimelist.net/animelist/${DEFAULT_ANIME_LIST_USERNAME}`

const MAL_PAGE_SIZE = 300
const MAL_MAX_PAGES = 10
const ANILIST_BATCH_SIZE = 50
const ANILIST_MAX_ITEMS = 600
const ANILIST_REQUEST_SPACING_MS = 350
const ANILIST_RETRY_DELAY_MS = 1200
const CACHE_SECONDS = 600
const META_CACHE_MS = 6 * 60 * 60 * 1000

type CachedMeta = { meta: AnimeMeta; expiresAt: number }

const metaCacheHost = globalThis as typeof globalThis & { __tierlyAnimeMetaCache?: Map<number, CachedMeta> }
const metaCache = (metaCacheHost.__tierlyAnimeMetaCache ??= new Map<number, CachedMeta>())

const ANILIST_QUERY = `query ($ids: [Int]) {
  Page(perPage: ${ANILIST_BATCH_SIZE}) {
    media(idMal_in: $ids, type: ANIME) {
      idMal
      duration
      episodes
      genres
      coverImage { large }
      startDate { year month day }
      studios(isMain: true) { nodes { name } }
    }
  }
}`

const MAL_STATUS_NAMES: Record<number, string> = {
  1: 'watching',
  2: 'completed',
  3: 'on_hold',
  4: 'dropped',
  6: 'plan_to_watch',
}

export class MyAnimeListError extends Error {}

type MalListEntry = Record<string, unknown>

type AnimeMeta = {
  studio: string | null
  durationMinutes: number | null
  episodes: number | null
  releaseDate: string | null
  imageUrl: string | null
  genres: string[]
}

type DateParts = { year: number; monthIndex: number; iso: string }

export function parseMyAnimeListUsername(input: string) {
  const normalized = input
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/^myanimelist\.net\/(?:animelist|profile)\//i, '')
    .split(/[/?#]/)[0]
    ?.trim()

  return normalized && /^[A-Za-z0-9_-]{1,64}$/.test(normalized) ? normalized : ''
}

function asString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function toWholeNumber(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0
}

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function parseListDate(value: unknown): DateParts | null {
  if (typeof value !== 'string') return null
  const match = value.trim().match(/^(\d{1,2})-(\d{1,2})-(\d{2})$/)
  if (!match) return null
  const month = Number(match[1])
  const day = Number(match[2])
  const year = 2000 + Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return {
    year,
    monthIndex: month - 1,
    iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  }
}

function parseEpochSeconds(value: unknown): DateParts | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null
  const date = new Date(value * 1000)
  if (Number.isNaN(date.getTime())) return null
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + 1
  const day = date.getUTCDate()
  return {
    year,
    monthIndex: month - 1,
    iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  }
}

function parseReleaseDate(meta: AnimeMeta | undefined): DateParts | null {
  if (!meta?.releaseDate) return null
  const match = meta.releaseDate.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  return {
    year: Number(match[1]),
    monthIndex: Number(match[2]) - 1,
    iso: meta.releaseDate,
  }
}

async function fetchMalJsonPage(username: string, offset: number): Promise<MalListEntry[] | null> {
  const response = await fetch(
    `https://myanimelist.net/animelist/${encodeURIComponent(username)}/load.json?status=7&offset=${offset}&limit=${MAL_PAGE_SIZE}`,
    {
      headers: { Accept: 'application/json' },
      next: { revalidate: CACHE_SECONDS },
    },
  )
  if (!response.ok) return null
  if (!(response.headers.get('content-type') ?? '').includes('json')) return null
  try {
    const payload = await response.json()
    return Array.isArray(payload) ? (payload as MalListEntry[]) : null
  } catch {
    return null
  }
}

async function loadMalEntriesFromHtml(username: string): Promise<MalListEntry[] | null> {
  const response = await fetch(`https://myanimelist.net/animelist/${encodeURIComponent(username)}`, {
    headers: { Accept: 'text/html,application/xhtml+xml' },
    next: { revalidate: CACHE_SECONDS },
  })
  if (!response.ok) return null
  const html = await response.text()
  const encoded = html.match(/data-items="([^"]*)"/i)?.[1]
  if (!encoded) return null
  try {
    const payload = JSON.parse(decodeHtmlEntities(encoded))
    return Array.isArray(payload) ? (payload as MalListEntry[]) : null
  } catch {
    return null
  }
}

async function loadMalEntries(username: string): Promise<MalListEntry[]> {
  const entries: MalListEntry[] = []
  let loadJsonFailed = false

  for (let page = 0; page < MAL_MAX_PAGES; page += 1) {
    let pageEntries: MalListEntry[] | null = null
    try {
      pageEntries = await fetchMalJsonPage(username, page * MAL_PAGE_SIZE)
    } catch {
      pageEntries = null
    }
    if (pageEntries === null) {
      loadJsonFailed = true
      break
    }
    entries.push(...pageEntries)
    if (pageEntries.length < MAL_PAGE_SIZE) break
  }

  if (loadJsonFailed || entries.length === 0) {
    let htmlEntries: MalListEntry[] | null = null
    try {
      htmlEntries = await loadMalEntriesFromHtml(username)
    } catch {
      htmlEntries = null
    }
    if (htmlEntries && htmlEntries.length > 0) return htmlEntries
  }

  if (entries.length === 0) {
    throw new MyAnimeListError(`No public anime list was found for ${username} on MyAnimeList.`)
  }

  return entries
}

type AniListMedia = {
  idMal?: unknown
  duration?: unknown
  episodes?: unknown
  genres?: unknown
  coverImage?: { large?: unknown } | null
  startDate?: { year?: unknown; month?: unknown; day?: unknown } | null
  studios?: { nodes?: Array<{ name?: unknown }> } | null
}

function toMeta(media: AniListMedia): AnimeMeta | null {
  const malId = toWholeNumber(media.idMal)
  if (malId === 0) return null

  const studioNames = Array.isArray(media.studios?.nodes)
    ? media.studios.nodes.map((node) => asString(node?.name)).filter(Boolean)
    : []

  const duration = toWholeNumber(media.duration)
  const year = toWholeNumber(media.startDate?.year)
  const month = Math.min(Math.max(toWholeNumber(media.startDate?.month) || 1, 1), 12)
  const day = Math.min(Math.max(toWholeNumber(media.startDate?.day) || 1, 1), 31)
  const releaseDate = year > 0 ? `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : null

  return {
    studio: studioNames[0] ?? null,
    durationMinutes: duration > 0 ? duration : null,
    episodes: toWholeNumber(media.episodes) || null,
    releaseDate,
    imageUrl: asString(media.coverImage?.large) || null,
    genres: Array.isArray(media.genres) ? media.genres.map((genre) => asString(genre)).filter(Boolean) : [],
  }
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchAniListBatch(ids: number[], attempt = 0): Promise<Array<{ malId: number; meta: AnimeMeta }> | null> {
  try {
    const response = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: ANILIST_QUERY, variables: { ids } }),
    })
    if (response.status === 429) {
      if (attempt > 0) return null
      await wait(ANILIST_RETRY_DELAY_MS)
      return fetchAniListBatch(ids, attempt + 1)
    }
    if (!response.ok) return null
    const payload = await response.json()
    const media: AniListMedia[] = payload?.data?.Page?.media ?? []
    return media
      .map((item) => ({ malId: toWholeNumber(item.idMal), meta: toMeta(item) }))
      .filter((item): item is { malId: number; meta: AnimeMeta } => item.malId > 0 && item.meta !== null)
  } catch {
    return null
  }
}

async function loadAniListMeta(malIds: number[]): Promise<Map<number, AnimeMeta>> {
  const metaById = new Map<number, AnimeMeta>()
  const now = Date.now()
  const pending: number[] = []

  for (const malId of new Set(malIds)) {
    const cached = metaCache.get(malId)
    if (cached && cached.expiresAt > now) {
      metaById.set(malId, cached.meta)
    } else if (pending.length < ANILIST_MAX_ITEMS) {
      pending.push(malId)
    }
  }

  for (let index = 0; index < pending.length; index += ANILIST_BATCH_SIZE) {
    if (index > 0) await wait(ANILIST_REQUEST_SPACING_MS)
    const batch = pending.slice(index, index + ANILIST_BATCH_SIZE)
    const results = await fetchAniListBatch(batch)
    if (results === null) break

    const expiresAt = Date.now() + META_CACHE_MS
    for (const { malId, meta } of results) {
      metaById.set(malId, meta)
      metaCache.set(malId, { meta, expiresAt })
    }
  }

  return metaById
}

function toRecapAnime(entry: MalListEntry, metaById: Map<number, AnimeMeta>): RecapAnime | null {
  const malId = toWholeNumber(entry.anime_id)
  const name = asString(entry.anime_title_eng) || asString(entry.anime_title)
  if (malId === 0 || !name) return null

  const meta = metaById.get(malId)
  const statusCode = Number(entry.status)
  const status = MAL_STATUS_NAMES[statusCode] ?? 'unknown'
  const watched = statusCode === 1 || statusCode === 2
  const episodesWatched = toWholeNumber(entry.num_watched_episodes)
  const totalEpisodes = Math.max(toWholeNumber(entry.anime_num_episodes), meta?.episodes ?? 0, episodesWatched)
  const duration = meta?.durationMinutes ?? null
  const episodeMinutesKnown = duration !== null
  const episodeMinutes = duration ?? ANIME_DEFAULT_EPISODE_MINUTES
  const released = parseListDate(entry.anime_start_date_string) ?? parseReleaseDate(meta)
  const watchedOn = parseListDate(entry.finish_date_string) ?? parseEpochSeconds(entry.updated_at)

  const malGenres = Array.isArray(entry.genres)
    ? entry.genres
        .map((genre) => asString((genre as { name?: unknown } | null)?.name))
        .filter(Boolean)
    : []
  const genres = [...new Set(malGenres.length > 0 ? malGenres : meta?.genres ?? [])]

  const score = Number(entry.score)
  const userScore = Number.isFinite(score) ? Math.round(Math.min(Math.max(score, 0), 10) * 10) / 10 : 0

  return {
    id: `anime-mal-${malId}`,
    malId,
    name,
    studio: meta?.studio ?? 'Unknown studio',
    releaseDate: released?.iso ?? null,
    releaseYear: released?.year ?? null,
    totalEpisodes,
    episodesWatched,
    episodeMinutes,
    episodeMinutesKnown,
    watchMinutes: episodesWatched * episodeMinutes,
    watched,
    imageUrl: asString(entry.anime_image_path) || meta?.imageUrl || '',
    watchDate: watchedOn?.iso ?? null,
    watchYear: watchedOn?.year ?? null,
    watchMonthIndex: watchedOn?.monthIndex ?? null,
    userScore,
    genres,
    status,
  }
}

function isInRecapYear(entry: MalListEntry) {
  const statusCode = Number(entry.status)
  if (statusCode !== 1 && statusCode !== 2) return false
  if (toWholeNumber(entry.num_watched_episodes) === 0) return false
  const watchedOn = parseListDate(entry.finish_date_string) ?? parseEpochSeconds(entry.updated_at)
  return watchedOn === null || watchedOn.year === RECAP_YEAR
}

export async function loadRecapAnimeList(input: string): Promise<{ username: string; items: RecapAnime[] }> {
  const username = parseMyAnimeListUsername(input)
  if (!username) {
    throw new MyAnimeListError('Enter a MyAnimeList username or list link, like myanimelist.net/animelist/Beastxen.')
  }

  let entries: MalListEntry[]
  try {
    entries = await loadMalEntries(username)
  } catch (error) {
    if (error instanceof MyAnimeListError) throw error
    throw new MyAnimeListError('MyAnimeList could not be reached. Please try again.')
  }

  const malIds = entries
    .filter((entry) => isInRecapYear(entry))
    .map((entry) => toWholeNumber(entry.anime_id))
    .filter((id) => id > 0)
  const metaById = await loadAniListMeta(malIds)

  const items: RecapAnime[] = []
  const seen = new Set<string>()
  for (const entry of entries) {
    const anime = toRecapAnime(entry, metaById)
    if (!anime || seen.has(anime.id)) continue
    seen.add(anime.id)
    items.push(anime)
  }

  if (items.length === 0) {
    throw new MyAnimeListError(`No anime were found on ${username}'s MyAnimeList.`)
  }

  return { username, items }
}
