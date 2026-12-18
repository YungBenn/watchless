<script lang="ts">
  import { getHealth } from './lib/api';
  import { job } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import { ui } from './lib/ui.svelte';
  import EntryView from './EntryView.svelte';
  import Home from './Home.svelte';
  import JobView from './JobView.svelte';
  import Palette from './Palette.svelte';
  import Rail from './Rail.svelte';
  import Shortcuts from './Shortcuts.svelte';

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

  // A Job that hasn't finished well is shown on arrival; a finished one is in the Library.
  job.load().then(() => {
    if (job.current && job.current.status !== 'done') ui.view = 'job';
  });
  checkHealth();

  // The list refreshes when a Job starts or ends: its entry appears, or completes.
  $effect(() => {
    void [job.current?.videoId, job.current?.status];
    library.load();
  });

  // When a Job finishes, its Article opens in the reading view: from the Job's progress, or, for a
  // Regenerate, in place of the old Article being read.
  let last: string | undefined;
  $effect(() => {
    const cur = job.current;
    const was = last;
    last = cur?.status;
    if (!cur || was !== 'running' || cur.status !== 'done') return;
    const reading = ui.view === 'entry' && library.opened?.videoId === cur.videoId;
    if (ui.view === 'job' || reading) library.open(cur.videoId).then(() => (ui.view = 'entry'));
  });

  // Every page opens at its top; the reading view then goes back to where the Article was left.
  $effect(() => {
    void [ui.view, library.opened?.videoId];
    window.scrollTo(0, 0);
  });

  // The tab title shows progress, so it can be followed from another tab.
  $effect(() => {
    document.title = job.status ? `${job.status.text} · Watchless` : 'Watchless';
  });

  // Screen readers hear the Stage and every 10%, not every tick.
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

  const typing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]');

  function onkeydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      ui.palette = !ui.palette;
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]')) return;
    if (e.key === '[' || e.key === ']') {
      e.preventDefault(); // the rail focuses its search, which must not receive the bracket
      ui.rail = !ui.rail;
    }
    else if (e.key === '?') ui.shortcuts = true;
    else if (e.key === 'Escape') ui.rail = false;
  }
</script>

<svelte:window {onkeydown} />

<a class="skip" href="#main">Skip to content</a>
<div class="vh" role="status" aria-live="polite">{announcement}</div>

{#if ui.view === 'entry' && library.opened}
  {#key library.opened.videoId}<EntryView entry={library.opened} />{/key}
{:else if ui.view === 'job' && job.current}
  <JobView job={job.current} {credentials} {checking} onCheck={checkHealth} />
{:else}
  <Home {credentials} {checking} onCheck={checkHealth} />
{/if}

<Rail />
<Palette />
<Shortcuts />
