import { defineConfig } from '@playwright/test';

const checkInheritance = process.env.CHECK_INHERITANCE === '1';

export default defineConfig({
  testMatch: '*.case.ts',
  reporter: 'json',
  workers: 2,
  retries: 0,
  use: {
    baseURL: process.env.EXPLICIT_ORIGIN,
    ignoreHTTPSErrors: checkInheritance,
  },
  projects: checkInheritance ? [
    { name: 'global TLS conflict' },
    { name: 'project headers', use: {
      ignoreHTTPSErrors: false,
      contextOptions: { extraHTTPHeaders: { 'x-test-id': 'inherited' } },
    } },
  ] : undefined,
});
