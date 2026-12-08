import { defineConfig, devices } from "@playwright/test";

// Scenario's van begin tot eind tegen een draaiende site. Standaard de lokale dev-server met de lokale Supabase-stack;
// voor een preview-URL: E2E_BASIS=https://... npx playwright test (database-stappen werken dan alleen lokaal).
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASIS ?? "http://localhost:8092",
    locale: "nl-NL",
    timezoneId: "Europe/Amsterdam",
    trace: "retain-on-failure",
  },
  // Standaard alleen Chrome. Met E2E_ALLE_BROWSERS=1 ook Safari-techniek (WebKit) als iPhone, iPad en Mac,
  // en Chrome als Android-telefoon. WebKit moet daarvoor geïnstalleerd zijn (npx playwright install webkit).
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    ...(process.env.E2E_ALLE_BROWSERS
      ? [
          { name: "iphone", use: { ...devices["iPhone 13"] } },
          { name: "ipad", use: { ...devices["iPad (gen 7)"] } },
          { name: "safari", use: { ...devices["Desktop Safari"] } },
          { name: "android", use: { ...devices["Pixel 7"] } },
        ]
      : []),
  ],
  webServer: process.env.E2E_BASIS
    ? undefined
    : {
        command: "npm run dev -- --port 8092 --strictPort",
        url: "http://localhost:8092",
        reuseExistingServer: false,
        timeout: 60_000,
        // Openbare testsitekey van Cloudflare (slaagt altijd), past bij de lokale captcha in supabase/config.toml.
        env: { VITE_TURNSTILE_SITE_KEY: "1x00000000000000000000AA" },
      },
});
