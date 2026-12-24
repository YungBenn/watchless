<script lang="ts">
  import { STAGE_LABELS, type LibraryEntry } from './lib/api';
  import { job } from './lib/job.svelte';
  import { library, matches } from './lib/library.svelte';
  import { swipeDown } from './lib/swipe';
  import { ui } from './lib/ui.svelte';
  import Icon from './Icon.svelte';

  /** The Library rail: [ or ] slides it over any page, with search and delete. */
  let q = $state('');
  let shown = $derived(library.entries.filter((e) => matches(e, q)));
  let search = $state<HTMLInputElement>();

  $effect(() => {
    if (ui.rail) search?.focus();
  });

  const badge = (e: LibraryEntry) =>
    e.active ? 'Processing' : e.state === 'partial' ? 'Partial' : e.nextStage ? `Stopped before ${STAGE_LABELS[e.nextStage]}` : '';

  let doomed = $state<LibraryEntry | null>(null);
  let dialog = $state<HTMLDialogElement>();
  let failure = $state('');

  function ask(entry: LibraryEntry) {
    doomed = entry;
    failure = '';
    dialog?.showModal();
  }

  async function confirm() {
    if (!doomed) return;
    try {
      const { videoId } = doomed;
      await library.remove(videoId);
      job.forget(videoId);
      if (ui.view === 'entry' && !library.opened) ui.view = 'home';
      dialog?.close();
    } catch (e) {
      failure = e instanceof Error ? e.message : 'Could not delete this entry.';
    }
  }
</script>

{#if ui.rail}
  <button class="scrim" type="button" tabindex="-1" aria-label="Close Library" onclick={() => (ui.rail = false)}></button>
{/if}
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside
  class="rail"
  class:is-open={ui.rail}
  aria-label="Library"
  inert={!ui.rail}
  onkeydown={(e) => e.key === 'Escape' && !dialog?.open && (ui.rail = false)}
>
  <div class="rail__head">
    <p class="rail__title">Library <span class="mono rail__count">{library.entries.length}</span></p>
    <button class="esc" type="button" aria-label="Close Library" onclick={() => (ui.rail = false)}>]</button>
  </div>
  <label class="rail__search">
    <Icon name="search" size={15} />
    <input bind:this={search} type="search" aria-label="Filter the Library" placeholder="Search title or channel" bind:value={q} />
  </label>
  <ul>
    {#each shown as entry (entry.videoId)}
      <li class="rail__row">
        <button
          class="rail__item"
          type="button"
          aria-current={ui.view === 'entry' && library.opened?.videoId === entry.videoId ? 'page' : undefined}
          onclick={() => ui.open(entry.videoId)}
        >
          <span class="thumb rail__thumb"><img src={entry.thumbnail} alt="" loading="lazy" /></span>
          <span class="rail__text">
            <span class="rail__name">{entry.title}</span>
            <span class="rail__meta">
              <span class="rail__channel">{entry.channel}</span>
              {#if badge(entry)}<span class="badge">{#if entry.active}<span class="dot"></span>{/if}{badge(entry)}</span>{/if}
            </span>
          </span>
        </button>
        <!-- The entry being processed can't be deleted: cancel its Job first. -->
        <button
          class="rail__delete"
          type="button"
          aria-label="Delete {entry.title}"
          title={entry.active ? 'Cancel the Job to delete this Video' : undefined}
          disabled={entry.active}
          onclick={() => ask(entry)}
        >
          <Icon name="trash" />
        </button>
      </li>
    {:else}
      <li class="rail__none">{q ? 'No matching videos' : 'Videos you read show up here'}</li>
    {/each}
  </ul>
</aside>

<dialog class="dialog" bind:this={dialog} aria-labelledby="delete-title" closedby="any" {@attach swipeDown()}>
  <h2 id="delete-title">Delete this entry?</h2>
  <p><strong>{doomed?.title}</strong> and its Article, Frames and Transcript are removed from the Library. This can't be undone.</p>
  {#if failure}<p role="alert">{failure}</p>{/if}
  <div class="dialog__actions">
    <button class="btn btn--quiet btn--sm" type="button" onclick={() => dialog?.close()}>Cancel</button>
    <button class="btn btn--ink btn--sm" type="button" onclick={confirm}>Delete</button>
  </div>
</dialog>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 39;
    border: 0;
    padding: 0;
    background: transparent;
    cursor: default;
  }
  .rail {
    position: fixed;
    left: 0;
    top: 0;
    bottom: 0;
    z-index: 40;
    width: 320px;
    max-width: 86vw;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 18px 16px;
    border-right: 1px solid var(--line);
    background: var(--raise);
    box-shadow: 24px 0 64px -32px rgba(0, 0, 0, 0.3);
    transform: translateX(-100%);
    visibility: hidden;
    transition:
      transform 200ms var(--ease),
      visibility 0s 200ms;
  }
  .rail.is-open {
    transform: none;
    visibility: visible;
    transition: transform 200ms var(--ease);
  }
  .rail__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .rail__title {
    font-size: 14px;
    font-weight: 600;
  }
  .rail__count {
    padding-left: 4px;
    font-size: 12px;
    font-weight: 400;
    color: var(--mut);
  }
  .rail__search {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 38px;
    padding: 0 12px;
    border-radius: 10px;
    background: var(--surf);
    color: var(--sec);
  }
  .rail__search:focus-within {
    box-shadow: 0 0 0 2px var(--ink);
  }
  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--ink);
  }
  ul {
    list-style: none;
    margin: 0 -4px;
    padding: 0 4px;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .rail__row {
    position: relative;
  }
  .rail__item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 40px 8px 8px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    text-align: left;
  }
  .rail__item:hover,
  .rail__item[aria-current='page'] {
    background: var(--surf);
  }
  .rail__thumb {
    width: 56px;
    border-radius: 6px;
  }
  .rail__text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .rail__name {
    font-size: 13px;
    line-height: 17px;
    font-weight: 500;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .rail__meta {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    font-size: 12px;
    color: var(--sec);
  }
  .rail__channel {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .rail__delete {
    position: absolute;
    top: 50%;
    right: 6px;
    width: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-top: -14px;
    border: 0;
    border-radius: 6px;
    background: var(--raise);
    color: var(--sec);
    opacity: 0;
  }
  .rail__row:hover .rail__delete,
  .rail__delete:focus-visible {
    opacity: 1;
  }
  .rail__delete:hover:not(:disabled) {
    color: var(--err);
  }
  .rail__delete:disabled {
    opacity: 0 !important;
  }
  .rail__none {
    padding: 12px 8px;
    color: var(--sec);
  }
  @media (hover: none) {
    .rail__item {
      padding-right: 48px;
    }
    .rail__delete {
      right: 0;
      width: 44px;
      height: 44px;
      margin-top: -22px;
      background: none;
    }
    .rail__delete:not(:disabled) {
      opacity: 1;
    }
  }
</style>
