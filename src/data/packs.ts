import type { SongPack } from "../types/game";
import { PACK_2000S } from "./packs/pack2000s";
import { PACK_2010S } from "./packs/pack2010s";
import { PACK_2020S } from "./packs/pack2020s";
import { PACK_90S } from "./packs/pack90s";
import { PACK_DISNEY } from "./packs/packDisney";
import { PACK_HIPHOP } from "./packs/packHipHop";
import { PACK_KARAOKE } from "./packs/packKaraoke";
import { PACK_ROCK } from "./packs/packRock";

/**
 * 8 curated, ultra-singable party song decks (100 songs each = 800 unique songs).
 * Each track includes a brief optional cue to help singers recall the melody
 * immediately without having to look it up mid-round.
 */
export const CURATED_PACKS: SongPack[] = [
  PACK_2000S,
  PACK_2010S,
  PACK_KARAOKE,
  PACK_90S,
  PACK_DISNEY,
  PACK_HIPHOP,
  PACK_ROCK,
  PACK_2020S,
];

export const EXAMPLE_SPOTIFY_PLAYLISTS = [
  {
    label: "All Out 2000s (150)",
    url: "https://open.spotify.com/playlist/37i9dQZF1DX4o1oenSJRJd",
  },
  {
    label: "All Out 90s (150)",
    url: "https://open.spotify.com/playlist/37i9dQZF1DXbTxeAdrVG2l",
  },
  {
    label: "Today's Top Hits",
    url: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
  },
];
