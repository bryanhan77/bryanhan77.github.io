// In-window player for the channel grid. The player iframe exists only while a video is
// open, so going back or closing the window stops playback.

document.querySelectorAll<HTMLElement>('[data-channel]').forEach((root) => {
  const browse = root.querySelector<HTMLElement>('[data-ch-browse]')!;
  const watch = root.querySelector<HTMLElement>('[data-ch-watch]')!;
  const player = root.querySelector<HTMLElement>('[data-ch-player]')!;
  const title = root.querySelector<HTMLElement>('[data-ch-watch-title]')!;
  const back = root.querySelector<HTMLButtonElement>('[data-ch-back]')!;
  let lastCard: HTMLElement | null = null;

  function play(card: HTMLElement) {
    lastCard = card;
    const frame = document.createElement('iframe');
    frame.className = 'video-frame';
    frame.src = `https://www.youtube-nocookie.com/embed/${card.dataset.video}?autoplay=1&rel=0`;
    frame.title = card.dataset.title ?? 'YouTube video';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allowFullscreen = true;
    player.replaceChildren(frame);
    title.textContent = card.dataset.title ?? '';
    browse.hidden = true;
    watch.hidden = false;
    back.focus();
  }

  function showGrid(restoreFocus: boolean) {
    player.replaceChildren();
    watch.hidden = true;
    browse.hidden = false;
    if (restoreFocus) lastCard?.focus();
  }

  root.querySelectorAll<HTMLElement>('[data-video]').forEach((card) => card.addEventListener('click', () => play(card)));
  back.addEventListener('click', () => showGrid(true));
  root.closest('.window')?.addEventListener('window:close', () => showGrid(false));
});
