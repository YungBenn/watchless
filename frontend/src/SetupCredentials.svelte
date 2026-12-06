<script lang="ts">
  import Icon from './Icon.svelte';

  let { checking, onCheck }: { checking: boolean; onCheck: () => void } = $props();

  const COMMANDS = [
    { caption: 'Sign in with your Anthropic account', shown: 'ant auth login', copy: 'ant auth login' },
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

<div class="wl-state setup" role="alert">
  <span class="wl-state__icon setup__icon"><Icon name="key-round" class="wl-icon--xl" /></span>
  <div class="setup__text">
    <h2 class="wl-state__title setup__title">Connect Claude to write the article</h2>
    <p class="wl-state__body setup__body">
      Writing needs Anthropic API credentials. Run one of these in Terminal, then check again.
    </p>
  </div>
  <div class="setup__commands">
    {#each COMMANDS as cmd, i (cmd.copy)}
      <span class="setup__caption" class:setup__caption--more={i > 0}>{cmd.caption}</span>
      <div class="setup__cmd">
        <span class="setup__prompt" aria-hidden="true">$</span>
        <code>{cmd.shown}</code>
        <button
          type="button"
          class="wl-btn wl-btn--ghost wl-btn--sm wl-btn--icon"
          aria-label={copied === cmd.copy ? 'Copied' : `Copy ${cmd.copy.trim()}`}
          onclick={() => copy(cmd.copy)}
        >
          <Icon name={copied === cmd.copy ? 'check' : 'copy'} class="wl-icon--sm" />
        </button>
      </div>
    {/each}
  </div>
  <div class="wl-state__actions setup__actions">
    <button type="button" class="wl-btn wl-btn--primary" disabled={checking} onclick={onCheck}>
      <Icon name="refresh-cw" class={checking ? 'wl-spinner' : ''} />
      <span>Check again</span>
    </button>
  </div>
</div>
