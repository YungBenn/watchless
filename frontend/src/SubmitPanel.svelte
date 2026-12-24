<script lang="ts">
  import { ApiError, getPreview, STAGE_LABELS, type Preview, type StartJob } from './lib/api';
  import { duration } from './lib/article';
  import { job } from './lib/job.svelte';
  import { ui } from './lib/ui.svelte';
  import Icon from './Icon.svelte';
  import RegenerateDialog from './RegenerateDialog.svelte';

  let url = $state('');
  let preview = $state<Preview | null>(null);
  let error = $state<{ code: string; message: string } | null>(null);
  let checking = $state(false);
  let busy = $state(false);
  // A link typed by hand is only called wrong once it is entered: pasted, submitted or left.
  let entered = $state(false);
  let unfinished = $derived(error?.code === 'invalid_url' && !entered);
  let shown = $derived(unfinished ? null : error);
  // A Video already in the Library is opened, Resumed or Regenerated instead of processed again.
  let stored = $derived(preview?.library?.state);

  const UNREACHABLE = { code: 'unreachable', message: 'Watchless could not be reached. Check that the server is running.' };
  const failed = (e: unknown) => (e instanceof ApiError ? { code: e.code, message: e.message } : UNREACHABLE);

  // Every change to the link looks the Video up once typing pauses; a newer link cancels the older lookup.
  $effect(() => {
    const link = url.trim();
    preview = null;
    error = null;
    if (!link) return;
    const controller = new AbortController();
    checking = true;
    const timer = setTimeout(async () => {
      try {
        preview = await getPreview(link, controller.signal);
      } catch (e) {
        if (controller.signal.aborted) return;
        error = failed(e);
      }
      checking = false;
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
      checking = false;
    };
  });

  // Cmd+V anywhere on the page fills the field; pasting into a text field already does.
  function paste(event: ClipboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return;
    const text = event.clipboardData?.getData('text/plain').trim();
    if (!text) return;
    event.preventDefault();
    entered = true;
    url = text;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    entered = true;
    if (!preview) return;
    if (stored === 'complete' || stored === 'partial') return ui.open(preview.videoId).then(() => (url = ''));
    return run(stored === 'incomplete' ? { videoId: preview.videoId, action: 'resume' } : { url });
  }

  let dialog = $state<RegenerateDialog>();

  async function run(body: StartJob) {
    busy = true;
    error = null;
    try {
      await job.start(body);
      ui.view = 'job';
      url = '';
    } catch (e) {
      error = failed(e);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:window onpaste={paste} />

<form class="submit" class:is-error={!!shown && shown.code !== 'busy'} onsubmit={submit}>
  <div class="field">
    <label class="field__box">
      <Icon name="link" size={20} />
      <input
        id="url-input"
        type="text"
        inputmode="url"
        autocomplete="off"
        spellcheck="false"
        aria-label="YouTube link"
        aria-invalid={shown ? 'true' : undefined}
        aria-describedby="url-help"
        placeholder="Paste a YouTube link"
        bind:value={url}
        oninput={(e) => (entered = (e as unknown as InputEvent).inputType === 'insertFromPaste')}
        onchange={() => (entered = true)}
      />
    </label>
    <div class="field__actions">
      {#if preview && (stored === 'complete' || stored === 'partial')}
        {@const videoId = preview.videoId}
        <button class="btn btn--quiet" type="button" disabled={busy} aria-busy={busy} onclick={() => dialog?.ask(videoId)}>
          Regenerate
        </button>
        <button class="btn" type="submit">Open article</button>
      {:else if stored === 'incomplete'}
        <button class="btn" type="submit" disabled={busy} aria-busy={busy}>Resume</button>
      {:else}
        <button class="btn read" type="submit" disabled={busy || checking || !(preview || unfinished)} aria-busy={busy || checking}>
          {#if checking}
            <span class="dot" aria-hidden="true"></span>Checking…
          {:else}
            Read it <span class="mono enter" aria-hidden="true">↵</span>
          {/if}
        </button>
      {/if}
    </div>
  </div>

  {#if shown}
    <div class="error" id="url-help" role="alert">
      <Icon name="circle-alert" size={18} />
      <span>{shown.message}</span>
      {#if shown.code === 'busy'}
        <button class="error__go" type="button" onclick={() => (ui.view = 'job')}>Go to the running Job →</button>
      {/if}
    </div>
  {:else if preview?.library?.nextStage}
    <p class="help" id="url-help">Already in the Library, stopped before {STAGE_LABELS[preview.library.nextStage]}. Resume picks up there.</p>
  {:else if stored}
    <p class="help" id="url-help">Already in the Library. Regenerate rewrites the Article from the stored Transcript and Frames.</p>
  {:else}
    <p class="help" id="url-help">
      Works without captions <span class="help__sep">/</span> Reads slides and code on screen
      <span class="help__sep">/</span> About 5 to 10 min per hour of video
    </p>
  {/if}

  {#if preview}
    <div class="preview">
      <span class="thumb preview__thumb">
        <img src={preview.thumbnail} alt="" />
        <span class="thumb__len">{duration(preview.duration)}</span>
      </span>
      <span class="preview__text">
        <span class="preview__title">{preview.title}</span>
        <span class="preview__meta">{preview.channel} · {duration(preview.duration)}</span>
      </span>
    </div>
    {#if preview.estimate}
      <p class="warn" role="status">
        <strong>This is a long video.</strong>
        {`Expect about ${preview.estimate.minutes} minutes and roughly $${preview.estimate.costUsd.toFixed(2)} in Claude usage.`}
        You can still go ahead.
      </p>
    {/if}
  {/if}
</form>

<!-- A Regenerate keeps the old Article on screen until the new one is whole. -->
<RegenerateDialog bind:this={dialog} onstarted={(id) => ui.open(id)} />

<style>
  .submit {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .field {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px;
    border-radius: 16px;
    border: 1.5px solid var(--field-line);
    background: var(--field);
    box-shadow: 0 1px 0 var(--field-line);
  }
  .field:focus-within {
    border-color: var(--ink);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--hl) 70%, transparent);
  }
  .is-error .field {
    border-color: var(--err);
    box-shadow: none;
  }
  .field__box {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 12px;
    padding-left: 12px;
    color: var(--sec);
  }
  .field__box :global(svg) {
    flex-shrink: 0;
  }
  input {
    flex: 1;
    min-width: 0;
    height: 44px;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--ink);
    font-size: 17px;
  }
  input::placeholder {
    color: var(--mut);
  }
  .field__actions {
    display: flex;
    gap: 8px;
  }
  /* As wide for "Checking…" as for "Read it", so the field doesn't move. */
  .read {
    min-width: 136px;
  }
  .enter {
    font-size: 12px;
    font-weight: 500;
  }
  .help {
    padding-left: 4px;
    font-size: 14px;
    line-height: 20px;
    color: var(--sec);
  }
  .help__sep {
    padding: 0 6px;
    color: var(--faint);
  }
  .error {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 12px 16px;
    border-radius: 12px;
    background: var(--err-bg);
    color: var(--err);
    font-size: 14px;
    line-height: 20px;
    font-weight: 600;
  }
  .error :global(svg) {
    flex-shrink: 0;
    margin-top: 1px;
  }
  .error__go {
    margin-left: auto;
    flex-shrink: 0;
    border: 0;
    padding: 0;
    background: none;
    color: var(--ink);
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .preview {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 12px;
    border-radius: 14px;
    background: var(--surf);
    transition: 200ms var(--ease);
    transition-property: opacity, translate;
  }
  @starting-style {
    .preview {
      opacity: 0;
      translate: 0 -6px;
    }
  }
  .preview__thumb {
    width: 128px;
  }
  .preview__text {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .preview__title {
    font-size: 16px;
    line-height: 22px;
    font-weight: 600;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .preview__meta {
    font-size: 13px;
    color: var(--sec);
  }
  .warn {
    padding: 12px 16px;
    border-radius: 12px;
    border: 1px dashed var(--dash);
    font-size: 14px;
    line-height: 21px;
    color: var(--sec);
  }
  .warn strong {
    color: var(--ink);
    font-weight: 600;
  }

  @media (max-width: 720px) {
    .submit {
      gap: 10px;
    }
    .field,
    .field:focus-within,
    .is-error .field {
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: none;
      box-shadow: none;
    }
    .field__box {
      height: 56px;
      gap: 10px;
      padding: 0 16px;
      border-radius: 14px;
      border: 1.5px solid var(--field-line);
      background: var(--field);
    }
    .field__box:focus-within {
      border-color: var(--ink);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--hl) 70%, transparent);
    }
    .is-error .field__box {
      border-color: var(--err);
      box-shadow: none;
    }
    input {
      font-size: 16px;
    }
    .field__actions .btn {
      flex: 1;
      height: 52px;
      font-size: 16px;
    }
    .enter {
      display: none;
    }
    .help {
      font-size: 13px;
    }
    .help__sep {
      padding: 0 2px;
    }
    .error {
      flex-wrap: wrap;
    }
    .error__go {
      margin-left: 28px;
    }
    .preview__thumb {
      width: 96px;
    }
  }
</style>
