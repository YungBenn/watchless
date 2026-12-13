<script lang="ts">
  import { STAGE_LABELS, type EntryState, type LibraryEntry } from './lib/api';
  import { job } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import { ui } from './lib/ui.svelte';
  import Icon from './Icon.svelte';

  const BADGE: Record<EntryState, { label: string; tone: string }> = {
    complete: { label: 'Complete', tone: 'success' },
    partial: { label: 'Partial', tone: 'warning' },
    incomplete: { label: 'Incomplete', tone: 'outline' },
  };

  let doomed = $state<LibraryEntry | null>(null);
  let dialog = $state<HTMLDialogElement>();
  let failure = $state('');

  // The list follows the search, and refreshes when the Job starts or ends (its entry appears or completes).
  $effect(() => {
    void [library.q, job.current?.videoId, job.current?.status];
    const timer = setTimeout(() => library.load(), library.q ? 150 : 0);
    return () => clearTimeout(timer);
  });

  function ask(entry: LibraryEntry) {
    doomed = entry;
    failure = '';
    dialog?.showModal();
  }

  async function confirm() {
    if (!doomed) return;
    try {
      await library.remove(doomed.videoId);
      job.forget(doomed.videoId);
      dialog?.close();
    } catch (e) {
      failure = e instanceof Error ? e.message : 'Could not delete this entry.';
    }
  }

  function select(entry: LibraryEntry) {
    // The video being processed is shown by its Job, not as a stored entry.
    if (entry.active) library.close();
    else library.open(entry.videoId);
    if (!matchMedia('(min-width: 769px)').matches) ui.sidebar = false;
  }
</script>

<aside class="wl-app__side side" id="library" aria-label="Library">
  <a class="wl-wordmark side__mark" href="/"><span class="wl-wordmark__dot" aria-hidden="true"></span>Watchless</a>
  <button class="wl-btn wl-btn--secondary side__new" type="button" onclick={() => library.close()}>
    <Icon name="plus" /> New video
  </button>
  {#if job.status}
    <button class="side__live wl-badge--live" type="button" onclick={() => library.close()}>
      <span class="wl-badge__dot"></span>{job.status.text}
    </button>
  {/if}
  <label class="side__search">
    <Icon name="search" />
    <input id="library-search" type="search" aria-label="Search the Library" placeholder="Search title or channel" bind:value={library.q} />
  </label>
  {#if library.entries.length}
    <p class="side__label">Library <span class="wl-num">{library.entries.length}</span></p>
  {/if}
  <ul class="side__list">
    {#each library.entries as entry (entry.videoId)}
      {@const badge = entry.active ? { label: 'Processing', tone: 'accent' } : BADGE[entry.state]}
      <li class="side__row">
        <button
          class="wl-lib-item"
          type="button"
          aria-current={library.opened?.videoId === entry.videoId ? 'page' : undefined}
          onclick={() => select(entry)}
        >
          <span class="wl-thumb"><img src={entry.thumbnail} alt="" /></span>
          <span>
            <span class="wl-lib-item__title">{entry.title}</span>
            <span class="wl-lib-item__meta">
              <span class="wl-lib-item__channel">{entry.channel}</span>
              <span
                class="wl-badge wl-badge--{badge.tone}"
                class:wl-badge--live={entry.active}
                title={!entry.active && entry.nextStage ? `Stopped before ${STAGE_LABELS[entry.nextStage]}` : undefined}
              >
                {#if entry.active}<span class="wl-badge__dot"></span>{/if}{badge.label}
              </span>
            </span>
          </span>
        </button>
        <!-- The entry being processed can't be deleted: cancel its Job first. -->
        <button
          class="wl-btn wl-btn--ghost wl-btn--icon wl-btn--sm side__delete"
          type="button"
          aria-label="Delete {entry.title}"
          title={entry.active ? 'Cancel the job to delete this video' : undefined}
          disabled={entry.active}
          onclick={() => ask(entry)}
        >
          <Icon name="trash-2" />
        </button>
      </li>
    {:else}
      <li class="side__empty">{library.q ? 'No matching videos' : 'Videos you read show up here'}</li>
    {/each}
  </ul>
</aside>

<dialog class="wl-dialog" bind:this={dialog} aria-labelledby="delete-title" onclose={() => (doomed = null)}>
  <div class="wl-dialog__icon"><Icon name="trash-2" /></div>
  <h2 class="wl-dialog__title" id="delete-title">Delete this entry?</h2>
  <p class="wl-dialog__body">
    <strong>{doomed?.title}</strong> and its Article, Frames and Transcript are removed from the Library. This can't be undone.
  </p>
  {#if failure}<p class="wl-dialog__body" role="alert">{failure}</p>{/if}
  <div class="wl-dialog__actions">
    <button class="wl-btn wl-btn--secondary" type="button" onclick={() => dialog?.close()}>Cancel</button>
    <button class="wl-btn wl-btn--destructive" type="button" onclick={confirm}>Delete</button>
  </div>
</dialog>
