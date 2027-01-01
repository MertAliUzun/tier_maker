import { NextRequest, NextResponse } from "next/server";

type IgdbNamed = { name?: string | null } | null;

type IgdbGame = {
  id: number;
  name: string;
  total_rating_count: number | null;
  cover?: { image_id?: string } | null;
  summary?: string | null;
  first_release_date?: number | null;
  platforms?: IgdbNamed[] | null;
  genres?: IgdbNamed[] | null;
  franchises?: IgdbNamed[] | null;
  involved_companies?:
    | {
        company?: { name?: string | null } | null;
        developer?: boolean | null;
        publisher?: boolean | null;
      }[]
    | null;
};

type TwitchTokenResponse = {
  access_token?: string;
  expires_in?: number;
};

let cachedToken: { value: string; expiresAt: number } | null = null;
let pendingTokenRequest: Promise<string> | null = null;

async function getIgdbAccessToken(clientId: string, clientSecret: string) {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value;
  }

  if (!pendingTokenRequest) {
    pendingTokenRequest = (async () => {
      const tokenResponse = await fetch("https://id.twitch.tv/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: "client_credentials",
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });

      if (!tokenResponse.ok) {
        throw new Error("IGDB authentication failed.");
      }

      const tokenData = (await tokenResponse.json()) as TwitchTokenResponse;
      if (!tokenData.access_token || !tokenData.expires_in) {
        throw new Error("IGDB authentication returned an invalid token.");
      }

      cachedToken = {
        value: tokenData.access_token,
        expiresAt: Date.now() + Math.max(tokenData.expires_in - 60, 0) * 1000,
      };
      return tokenData.access_token;
    })();
  }

  try {
    return await pendingTokenRequest;
  } finally {
    pendingTokenRequest = null;
  }
}

function collectNames(entries: IgdbNamed[] | null | undefined) {
  const names = (entries ?? [])
    .map((entry) => entry?.name?.trim())
    .filter((name): name is string => Boolean(name));
  return Array.from(new Set(names));
}

function formatReleaseDate(timestamp: number | null | undefined) {
  if (!timestamp) return "";
  const date = new Date(timestamp * 1000);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function toDetailedItem(game: IgdbGame) {
  const imageUrl = game.cover?.image_id
    ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${game.cover.image_id}.jpg`
    : "";
  const companies = game.involved_companies ?? [];

  return {
    id: `igdb-${game.id}`,
    igdb_id: game.id,
    label: game.name,
    name: game.name,
    image: imageUrl || undefined,
    image_url_medium: imageUrl,
    release_date: formatReleaseDate(game.first_release_date),
    description: (game.summary ?? "").trim().slice(0, 4000),
    platforms: collectNames(game.platforms),
    genres: collectNames(game.genres),
    franchises: collectNames(game.franchises),
    developers: Array.from(
      new Set(
        companies
          .filter((entry) => entry.developer)
          .map((entry) => entry.company?.name?.trim())
          .filter((name): name is string => Boolean(name)),
      ),
    ),
    publishers: Array.from(
      new Set(
        companies
          .filter((entry) => entry.publisher)
          .map((entry) => entry.company?.name?.trim())
          .filter((name): name is string => Boolean(name)),
      ),
    ),
  };
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as unknown;
  if (!body || typeof body !== "object" || !("gameName" in body) || typeof body.gameName !== "string") {
    return NextResponse.json({ message: "Enter a game title to search." }, { status: 400 });
  }

  const gameName = body.gameName.trim();
  if (gameName.length < 2 || gameName.length > 100 || /[\u0000-\u001f\u007f]/.test(gameName)) {
    return NextResponse.json({ message: "Enter a game title between 2 and 100 characters." }, { status: 400 });
  }

  const mode = "mode" in body && body.mode === "collection" ? "collection" : "search";

  const clientId = process.env.IGDB_CLIENT_ID;
  const clientSecret = process.env.IGDB_API_KEY;
  if (!clientId || !clientSecret) {
    return NextResponse.json({ message: "IGDB game search is not configured." }, { status: 503 });
  }

  try {
    const accessToken = await getIgdbAccessToken(clientId, clientSecret);
    const escapedGameName = gameName.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
    const fields =
      mode === "collection"
        ? "name,summary,first_release_date,cover.image_id,platforms.name,genres.name,franchises.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,total_rating_count"
        : "name,cover.image_id,total_rating_count";
    const igdbQuery = `fields ${fields}; where total_rating_count != null & name ~ *"${escapedGameName}"*; limit 50;`;
    const igdbResponse = await fetch("https://api.igdb.com/v4/games", {
      method: "POST",
      headers: {
        "Client-ID": clientId,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "text/plain",
      },
      body: igdbQuery,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!igdbResponse.ok) {
      return NextResponse.json({ message: "IGDB could not complete the game search." }, { status: 502 });
    }

    const games = (await igdbResponse.json()) as IgdbGame[];
    const sortByRatingCount = (first: IgdbGame, second: IgdbGame) =>
      (second.total_rating_count ?? 0) - (first.total_rating_count ?? 0);
    const rankedGames = games
      .filter((game) => game.total_rating_count != null)
      .sort(sortByRatingCount);

    if (mode === "collection") {
      return NextResponse.json({ items: rankedGames.slice(0, 30).map(toDetailedItem) });
    }

    const items = rankedGames.slice(0, 50).map((game) => ({
      id: `igdb-${game.id}`,
      label: game.name,
      ...(game.cover?.image_id
        ? { image: `https://images.igdb.com/igdb/image/upload/t_cover_big/${game.cover.image_id}.jpg` }
        : {}),
      tierId: null,
    }));

    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ message: "IGDB game search is temporarily unavailable." }, { status: 502 });
  }
}
