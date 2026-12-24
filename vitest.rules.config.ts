import { defineConfig } from 'vitest/config';

// Tests der Sicherheitsregeln; brauchen den Emulator, daher getrennt von `npm test`.
export default defineConfig({ test: { include: ['tests/**/*.rules.ts'] } });
