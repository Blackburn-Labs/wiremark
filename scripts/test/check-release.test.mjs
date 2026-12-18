import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

function check(t, { tag = '', coreVersion = '0.3.0', cliVersion = '0.3.0', pin = '0.3.0', lockVersion = '0.3.0', lockPin = '0.3.0' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'wiremark-release-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const path of ['scripts', 'packages/core', 'packages/cli']) mkdirSync(join(dir, path), { recursive: true });
  copyFileSync(new URL('../check-release.mjs', import.meta.url), join(dir, 'scripts/check-release.mjs'));
  const write = (path, data) => writeFileSync(join(dir, path), JSON.stringify(data));
  write('packages/core/package.json', { version: coreVersion });
  write('packages/cli/package.json', { version: cliVersion, dependencies: { '@wiremark/core': pin } });
  write('package-lock.json', { packages: {
    'packages/core': { version: lockVersion },
    'packages/cli': { version: lockVersion, dependencies: { '@wiremark/core': lockPin } },
  } });
  return spawnSync(process.execPath, ['scripts/check-release.mjs'], {
    cwd: dir, encoding: 'utf8', env: { ...process.env, RELEASE_TAG: tag },
  });
}

for (const tag of ['', 'v0.3.0']) {
  test(`release check accepts consistent versions ${tag ? 'with a matching tag' : 'on a branch'}`, (t) => {
    const result = check(t, { tag });
    assert.equal(result.status, 0, result.stderr);
  });
}

for (const [name, options, message] of [
  ['release tag differs from package version', { tag: 'v0.4.0' }, /Release tag v0.4.0 does not match/],
  ['CLI version differs from Core', { cliVersion: '0.2.0' }, /CLI version 0.2.0 does not match/],
  ['CLI pins an old Core', { pin: '0.2.0' }, /CLI must pin @wiremark\/core/],
  ['lockfile has old package versions', { lockVersion: '0.2.0' }, /package-lock.json must record/],
  ['lockfile pins an old Core', { lockPin: '0.2.0' }, /package-lock.json must pin/],
]) {
  test(`release check rejects when ${name}`, (t) => {
    const result = check(t, options);
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
  });
}
