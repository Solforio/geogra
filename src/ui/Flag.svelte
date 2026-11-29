<script lang="ts">
  import { flagUrl } from './flag';

  let { id, alt = '', prompt = false }: { id: string; alt?: string; prompt?: boolean } = $props();
</script>

<img
  class="flag"
  src={flagUrl(id)}
  {alt}
  loading="lazy"
  decoding="async"
  width="320"
  height="240"
  data-prompt-flag={prompt ? '' : undefined}
/>
