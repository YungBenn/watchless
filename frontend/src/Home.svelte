<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getEntry, type LibraryDetail } from './lib/api';
  import { duration, inlineFrames, readingStats } from './lib/article';
  import { library } from './lib/library.svelte';
  import { ui } from './lib/ui.svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import SubmitPanel from './SubmitPanel.svelte';

  let { children }: { children?: Snippet } = $props();

  const STEPS: { icon: IconName; title: string; text: string }[] = [
    { icon: 'download', title: 'Download', text: 'The video at 720p, kept on your Mac only until it has been read.' },
    { icon: 'audio-lines', title: 'Transcribe', text: 'Whisper turns the audio into timed text on the Apple GPU. No captions needed.' },
    { icon: 'scan-eye', title: 'Analyze screens', text: 'A Frame at every scene change, so slides, code and charts are kept.' },
    { icon: 'pen-line', title: 'Write', text: 'Claude writes the Article with every point, and it streams in live.' },
  ];

  let shelf = $derived(library.entries.filter((e) => !e.active));

  // The newest finished Article, shown as a real excerpt: what Watchless makes, from your own Library.
  let latest = $state<LibraryDetail | null>(null);
  let latestId = $derived(shelf.find((e) => e.state === 'complete')?.videoId);
  $effect(() => {
    const id = latestId;
    if (!id) return void (latest = null);
    let live = true;
    getEntry(id)
      .then((e) => live && (latest = e))
      .catch(() => {});
    return () => {
      live = false;
    };
  });

  const TS = /\[(?:\d+:)?\d{1,2}:\d{2}\]/;
  const plain = (md: string) =>
    md
      .replace(/\[\[F\d+\]\]/g, '')
      .replace(/\[(?:\d+:)?\d{1,2}:\d{2}\]/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`>#]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  let excerpt = $derived.by(() => {
    if (!latest) return null;
    const lines = latest.article.split('\n');
    const title = plain(lines.find((l) => l.startsWith('# ')) ?? latest.title);
    const at = lines.findIndex((l) => l.startsWith('## '));
    const heading = at >= 0 ? lines[at] : '';
    const body = lines.slice(at + 1).find((l) => l.trim() && !/^(#|\[\[F|!|\||-{3})/.test(l.trim())) ?? '';
    const frame = inlineFrames(latest.article, latest.frames)[0];
    return {
      title,
      heading: plain(heading),
      stamp: heading.match(TS)?.[0].slice(1, -1) ?? null,
      body: plain(body),
      frame: frame ? `/api/library/${latest.videoId}/frames/${frame.file}` : null,
      minutes: readingStats(latest.article).minutes,
    };
  });

  function open(id: string) {
    library.open(id);
    if (!matchMedia('(min-width: 769px)').matches) ui.sidebar = false;
  }
</script>

<div class="home">
  <section class="home__hero" class:has-excerpt={!!excerpt}>
    <div class="home__intro">
      <h1 class="home__title">Don't watch it.<br /><em>Read it.</em></h1>
      <p class="home__lede">
        Paste a YouTube link and get the whole video as an Article: every point, example and number, timestamps that open the
        video, and the slides placed where they're discussed.
      </p>
      {@render children?.()}
      <SubmitPanel />
      <ul class="home__facts" aria-label="What to expect">
        <li><Icon name="audio-lines" class="wl-icon--sm" />Works without captions</li>
        <li><Icon name="scan-eye" class="wl-icon--sm" />Reads the screen too</li>
        <li><Icon name="pen-line" class="wl-icon--sm" />About 5 to 10 min for an hour of video</li>
      </ul>
    </div>

    {#if excerpt && latest}
      {@const id = latest.videoId}
      <div class="home__excerpt">
        <p class="home__kicker">Newest in your Library</p>
        <div class="excerpt" inert>
          {#if excerpt.frame}<img class="excerpt__frame" src={excerpt.frame} alt="" />{/if}
          <div class="excerpt__text">
            <p class="excerpt__meta">{latest.channel} · {excerpt.minutes} min read</p>
            <p class="excerpt__title">{excerpt.title}</p>
            {#if excerpt.heading}
              <p class="excerpt__heading">
                {excerpt.heading}{#if excerpt.stamp}<span class="wl-ts">{excerpt.stamp}</span>{/if}
              </p>
            {/if}
            {#if excerpt.body}<p class="excerpt__body">{excerpt.body}</p>{/if}
          </div>
        </div>
        <button class="wl-btn wl-btn--secondary home__continue" type="button" onclick={() => open(id)}>
          Continue reading <Icon name="arrow-right" />
        </button>
      </div>
    {/if}
  </section>

  {#if shelf.length}
    <section class="home__shelf" aria-labelledby="shelf-title">
      <div class="home__shelfhead">
        <h2 id="shelf-title">Your Library</h2>
        <span class="wl-num">{shelf.length}</span>
      </div>
      <ul class="shelf">
        {#each shelf.slice(0, 8) as entry (entry.videoId)}
          <li>
            <button class="shelf__card" type="button" onclick={() => open(entry.videoId)}>
              <span class="shelf__thumb">
                <img src={entry.thumbnail} alt="" loading="lazy" />
                <span class="wl-thumb__time">{duration(entry.duration)}</span>
              </span>
              <span class="shelf__title">{entry.title}</span>
              <span class="shelf__meta">
                <span>{entry.channel}</span>
                {#if entry.state !== 'complete'}<span class="shelf__state is-{entry.state}">{entry.state}</span>{/if}
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {:else}
    <section class="home__how" aria-labelledby="how-title">
      <h2 id="how-title" class="home__kicker">How a video becomes an Article</h2>
      <ol class="how">
        {#each STEPS as step, i (step.title)}
          <li>
            <span class="how__icon"><Icon name={step.icon} /></span>
            <span class="how__n wl-num">{i + 1}</span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </li>
        {/each}
      </ol>
    </section>
  {/if}
</div>
