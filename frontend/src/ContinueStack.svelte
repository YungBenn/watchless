<script lang="ts">
  import { tick } from 'svelte';
  import { getEntry, type LibraryDetail } from './lib/api';
  import { excerptOf, splitTitle } from './lib/article';
  import { library } from './lib/library.svelte';
  import { readPositions } from './lib/progress';
  import { ui } from './lib/ui.svelte';

  /**
   * Up to three Articles fanned as a stack: the ones being read, most recent first, then unread ones.
   * Articles read to the end drop out. A swipe or → sends the front card out and under the stack;
   * ← plays that backwards.
   */
  const positions = readPositions();
  let picks = $derived(
    library.entries
      .filter((e) => !e.active && e.state !== 'incomplete' && (positions[e.videoId]?.pct ?? 0) < 0.98)
      .map((e, i) => ({ entry: e, pos: positions[e.videoId], i }))
      .sort((a, b) => (b.pos?.at ?? -1) - (a.pos?.at ?? -1) || a.i - b.i)
      .slice(0, 3),
  );

  // The cards quote the Article where the reader stopped, so each one is fetched.
  let details = $state<Record<string, LibraryDetail>>({});
  $effect(() => {
    for (const { entry } of picks)
      if (!details[entry.videoId])
        getEntry(entry.videoId)
          .then((d) => (details[d.videoId] = d))
          .catch(() => {});
  });

  let cards = $derived(
    picks.flatMap(({ entry, pos }) => {
      const d = details[entry.videoId];
      if (!d) return [];
      const { title, body } = splitTitle(d.article);
      const at = excerptOf(body, pos?.section);
      const pct = Math.round((pos?.pct ?? 0) * 100);
      return [{ id: entry.videoId, title: title || entry.title, channel: entry.channel, pct, ...at }];
    }),
  );

  let front = $state(0);
  let n = $derived(cards.length);

  let stack = $state<HTMLElement>();
  /** The card sliding out and back in, and how far out it already was (px). */
  let moving = $state<{ id: string; kind: 'out' | 'back'; from: number } | null>(null);

  function step(by: 1 | -1, side: 1 | -1 = 1) {
    if (n < 2 || !stack) return;
    const old = front % n;
    const next = (old + by + n) % n;
    const mover = by > 0 ? old : next;
    const from = parseFloat(getComputedStyle(stack.children[mover]).translate) || 0;
    const focused = stack.contains(document.activeElement);
    moving = { id: cards[mover].id, kind: by > 0 ? 'out' : 'back', from };
    exit = side;
    front = next;
    dragging = false;
    dx = 0;
    // The old front card turns inert, which would drop the focus.
    if (focused) tick().then(() => stack?.querySelector<HTMLElement>('.is-front')?.focus({ preventScroll: true }));
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else return;
    e.preventDefault();
  }

  // Dragging: the front card follows the pointer; only letting go far enough, or a flick, commits.
  let dx = $state(0);
  let dragging = $state(false);
  let exit = $state(1);
  let press: { id: number; x: number; at: number } | null = null;
  let dragged = false;

  function onpointerdown(e: PointerEvent) {
    dragged = false;
    if (n < 2 || !e.isPrimary || e.button) return;
    moving = null;
    press = { id: e.pointerId, x: e.clientX, at: e.timeStamp };
  }
  function onpointermove(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (e.pointerId !== press?.id) return;
    if (!e.buttons) return release();
    if (!dragging) {
      if (Math.abs(e.clientX - press.x) < 8) return; // still a tap
      dragging = dragged = true;
      press.x = e.clientX;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    dx = e.clientX - press.x;
  }
  function onpointerup(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (e.pointerId !== press?.id) return;
    const far = Math.abs(dx) > e.currentTarget.offsetWidth / 4;
    const flick = Math.abs(dx) > 24 && e.timeStamp - press.at < 250;
    if (dragging && (far || flick)) step(1, dx > 0 ? 1 : -1);
    release();
  }
  function release() {
    press = null;
    dragging = false;
    dx = 0;
  }
  function open(e: MouseEvent, id: string) {
    if (dragged && e.detail) return; // the click that ends a drag; the keyboard's has no detail
    ui.open(id);
  }

  const FAN = ['rotate(1.5deg)', 'translate(-22px, 16px) rotate(-5deg)', 'translate(24px, 28px) rotate(6.5deg)'];
</script>

{#if n}
  <section class="stack" aria-label="Continue reading">
    <div class="stack__cards" bind:this={stack}>
      {#each cards as card, i (card.id)}
        {@const at = (i - (front % n) + n) % n}
        <button
          class="card"
          class:is-front={at === 0}
          class:is-dragging={dragging && at === 0}
          class:is-peek={dragging && at === 1}
          class:is-out={moving?.id === card.id && moving.kind === 'out'}
          class:is-back={moving?.id === card.id && moving.kind === 'back'}
          type="button"
          inert={at !== 0}
          style:transform={FAN[at]}
          style:z-index={3 - at}
          style:--dx={at === 0 ? dx : 0}
          style:--from={moving?.from ?? 0}
          style:--exit={exit}
          onclick={(e) => open(e, card.id)}
          {onkeydown}
          {onpointerdown}
          {onpointermove}
          {onpointerup}
          onpointercancel={release}
        >
          <span class="card__top label">
            <span>{card.pct ? 'Continue reading' : 'Not started'}</span>
            {#if card.pct}<span>{card.pct}%</span>{/if}
          </span>
          <span class="card__track"><span style:width="{card.pct}%"></span></span>
          <span class="card__title">{card.title}</span>
          <span class="card__text">
            {#if card.stamp}<span class="mono card__ts">[{card.stamp}]</span>{/if}
            {card.text}
          </span>
          <span class="card__foot">
            <span>{card.pct && card.part ? `Resume at section ${card.part}` : card.pct ? 'Resume reading' : 'Start reading'} →</span>
            <span class="card__channel">{card.channel}</span>
          </span>
        </button>
      {/each}
    </div>
    {#if n > 1}
      <div class="stack__nav">
        <button class="pill pill--icon" type="button" aria-label="Previous article" onclick={() => step(-1)} {onkeydown}>←</button>
        <span class="mono stack__pos" role="status">{(front % n) + 1} / {n}</span>
        <button class="pill pill--icon" type="button" aria-label="Next article" onclick={() => step(1)} {onkeydown}>→</button>
      </div>
    {/if}
  </section>
{/if}

<style>
  .stack {
    flex: 1 1 340px;
    max-width: 380px;
    display: flex;
    flex-direction: column;
    gap: 18px;
    margin-top: 28px;
  }
  .stack__cards {
    position: relative;
    height: 372px;
    container-type: inline-size; /* cards slide out by its width */
  }
  .card {
    position: absolute;
    left: 10px;
    top: 8px;
    width: 340px;
    height: 330px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 24px;
    border-radius: 20px;
    border: 1px solid var(--card-line);
    background: var(--surf-back);
    color: var(--ink);
    text-align: left;
    overflow: hidden;
    touch-action: pan-y pinch-zoom; /* sideways is the stack's, the rest stays the page's */
    /* transform is the place in the fan; translate and rotate are the drag and the slide on top of it. */
    translate: calc(var(--dx) * 1px);
    rotate: calc(var(--dx) * 0.04deg);
    transition: 440ms var(--ease);
    transition-property: transform, translate, rotate, background-color, box-shadow;
  }
  .card.is-dragging,
  .card.is-out,
  .card.is-back {
    transition-property: transform, background-color, box-shadow;
  }
  /* Out over the stack and in under it, or the reverse: the depth changes while the card is clear. */
  .card.is-out {
    animation:
      stack-out 440ms var(--ease),
      stack-over 180ms step-end;
  }
  .card.is-back {
    animation:
      stack-back 440ms var(--ease),
      stack-under 180ms step-end;
  }
  @keyframes stack-out {
    from {
      translate: calc(var(--from) * 1px);
      rotate: calc(var(--from) * 0.04deg);
    }
    40% {
      translate: calc(var(--exit) * 100cqw);
      rotate: calc(var(--exit) * 4deg);
    }
  }
  @keyframes stack-back {
    from {
      translate: calc(var(--from) * 1px);
      rotate: calc(var(--from) * 0.04deg);
    }
    40% {
      translate: 100cqw;
      rotate: 4deg;
    }
  }
  @keyframes stack-over {
    from {
      z-index: 4;
    }
  }
  @keyframes stack-under {
    from {
      z-index: 0;
    }
  }
  .card.is-front {
    background: var(--surf);
    box-shadow: var(--shadow-card);
  }
  /* The cards behind are only paper: their text would stick out at the edges. It goes once covered. */
  .card:not(.is-front, .is-peek) > * {
    visibility: hidden;
    transition: visibility 0s 300ms;
  }
  .card__top {
    display: flex;
    justify-content: space-between;
    color: var(--sec);
  }
  .card__track {
    display: block;
    height: 3px;
    border-radius: 2px;
    background: var(--track);
  }
  .card__track span {
    display: block;
    height: 3px;
    border-radius: 2px;
    background: var(--progress);
  }
  .card__title {
    font: 500 23px/27px var(--serif);
    letter-spacing: -0.01em;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    flex-shrink: 0;
  }
  .card__text {
    flex-shrink: 0; /* stretched or squeezed, the clamp would show part of another line */
    font: 15px/24px var(--serif);
    color: var(--body);
    display: -webkit-box;
    -webkit-line-clamp: 4;
    line-clamp: 4;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .card__ts {
    font-size: 12px;
    font-weight: 500;
  }
  .card__foot {
    margin-top: auto;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    font-size: 14px;
    font-weight: 500;
  }
  .card__foot > :first-child {
    flex-shrink: 0; /* a long channel name is cut short instead */
  }
  .card__channel {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 12px;
    font-weight: 400;
    color: var(--sec);
  }
  .stack__nav {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
  .stack__pos {
    min-width: 44px;
    text-align: center;
    font-size: 12px;
    color: var(--sec);
  }

  @media (prefers-reduced-motion: reduce) {
    /* A swipe still works, but nothing travels: the cards swap on release. */
    .card {
      translate: none;
      rotate: none;
    }
    .card.is-peek > * {
      visibility: hidden;
    }
  }

  @media (max-width: 720px) {
    .stack {
      flex: none;
      max-width: none;
      margin: 0;
      gap: 14px;
    }
    .stack__cards {
      height: 290px;
    }
    .card {
      left: 14px;
      top: 10px;
      width: calc(100% - 28px);
      height: 250px;
      gap: 12px;
      padding: 20px;
      border-radius: 18px;
    }
    .card__title {
      font-size: 21px;
      line-height: 25px;
      -webkit-line-clamp: 2;
      line-clamp: 2;
    }
    .card__text {
      font-size: 15px;
      line-height: 23px;
      -webkit-line-clamp: 3;
      line-clamp: 3;
    }
    .stack__nav .pill {
      width: 44px;
      height: 44px;
    }
  }
</style>
