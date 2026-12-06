<script lang="ts">
  import { ApiError, STAGE_LABELS, type LibraryDetail } from './lib/api';
  import { job } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import Icon from './Icon.svelte';
  import { inlineFrames, renderArticle } from './lib/article';
  import Lightbox from './Lightbox.svelte';

  let { entry }: { entry: LibraryDetail } = $props();

  let html = $derived(renderArticle(entry.article, entry.videoId, entry.frames));
  let inline = $derived(inlineFrames(entry.article, entry.frames));
  let shown = $state<number | null>(null);
  let failure = $state('');
  async function resume() {
    try {
      await job.start({ videoId: entry.videoId, action: 'resume' });
      library.close();
    } catch (e) {
      failure = e instanceof ApiError ? e.message : 'Could not start the job.';
    }
  }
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
  <div class="entry__missing" role="status">
    <p>
      <strong>{entry.title}</strong> has no Article yet: it stopped before
      {STAGE_LABELS[entry.nextStage ?? 'download']}. Resume picks up there, without repeating the finished Stages.
    </p>
    {#if failure}<p class="entry__failure" role="alert"><Icon name="circle-alert" /> {failure}</p>{/if}
    <button class="wl-btn wl-btn--primary" type="button" disabled={entry.active} onclick={resume}>
      <Icon name="rotate-ccw" /> Resume
    </button>
  </div>
{/if}
