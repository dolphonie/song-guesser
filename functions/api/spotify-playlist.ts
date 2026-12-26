import { fetchSpotifyPlaylistChunk } from "../../shared/spotify";

interface Env {}

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

export const onRequestGet: PagesFunction<Env> = async ({ request }) => {
  const url = new URL(request.url);
  const playlistUrl = url.searchParams.get("url") ?? "";
  const offsetParam = url.searchParams.get("offset");
  const offset = offsetParam ? Number.parseInt(offsetParam, 10) : 0;
  const sessionToken = request.headers.get("X-Spotify-Session") ?? undefined;

  if (!playlistUrl.trim()) {
    return new Response(
      JSON.stringify({ error: "Missing required query parameter: url" }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  if (Number.isNaN(offset) || offset < 0) {
    return new Response(
      JSON.stringify({ error: "Invalid offset parameter" }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  try {
    const chunk = await fetchSpotifyPlaylistChunk(playlistUrl, {
      offset,
      sessionToken,
    });
    return new Response(JSON.stringify(chunk), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control":
          chunk.nextOffset === null && offset === 0
            ? "public, max-age=300"
            : "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to import Spotify playlist.";
    return new Response(JSON.stringify({ error: message }), {
      status: 422,
      headers: JSON_HEADERS,
    });
  }
};
