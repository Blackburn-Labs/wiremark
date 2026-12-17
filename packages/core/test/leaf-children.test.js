// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, REGISTRY, WiremarkError } from '../src/index.js';

test('leaf children: every intrinsic strategy warns, and childless leaves stay clean', () => {
  for (const def of Object.values(REGISTRY).filter((def) => def.intrinsic)) {
    assert.deepEqual(parse(`Wireframe\n  ${def.name} #leaf\n`).diagnostics, [], def.name);
    const doc = parse(`Wireframe\n  ${def.name} #leaf\n    Typography "Lost"\n`);
    assert.equal(doc.diagnostics.length, 1, def.name);
    assert.match(doc.diagnostics[0].message, new RegExp(`^${def.name} is a leaf;`));
    assert.deepEqual(doc.diagnostics[0].loc, { line: 2 });
  }
});

test('leaf children: plural warning counts direct children and lists distinct types', () => {
  const doc = parse(`Wireframe
  Button "Parent"
    Typography "One"
    Typography "Two"
    Box
      Button "Nested"
        Icon
`);
  assert.deepEqual(doc.diagnostics, [
    { severity: 'warning', message: 'Button is a leaf; its 3 children (Typography, Box) are not drawn', loc: { line: 2 } },
    { severity: 'warning', message: 'Button is a leaf; its 1 child (Icon) is not drawn', loc: { line: 6 } },
  ]);
});

test('leaf children: containers accept children without warnings', () => {
  assert.deepEqual(parse('Wireframe\n  Card\n    Box\n      Button "Drawn"\n').diagnostics, []);
});

test('leaf children: invalid subtrees retain hard validation errors', () => {
  assert.throws(() => parse('Wireframe\n  Button\n    UnknownComponent\n'), WiremarkError);
});
