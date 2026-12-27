// Drag-to-rearrange for the dock. Icons (and past the divider) can be dragged anywhere; the
// order is saved in localStorage. Keyboard: Alt+Left/Right moves the focused icon.
// "Reset Dock" in the site menu restores the default order.

const KEY = 'dock-order-v1';
const DRAG_THRESHOLD = 6;
const SLIDE = 'transform 0.18s ease';

// localStorage can throw (private mode, blocked storage); then the order just isn't remembered.
const storage = {
  load(): unknown {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      return null;
    }
  },
  save(order: string[]) {
    try {
      localStorage.setItem(KEY, JSON.stringify(order));
    } catch {}
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {}
  },
};

const dock = document.querySelector<HTMLElement>('.dock');
if (dock) initDockOrder(dock);

function initDockOrder(dock: HTMLElement) {
  const items = () => [...dock.children] as HTMLElement[];
  const keyOf = (li: HTMLElement) => li.dataset.app ?? 'sep';
  const defaultOrder = items().map(keyOf);

  function applyOrder(order: string[]) {
    const byKey = new Map(items().map((li) => [keyOf(li), li]));
    const result = order.filter((k) => byKey.has(k));
    // Apps added since the order was saved go back to their default position.
    defaultOrder.forEach((k, i) => {
      if (!result.includes(k)) result.splice(Math.min(i, result.length), 0, k);
    });
    for (const k of result) dock.append(byKey.get(k)!);
  }

  const save = () => storage.save(items().map(keyOf));

  const saved = storage.load();
  if (Array.isArray(saved)) applyOrder(saved);

  /** Moves `li` before `ref` (or to the end), sliding the other icons into place. */
  function moveWithAnimation(li: HTMLElement, ref: Element | null) {
    if (ref === li || li.nextElementSibling === ref) return;
    const others = items().filter((el) => el !== li);
    const before = new Map(others.map((el) => [el, el.getBoundingClientRect().left]));
    dock.insertBefore(li, ref);
    for (const el of others) {
      const dx = before.get(el)! - el.getBoundingClientRect().left;
      if (!dx) continue;
      el.style.transition = 'none';
      el.style.transform = `translateX(${dx}px)`;
      void el.offsetWidth;
      el.style.transition = SLIDE;
      el.style.transform = '';
    }
  }

  // ----- pointer drag -----
  let suppressClick = false;

  dock.addEventListener(
    'click',
    (e) => {
      if (!suppressClick) return;
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );

  for (const btn of dock.querySelectorAll<HTMLButtonElement>('.dock-btn')) {
    const li = btn.closest<HTMLElement>('.dock-item')!;

    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;

      const follow = (x: number) => {
        li.style.transform = '';
        const r = li.getBoundingClientRect();
        li.style.transform = `translate(${x - (r.left + r.width / 2)}px, -10px)`;
      };

      const drag = new AbortController();
      const { signal } = drag;

      const move = (ev: PointerEvent) => {
        if (!dragging) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD) return;
          dragging = true;
          btn.setPointerCapture(ev.pointerId);
          li.classList.add('is-dragging');
          dock.classList.add('is-reordering');
        }
        const x = ev.clientX;
        const ref = items().find((el) => {
          if (el === li) return false;
          const r = el.getBoundingClientRect();
          return x < r.left + r.width / 2;
        });
        moveWithAnimation(li, ref ?? null);
        follow(x);
      };

      const up = () => {
        drag.abort();
        if (!dragging) return;
        suppressClick = true;
        setTimeout(() => (suppressClick = false), 0);
        li.classList.remove('is-dragging');
        dock.classList.remove('is-reordering');
        li.style.transition = SLIDE;
        li.style.transform = '';
        li.addEventListener('transitionend', () => (li.style.transition = ''), { once: true });
        save();
      };

      btn.addEventListener('pointermove', move, { signal });
      btn.addEventListener('pointerup', up, { signal });
      btn.addEventListener('pointercancel', up, { signal });
    });

    // ----- keyboard -----
    btn.addEventListener('keydown', (e) => {
      if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      // Left: insert before the previous item. Right: insert before the item after the next one.
      const neighbor = e.key === 'ArrowLeft' ? li.previousElementSibling : li.nextElementSibling;
      if (!neighbor) return;
      moveWithAnimation(li, e.key === 'ArrowLeft' ? neighbor : neighbor.nextElementSibling);
      btn.focus();
      save();
    });
  }

  // ----- reset -----
  for (const item of document.querySelectorAll('[data-cmd="reset-dock"]')) {
    item.addEventListener('click', () => {
      storage.clear();
      applyOrder(defaultOrder);
    });
  }
}
