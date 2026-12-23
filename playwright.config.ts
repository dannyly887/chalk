import { defineConfig } from '@playwright/test'

// Runs the production build in the installed Chrome. Every test gets its own empty browser profile.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  expect: { timeout: 4_000 },
  use: {
    baseURL: 'http://localhost:4180',
    channel: 'chrome',
    viewport: { width: 375, height: 812 },
    serviceWorkers: 'block',
    colorScheme: 'dark',
  },
  webServer: { command: 'npx vite preview --port 4180 --strictPort', url: 'http://localhost:4180' },
})
