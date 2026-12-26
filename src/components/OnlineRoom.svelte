<script lang="ts">
  import { renderSVG } from 'uqr';
  import ModeSettings from './ModeSettings.svelte';
  import { PLAYER_COLORS } from '../lib/game.svelte';
  import { getDifficulty, modeTitle } from '../lib/modes';
  import { CODE_LENGTH, listNames, normalizeCode, type RoomConfig } from '../lib/online/room';
  import type { OnlineSession } from '../lib/online/session.svelte';
  import { loadPlayerNames, savePlayerNames } from '../lib/storage';

  interface Props {
    /** null = noch kein Raum, Code-Eingabe zeigen. */
    session: OnlineSession | null;
    busy: boolean;
    error: string | null;
    initialCode: string;
    onjoin: (code: string, name: string) => void;
    onback: () => void;
  }
  let { session, busy, error, initialCode, onjoin, onback }: Props = $props();

  const savedNames = loadPlayerNames();
  let name = $state(savedNames[0] ?? '');
  // svelte-ignore state_referenced_locally
  let code = $state(initialCode);
  let copied = $state(false);

  let configError = $state(false);

  const config = $derived(session?.room?.config);
  const present = $derived(session?.present ?? []);
  const watching = $derived(present.filter((s) => s.watching));
  const link = $derived(session ? `${location.origin}${location.pathname}?raum=${session.code}` : '');
  const qr = $derived(link ? `data:image/svg+xml,${encodeURIComponent(renderSVG(link))}` : '');

  function submit(e: SubmitEvent) {
    e.preventDefault();
    const n = name.trim() || 'Spieler';
    savePlayerNames([n, savedNames[1] ?? 'Spieler 2']);
    onjoin(normalizeCode(code), n);
  }

  async function configure(c: RoomConfig) {
    configError = !(await session!.setConfig(c));
  }

  async function share() {
    const text = `Spiel mit mir PinPoint! Raumcode: ${session!.code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'PinPoint', text, url: link });
      } else {
        await navigator.clipboard.writeText(`${text}\n${link}`);
        copied = true;
        setTimeout(() => (copied = false), 2000);
      }
    } catch {
      /* Teilen abgebrochen */
    }
  }
</script>

{#snippet invitation(s: OnlineSession)}
  <div class="share">
    <span class="muted">Raumcode</span>
    <strong data-testid="code">{s.code}</strong>
    <img src={qr} alt="QR-Code zum Beitreten" width="168" height="168" />
    <button onclick={share}>{copied ? 'Kopiert!' : 'Einladung teilen'}</button>
  </div>
{/snippet}

<main>
  {#if !session}
    <h1>Online-Spiel beitreten</h1>
    <form onsubmit={submit}>
      <label>
        Raumcode
        <input
          class="code"
          value={code}
          oninput={(e) => (code = e.currentTarget.value = normalizeCode(e.currentTarget.value))}
          placeholder="K7XQ2"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
        />
      </label>
      <label>
        Dein Name
        <input bind:value={name} maxlength="16" placeholder="Spieler" />
      </label>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <button class="primary" disabled={busy || code.length !== CODE_LENGTH}>{busy ? 'Verbinde …' : 'Beitreten'}</button>
    </form>
    <button onclick={onback}>Zurück</button>
  {:else if session.closed !== null}
    <h1>Spiel beendet</h1>
    <p>{session.closed}</p>
    <button class="primary" onclick={onback}>Zum Menü</button>
  {:else}
    <h1>Lobby</h1>
    {#if config}
      <p class="muted">
        {modeTitle(config.region, config.category)} · {getDifficulty(config.difficulty).title} · {config.rounds} Runden
      </p>
    {/if}
    {#if !session.hasPlayed}{@render invitation(session)}{/if}
    <p class="muted">{present.length} von {session.room?.size} Plätzen besetzt{present.length > 2 ? ' · es zählen die Punkte' : ''}</p>
    <ul>
      {#each present as s (s.index)}
        <li style="--c: {PLAYER_COLORS[s.index % PLAYER_COLORS.length]}">
          <span class="dot"></span>{s.name}{s.uid === session.uid ? ' (du)' : ''}
          {#if !s.online}<span class="muted">offline</span>{:else if s.watching}<span class="muted">noch beim Ergebnis</span>{/if}
        </li>
      {/each}
      {#if present.length < 2}<li class="muted">Warte auf Mitspieler …</li>{/if}
    </ul>
    {#if !session.connected}<p class="error" role="status">Verbindung wird hergestellt …</p>{/if}
    {#if session.isHost}
      <button class="primary" disabled={!session.canStart()} onclick={() => session.start()}>{present.length > 2 ? `Mit ${present.length} Spielern starten` : 'Spiel starten'}</button>
      {#if watching.length}
        <p class="muted">{listNames(watching)} {watching.length > 1 ? 'sehen' : 'sieht'} noch das Ergebnis an.</p>
      {/if}
      {#if config}<ModeSettings {config} onchange={configure} />{/if}
      {#if configError}<p class="error" role="alert">Die Einstellung konnte nicht geändert werden.</p>{/if}
    {:else if watching.some((s) => s.uid === session.room?.host)}
      <p class="muted">{session.hostName} sieht noch das Ergebnis an. Danach kann es weitergehen.</p>
    {:else}
      <p class="muted">{session.hostName} wählt die Einstellungen und startet das Spiel.</p>
    {/if}
    {#if session.hasPlayed}{@render invitation(session)}{/if}
    <button onclick={onback}>Raum verlassen</button>
  {/if}
</main>

<style>
  main {
    height: 100%;
    overflow-y: auto;
    padding: max(1.5rem, env(safe-area-inset-top)) 1.2rem max(1.5rem, env(safe-area-inset-bottom));
    max-width: 480px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  h1 {
    margin: 0;
    font-size: 1.7rem;
  }
  p {
    margin: 0;
  }
  form {
    display: grid;
    gap: 1rem;
  }
  label {
    display: grid;
    gap: 0.4rem;
    color: var(--muted);
  }
  .code {
    font-size: 1.8rem;
    font-weight: 800;
    letter-spacing: 0.25em;
    text-align: center;
  }
  .muted {
    color: var(--muted);
  }
  .error {
    color: #ffb3ad;
  }
  .share {
    background: var(--panel);
    border-radius: 18px;
    padding: 1.2rem;
    display: grid;
    justify-items: center;
    gap: 0.6rem;
  }
  .share strong {
    font-size: 2.8rem;
    letter-spacing: 0.18em;
    margin-right: -0.18em;
  }
  .share img {
    border-radius: 10px;
    background: #fff;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.6rem;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-weight: 600;
  }
  .dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--c);
  }
</style>
