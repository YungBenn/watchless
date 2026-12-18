<script lang="ts">
  import { STAGE_LABELS, type LibraryEntry } from './lib/api';
  import { duration } from './lib/article';
  import { library, matches } from './lib/library.svelte';
  import { ui } from './lib/ui.svelte';
  import Icon from './Icon.svelte';

  /** ⌘K: search the Library by title or channel, move with the arrows, open with Enter. */
  let dialog = $state<HTMLDialogElement>();
  let q = $state('');
  let sel = $state(0);
  let results = $derived(library.entries.filter((e) => matches(e, q)));

  $effect(() => {
    if (ui.palette && !dialog?.open) {
      q = '';
      sel = 0;
      dialog?.showModal();
    }
    if (!ui.palette && dialog?.open) dialog.close();
  });
  $effect(() => {
    void q;
    sel = 0;
  });

  /** The title split around the first match, so the match can be marked. */
  function parts(title: string) {
    const at = q.trim() ? title.toLowerCase().indexOf(q.trim().toLowerCase()) : -1;
    if (at < 0) return [title, '', ''];
    const end = at + q.trim().length;
    return [title.slice(0, at), title.slice(at, end), title.slice(end)];
  }

  const stateOf = (e: LibraryEntry) =>
    e.active ? 'Processing' : e.state === 'partial' ? 'Partial' : e.nextStage ? `Stopped before ${STAGE_LABELS[e.nextStage]}` : '';

  function onkeydown(e: KeyboardEvent) {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (by && results.length) {
      e.preventDefault();
      sel = (sel + by + results.length) % results.length;
      dialog?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && results[sel] && (e.target as HTMLElement).tagName === 'INPUT') {
      e.preventDefault();
      ui.open(results[sel].videoId);
    }
  }
</script>

<dialog class="palette" bind:this={dialog} aria-label="Search the Library" onclose={() => (ui.palette = false)} {onkeydown}>
  <label class="palette__search">
    <Icon name="search" size={18} />
    <!-- svelte-ignore a11y_autofocus -->
    <input
      type="search"
      autofocus
      aria-label="Search title or channel"
      placeholder="Search the Library"
      autocomplete="off"
      spellcheck="false"
      role="combobox"
      aria-expanded="true"
      aria-controls="palette-results"
      aria-activedescendant={results[sel] ? `palette-${sel}` : undefined}
      bind:value={q}
    />
    <button class="esc palette__esc" type="button" onclick={() => (ui.palette = false)}>esc</button>
    <button class="palette__done" type="button" onclick={() => (ui.palette = false)}>Done</button>
  </label>
  <div class="palette__body">
    <p class="label palette__label">
      {#if !library.entries.length}Library · empty{:else if q.trim()}Library · {results.length}
        {results.length === 1 ? 'match' : 'matches'}{:else}Library · {results.length}{/if}
    </p>
    <ul id="palette-results" role="listbox" aria-label="Library">
      {#each results as entry, i (entry.videoId)}
        {@const [before, hit, after] = parts(entry.title)}
        <!-- The input keeps focus and moves the selection (aria-activedescendant), so options take clicks only. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li
          id="palette-{i}"
          data-i={i}
          role="option"
          aria-selected={i === sel}
          class:is-sel={i === sel}
          onmousemove={() => (sel = i)}
          onclick={() => ui.open(entry.videoId)}
        >
          <span class="thumb palette__thumb"><img src={entry.thumbnail} alt="" loading="lazy" /></span>
          <span class="palette__text">
            <span class="palette__title">{before}{#if hit}<mark>{hit}</mark>{/if}{after}</span>
            <span class="palette__meta">{entry.channel} · <span class="mono">{duration(entry.duration)}</span></span>
          </span>
          {#if stateOf(entry)}<span class="badge">{#if entry.active}<span class="dot"></span>{/if}{stateOf(entry)}</span>{/if}
        </li>
      {:else}
        <li class="palette__none" role="presentation">
          {library.entries.length ? 'No matching videos' : 'Videos you read show up here'}
        </li>
      {/each}
    </ul>
  </div>
  <div class="palette__foot">
    <button type="button" onclick={() => ui.newVideo()}>+ Read a new video</button>
    <span class="palette__keys">
      <span class="mono">↑↓</span> move <span class="mono">↵</span> open <span class="mono">[ ]</span> Library rail
    </span>
  </div>
</dialog>

<style>
  .palette {
    width: calc(100% - 48px);
    max-width: 640px;
    margin: 120px auto auto;
    padding: 0;
    border-radius: 18px;
    border: 1px solid var(--card-line);
    background: var(--raise);
    color: var(--ink);
    box-shadow: var(--shadow-pop);
    overflow: hidden;
  }
  .palette[open] {
    display: flex;
    flex-direction: column;
    max-height: calc(100vh - 160px);
  }
  .palette::backdrop {
    background: var(--scrim);
    backdrop-filter: blur(6px);
  }
  .palette__search {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 16px 14px 20px;
    border-bottom: 1px solid var(--line);
    color: var(--sec);
  }
  .palette__search :global(svg) {
    flex-shrink: 0;
  }
  input {
    flex: 1;
    min-width: 0;
    height: 32px;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--ink);
    font-size: 17px;
  }
  .palette__done {
    display: none;
  }
  .palette__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 8px;
  }
  .palette__label {
    padding: 10px 12px 6px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  li[role='option'] {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px;
    border-radius: 10px;
    cursor: pointer;
  }
  li.is-sel {
    background: var(--sel);
  }
  .palette__thumb {
    width: 64px;
    border-radius: 6px;
  }
  .palette__text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .palette__title {
    font-size: 15px;
    line-height: 20px;
    font-weight: 500;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  mark {
    padding: 0 2px;
    border-radius: 3px;
    background: var(--hl);
    color: var(--on-hl);
  }
  .palette__meta {
    font-size: 13px;
    color: var(--sec);
  }
  .palette__meta .mono {
    font-size: 12px;
  }
  .palette__none {
    padding: 16px 12px 20px;
    color: var(--sec);
  }
  .palette__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    padding: 12px 20px;
    border-top: 1px solid var(--line);
    background: var(--foot);
  }
  .palette__foot button {
    border: 0;
    padding: 0;
    background: none;
    color: var(--ink);
    font-size: 13px;
    font-weight: 500;
  }
  .palette__keys {
    font-size: 12px;
    color: var(--sec);
    word-spacing: 2px;
  }
  .palette__keys .mono {
    color: var(--ink);
    padding-left: 6px;
  }

  @media (max-width: 720px) {
    .palette {
      width: calc(100% - 24px);
      margin-top: 12px;
    }
    .palette[open] {
      max-height: calc(100vh - 24px);
    }
    .palette__search {
      padding: 8px 8px 8px 16px;
    }
    input {
      height: 44px;
      font-size: 16px;
    }
    .palette__esc,
    .palette__keys {
      display: none;
    }
    .palette__done {
      display: block;
      height: 44px;
      padding: 0 12px;
      border-radius: 10px;
      border: 0;
      background: var(--surf);
      color: var(--ink);
      font-size: 14px;
      font-weight: 500;
    }
    .palette__body {
      padding: 6px;
    }
    .palette__thumb {
      width: 56px;
    }
    .palette__title {
      font-size: 14px;
      white-space: normal;
    }
    .badge {
      display: none;
    }
    .palette__foot button {
      height: 44px;
    }
  }
</style>
