export type AppIconName = 'about' | 'games' | 'youtube' | 'spotify' | 'resume' | 'mail' | 'github' | 'instagram' | 'linkedin';

export interface App {
  id: string;
  title: string;
  icon: AppIconName;
  /** 'window' opens a desktop window; 'link' opens href in a new tab. */
  kind: 'window' | 'link';
  href?: string;
  /** Windows only: the URL that opens this window, also shown in the address bar while it's in front. */
  path?: string;
  /** Windows only: meta description for the window's page. */
  description?: string;
}

export const apps: App[] = [
  { id: 'about', title: 'Profile', icon: 'about', kind: 'window', path: '/' },
  // Content lives in src/data/resume.ts.
  {
    id: 'resume',
    title: 'Resume',
    icon: 'resume',
    kind: 'window',
    path: '/resume/',
    description: 'Resume of Bryan Han, software engineer in Boston.',
  },
  {
    id: 'mail',
    title: 'Mail',
    icon: 'mail',
    kind: 'window',
    path: '/contact/',
    description: 'Send Bryan Han a message.',
  },
  {
    id: 'youtube',
    title: 'YouTube',
    icon: 'youtube',
    kind: 'window',
    path: '/youtube/',
    description: 'YouTube videos by Bryan Han.',
  },
  {
    id: 'spotify',
    title: 'Spotify',
    icon: 'spotify',
    kind: 'window',
    path: '/spotify/',
    description: 'Music Bryan Han is listening to.',
  },
  {
    id: 'games',
    title: 'Games',
    icon: 'games',
    kind: 'window',
    path: '/games/',
    description: 'Small browser games by Bryan Han.',
  },
  // Instagram and LinkedIn refuse to load inside other sites, so these open in a new tab.
  { id: 'github', title: 'GitHub', icon: 'github', kind: 'link', href: 'https://github.com/bryanhan77' },
  { id: 'linkedin', title: 'LinkedIn', icon: 'linkedin', kind: 'link', href: 'https://www.linkedin.com/in/bryanhan77' },
  { id: 'instagram', title: 'Instagram', icon: 'instagram', kind: 'link', href: 'https://www.instagram.com/bryanhanthecellomahn/' },
];

export const windowApps = apps.filter((a) => a.kind === 'window');
export const linkApps = apps.filter((a) => a.kind === 'link');

export const appById = (id: string): App => {
  const app = apps.find((a) => a.id === id);
  if (!app) throw new Error(`Unknown app: ${id}`);
  return app;
};

// Add an entry here for each game page you create in src/pages/games/.
export const games: { href: string; name: string; blurb: string }[] = [];

// Spotify share links (Share → Copy link) for playlists, albums, tracks, artists or episodes.
// Each becomes an embedded player in the Spotify window; `compact` gives the short 152px player,
// which suits single tracks.
export const spotifyEmbeds: { url: string; compact?: boolean }[] = [
  // Jazz
  { url: 'https://open.spotify.com/album/1qls3z8DYxSbFlJzvL8GFa' }, // Moon Beams (Bill Evans)
  { url: 'https://open.spotify.com/album/0MjlKhtsyax9HSWNkYaWM2' }, // Waltz for Debby (Bill Evans)
  { url: 'https://open.spotify.com/album/4rCo3zGQW3xzkuHYwhJg40' }, // We Get Requests (Oscar Peterson)
  { url: 'https://open.spotify.com/album/3gPOWmWT0q7Ygp95Xiuw1v' }, // Night Train (Oscar Peterson)
  { url: 'https://open.spotify.com/album/3nUwuIFxJid3GQo8c4F6HY' }, // At the Pershing (Ahmad Jamal)
  { url: 'https://open.spotify.com/album/7pojWP7x9uEFSJgw765khA' }, // Mingus Ah Um (Charles Mingus)
  { url: 'https://open.spotify.com/album/5JJ779nrbHx0KB2lBrMMa4' }, // Chet Baker Sings
  // Classical
  { url: 'https://open.spotify.com/album/6KvsQCcF6NJ41aMX94Sf0M' }, // Rachmaninoff: Symphony No. 2
  { url: 'https://open.spotify.com/album/65tTkPhfEt17nOy0nxSc3S' }, // Chopin: Études
];

/** Turns a share link like https://open.spotify.com/playlist/<id>?si=... into its embed URL. */
export const spotifyEmbedUrl = (shareUrl: string): string => {
  const { pathname } = new URL(shareUrl);
  // Share links can carry a locale prefix such as /intl-de/.
  const path = pathname.replace(/^\/intl-[a-z-]+/i, '').replace(/^\/embed/, '');
  return `https://open.spotify.com/embed${path}?theme=0`;
};

// Contact form (Mail app). Get a free access key at https://web3forms.com: it's tied to the
// address messages are delivered to, and is meant to be public, so it's fine to commit.
export const web3formsAccessKey = 'afe79d00-7c9f-4522-a21b-b2cebef75ec7';
