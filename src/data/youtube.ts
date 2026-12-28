// Build-time YouTube data, fetched from the channels' public feeds (no API key needed) on
// every build, so the grid only changes when the site is rebuilt; the deploy workflow also
// rebuilds daily for that reason.
//
// The grid shows the main channel (its title, avatar and Subscribe link) plus the uploads of
// any extra channels, merged newest first. Only the extra channels' videos are used.
//
// The feed often answers 503 at random. Every successful fetch is saved under .cache/
// (git-ignored; carried between GitHub Actions runs by actions/cache), and a failed fetch falls
// back to that saved copy. If there is no saved copy either (the first run, or after GitHub
// evicts the cache), the snapshot committed in src/data/youtube-seed/<channelId>.xml is used.
// When you add a channel, save its feed there too.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export const youtubeChannelId = 'UCKL1gNFEkyDhfigrUIwmHVQ';
export const youtubeChannelUrl = `https://www.youtube.com/channel/${youtubeChannelId}`;
/** Channels whose videos are added to the grid; nothing else from them is shown. */
const extraChannelIds = ['UCH_gr2qSRQRG6vJB2Wxebrw'];
/** Used when the feed has no title or can't be fetched. */
const fallbackTitle = 'Bryan Han';

export interface Video {
  id: string;
  title: string;
  published: Date;
  views: number | null;
  thumb: string;
}

export interface Channel {
  title: string;
  videos: Video[];
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1].trim()) : '';
};

const feedUrl = (channelId: string) => `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;

// The main channel keeps its original file name so existing saved copies still apply.
const cacheFile = (channelId: string) =>
  join(process.cwd(), '.cache', channelId === youtubeChannelId ? 'youtube-feed.xml' : `youtube-feed-${channelId}.xml`);
const ci = Boolean(process.env.CI);
// `npm run dev` makes one quick attempt: the page renders top to bottom and the dock comes
// after the YouTube window, so a slow fetch would hold up the dock.
const dev = import.meta.env.DEV;

async function readCache(channelId: string): Promise<string | null> {
  try {
    return await readFile(cacheFile(channelId), 'utf8');
  } catch {
    return null;
  }
}

async function readSeed(channelId: string): Promise<string | null> {
  try {
    return await readFile(join(process.cwd(), 'src', 'data', 'youtube-seed', `${channelId}.xml`), 'utf8');
  } catch {
    return null;
  }
}

async function writeCache(channelId: string, xml: string) {
  try {
    const file = cacheFile(channelId);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, xml);
  } catch (err) {
    console.warn(`[youtube] could not save feed cache: ${err}`);
  }
}

async function fetchFeed(channelId: string, attempts: number): Promise<string> {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(feedUrl(channelId), { signal: AbortSignal.timeout(dev ? 3000 : 10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      if (!xml.includes('<feed')) throw new Error('response is not a feed');
      return xml;
    } catch (err) {
      if (i >= attempts) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (i - 1)));
    }
  }
}

/** The feed: fresh if YouTube answers, else the last saved copy, else null. */
async function getFeed(channelId: string): Promise<string | null> {
  const saved = await readCache(channelId);
  // With a saved copy to fall back on, local builds don't need to wait out many retries.
  const attempts = dev ? 1 : ci || !saved ? 6 : 2;
  try {
    const xml = await fetchFeed(channelId, attempts);
    await writeCache(channelId, xml);
    return xml;
  } catch (err) {
    if (saved) {
      console.warn(`[youtube] feed fetch failed for ${channelId} (${err}); using saved copy`);
      return saved;
    }
    const seed = await readSeed(channelId);
    if (seed) {
      console.warn(`[youtube] feed fetch failed for ${channelId} (${err}); using committed snapshot`);
      return seed;
    }
    // On CI with nothing saved, fail the build so the last good deploy stays live instead
    // of publishing an empty grid. Locally, fall back to an empty grid.
    if (ci) throw new Error(`[youtube] could not fetch feed for ${channelId} and no saved copy: ${err}`);
    console.warn(`[youtube] could not fetch feed for ${channelId}: ${err}`);
    return null;
  }
}

function parseFeed(xml: string): Channel {
  const feedHead = xml.split('<entry>')[0];
  const videos = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const id = tag(e, 'yt:videoId');
    const views = e.match(/<media:statistics views="(\d+)"/);
    return {
      id,
      title: tag(e, 'title'),
      published: new Date(tag(e, 'published')),
      views: views ? Number(views[1]) : null,
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    };
  });
  return { title: tag(feedHead, 'title') || fallbackTitle, videos };
}

/** The merged channel, and whether every channel's feed loaded. */
async function loadChannel(): Promise<{ channel: Channel; complete: boolean }> {
  const feeds = await Promise.all([youtubeChannelId, ...extraChannelIds].map(getFeed));
  const [main, ...extras] = feeds.map((xml) => (xml ? parseFeed(xml) : { title: fallbackTitle, videos: [] }));
  const seen = new Set<string>();
  const videos = [main, ...extras]
    .flatMap((c) => c.videos)
    .filter((v) => !seen.has(v.id) && seen.add(v.id))
    .sort((a, b) => b.published.getTime() - a.published.getTime());
  return { channel: { title: main.title, videos }, complete: feeds.every((xml) => xml !== null) };
}

let cached: Promise<Channel> | undefined;
// Dev only: a result is kept on globalThis so editing files doesn't refetch, but only once
// every channel's feed has loaded; until then each page load tries again.
const devStore = globalThis as { __ytChannelComplete?: Promise<Channel> };

/** The ~15 most recent uploads of each channel, merged newest first, loaded once per build. */
export function fetchChannel(): Promise<Channel> {
  if (!dev) return (cached ??= loadChannel().then((r) => r.channel));
  if (devStore.__ytChannelComplete) return devStore.__ytChannelComplete;
  const p = loadChannel();
  const channel = p.then((r) => r.channel);
  p.then((r) => {
    if (r.complete) devStore.__ytChannelComplete = channel;
  });
  return channel;
}
