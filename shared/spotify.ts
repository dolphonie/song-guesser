export interface ImportedSpotifyTrack {
  id: string;
  title: string;
  artist: string;
  spotifyUri?: string;
}

export interface ImportedSpotifyPlaylist {
  id: string;
  kind: "playlist" | "album";
  name: string;
  subtitle: string;
  coverUrl?: string;
  tracks: ImportedSpotifyTrack[];
  truncated: boolean;
}

export interface ParsedSpotifyRef {
  kind: "playlist" | "album";
  id: string;
}

const SHORT_LINK_HOSTS = new Set(["spotify.link", "spoti.fi", "spotify.app.link"]);
const SPOTIFY_ID_RE = /^[A-Za-z0-9]{22}$/;

export function parseSpotifyReference(input: string): ParsedSpotifyRef | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const uriMatch = trimmed.match(/^spotify:(?:user:[^:]+:)?(playlist|album):([A-Za-z0-9]{22})$/i);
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
      const kindIndex = segments.findIndex((seg) => seg === "playlist" || seg === "album");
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

export async function fetchSpotifyEmbedPlaylist(rawInput: string): Promise<ImportedSpotifyPlaylist> {
  let ref = parseSpotifyReference(rawInput);

  if (!ref && isSpotifyShortLink(rawInput)) {
    const normalized = /^https?:\/\//i.test(rawInput.trim())
      ? rawInput.trim()
      : `https://${rawInput.trim()}`;
    const redirectResp = await fetch(normalized, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SongGuesser/2.0)",
      },
    });
    ref = parseSpotifyReference(redirectResp.url);
  }

  if (!ref) {
    throw new Error(
      "Please paste a valid public Spotify playlist or album URL (e.g. https://open.spotify.com/playlist/...)."
    );
  }

  const embedUrl = `https://open.spotify.com/embed/${ref.kind}/${ref.id}`;
  const response = await fetch(embedUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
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
    throw new Error(`Spotify returned HTTP ${response.status}. Please try again in a moment.`);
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

  if (!entity || !Array.isArray(entity.trackList)) {
    throw new Error(
      "No track list found on that Spotify page. Private or empty playlists cannot be imported."
    );
  }

  const name = cleanText(entity.name ?? entity.title) || "Spotify Playlist";
  const subtitle = cleanText(entity.subtitle) || "Spotify";

  const coverArt = entity.coverArt as { sources?: Array<{ url?: string }> } | undefined;
  const coverUrl =
    coverArt?.sources?.find((src) => typeof src?.url === "string" && src.url.length > 0)?.url;

  const seen = new Set<string>();
  const tracks: ImportedSpotifyTrack[] = [];

  for (const rawTrack of entity.trackList as Array<Record<string, unknown>>) {
    const title = cleanText(rawTrack.title);
    const artist = cleanText(rawTrack.subtitle) || subtitle;
    if (!title) continue;

    const dedupeKey = `${title.toLowerCase()}::${artist.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const uri = typeof rawTrack.uri === "string" ? rawTrack.uri : undefined;
    tracks.push({
      id: uri ?? `sp-${ref.id}-${tracks.length}`,
      title,
      artist,
      spotifyUri: uri,
    });
  }

  if (tracks.length === 0) {
    throw new Error("That Spotify playlist didn't contain any playable tracks.");
  }

  return {
    id: ref.id,
    kind: ref.kind,
    name,
    subtitle,
    coverUrl,
    tracks,
    truncated: tracks.length >= 100,
  };
}
