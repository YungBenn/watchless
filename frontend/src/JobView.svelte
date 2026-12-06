<script lang="ts">
  import { ApiError, type JobSnapshot, type StageName, type StageStatus } from './lib/api';
  import { job as jobs } from './lib/job.svelte';
  import { inlineFrames, renderArticle } from './lib/article';
  import Lightbox from './Lightbox.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  let { job }: { job: JobSnapshot } = $props();

  const STAGES: Record<StageName, { label: string; icon: IconName; detail: string }> = {
    download: { label: 'Download', icon: 'download', detail: '720p video with audio' },
    transcribe: { label: 'Transcribe', icon: 'audio-lines', detail: 'Transcribed locally from the audio' },
    frames: { label: 'Analyze screens', icon: 'scan-eye', detail: 'A Frame at each scene change' },
    write: { label: 'Write article', icon: 'pen-line', detail: "Streams in as it's written" },
  };
  const STATUS: Record<StageStatus, string> = {
    waiting: 'Waiting',
    running: 'Running',
    done: 'Done',
    failed: 'Failed',
  };

  const pct = (p: number) => Math.round(p * 100);
  let overall = $derived(job.stages.reduce((sum, s) => sum + s.progress, 0) / job.stages.length);
  let writing = $derived(job.stages.find((s) => s.name === 'write')?.status === 'running');
  let html = $derived(renderArticle(job.article, job.videoId, job.frames, writing));
  let inline = $derived(inlineFrames(job.article, job.frames));
  let shown = $state<number | null>(null);
  function openFrame(e: MouseEvent) {
    const n = (e.target as Element).closest<HTMLElement>('[data-frame]')?.dataset.frame;
    if (n) shown = inline.findIndex((f) => f.index === Number(n));
  }
  const TITLES: Record<JobSnapshot['status'], string> = {
    running: 'Turning the video into an article',
    done: 'Article ready',
    failed: "Couldn't finish",
    cancelled: 'Cancelled',
  };
  let title = $derived(TITLES[job.status]);

  // Cancel asks first, so a misclick never stops a good Job.
  let dialog = $state<HTMLDialogElement>();
  let failure = $state('');
  let stopping = $state(false);
  async function cancel() {
    stopping = true;
    try {
      await jobs.cancel();
      dialog?.close();
    } catch (e) {
      failure = e instanceof ApiError ? e.message : 'Could not cancel the job.';
    } finally {
      stopping = false;
    }
  }
  async function again() {
    failure = '';
    try {
      await jobs.start({ videoId: job.videoId, action: job.kind === 'regenerate' ? 'regenerate' : 'resume' });
    } catch (e) {
      failure = e instanceof ApiError ? e.message : 'Could not start the job.';
    }
  }
</script>

<section class="wl-pipe" aria-labelledby="pipe-title">
  <div class="wl-pipe__head">
    <h2 class="wl-pipe__title" id="pipe-title">{title}</h2>
    <span class="wl-pipe__total wl-num">{pct(overall)}%</span>
  </div>
  <div
    class="wl-bar"
    class:is-done={job.status === 'done'}
    class:is-failed={job.status === 'failed'}
    role="progressbar"
    aria-label="Overall"
    aria-valuemin="0"
    aria-valuemax="100"
    aria-valuenow={pct(overall)}
  >
    <div class="wl-bar__fill" style:width="{pct(overall)}%"></div>
  </div>
  <ol class="wl-steps">
    {#each job.stages as stage (stage.name)}
      {@const info = STAGES[stage.name]}
      <li
        class="wl-step is-{stage.status}"
        data-stage={stage.name}
        aria-current={stage.status === 'running' ? 'step' : undefined}
      >
        <span class="wl-step__marker">
          <Icon name={stage.status === 'done' ? 'check' : stage.status === 'failed' ? 'x' : info.icon} />
        </span>
        <div class="wl-step__body">
          <div class="wl-step__name">{info.label}</div>
          <div class="wl-step__detail">
            {stage.status === 'failed' && job.error ? job.error.message : info.detail}
          </div>
          {#if stage.status === 'running' && stage.name !== 'write'}
            <div
              class="wl-bar"
              role="progressbar"
              aria-label={info.label}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={pct(stage.progress)}
            >
              <div class="wl-bar__fill" style:width="{pct(stage.progress)}%"></div>
            </div>
          {/if}
        </div>
        <div class="wl-step__meta">
          <span class="wl-step__status">{STATUS[stage.status]}</span>
          <span class="wl-step__time wl-num">{stage.status === 'waiting' ? '--' : `${pct(stage.progress)}%`}</span>
        </div>
      </li>
    {/each}
  </ol>
  {#if job.status === 'running' || job.status === 'cancelled'}
    <div class="wl-pipe__foot">
      {#if failure && !dialog?.open}<p class="job__failure" role="alert">{failure}</p>{/if}
      {#if job.status === 'running'}
        <button class="wl-btn wl-btn--ghost wl-btn--sm" type="button" onclick={() => ((failure = ''), dialog?.showModal())}>
          Cancel
        </button>
      {:else}
        <button class="wl-btn wl-btn--secondary wl-btn--sm" type="button" onclick={again}>
          <Icon name="rotate-ccw" class="wl-icon--sm" />
          {job.kind === 'regenerate' ? 'Regenerate' : 'Resume'}
        </button>
      {/if}
    </div>
  {/if}
</section>

<dialog class="wl-dialog" bind:this={dialog} aria-labelledby="cancel-title">
  <div class="wl-dialog__icon"><Icon name="circle-alert" /></div>
  <h2 class="wl-dialog__title" id="cancel-title">Cancel this job?</h2>
  <p class="wl-dialog__body">
    {#if job.kind === 'regenerate'}
      The new Article stops here. The old Article stays as it is.
    {:else}
      Processing stops here. The Stages that finished are kept, so Resume picks up where it stopped.
    {/if}
  </p>
  {#if failure}<p class="wl-dialog__body" role="alert">{failure}</p>{/if}
  <div class="wl-dialog__actions">
    <button class="wl-btn wl-btn--secondary" type="button" onclick={() => dialog?.close()}>Keep going</button>
    <button class="wl-btn wl-btn--destructive" type="button" disabled={stopping} aria-busy={stopping} onclick={cancel}>
      Cancel job
    </button>
  </div>
</dialog>

{#if job.article}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
  <article class="wl-prose" aria-busy={writing} onclick={openFrame}>{@html html}</article>
  <Lightbox videoId={job.videoId} frames={inline} bind:shown />
{/if}
