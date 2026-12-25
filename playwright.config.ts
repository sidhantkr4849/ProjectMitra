import { defineConfig, devices } from '@playwright/test';

const browserChannel = process.env.PLAYWRIGHT_CHANNEL as 'chrome' | 'msedge' | undefined;
const enableDevelopmentAuthJourney = process.env.DEV_AUTO_LOGIN === 'true';
const e2eMongoUri = process.env.E2E_MONGODB_URI || 'mongodb://127.0.0.1:27017/projectmitra_e2e';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5174', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, ...(browserChannel ? { channel: browserChannel } : {}) } }],
  webServer: [
    { command: 'node --experimental-strip-types src/server.ts', cwd: './backend', url: 'http://127.0.0.1:4100/api/v1/health', reuseExistingServer: false, timeout: 120000, env: { NODE_ENV: 'development', PORT: '4100', MONGODB_URI: e2eMongoUri, WEB_ORIGIN: 'http://127.0.0.1:5174', API_ORIGIN: 'http://127.0.0.1:4100', E2E_TEST_MODE: 'true', DEV_AUTO_LOGIN: enableDevelopmentAuthJourney ? 'true' : 'false', DEV_DEFAULT_ROLE: process.env.DEV_DEFAULT_ROLE || 'GOVERNMENT_ADMIN', DELAY_ESCALATION_INTERVAL_MS: '1000' } },
    { command: 'node ../node_modules/vite/bin/vite.js --host 0.0.0.0 --port 5174 --strictPort --bypass-lock', cwd: './frontend', url: 'http://127.0.0.1:5174', reuseExistingServer: false, timeout: 120000, env: { API_PROXY_TARGET: 'http://127.0.0.1:4100' } }
  ]
});
