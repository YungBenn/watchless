<script lang="ts">
  import type { LibraryDetail } from './lib/api';
  import { duration, markdownFilename, readingStats, splitTitle, type TocEntry } from './lib/article';
  import { job as jobs } from './lib/job.svelte';
  import { prefs, type FontSize } from './lib/prefs.svelte';
  import { readPosition, saveReadPosition } from './lib/progress';
  import { swipeDown } from './lib/swipe';
  import { ui } from './lib/ui.svelte';
  import Icon from './Icon.svelte';
  import Article from './Article.svelte';
  import RegenerateDialog from './RegenerateDialog.svelte';
  import TopBar from './TopBar.svelte';

  /** An Article from the Library: contents on the left, facts on the right, and where it was left off. */
  let { entry }: { entry: LibraryDetail } = $props();
  const SEP = ' · ';

  let videoId = $derived(entry.videoId);
  let title = $derived(splitTitle(entry.article).title || entry.title);
  let stats = $derived(readingStats(entry.article));
  let language = $derived(entry.language ? new Intl.DisplayNames(undefined, { type: 'language' }).of(entry.language) : null);
  let watch = $derived(`https://www.youtube.com/watch?v=${videoId}`);
  // A Regenerate of this Article runs while the old one stays readable here.
  let rewriting = $derived(jobs.current?.videoId === videoId && jobs.current.kind === 'regenerate' && jobs.current.status === 'running');

  let toc = $state<TocEntry[]>([]);
  let el = $state<HTMLElement>();

  // How far through the Article, and the last section heading passed; remembered for the start page.
  let progress = $state(0);
  let current = $state('');
  let saved = '';
  function onscroll() {
    if (!el) return;
    const box = el.getBoundingClientRect();
    const total = box.height - window.innerHeight;
    progress = total > 0 ? Math.min(1, Math.max(0, -box.top / total)) : box.bottom <= window.innerHeight ? 1 : 0;
    const passed = [...el.querySelectorAll('h2[id], h3[id]')].filter((h) => h.getBoundingClientRect().top <= 120);
    current = passed.at(-1)?.id ?? '';
    const key = `${Math.round(progress * 100)}|${current}`;
    if (key !== saved && saved) saveReadPosition(videoId, progress, current);
    saved = key;
  }

  // Opening an Article goes back to the section it was left at.
  $effect(() => {
    if (!el) return;
    const at = readPosition(videoId);
    requestAnimationFrame(() => {
      if (at && at.pct < 0.98 && at.section) document.getElementById(at.section)?.scrollIntoView();
      onscroll();
    });
  });

  const SIZES: { value: FontSize; label: string; px: number; short: string }[] = [
    { value: '17', label: 'Small text', px: 13, short: 'S' },
    { value: '19', label: 'Medium text', px: 15, short: 'M' },
    { value: '21', label: 'Large text', px: 17, short: 'L' },
  ];
  let size = $derived(SIZES.find((s) => s.value === prefs.size)!);
  const cycleSize = () => prefs.setSize(SIZES[(SIZES.indexOf(size) + 1) % SIZES.length].value);

  let dialog = $state<RegenerateDialog>();
  const regenerate = () => dialog?.ask(videoId);

  // The less used actions: a menu under the top bar, a bottom sheet on phones. It closes first, so
  // focus goes back to the button that opened it.
  let more = $state<HTMLElement>();
  const pick = (action: () => void) => () => {
    more?.hidePopover();
    action();
  };

  let copied = $state(false);
  let timer: ReturnType<typeof setTimeout>;
  async function copy() {
    await navigator.clipboard.writeText(entry.article);
    copied = true;
    clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 2200);
  }
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([entry.article], { type: 'text/markdown' }));
    a.download = markdownFilename(entry.article, videoId);
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.metaKey && e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      copy();
    }
  }

  let sheet = $state<HTMLDialogElement>();
  /** The contents open at the section being read. */
  function contents() {
    sheet?.showModal();
    const here = sheet?.querySelector<HTMLElement>('.is-current');
    if (sheet && here) sheet.scrollTop = here.offsetTop - sheet.clientHeight / 2;
  }
  function jump(id: string) {
    sheet?.close();
    document.getElementById(id)?.scrollIntoView();
  }
  let pastIndex = $derived(toc.findIndex((t) => t.id === current));
</script>

<svelte:window {onscroll} {onkeydown} />

