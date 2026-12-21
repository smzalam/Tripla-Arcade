import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests: the real server (with a fresh in-memory database) and the real web app,
 * driven by two browser contexts as two players.
 *
 *   pnpm e2e                      # starts both apps on spare ports, runs the tests
 *   PW_CHANNEL=msedge pnpm e2e    # use an installed Edge/Chrome instead of Playwright's Chromium
 *
 * Ports are deliberately not 3001/5173, so the tests never touch your dev servers or database.
 */
const SERVER_PORT = 3199;
const WEB_PORT = 5199;
const WEB_URL = `http://localhost:${WEB_PORT}`;
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const CI = !!process.env.CI;

export default defineConfig({
    testDir: './tests',
    // The tests share one server; two players per test is plenty of parallel load.
    workers: 1,
    fullyParallel: false,
    forbidOnly: CI,
    retries: CI ? 1 : 0,
    timeout: 180_000,
    expect: { timeout: 15_000 },
    reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: WEB_URL,
        // Everyone plays the same puzzle day, wherever the test runs.
        timezoneId: 'UTC',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [
        {
            name: 'desktop',
            use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL || undefined },
        },
    ],
    webServer: [
        {
            command: 'pnpm --filter @tripla/server start',
            url: `${SERVER_URL}/health`,
            env: {
                PORT: String(SERVER_PORT),
                ALLOWED_ORIGINS: WEB_URL,
                DATABASE_URL: 'pglite:memory',
                LOG_LEVEL: 'warn',
            },
            reuseExistingServer: !CI,
            timeout: 120_000,
        },
        {
            // A production build pointed at the test server (its own folder, so apps/web/dist is untouched).
            command: `pnpm --filter @tripla/web exec vite build --outDir dist-e2e --emptyOutDir && pnpm --filter @tripla/web exec vite preview --outDir dist-e2e --port ${WEB_PORT} --strictPort`,
            url: WEB_URL,
            env: { VITE_SERVER_URL: SERVER_URL },
            reuseExistingServer: !CI,
            timeout: 120_000,
        },
    ],
});
