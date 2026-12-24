/**
 * Pulling a sheet (or the Frame viewer) down with a finger closes it; letting go early puts it back.
 * Without `close` it closes the dialog or popover it is on, and only where dialogs are bottom sheets.
 * Touch events rather than pointer ones: only they can keep the browser from scrolling instead.
 */
export const swipeDown = (close?: () => void) => (el: HTMLElement) => {
  let start: { x: number; y: number; at: number } | null = null;
  let dy = 0;

  const rest = () => {
    start = null;
    dy = 0;
    el.style.translate = el.style.transition = '';
  };
  const onstart = (e: TouchEvent) => {
    rest();
    if (e.touches.length > 1 || el.scrollTop > 0) return;
    if (!close && !matchMedia('(max-width: 720px)').matches) return;
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp };
  };
  const onmove = (e: TouchEvent) => {
    if (!start) return;
    if (e.touches.length > 1) return rest();
    const y = e.touches[0].clientY - start.y;
    if (!dy && y <= Math.abs(e.touches[0].clientX - start.x)) return void (start = null); // a scroll or a sideways swipe
    e.preventDefault();
    dy = Math.max(1, y);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.style.transition = 'none';
    el.style.translate = `0 ${dy}px`;
  };
  const onend = (e: TouchEvent) => {
    const done = start && (dy > Math.min(160, el.offsetHeight / 4) || (dy > 24 && e.timeStamp - start.at < 250));
    if (done && close) close();
    else if (done && el instanceof HTMLDialogElement) el.close();
    else if (done) el.hidePopover();
    // Without the finger's offset, the closing (or the way back) carries on from where the sheet is.
    rest();
  };

  el.addEventListener('touchstart', onstart, { passive: true });
  el.addEventListener('touchmove', onmove, { passive: false });
  el.addEventListener('touchend', onend);
  el.addEventListener('touchcancel', rest);
  return () => {
    el.removeEventListener('touchstart', onstart);
    el.removeEventListener('touchmove', onmove);
    el.removeEventListener('touchend', onend);
    el.removeEventListener('touchcancel', rest);
  };
};
