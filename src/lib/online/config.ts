import type { FirebaseOptions } from 'firebase/app';

/**
 * Zugangsdaten des Firebase-Projekts. Die Werte sind nicht geheim (sie stehen in jeder Firebase-Web-App im Klartext),
 * den Schutz übernehmen die Regeln in database.rules.json.
 * Solange hier null steht, ist der Online-Modus ausgeblendet.
 */
const firebaseConfig: FirebaseOptions | null = null;

/** `npm run dev:online` verbindet sich mit dem lokalen Emulator statt mit Firebase. */
export const useEmulator = import.meta.env.VITE_FIREBASE_EMULATOR === '1';

export const activeConfig: FirebaseOptions | null = useEmulator
  ? { apiKey: 'demo', projectId: 'demo-pinpoint', databaseURL: 'http://127.0.0.1:9000?ns=demo-pinpoint-default-rtdb' }
  : firebaseConfig;

export const onlineAvailable = activeConfig !== null;
