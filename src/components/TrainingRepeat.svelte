<script lang="ts">
  import { untrack } from 'svelte';
  import type { Marker } from './MapView.svelte';
  import TrainingShell from './TrainingShell.svelte';
  import { measureGuess } from '../lib/game.svelte';
  import { recenterAcrossSeam } from '../lib/geo';
  import { getRegion } from '../lib/modes';
  import { isKnown, mistakesIn, recordAnswer, requeue } from '../lib/practice';
  import { formatKm } from '../lib/scoring';
  import { loadMistakes } from '../lib/storage';
  import type { AreaHit, TrainingProps } from '../lib/training';
  import type { LatLon, Target } from '../lib/types';

  let { regionId, onregion, onquit }: TrainingProps = $props();

  // Der Bildschirm wird pro Region neu aufgebaut, die Region ändert sich hier also nicht.
  const region = untrack(() => getRegion(regionId));

  let queue = $state.raw<Target[]>(mistakesIn(region.id));
  const hadMistakes = untrack(() => queue.length > 0);
  let pending = $state.raw<{ point: LatLon; hit: AreaHit | null } | null>(null);
  let result = $state.raw<{ known: boolean; learned: boolean; km: number } | null>(null);
  let step = $state(0);

  const target = $derived<Target | undefined>(queue[0]);

  const markers = $derived.by<Marker[]>(() => {
    const list: Marker[] = [];
    if (result && target) list.push({ point: target, color: '#ffd23f', kind: target.area ? 'label' : 'target', label: target.name });
    if (pending) list.push({ point: pending.point, color: '#ff5a4e', kind: 'pin' });
    return list;
  });
  const lines = $derived(
    result && pending && target && !target.area ? [{ from: pending.point, to: target, color: '#ff5a4e' }] : [],
  );
  // Weltkarte: liegen Pin und Ziel auf beiden Seiten des Kartenrands, wird die Karte für die Auflösung gedreht.
  const centerLon = $derived(
    result && pending && target && region.id === 'world'
      ? recenterAcrossSeam([target.lon, pending.point.lon], -(region.view.rotate ?? 0))
      : null,
  );

  function confirm() {
    if (!pending || !target || result) return;
    const guess = measureGuess(pending.point, target);
    const known = isKnown(guess, target) || (!!target.area && pending.hit?.id === target.area.id);
    recordAnswer(target.id, known);
    result = { known, learned: !loadMistakes()[target.id], km: known && target.area ? 0 : guess.distanceKm };
  }

  function next() {
    if (!result) return;
    // Falsche kommen bald wieder, richtige erst nach allen anderen.
    queue = result.learned ? queue.slice(1) : requeue(queue, result.known ? Infinity : 3);
    pending = null;
    result = null;
    step += 1;
  }
</script>

<TrainingShell
  title="Fehler wiederholen"
  {regionId}
  {onregion}
  {onquit}
  {markers}
  {lines}
  {centerLon}
  prefer={target?.area?.id}
  highlight={result ? (target?.area ?? null) : null}
  fitKey={result ? `reveal-${step}` : null}
  resetKey={result ? null : `ask-${step}`}
  onpick={(hit, point) => {
    if (target && !result) pending = { hit, point };
  }}
>
  {#if target}
    <div class="name">{target.name}</div>
    <div class="hint">{target.hint}{target.hint ? ' · ' : ''}noch {queue.length} {queue.length === 1 ? 'Ort' : 'Orte'}</div>
  {:else if hadMistakes}
    <div class="name">Alles sitzt!</div>
    <div class="hint">In dieser Region ist kein Fehler mehr offen.</div>
  {:else}
    <div class="name">Keine Fehler</div>
    <div class="hint">Was du im Spiel oder Training hier nicht weißt, kannst du später an dieser Stelle üben.</div>
  {/if}

  {#snippet bottom()}
    {#if !target}
      <button class="primary" onclick={onquit}>Zum Trainingsmenü</button>
    {:else if result}
      <p class={result.known ? 'good' : 'bad'}>
        {result.known ? 'Richtig!' : 'Leider daneben.'}
        {result.km ? `${formatKm(result.km)} entfernt.` : ''}
      </p>
      <p>
        {result.learned ? 'Das sitzt jetzt.' : result.known ? 'Noch einmal richtig, dann sitzt es.' : 'Kommt gleich noch einmal dran.'}
      </p>
      <button class="primary" onclick={next}>Weiter</button>
    {:else}
      <button class="primary" disabled={!pending} onclick={confirm}>{pending ? 'Pin bestätigen' : 'Tippe auf die Karte'}</button>
    {/if}
  {/snippet}
</TrainingShell>