<div class="reading">
  <TopBar {title} library={false} sticky>
    {#snippet actions()}
      <div class="sizes wide" role="group" aria-label="Font size">
        {#each SIZES as s (s.value)}
          <button type="button" aria-label={s.label} aria-pressed={prefs.size === s.value} style:font-size="{s.px}px" onclick={() => prefs.setSize(s.value)}>Aa</button>
        {/each}
      </div>
      <a class="pill pill--solid" href={watch} target="_blank" rel="noopener">Open video ↗</a>
      <button class="pill pill--icon mid" type="button" aria-label="More actions" popovertarget="more"><Icon name="more" /></button>
    {/snippet}
    {#snippet below()}
      <div class="progress" role="progressbar" aria-label="Reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress * 100)}>
        <div style:width="{progress * 100}%"></div>
      </div>
    {/snippet}
  </TopBar>

  {#if rewriting && jobs.status}
    <div class="rewrite" role="status">
      <span class="mono">{jobs.status.text}</span>
      <span>Rewriting this Article. The current one stays here until the new one is complete.</span>
      <button type="button" onclick={() => (ui.view = 'job')}>See progress →</button>
    </div>
  {/if}

  <main id="main" tabindex="-1" class="reading__main">
    {#if toc.length}
      <nav class="toc" aria-label="Contents">
        <p class="label toc__label">Contents · {stats.minutes} min</p>
        {#each toc as t, i (t.id)}
          <a
            href="#{t.id}"
            class:sub={t.sub}
            class:past={i < pastIndex}
            aria-current={current === t.id ? 'true' : undefined}
            onclick={(e) => {
              e.preventDefault();
              jump(t.id);
            }}>{t.title}</a
          >
        {/each}
      </nav>
    {/if}

    <div class="col">
      <Article {videoId} markdown={entry.article} frames={entry.frames} bind:toc bind:el>
        {#snippet head()}
          <p class="facts">
            {entry.channel}<span class="sep">{SEP}</span><span class="mono">{duration(entry.duration)}</span>{#if language}<span class="sep">{SEP}</span>{language}{/if}<span class="sep">{SEP}</span>{stats.minutes} min read
          </p>
          {#if entry.visualsOnly}
            <p class="notice" role="note" aria-label="No speech in this video">
              <strong>Visuals-only Article.</strong> This Video has no speech, so the Article was written from its {entry.frames.length}
              Frames and its description alone.
            </p>
          {/if}
        {/snippet}
      </Article>
      {#if entry.partial}
        <div class="cutoff" role="note" aria-label="This Article is cut off">
          <p><strong>The writing stopped here.</strong> This is a Partial Article: Claude stopped before the end of the Video.</p>
          <button class="btn btn--sm" type="button" disabled={jobs.current?.status === 'running'} onclick={regenerate}>Regenerate</button>
        </div>
      {/if}
    </div>

    <aside class="about" aria-label="About this video">
      <p class="label">About this video</p>
      <dl>
        <dt>Channel</dt><dd>{entry.channel}</dd>
        <dt>Length</dt><dd class="mono">{duration(entry.duration)}</dd>
        {#if language}<dt>Language</dt><dd>{language}</dd>{/if}
        <dt>Words</dt><dd class="mono">{stats.words.toLocaleString()}</dd>
        <dt>Frames</dt><dd class="mono">{entry.frames.length}</dd>
      </dl>
      <hr />
      <p class="about__keys"><span class="mono">⌘⇧C</span> copies the Article as Markdown. <span class="mono">?</span> shows every shortcut.</p>
    </aside>
  </main>

  <nav class="tools" aria-label="Reading tools">
    {#if toc.length}<button type="button" onclick={contents}>Contents</button>{/if}
    <button type="button" aria-label="Text size, now {size.label.replace(' text', '')}" onclick={cycleSize}>Aa <span class="mono tools__size">{size.short}</span></button>
    <button type="button" onclick={copy}>{copied ? 'Copied' : 'Copy'}</button>
    <button class="tools__more" type="button" aria-label="More actions" popovertarget="more"><Icon name="more" size={18} /></button>
  </nav>

  <div class="dialog more" id="more" popover role="group" aria-label="Article actions" bind:this={more} {@attach swipeDown()}>
    <button class="mid" type="button" onclick={pick(copy)}>Copy Markdown <span class="kbd" aria-hidden="true">⌘⇧C</span></button>
    <button type="button" onclick={pick(download)}>Download .md</button>
    <button type="button" disabled={jobs.current?.status === 'running'} onclick={pick(regenerate)}>Regenerate</button>
    <button class="mid" type="button" onclick={pick(() => (ui.shortcuts = true))}>Keyboard shortcuts <span class="kbd" aria-hidden="true">?</span></button>
  </div>

  <RegenerateDialog bind:this={dialog} />

  <dialog class="dialog sheet" bind:this={sheet} aria-labelledby="sheet-title" closedby="any" {@attach swipeDown()}>
    <div class="sheet__head">
      <h2 id="sheet-title">Contents <span class="mono sheet__min">{stats.minutes} min</span></h2>
      <button class="sheet__done" type="button" onclick={() => sheet?.close()}>Done</button>
    </div>
    {#each toc as t, i (t.id)}
      <button class="sheet__item" class:is-current={current === t.id} class:past={i < pastIndex} type="button" onclick={() => jump(t.id)}>
        <span class="mono sheet__num">{String(i + 1).padStart(2, '0')}</span>
        <span class="sheet__title">{t.title}</span>
        {#if t.at}<span class="mono sheet__num">{t.at}</span>{/if}
      </button>
    {/each}
  </dialog>

  {#if copied}
    <div class="toast" role="status"><span class="toast__dot"></span>Copied the Article as Markdown</div>
  {/if}
</div>

<style>
  .reading {
    min-height: 100vh;
  }
  .sizes {
    display: flex;
    gap: 2px;
    padding: 3px;
    border-radius: 999px;
    background: var(--surf);
  }
  .sizes button {
    height: 30px;
    padding: 0 11px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--sec);
    font-weight: 500;
  }
  .sizes button[aria-pressed='true'] {
    background: light-dark(var(--raise), var(--dash)); /* dark --raise is the track's own colour */
    color: var(--ink);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
  }
  .more button {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 40px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--ink);
    font-size: 14px;
    text-align: left;
  }
  .more button:hover:not(:disabled) {
    background: var(--sel);
  }
  .more button:disabled {
    opacity: 0.45;
  }
  @media (min-width: 721px) {
    /* Right-aligned with its button, which sits left of the theme switch in the sticky bar. */
    .more {
      inset: 58px 84px auto auto;
      width: 240px;
      margin: 0;
      padding: 6px;
      border-radius: 14px;
      transform-origin: calc(100% - 18px) 0; /* its button */
    }
    .more:not(:popover-open) {
      scale: 0.92;
      translate: none;
    }
    @starting-style {
      .more:popover-open {
        scale: 0.92;
        translate: none;
      }
    }
    .more::backdrop {
      background: none;
      backdrop-filter: none;
    }
  }
  .progress {
    height: 3px;
    background: var(--surf);
  }
  .progress div {
    height: 3px;
    background: var(--progress);
  }

  .rewrite {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    flex-wrap: wrap;
    padding: 10px 40px;
    background: var(--hl);
    color: var(--on-hl);
    font-size: 14px;
  }
  .rewrite .mono {
    font-size: 12px;
    font-weight: 500;
  }
  .rewrite button {
    border: 0;
    padding: 0;
    background: none;
    color: var(--on-hl);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .reading__main {
    display: flex;
    justify-content: space-between;
    gap: 48px 64px;
    max-width: 1440px;
    margin: 0 auto;
    padding: 56px 40px 96px;
  }
  .toc,
  .about {
    position: sticky;
    top: 96px;
    align-self: flex-start;
    max-height: calc(100vh - 120px);
    overflow-y: auto;
  }
  .toc {
    flex: 1 1 220px;
    max-width: 260px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .toc__label {
    margin-bottom: 12px;
  }
  .toc a {
    padding: 7px 0 7px 14px;
    border-left: 2px solid var(--line);
    font-size: 14px;
    line-height: 19px;
    color: var(--ink);
    text-decoration: none;
  }
  .toc a.sub {
    padding-left: 26px;
    font-size: 13px;
  }
  .toc a.past {
    color: var(--mut);
  }
  .toc a:hover {
    color: var(--ink);
    border-left-color: var(--faint);
  }
  .toc a[aria-current='true'] {
    border-left-color: var(--progress);
    font-weight: 600;
    color: var(--ink);
  }
  .col {
    flex: 999 1 560px;
    min-width: 0;
    max-width: 680px;
  }
  .facts {
    font-size: 14px;
    color: var(--sec);
  }
  .facts .mono {
    font-size: 13px;
  }
  .sep {
    color: var(--faint);
  }
  .notice {
    padding: 12px 16px;
    border-radius: 12px;
    background: var(--surf);
    font-size: 14px;
    line-height: 21px;
    color: var(--sec);
  }
  .notice strong,
  .cutoff strong {
    color: var(--ink);
    font-weight: 600;
  }
  .cutoff {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    margin-top: 24px;
    padding: 18px 20px;
    border-radius: 12px;
    border: 1px dashed var(--dash);
  }
  .cutoff p {
    flex: 1 1 260px;
    font-size: 14px;
    line-height: 21px;
    color: var(--sec);
  }
  .about {
    flex: 1 1 220px;
    max-width: 240px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  dl {
    margin: 0;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 12px 16px;
    font-size: 13px;
  }
  dt {
    color: var(--sec);
  }
  dd {
    margin: 0;
    text-align: right;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  dd.mono {
    font-weight: 400;
  }
  hr {
    width: 100%;
    margin: 0;
    border: 0;
    height: 1px;
    background: var(--line);
  }
  .about__keys {
    font-size: 13px;
    line-height: 20px;
    color: var(--sec);
  }
  .about__keys .mono {
    font-size: 12px;
    color: var(--ink);
  }

  .tools {
    display: none;
  }
  .toast {
    position: fixed;
    left: 50%;
    bottom: 32px;
    z-index: 30;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 16px;
    border-radius: 999px;
    background: var(--ink);
    color: var(--bg);
    font-size: 14px;
    font-weight: 500;
    white-space: nowrap;
    transition: 200ms var(--ease);
    transition-property: opacity, translate;
  }
  @starting-style {
    .toast {
      opacity: 0;
      translate: 0 12px;
    }
  }
  .toast__dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--hl);
  }

  .sheet {
    max-height: 80dvh;
  }
  .sheet__head {
    position: sticky;
    top: 0;
    background: var(--raise);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 10px;
  }
  .sheet h2 {
    font-size: 18px;
  }
  .sheet__min {
    padding-left: 4px;
    font-size: 12px;
    font-weight: 400;
    color: var(--mut);
  }
  .sheet__done {
    height: 44px;
    padding: 0 14px;
    border: 0;
    border-radius: 10px;
    background: var(--surf);
    font-size: 14px;
    font-weight: 500;
  }
  .sheet__item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 0 12px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--ink);
    font-size: 15px;
    text-align: left;
  }
  .sheet__item.past {
    color: var(--mut);
  }
  .sheet__item.is-current {
    background: var(--surf);
    font-weight: 600;
  }
  .sheet__title {
    flex: 1;
  }
  .sheet__num {
    flex-shrink: 0;
    min-width: 22px;
    font-size: 12px;
    color: var(--mut);
  }

  @media (max-width: 1240px) {
    .about {
      display: none;
    }
    .reading__main {
      justify-content: center;
    }
  }
  @media (max-width: 1000px) {
    .toc,
    .wide {
      display: none;
    }
    .col {
      max-width: 680px;
    }
    .reading__main {
      padding-bottom: 140px;
    }
    .tools {
      position: fixed;
      left: 50%;
      bottom: 28px;
      z-index: 20;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 4px;
      border-radius: 999px;
      background: var(--ink);
      color: var(--bg);
      box-shadow: 0 12px 32px -12px rgba(0, 0, 0, 0.45);
    }
    .tools button {
      height: 44px;
      padding: 0 16px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font-size: 14px;
      font-weight: 500;
      white-space: nowrap;
    }
    .tools button:active {
      opacity: 0.6;
    }
    .tools button:focus-visible {
      outline-color: var(--hl);
      outline-offset: -2px;
    }
    .tools__size {
      font-size: 11px;
      opacity: 0.7;
    }
    .toast {
      bottom: 96px;
    }
  }
  @media (min-width: 721px) {
    .tools .tools__more {
      display: none;
    }
  }
  @media (max-width: 720px) {
    .mid,
    .more .mid {
      display: none;
    }
    .more button {
      min-height: 48px;
      font-size: 16px;
    }
    .tools .tools__more {
      display: inline-flex;
      align-items: center;
    }
    .reading__main {
      padding: 28px 20px 120px;
    }
    .rewrite {
      padding: 10px 20px;
      justify-content: flex-start;
    }
    .facts {
      font-size: 13px;
    }
  }
</style>
