<script lang="ts">
  import { ApiError, getEntry } from './lib/api';
  import { job } from './lib/job.svelte';
  import { swipeDown } from './lib/swipe';

  /** Regenerate is a paid Claude run, so it asks first. Every Regenerate button opens this. */
  let { onstarted }: { onstarted?: (videoId: string) => void } = $props();

  let dialog = $state<HTMLDialogElement>();
  let id = $state('');
  let cost = $state<number | null>(null);
  let failure = $state('');
  let starting = $state(false);

  export async function ask(videoId: string) {
    id = videoId;
    failure = '';
    // The cost is a help, not a condition: without it the question is still asked.
    cost = await getEntry(videoId).then(
      (e) => e.regenerateCostUsd,
      () => null,
    );
    if (!dialog?.open) dialog?.showModal();
  }

  async function start() {
    starting = true;
    failure = '';
    try {
      await job.start({ videoId: id, action: 'regenerate' });
      dialog?.close();
      onstarted?.(id);
    } catch (e) {
      failure = e instanceof ApiError ? e.message : 'Could not start the Job.';
    } finally {
      starting = false;
    }
  }
</script>

<dialog class="dialog" bind:this={dialog} aria-labelledby="regenerate-title" closedby="any" {@attach swipeDown()}>
  <h2 id="regenerate-title">Regenerate this Article?</h2>
  <p>
    Claude writes the whole Article again from the stored Transcript and Frames{cost === null
      ? ', which uses your Anthropic credits'
      : `, for roughly $${cost.toFixed(2)} in Claude usage`}. The current Article stays until the new one is complete.
  </p>
  {#if failure}<p role="alert">{failure}</p>{/if}
  <div class="dialog__actions">
    <button class="btn btn--quiet btn--sm" type="button" onclick={() => dialog?.close()}>Cancel</button>
    <button class="btn btn--ink btn--sm" type="button" disabled={starting} aria-busy={starting} onclick={start}>Regenerate</button>
  </div>
</dialog>
