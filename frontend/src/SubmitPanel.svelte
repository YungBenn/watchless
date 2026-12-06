<script lang="ts">
  import { ApiError } from './lib/api';
  import { job } from './lib/job.svelte';
  import Icon from './Icon.svelte';

  let url = $state('');
  let error = $state('');
  let busy = $state(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = '';
    try {
      await job.start(url);
      url = '';
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Watchless could not be reached. Check that the server is running.';
    } finally {
      busy = false;
    }
  }
</script>

<form class="wl-url-wrap" class:is-error={error} class:is-loading={busy} onsubmit={submit}>
  <div class="wl-url">
    <Icon name="link" class="wl-url__icon wl-icon--lg" />
    <input
      class="wl-url__field"
      type="url"
      required
      aria-label="YouTube link"
      aria-invalid={error ? 'true' : undefined}
      aria-describedby="url-help"
      placeholder="Paste a YouTube link…"
      bind:value={url}
      oninput={() => (error = '')}
    />
    <div class="wl-url__actions">
      <button class="wl-btn wl-btn--primary wl-btn--lg" type="submit" disabled={busy} aria-busy={busy}>
        Read it <Icon name="arrow-right" />
      </button>
    </div>
  </div>
  <p class="wl-url__help" id="url-help" role={error ? 'alert' : undefined}>
    {#if error}
      <Icon name="circle-alert" /> {error}
    {:else}
      Works without captions. Long videos take a few minutes.
    {/if}
  </p>
</form>
