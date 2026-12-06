<script lang="ts">
  import { ApiError, getPreview, type Preview } from './lib/api';
  import { job } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import Icon from './Icon.svelte';

  let url = $state('');
  let preview = $state<Preview | null>(null);
  let error = $state('');
  let checking = $state(false);
  let busy = $state(false);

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

  function clock(seconds: number) {
    const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), Math.floor(seconds % 60)];
    const pad = (n: number) => String(n).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  async function openArticle() {
    if (!preview) return;
    await library.open(preview.videoId);
    url = '';
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (preview?.library?.state === 'complete') return openArticle();
    busy = true;
    error = '';
    try {
      await job.start(url);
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

<form class="wl-url-wrap" class:is-error={error} class:is-loading={busy || checking} onsubmit={submit}>
  <div class="wl-url">
    <Icon name="link" class="wl-url__icon wl-icon--lg" />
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
      {#if preview?.library?.state === 'complete'}
        <button class="wl-btn wl-btn--primary wl-btn--lg" type="submit">
          Open article <Icon name="arrow-right" />
        </button>
      {:else}
        <button class="wl-btn wl-btn--primary wl-btn--lg" type="submit" disabled={busy || !preview} aria-busy={busy}>
          Read it <Icon name="arrow-right" />
        </button>
      {/if}
    </div>
  </div>
  <p class="wl-url__help" id="url-help" role={error ? 'alert' : undefined}>
    {#if error}
      <Icon name="circle-alert" /> {error}
    {:else}
      Works without captions. Long videos take a few minutes.
    {/if}
  </p>

  {#if preview}
    <div class="preview">
      <div class="wl-thumb preview__thumb">
        <img src={preview.thumbnail} alt="" />
        <span class="wl-thumb__time">{clock(preview.duration)}</span>
      </div>
      <div class="preview__text">
        <p class="preview__title">{preview.title}</p>
        <p class="preview__meta">{preview.channel} · {clock(preview.duration)}</p>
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
</form>
