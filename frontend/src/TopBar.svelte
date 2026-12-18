<script lang="ts">
  import type { Snippet } from 'svelte';
  import { job } from './lib/job.svelte';
  import { prefs } from './lib/prefs.svelte';
  import { ui } from './lib/ui.svelte';
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';

  /**
   * The bar on every page. Without `title` it shows the wordmark; with one, a breadcrumb
   * (home / Library / title) that becomes a back link on phones. `actions` sit before the theme switch.
   */
  let {
    title,
    library = true,
    sticky = false,
    actions,
    below,
  }: { title?: string; library?: boolean; sticky?: boolean; actions?: Snippet; below?: Snippet } = $props();

  function home(e: MouseEvent) {
    e.preventDefault();
    ui.home();
  }
</script>

<header class="bar" class:sticky class:crumbs={!!title}>
  <div class="bar__row">
    {#if title}
      <nav class="bar__crumbs" aria-label="Breadcrumb">
        <a class="bar__home" href="/" aria-label="Watchless home" onclick={home}><Logo /></a>
        <span class="bar__sep" aria-hidden="true">/</span>
        <button class="bar__lib" type="button" aria-expanded={ui.rail} onclick={() => (ui.rail = !ui.rail)}>
          Library <span class="bar__key mono" aria-hidden="true">[</span>
        </button>
        <span class="bar__sep" aria-hidden="true">/</span>
        <span class="bar__title">{title}</span>
      </nav>
      <a class="bar__back" href="/" onclick={home}><Icon name="chevron-left" size={18} /><Logo />Library</a>
    {:else}
      <a class="bar__brand" href="/" onclick={home}><Logo /><span>watchless</span></a>
    {/if}

    <div class="bar__actions">
      {#if job.status && ui.view !== 'job'}
        <button class="pill live" type="button" onclick={() => (ui.view = 'job')}>
          <span class="dot" aria-hidden="true"></span>{job.status.text}
        </button>
      {/if}
      {@render actions?.()}
      {#if library}
        <button class="pill bar__search" type="button" aria-label="Search the Library" onclick={() => (ui.palette = true)}>
          <span class="bar__glass"><Icon name="search" size={18} /></span>
          <span class="bar__word">Library</span><span class="kbd" aria-hidden="true">⌘K</span>
        </button>
      {/if}
      <button class="pill pill--icon" type="button" aria-label="Switch light or dark" onclick={() => prefs.toggleTheme()}>
        <span class="bar__moon"><Icon name="moon" /></span><span class="bar__sun"><Icon name="sun" /></span>
      </button>
    </div>
  </div>
  {@render below?.()}
</header>

<style>
  .bar {
    background: var(--bg);
  }
  .sticky {
    position: sticky;
    top: 0;
    z-index: 20;
    border-bottom: 1px solid var(--line);
  }
  .bar__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px 16px;
    min-height: 80px;
    padding: 0 40px;
  }
  .sticky .bar__row {
    min-height: 64px;
  }
  .bar__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--ink);
    text-decoration: none;
    font-size: 16px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }
  .bar__crumbs {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    font-size: 14px;
  }
  .bar__home {
    display: flex;
    border-radius: 6px;
  }
  .bar__sep {
    color: var(--faint);
  }
  .bar__lib {
    flex-shrink: 0;
    border: 0;
    padding: 0;
    background: none;
    color: var(--sec);
  }
  .bar__lib:hover {
    color: var(--ink);
  }
  .bar__key {
    font-size: 11px;
    color: var(--mut);
  }
  .bar__title {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-weight: 500;
  }
  .bar__back {
    display: none;
  }
  .bar__actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .bar__search {
    padding: 0 8px 0 14px;
  }
  .bar__glass {
    display: none;
  }
  .live {
    max-width: 220px;
    border-color: transparent;
    background: var(--hl);
    color: var(--on-hl);
    font-family: var(--mono);
    font-size: 12px;
  }
  .live:hover {
    background: var(--hl);
    filter: brightness(0.96);
  }
  .bar__sun {
    display: none;
  }
  :global([data-theme='dark']) .bar__moon {
    display: none;
  }
  :global([data-theme='dark']) .bar__sun {
    display: contents;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-theme='light'])) .bar__moon {
      display: none;
    }
    :global(:root:not([data-theme='light'])) .bar__sun {
      display: contents;
    }
  }

  @media (max-width: 720px) {
    .bar__row {
      min-height: 64px;
      padding: 0 20px;
    }
    .crumbs .bar__row,
    .sticky .bar__row {
      padding: 0 12px 0 8px;
    }
    .bar__crumbs {
      display: none;
    }
    .bar__back {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 44px;
      padding: 0 10px;
      color: var(--ink);
      text-decoration: none;
      font-size: 15px;
    }
    .bar__back :global(svg:nth-child(2)) {
      margin: 0 2px 0 -2px;
    }
    .bar__actions {
      gap: 6px;
    }
    .bar__actions :global(.pill) {
      height: 44px;
    }
    .bar__actions :global(.pill--icon),
    .bar__search {
      width: 44px;
      padding: 0;
    }
    .bar__glass {
      display: contents;
    }
    .bar__word,
    .bar__search .kbd,
    .crumbs .bar__search {
      display: none;
    }
    .live {
      max-width: 140px;
      overflow: hidden;
    }
  }
</style>
