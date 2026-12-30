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
src/data/apps.ts                dock apps (games included)
src/scripts/desktop.ts          window manager (open, drag, minimize, zoom, menus, clock)
src/styles/desktop.css          desktop styles
src/pages/index.astro           home: desktop with the Profile window open
src/pages/[...app].astro        /resume/, /contact/, /youtube/, /games/hunt-the-wumpus/: desktop with that
                                window open (each window's `path` in src/data/apps.ts; the URL follows
                                the front window)
src/pages/404.astro             "Not Found" window for unknown URLs
public/                         copied as-is: CNAME, robots.txt, portrait.png (tab icon), og.png (link
                                preview, 1200×630 screenshot), wallpaper
```

Link-preview (Open Graph) tags, the canonical URL and Person structured data are set in `Base.astro`; the
sitemap comes from `@astrojs/sitemap`. Retake `public/og.png` if the Profile window changes a lot.

## Adding a game

Each game is its own app: a dock icon that opens a desktop window, with its own URL.

1. Write the game as a component in `src/components/games/`: an Astro component with a `<canvas>` and a
   `<script>`, with the game code in `src/scripts/<game>/`.
2. Add an entry to `apps` in `src/data/apps.ts` with a `path` such as `/games/<name>/`, and give it an icon
   in `src/components/AppIcon.astro`. It gets a dock icon and a page at that path.
3. Render it in `src/components/Desktop.astro`: `<Window app={appById('<id>')} width={720} flush>`.
4. Listen for keys on the game's window element, so the game only gets them while its window is in front.
   Call `preventDefault()` on Esc when the game uses it, or the desktop closes the window.

### Hunt the Wumpus

`src/scripts/wumpus/`: `map.ts` generates caverns, `game.ts` holds the state and rules, `render.ts` draws it,
`audio.ts` synthesizes the cave ambience (Web Audio, no files), `index.ts` wires it to the window. The pixel-art sprites live in `public/games/hunt-the-wumpus/` and are
listed in `src/scripts/wumpus/sprites.ts`, which describes each one's size and orientation. A sprite left out
of that list is drawn with placeholder shapes instead. The menus' background (`menu-background.png`) is listed there too; the dock icon
(`app-cover.png`, next to the sprites) is set in `src/components/AppIcon.astro`.
