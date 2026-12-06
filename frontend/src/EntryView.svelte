<script lang="ts">
  import type { LibraryDetail } from './lib/api';
  import { inlineFrames, renderArticle } from './lib/article';
  import Lightbox from './Lightbox.svelte';

  let { entry }: { entry: LibraryDetail } = $props();

  let html = $derived(renderArticle(entry.article, entry.videoId, entry.frames));
  let inline = $derived(inlineFrames(entry.article, entry.frames));
  let shown = $state<number | null>(null);
  function openFrame(e: MouseEvent) {
    const n = (e.target as Element).closest<HTMLElement>('[data-frame]')?.dataset.frame;
    if (n) shown = inline.findIndex((f) => f.index === Number(n));
  }
</script>

{#if entry.article}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
  <article class="wl-prose" aria-label={entry.title} onclick={openFrame}>{@html html}</article>
  <Lightbox videoId={entry.videoId} frames={inline} bind:shown />
{:else}
  <p class="entry__missing" role="status">
    <strong>{entry.title}</strong> was never turned into an Article. Paste its link again to process it.
  </p>
{/if}
