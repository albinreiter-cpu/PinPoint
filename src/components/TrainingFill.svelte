<script lang="ts">
  import { untrack } from 'svelte';
  import type { Marker } from './MapView.svelte';
  import TrainingShell from './TrainingShell.svelte';
  import { getRegion, targetPool } from '../lib/modes';
  import { recordAnswer, requeue, shuffle } from '../lib/practice';
  import { loadFill, saveFill } from '../lib/storage';
  import { areaMarker, describeArea, type AreaHit, type TrainingProps } from '../lib/training';
  import type { Target } from '../lib/types';

  let { regionId, onregion, onquit }: TrainingProps = $props();

  // Der Bildschirm wird pro Region neu aufgebaut, die Region ändert sich hier also nicht.
  const region = untrack(() => getRegion(regionId));
  const pool = targetPool(region.id, 'areas', 'medium');
  const saved = loadFill(region.id);

  let found = $state.raw(saved.found);
  let missed = $state.raw(saved.missed);
  let queue = $state.raw<Target[]>(shuffle(pool.filter((t) => !saved.found.includes(t.id))));
  let message = $state.raw<{ text: string; good: boolean } | null>(null);
  let marker = $state.raw<Marker | null>(null);
  /** Lösung wird gezeigt. */
  let shown = $state(false);

  const target = $derived<Target | undefined>(queue[0]);
  const filled = $derived(pool.filter((t) => found.includes(t.id)).map((t) => t.area!.id));

  const save = () => saveFill(region.id, { found, missed });

  function miss(t: Target) {
    if (missed.includes(t.id)) return;
    missed = [...missed, t.id];
    recordAnswer(t.id, false);
    save();
  }

  function pick(hit: AreaHit | null) {
    if (!hit || !target || shown) return;
    if (hit.id !== target.area!.id) {
      message = { text: `Das ist ${describeArea(hit.layer, hit.id).name}. Versuch es noch einmal.`, good: false };
      marker = null;
      return miss(target);
    }
    if (!missed.includes(target.id)) recordAnswer(target.id, true);
    message = { text: `Richtig: ${target.name}`, good: true };
    marker = { point: hit.point, color: '#4cc38a', label: target.name, kind: 'label' };
    found = [...found, target.id];
    queue = queue.slice(1);
    save();
  }

  function show() {
    if (!target) return;
    miss(target);
    message = null;
    marker = areaMarker(target);
    shown = true;
  }

  function next() {
    queue = requeue(queue);
    marker = null;
    shown = false;
  }

  function restart() {
    found = [];
    missed = [];
    queue = shuffle(pool);
    message = null;
    marker = null;
    save();
  }
</script>

<TrainingShell
  title="Karte füllen"
  {regionId}
  {onregion}
  {onquit}
  {filled}
  prefer={target?.area!.id}
  highlight={shown ? (target?.area ?? null) : null}
  markers={marker ? [marker] : []}
  fitKey={shown ? `${target?.id}` : null}
  onpick={pick}
>
  {#if target}
    <div class="name">{target.name}</div>
    <div class="hint">{found.length} von {pool.length} gefunden</div>
  {:else}
    <div class="name">Karte voll!</div>
    <div class="hint">{pool.length - missed.length} von {pool.length} auf Anhieb gewusst</div>
  {/if}

  {#snippet bottom()}
    {#if message}<p class={message.good ? 'good' : 'bad'}>{message.text}</p>{/if}
    {#if !target}
      <button class="primary" onclick={restart}>Noch einmal</button>
    {:else if shown}
      <p>{target.name} kommt später noch einmal dran.</p>
      <button class="primary" onclick={next}>Weiter</button>
    {:else}
      <button onclick={show}>Weiß ich nicht, zeig es mir</button>
    {/if}
  {/snippet}
</TrainingShell>
