<script lang="ts">
  import Icon from './Icon.svelte';

  /** Missing Anthropic credentials: the commands that fix it, and a check. `compact` sits inside a stopped Job. */
  let { checking, onCheck, compact = false }: { checking: boolean; onCheck: () => void; compact?: boolean } = $props();

  const COMMANDS = [
    { caption: 'Sign in with the Anthropic CLI', shown: 'ant auth login', copy: 'ant auth login' },
    {
      caption: 'Or set an API key, then restart Watchless from the same Terminal',
      shown: 'export ANTHROPIC_API_KEY=sk-ant-…',
      copy: 'export ANTHROPIC_API_KEY=',
    },
  ];

  let copied = $state('');
  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    copied = text;
    setTimeout(() => copied === text && (copied = ''), 1500);
  }
</script>

<section class="setup" class:compact role="alert" aria-labelledby="setup-title">
  {#if !compact}<span class="setup__icon"><Icon name="key" size={24} /></span>{/if}
  <div class="setup__text">
    <svelte:element this={compact ? 'h2' : 'h1'} class="setup__title" id="setup-title">Connect Claude to write the article</svelte:element>
    <p>
      Writing needs Anthropic API credentials, separate from a claude.ai subscription. Run one of these in Terminal, then
      check again. Downloading and transcribing work without it.
    </p>
  </div>
  <div class="setup__cmds">
    {#each COMMANDS as cmd (cmd.copy)}
      <div class="setup__cmd">
        <p class="setup__caption">{cmd.caption}</p>
        <div class="setup__line">
          <span class="mono setup__prompt" aria-hidden="true">$</span>
          <code class="mono">{cmd.shown}</code>
          <button type="button" aria-label={copied === cmd.copy ? 'Copied' : `Copy ${cmd.copy.trim()}`} onclick={() => copy(cmd.copy)}>
            {copied === cmd.copy ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    {/each}
  </div>
  <div class="setup__check">
    <button class="btn" class:btn--sm={compact} type="button" disabled={checking} onclick={onCheck}>
      <Icon name="refresh" />Check again
    </button>
    <p class="setup__status">{checking ? 'Looking for credentials' : 'No credentials found yet'}</p>
  </div>
</section>

<style>
  .setup {
    width: 100%;
    max-width: 600px;
    display: flex;
    flex-direction: column;
    gap: 28px;
  }
  .setup.compact {
    gap: 20px;
    padding-top: 24px;
    border-top: 1px solid var(--line);
  }
  .setup__icon {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--hl);
    color: var(--on-hl);
    box-shadow: inset 0 0 0 1.5px var(--on-hl);
  }
  .setup__text {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .setup__title {
    font-size: 44px;
    line-height: 48px;
    font-weight: 600;
    letter-spacing: -0.035em;
  }
  .compact .setup__title {
    font-size: 20px;
    line-height: 26px;
    letter-spacing: -0.01em;
  }
  .setup__text p {
    font-size: 17px;
    line-height: 27px;
    color: var(--sec);
  }
  .compact .setup__text p {
    font-size: 15px;
    line-height: 23px;
  }
  .setup__cmds {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .setup__cmd {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .setup__caption {
    font-size: 13px;
    color: var(--sec);
  }
  .setup__line {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 52px;
    padding: 0 8px 0 18px;
    border-radius: 12px;
    border: 1px solid var(--code-line);
    background: #141416;
    color: #ededef;
  }
  .setup__prompt {
    font-size: 14px;
    color: #8b8b93;
  }
  code {
    flex: 1;
    min-width: 0;
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .setup__line button {
    height: 36px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid #3a3a3f;
    background: transparent;
    color: #ededef;
    font-size: 13px;
    font-weight: 500;
  }
  .setup__line button:hover {
    background: #222226;
  }
  .setup__line button:focus-visible {
    outline-color: var(--hl);
  }
  .setup__check {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }
  .setup__status {
    font-size: 14px;
    color: var(--sec);
  }
  @media (max-width: 720px) {
    .setup__title {
      font-size: 32px;
      line-height: 36px;
    }
  }
</style>
