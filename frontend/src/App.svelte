<script lang="ts">
  import { getHealth } from './lib/api';
  import { job } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import EntryView from './EntryView.svelte';
  import JobView from './JobView.svelte';
  import Sidebar from './Sidebar.svelte';
  import SetupCredentials from './SetupCredentials.svelte';
  import SubmitPanel from './SubmitPanel.svelte';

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
</script>

<div class="wl-app app">
  <header class="wl-app__header">
    <a class="wl-wordmark" href="/"><span class="wl-wordmark__dot" aria-hidden="true"></span>Watchless</a>
  </header>
  <div class="wl-vh-sr" role="status" aria-live="polite">{announcement}</div>
  <Sidebar />
  <main class="app__main">
    <div class="app__column">
      {#if !job.current && !library.opened}
        <h1 class="app__hero">Don't watch it. Read it.</h1>
      {/if}
      {#if !credentials}
        <SetupCredentials {checking} onCheck={checkHealth} />
      {/if}
      <SubmitPanel />
      {#if library.opened}
        <EntryView entry={library.opened} />
      {:else if job.current}
        <JobView job={job.current} />
      {/if}
    </div>
  </main>
</div>
