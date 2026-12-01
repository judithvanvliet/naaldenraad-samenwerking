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
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASIS
    ? undefined
    : { command: "npm run dev -- --port 8092 --strictPort", url: "http://localhost:8092", reuseExistingServer: true, timeout: 60_000 },
});
