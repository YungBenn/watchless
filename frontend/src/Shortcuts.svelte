<script lang="ts">
  import { swipeDown } from './lib/swipe';
  import { ui } from './lib/ui.svelte';

  let dialog = $state<HTMLDialogElement>();

  const KEYS: [string, string][] = [
    ['Search the Library', '⌘K'],
    ['Hide or show the Library rail', '[  ]'],
    ['Copy the Article as Markdown', '⌘⇧C'],
    ['Previous or next Frame, or card to continue', '←  →'],
    ['Close', 'esc'],
    ['Show this list', '?'],
  ];

  $effect(() => {
    if (ui.shortcuts && !dialog?.open) dialog?.showModal();
    if (!ui.shortcuts && dialog?.open) dialog.close();
  });
</script>

<dialog class="dialog keys" bind:this={dialog} aria-labelledby="keys-title" onclose={() => (ui.shortcuts = false)} closedby="any" {@attach swipeDown()}>
  <div class="keys__head">
    <h2 id="keys-title">Keyboard shortcuts</h2>
    <button class="esc" type="button" onclick={() => dialog?.close()}>esc</button>
  </div>
  <dl>
    {#each KEYS as [what, key] (what)}
      <div class="keys__row">
        <dt>{what}</dt>
        <dd><kbd class="kbd">{key}</kbd></dd>
      </div>
    {/each}
  </dl>
</dialog>

<style>
  .keys {
    max-width: 440px;
    padding: 24px 28px;
  }
  .keys__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 14px;
  }
  .keys h2 {
    font-size: 18px;
  }
  dl {
    margin: 0;
  }
  .keys__row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding: 9px 0;
    border-top: 1px solid var(--line);
    font-size: 14px;
  }
  dt {
    color: var(--sec);
  }
  dd {
    margin: 0;
  }
  .kbd {
    color: var(--ink);
    font-weight: 500;
    white-space: pre;
  }
</style>
