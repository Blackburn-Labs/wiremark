// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, render, toFlowGraph, toMermaid } from '../src/index.js';
import { layout } from '../src/layout.js';
import { layoutFrames } from '../src/frame-layout.js';
import { connectorGeometry } from '../src/render.js';

const source = `Wireframe #login
  Button "Sign in" to=#members,#admins
Wireframe #members
  Typography "Members"
Wireframe #admins
  Typography "Admins"`;

test('branching navigation normalizes each target and preserves singleton strings', () => {
  const doc = parse(source);
  assert.equal(doc.frames[0].children[0].props.to, 'members,admins');
  assert.equal(parse('Wireframe #a\n  Link "Go" href=#b').frames[0].children[0].props.to, 'b');
  const alias = parse('Wireframe #a\n  Box href=#b,c,#b');
  assert.equal(alias.frames[0].children[0].props.to, 'b,c');
  assert.deepEqual(toFlowGraph(alias).edges, [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }]);
});

test('branching navigation emits one labelled graph and Mermaid edge per target', () => {
  const doc = parse(source);
  assert.deepEqual(toFlowGraph(doc).edges, [
    { from: 'login', to: 'members', label: 'Sign in' },
    { from: 'login', to: 'admins', label: 'Sign in' },
  ]);
  const mermaid = toMermaid(doc);
  assert.match(mermaid, /login -->\|Sign in\| members/);
  assert.match(mermaid, /login -->\|Sign in\| admins/);
});

for (const dir of ['TD', 'LR']) {
  test(`branching navigation routes both targets in ${dir} flow view`, () => {
    const doc = parse(source);
    const graph = toFlowGraph(doc);
    const frames = layoutFrames(layout(doc), graph, { direction: dir });
    const placed = frames.map((frame) => ({ frame, x: frame.x, y: frame.y, w: frame.w, h: frame.h }));
    const routes = connectorGeometry(placed, graph, dir);
    assert.deepEqual(routes.map(({ from, to, label }) => ({ from, to, label })), graph.edges);
    assert.ok(routes.every((route) => route.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))));
    assert.match(render(source, { direction: dir, embedFont: false }).svg, /wm-connectors/);
  });
}

test('SVG clicks use first branch and interactive metadata exposes every target', () => {
  const svg = render(source, { embedFont: false }).svg;
  assert.match(svg, /<a class="wm-link" href="#members">/);
  assert.doesNotMatch(svg, /href="#members,admins"/);
  const interactive = render(source, { interactive: true, embedFont: false }).svg;
  assert.match(interactive, /data-wm-to="members" data-wm-targets="\[&quot;members&quot;,&quot;admins&quot;\]"/);
  assert.doesNotMatch(interactive, /<a class="wm-link"/);
  const singleton = render('Wireframe #a\n  Button "Go" to=#b', { interactive: true }).svg;
  assert.match(singleton, /data-wm-to="b"/);
  assert.doesNotMatch(singleton, /data-wm-targets/);
});

for (const value of ['', '#', '#a,', ',#a', '#a,,#b', '#a,#', '#a,##b', '"#a, bad target"']) {
  test(`invalid navigation target list ${JSON.stringify(value)} reports its source line`, () => {
    assert.throws(() => parse(`Wireframe #a\n  Button "Go" to=${value}`), (error) => {
      assert.match(error.message, /nonempty frame targets/);
      assert.equal(error.loc.line, 2);
      return true;
    });
  });
}

test('repeated navigation properties remain errors and other references remain singular', () => {
  assert.throws(() => parse('Wireframe #a\n  Button "Go" to=#b href=#c'), /set more than once/);
  const doc = parse('Wireframe #shell\n  Anchor #slot\nWireframe #page background=#shell anchor=#slot');
  assert.equal(doc.frames[1].props.background, 'shell');
  assert.equal(doc.frames[1].props.anchor, 'slot');
});
