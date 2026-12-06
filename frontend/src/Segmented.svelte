<script lang="ts" module>
  export type Option<T extends string> = {
    value: T;
    label: string;
    icon?: import('./Icon.svelte').IconName;
    text?: string;
  };
</script>

<script lang="ts" generics="T extends string">
  import Icon from './Icon.svelte';

  // A radiogroup: one tab stop, arrow keys move and select.
  let {
    label,
    options,
    value,
    onchange,
  }: { label: string; options: Option<T>[]; value: T; onchange: (v: T) => void } = $props();

  function onkeydown(e: KeyboardEvent) {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.value === value);
    const next = options[(i + by + options.length) % options.length];
    onchange(next.value);
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-value="${next.value}"]`)?.focus();
  }
</script>

<div
  class="wl-seg"
  class:wl-seg--icons={options.every((o) => o.icon)}
  role="radiogroup"
  aria-label={label}
  tabindex="-1"
  {onkeydown}
>
  {#each options as o (o.value)}
    <button
      type="button"
      class="wl-seg__opt"
      role="radio"
      data-value={o.value}
      aria-checked={o.value === value}
      aria-label={o.label}
      title={o.label}
      tabindex={o.value === value ? 0 : -1}
      onclick={() => onchange(o.value)}
    >
      {#if o.icon}<Icon name={o.icon} />{:else}<span aria-hidden="true">{o.text}</span>{/if}
    </button>
  {/each}
</div>
