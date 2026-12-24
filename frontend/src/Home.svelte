<script lang="ts">
  import { STAGE_LABELS } from './lib/api';
  import { duration } from './lib/article';
  import { library } from './lib/library.svelte';
  import { ui } from './lib/ui.svelte';
  import ContinueStack from './ContinueStack.svelte';
  import Icon from './Icon.svelte';
  import Setup from './Setup.svelte';
  import SubmitPanel from './SubmitPanel.svelte';
  import TopBar from './TopBar.svelte';

  let { credentials, checking, onCheck }: { credentials: boolean; checking: boolean; onCheck: () => void } = $props();

  // An empty Library gets the first-run page: the pitch, and where read Videos will show up.
  let empty = $derived(library.loaded && !library.entries.length);
  let shelf = $derived(library.entries.filter((e) => !e.active));
</script>

<div class="page">
  <TopBar />
  <main id="main" tabindex="-1" class="home" class:first={empty}>
    {#if !credentials}
      <div class="home__setup"><Setup {checking} {onCheck} /></div>
    {:else}
      <div class="home__top">
        <section class="hero">
          <div class="hero__head">
            <p class="hero__kicker mono">YouTube → Article</p>
            <h1>Don't watch it.<br /><span class="marker">Read it.</span></h1>
            {#if empty}
              <p class="hero__lede">
                Paste a YouTube link and get the whole video as an Article: every point, example and number, timestamps
                that open the video, and the slides placed where they're discussed.
              </p>
            {/if}
          </div>
          <SubmitPanel />
          {#if empty}
            <p class="hero__empty">
              <Icon name="book" size={20} />
              <span>Your Library is empty. Every Video you read is kept here<span class="hero__key">, searchable with <span class="kbd">⌘K</span></span>.</span>
            </p>
          {/if}
        </section>
        {#if !empty}<ContinueStack />{/if}
      </div>

      {#if shelf.length}
        <section class="shelf" aria-labelledby="shelf-title">
          <div class="shelf__head">
            <h2 id="shelf-title">Recently read <span class="mono shelf__count">{shelf.length}</span></h2>
            <button type="button" onclick={() => (ui.rail = true)}>
              <span class="shelf__all">Open Library</span><span class="shelf__see">See all</span> →
            </button>
          </div>
          <ul>
            {#each shelf.slice(0, 4) as entry (entry.videoId)}
              <li>
                <button class="shelf__item" type="button" onclick={() => ui.open(entry.videoId)}>
                  <span class="thumb shelf__thumb">
                    <img src={entry.thumbnail} alt="" loading="lazy" />
                    <span class="thumb__len">{duration(entry.duration)}</span>
                  </span>
                  <span class="shelf__text">
                    <span class="shelf__title">{entry.title}</span>
                    <span class="shelf__meta">
                      {entry.channel}{#if entry.state === 'partial'}&nbsp;· Partial{:else if entry.nextStage}&nbsp;· Stopped before {STAGE_LABELS[entry.nextStage]}{/if}
                    </span>
                  </span>
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {/if}
  </main>
</div>

<style>
  .page {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }
  .home {
    flex: 1;
    padding: 72px 120px 48px;
    overflow-x: clip; /* a card sliding out of the Continue stack */
  }
  .home__setup {
    display: flex;
    justify-content: center;
    padding-top: 24px;
  }
  .home__top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 64px;
  }
  .hero {
    flex: 999 1 560px;
    min-width: 0;
    max-width: 760px;
    display: flex;
    flex-direction: column;
    gap: 40px;
  }
  .hero__head {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .hero__kicker {
    font-size: 13px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--sec);
  }
  h1 {
    font-size: 96px;
    line-height: 92px;
    font-weight: 600;
    letter-spacing: -0.045em;
  }
  .marker {
    display: inline-block;
    margin-top: 6px;
    padding: 0 14px 4px 10px;
    border-radius: 4px 10px 6px 12px;
    background: var(--hl);
    color: var(--on-hl);
    transform: rotate(-1.2deg);
    font-family: var(--serif);
    font-style: italic;
    font-weight: 400;
    letter-spacing: -0.02em;
  }
  .hero__lede {
    max-width: 560px;
    font-size: 18px;
    line-height: 28px;
    color: var(--sec);
  }
  .hero__empty {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 20px 0;
    border-top: 1px solid var(--line);
    color: var(--sec);
  }
  .hero__empty :global(svg) {
    flex-shrink: 0;
  }
  .hero__empty .kbd {
    color: var(--ink);
  }

  /* The first run: one centred column. */
  .first {
    padding-top: 96px;
  }
  .first .home__top {
    justify-content: center;
  }
  .first .hero {
    flex: 0 1 720px;
  }
  .first h1 {
    font-size: 88px;
    line-height: 86px;
  }

  .shelf {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding-top: 56px;
  }
  .shelf__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    font-size: 14px;
    font-weight: 500;
  }
  .shelf__count {
    padding-left: 4px;
    font-size: 12px;
    color: var(--mut);
  }
  .shelf__head button {
    border: 0;
    padding: 0;
    background: none;
    color: var(--sec);
  }
  .shelf__head button:hover {
    color: var(--ink);
  }
  .shelf__see {
    display: none;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 24px 32px;
  }
  li {
    flex: 1 1 240px;
    min-width: 0;
  }
  .shelf__item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0;
    border: 0;
    border-radius: 10px;
    background: none;
    text-align: left;
  }
  .shelf__thumb {
    width: 96px;
  }
  .shelf__text {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .shelf__title {
    font-size: 14px;
    line-height: 19px;
    font-weight: 500;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .shelf__item:hover .shelf__title {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .shelf__meta {
    font-size: 13px;
    color: var(--sec);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  @media (max-width: 1100px) {
    .home {
      padding: 56px 40px 48px;
    }
    h1 {
      font-size: 80px;
      line-height: 78px;
    }
  }
  @media (max-width: 720px) {
    .home,
    .first {
      padding: 36px 20px 48px;
    }
    .home__top {
      flex-direction: column;
      align-items: stretch;
      gap: 36px;
    }
    .hero {
      flex: none;
      gap: 28px;
    }
    .hero__head {
      gap: 16px;
    }
    .hero__kicker {
      font-size: 12px;
    }
    h1,
    .first h1 {
      font-size: 54px;
      line-height: 54px;
    }
    .marker {
      padding: 0 10px 3px 8px;
      border-radius: 3px 8px 5px 9px;
      transform: rotate(-1.5deg);
    }
    .hero__key {
      display: none;
    }
    .hero__lede {
      font-size: 16px;
      line-height: 25px;
    }
    .shelf {
      gap: 0;
      padding-top: 32px;
    }
    .shelf__head {
      padding-bottom: 12px;
    }
    .shelf__head button {
      height: 32px;
    }
    .shelf__all {
      display: none;
    }
    .shelf__see {
      display: inline;
    }
    ul {
      flex-direction: column;
      gap: 0;
    }
    li {
      flex: none;
      border-bottom: 1px solid var(--line);
    }
    li:nth-child(4) {
      display: none;
    }
    .shelf__item {
      padding: 12px 0;
    }
    .shelf__thumb {
      width: 80px;
    }
    .shelf__title {
      font-size: 15px;
      line-height: 20px;
    }
  }
</style>
