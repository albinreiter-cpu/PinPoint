<script lang="ts">
  import Start from './components/Start.svelte';
  import GameScreen from './components/GameScreen.svelte';
  import TrainingScreen from './components/TrainingScreen.svelte';
  import OnlineRoom from './components/OnlineRoom.svelte';
  import { Game, type GameConfig } from './lib/game.svelte';
  import { onlineAvailable } from './lib/online/config';
  import { normalizeCode, type RoomConfig } from './lib/online/room';
  import type { OnlineSession } from './lib/online/session.svelte';
  import type { RegionId } from './lib/types';
  import { clearActiveRoom, loadActiveRoom, loadPlayerNames, loadSettings, saveSettings } from './lib/storage';

  let game = $state<Game | null>(null);
  let lastConfig: GameConfig | null = null;

  /** Region des laufenden Trainings. */
  let training = $state<RegionId | null>(null);

  /** Online: erst joining (Code eingeben), dann session (Lobby und Spiel). */
  let joining = $state(false);
  let session = $state.raw<OnlineSession | null>(null);
  let busy = $state(false);
  let error = $state<string | null>(null);
  let linkCode = $state('');
  let resumeCode = $state(onlineAvailable ? loadActiveRoom() : null);

  // Einladungslink: ?raum=K7XQ2
  const params = new URLSearchParams(location.search);
  if (params.has('raum')) {
    history.replaceState(null, '', location.pathname);
    if (onlineAvailable) {
      linkCode = normalizeCode(params.get('raum') ?? '');
      joining = true;
    }
  }

  function start(config: GameConfig) {
    lastConfig = config;
    game = new Game(config);
  }

  /** Die Startseite zeigt danach dieselbe Region. */
  function changeTrainingRegion(region: RegionId) {
    training = region;
    saveSettings({ ...loadSettings(), region });
  }

  async function open(action: (m: typeof import('./lib/online/session.svelte')) => Promise<OnlineSession>) {
    if (busy) return false;
    busy = true;
    error = null;
    try {
      // Firebase wird erst geladen, wenn jemand online spielt.
      const module = await import('./lib/online/session.svelte');
      try {
        session = await action(module);
        return true;
      } catch (e) {
        error = module.errorText(e);
      }
    } catch {
      error = 'Der Online-Modus konnte nicht geladen werden. Bist du online?';
    } finally {
      busy = false;
    }
    return false;
  }

  const create = (name: string, config: RoomConfig) => open((m) => m.OnlineSession.create(name, config));
  const join = (code: string, name: string) => open((m) => m.OnlineSession.join(code, name));

  async function resume() {
    const code = resumeCode;
    if (!code) return;
    const ok = await join(code, loadPlayerNames()[0] || 'Spieler');
    // Ohne Netz bleibt das Angebot stehen, sonst ist der Raum weg.
    if (!ok && navigator.onLine) {
      clearActiveRoom();
      resumeCode = null;
    }
  }

  function leave() {
    session?.leave();
    session = null;
    joining = false;
    error = null;
    resumeCode = null;
  }
</script>

{#if session?.game && !session.inLobby && session.closed === null}
  {#key session.game}
    <GameScreen game={session.game} {session} onrestart={() => {}} onquit={leave} />
  {/key}
{:else if session || joining}
  <OnlineRoom {session} {busy} {error} initialCode={linkCode} onjoin={join} onback={leave} />
{:else if game}
  {#key game}
    <GameScreen {game} onrestart={() => lastConfig && start(lastConfig)} onquit={() => (game = null)} />
  {/key}
{:else if training}
  <TrainingScreen regionId={training} onregion={changeTrainingRegion} onquit={() => (training = null)} />
{:else}
  <Start
    onstart={start}
    ontrain={(region) => (training = region)}
    oncreate={create}
    onjoin={() => {
      error = null;
      joining = true;
    }}
    {resumeCode}
    onresume={resume}
  />
  {#if busy || error}
    <div class="toast" role="status">{busy ? 'Verbinde …' : error}</div>
  {/if}
{/if}

<style>
  .toast {
    position: fixed;
    left: 1rem;
    right: 1rem;
    bottom: max(1rem, env(safe-area-inset-bottom));
    max-width: 520px;
    margin: 0 auto;
    padding: 0.9rem 1rem;
    border-radius: 14px;
    background: #071722;
    border: 1px solid rgba(255, 255, 255, 0.2);
    text-align: center;
  }
</style>
