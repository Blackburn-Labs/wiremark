// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSegmentIndex, pathsCross, segCross } from '../src/routing.js';
test('crossing index matches brute force across seeded orthogonal routes and owner unions', () => {
  let state = 17;
  const number = () => (state = 1664525 * state + 1013904223 >>> 0) % 1000;
  const routes = Array.from({
    length: 200
  }, () => {
    const x = number(),
      y = number(),
      dx = number(),
      dy = number();
    return {
      points: [{
        x,
        y
      }, {
        x: dx,
        y
      }, {
        x: dx,
        y: dy
      }]
    };
  });
  const index = buildSegmentIndex(routes);
  for (let query = 0; query < 100; query++) {
    const x = number(),
      y = number();
    const points = [{
      x,
      y
    }, {
      x: number(),
      y
    }, {
      x: number(),
      y: number()
    }];
    // Keep every tested segment orthogonal.
    points[2].x = points[1].x;
    const excluded = routes[query],
      seed = new Set([routes[(query + 1) % routes.length]]);
    const expected = new Set(seed);
    for (const route of routes) if (route !== excluded && pathsCross(points, route.points)) expected.add(route);
    assert.deepEqual(index.crossingOwners(points, excluded, new Set(seed)), expected);
    const limited = index.crossingOwners(points, excluded, new Set(seed), 3);
    assert.equal(limited.size, Math.min(3, expected.size));
  }
});
test('crossing index preserves strict endpoint tolerance from the exact predicate', () => {
  const positions = [0, 5, 10, 10.1, 500, 989.9, 990, 995, 1000];
  const routes = positions.map(x => ({
    points: [{
      x,
      y: -100
    }, {
      x,
      y: 100
    }]
  }));
  const points = [{
    x: 0,
    y: 0
  }, {
    x: 1000,
    y: 0
  }];
  const expected = routes.filter(route => pathsCross(points, route.points));
  assert.deepEqual([...buildSegmentIndex(routes).crossingOwners(points, null)], expected);
});
test('sparse crossing query excludes thousands of out-of-range segments before exact work', () => {
  const routes = Array.from({
    length: 5000
  }, (_, i) => ({
    points: [{
      x: 100000 + i,
      y: -100
    }, {
      x: 100000 + i,
      y: 100
    }]
  }));
  const hit = {
    points: [{
      x: 50,
      y: -100
    }, {
      x: 50,
      y: 100
    }]
  };
  routes.push(hit);
  let calls = 0;
  const index = buildSegmentIndex(routes, (a, b, c, d) => {
    calls++;
    return segCross(a, b, c, d);
  });
  assert.deepEqual([...index.crossingOwners([{
    x: 0,
    y: 0
  }, {
    x: 100,
    y: 0
  }], null)], [hit]);
  assert.equal(calls, 1, 'query work follows nearby segments, not total graph size');
});
