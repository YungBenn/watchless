<script lang="ts">
  import { ApiError, getPreview, STAGE_LABELS, type Preview, type StartJob } from './lib/api';
  import { duration } from './lib/article';
  import { job } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import Icon from './Icon.svelte';

  /** compact: the field in the top bar, whose help and preview drop down under it only when there is something to say. */
  let { compact = false }: { compact?: boolean } = $props();

  let url = $state('');
  let preview = $state<Preview | null>(null);
  let error = $state('');
  let checking = $state(false);
  let busy = $state(false);
  // A Video already in the Library is opened, Resumed or Regenerated instead of processed again.
  let stored = $derived(preview?.library?.state);

  const UNREACHABLE = 'Watchless could not be reached. Check that the server is running.';

  // Every change to the link looks the Video up once typing pauses; a newer link cancels the older lookup.
  $effect(() => {
    const link = url.trim();
    preview = null;
    error = '';
    if (!link) return;
    const controller = new AbortController();
    checking = true;
    const timer = setTimeout(async () => {
      try {
        preview = await getPreview(link, controller.signal);
      } catch (e) {
        if (controller.signal.aborted) return;
        error = e instanceof ApiError ? e.message : UNREACHABLE;
      }
      checking = false;
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
      checking = false;
    };
  });

  // Cmd+V anywhere on the page fills the input; pasting into a text field already does.
  function paste(event: ClipboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable]')) return;
    const text = event.clipboardData?.getData('text/plain').trim();
    if (!text) return;
    event.preventDefault();
    url = text;
  }

  async function openArticle() {
    if (!preview) return;
    await library.open(preview.videoId);
    url = '';
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (stored === 'complete' || stored === 'partial') return openArticle();
    return run(stored === 'incomplete' && preview ? { videoId: preview.videoId, action: 'resume' } : { url });
  }

  async function run(body: StartJob) {
    busy = true;
    error = '';
    try {
      await job.start(body);
      library.close();
      url = '';
    } catch (e) {
      error = e instanceof ApiError ? e.message : UNREACHABLE;
    } finally {
      busy = false;
    }
  }
</script>

<svelte:window onpaste={paste} />

<form class="wl-url-wrap" class:is-error={error} class:is-loading={busy || checking} class:is-compact={compact} onsubmit={submit}>
  <div class="wl-url">
    <Icon name="link" class="wl-url__icon {compact ? '' : 'wl-icon--lg'}" />
    <input
      class="wl-url__field"
      type="text"
      inputmode="url"
      autocomplete="off"
      spellcheck="false"
      id="url-input"
      aria-label="YouTube link"
      aria-invalid={error ? 'true' : undefined}
      aria-describedby="url-help"
      placeholder="Paste a YouTube link…"
      bind:value={url}
    />
    <div class="wl-url__actions">
      {#if preview && (stored === 'complete' || stored === 'partial')}
        {@const videoId = preview.videoId}
        <button
          class="wl-btn wl-btn--secondary {compact ? 'wl-btn--sm' : 'wl-btn--lg'}"
          type="button"
          disabled={busy}
          aria-busy={busy}
          onclick={() => run({ videoId, action: 'regenerate' })}
        >
          Regenerate
        </button>
        <button class="wl-btn wl-btn--primary {compact ? 'wl-btn--sm' : 'wl-btn--lg'}" type="submit">
          Open article <Icon name="arrow-right" />
        </button>
      {:else if stored === 'incomplete'}
        <button class="wl-btn wl-btn--primary {compact ? 'wl-btn--sm' : 'wl-btn--lg'}" type="submit" disabled={busy} aria-busy={busy}>
          Resume <Icon name="arrow-right" />
        </button>
      {:else}
        <button class="wl-btn wl-btn--primary {compact ? 'wl-btn--sm' : 'wl-btn--lg'}" type="submit" disabled={busy || !preview} aria-busy={busy}>
          Read it <Icon name="arrow-right" />
        </button>
      {/if}
    </div>
  </div>
  <div class="wl-url__drop" class:is-open={!!(error || preview)}>
  <p class="wl-url__help" class:is-idle={!error && !stored} id="url-help" role={error ? 'alert' : undefined}>
    {#if error}
      <Icon name="circle-alert" /> {error}
    {:else if preview?.library?.nextStage}
      Already in the Library, stopped before {STAGE_LABELS[preview.library.nextStage]}. Resume picks up there.
    {:else if stored}
      Already in the Library. Regenerate rewrites the Article from the stored Transcript and Frames.
    {:else}
      Works without captions. Long videos take a few minutes.
    {/if}
  </p>

  {#if preview}
    <div class="preview">
      <div class="wl-thumb preview__thumb">
        <img src={preview.thumbnail} alt="" />
        <span class="wl-thumb__time">{duration(preview.duration)}</span>
      </div>
      <div class="preview__text">
        <p class="preview__title">{preview.title}</p>
        <p class="preview__meta">{preview.channel} · {duration(preview.duration)}</p>
      </div>
    </div>
    {#if preview.estimate}
      <div class="wl-callout wl-callout--warning preview__warning" role="status">
        <Icon name="circle-alert" />
        <div>
          <p class="wl-callout__title">This is a long video</p>
          <p>
            Expect about {preview.estimate.minutes} minutes and roughly ${preview.estimate.costUsd.toFixed(2)} in
            Claude usage. You can still go ahead.
          </p>
        </div>
      </div>
    {/if}
  {/if}
  </div>
</form>
