// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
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
for (const direction of ['TD', 'LR']) test(`captions remain on their owning connector (${direction})`, () => {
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
    const p = r.labelAt;
    assert.ok(r.points.slice(1).some((b, i) => {
      const a = r.points[i];
      return a.x === b.x && Math.abs(p.x - a.x) < 0.001 && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y) || a.y === b.y && Math.abs(p.y - a.y) < 0.001 && p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x);
    }), `${r.from} -> ${r.to}: caption detached`);
  }
});
