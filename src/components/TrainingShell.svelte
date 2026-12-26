<script lang="ts">
  import type { ComponentProps, Snippet } from 'svelte';
  import MapView from './MapView.svelte';
  import { getRegion, REGIONS } from '../lib/modes';
  import type { RegionId } from '../lib/types';

  /** Gemeinsamer Aufbau aller Trainingsarten: Karte, Kopfzeile mit Regionswahl, Zoom und Bereich unten. */
  interface Props extends Omit<ComponentProps<typeof MapView>, 'view' | 'pixelMarkers'> {
    title: string;
    regionId: RegionId;
    onregion: (id: RegionId) => void;
    onquit: () => void;
    children: Snippet;
    bottom?: Snippet;
  }
  let { title, regionId, onregion, onquit, children, bottom, ...mapProps }: Props = $props();

  let map = $state<MapView>();
</script>

<div class="screen">
  <div class="map">
    <MapView bind:this={map} {...mapProps} view={getRegion(regionId).view} pixelMarkers />
  </div>

  <div class="top">
    <button class="icon" onclick={onquit} aria-label="Zurück zum Trainingsmenü">✕</button>
    <div class="panel">
      <div class="meta">
        <span>{title}</span>
        <select value={regionId} onchange={(e) => onregion(e.currentTarget.value as RegionId)} aria-label="Region">
          {#each REGIONS as r (r.id)}
            <option value={r.id}>{r.title}</option>
          {/each}
        </select>
      </div>
      <div aria-live="polite">{@render children()}</div>
    </div>
  </div>

  <div class="bottom">
    <div class="zoom">
      <button class="icon" onclick={() => map?.zoomBy(2)} aria-label="Hineinzoomen">+</button>
      <button class="icon" onclick={() => map?.zoomBy(0.5)} aria-label="Herauszoomen">−</button>
    </div>
    {#if bottom}<div class="sheet">{@render bottom()}</div>{/if}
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
  .top,
  .bottom {
    position: absolute;
    left: 0.6rem;
    right: 0.6rem;
    display: flex;
    gap: 0.5rem;
    pointer-events: none;
  }
  .top {
    top: max(0.6rem, env(safe-area-inset-top));
    align-items: flex-start;
  }
  .bottom {
    bottom: max(0.8rem, env(safe-area-inset-bottom));
    flex-direction: column;
  }
  .top > *,
  .zoom > *,
  .sheet {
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
  .meta span {
    white-space: nowrap;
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
  .panel :global(.name) {
    margin-top: 0.15rem;
    font-size: 1.6rem;
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .panel :global(.hint) {
    font-size: 0.9rem;
    color: var(--muted);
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
    align-self: flex-end;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .sheet {
    width: 100%;
    max-width: 520px;
    margin: 0 auto;
    padding: 0.7rem;
    border-radius: 18px;
    background: var(--panel);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .sheet :global(p) {
    margin: 0;
    text-align: center;
  }
  .sheet :global(.good) {
    color: var(--ok);
    font-weight: 700;
  }
  .sheet :global(.bad) {
    color: #ffd23f;
    font-weight: 700;
  }
</style>
