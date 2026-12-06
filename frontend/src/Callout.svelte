<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    tone,
    title,
    children,
    action,
  }: { tone: 'info' | 'warning'; title: string; children: Snippet; action?: Snippet } = $props();
</script>

<div class="wl-callout wl-callout--{tone} callout" role="note" aria-label={title}>
  <Icon name="circle-alert" />
  <div>
    <p class="wl-callout__title">{title}</p>
    <p>{@render children()}</p>
    {#if action}<div class="callout__action">{@render action()}</div>{/if}
  </div>
</div>
