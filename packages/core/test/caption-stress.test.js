// @ts-check
// Independent geometry oracles: do not import the planner's collision helpers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, render, toFlowGraph } from '../src/index.js';
import { layout } from '../src/layout.js';
import { layoutFrames } from '../src/frame-layout.js';
import { connectorGeometry } from '../src/render.js';
import { measureText, setFontMetrics } from '../src/metrics.js';
const inside = (p, r) => p.x > r.x + .01 && p.x < r.x + r.w - .01 && p.y > r.y + .01 && p.y < r.y + r.h - .01;
const overlap = (a, b) => a.x + .01 < b.x + b.w && b.x + .01 < a.x + a.w && a.y + .01 < b.y + b.h && b.y + .01 < a.y + a.h;
function hits(a, b, r) {
  if (a.x === b.x) return a.x > r.x + .01 && a.x < r.x + r.w - .01 && Math.max(a.y, b.y) > r.y + .01 && Math.min(a.y, b.y) < r.y + r.h - .01;
  if (a.y === b.y) return a.y > r.y + .01 && a.y < r.y + r.h - .01 && Math.max(a.x, b.x) > r.x + .01 && Math.min(a.x, b.x) < r.x + r.w - .01;
  return false;
}
// Independent paper-box distance oracle for the adjacent attachment contract.
function boxDistance(a, b) {
  const xGap = a.x > b.x + b.w ? a.x - b.x - b.w : b.x > a.x + a.w ? b.x - a.x - a.w : 0;
  const yGap = a.y > b.y + b.h ? a.y - b.y - b.h : b.y > a.y + a.h ? b.y - a.y - a.h : 0;
  return Math.sqrt(xGap * xGap + yGap * yGap);
}
function properCross(a, b, c, d) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    ex = d.x - c.x,
    ey = d.y - c.y,
    den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-9) return false;
  const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / den,
    u = ((c.x - a.x) * dy - (c.y - a.y) * dx) / den;
  return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6;
}
function retraces(a, b, c, d) {
  if (a.x === b.x && c.x === d.x && Math.abs(a.x - c.x) < .001) return Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y)) - Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y)) > .01;
  if (a.y === b.y && c.y === d.y && Math.abs(a.y - c.y) < .001) return Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) - Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)) > .01;
  return false;
}
function dist(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function source(kind, seed, count) {
  let state = seed + 7;
  const rand = () => (state = 1664525 * state + 1013904223 >>> 0) / 2 ** 32;
  const n = count ?? (kind === 'dense' ? 12 : 18);
  const es = [];
  const add = (a, b) => {
    if (a !== b) es.push([a, b]);
  };
  if (kind === 'fan') {
    for (let i = 1; i < n - 1; i++) {
      add(0, i);
      add(i, n - 1);
      if (i % 2) add(i, 0);
    }
  }
  if (kind === 'cycles') {
    for (let i = 0; i < n; i++) {
      add(i, (i + 1) % n);
      add((i + 1) % n, i);
      add(i, (i + 5) % n);
    }
  }
  if (kind === 'skips') {
    for (let i = 0; i < n - 1; i++) add(i, i + 1);
    for (let i = 0; i < n; i++) {
      add(i, (i + 7) % n);
      add(i, (i + 11) % n);
    }
  }
  if (kind === 'dense') {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (rand() < .44) add(i, j);
  }
  if (kind === 'ladder') {
    for (let i = 0; i < n - 2; i++) {
      add(i, i + 2);
      add(i + 2, i);
      if (i % 2 === 0) {
        add(i, i + 1);
        add(i + 1, i + 2);
      }
    }
  }
  if (kind === 'random') {
    for (let i = 0; i < n - 1; i++) add(i, i + 1);
    for (let i = 0; i < n * 3; i++) add(Math.floor(rand() * n), Math.floor(rand() * n));
  }
  if (seed % 2) es.reverse();
  return Array.from({
    length: n
  }, (_, i) => `Wireframe #f${i} w=${[100, 240, 620][(i + seed) % 3]} h=${[80, 210, 480][(i * 2 + seed) % 3]}\n  Typography "Screen ${i}"\n` + es.filter(e => e[0] === i).map(([a, b], k) => `  Button "${k % 5 === 0 ? 'i'.repeat(200) : k % 5 === 1 ? 'W'.repeat(120) : 'Action ' + a + ' to ' + b}" to=#f${b}`).join('\n')).join('\n');
}
function scene(src, dir, font) {
  const doc = parse(src),
    g = toFlowGraph(doc);
  setFontMetrics(font);
  try {
    const fs = layoutFrames(layout(doc), g, {
      direction: dir
    });
    const rs = connectorGeometry(fs.filter(f => f.visible).map(f => ({
      frame: f,
      x: f.x,
      y: f.y,
      w: f.w,
      h: f.h
    })), g, dir);
    const counts = {
        detached: 0,
        invalidAttachment: 0,
        ambiguousAttachment: 0,
        captionOverlap: 0,
        frameOverlap: 0,
        foreignShaft: 0,
        arrowhead: 0,
        ownArrowhead: 0,
        nonFinite: 0,
        diagonal: 0,
        ownShaft: 0,
        ownBend: 0,
        selfCross: 0,
        selfRetrace: 0
      },
      examples = {};
    const record = (name, data) => {
      counts[name]++;
      examples[name] ??= data;
    };
    const labs = rs.filter(r => r.label && r.labelAt).map(r => {
      const m = measureText(r.label, 12);
      return {
        r,
        box: {
          x: r.labelAt.x - m.w / 2 - 3,
          y: r.labelAt.y - m.h / 2 - 3,
          w: m.w + 6,
          h: m.h + 6
        }
      };
    });
    for (const r of rs) {
      for (let i = 1; i < r.points.length; i++) for (let j = i + 1; j < r.points.length; j++) {
        if (retraces(r.points[i - 1], r.points[i], r.points[j - 1], r.points[j])) record('selfRetrace', {
          route: r.index,
          i,
          j
        });
        if (j > i + 1 && properCross(r.points[i - 1], r.points[i], r.points[j - 1], r.points[j])) record('selfCross', {
          route: r.index,
          i,
          j
        });
      }
      for (const p of r.points) if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) record('nonFinite', r.index);
      for (let i = 1; i < r.points.length; i++) if (r.points[i].x !== r.points[i - 1].x && r.points[i].y !== r.points[i - 1].y) record('diagonal', r.index);
    }
    for (let i = 0; i < labs.length; i++) {
      const {
        r,
        box
      } = labs[i];
      const attachment = r.labelAttachment;
      const support = attachment && [r.points[attachment.segment], r.points[attachment.segment + 1]];
      if (!attachment || !support?.[0] || !support?.[1] || !['inline', 'adjacent'].includes(attachment.kind)) record('invalidAttachment', r.from);else {
        const [a, b] = support,
          p = attachment.anchor;
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || dist(p, a, b) > .01) record('invalidAttachment', r.from);
        if (attachment.kind === 'inline') {
          if (Math.hypot(p.x - r.labelAt.x, p.y - r.labelAt.y) > .01) record('detached', r.from);
        } else {
          const gap = boxDistance(box, {
            x: Math.min(a.x, b.x),
            y: Math.min(a.y, b.y),
            w: Math.abs(a.x - b.x),
            h: Math.abs(a.y - b.y)
          });
          if (gap < -.01 || gap > 8.01 || Math.abs(gap - attachment.gap) > .01) record('invalidAttachment', {
            from: r.from,
            gap
          });
          if (a.x === b.x ? Math.abs(p.y - r.labelAt.y) > .01 : Math.abs(p.x - r.labelAt.x) > .01) record('invalidAttachment', r.from);
          for (const other of rs) {
            for (let k = 0; k < other.points.length - 1; k++) {
              if (other === r && k === attachment.segment) continue;
              const c = other.points[k],
                d = other.points[k + 1];
              const distance = boxDistance(box, {
                x: Math.min(c.x, d.x),
                y: Math.min(c.y, d.y),
                w: Math.abs(c.x - d.x),
                h: Math.abs(c.y - d.y)
              });
              if (distance <= gap + .001) record('ambiguousAttachment', {
                from: r.from,
                other: other.from,
                distance,
                gap
              });
            }
          }
        }
      }
      const d = Math.min(...r.points.slice(1).map((p, k) => dist(r.labelAt, r.points[k], p)));
      if (attachment?.kind !== 'adjacent' && d > .01) record('detached', {
        from: r.from,
        to: r.to,
        label: r.label,
        d
      });
      const segments = r.points.slice(1).map((p, k) => [r.points[k], p]).filter(([a, b]) => Math.hypot(b.x - a.x, b.y - a.y) > .01);
      const intended = segments.findIndex(([a, b]) => dist(r.labelAt, a, b) < .01);
      for (let k = 0; k < segments.length; k++) {
        const [a, b] = segments[k];
        if (k !== intended && hits(a, b, box)) record('ownShaft', {
          route: r.index,
          segment: k,
          intended
        });
        if (k === intended && (inside(a, box) || inside(b, box))) record('ownBend', {
          route: r.index,
          segment: k
        });
      }
      for (let j = i + 1; j < labs.length; j++) if (overlap(box, labs[j].box)) record('captionOverlap', {
        a: r.index,
        b: labs[j].r.index
      });
      for (const f of fs) if (overlap(box, f)) record('frameOverlap', {
        route: r.index,
        frame: f.id
      });
      for (const other of rs) {
        if (other !== r && other.points.slice(1).some((p, k) => hits(other.points[k], p, box))) record('foreignShaft', {
          caption: r.index,
          other: other.index
        });
        const tip = other.points.at(-1),
          a = other.points.at(-2),
          ang = Math.atan2(tip.y - a.y, tip.x - a.x);
        const tri = [tip, {
          x: tip.x - 10 * Math.cos(ang - .45),
          y: tip.y - 10 * Math.sin(ang - .45)
        }, {
          x: tip.x - 10 * Math.cos(ang + .45),
          y: tip.y - 10 * Math.sin(ang + .45)
        }];
        if (tri.some(p => inside(p, box)) || tri.some((p, k) => hits(p, tri[(k + 1) % 3], box))) record(other === r ? 'ownArrowhead' : 'arrowhead', {
          caption: r.index,
          other: other.index
        });
      }
    }
    return {
      counts,
      examples,
      geometry: JSON.stringify(rs),
      routes: rs.length,
      frames: fs,
      crossingPairs: rs.reduce((n, r, i) => n + rs.slice(i + 1).filter(o => r.points.slice(1).some((b, k) => o.points.slice(1).some((d, j) => properCross(r.points[k], b, o.points[j], d)))).length, 0)
    };
  } finally {
    setFontMetrics();
  }
}
const fonts = [{
  width: 1,
  leading: 1.4
}, {
  width: .3,
  leading: .8
}, {
  width: 3,
  leading: 4
}];
for (const kind of ['fan', 'cycles', 'skips', 'dense', 'ladder', 'random']) {
  for (const seed of [1, 42]) for (const direction of ['TD', 'LR']) for (const font of fonts) {
    test(`caption stress: ${kind}, seed ${seed}, ${direction}, metrics ${font.width}/${font.leading}`, () => {
      const src = source(kind, seed),
        result = scene(src, direction, font);
      assert.deepEqual(Object.values(result.counts), Object.values(result.counts).map(() => 0), JSON.stringify(result.examples));
      assert.equal(result.geometry, scene(src, direction, font).geometry, 'routing is deterministic');
    });
  }
}
for (const name of ['sign-in', 'checkout', 'account-wizard']) for (const direction of ['TD', 'LR']) {
  test(`reported caption regression: ${name} ${direction}`, () => {
    const src = readFileSync(new URL(`./fixtures/flow-captions/${name}.wiremark`, import.meta.url), 'utf8');
    const result = scene(src, direction, fonts[0]);
    assert.ok(Object.values(result.counts).every(n => n === 0), JSON.stringify(result.examples));
    const geom = JSON.parse(result.geometry);
    for (let i = 0; i < geom.length; i++) for (let j = i + 1; j < geom.length; j++) {
      for (let a = 1; a < geom[i].points.length; a++) for (let b = 1; b < geom[j].points.length; b++) {
        assert.ok(!properCross(geom[i].points[a - 1], geom[i].points[a], geom[j].points[b - 1], geom[j].points[b]), 'simple reported scenes must remain planar');
      }
    }
    assert.equal(render(src).diagnostics.length, 0);
  });
}
for (const direction of ['TD', 'LR']) test(`large caption graph: 64 screens ${direction}`, () => {
  const result = scene(source('random', 7, 64), direction, fonts[0]);
  assert.ok(result.routes > 200);
  assert.ok(Object.values(result.counts).every(n => n === 0), JSON.stringify(result.examples));
});
for (const direction of ['TD', 'LR']) test(`caption envelopes keep disconnected graphs and singleton clear ${direction}`, () => {
  const base = readFileSync(new URL('./fixtures/flow-captions/account-wizard.wiremark', import.meta.url), 'utf8').replace(/^Flow TD/m, '');
  const src = Array.from({
    length: 3
  }, (_, i) => base.replaceAll('#', `#g${i}-`)).join('\n') + '\nWireframe #standalone w=300 h=600';
  const result = scene(src, direction, fonts[2]);
  assert.ok(Object.values(result.counts).every(n => n === 0), JSON.stringify(result.examples));
});
test('public rendering restores metrics after extreme caption fonts', () => {
  const src = readFileSync(new URL('./fixtures/flow-captions/sign-in.wiremark', import.meta.url), 'utf8');
  const before = render(src).svg;
  const custom = render(src, {
    fontFamily: 'Caption stress',
    fontWidth: 3,
    fontLeading: 4
  });
  assert.equal(custom.diagnostics.length, 0);
  assert.notEqual(custom.svg, before);
  assert.equal(render(src).svg, before);
});

