<script lang="ts">
  import { ApiError, STAGE_LABELS, type JobSnapshot, type StageName } from './lib/api';
  import { duration } from './lib/article';
  import { job as jobs } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import { swipeDown } from './lib/swipe';
  import { ui } from './lib/ui.svelte';
  import Article from './Article.svelte';
  import RegenerateDialog from './RegenerateDialog.svelte';
  import Setup from './Setup.svelte';
  import TopBar from './TopBar.svelte';

  /** The current Job: its Stages on the left, the Article streaming in on the right. */
  let {
    job,
    credentials,
    checking,
    onCheck,
  }: { job: JobSnapshot; credentials: boolean; checking: boolean; onCheck: () => void } = $props();

  const NOUN: Record<StageName, string> = { download: 'download', transcribe: 'Transcript', frames: 'Frames', write: 'Article' };
  const pct = (p: number) => Math.round(p * 100);

  let video = $derived(library.entries.find((e) => e.videoId === job.videoId));
  let language = $derived(job.language ? new Intl.DisplayNames(undefined, { type: 'language' }).of(job.language) : null);
  // In percent. 100 is only for a finished Job: rounding alone would show it while text still streams in.
  let overall = $derived(
    Math.min(job.status === 'done' ? 100 : 99, pct(job.stages.reduce((sum, s) => sum + s.progress, 0) / job.stages.length)),
  );
  let at = $derived(Math.max(0, job.stages.findIndex((s) => s.status !== 'done')));
  let running = $derived(job.status === 'running');
  let headline = $derived(
    { running: `Stage ${at + 1} of 4`, done: 'Done', failed: `Stopped at Stage ${at + 1}`, cancelled: `Cancelled at Stage ${at + 1}` }[job.status],
  );
  let sections = $derived((job.article.match(/^## /gm) ?? []).length);

  function detail(name: StageName) {
    const stage = job.stages.find((s) => s.name === name)!;
    if (stage.status === 'failed' && job.error) return job.error.message;
    if (name === 'download') return '720p video with audio';
    if (name === 'transcribe') return `Transcribed locally from the audio${language ? ` · ${language}` : ''}`;
    if (name === 'frames') return job.frames.length ? `${job.frames.length} Frames, one at each scene change` : 'A Frame at each scene change';
    return stage.status === 'running' && sections ? `Section ${sections} · streams in as it's written` : "Streams in as it's written";
  }
  function status(name: StageName) {
    const stage = job.stages.find((s) => s.name === name)!;
    if (stage.status === 'running') return stage.progress ? `${pct(stage.progress)}%` : 'Live';
    return { done: 'Done ✓', failed: 'Failed', waiting: 'Waiting' }[stage.status];
  }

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
      failure = e instanceof ApiError ? e.message : 'Could not cancel the Job.';
    } finally {
      stopping = false;
    }
  }

  // A Job that wrote some text left a Partial Article, which only Regenerate can replace.
  let action = $derived<'resume' | 'regenerate'>(job.kind === 'regenerate' || job.article ? 'regenerate' : 'resume');
  let next = $derived(STAGE_LABELS[job.stages[at].name]);
  let regenerating = $state<RegenerateDialog>();
  async function again() {
    if (action === 'regenerate') return regenerating?.ask(job.videoId);
    failure = '';
    try {
      await jobs.start({ videoId: job.videoId, action: 'resume' });
    } catch (e) {
      failure = e instanceof ApiError ? e.message : 'Could not start the Job.';
    }
  }
</script>

<div class="page">
  <TopBar title={video?.title ?? 'Processing'} sticky>
    {#snippet actions()}
      {#if running}
        <button class="pill" type="button" onclick={() => ((failure = ''), dialog?.showModal())}>Cancel</button>
      {/if}
    {/snippet}
    {#snippet below()}
      <!-- Where the Stages scroll away with the page, the bar keeps their progress in view. -->
      {#if running}<div class="line" aria-hidden="true"><div style:width="{overall}%"></div></div>{/if}
    {/snippet}
  </TopBar>

  <main id="main" tabindex="-1" class="job">
    <section class="progress" aria-label="Progress">
      <div class="video">
        <span class="thumb video__thumb">
          {#if video}<img src={video.thumbnail} alt="" /><span class="thumb__len">{duration(video.duration)}</span>{/if}
        </span>
        <div class="video__text">
          <p class="video__title">{video?.title ?? ''}</p>
          <p class="video__meta">{[video?.channel, language].filter(Boolean).join(' · ')}</p>
        </div>
      </div>

      <div class="stages">
        <div class="stages__head">
          <p class="total">{overall}<span>%</span></p>
          <p class="headline">{headline}</p>
        </div>
        <div
          class="bar"
          class:is-failed={job.status === 'failed'}
          role="progressbar"
          aria-label="Overall"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={overall}
        >
          <div style:width="{overall}%"></div>
        </div>
        <ol>
          {#each job.stages as stage, i (stage.name)}
            <li class="stage is-{stage.status}" data-stage={stage.name} aria-current={stage.status === 'running' ? 'step' : undefined}>
              <span class="mono stage__num">{String(i + 1).padStart(2, '0')}</span>
              <span class="stage__body">
                <span class="stage__name">{STAGE_LABELS[stage.name]}</span>
                <span class="stage__detail">{detail(stage.name)}</span>
              </span>
              <span class="mono stage__status">
                {#if stage.status === 'running'}<span class="dot" aria-hidden="true"></span>{/if}{status(stage.name)}
              </span>
            </li>
          {/each}
        </ol>
      </div>
    </section>

    <section class="work" aria-label="Article">
      <p class="label work__label">{running ? (job.article ? 'Article · writing' : 'Article') : 'Job'}</p>

      {#if !running}
        <div class="stopped">
          <h1>
            {#if job.status === 'done'}Article ready{:else if job.status === 'cancelled'}Job cancelled{:else}Couldn't finish the {NOUN[
                job.error?.stage ?? 'write'
              ]}{/if}
          </h1>
          {#if job.status === 'failed' && job.error}<p class="stopped__body">{job.error.message}</p>{/if}
          {#if job.status === 'cancelled'}
            <p class="stopped__body">You stopped this Job before it finished. {action === 'resume' ? `Resume picks up at ${next}.` : ''}</p>
          {/if}
          {#if failure && !dialog?.open}<p class="stopped__failure" role="alert">{failure}</p>{/if}
          <div class="stopped__actions">
            {#if job.status === 'done'}
              <button class="btn" type="button" onclick={() => ui.open(job.videoId)}>Read the Article</button>
            {:else}
              <button class="btn" type="button" onclick={again}>{action === 'regenerate' ? 'Regenerate' : `Resume from ${next}`}</button>
            {/if}
            <button class="btn btn--quiet" type="button" onclick={() => ui.home()}>Back to home</button>
          </div>
          {#if job.status !== 'done' && action === 'resume'}
            <p class="stopped__note">Finished Stages are kept, so Resume doesn't repeat them.</p>
          {/if}
        </div>
        {#if job.error?.code === 'missing_credentials' && !credentials}
          <Setup {checking} {onCheck} compact />
        {/if}
      {/if}

      {#if job.article}
        <div class="stream" class:is-stopped={!running}>
          <Article videoId={job.videoId} markdown={job.article} frames={job.frames} writing={running} />
          {#if job.status === 'failed'}
            <p class="cutoff" role="note" aria-label="This Article is cut off">
              <strong>The writing stopped here.</strong> What was written is kept as a Partial Article.
            </p>
          {/if}
        </div>
      {:else if running}
        <p class="waiting">The Article streams in here once the Video is transcribed and its screens are read.</p>
      {/if}
    </section>
  </main>
</div>

<RegenerateDialog bind:this={regenerating} />

<dialog class="dialog" bind:this={dialog} aria-labelledby="cancel-title" closedby="any" {@attach swipeDown()}>
  <h2 id="cancel-title">Cancel this Job?</h2>
  <p>
    {#if job.kind === 'regenerate'}
      The new Article stops here. The old Article stays as it is.
    {:else}
      Processing stops here. The Stages that finished are kept, so Resume picks up where it stopped.
    {/if}
  </p>
  {#if failure}<p role="alert">{failure}</p>{/if}
  <div class="dialog__actions">
    <button class="btn btn--quiet btn--sm" type="button" onclick={() => dialog?.close()}>Keep going</button>
    <button class="btn btn--ink btn--sm" type="button" disabled={stopping} aria-busy={stopping} onclick={cancel}>Cancel Job</button>
  </div>
</dialog>

<style>
  .page {
    min-height: 100vh;
  }
  .job {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 48px 96px;
    padding: 40px 120px 96px;
  }
  .progress {
    flex: 1 1 380px;
    max-width: 420px;
    display: flex;
    flex-direction: column;
    gap: 32px;
    position: sticky;
    top: 96px; /* clear of the sticky top bar */
  }
  .video {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .video__thumb {
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: 14px;
  }
  .video__title {
    font-size: 18px;
    line-height: 24px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  .video__meta {
    margin-top: 4px;
    font-size: 14px;
    color: var(--sec);
  }
  .video__meta:empty {
    display: none;
  }
  .stages__head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding-bottom: 14px;
  }
  .total {
    font-size: 72px;
    line-height: 64px;
    font-weight: 600;
    letter-spacing: -0.05em;
    font-variant-numeric: tabular-nums;
  }
  .total span {
    font-size: 32px;
    color: var(--mut);
  }
  .headline {
    margin-bottom: 4px;
    font-size: 14px;
    color: var(--sec);
  }
  .bar {
    height: 6px;
    margin-bottom: 10px;
    border-radius: 3px;
    background: var(--line);
  }
  .bar div {
    height: 6px;
    border-radius: 3px;
    background: var(--ink);
    transition: width 300ms var(--ease);
  }
  .line {
    display: none;
    height: 3px;
    background: var(--surf);
  }
  .line div {
    height: 3px;
    background: var(--progress);
    transition: width 300ms var(--ease);
  }
  .bar.is-failed div {
    background: var(--err);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .stage {
    display: flex;
    align-items: center;
    padding: 13px 12px;
    border-radius: 10px;
    border-bottom: 1px solid var(--line);
    transition: background-color 200ms var(--ease);
  }
  .stage.is-running {
    border-bottom-color: transparent;
    background: var(--hl);
    color: var(--on-hl);
  }
  .stage.is-waiting {
    color: var(--mut);
  }
  .stage__num {
    width: 36px;
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 500;
    color: var(--mut);
  }
  .stage__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .stage__name {
    font-size: 15px;
    font-weight: 500;
  }
  .stage__detail {
    font-size: 13px;
    line-height: 18px;
    color: var(--sec);
  }
  .stage__status {
    width: 88px;
    flex-shrink: 0;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 500;
    color: var(--sec);
  }
  .stage.is-running .stage__num,
  .stage.is-running .stage__status {
    color: var(--on-hl);
  }
  .stage.is-running .stage__name {
    font-weight: 600;
  }
  .stage.is-running .stage__detail {
    color: #2c2c30;
  }
  .stage.is-failed .stage__detail,
  .stage.is-failed .stage__status {
    color: var(--err);
  }

  .work {
    flex: 999 1 520px;
    min-width: 0;
    max-width: 680px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .work__label {
    font-size: 12px;
    color: var(--sec);
  }
  .stopped {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding-top: 8px;
  }
  h1 {
    font-size: 40px;
    line-height: 44px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }
  .stopped__body {
    max-width: 560px;
    font-size: 17px;
    line-height: 27px;
    color: var(--sec);
  }
  .stopped__failure {
    color: var(--err);
  }
  .stopped__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .stopped__actions .btn {
    height: 44px;
  }
  .stopped__note {
    font-size: 13px;
    color: var(--mut);
  }
  .stream.is-stopped {
    margin-top: 16px;
    padding-top: 32px;
    border-top: 1px solid var(--line);
  }
  .stream :global(.prose h1) {
    font-size: 44px;
    line-height: 48px;
  }
  .waiting {
    font: 19px/31px var(--serif);
    color: var(--mut);
  }
  .cutoff {
    margin-top: 24px;
    padding: 18px 20px;
    border-radius: 12px;
    border: 1px dashed var(--dash);
    font-size: 14px;
    line-height: 21px;
    color: var(--sec);
  }
  .cutoff strong {
    color: var(--ink);
    font-weight: 600;
  }

  /* On a short window a small thumbnail keeps every Stage in view beside the text. */
  @media (max-height: 840px) and (min-width: 721px) {
    .video {
      flex-direction: row;
      align-items: center;
    }
    .video__thumb {
      width: 128px;
    }
  }
  @media (max-width: 1100px) {
    .job {
      padding: 40px 40px 96px;
      gap: 48px;
    }
    .progress {
      position: static;
    }
    .line {
      display: block;
    }
  }
  @media (max-width: 720px) {
    .job {
      flex-direction: column;
      align-items: stretch;
      gap: 32px;
      padding: 14px 20px 96px;
    }
    .progress {
      flex: none;
      max-width: none;
      gap: 28px;
    }
    .video {
      flex-direction: row;
      align-items: center;
    }
    .video__thumb {
      width: 96px;
      border-radius: 8px;
    }
    .video__title {
      font-size: 15px;
      line-height: 20px;
    }
    .video__meta {
      font-size: 13px;
    }
    .total {
      font-size: 64px;
      line-height: 56px;
    }
    .total span {
      font-size: 28px;
    }
    .stage {
      padding: 12px;
    }
    .stage__num {
      width: 32px;
    }
    .stage__status {
      width: 64px;
    }
    .work {
      flex: none;
      gap: 16px;
    }
    .work__label {
      font-size: 11px;
    }
    h1 {
      font-size: 32px;
      line-height: 36px;
    }
    .stream :global(.prose h1) {
      font-size: 32px;
      line-height: 36px;
    }
  }
</style>
