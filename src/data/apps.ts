export type AppIconName = 'about' | 'games' | 'youtube' | 'resume' | 'mail' | 'github' | 'instagram' | 'linkedin';

export interface App {
  id: string;
  title: string;
  icon: AppIconName;
  /** 'window' opens a desktop window; 'link' opens href in a new tab. */
  kind: 'window' | 'link';
  href?: string;
}

export const apps: App[] = [
  { id: 'about', title: 'Profile', icon: 'about', kind: 'window' },
  // Content lives in src/data/resume.ts.
  { id: 'resume', title: 'Resume', icon: 'resume', kind: 'window' },
  { id: 'mail', title: 'Mail', icon: 'mail', kind: 'window' },
  { id: 'youtube', title: 'YouTube', icon: 'youtube', kind: 'window' },
  { id: 'games', title: 'Games', icon: 'games', kind: 'window' },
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

// Contact form (Mail app). Get a free access key at https://web3forms.com: it's tied to the
// address messages are delivered to, and is meant to be public, so it's fine to commit.
export const web3formsAccessKey = 'afe79d00-7c9f-4522-a21b-b2cebef75ec7';
