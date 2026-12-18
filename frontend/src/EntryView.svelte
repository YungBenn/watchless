<script lang="ts">
  import { ApiError, STAGE_LABELS, type LibraryDetail } from './lib/api';
  import { job } from './lib/job.svelte';
  import { ui } from './lib/ui.svelte';
  import Reading from './Reading.svelte';
  import TopBar from './TopBar.svelte';

  /** A Library entry: its Article, or where it stopped when there is none yet. */
  let { entry }: { entry: LibraryDetail } = $props();

  let next = $derived(STAGE_LABELS[entry.nextStage ?? 'download']);
  let failure = $state('');
  async function resume() {
    try {
      await job.start({ videoId: entry.videoId, action: 'resume' });
      ui.view = 'job';
    } catch (e) {
      failure = e instanceof ApiError ? e.message : 'Could not start the Job.';
    }
  }
</script>

{#if entry.article}
  <Reading {entry} />
{:else}
  <div class="page">
    <TopBar title={entry.title} />
    <main id="main" tabindex="-1" class="missing" role="status">
      <p class="label">No Article yet</p>
      <h1>Stopped before {next}</h1>
      <p class="missing__body">
        <strong>{entry.title}</strong> has no Article yet: it stopped before {next}. Resume picks up there, without repeating
        the finished Stages.
      </p>
      {#if failure}<p class="missing__failure" role="alert">{failure}</p>{/if}
      <div class="missing__actions">
        <button class="btn" type="button" disabled={entry.active} onclick={resume}>Resume from {next}</button>
        <button class="btn btn--quiet" type="button" onclick={() => ui.home()}>Back to Library</button>
      </div>
    </main>
  </div>
{/if}

<style>
  .missing {
    max-width: 680px;
    margin: 0 auto;
    padding: 96px 24px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  h1 {
    font-size: 40px;
    line-height: 44px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }
  .missing__body {
    font-size: 17px;
    line-height: 27px;
    color: var(--sec);
  }
  .missing__body strong {
    color: var(--ink);
    font-weight: 500;
  }
  .missing__failure {
    color: var(--err);
  }
  .missing__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .missing__actions .btn {
    height: 44px;
  }
  @media (max-width: 720px) {
    .missing {
      padding: 36px 20px;
    }
    h1 {
      font-size: 32px;
      line-height: 36px;
    }
  }
</style>
