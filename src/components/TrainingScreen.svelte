<script lang="ts">
  import MapView, { type Marker } from './MapView.svelte';
  import { getRegion, REGIONS } from '../lib/modes';
  import { describeArea, type AreaHit } from '../lib/training';
  import type { RegionId } from '../lib/types';

  interface Props {
    regionId: RegionId;
    onregion: (id: RegionId) => void;
    onquit: () => void;
  }
  let { regionId, onregion, onquit }: Props = $props();

  let map = $state<MapView>();
  let hit = $state.raw<AreaHit | null>(null);

  const region = $derived(getRegion(regionId));
  const info = $derived(hit ? describeArea(hit.layer, hit.id) : null);
  const markers = $derived<Marker[]>(
    hit && info ? [{ point: hit.point, color: '#ffd23f', label: info.name, kind: hit.small ? 'target' : 'label' }] : [],
  );

  function changeRegion(e: Event & { currentTarget: HTMLSelectElement }) {
    hit = null;
    onregion(e.currentTarget.value as RegionId);
  }
</script>

<div class="screen">
  <div class="map">
    {#key regionId}
      <MapView bind:this={map} view={region.view} highlight={hit} {markers} onpick={(h) => (hit = h)} />
    {/key}
  </div>

  <div class="top">
    <button class="icon" onclick={onquit} aria-label="Training beenden">✕</button>
    <div class="panel">
      <div class="meta">
        <span>Training</span>
        <select value={regionId} onchange={changeRegion} aria-label="Region">
          {#each REGIONS as r (r.id)}
            <option value={r.id}>{r.title}</option>
          {/each}
        </select>
      </div>
      <div aria-live="polite">
        {#if info}
          <div class="name">{info.name}</div>
          <div class="hint">{info.hint}</div>
        {:else}
          <div class="help">Tippe auf {regionId === 'usa' ? 'einen Bundesstaat' : 'ein Land'}, um den Namen zu sehen.</div>
        {/if}
      </div>
    </div>
  </div>

  <div class="zoom">
    <button class="icon" onclick={() => map?.zoomBy(2)} aria-label="Hineinzoomen">+</button>
    <button class="icon" onclick={() => map?.zoomBy(0.5)} aria-label="Herauszoomen">−</button>
  </div>
</div>

<style>
  .screen {
    position: relative;
    height: 100%;
    background: var(--bg);
  }
  .map {
    position: absolute;
    inset: 0;
  }
  .top {
    position: absolute;
    top: max(0.6rem, env(safe-area-inset-top));
    left: 0.6rem;
    right: 0.6rem;
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    pointer-events: none;
  }
  .top > * {
    pointer-events: auto;
  }
  .panel {
    flex: 1;
    min-width: 0;
    min-height: 6.6rem;
    max-width: 520px;
    margin: 0 auto;
    padding: 0.6rem 0.9rem 0.7rem;
    border-radius: 16px;
    background: var(--panel);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
  }
  .meta {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.8rem;
    font-size: 0.8rem;
    color: var(--muted);
  }
  select {
    /* mindestens 16px, sonst zoomt iOS beim Öffnen hinein */
    font: inherit;
    font-size: 1rem;
    font-weight: 600;
    min-width: 0;
    padding: 0.35rem 0.6rem;
    color: var(--text);
    background: #1d3a4e;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 10px;
  }
  .name {
    margin-top: 0.15rem;
    font-size: 1.6rem;
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .hint,
  .help {
    font-size: 0.9rem;
    color: var(--muted);
  }
  .help {
    margin-top: 0.5rem;
  }
  .icon {
    width: 44px;
    height: 44px;
    padding: 0;
    background: var(--panel);
    font-size: 1.2rem;
    flex: none;
  }
  .zoom {
    position: absolute;
    right: 0.6rem;
    bottom: max(0.8rem, env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
</style>
