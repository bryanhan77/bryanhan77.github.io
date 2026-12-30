// Window manager for the Mac-style desktop: windows, dock, menu bar, clock.

const MENUBAR_H = 26;
const DEFAULT_APP_NAME = 'Bryan Han';
const SITE_TITLE = 'Bryan Han';
const narrow = window.matchMedia('(max-width: 640px)');

interface Win {
  id: string;
  title: string;
  /** URL of the window's own page (data-path); none for page-specific windows like "Not Found". */
  path: string | undefined;
  el: HTMLElement;
  dockItem: HTMLElement | null;
  open: boolean;
  minimized: boolean;
  placed: boolean;
  /** Stacking order; higher is in front. */
  z: number;
}

type WindowAction = 'close' | 'minimize' | 'zoom';

const desktop = document.querySelector<HTMLElement>('.desktop');
if (desktop) init(desktop);

function init(desktop: HTMLElement) {
  const wins = new Map<string, Win>();
  const dock = desktop.querySelector<HTMLElement>('.dock-wrap')!;
  const appName = document.getElementById('mb-app')!;
  let active: Win | null = null;
  let topZ = 10;
  let cascade = 0;

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  /** Lowest y a window may reach: just above the dock. */
  const bottomLimit = () => dock.getBoundingClientRect().top - 8;

  // Shared by the title-bar buttons (data-action) and the Window menu (data-cmd).
  // Declared before the window loop below, which uses them through wireWindow().
  const windowActions: Record<WindowAction, (w: Win) => void> = {
    close,
    minimize,
    zoom: toggleMax,
  };
  const isWindowAction = (name: string | undefined): name is WindowAction =>
    name !== undefined && Object.hasOwn(windowActions, name);

  for (const el of desktop.querySelectorAll<HTMLElement>('.window')) {
    const id = el.dataset.app!;
    const win: Win = {
      id,
      title: el.querySelector('.title')?.textContent ?? id,
      path: el.dataset.path,
      el,
      dockItem: desktop.querySelector<HTMLElement>(`.dock-item[data-app="${id}"]`),
      open: false,
      minimized: false,
      placed: false,
      z: 0,
    };
    wins.set(id, win);
    wireWindow(win);
  }

  function refresh() {
    for (const w of wins.values()) {
      w.el.classList.toggle('is-active', w === active);
      w.dockItem?.classList.toggle('is-running', w.open);
    }
    appName.textContent = active ? active.title : DEFAULT_APP_NAME;
    syncUrl();
  }

  /**
   * Keeps the address bar and tab title on the front window's page, so the URL can be shared.
   * replaceState, not pushState: focusing windows shouldn't fill up the back button's history.
   * A window without a path (e.g. "Not Found") leaves the URL as it is.
   */
  function syncUrl() {
    if (active && !active.path) return;
    const path = active?.path ?? '/';
    document.title = path === '/' ? SITE_TITLE : `${active!.title} | ${SITE_TITLE}`;
    if (location.pathname !== path) history.replaceState(null, '', path + location.search + location.hash);
  }

  function topmost(): Win | null {
    let best: Win | null = null;
    for (const w of wins.values()) {
      if (!w.open || w.minimized) continue;
      if (!best || w.z > best.z) best = w;
    }
    return best;
  }

  function focus(w: Win) {
    w.z = ++topZ;
    w.el.style.zIndex = String(w.z);
    active = w;
    refresh();
    if (!w.el.contains(document.activeElement)) w.el.focus({ preventScroll: true });
  }

  function place(w: Win) {
    const n = cascade++ % 6;
    const width = w.el.offsetWidth;
    const height = w.el.offsetHeight;
    const left = clamp((window.innerWidth - width) / 2 - 80 + n * 30, 8, Math.max(8, window.innerWidth - width - 8));
    const top = clamp(MENUBAR_H + 40 + n * 30, MENUBAR_H + 8, Math.max(MENUBAR_H + 8, bottomLimit() - height));
    w.el.style.left = `${left}px`;
    w.el.style.top = `${top}px`;
    w.placed = true;
  }

  const isMax = (w: Win) => w.el.classList.contains('is-max');
  const setMax = (w: Win, on: boolean) => w.el.classList.toggle('is-max', on);

  function bounce({ dockItem }: Win) {
    if (!dockItem) return;
    dockItem.classList.remove('is-launching');
    void dockItem.offsetWidth; // restart the animation
    dockItem.classList.add('is-launching');
  }

  function openWin(id: string) {
    const w = wins.get(id);
    if (!w) return;
    if (!w.open) {
      w.open = true;
      w.el.hidden = false;
      if (!w.placed) place(w);
      if (narrow.matches) setMax(w, true);
      bounce(w);
    }
    restore(w);
  }

  function restore(w: Win) {
    w.minimized = false;
    w.el.hidden = false;
    focus(w);
  }

  function leaveWindow(w: Win) {
    const hadFocus = w.el.contains(document.activeElement);
    if (active === w) active = topmost();
    refresh();
    if (hadFocus) {
      if (active) active.el.focus({ preventScroll: true });
      else desktop.querySelector<HTMLElement>(`.dock-btn[data-app="${w.id}"]`)?.focus();
    }
  }

  function minimize(w: Win) {
    w.minimized = true;
    w.el.hidden = true;
    leaveWindow(w);
  }

  function close(w: Win) {
    w.open = false;
    w.minimized = false;
    w.el.hidden = true;
    setMax(w, false);
    // Lets window contents clean up, e.g. the YouTube player stops playback.
    w.el.dispatchEvent(new CustomEvent('window:close'));
    leaveWindow(w);
  }

  function toggleMax(w: Win) {
    if (!narrow.matches) setMax(w, !isMax(w));
  }

  function wireWindow(w: Win) {
    const { el } = w;
    const bar = el.querySelector<HTMLElement>('.titlebar')!;

    el.addEventListener('pointerdown', () => {
      if (active !== w) focus(w);
    });

    el.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((btn) => {
      const { action } = btn.dataset;
      if (isWindowAction(action)) btn.addEventListener('click', () => windowActions[action](w));
    });

    const onTrafficLights = (e: Event) => (e.target as Element).closest('.traffic') !== null;

    bar.addEventListener('dblclick', (e) => {
      if (!onTrafficLights(e)) toggleMax(w);
    });

    // Drag the window by its title bar.
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || onTrafficLights(e) || narrow.matches || isMax(w)) return;
      e.preventDefault();
      const dx = el.offsetLeft - e.clientX;
      const dy = el.offsetTop - e.clientY;
      bar.setPointerCapture(e.pointerId);

      const drag = new AbortController();
      const { signal } = drag;
      bar.addEventListener(
        'pointermove',
        (ev) => {
          const x = clamp(ev.clientX + dx, 80 - el.offsetWidth, window.innerWidth - 80);
          const y = clamp(ev.clientY + dy, MENUBAR_H, bottomLimit() - bar.offsetHeight);
          el.style.left = `${x}px`;
          el.style.top = `${y}px`;
        },
        { signal },
      );
      bar.addEventListener('pointerup', () => drag.abort(), { signal });
      bar.addEventListener('pointercancel', () => drag.abort(), { signal });
    });
  }

  /** Opens whatever an element with data-app/data-kind/data-href points at. */
  function activate(btn: HTMLElement) {
    if (btn.dataset.kind === 'link' && btn.dataset.href) {
      window.open(btn.dataset.href, '_blank', 'noopener');
    } else if (btn.dataset.app) {
      openWin(btn.dataset.app);
    }
  }

  // Dock: one click opens, restores or focuses. [data-open-app] buttons inside windows do the same.
  for (const btn of desktop.querySelectorAll<HTMLButtonElement>('.dock-btn, [data-open-app]')) {
    btn.addEventListener('click', () => activate(btn));
  }

  // Menu bar dropdowns. Once one is open, hovering another title switches to it.
  const menuButtons = [...desktop.querySelectorAll<HTMLButtonElement>('[data-menu]')];
  let openMenu: HTMLButtonElement | null = null;
  const dropdownFor = (btn: HTMLButtonElement) =>
    desktop.querySelector<HTMLElement>(`[data-dropdown="${btn.dataset.menu}"]`)!;

  function setMenu(btn: HTMLButtonElement | null) {
    if (openMenu) {
      dropdownFor(openMenu).hidden = true;
      openMenu.setAttribute('aria-expanded', 'false');
    }
    openMenu = btn;
    if (btn) {
      dropdownFor(btn).hidden = false;
      btn.setAttribute('aria-expanded', 'true');
    }
  }

  for (const btn of menuButtons) {
    btn.addEventListener('click', () => setMenu(openMenu === btn ? null : btn));
    btn.addEventListener('pointerenter', () => {
      if (openMenu && openMenu !== btn) setMenu(btn);
    });
  }

  // Menu items. "reset-dock" is handled in dock-order.ts.
  for (const item of desktop.querySelectorAll<HTMLElement>('.mb-dropdown [role="menuitem"]')) {
    item.addEventListener('click', () => {
      setMenu(null);
      const { cmd } = item.dataset;
      if (cmd === 'close-all') {
        for (const w of wins.values()) if (w.open) close(w);
      } else if (isWindowAction(cmd)) {
        if (active) windowActions[cmd](active);
      } else if (!cmd) {
        activate(item);
      }
    });
  }

  document.addEventListener('pointerdown', (e) => {
    if (openMenu && !(e.target as Element).closest('.mb-menu')) setMenu(null);
  });

  document.addEventListener('keydown', (e) => {
    // Window contents that use Esc themselves (e.g. a game's menus) call preventDefault.
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (openMenu) {
      const btn = openMenu;
      setMenu(null);
      btn.focus();
    } else if (active) {
      close(active);
    }
  });

  // Small screens: windows always fill the space between the menu bar and the dock.
  narrow.addEventListener('change', () => {
    for (const w of wins.values()) if (w.open) setMax(w, narrow.matches);
  });

  // Clock, formatted like a Mac menu bar: "Wed Dec 25  1:31 AM".
  const clock = document.getElementById('clock') as HTMLTimeElement;
  const clockDate = clock.querySelector('.clock-date')!;
  const clockTime = clock.querySelector('.clock-time')!;
  const tick = () => {
    const now = new Date();
    clockDate.textContent = now
      .toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
      .replace(/,/g, '');
    clockTime.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    clock.dateTime = now.toISOString();
  };
  tick();
  setInterval(tick, 15_000);

  // Opening a window refreshes on its own. Refreshing first, with no window in front, would reset the
  // URL to / before the page's own window opens (and the 404 page would lose its URL).
  if (desktop.dataset.open) openWin(desktop.dataset.open);
  else refresh();
}
