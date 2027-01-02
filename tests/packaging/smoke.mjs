import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import manifest from '../../package.json' with { type: 'json' };

const consumer = mkdtempSync(join(tmpdir(), 'reqshock-consumer-'));
const options = { cwd: consumer, stdio: 'inherit' };

try {
  execFileSync('pnpm', ['pack', '--out', join(consumer, 'reqshock.tgz')], {
    stdio: 'inherit',
  });
  const deps = manifest.devDependencies;
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({
    private: true,
    type: 'module',
    packageManager: manifest.packageManager,
    dependencies: {
      reqshock: 'file:./reqshock.tgz',
      '@playwright/test': deps['@playwright/test'],
      '@types/node': deps['@types/node'],
      typescript: deps.typescript,
    },
  }));
  copyFileSync(new URL('consumer.mts', import.meta.url), join(consumer, 'consumer.mts'));
  copyFileSync(new URL('fixtures.consumer.mts', import.meta.url), join(consumer, 'fixtures.spec.ts'));
  // Reuse locked resolutions: a frozen install need not cache registry metadata.
  // Only the consumer's private copy changes when pnpm adds the local tarball.
  copyFileSync('pnpm-lock.yaml', join(consumer, 'pnpm-lock.yaml'));
  // A temporary directory can live on another volume with a different default store.
  const store = execFileSync('pnpm', ['store', 'path'], { encoding: 'utf8' }).trim();
  execFileSync('pnpm', [
    'install', '--offline', '--no-frozen-lockfile', '--store-dir', store,
    '--ignore-scripts', '--strict-peer-dependencies',
  ], options);
  execFileSync('pnpm', [
    'exec', 'tsc', '--strict', '--module', 'NodeNext', '--target', 'ES2023',
    '--types', 'node', '--outDir', 'build', 'consumer.mts', 'fixtures.spec.ts',
  ], options);
  execFileSync(process.execPath, ['build/consumer.mjs'], options);
  execFileSync('pnpm', [
    'exec', 'playwright', 'test', 'fixtures.spec.ts', '--workers=1', '--reporter=dot',
  ], options);
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
