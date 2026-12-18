// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, toFlowGraph } from '../src/index.js';
import { layout } from '../src/layout.js';
import { layoutFrames } from '../src/frame-layout.js';
import { connectorGeometry } from '../src/render.js';
const source = `Wireframe #start w=300 h=250
  Button "Personal" to=#personal
  Button "Business" to=#business
Wireframe #personal w=300 h=290
  Button "Back" to=#start
  Button "Restart" to=#start
Wireframe #business w=300 h=290
  Button "Back" to=#start
  Button "Restart" to=#start`;
for (const direction of ['TD', 'LR']) test(`caption anchors remain on their owning connector (${direction})`, () => {
  const doc = parse(source),
    graph = toFlowGraph(doc);
  const frames = layoutFrames(layout(doc), graph, {
    direction
  });
  const routes = connectorGeometry(frames.map(frame => ({
    frame,
    x: frame.x,
    y: frame.y,
    w: frame.w,
    h: frame.h
  })), graph, direction);
  for (const r of routes) if (r.labelAt) {
    assert.ok(r.labelAttachment, 'every caption declares its attachment');
    const p = r.labelAttachment.anchor;
    if (r.labelAttachment.kind === 'inline') assert.deepEqual(p, r.labelAt);else assert.equal(r.labelAttachment.kind, 'adjacent');
    assert.ok(r.points.slice(1).some((b, i) => {
      const a = r.points[i];
      return a.x === b.x && Math.abs(p.x - a.x) < 0.001 && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y) || a.y === b.y && Math.abs(p.y - a.y) < 0.001 && p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x);
    }), `${r.from} -> ${r.to}: caption detached`);
  }
});

// Exact user-approved A: restore15c ports and label box, remove only the U path.
test('sign-in adjacent annotation preserves original ports and caption rectangle', () => {
  const source = readFileSync(new URL('./fixtures/flow-captions/sign-in.wiremark', import.meta.url), 'utf8');
  const doc = parse(source),
    graph = toFlowGraph(doc),
    frames = layoutFrames(layout(doc), graph);
  const routes = connectorGeometry(frames.map(frame => ({
    frame,
    x: frame.x,
    y: frame.y,
    w: frame.w,
    h: frame.h
  })), graph, 'TD');
  const target = routes.find(r => r.from === 'admin-home' && r.to === 'sign-in');
  assert.deepEqual(target.points, [{
    x: 463,
    y: 548
  }, {
    x: 463,
    y: 280
  }]);
  assert.deepEqual(target.labelAt, {
    x: 365,
    y: 528.5
  });
  assert.deepEqual(target.labelAttachment, {
    kind: 'adjacent',
    segment: 0,
    anchor: {
      x: 463,
      y: 528.5
    },
    gap: 8
  });
  const forward = routes.find(r => r.from === 'sign-in' && r.to === 'admin-home');
  assert.deepEqual(forward.tail, {
    x: 503,
    y: 280
  });
  assert.deepEqual(forward.head, {
    x: 503,
    y: 548
  });
});
