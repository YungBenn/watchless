<script lang="ts">
  import type { Frame } from './lib/api';
  import { clock } from './lib/article';

  // `shown` is the index into `frames` being viewed, or null when closed. A native <dialog> gives Esc, focus trap and backdrop.
  let { videoId, frames, shown = $bindable() }: { videoId: string; frames: Frame[]; shown: number | null } = $props();

  let dialog: HTMLDialogElement;
  let frame = $derived(shown === null ? null : frames[shown]);

  $effect(() => {
    if (frame && !dialog.open) dialog.showModal();
    if (!frame && dialog.open) dialog.close();
  });

  const step = (by: number) => {
    if (shown !== null) shown = Math.min(frames.length - 1, Math.max(0, shown + by));
  };
  const onkeydown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  };
</script>

<dialog bind:this={dialog} class="lightbox" aria-label="Frame viewer" {onkeydown} onclose={() => (shown = null)}>
  {#if frame}
    <button class="lightbox__close mono" type="button" aria-label="Close" onclick={() => dialog.close()}>esc ✕</button>
    <div class="lightbox__row">
      <button class="lightbox__step" type="button" aria-label="Previous Frame" disabled={shown === 0} onclick={() => step(-1)}>←</button>
      <img src="/api/library/{videoId}/frames/{frame.file}" alt="Frame {frame.index} at {clock(frame.time)}" />
      <button class="lightbox__step" type="button" aria-label="Next Frame" disabled={shown === frames.length - 1} onclick={() => step(1)}>→</button>
    </div>
    <p class="lightbox__caption">
      <span class="mono">{clock(frame.time)}</span>&nbsp; Frame {frame.index} &nbsp;·&nbsp; {(shown ?? 0) + 1} of {frames.length}
    </p>
  {/if}
</dialog>

<style>
  .lightbox {
    width: 100vw;
    height: 100vh;
    max-width: 100vw;
    max-height: 100vh;
    margin: 0;
    padding: 48px;
    border: 0;
    background: rgba(11, 11, 12, 0.94);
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
  img {
    min-width: 0;
    max-width: min(100%, 1100px);
    max-height: calc(100vh - 160px);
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
    .lightbox__row {
      gap: 8px;
    }
    .lightbox__step {
      width: 44px;
      height: 44px;
    }
    .lightbox__close {
      top: 12px;
      right: 12px;
      height: 44px;
    }
  }
</style>