// Captions may sit beside their owning shaft with explicit attachment metadata.
// Navigation ports never move to make room for an annotation.
const signInSource = readFileSync(new URL('./fixtures/flow-captions/sign-in.wiremark', import.meta.url), 'utf8');
const signInVariants = {
  exact: signInSource,
  narrow: signInSource.replace('#sign-in w=300', '#sign-in w=180'),
  wide: signInSource.replace('#sign-in w=300', '#sign-in w=800'),
  unequal: signInSource.replace('#member-home w=290', '#member-home w=600').replace('#admin-home w=290', '#admin-home w=100'),
  crowded: signInSource.replace('to=#member-home,#admin-home,#login-error', 'to=#member-home,#admin-home,#login-error,#sso,#locked\n  Button "Help" to=#help') + '\nWireframe #sso w=160 h=100\n  Button "Return" to=#sign-in\nWireframe #locked w=600 h=360\n  Button "Unlock" to=#sign-in\nWireframe #help w=240 h=80\n  Button "Back" to=#sign-in\n'
};
for (const [variant, src] of Object.entries(signInVariants)) for (const direction of ['TD', 'LR']) for (const font of fonts) {
  test(`caption attachment: ${variant} ${direction} metrics ${font.width}/${font.leading}`, () => {
    const result = scene(src, direction, font);
    assert.ok(Object.values(result.counts).every(n => n === 0), JSON.stringify(result.examples));
    const baselineCrossings = variant === 'crowded' && direction === 'TD' ? 4 : variant === 'unequal' && direction === 'TD' && font.width === 3 ? 1 : 0;
    assert.ok(result.crossingPairs <= baselineCrossings, 'annotation policy must not introduce crossings');
    if (variant === 'exact' && font.width === 1) {
      const target = JSON.parse(result.geometry).find(r => r.from === 'admin-home' && r.to === 'sign-in');
      assert.equal(target.points.length, 2, 'nearby annotation should keep admin return straight');
      const forward = JSON.parse(result.geometry).find(r => r.from === 'sign-in' && r.to === 'admin-home');
      assert.equal(forward.points.length, 2, 'caption placement must not transfer the detour to the opposite direction');
    }
  });
}

// Closely touching projected events must reserve identical capacity before and
// after component packing translates the plan into document coordinates.
test('fractional caption event boundaries survive disconnected component translation', () => {
  const src = source('cycles', 42),
    font = {
      width: 3,
      leading: 4
    };
  const original = scene(src, 'LR', font),
    base = JSON.parse(original.geometry);
  for (const height of [0.125, 695, 1000000]) {
    const shifted = scene(`Wireframe #unlinked w=200 h=${height}\n` + src, 'LR', font);
    assert.ok(Object.values(shifted.counts).every(n => n === 0), JSON.stringify(shifted.examples));
    const routes = JSON.parse(shifted.geometry),
      delta = routes[0].points[0].y - base[0].points[0].y;
    for (let i = 0; i < routes.length; i++) {
      assert.equal(routes[i].points.length, base[i].points.length);
      for (let j = 0; j < routes[i].points.length; j++) {
        assert.ok(Math.abs(routes[i].points[j].x - base[i].points[j].x) < 1e-6, 'main capacity unchanged');
        assert.ok(Math.abs(routes[i].points[j].y - base[i].points[j].y - delta) < 1e-6, 'cross geometry translates uniformly');
      }
    }
  }
});
