<script lang="ts">
  import { tick } from 'svelte';
  import type { Frame } from './lib/api';
  import { clock, frameAlt, type InlineFrame } from './lib/article';
  import { swipeDown } from './lib/swipe';

  /**
   * The Frames full size, in a strip that scrolls from one to the next. A Frame grows out of its place in
   * the Article and goes back there. A native <dialog> gives the focus trap and Esc.
   */
  let { videoId, frames }: { videoId: string; frames: InlineFrame[] } = $props();

  let dialog: HTMLDialogElement;
  let strip = $state<HTMLElement>();
  /** The index into `frames` being viewed, or null when closed. */
  let shown = $state<number | null>(null);
  let frame = $derived(shown === null ? null : frames[shown]);
  /** Where the arrows are scrolling to, so fast presses add up. */
  let aim: number | null = null;

  const inArticle = (f: Frame | null) => document.querySelector<HTMLElement>(`[data-frame="${f?.index}"]`);

  /** Runs `change` as a view transition: the element named "frame" before turns into the one named so after. */
  function morph(change: () => Promise<void>) {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
    const transition = document.startViewTransition(change);
    transition.ready.catch(() => {}); // skipped: the change itself still happens
    return transition.finished;
  }

  export function open(index: number) {
    const from = inArticle(frames[index]);
    if (from) from.style.viewTransitionName = 'frame';
    return morph(async () => {
      if (from) from.style.viewTransitionName = '';
      shown = index;
      aim = null;
      if (!dialog.open) dialog.showModal();
      await tick();
      strip?.scrollTo({ left: index * strip.clientWidth, behavior: 'instant' });
    });
  }

  async function close() {
    const last = frame;
    let to: HTMLElement | null = null;
    await morph(async () => {
      dialog.close();
      shown = null;
      await tick();
      to = inArticle(last);
      if (!to) return;
      const { top, bottom } = to.getBoundingClientRect();
      if (bottom < 80 || top > window.innerHeight - 80) to.scrollIntoView({ block: 'center' });
      to.focus({ preventScroll: true });
      to.style.viewTransitionName = 'frame';
    });
    (to as HTMLElement | null)?.style.removeProperty('view-transition-name');
  }

  function step(by: number) {
    if (shown === null || !strip) return;
    aim = Math.min(frames.length - 1, Math.max(0, (aim ?? shown) + by));
    strip.scrollTo({ left: aim * strip.clientWidth });
  }
  function onscroll() {
    if (shown !== null && strip?.clientWidth) shown = Math.round(strip.scrollLeft / strip.clientWidth);
  }
  const byHand = () => (aim = null);

  const onkeydown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    step(by);
  };
  const onclick = (e: MouseEvent) => {
    if (!(e.target as Element).closest('button, img, p')) close();
  };
</script>

<dialog
  bind:this={dialog}
  class="lightbox"
  aria-label="Frame viewer"
  {onkeydown}
  {onclick}
  oncancel={(e) => {
    e.preventDefault();
    close();
  }}
  onclose={() => (shown = null)}
  {@attach swipeDown(close)}
>
  {#if frame}
    <button class="lightbox__close mono" type="button" aria-label="Close" onclick={close}><span class="lightbox__esc">esc&nbsp;</span>✕</button>
    <div class="lightbox__row">
      <button class="lightbox__step" type="button" aria-label="Previous Frame" disabled={shown === 0} onclick={() => step(-1)}>←</button>
      <div class="lightbox__strip" bind:this={strip} role="presentation" tabindex="-1" {onscroll} onscrollend={byHand} ontouchstart={byHand} onwheel={byHand}>
        {#each frames as f, i (i)}
          <div class="lightbox__slide" aria-hidden={i !== shown}>
            <img
              src="/api/library/{videoId}/frames/{f.file}"
              alt={frameAlt(f, f.caption)}
              loading={Math.abs(i - (shown ?? 0)) < 2 ? 'eager' : 'lazy'}
              style:view-transition-name={i === shown ? 'frame' : null}
            />
          </div>
        {/each}
      </div>
      <button class="lightbox__step" type="button" aria-label="Next Frame" disabled={shown === frames.length - 1} onclick={() => step(1)}>→</button>
    </div>
    <p class="lightbox__caption">
      <span class="mono">{clock(frame.time)}</span>&nbsp; {frame.caption || `Frame ${frame.index}`} &nbsp;·&nbsp; {(shown ?? 0) + 1} of {frames.length}
    </p>
  {/if}
</dialog>

<style>
  .lightbox {
    width: 100vw;
    height: 100dvh;
    max-width: 100vw;
    max-height: 100dvh;
    margin: 0;
    padding: 48px;
    border: 0;
    background: #0b0b0c;
    color: #ededef;
  }
  .lightbox[open] {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 20px;
  }
  .lightbox::backdrop {
    background: transparent;
  }
  .lightbox :focus-visible {
    outline-color: var(--hl);
  }
  .lightbox__close {
    position: absolute;
    top: 24px;
    right: 24px;
    height: 36px;
    padding: 0 12px;
    border-radius: 999px;
    border: 1px solid #3a3a3f;
    background: transparent;
    color: #ededef;
    font-size: 12px;
  }
  .lightbox__row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 24px;
    width: 100%;
    min-height: 0;
  }
  .lightbox__strip {
    flex: 0 1 1100px;
    min-width: 0;
    display: flex;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory;
    scroll-behavior: smooth;
    scrollbar-width: none;
    outline: none;
  }
  .lightbox__slide {
    flex: 0 0 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    scroll-snap-align: center;
    scroll-snap-stop: always;
  }
  img {
    min-width: 0;
    max-width: min(100%, 1100px);
    max-height: calc(100dvh - 160px);
    border-radius: 12px;
    background: #17171a;
  }
  .lightbox__step {
    flex-shrink: 0;
    width: 48px;
    height: 48px;
    border-radius: 999px;
    border: 1px solid #3a3a3f;
    background: transparent;
    color: #ededef;
    font-size: 18px;
  }
  .lightbox__step:disabled {
    opacity: 0.35;
  }
  .lightbox__close:hover,
  .lightbox__step:hover:not(:disabled) {
    background: #222226;
  }
  .lightbox__caption {
    font-size: 14px;
    color: #a1a1a8;
  }
  .lightbox__caption .mono {
    color: #ededef;
  }
  @media (max-width: 720px) {
    .lightbox {
      padding: 72px 12px 24px;
    }
    /* The Frame gets the whole width; the arrows go under it. */
    .lightbox__row {
      flex-wrap: wrap;
      gap: 20px 12px;
    }
    .lightbox__strip {
      order: -1;
      flex-basis: 100%;
    }
    .lightbox__step {
      width: 44px;
      height: 44px;
    }
    .lightbox__esc {
      display: none;
    }
    .lightbox__close {
      top: 12px;
      right: 12px;
      width: 44px;
      height: 44px;
      padding: 0;
    }
  }
</style>
