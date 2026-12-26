<script lang="ts">
  import type { Marker } from './MapView.svelte';
  import TrainingShell from './TrainingShell.svelte';
  import { describeArea, type AreaHit, type TrainingProps } from '../lib/training';

  let { regionId, onregion, onquit }: TrainingProps = $props();

  let hit = $state.raw<AreaHit | null>(null);
  const info = $derived(hit ? describeArea(hit.layer, hit.id) : null);
  const markers = $derived<Marker[]>(
    hit && info ? [{ point: hit.point, color: '#ffd23f', label: info.name, kind: hit.small ? 'target' : 'label' }] : [],
  );
</script>

<TrainingShell title="Entdecken" {regionId} {onregion} {onquit} highlight={hit} {markers} onpick={(h) => (hit = h)}>
  {#if info}
    <div class="name">{info.name}</div>
    <div class="hint">{info.hint}</div>
  {:else}
    <div class="hint">Tippe auf {regionId === 'usa' ? 'einen Bundesstaat' : 'ein Land'}, um den Namen zu sehen.</div>
  {/if}
</TrainingShell>
