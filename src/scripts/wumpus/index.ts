// Runs Hunt the Wumpus in its desktop window: keyboard input, drawing on demand, status text.

import { Game } from './game';
import { CANVAS_H, CANVAS_W } from './geometry';
import { draw } from './render';
import { FONT } from './render-kit';
import { loadSprites } from './sprites';
import { Ambience } from './audio';

const HINTS: Record<string, string> = {
  menu: '↑ ↓ choose · Enter select · Esc close',
  difficulty: '↑ ↓ choose · Enter start · Esc back',
  options: '↑ ↓ choose · Enter or ← → change · Esc back',
  about: 'Enter or Esc back',
  playing: 'Arrows move · Shift + arrow express · F fire · Esc menu',
  fire: 'Arrow key fires that way · any other key cancels',
  tally: 'M map · P play again · Esc menu',
  map: 'The whole cavern · M back to the tally · P play again · Esc menu',
};

const root = document.querySelector<HTMLElement>('[data-wumpus]');
if (root) init(root);

function init(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const status = root.querySelector<HTMLElement>('[data-wumpus-status]')!;
  const hint = root.querySelector<HTMLElement>('[data-wumpus-hint]')!;
  const win = root.closest<HTMLElement>('.window') ?? root;

  let game = new Game();
  let frame = 0;
  let scale = 0;
  const sprites = loadSprites(() => requestDraw());
  const ambience = new Ambience();

  /** The cave ambience plays on every screen of the game (menus too), with sound on, in a visible window. */
  function syncSound() {
    ambience.set(game.sound && !win.hidden && document.visibilityState === 'visible');
    // Bats next door: only once the hunter has arrived (not mid-move) and isn't being carried.
    ambience.setBats(!game.anim && game.batNearby());
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function render(now: number) {
    frame = 0;
    const animating = game.tick(now);
    // Match the canvas' pixels to the screen's, so it stays sharp on high-density displays.
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    if (dpr !== scale) {
      scale = dpr;
      canvas.width = CANVAS_W * dpr;
      canvas.height = CANVAS_H * dpr;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    draw(ctx, game, sprites, now);

    if (status.textContent !== game.status) status.textContent = game.status;
    const h = HINTS[game.screen === 'playing' && game.fireMode ? 'fire' : game.screen];
    if (hint.textContent !== h) hint.textContent = h;
    // Arriving in a room (the end of a move) can bring bats into earshot.
    syncSound();
    // Nothing moves on its own: only a running animation or a key press redraws.
    if (animating) requestDraw();
  }

  // Keys only reach the game while its window has focus. Keys the game uses are kept from the page,
  // so arrows don't scroll and Esc (outside the main menu) doesn't close the window.
  win.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (game.handleKey(e.key, e.shiftKey)) {
      e.preventDefault();
      requestDraw();
    }
    // Inside the key press, so the browser lets audio start.
    syncSound();
  });

  // Closing the window ends the hunt; reopening starts at the main menu.
  win.addEventListener('window:close', () => {
    game = new Game();
    syncSound();
    requestDraw();
  });

  // Minimizing or closing hides the window; switching tabs hides the page. Either way, fade the sound.
  new MutationObserver(syncSound).observe(win, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', syncSound);
  // Browsers only start audio after the visitor interacts. Opened straight from a link, the game is silent
  // until the first click or key press in its window.
  win.addEventListener('pointerdown', syncSound);

  // The canvas can only use the font once it has loaded: redraw then.
  void document.fonts?.load(`24px ${FONT}`).then(requestDraw);

  window.addEventListener('resize', requestDraw);
  requestDraw();
}
