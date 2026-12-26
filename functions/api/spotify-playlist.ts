import { fetchSpotifyEmbedPlaylist } from "../../shared/spotify";

interface Env {}

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=300",
};

export const onRequestGet: PagesFunction<Env> = async ({ request }) => {
  const url = new URL(request.url);
  const playlistUrl = url.searchParams.get("url") ?? "";

  if (!playlistUrl.trim()) {
    return new Response(
      JSON.stringify({ error: "Missing required query parameter: url" }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  try {
    const playlist = await fetchSpotifyEmbedPlaylist(playlistUrl);
    return new Response(JSON.stringify(playlist), {
      status: 200,
      headers: JSON_HEADERS,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to import Spotify playlist.";
    return new Response(JSON.stringify({ error: message }), {
      status: 422,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
};
