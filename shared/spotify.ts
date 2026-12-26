export interface ImportedSpotifyTrack {
  id: string;
  title: string;
  artist: string;
  year?: number;
  spotifyUri?: string;
}

export interface ImportedSpotifyPlaylistChunk {
  id: string;
  kind: "playlist" | "album";
  name: string;
  subtitle: string;
  coverUrl?: string;
  tracks: ImportedSpotifyTrack[];
  totalCount: number;
  offset: number;
  nextOffset: number | null;
  truncated: boolean;
  sessionToken?: string;
}

export interface ParsedSpotifyRef {
  kind: "playlist" | "album";
  id: string;
}

const SHORT_LINK_HOSTS = new Set(["spotify.link", "spoti.fi", "spotify.app.link"]);
const SPOTIFY_ID_RE = /^[A-Za-z0-9]{22}$/;
const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PATHFINDER_URL = "https://api-partner.spotify.com/pathfinder/v2/query";
const PAGE_LIMIT = 500;
const MAX_PAGES_PER_REQUEST = 3; // Up to 1,500 tracks per Worker invocation; client loops for unlimited size

// Current live Spotify Web Player persisted query hash for fetchPlaylistContents.
// Automatically refreshed from Spotify's web-player bundle if Spotify rotates it.
let cachedPlaylistHash =
  "5c94045b048151be305a86df3e5c339309cbe07082e2f7975dbf14b055b06e6b";

