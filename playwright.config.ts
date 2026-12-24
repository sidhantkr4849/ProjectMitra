import { defineConfig, devices } from '@playwright/test';

const browserChannel = process.env.PLAYWRIGHT_CHANNEL as 'chrome' | 'msedge' | undefined;
const enableDevelopmentAuthJourney = process.env.DEV_AUTO_LOGIN === 'true';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, ...(browserChannel ? { channel: browserChannel } : {}) } }],
  webServer: [
    { command: 'node --experimental-strip-types src/server.ts', cwd: './backend', url: 'http://127.0.0.1:4000/api/v1/health', reuseExistingServer: !process.env.CI, timeout: 120000, env: { NODE_ENV: 'development', DEV_AUTO_LOGIN: enableDevelopmentAuthJourney ? 'true' : 'false', DEV_DEFAULT_ROLE: process.env.DEV_DEFAULT_ROLE || 'GOVERNMENT_ADMIN', DELAY_ESCALATION_INTERVAL_MS: '1000' } },
    { command: 'npm run dev:web', url: 'http://127.0.0.1:5173', reuseExistingServer: !process.env.CI, timeout: 120000 }
  ]
});
