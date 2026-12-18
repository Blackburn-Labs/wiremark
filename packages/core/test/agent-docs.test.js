// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { render } from '../src/index.js';

// These are the first examples agents copy. Exercise the full render pipeline,
// and identify the source fence in test failures so documentation drift is easy
// to fix. Deliberately read the docs at test time instead of copying examples.
for (const file of ['skills/wiremark/SKILL.md', 'site/static/wiremark-llm.md']) {
  const markdown = readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf8');
  const lines = markdown.split(/\r?\n/);
  let examples = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!/^```wireframe[ \t]*$/.test(lines[i])) continue;
    const start = i + 1;
    const source = [];
    while (++i < lines.length && !/^```[ \t]*$/.test(lines[i])) source.push(lines[i]);
    assert.ok(i < lines.length, `${file}:${start}: unclosed wireframe fence`);
    examples++;
    test(`${file}:${start + 1} wireframe example renders cleanly`, () => {
      assert.ok(source.join('\n').trim(), 'example must not be empty');
      const { svg, diagnostics } = render(source.join('\n'));
      assert.deepEqual(diagnostics, []);
      assert.match(svg, /^<svg /);
      assert.match(svg, /<\/svg>$/);
      assert.doesNotMatch(svg, /(?:NaN|Infinity)/);
    });
  }
  assert.ok(examples > 0, `${file} must contain wireframe examples`);
}
