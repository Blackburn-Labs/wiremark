#!/usr/bin/env node
// Verify the package versions before building or publishing a release.
import { readFileSync } from 'node:fs';

const readJson = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const core = readJson('packages/core/package.json');
const cli = readJson('packages/cli/package.json');
const lock = readJson('package-lock.json');
const version = core.version;
const tag = process.env.RELEASE_TAG;
const errors = [];

if (typeof version !== 'string' || !version) errors.push('Core package version is missing.');
if (cli.version !== version) errors.push(`CLI version ${cli.version} does not match Core ${version}.`);
if (cli.dependencies?.['@wiremark/core'] !== version) errors.push(`CLI must pin @wiremark/core to ${version}.`);
for (const name of ['core', 'cli']) {
  if (lock.packages?.[`packages/${name}`]?.version !== version) {
    errors.push(`package-lock.json must record @wiremark/${name} version ${version}.`);
  }
}
if (lock.packages?.['packages/cli']?.dependencies?.['@wiremark/core'] !== version) {
  errors.push(`package-lock.json must pin the CLI's @wiremark/core dependency to ${version}.`);
}
if (tag && tag !== `v${version}`) errors.push(`Release tag ${tag} does not match package version v${version}.`);

if (errors.length) {
  console.error(`Release version check failed:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Release versions match: @wiremark/core and @wiremark/cli ${version}${tag ? ` (${tag})` : ''}.`);
}
