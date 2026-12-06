<script lang="ts">
  import type { Frame } from './lib/api';
  import { clock } from './lib/article';
  import Icon from './Icon.svelte';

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

<dialog bind:this={dialog} class="wl-lightbox" aria-label="Frame viewer" {onkeydown} onclose={() => (shown = null)}>
  {#if frame}
    <img src="/api/library/{videoId}/frames/{frame.file}" alt="Frame {frame.index} at {clock(frame.time)}" />
    <div class="wl-lightbox__bar">
      <button class="wl-btn wl-btn--secondary wl-btn--icon" aria-label="Previous Frame" disabled={shown === 0} onclick={() => step(-1)}>
        <Icon name="chevron-left" />
      </button>
      <span class="wl-lightbox__caption wl-num">Frame {frame.index} at {clock(frame.time)} ({(shown ?? 0) + 1} of {frames.length})</span>
      <button
        class="wl-btn wl-btn--secondary wl-btn--icon"
        aria-label="Next Frame"
        disabled={shown === frames.length - 1}
        onclick={() => step(1)}
      >
        <Icon name="chevron-right" />
      </button>
      <button class="wl-btn wl-btn--secondary wl-btn--icon" aria-label="Close" onclick={() => dialog.close()}>
        <Icon name="x" />
      </button>
    </div>
  {/if}
</dialog>
