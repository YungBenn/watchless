<script lang="ts">
  /** The mark: five lines of text forming a play triangle, on the highlighter. */
  let { size = 22 }: { size?: number } = $props();
</script>

<svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64">
  <rect width="64" height="64" rx="16" fill="#E4FF3D" />
  <path d="M20 18h8M20 25h16M20 32h24M20 39h16M20 46h8" stroke="#0B0B0C" stroke-width="5" stroke-linecap="round" />
</svg>

<style>
  svg {
    display: block;
    flex-shrink: 0;
  }
</style>
