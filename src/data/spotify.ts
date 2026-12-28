// Build-time details (title and cover art) for the links in spotifyEmbeds (src/data/apps.ts),
// from Spotify's public oEmbed endpoint (no API key needed).
//
// Every successful lookup is saved in .cache/spotify-oembed.json (git-ignored; carried between
// GitHub Actions runs by actions/cache), and a failed lookup falls back to that saved copy.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { spotifyEmbeds, spotifyEmbedUrl } from './apps';

export interface SpotifyItem {
  embed: string;
  /** Shown above the title, e.g. "Album". */
  kind: string;
  title: string;
  cover: string | null;
  compact: boolean;
}

interface Details {
  title: string;
  cover: string | null;
}

const kinds: Record<string, string> = {
  album: 'Album',
  playlist: 'Playlist',
  track: 'Song',
  artist: 'Artist',
  show: 'Podcast',
  episode: 'Episode',
};

const cacheFile = join(process.cwd(), '.cache', 'spotify-oembed.json');
const dev = import.meta.env.DEV;

async function readCache(): Promise<Record<string, Details>> {
  try {
    return JSON.parse(await readFile(cacheFile, 'utf8'));
  } catch {
    return {};
  }
}

async function writeCache(cache: Record<string, Details>) {
  try {
    await mkdir(dirname(cacheFile), { recursive: true });
    await writeFile(cacheFile, JSON.stringify(cache, null, 2));
  } catch (err) {
    console.warn(`[spotify] could not save oEmbed cache: ${err}`);
  }
}

async function fetchDetails(embed: string): Promise<Details> {
  // oEmbed wants the plain share URL; the embed URL minus "/embed" and the query is that.
  const shareUrl = embed.replace('/embed/', '/').split('?')[0];
  const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(shareUrl)}`, {
    signal: AbortSignal.timeout(dev ? 3000 : 10000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { title?: string; thumbnail_url?: string };
  if (!data.title) throw new Error('response has no title');
  return { title: data.title, cover: data.thumbnail_url ?? null };
}

async function load(): Promise<SpotifyItem[]> {
  const cache = await readCache();
  let changed = false;
  const items = await Promise.all(
    spotifyEmbeds.map(async ({ url, compact = false }) => {
      const embed = spotifyEmbedUrl(url);
      const kind = kinds[new URL(embed).pathname.split('/')[2]] ?? 'Spotify';
      let details = cache[embed];
      try {
        details = await fetchDetails(embed);
        cache[embed] = details;
        changed = true;
      } catch (err) {
        console.warn(`[spotify] lookup failed for ${url} (${err})${details ? '; using saved copy' : ''}`);
      }
      return { embed, kind, title: details?.title ?? kind, cover: details?.cover ?? null, compact };
    }),
  );
  if (changed) await writeCache(cache);
  return items;
}

let cached: Promise<SpotifyItem[]> | undefined;

/** One entry per link in spotifyEmbeds, looked up once per build. */
export const fetchSpotifyItems = () => (cached ??= load());
