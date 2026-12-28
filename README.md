# bryanhan.io

Personal website built with [Astro](https://astro.build) and hosted on GitHub Pages at https://bryanhan.io.

## Commands

Requires Node 22+.

| Command           | What it does                                   |
| ----------------- | ---------------------------------------------- |
| `npm install`     | Install dependencies                           |
| `npm run dev`     | Dev server at http://localhost:4321            |
| `npm run build`   | Build the static site into `dist/`             |
| `npm run preview` | Serve the built `dist/` locally                |

## Deploying

Pushing to `main` deploys. `.github/workflows/deploy.yml` builds the site and publishes it to GitHub Pages
(repo Settings → Pages → Source must be **GitHub Actions**). The custom domain comes from `public/CNAME`.

## Layout

```
src/layouts/Base.astro          page shell: head, global styles, wallpaper
src/components/Desktop.astro    the desktop: menu bar, window contents, dock
src/components/                 MenuBar, Dock, Window, AppIcon
src/data/apps.ts                dock apps and the games list
src/scripts/desktop.ts          window manager (open, drag, minimize, zoom, menus, clock)
src/styles/desktop.css          desktop styles
src/pages/index.astro           home: desktop with the Profile window open
src/pages/[app].astro           /resume/, /contact/, /youtube/, /games/: desktop with that window open
                                (each window's `path` in src/data/apps.ts; the URL follows the front window)
src/pages/404.astro             "Not Found" window for unknown URLs
public/                         copied as-is: CNAME, robots.txt, portrait.png (tab icon), og.png (link
                                preview, 1200×630 screenshot), wallpaper
```

Link-preview (Open Graph) tags, the canonical URL and Person structured data are set in `Base.astro`; the
sitemap comes from `@astrojs/sitemap`. Retake `public/og.png` if the Profile window changes a lot.

## Adding a game

1. Write the game as a component in `src/components/games/`: an Astro component with a `<canvas>` and a
   `<script>`, or a React/Svelte/etc. component (add one with e.g. `npx astro add react`).
2. Create `src/pages/games/<name>.astro` that uses the `Base` layout and renders the component. Framework
   components need a client directive such as `client:only="react"` or `client:visible`, so only that page
   loads the game's JavaScript.
3. Add an entry to the `games` list in `src/data/apps.ts`; it shows up in the Games window.
