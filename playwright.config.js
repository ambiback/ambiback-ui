import { defineConfig, devices } from '@playwright/test'

// End-to-end tests against the mock devices (npm run build first).
export default defineConfig({
  testDir: 'e2e',
  timeout: 30000,
  fullyParallel: false,
  reporter: process.env.CI ? 'list' : 'line',
  use: { locale: 'de-DE', trace: 'retain-on-failure' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node dev/mock-device.mjs',
    url: 'http://127.0.0.1:8088/next/',
    reuseExistingServer: !process.env.CI,
  },
})
