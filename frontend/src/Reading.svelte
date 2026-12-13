<script lang="ts">
  import type { Frame } from './lib/api';
  import { inlineFrames, markdownFilename, readingStats, renderArticle, tocOf } from './lib/article';
  import { prefs } from './lib/prefs.svelte';
  import Lightbox from './Lightbox.svelte';
  import Icon from './Icon.svelte';
  import Callout from './Callout.svelte';
  import { job as jobs } from './lib/job.svelte';
  import { library } from './lib/library.svelte';
  import { duration } from './lib/article';

  /** One Article, streaming from a Job or opened from the Library. `cutOff` says why a Partial Article stopped. */
  let {
    videoId,
    article: text,
    frames,
    language: code,
    writing = false,
    visualsOnly,
    cutOff = null,
  }: {
    videoId: string;
    article: string;
    frames: Frame[];
    language: string | null;
    writing?: boolean;
    visualsOnly: boolean;
    cutOff?: string | null;
  } = $props();

  let html = $derived(renderArticle(text, videoId, frames, writing));
  let toc = $derived(tocOf(html));
  let inline = $derived(inlineFrames(text, frames));
  let stats = $derived(readingStats(text));
  let language = $derived(code ? new Intl.DisplayNames(undefined, { type: 'language' }).of(code) : null);
  // The Library entry carries the channel, thumbnail and length the Article itself does not.
  let video = $derived(library.entries.find((e) => e.videoId === videoId));
  let shown = $state<number | null>(null);
  function openFrame(e: MouseEvent) {
    const n = (e.target as Element).closest<HTMLElement>('[data-frame]')?.dataset.frame;
    if (n) shown = inline.findIndex((f) => f.index === Number(n));
  }

  // Reading position: how far through the Article, and the last section heading above the fold.
  let article = $state<HTMLElement>();
  let progress = $state(0);
  let current = $state('');
  // While the Article streams the view follows its end, until the reader scrolls up.
  let following = $state(true);
  let lastY = 0;
  const toEnd = () => window.scrollTo(0, document.documentElement.scrollHeight);
  function onscroll() {
    if (window.scrollY < lastY) following = false;
    else if (document.documentElement.scrollHeight - window.scrollY - window.innerHeight < 80) following = true;
    lastY = window.scrollY;
    if (!article) return;
    const box = article.getBoundingClientRect();
    const total = box.height - window.innerHeight;
    progress = total > 0 ? Math.min(1, Math.max(0, -box.top / total)) : box.bottom <= window.innerHeight ? 1 : 0;
    const passed = [...article.querySelectorAll('h2[id], h3[id]')].filter((h) => h.getBoundingClientRect().top <= 120);
    current = passed.at(-1)?.id ?? '';
  }
  $effect(() => {
    void html;
    if (writing && following) toEnd();
    onscroll();
  });

  let failure = $state('');
  async function regenerate() {
    failure = '';
    try {
      await jobs.start({ videoId, action: 'regenerate' });
      library.close();
    } catch (e) {
      failure = e instanceof Error ? e.message : 'Could not start the job.';
    }
  }

  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(text);
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
    a.download = markdownFilename(text, videoId);
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.metaKey && e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      copy();
    }
  }
</script>

<svelte:window {onscroll} {onkeydown} />

<div
  class="reading__progress"
  role="progressbar"
  aria-label="Reading progress"
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(progress * 100)}
>
  <div style:width="{progress * 100}%"></div>
</div>

<div class="reading">
  <header class="mast">
    <a class="mast__thumb" href="https://www.youtube.com/watch?v={videoId}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">
      {#if video}<img src={video.thumbnail} alt="" />{/if}
      <span class="mast__play"><Icon name="play" /></span>
    </a>
    <div class="mast__info">
      <p class="mast__source">
        {#if video}<span class="mast__channel">{video.channel}</span>{/if}
        <a href="https://www.youtube.com/watch?v={videoId}" target="_blank" rel="noopener">
          Watch the video on YouTube{#if video}<span class="mast__len wl-num">{duration(video.duration)}</span>{/if}<Icon name="arrow-up-right" class="wl-icon--sm" />
        </a>
      </p>
      <ul class="mast__facts" aria-label="Article details">
        {#if language}<li data-fact="language">{language}</li>{/if}
        <li data-fact="words">{stats.words.toLocaleString()} words</li>
        <li data-fact="time">{stats.minutes} min read</li>
      </ul>
    </div>
    <div class="mast__actions">
      <button type="button" class="wl-btn wl-btn--ghost wl-btn--sm" onclick={copy}>
        <Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copied' : 'Copy Markdown'}
        <span class="wl-kbd" aria-hidden="true">⌘⇧C</span>
      </button>
      <button type="button" class="wl-btn wl-btn--ghost wl-btn--sm" onclick={download}>
        <Icon name="download" />Download .md
      </button>
    </div>
  </header>

  {#if visualsOnly}
    <Callout tone="info" title="No speech in this video">
      This Article is written from the Frames and the video's description alone.
    </Callout>
  {/if}
  {#if cutOff}
    <Callout tone="warning" title="This Article is cut off">
      {cutOff} What was written is kept below.
      {#snippet action()}
        {#if failure}<p class="job__failure" role="alert">{failure}</p>{/if}
        <button
          type="button"
          class="wl-btn wl-btn--secondary wl-btn--sm"
          disabled={jobs.current?.status === 'running'}
          onclick={regenerate}
        >
          <Icon name="rotate-ccw" class="wl-icon--sm" />Regenerate
        </button>
      {/snippet}
    </Callout>
  {/if}

  <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
  <article class="wl-prose" data-size={prefs.size} aria-busy={writing} bind:this={article} onclick={openFrame}>{@html html}</article>

  {#if toc.length}
    <aside class="reading__toc">
      <nav class="wl-toc" aria-label="Table of contents">
        <div class="wl-toc__label">On this page <span class="wl-toc__progress wl-num">{Math.round(progress * 100)}%</span></div>
        <ol>
          {#each toc as entry (entry.id)}
            <li class:wl-toc__sub={entry.sub}>
              <a href="#{entry.id}" aria-current={current === entry.id ? 'true' : undefined}>{entry.title}</a>
            </li>
          {/each}
        </ol>
      </nav>
    </aside>
  {/if}
</div>

{#if writing && !following}
  <button
    type="button"
    class="wl-btn wl-btn--secondary reading__jump"
    onclick={() => {
      following = true;
      toEnd();
    }}
  >
    <Icon name="arrow-down" />Jump to latest
  </button>
{/if}

<Lightbox {videoId} frames={inline} bind:shown />
