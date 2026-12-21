// One ESLint config for the whole monorepo ("flat config" format).
// Run from the repo root: `pnpm lint`
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
    // Never lint build output, and skip the legacy server (deleted after parity).
    globalIgnores([
        '**/dist',
        '**/dist-e2e',
        '**/coverage',
        '**/playwright-report',
        '**/test-results',
    ]),

    // Everything: core JS rules + TypeScript rules.
    {
        files: ['**/*.{js,jsx,ts,tsx}'],
        extends: [js.configs.recommended, tseslint.configs.recommended],
    },

    // The React app runs in the browser.
    {
        files: ['apps/web/src/**/*.{js,jsx,ts,tsx}'],
        extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
        languageOptions: { globals: globals.browser },
    },

    // The server, the engine's tests, and config files run in Node.
    {
        files: ['apps/server/**/*.ts', 'packages/**/*.ts', '**/*.config.js'],
        languageOptions: { globals: globals.node },
    },
]);
