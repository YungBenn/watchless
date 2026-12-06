<script lang="ts">
  import { ApiError, STAGE_LABELS, type LibraryDetail } from './lib/api';
  import { job } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import Icon from './Icon.svelte';
  import Reading from './Reading.svelte';

  let { entry }: { entry: LibraryDetail } = $props();

  let failure = $state('');
  async function resume() {
    try {
      await job.start({ videoId: entry.videoId, action: 'resume' });
      library.close();
    } catch (e) {
      failure = e instanceof ApiError ? e.message : 'Could not start the job.';
    }
  }
</script>

{#if entry.article}
  <Reading
    videoId={entry.videoId}
    article={entry.article}
    frames={entry.frames}
    language={entry.language}
    visualsOnly={entry.visualsOnly}
    cutOff={entry.partial ? 'Writing stopped before the end.' : null}
  />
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
