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
src/layouts/Base.astro    shared page shell: nav, footer, global styles
src/pages/index.astro     home page
src/pages/games/          games section (each file becomes a page)
public/                   copied as-is: CNAME, favicon, background, fonts
```

## Adding a game

1. Write the game as a component in `src/components/games/`: an Astro component with a `<canvas>` and a
   `<script>`, or a React/Svelte/etc. component (add one with e.g. `npx astro add react`).
2. Create `src/pages/games/<name>.astro` that uses the `Base` layout and renders the component. Framework
   components need a client directive such as `client:only="react"` or `client:visible`, so only that page
   loads the game's JavaScript.
3. Add an entry to the `games` list in `src/pages/games/index.astro`.
