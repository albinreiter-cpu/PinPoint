import type { FirebaseOptions } from 'firebase/app';

/**
 * Zugangsdaten des Firebase-Projekts. Die Werte sind nicht geheim (sie stehen in jeder Firebase-Web-App im Klartext),
 * den Schutz übernehmen die Regeln in database.rules.json.
 * Steht hier null, ist der Online-Modus ausgeblendet.
 */
const firebaseConfig: FirebaseOptions | null = {
  apiKey: 'AIzaSyA-9jbmWBrCmXfJynWjFJ6RFW-2dFMIkVw',
  authDomain: 'pinpoint-910d8.firebaseapp.com',
  databaseURL: 'https://pinpoint-910d8-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'pinpoint-910d8',
  storageBucket: 'pinpoint-910d8.firebasestorage.app',
  messagingSenderId: '407548550780',
  appId: '1:407548550780:web:9d271e8b351ce4a19333f9',
};

/** `npm run dev:online` verbindet sich mit dem lokalen Emulator statt mit Firebase. */
export const useEmulator = import.meta.env.VITE_FIREBASE_EMULATOR === '1';

export const activeConfig: FirebaseOptions | null = useEmulator
  ? { apiKey: 'demo', projectId: 'demo-pinpoint', databaseURL: 'http://127.0.0.1:9000?ns=demo-pinpoint-default-rtdb' }
  : firebaseConfig;

export const onlineAvailable = activeConfig !== null;
