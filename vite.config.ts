import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { fetchSpotifyPlaylistChunk } from "./shared/spotify.ts";

function localSpotifyApiPlugin(): Plugin {
  return {
    name: "local-spotify-api",
    configureServer(server) {
      server.middlewares.use("/api/spotify-playlist", async (req, res) => {
        try {
          const url = new URL(req.url ?? "", "http://localhost");
          const playlistUrl = url.searchParams.get("url") ?? "";
          const offsetParam = url.searchParams.get("offset");
          const offset = offsetParam ? Number.parseInt(offsetParam, 10) : 0;
          const rawHeader = req.headers["x-spotify-session"];
          const sessionToken = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

          if (!playlistUrl.trim()) {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ error: "Missing required query parameter: url" }));
            return;
          }

          const chunk = await fetchSpotifyPlaylistChunk(playlistUrl, {
            offset: Number.isNaN(offset) ? 0 : offset,
            sessionToken,
          });
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify(chunk));
        } catch (err) {
          res.statusCode = 422;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(
            JSON.stringify({
              error:
                err instanceof Error
                  ? err.message
                  : "Failed to import Spotify playlist.",
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localSpotifyApiPlugin()],
});