export function parseSpotifyReference(input: string): ParsedSpotifyRef | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const uriMatch = trimmed.match(
    /^spotify:(?:user:[^:]+:)?(playlist|album):([A-Za-z0-9]{22})$/i
  );
  if (uriMatch) {
    return {
      kind: uriMatch[1].toLowerCase() as "playlist" | "album",
      id: uriMatch[2],
    };
  }

  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    if (url.hostname === "open.spotify.com" || url.hostname === "play.spotify.com") {
      const segments = url.pathname.split("/").filter(Boolean);
      const kindIndex = segments.findIndex(
        (seg) => seg === "playlist" || seg === "album"
      );
      if (kindIndex !== -1 && segments[kindIndex + 1]) {
        const candidateId = segments[kindIndex + 1];
        if (SPOTIFY_ID_RE.test(candidateId)) {
          return {
            kind: segments[kindIndex] as "playlist" | "album",
            id: candidateId,
          };
        }
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function isSpotifyShortLink(input: string): boolean {
  try {
    const trimmed = input.trim();
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    return SHORT_LINK_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function parseYear(isoDate: unknown): number | undefined {
  if (typeof isoDate !== "string") return undefined;
  const match = isoDate.match(/^(\d{4})/);
  if (!match) return undefined;
  const yr = Number(match[1]);
  return yr >= 1900 && yr <= 2100 ? yr : undefined;
}

interface EmbedMetadata {
  name: string;
  subtitle: string;
  coverUrl?: string;
  accessToken?: string;
  fallbackTracks: ImportedSpotifyTrack[];
}

async function fetchEmbedPage(ref: ParsedSpotifyRef): Promise<EmbedMetadata> {
  const embedUrl = `https://open.spotify.com/embed/${ref.kind}/${ref.id}`;
  const response = await fetch(embedUrl, {
    headers: {
      "User-Agent": BROWSER_UA,
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.9",
    },
  });

  if (response.status === 404) {
    throw new Error(
      "Spotify couldn't find that playlist. Make sure it's set to Public and the link is complete."
    );
  }

  if (!response.ok) {
    throw new Error(
      `Spotify returned HTTP ${response.status}. Please try again in a moment.`
    );
  }

  const html = await response.text();
  const nextDataMatch = html.match(
    /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i
  );

  if (!nextDataMatch?.[1]) {
    throw new Error(
      "Could not read tracks from that Spotify link. Double-check that the playlist is public."
    );
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(nextDataMatch[1]) as Record<string, unknown>;
  } catch {
    throw new Error("Unexpected response format from Spotify embed page.");
  }

  const props = parsed.props as Record<string, unknown> | undefined;
  const pageProps = props?.pageProps as Record<string, unknown> | undefined;
  const state = pageProps?.state as Record<string, unknown> | undefined;
  const data = state?.data as Record<string, unknown> | undefined;
  const entity = data?.entity as Record<string, unknown> | undefined;
  const settings = state?.settings as Record<string, unknown> | undefined;
  const session = settings?.session as Record<string, unknown> | undefined;

  if (!entity || !Array.isArray(entity.trackList)) {
    throw new Error(
      "No track list found on that Spotify page. Private or empty playlists cannot be imported."
    );
  }

  const name = cleanText(entity.name ?? entity.title) || "Spotify Playlist";
  const subtitle = cleanText(entity.subtitle) || "Spotify";
  const accessToken =
    typeof session?.accessToken === "string" && session.accessToken.length > 0
      ? session.accessToken
      : undefined;

  const coverArt = entity.coverArt as
    | { sources?: Array<{ url?: string }> }
    | undefined;
  const coverUrl = coverArt?.sources?.find(
    (src) => typeof src?.url === "string" && src.url.length > 0
  )?.url;

  const fallbackTracks: ImportedSpotifyTrack[] = [];
  for (const rawTrack of entity.trackList as Array<Record<string, unknown>>) {
    const title = cleanText(rawTrack.title);
    const artist = cleanText(rawTrack.subtitle) || subtitle;
    if (!title) continue;
    const uri = typeof rawTrack.uri === "string" ? rawTrack.uri : undefined;
    fallbackTracks.push({
      id: uri ?? `sp-${ref.id}-${fallbackTracks.length}`,
      title,
      artist,
      spotifyUri: uri,
    });
  }

  return { name, subtitle, coverUrl, accessToken, fallbackTracks };
}

async function refreshPlaylistHash(playlistId: string): Promise<string | null> {
  try {
    const pageResp = await fetch(`https://open.spotify.com/playlist/${playlistId}`, {
      headers: { "User-Agent": BROWSER_UA, "Accept-Language": "en-US,en;q=0.9" },
    });
    if (!pageResp.ok) return null;
    const html = await pageResp.text();
    const bundleMatch = html.match(
      /src="(https:\/\/open\.spotifycdn\.com\/cdn\/build\/web-player\/web-player\.[^"]+\.js)"/
    );
    if (!bundleMatch?.[1]) return null;

    const jsResp = await fetch(bundleMatch[1], {
      headers: { "User-Agent": BROWSER_UA },
    });
    if (!jsResp.ok) return null;
    const js = await jsResp.text();
    const hashMatch = js.match(
      /"fetchPlaylistContents","query","([0-9a-f]{64})"/
    );
    if (hashMatch?.[1]) {
      cachedPlaylistHash = hashMatch[1];
      return cachedPlaylistHash;
    }
  } catch {
    return null;
  }
  return null;
}

interface PathfinderPageResult {
  tracks: ImportedSpotifyTrack[];
  totalCount: number;
  rawItemCount: number;
}

async function queryPathfinderPlaylistPage(
  playlistId: string,
  accessToken: string,
  offset: number,
  limit: number,
  allowHashRefresh = true
): Promise<PathfinderPageResult> {
  const payload = JSON.stringify({
    variables: {
      uri: `spotify:playlist:${playlistId}`,
      offset,
      limit,
      enableWatchFeedEntrypoint: false,
    },
    operationName: "fetchPlaylistContents",
    extensions: {
      persistedQuery: {
        version: 1,
        sha256Hash: cachedPlaylistHash,
      },
    },
  });

  const resp = await fetch(PATHFINDER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: "https://open.spotify.com",
      Referer: "https://open.spotify.com/",
      "app-platform": "WebPlayer",
      "User-Agent": BROWSER_UA,
    },
    body: payload,
  });

  if (!resp.ok) {
    throw new Error(`PATHFINDER_HTTP_${resp.status}`);
  }

  const json = (await resp.json()) as {
    errors?: Array<{ message?: string }>;
    data?: {
      playlistV2?: {
        content?: {
          totalCount?: number;
          items?: Array<{
            itemV2?: {
              data?: {
                __typename?: string;
                uri?: string;
                name?: string;
                artistName?: string;
                artists?: {
                  items?: Array<{ profile?: { name?: string } }>;
                };
                albumOfTrack?: {
                  date?: { isoString?: string };
                };
              };
            };
          }>;
        };
      };
    };
  };

  const hasHashError = json.errors?.some((e) =>
    /PersistedQueryNotFound/i.test(e.message ?? "")
  );
  if (hasHashError && allowHashRefresh) {
    const updatedHash = await refreshPlaylistHash(playlistId);
    if (updatedHash) {
      return queryPathfinderPlaylistPage(playlistId, accessToken, offset, limit, false);
    }
  }

  const content = json.data?.playlistV2?.content;
  if (!content || !Array.isArray(content.items)) {
    throw new Error("PATHFINDER_EMPTY");
  }

  const totalCount =
    typeof content.totalCount === "number" ? content.totalCount : content.items.length;
  const tracks: ImportedSpotifyTrack[] = [];

  for (let i = 0; i < content.items.length; i++) {
    const data = content.items[i]?.itemV2?.data;
    if (!data) continue;
    if (data.__typename === "Episode" || data.__typename === "RestrictedContent") {
      continue;
    }

    const title = cleanText(data.name);
    if (!title) continue;

    let artist = "";
    if (Array.isArray(data.artists?.items) && data.artists.items.length > 0) {
      artist = data.artists.items
        .map((a) => cleanText(a.profile?.name))
        .filter(Boolean)
        .join(", ");
    } else if (data.artistName) {
      artist = cleanText(data.artistName);
    }
    if (!artist) artist = "Unknown Artist";

    const uri = typeof data.uri === "string" ? data.uri : undefined;
    const year = parseYear(data.albumOfTrack?.date?.isoString);

    tracks.push({
      id: uri ?? `sp-${playlistId}-${offset + i}`,
      title,
      artist,
      year,
      spotifyUri: uri,
    });
  }

  return {
    tracks,
    totalCount,
    rawItemCount: content.items.length,
  };
}

