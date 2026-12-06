<script lang="ts">
  import type { LibraryDetail } from './lib/api';
  import { renderArticle } from './lib/article';

  let { entry }: { entry: LibraryDetail } = $props();
</script>

{#if entry.article}
  <article class="wl-prose" aria-label={entry.title}>{@html renderArticle(entry.article)}</article>
{:else}
  <p class="entry__missing" role="status">
    <strong>{entry.title}</strong> was never turned into an Article. Paste its link again to process it.
  </p>
{/if}
