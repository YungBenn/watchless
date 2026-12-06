<script lang="ts">
  import { getHealth } from './lib/api';
  import { job } from './lib/job.svelte';
  import JobView from './JobView.svelte';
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

  // A Job that stopped for missing credentials shows the setup commands too.
  $effect(() => {
    if (job.current?.error?.code === 'missing_credentials') checkHealth();
  });
</script>

<div class="app">
  <header class="wl-app__header">
    <a class="wl-wordmark" href="/"><span class="wl-wordmark__dot" aria-hidden="true"></span>Watchless</a>
  </header>
  <main class="app__main">
    <div class="app__column">
      {#if !job.current}
        <h1 class="app__hero">Don't watch it. Read it.</h1>
      {/if}
      {#if !credentials}
        <SetupCredentials {checking} onCheck={checkHealth} />
      {/if}
      <SubmitPanel />
      {#if job.current}
        <JobView job={job.current} />
      {/if}
    </div>
  </main>
</div>
