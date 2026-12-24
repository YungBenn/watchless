<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Frame } from './lib/api';
  import { inlineFrames, renderArticle, splitTitle, tocOf, type TocEntry } from './lib/article';
  import { prefs } from './lib/prefs.svelte';
  import Lightbox from './Lightbox.svelte';

  /**
   * One Article: its title, then `head` (facts, notices), then the text with its Frames, which open full
   * size. While `writing`, the view follows the end of the text until the reader scrolls up.
   */
  let {
    videoId,
    markdown,
    frames,
    writing = false,
    head,
    toc = $bindable([]),
    el = $bindable(),
  }: {
    videoId: string;
    markdown: string;
    frames: Frame[];
    writing?: boolean;
    head?: Snippet;
    toc?: TocEntry[];
    el?: HTMLElement;
  } = $props();

  let parts = $derived(splitTitle(markdown));
  let html = $derived(renderArticle(parts.body, videoId, frames, writing));
  let inline = $derived(inlineFrames(markdown, frames));
  $effect(() => {
    toc = tocOf(html);
  });

  let lightbox: Lightbox;
  function openFrame(e: MouseEvent) {
    const n = (e.target as Element).closest<HTMLElement>('[data-frame]')?.dataset.frame;
    if (n) lightbox.open(inline.findIndex((f) => f.index === Number(n)));
  }

  let following = $state(true);
  let lastY = 0;
  const toEnd = () => window.scrollTo(0, document.documentElement.scrollHeight);
  function onscroll() {
    if (!writing) return;
    if (window.scrollY < lastY) following = false;
    else if (document.documentElement.scrollHeight - window.scrollY - window.innerHeight < 80) following = true;
    lastY = window.scrollY;
  }
  $effect(() => {
    void html;
    if (writing && following) toEnd();
  });
</script>

<svelte:window {onscroll} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
<article class="prose" data-size={prefs.size} aria-busy={writing} bind:this={el} onclick={openFrame}>
  <header class="article__head">
    {#if parts.title}<h1>{@html parts.titleHtml}</h1>{/if}
    {@render head?.()}
  </header>
  {@html html}
</article>

{#if writing && !following}
  <button
    type="button"
    class="pill pill--solid jump"
    onclick={() => {
      following = true;
      toEnd();
    }}
  >
    ↓ Jump to latest
  </button>
{/if}

<Lightbox {videoId} frames={inline} bind:this={lightbox} />

<style>
  .article__head {
    display: flex;
    flex-direction: column;
    gap: 14px;
    font-family: var(--ui);
    hyphens: manual;
  }
  .article__head:empty {
    display: none;
  }
  .jump {
    position: fixed;
    left: 50%;
    bottom: 28px;
    z-index: 10;
    transform: translateX(-50%);
    box-shadow: 0 12px 32px -12px rgba(0, 0, 0, 0.45);
  }
</style>
