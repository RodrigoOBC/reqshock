import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import type { JSONReport, JSONReportSuite } from '@playwright/test/reporter';
import { startTestApi } from '../support/local-api.js';

function specs(suite: JSONReportSuite): JSONReportSuite['specs'] {
  return [...suite.specs, ...(suite.suites ?? []).flatMap(specs)];
}

// Isolate intentional fixture failures from this suite. Never print child diagnostics.
async function runCases(file: string, origin: string, marker = randomUUID()) {
  const cli = fileURLToPath(import.meta.resolve('@playwright/test/cli'));
  const { stdout, stderr } = await promisify(execFile)(process.execPath, [
    cli, 'test', '-c', 'tests/runner/fixtures.config.ts', `${file}.case.ts`,
    '--output', test.info().outputPath('runner'),
  ], {
    env: {
      PATH: process.env.PATH,
      PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
      PLAYWRIGHT_TEST_BASE_URL: `${origin}/`,
      LOCAL_ORIGIN: origin,
      EXPLICIT_ORIGIN: file === 'rejections' ? undefined : origin,
      CHECK_INHERITANCE: file === 'inherited' ? '1' : undefined,
      TEST_MARKER: marker,
    },
  }).catch(() => { throw new Error(`Unexpected runner outcome for ${file}`); });
  expect((stdout + stderr).includes(marker)).toBe(false);
  const report: JSONReport = JSON.parse(stdout);
  expect(report.errors).toHaveLength(0);
  return report.suites.flatMap(specs).flatMap(spec => spec.tests.flatMap(t => t.results));
}

test('rejects unsafe fixture settings before context creation', async () => {
  await using server = await startTestApi();
  const results = await runCases('rejections', server.baseURL);
  expect(results.map(result => result.error?.message)).toEqual([
    ...Array(4).fill('TypeError: Invalid API baseURL'),
    ...Array(3).fill('TypeError: Invalid bearer configuration'),
    ...Array(13).fill('TypeError: Conflicting Playwright context options'),
  ]);
  expect(server.hits).toBe(0);
});

test('releases both owned contexts after success and test failure', async () => {
  const allowed = randomUUID();
  await using other = await startTestApi();
  await using server = await startTestApi(`${other.baseURL}/echo`, { allowed });
  const results = await runCases('lifecycle', server.baseURL, allowed);
  expect(results.map(result => result.status)).toEqual(['passed', 'failed']);
  expect(results.map(result => result.errors.length)).toEqual([0, 1]);
  expect(results[1]?.error?.message).toBe('Error: deliberate test failure');
  expect(server.hits).toBe(10);
  expect(other.hits).toBe(0);
});

test('rejects global and project inheritance without sending', async () => {
  await using server = await startTestApi();
  const results = await runCases('inherited', server.baseURL);
  expect(results.map(result => result.error?.message)).toEqual([
    'TypeError: Conflicting Playwright context options',
    'TypeError: Conflicting Playwright context options',
  ]);
  expect(server.hits).toBe(0);
});

test('reports setup and disposal failures without exposing native diagnostics', async () => {
  await using server = await startTestApi();
  const results = await runCases('errors', server.baseURL);
  expect(results.map(result => result.error?.message)).toEqual([
    'Error: API context creation failed',
    'Error: API context disposal failed',
  ]);
  expect(server.hits).toBe(1);
});

test('two workers keep credentials and cookies separate on the same origin', async () => {
  const allowed = randomUUID();
  await using server = await startTestApi('/json', { allowed });
  const results = await runCases('parallel', server.baseURL, allowed);
  expect(new Set(results.map(result => result.workerIndex)).size).toBe(2);
  expect(results.map(result => result.status)).toEqual(['passed', 'passed']);
  expect(server.hits).toBe(10);
});
