// Spotify window: picking an item in the library shows its page and player. Only the selected
// page has a player iframe, so switching items or closing the window stops playback.

document.querySelectorAll<HTMLElement>('[data-spotify]').forEach((root) => {
  const items = [...root.querySelectorAll<HTMLButtonElement>('[data-sp-item]')];
  const pages = [...root.querySelectorAll<HTMLElement>('[data-sp-page]')];
  const main = root.querySelector<HTMLElement>('[data-sp-main]')!;
  let current = 0;

  function select(index: number) {
    current = index;
    items.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    pages.forEach((page, i) => {
      page.hidden = i !== index;
      const slot = page.querySelector<HTMLElement>('[data-sp-player]')!;
      if (i !== index) {
        slot.replaceChildren();
        return;
      }
      const frame = document.createElement('iframe');
      frame.src = slot.dataset.embed!;
      frame.height = slot.dataset.height!;
      frame.title = slot.dataset.title!;
      frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      frame.loading = 'lazy';
      slot.replaceChildren(frame);
    });
    main.scrollTop = 0;
  }

  items.forEach((b, i) => b.addEventListener('click', () => select(i)));
  // Reloading the player stops it.
  root.closest('.window')?.addEventListener('window:close', () => pages.length && select(current));
});
