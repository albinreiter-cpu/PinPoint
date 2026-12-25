<script lang="ts">
  import type { Snippet } from 'svelte';
  import { categoriesFor, DIFFICULTIES, getDifficulty, getRegion, REGIONS, targetPool, validConfig } from '../lib/modes';
  import type { RoomConfig } from '../lib/online/room';

  interface Props {
    config: RoomConfig;
    onchange: (config: RoomConfig) => void;
    /** Weitere Abschnitte vor der Rundenzahl. */
    children?: Snippet;
  }
  let { config, onchange, children }: Props = $props();

  const regionObj = $derived(getRegion(config.region));
  const categories = $derived(categoriesFor(config.region));
  const difficultyObj = $derived(getDifficulty(config.difficulty));
  const poolSize = $derived(targetPool(config.region, config.category, config.difficulty).length);

  const set = (change: Partial<RoomConfig>) => onchange(validConfig({ ...config, ...change }));
</script>

<section>
  <h2>Region</h2>
  <div class="chips">
    {#each REGIONS as r (r.id)}
      <button class={{ selected: config.region === r.id }} onclick={() => set({ region: r.id })}>{r.title}</button>
    {/each}
  </div>
</section>

<section>
  <h2>Was wird gesucht?</h2>
  <div class="chips">
    {#each categories as c (c.id)}
      <button class={{ selected: config.category === c.id }} onclick={() => set({ category: c.id })}>{c.title(regionObj)}</button>
    {/each}
  </div>
</section>

<section>
  <h2>Schwierigkeit</h2>
  <div class="seg">
    {#each DIFFICULTIES as d (d.id)}
      <button class={{ selected: config.difficulty === d.id }} onclick={() => set({ difficulty: d.id })}>{d.title}</button>
    {/each}
  </div>
  <p class="note">{difficultyObj.description} · {poolSize} Ziele</p>
</section>

{@render children?.()}

<section>
  <h2>Runden</h2>
  <div class="seg">
    {#each [5, 10, 15] as n (n)}
      <button class={{ selected: config.rounds === n }} onclick={() => set({ rounds: n })}>{n}</button>
    {/each}
  </div>
</section>

<style>
  h2 {
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
    margin: 0 0 0.55rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  .chips button {
    padding: 0.6rem 0.9rem;
    border: 2px solid transparent;
  }
  .selected {
    border-color: var(--accent) !important;
    background: rgba(255, 90, 78, 0.18);
  }
  .seg {
    display: flex;
    gap: 0.45rem;
  }
  .seg button {
    flex: 1;
    border: 2px solid transparent;
    padding: 0.75rem 0.5rem;
  }
  .note {
    margin: 0.5rem 0 0;
    font-size: 0.85rem;
    color: var(--muted);
  }
</style>
