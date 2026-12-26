# Song Guesser

A bright, high-legibility living-room party game where everyone sings the song on screen while one blindfolded guesser uses a wireless mouse, keyboard, or presenter clicker to score hits and skip tracks.

**Live app:** https://songguesser.patrickkao.net

## Features

- **Blind-friendly controls with instant audio confirmation**
  - **Wireless Mouse:** Left-click = **Got It (+1)** (bright rising chime), Right-click = **Skip** (distinct low descending tone), Middle-click = **Undo**.
  - **Keyboard / Presenter Clicker:** `Space` / `Enter` / `→` / `PageDown` = Got It; `Backspace` / `←` / `PageUp` = Skip; `Z` = Undo; `Esc` / `P` = Pause & hide card.
  - **Blind Mouse Safe-Lock:** When enabled, clicks anywhere on screen map directly to Got It / Skip so a blindfolded player can't accidentally click Pause or UI chrome. Includes a 280ms anti-double-click guard and a hold-to-pause / `Esc` escape hatch.
  - **Pre-round Soundcheck & Privacy Pause:** Test mouse chimes on the Lobby or Ready screen before dealing cards, and pause anytime to hide the active song behind a privacy curtain.
- **Song Sources**
  - **8 Curated Party Packs (800 unique songs — 100 per pack):** 2000s Pop & Throwbacks, 2010s Bangers, Karaoke Hall of Fame, 90s Nostalgia, Disney & Broadway, Hip-Hop & R&B Essentials, Classic Rock & Legends, and 2020s Pop & Viral Hits — mixable into custom decks, with optional **Singer Melody Hints**.
  - **Unlimited Public Spotify Playlist / Album Import:** Paste any public Spotify playlist or album URL (no Spotify API credentials or login required; paginated at 500 tracks/page via a Cloudflare Pages Function at `/api/spotify-playlist`).
  - **Custom Song Lists:** Paste `Song - Artist` lines or upload `.txt`/`.csv` files, saved in `localStorage`.
- **Quick Play & Players / Teams**
  - Customizable round timers (`1:00`, `1:30`, `2:00`, `3:00`), optional rotating scoreboard for **up to 10 players or teams**, and an editable end-of-round song recap to fix misclicks or award buzzer-beaters.

## Tech Stack

- **Frontend:** Vite, React 19, TypeScript, Vanilla CSS, self-hosted `@fontsource-variable` fonts, Web Audio API chime synthesizer
- **Hosting & Edge API:** Cloudflare Pages + Cloudflare Pages Functions (`functions/api/spotify-playlist.ts`)

## Local Development

```bash
npm install
npm run dev
```

## Build & Deploy

```bash
npm run typecheck
npm run build
npm run cf:deploy
```
