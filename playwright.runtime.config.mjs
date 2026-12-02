import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: 'runtime.spec.mjs',
  workers: 1,
  timeout: 120_000,
  expect: {timeout: 20_000},
  outputDir: '.artifacts/runtime-browser',
  use: {browserName: 'chromium', headless: true, trace: 'retain-on-failure'},
});
