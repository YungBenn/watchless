<script lang="ts">
  import { job } from './lib/job.svelte';
  import JobView from './JobView.svelte';
  import SubmitPanel from './SubmitPanel.svelte';

  job.load();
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
      <SubmitPanel />
      {#if job.current}
        <JobView job={job.current} />
      {/if}
    </div>
  </main>
</div>
