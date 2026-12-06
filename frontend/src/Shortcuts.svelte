<script lang="ts">
  import { ui } from './lib/ui.svelte';

  let dialog = $state<HTMLDialogElement>();

  const KEYS: [string[], string][] = [
    [['⌘', 'K'], 'Focus the link input or the Library search'],
    [['['], 'Hide the sidebar'],
    [[']'], 'Show the sidebar'],
    [['⌘', '⇧', 'C'], 'Copy the Article as Markdown'],
    [['←', '→'], 'Previous or next Frame in the viewer'],
    [['Esc'], 'Close the viewer or a dialog'],
    [['?'], 'Show this list'],
  ];

  $effect(() => {
    if (ui.shortcuts && !dialog?.open) dialog?.showModal();
    if (!ui.shortcuts && dialog?.open) dialog.close();
  });
</script>

<dialog class="wl-dialog shortcuts" bind:this={dialog} aria-labelledby="shortcuts-title" onclose={() => (ui.shortcuts = false)}>
  <h2 class="wl-dialog__title" id="shortcuts-title">Keyboard shortcuts</h2>
  <dl class="shortcuts__list">
    {#each KEYS as [keys, what] (what)}
      <dt class="wl-kbd-group">{#each keys as k (k)}<kbd class="wl-kbd">{k}</kbd>{/each}</dt>
      <dd>{what}</dd>
    {/each}
  </dl>
  <div class="wl-dialog__actions">
    <button class="wl-btn wl-btn--secondary" type="button" onclick={() => dialog?.close()}>Close</button>
  </div>
</dialog>
