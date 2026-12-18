import { NextRequest, NextResponse } from "next/server";

type IgdbGame = {
  id: number;
  name: string;
  total_rating_count: number | null;
  cover?: { image_id?: string } | null;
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

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as unknown;
  if (!body || typeof body !== "object" || !("gameName" in body) || typeof body.gameName !== "string") {
    return NextResponse.json({ message: "Enter a game title to search." }, { status: 400 });
  }

  const gameName = body.gameName.trim();
  if (gameName.length < 2 || gameName.length > 100 || /[\u0000-\u001f\u007f]/.test(gameName)) {
    return NextResponse.json({ message: "Enter a game title between 2 and 100 characters." }, { status: 400 });
  }

  const clientId = process.env.IGDB_CLIENT_ID;
  const clientSecret = process.env.IGDB_API_KEY;
  if (!clientId || !clientSecret) {
    return NextResponse.json({ message: "IGDB game search is not configured." }, { status: 503 });
  }

  try {
    const accessToken = await getIgdbAccessToken(clientId, clientSecret);
    const escapedGameName = gameName.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
    const igdbQuery = `fields name,cover.image_id,total_rating_count; where total_rating_count != null & name ~ *"${escapedGameName}"*; limit 50;`;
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
    const items = games
      .filter((game) => game.total_rating_count != null)
      .sort(sortByRatingCount)
      .slice(0, 50)
      .map((game) => ({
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
