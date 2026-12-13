<script lang="ts">
  import { getHealth } from './lib/api';
  import { job } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import { prefs, type FontSize, type Theme } from './lib/prefs.svelte';
  import { ui } from './lib/ui.svelte';
  import Icon from './Icon.svelte';
  import Home from './Home.svelte';
  import Segmented, { type Option } from './Segmented.svelte';
  import Shortcuts from './Shortcuts.svelte';
  import EntryView from './EntryView.svelte';
  import JobView from './JobView.svelte';
  import Sidebar from './Sidebar.svelte';
  import SetupCredentials from './SetupCredentials.svelte';
  import SubmitPanel from './SubmitPanel.svelte';

  // Nothing open and nothing running: the start page, where the link field is the hero.
  let home = $derived(!job.current && !library.opened);
  let credentials = $state(true);
  let checking = $state(false);

  async function checkHealth() {
    checking = true;
    try {
      credentials = (await getHealth()).anthropicCredentials;
    } finally {
      checking = false;
    }
  }

  job.load();
  checkHealth();

  // The tab title shows progress, so it can be followed from another tab.
  $effect(() => {
    document.title = job.status ? `${job.status.text} · Watchless` : 'Watchless';
  });

  // Screen readers hear the stage and every 10%, not every tick.
  let announcement = $state('');
  $effect(() => {
    const cur = job.current;
    if (!cur) return;
    if (cur.status === 'done') announcement = 'Article ready';
    else if (cur.status === 'failed') announcement = cur.error?.message ?? "Couldn't finish";
    else if (cur.status === 'cancelled') announcement = 'Cancelled';
    else if (job.status) announcement = job.status.text.replace(/\d+%/, `${Math.floor(job.status.pct / 10) * 10}%`);
  });

  // A Job that stopped for missing credentials shows the setup commands too.
  $effect(() => {
    if (job.current?.error?.code === 'missing_credentials') checkHealth();
  });

  const THEMES: Option<Theme>[] = [
    { value: 'system', label: 'System theme', icon: 'monitor' },
    { value: 'light', label: 'Light theme', icon: 'sun' },
    { value: 'dark', label: 'Dark theme', icon: 'moon' },
  ];
  const SIZES: Option<FontSize>[] = [
    { value: '18', label: 'Smaller text', text: 'A' },
    { value: '19', label: 'Default text', text: 'A' },
    { value: '20', label: 'Larger text', text: 'A' },
  ];

  const typing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]');

  function onkeydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const url = document.getElementById('url-input');
      if (document.activeElement !== url) return url?.focus();
      ui.sidebar = true;
      document.getElementById('library-search')?.focus();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]')) return;
    if (e.key === '[') ui.sidebar = false;
    else if (e.key === ']') ui.sidebar = true;
    else if (e.key === '?') ui.shortcuts = true;
    else if (e.key === 'Escape' && !matchMedia('(min-width: 769px)').matches) ui.sidebar = false;
  }
</script>

<svelte:window {onkeydown} />

<a class="skip" href="#main">Skip to content</a>
<div class="wl-app app" data-sidebar={ui.sidebar ? 'open' : 'closed'} data-view={home ? 'home' : 'work'}>
  <Sidebar />
  <button class="app__scrim" type="button" tabindex="-1" aria-hidden="true" onclick={() => (ui.sidebar = false)}></button>
  <div class="app__body">
    <header class="wl-app__header app__bar">
      <button
        class="wl-btn wl-btn--ghost wl-btn--icon wl-btn--sm"
        type="button"
        aria-label="Library sidebar"
        aria-expanded={ui.sidebar}
        aria-controls="library"
        onclick={() => (ui.sidebar = !ui.sidebar)}
      >
        <Icon name="panel-left" />
      </button>
      <a class="wl-wordmark app__mark" href="/"><span class="wl-wordmark__dot" aria-hidden="true"></span>Watchless</a>
      {#if !home}<div class="app__find"><SubmitPanel compact /></div>{/if}
      <div class="app__prefs">
        {#if !home}
          <Segmented label="Reading text size" options={SIZES} value={prefs.size} onchange={(v) => prefs.setSize(v)} />
        {/if}
        <Segmented label="Theme" options={THEMES} value={prefs.theme} onchange={(v) => prefs.setTheme(v)} />
        <button
          class="wl-btn wl-btn--ghost wl-btn--icon wl-btn--sm app__keys"
          type="button"
          aria-label="Keyboard shortcuts"
          onclick={() => (ui.shortcuts = true)}
        >
          <Icon name="keyboard" />
        </button>
      </div>
    </header>
    <div class="wl-vh-sr" role="status" aria-live="polite">{announcement}</div>
    <main class="app__main" id="main" tabindex="-1">
      {#if home}
        <Home>
          {#if !credentials}<SetupCredentials {checking} onCheck={checkHealth} />{/if}
        </Home>
      {:else}
        <div class="app__column">
          {#if !credentials}
            <SetupCredentials {checking} onCheck={checkHealth} />
          {/if}
          {#if library.opened}
            <EntryView entry={library.opened} />
          {:else if job.current}
            <JobView job={job.current} />
          {/if}
        </div>
      {/if}
    </main>
  </div>
</div>

<Shortcuts />