export async function fetchSpotifyPlaylistChunk(
  rawInput: string,
  options: { offset?: number; sessionToken?: string } = {}
): Promise<ImportedSpotifyPlaylistChunk> {
  const requestedOffset = Math.max(0, Math.floor(options.offset ?? 0));
  let ref = parseSpotifyReference(rawInput);

  if (!ref && isSpotifyShortLink(rawInput)) {
    const normalized = /^https?:\/\//i.test(rawInput.trim())
      ? rawInput.trim()
      : `https://${rawInput.trim()}`;
    const redirectResp = await fetch(normalized, {
      method: "GET",
      redirect: "follow",
      headers: { "User-Agent": BROWSER_UA },
    });
    ref = parseSpotifyReference(redirectResp.url);
  }

  if (!ref) {
    throw new Error(
      "Please paste a valid public Spotify playlist or album URL (e.g. https://open.spotify.com/playlist/...)."
    );
  }

  // Albums rarely exceed 100 tracks and embed includes full metadata directly
  if (ref.kind === "album") {
    const embed = await fetchEmbedPage(ref);
    if (embed.fallbackTracks.length === 0) {
      throw new Error("That Spotify album didn't contain any playable tracks.");
    }
    return {
      id: ref.id,
      kind: "album",
      name: embed.name,
      subtitle: embed.subtitle,
      coverUrl: embed.coverUrl,
      tracks: embed.fallbackTracks,
      totalCount: embed.fallbackTracks.length,
      offset: 0,
      nextOffset: null,
      truncated: false,
    };
  }

  let embedMeta: EmbedMetadata | null = null;
  let token = options.sessionToken?.trim() || undefined;

  if (requestedOffset === 0 || !token) {
    embedMeta = await fetchEmbedPage(ref);
    token = embedMeta.accessToken;
  }

  // Use Spotify Pathfinder GraphQL pagination (500 tracks/page, up to 1,500 tracks/chunk)
  if (token) {
    try {
      const collected: ImportedSpotifyTrack[] = [];
      let cursor = requestedOffset;
      let totalCount = 0;

      for (let page = 0; page < MAX_PAGES_PER_REQUEST; page++) {
        let pageResult: PathfinderPageResult;
        try {
          pageResult = await queryPathfinderPlaylistPage(
            ref.id,
            token,
            cursor,
            PAGE_LIMIT
          );
        } catch (err) {
          // If a reused session token expired mid-import, refresh once from embed
          if (
            err instanceof Error &&
            err.message === "PATHFINDER_HTTP_401" &&
            !embedMeta
          ) {
            embedMeta = await fetchEmbedPage(ref);
            if (!embedMeta.accessToken) throw err;
            token = embedMeta.accessToken;
            pageResult = await queryPathfinderPlaylistPage(
              ref.id,
              token,
              cursor,
              PAGE_LIMIT
            );
          } else {
            throw err;
          }
        }

        totalCount = pageResult.totalCount;
        collected.push(...pageResult.tracks);
        cursor += pageResult.rawItemCount;

        if (pageResult.rawItemCount < PAGE_LIMIT || cursor >= totalCount) {
          break;
        }
      }

      const nextOffset = cursor < totalCount ? cursor : null;

      if (collected.length > 0 || requestedOffset > 0) {
        return {
          id: ref.id,
          kind: "playlist",
          name: embedMeta?.name ?? "Spotify Playlist",
          subtitle: embedMeta?.subtitle ?? "Spotify",
          coverUrl: embedMeta?.coverUrl,
          tracks: collected,
          totalCount,
          offset: requestedOffset,
          nextOffset,
          truncated: false,
          sessionToken: nextOffset !== null ? token : undefined,
        };
      }
    } catch {
      // Fall through to embed fallback if offset === 0
      if (requestedOffset > 0) {
        throw new Error(
          "Could not load the remaining tracks from Spotify. Please try importing again."
        );
      }
    }
  }

  // Graceful fallback to embed's first 100 tracks if Pathfinder is unavailable
  const fallback = embedMeta ?? (await fetchEmbedPage(ref));
  if (fallback.fallbackTracks.length === 0) {
    throw new Error("That Spotify playlist didn't contain any playable tracks.");
  }

  return {
    id: ref.id,
    kind: "playlist",
    name: fallback.name,
    subtitle: fallback.subtitle,
    coverUrl: fallback.coverUrl,
    tracks: fallback.fallbackTracks,
    totalCount: fallback.fallbackTracks.length,
    offset: 0,
    nextOffset: null,
    truncated: fallback.fallbackTracks.length >= 100,
  };
}
