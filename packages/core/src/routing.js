// @ts-check
import {
  measureText, CONNECTOR_SPREAD, FRAME_FLOW_GAP, CHANNEL_TRACK_GAP, CHANNEL_PAD,
  FLOW_LANE_MARGIN, FLOW_LANE_GAP, CONNECTOR_LABEL_PAD, CONNECTOR_LABEL_CLEAR, ARROW_HEAD, ARROW_SPREAD,
  CONNECTOR_LABEL_FONT_SIZE, CONNECTOR_LABEL_SAFETY_PAD, CONNECTOR_STROKE_PAD, ROUTING_RANK_UNIT, ROUTING_GEOMETRY_EPS, CONNECTOR_LABEL_ATTACHMENT_GAP,
  CONNECTOR_LABEL_STAGGER, CONNECTOR_LABEL_MAX_WIDTH, truncateText,
} from './metrics.js';

/**
 * Explicit annotation association, independent of navigation path geometry.
 * Inline captions sit on their supporting segment; adjacent captions sit beside
 * it without a leader stroke. The anchor is always on the identified segment.
 * @typedef {Object} CaptionAttachment
 * @property {'inline'|'adjacent'} kind
 * @property {number} segment zero-based index into the owning route's points
 * @property {{x:number,y:number}} anchor
 * @property {number} [gap] maximum physical paper-edge gap for adjacent captions
 */

/**
 * Channel/track connector routing for multi-frame flows (tasks/FLOW.md).
 *
 * A leaf module (imports only `metrics.js`, per the no-cycle convention) shared
 * by BOTH layout stages so the two agree on geometry without plumbing a plan
 * object across the pipeline:
 *
 *   - `frame-layout.js` calls `planFlow()` BEFORE it assigns main coordinates, to
 *     learn each inter-rank CHANNEL's required width and the cross-axis LANE
 *     reservations skip edges need.
 *   - `render.js` re-derives the same rank structure from the placed rects via
 *     `inferComponents()`, runs the IDENTICAL `planFlow()`, then `realizeRoutes()`
 *     turns the plan into absolute polylines.
 *
 * Both stages feed `planFlow` the same logical inputs (ranks, cross spans, face
 * lengths, edge declaration order) up to a UNIFORM cross shift, and every plan
 * decision is shift-invariant, so they compute byte-identical channel widths and
 * track orders. Recompute beats plumbing because a hand-built `placed` array in a
 * test then exercises the very code path production does.
 *
 * Everything works in MAIN/CROSS space (the same split frame-layout uses):
 *   - TD: main = +y (rank progression), cross = +x (spread within a rank)
 *   - LR: main = +x,                    cross = +y
 * A connector leaves a frame's main face, crosses the inter-rank channel on an
 * assigned parallel TRACK, and enters the next frame's main face. Skip-rank edges
 * detour onto a LANE outside the component's cross extent so they never cut a
 * frame they pass.
 *
 * @typedef {'TD'|'LR'} Direction
 * @typedef {{ x: number, y: number }} Point
 * @typedef {{ id: string, rank: number, cross0: number, cross1: number,
 *             mainNear?: number, mainFar?: number }} PlanNode
 * @typedef {{ from: string, to: string, label?: string, index: number }} PlanEdge
 */

/**
 * Collapse navigation links for display only, preserving first declaration order
 * and one route per direction. Both layout and rendering must use this view;
 * the public navigation graph keeps its individual labelled edges.
 * @param {{ from: string, to: string, label?: string }[]} edges
 * @returns {PlanEdge[]}
 */
export function visualEdges(edges) {
  /** @type {Map<string, { edge: PlanEdge, labels: Set<string> }>} */
  const groups = new Map();
  edges.forEach((e, index) => {
    const key = JSON.stringify([e.from, e.to]);
    let group = groups.get(key);
    if (!group) {
      group = { edge: { from: e.from, to: e.to, index }, labels: new Set() };
      groups.set(key, group);
    }
    if (e.label) group.labels.add(e.label);
  });
  return [...groups.values()].map(({ edge, labels }) => {
    if (labels.size) edge.label = mergedCaption([...labels]);
    return edge;
  });
}

/** Fit distinct captions using the active render's font metrics. @param {string[]} labels */
function mergedCaption(labels) {
  const full = labels.join(' / ');
  if (measureText(full, 12).w <= CONNECTOR_LABEL_MAX_WIDTH) return full;
  for (let count = labels.length - 1; count > 0; count--) {
    const candidate = `${labels.slice(0, count).join(' / ')} / +${labels.length - count}`;
    if (measureText(candidate, 12).w <= CONNECTOR_LABEL_MAX_WIDTH) return candidate;
  }
  const suffix = labels.length > 1 ? ` / +${labels.length - 1}` : '';
  const budget = CONNECTOR_LABEL_MAX_WIDTH - measureText(suffix, 12).w;
  let caption = truncateText(labels[0], 12, budget);
  // Glyph-based truncation can retain many narrow letters. Routing and the label
  // knockout use measureText's average width, so satisfy that budget as well.
  const chars = [...caption];
  while (measureText(caption, 12).w > budget && chars.length) {
    chars.pop();
    caption = chars.join('') + '...';
  }
  return caption + suffix;
}

const EPS = 0.5;

/* -------------------------------------------------------------------------- */
/*  Plan -- decisions that are identical in both stages (shift-invariant).     */
/* -------------------------------------------------------------------------- */

/**
 * Plan the routing for ONE connected component: classify each edge, anchor it on
 * its faces, assign tracks within each channel, size the channels, and reserve
 * lanes for skip edges. Reads only `id/rank/cross0/cross1` off each node (the
 * main coordinates are not needed to decide topology), so layout can call it with
 * provisional cross positions before it has placed anything on the main axis.
 *
 * @param {PlanNode[]} nodes
 * @param {PlanEdge[]} edges
 * @param {Direction} dir
 * @returns {{ maxRank: number, channelWidths: number[],
 *             lane: { lowExtent: number, highExtent: number }, routes: object[] }}
 */
export function planFlow(nodes, edges, dir) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const maxRank = nodes.reduce((m, n) => Math.max(m, n.rank), 0);
  const centerCross = (/** @type {PlanNode} */ n) => (n.cross0 + n.cross1) / 2;
  const faceLen = (/** @type {PlanNode} */ n) => n.cross1 - n.cross0;

  // Drawable edges (both ends present, distinct), in declaration order.
  /** @type {*[]} */
  const drawn = [];
  for (const e of edges) {
    const s = byId.get(e.from);
    const d = byId.get(e.to);
    if (!s || !d || s === d) continue;
    drawn.push({ ...e, s, d });
  }

  // A connector always uses a MAIN face -- the FAR (main+) face when it heads to a
  // deeper rank, the NEAR (main-) face when it heads to a shallower one -- so faces
  // follow the rank relation, never a center compare.
  for (const e of drawn) {
    const fwd = e.d.rank > e.s.rank;
    e.sFace = fwd ? 'far' : 'near';
    e.dFace = fwd ? 'near' : 'far';
    e.pair = pairKey(e.from, e.to);
  }

  // --- Classify by rank span: adjacent edges (|Δrank| == 1) cross a single
  // channel; skip edges (|Δrank| > 1) cross two channels with a lane between.
  for (const e of drawn) {
    const rs = e.s.rank, rd = e.d.rank;
    const diff = rd - rs;
    e.rankSpan = Math.abs(diff);
    if (e.rankSpan <= 1) {
      e.kind = 'adjacent';
      e.channel = Math.min(rs, rd);
    } else {
      e.kind = 'skip';
      const fwd = diff > 0;
      e.tailChannel = fwd ? rs : rs - 1;
      e.headChannel = fwd ? rd - 1 : rd;
    }
  }

  // --- Lane SIDES for skip edges. Side = the nearer cross edge by the two frames'
  // centres (decided BEFORE anchoring, so a skip can then anchor toward its lane).
  // Lane LEVELS are assigned lower down, once anchors are known.
  const skips = drawn.filter((e) => e.kind === 'skip');
  const crossMin = nodes.length ? Math.min(...nodes.map((n) => n.cross0)) : 0;
  const crossMax = nodes.length ? Math.max(...nodes.map((n) => n.cross1)) : 0;
  for (const e of skips) {
    const mean = (centerCross(e.s) + centerCross(e.d)) / 2;
    e.laneSide = (mean - crossMin) <= (crossMax - mean) ? 'low' : 'high';
  }

  // --- Anchors: per-pair slot ordering + intra-pair CONNECTOR_SPREAD clustering
  // (the scheme render.js used, lifted into cross space so both stages agree).
  // Intra-pair signed offset, applied the SAME way at both ends so a pair reads as
  // two close parallel lines; a lone edge gets 0.
  /** @type {Map<string, number[]>} */
  const byPair = new Map();
  drawn.forEach((e, i) => {
    const list = byPair.get(e.pair);
    if (list) list.push(i);
    else byPair.set(e.pair, [i]);
  });
  const poff = drawn.map(() => 0);
  for (const idxs of byPair.values()) {
    [...idxs]
      .sort((a, b) => (edgeKey(drawn[a]) < edgeKey(drawn[b]) ? -1 : 1))
      .forEach((i, t) => { poff[i] = (t - (idxs.length - 1) / 2) * CONNECTOR_SPREAD; });
  }

  // On each (frame, main-face), order the distinct pairs by the cross they aim at,
  // then hand each a slot fraction. A SKIP edge aims at its LANE side, not its far
  // target, so it anchors at the lane-side extreme of the face -- its short run to
  // the lane then hugs the side instead of sweeping across centred siblings.
  const aimOf = (/** @type {*} */ e, /** @type {PlanNode} */ other) =>
    e.kind === 'skip' ? (e.laneSide === 'low' ? -Infinity : Infinity) : centerCross(other);
  /** @type {Map<string, Map<string, number>>} */
  const facePairs = new Map();
  const note = (/** @type {string} */ fk, /** @type {string} */ pair, /** @type {number} */ aim) => {
    let m = facePairs.get(fk);
    if (!m) { m = new Map(); facePairs.set(fk, m); }
    if (!m.has(pair)) m.set(pair, aim);
  };
  for (const e of drawn) {
    note(`${e.from}|${e.sFace}`, e.pair, aimOf(e, e.d));
    note(`${e.to}|${e.dFace}`, e.pair, aimOf(e, e.s));
  }
  /** @type {Map<string, Map<string, number>>} */
  const slot = new Map();
  for (const [fk, pairs] of facePairs) {
    const ordered = [...pairs.entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
    const fracs = new Map();
    ordered.forEach(([pair], j) => fracs.set(pair, (j + 1) / (ordered.length + 1)));
    slot.set(fk, fracs);
  }
  const fracOf = (/** @type {string} */ fk, /** @type {string} */ pair) =>
    /** @type {Map<string, number>} */ (slot.get(fk))?.get(pair) ?? 0.5;
  const anchorCross = (/** @type {PlanNode} */ n, /** @type {number} */ frac, /** @type {number} */ off) => {
    const len = faceLen(n);
    return n.cross0 + Math.max(4, Math.min(len - 4, len * frac + off));
  };
  drawn.forEach((e, i) => {
    e.tailCross = anchorCross(e.s, fracOf(`${e.from}|${e.sFace}`, e.pair), poff[i]);
    e.headCross = anchorCross(e.d, fracOf(`${e.to}|${e.dFace}`, e.pair), poff[i]);
    e.poff = poff[i];
    if (e.kind === 'adjacent') e.straight = Math.abs(e.tailCross - e.headCross) < EPS;
  });

  // --- Lane LEVELS (now that anchors are known). Nest by rank span, then by anchor
  // proximity to the lane side: the skip whose anchor sits NEAREST the side takes the
  // OUTERMOST lane. Ordering by declaration index instead let two same-pair / same-
  // span skips -- a back-link to an ancestor, or two links to one deep screen -- put
  // the nearer-anchored edge on the INNER lane, forcing it to sweep across the other
  // (a crossing). The key is a cross DIFFERENCE, so it stays shift-invariant; index
  // is the deterministic final tie-break. Level 0 is innermost (nearest the frames).
  const towardSide = (/** @type {*} */ e) =>
    (e.laneSide === 'low' ? -1 : 1) * (e.tailCross + e.headCross) / 2;
  let lowMax = -1, highMax = -1;
  for (const side of /** @type {const} */ (['low', 'high'])) {
    skips.filter((e) => e.laneSide === side)
      .sort((a, b) => a.rankSpan - b.rankSpan || towardSide(a) - towardSide(b) || a.index - b.index)
      .forEach((e, lvl) => {
        e.laneLevel = lvl;
        if (side === 'low') lowMax = Math.max(lowMax, lvl);
        else highMax = Math.max(highMax, lvl);
      });
  }
  for (const e of skips) {
    const reach = FLOW_LANE_MARGIN + e.laneLevel * FLOW_LANE_GAP;
    e.laneCross = e.laneSide === 'low' ? crossMin - reach : crossMax + reach;
  }
  const lane = {
    lowExtent: lowMax >= 0 ? FLOW_LANE_MARGIN + lowMax * FLOW_LANE_GAP : 0,
    highExtent: highMax >= 0 ? FLOW_LANE_MARGIN + highMax * FLOW_LANE_GAP : 0,
  };

  // --- Across-runs, grouped per channel. An adjacent edge contributes one run;
  // a skip edge contributes a stub run in each of its two channels. A run whose
  // two cross ends coincide is STRAIGHT and consumes no track.
  /** @type {Map<number, *[]>} */
  const channelRuns = new Map();
  const addRun = (/** @type {number} */ ch, /** @type {*} */ run) => {
    const list = channelRuns.get(ch);
    if (list) list.push(run);
    else channelRuns.set(ch, [run]);
  };
  for (const e of drawn) {
    if (e.kind === 'adjacent') {
      const fwd = e.d.rank > e.s.rank;
      addRun(e.channel, {
        e, role: 'adjacent', straight: e.straight,
        fromCross: e.tailCross, toCross: e.headCross,
        fromSide: fwd ? 'top' : 'bottom', toSide: fwd ? 'bottom' : 'top',
      });
    } else {
      const fwd = e.d.rank > e.s.rank;
      addRun(e.tailChannel, {
        e, role: 'skipTail', straight: false,
        fromCross: e.tailCross, toCross: e.laneCross,
        fromSide: fwd ? 'top' : 'bottom', toSide: 'lane',
      });
      addRun(e.headChannel, {
        e, role: 'skipHead', straight: false,
        fromCross: e.laneCross, toCross: e.headCross,
        fromSide: 'lane', toSide: fwd ? 'bottom' : 'top',
      });
    }
  }

  // --- Track assignment per channel: order the bending runs to minimise
  // crossings (then keep labels central), keeping each pair contiguous.
  for (const [, runs] of channelRuns) {
    const bending = runs.filter((r) => !r.straight);
    if (!bending.length) continue;
    const order = orderTracks(bending);
    const k = order.length;
    order.forEach((r, p) => {
      r.trackOffset = (p - (k - 1) / 2) * CHANNEL_TRACK_GAP;
      if (r.role === 'adjacent') r.e.adjTrackOffset = r.trackOffset;
      else if (r.role === 'skipTail') r.e.tailTrackOffset = r.trackOffset;
      else r.e.headTrackOffset = r.trackOffset;
    });
  }

  // --- Channel widths: hold the tracks plus padding, then widen for any label.
  const channelWidths = new Array(maxRank).fill(FRAME_FLOW_GAP);
  for (const [ch, runs] of channelRuns) {
    if (ch < 0 || ch >= maxRank) continue; // degenerate guard (hand-built rects)
    const k = runs.filter((r) => !r.straight).length;
    let w = Math.max(FRAME_FLOW_GAP, 2 * CHANNEL_PAD + Math.max(0, k - 1) * CHANNEL_TRACK_GAP);
    let labelStack = 0;
    let labelCount = 0;
    for (const r of runs) {
      if (!r.e.label || r.role === 'skipHead') continue; // a skip's label rides its tail run
      const ext = labelExtentMain(r.e.label, dir);
      labelStack += ext + 2 * CONNECTOR_LABEL_PAD;
      labelCount++;
      const off = r.trackOffset ?? 0;
      w = Math.max(w, 2 * Math.abs(off) + ext + 2 * (CONNECTOR_LABEL_PAD + CONNECTOR_LABEL_CLEAR));
    }
    // Leave enough space to separate caption boxes even when all their cross
    // spans collide. placeLabels uses that room only where collisions occur.
    if (labelCount) w = Math.max(w, labelStack + (labelCount - 1) * CONNECTOR_LABEL_STAGGER + 2 * CONNECTOR_LABEL_CLEAR);
    channelWidths[ch] = w;
  }

  // --- Routes, carrying every decision realize needs (cross anchors are in the
  // coordinate frame these nodes were given -- absolute when render calls us).
  const routes = drawn.map((e) => {
    const base = {
      index: e.index, from: e.from, to: e.to, label: e.label,
      kind: e.kind, tailFace: e.sFace, headFace: e.dFace,
      tailCross: e.tailCross, headCross: e.headCross,
    };
    if (e.kind === 'adjacent') {
      return { ...base, channel: e.channel, straight: e.straight, trackOffset: e.adjTrackOffset ?? 0 };
    }
    return {
      ...base, tailChannel: e.tailChannel, headChannel: e.headChannel,
      tailTrackOffset: e.tailTrackOffset ?? 0, headTrackOffset: e.headTrackOffset ?? 0,
      laneCross: e.laneCross, laneSide: e.laneSide, laneLevel: e.laneLevel,
    };
  });

  const plan = { maxRank, channelWidths, lane, routes };
  return planCaptions(plan, nodes, dir);
}

/**
 * Order a channel's bending runs onto tracks. Each PAIR is one indivisible UNIT
 * (so a bidirectional pair's shafts stay contiguous AND a third edge can hop the
 * whole pair in one move -- adjacent run-swaps alone get stuck against a pair).
 * Seed units by pair centroid, then hill-climb on `[crossings, labelCentrality]`
 * via adjacent UNIT swaps + per-unit reversals (the bidirectional flip), counting
 * crossings on NORMALISED geometry (track main = order index, gap-width-invariant,
 * so layout-time and render-time agree).
 * @param {*[]} bending @returns {*[]}
 */
function orderTracks(bending) {
  const mid = (/** @type {*} */ r) => (r.fromCross + r.toCross) / 2;
  /** @type {Map<string, *[]>} */
  const groups = new Map();
  for (const r of bending) {
    const g = groups.get(r.e.pair);
    if (g) g.push(r);
    else groups.set(r.e.pair, [r]);
  }
  let units = [...groups.values()].map((runs) =>
    runs.slice().sort((a, b) => a.e.poff - b.e.poff || a.e.index - b.e.index));
  const centroid = (/** @type {*[]} */ u) => u.reduce((s, r) => s + mid(r), 0) / u.length;
  units.sort((a, b) => centroid(a) - centroid(b) || (a[0].e.pair < b[0].e.pair ? -1 : 1));

  const cost = (/** @type {*[][]} */ us) => trackCost(us.flat());
  const better = (/** @type {[number,number]} */ x, /** @type {[number,number]} */ y) =>
    x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
  let curCost = cost(units);
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 200) {
    improved = false;
    for (let i = 0; i < units.length - 1; i++) {
      const cand = units.slice();
      [cand[i], cand[i + 1]] = [cand[i + 1], cand[i]];
      const cc = cost(cand);
      if (better(cc, curCost)) { units = cand; curCost = cc; improved = true; }
    }
    for (let i = 0; i < units.length; i++) {
      if (units[i].length < 2) continue;
      const cand = units.slice();
      cand[i] = units[i].slice().reverse();
      const cc = cost(cand);
      if (better(cc, curCost)) { units = cand; curCost = cc; improved = true; }
    }
  }
  return units.flat();
}

/** Lexicographic `[crossings, labelCentrality]` over the normalised track order. @param {*[]} order @returns {[number, number]} */
function trackCost(order) {
  const K = order.length;
  let crossings = 0;
  for (let i = 0; i < order.length; i++)
    for (let j = i + 1; j < order.length; j++)
      if (pathsCross(normRun(order[i], i, K), normRun(order[j], j, K))) crossings++;
  let central = 0;
  order.forEach((r, p) => { if (r.e.label) central += Math.abs(p - (K - 1) / 2); });
  return [crossings, central];
}

/**
 * A run's normalised polyline at order position `p`: channel top = 0, bottom =
 * K+2, the track at p+1. A `lane`-sided end exits laterally (stays at the track),
 * so its connecting stub is degenerate. (x = cross, y = main.)
 * @param {*} run @param {number} p @param {number} K @returns {Point[]}
 */
function normRun(run, p, K) {
  const track = p + 1;
  const sideMain = (/** @type {string} */ s) => (s === 'top' ? 0 : s === 'bottom' ? K + 2 : track);
  return [
    { x: run.fromCross, y: sideMain(run.fromSide) },
    { x: run.fromCross, y: track },
    { x: run.toCross, y: track },
    { x: run.toCross, y: sideMain(run.toSide) },
  ];
}

/* -------------------------------------------------------------------------- */
/*  Realize -- turn a plan into absolute polylines (render only).              */
/* -------------------------------------------------------------------------- */

/**
 * Turn a plan into absolute connector polylines. `nodes` carry absolute
 * main/cross geometry; `bands[r]` is rank r's main interval `{near, far}` so a
 * channel sits between `bands[c].far` and `bands[c+1].near`.
 * @param {ReturnType<typeof planFlow>} plan
 * @param {PlanNode[]} nodes
 * @param {PlanEdge[]} _edges
 * @param {{ near: number, far: number }[]} bands
 * @param {{ crossMin: number, crossMax: number }} _bbox
 * @param {Direction} dir
 * @returns {object[]}
 */
function naturalRoutes(plan, nodes, _edges, bands, _bbox, dir) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const toXY = (/** @type {number} */ cross, /** @type {number} */ main) =>
    dir === 'LR' ? { x: main, y: cross } : { x: cross, y: main };
  const faceMain = (/** @type {*} */ n, /** @type {string} */ face) => (face === 'far' ? n.mainFar : n.mainNear);
  const channelCenter = (/** @type {number} */ c) => {
    if (plan.channelCenters) return plan.channelCenters[c];
    const near = bands[c]?.far, far = bands[c + 1]?.near;
    if (near == null || far == null) return far ?? near ?? 0;
    return far <= near ? far : (near + far) / 2; // degenerate guard
  };
  const clampTrack = (/** @type {number} */ m, /** @type {number} */ c) => {
    const near = bands[c]?.far, far = bands[c + 1]?.near;
    if (near == null || far == null) return m;
    return far <= near ? far : Math.max(near, Math.min(far, m));
  };

  /** @type {*[]} */
  const out = [];
  for (const r of plan.routes) {
    const s = byId.get(r.from), d = byId.get(r.to);
    if (!s || !d) continue;
    const tail = toXY(r.tailCross, faceMain(s, r.tailFace));
    const head = toXY(r.headCross, faceMain(d, r.headFace));
    /** @type {Point[]} */
    let points;
    let labelMain, labelChannel, labelSpan;
    if (r.kind === 'adjacent') {
      if (r.straight) {
        points = [tail, head];
        labelMain = channelCenter(r.channel);
      } else {
        const m = clampTrack(channelCenter(r.channel) + r.trackOffset, r.channel);
        points = [tail, toXY(r.tailCross, m), toXY(r.headCross, m), head];
        labelMain = m;
      }
      labelChannel = r.channel;
      labelSpan = [r.tailCross, r.headCross];
    } else {
      const tm = clampTrack(channelCenter(r.tailChannel) + r.tailTrackOffset, r.tailChannel);
      const hm = clampTrack(channelCenter(r.headChannel) + r.headTrackOffset, r.headChannel);
      points = [
        tail,
        toXY(r.tailCross, tm),
        toXY(r.laneCross, tm),
        toXY(r.laneCross, hm),
        toXY(r.headCross, hm),
        head,
      ];
      labelMain = tm;
      labelChannel = r.tailChannel;
      labelSpan = [r.tailCross, r.laneCross];
    }
    /** @type {*} */
    const route = { index: r.index, from: r.from, to: r.to, tail, head, points };
    if (r.label) {
      route.label = r.label;
      route._labelMain = labelMain;
      route._labelChannel = labelChannel;
      route._labelSpan = labelSpan;
    }
    out.push(route);
  }

  return out;
}

/**
 * Caption geometry is planned in channel-relative coordinates before frames are
 * placed. A caption either sits on a clear segment of the ordinary route or its
 * adjacent side annotation, or its OWN route visits a reserved caption bay. A bounded migration loop
 * rechecks every attachment after a reroute. Each retry reserves another
 * annotation slot or bans one side annotation, bounding the loop by twice the
 * labelled edge count. Navigation ports are never changed by annotations.
 * Rank heights are immaterial here: captions and detours stay inside channels.
 * Compact pockets are preferred; a single exterior retry bounds greedy failures.
 * @param {*} plan
 * @param {PlanNode[]} nodes
 * @param {Direction} dir
 * @param {boolean} [forceExterior]
 */
function planCaptions(plan, nodes, dir, forceExterior = false) {
  const naturalWidths = [...plan.channelWidths];
  const reserved = new Set();
  const detourOnly = new Set();
  const labelled = plan.routes.filter(r => r.label);
  const toXY = (cross, main) => dir === 'LR' ? {
    x: main,
    y: cross
  } : {
    x: cross,
    y: main
  };
  const mainOf = p => dir === 'LR' ? p.x : p.y;
  const crossOf = p => dir === 'LR' ? p.y : p.x;
  // Measurements belong to this plan: never retain a font metric across renders.
  const measurements = new Map();
  const measure = label => {
    if (!measurements.has(label)) measurements.set(label, measureText(label, CONNECTOR_LABEL_FONT_SIZE));
    return measurements.get(label);
  };
  const boxAt = (point, label) => captionBox(point, label, measure(label));
  const extent = label => {
    const e = measure(label);
    return {
      main: dir === 'LR' ? e.w : e.h,
      cross: dir === 'LR' ? e.h : e.w
    };
  };
  const extra = CONNECTOR_LABEL_CLEAR + CONNECTOR_LABEL_PAD + 2 * CONNECTOR_LABEL_SAFETY_PAD;
  const baseCross = Math.max(...nodes.map(n => n.cross1)) + plan.lane.highExtent;
  const widest = Math.max(0, ...labelled.map(r => extent(r.label).cross));
  const baseLow = Math.min(...nodes.map(n => n.cross0)) - plan.lane.lowExtent;
  const middle = (Math.min(...nodes.map(n => n.cross0)) + Math.max(...nodes.map(n => n.cross1))) / 2;
  const routeByIndex = new Map(plan.routes.map(r => [r.index, r]));
  const baySide = r => (r.tailCross + r.headCross) / 2 < middle ? -1 : 1;
  const bayCenterFor = side => side < 0 ? baseLow - extra - widest / 2 : baseCross + extra + widest / 2;
  const bayTurnFor = side => bayCenterFor(side) + side * (widest / 2 + extra);
  let finalRoutes, finalBands;
  for (let pass = 0; pass <= 2 * labelled.length; pass++) {
    const {
      widths,
      slots
    } = reserveCaptionSlots(plan.routes, reserved, naturalWidths, extent, extra);
    plan.channelWidths = widths;
    const bands = captionBands(widths);
    const fakeNodes = nodes.map(n => ({
      ...n,
      mainNear: bands[n.rank].near,
      mainFar: bands[n.rank].far
    }));
    // Keep ordinary tracks in their original part of the enlarged channel.
    const rs = naturalRoutes({
      ...plan,
      channelCenters: naturalWidths.map((w, i) => bands[i].far + w / 2)
    }, fakeNodes, [], bands, {}, dir);
    const geometry = new Map(rs.map(route => [route, {
      segments: route.points.slice(1).map((b, i) => ({
        a: route.points[i],
        b
      })),
      head: arrowBox(route)
    }]));
    // Channel indexes are local to this pass and invalidated after a detour.
    const channels = new Map();
    let crossCoordinates;
    const crosses = () => crossCoordinates ??= [...new Set(rs.flatMap(route => route.points.map(crossOf)))];
    const obstaclesFor = ch => {
      if (!channels.has(ch)) {
        const near = bands[ch].far,
          far = bands[ch + 1].near;
        channels.set(ch, rs.map(route => {
          const g = geometry.get(route);
          const segments = g.segments.filter(s => Math.min(mainOf(s.a), mainOf(s.b)) <= far && Math.max(mainOf(s.a), mainOf(s.b)) >= near);
          const headNear = dir === 'LR' ? g.head.x : g.head.y;
          const headFar = headNear + (dir === 'LR' ? g.head.w : g.head.h);
          const head = headNear <= far && headFar >= near ? g.head : null;
          return {
            route,
            segments,
            head
          };
        }).filter(g => g.segments.length || g.head));
      }
      return channels.get(ch);
    };
    let spatial = buildSegmentIndex(rs);
    const seated = [];
    // Reserved slots mean inline placement failed, not that a route must bend.
    let retryAnnotations = false;
    for (const r of rs) if (reserved.has(r.index)) {
      const slot = slots.get(r.index),
        m = bands[slot.ch].far + slot.offset;
      // Annotation slots are reserved independently of route bends. A nearby
      // unambiguous side label keeps the already planned navigation path intact.
      const spec = routeByIndex.get(r.index);
      const forward = mainOf(r.points[0]) < mainOf(r.points.at(-1));
      const adjacent = detourOnly.has(r.index) ? null : placeAdjacentCaption(r, rs, seated, forward ? m : m + slot.step, dir, measure(r.label));
      if (adjacent) {
        r.labelAt = adjacent.labelAt;
        r.labelAttachment = adjacent.attachment;
        seated.push(adjacent.box);
        continue;
      }
      const old = r.points,
        c = crossOf(mainOf(old[0]) < mainOf(old.at(-1)) ? spec.kind === 'adjacent' ? old.at(-1) : old[2] : old[0]),
        e = extent(r.label);
      const turns = [bayTurnFor(-1), bayTurnFor(1), c - e.cross - 2 * extra, c + e.cross + 2 * extra];
      for (const cross of crosses()) {
        turns.push(cross - extra, cross + extra, cross - e.cross - 2 * extra, cross + e.cross + 2 * extra);
      }
      const start = forward ? m : m + slot.step,
        end = forward ? m + slot.step : m;
      // Insert the caption visit into the stem crossing the reserved rows;
      // preserve the original across-run and its crossing-minimizing order.
      const prefix = forward ? spec.kind === 'adjacent' ? old.slice(0, -1) : old.slice(0, 3) : old.slice(0, 1);
      const suffix = forward ? spec.kind === 'adjacent' ? old.slice(-1) : old.slice(3) : old.slice(1);
      const stemCross = crossOf(prefix.at(-1));
      const fixedOwners = spatial.crossingOwners([...prefix, toXY(stemCross, start)], r);
      spatial.crossingOwners([toXY(stemCross, end), ...suffix], r, fixedOwners);
      const unavoidable = fixedOwners.size;
      const choices = forceExterior ? [bayTurnFor(baySide(spec))] : [...new Set(turns)];
      // Fixed portions supply a proven lower bound on crossed route pairs. The
      // first safe reach-ordered choice attaining it is the exact full-sort winner.
      const supportingSegment = prefix.length;
      let chosen = null;
      for (const turn of choices.sort((a, b) => stableDistance(Math.abs(a - c), Math.abs(b - c)))) {
        const evaluate = () => {
          const side = Math.sign(turn - c),
            center = turn - side * (e.cross / 2 + extra);
          if (!side || Math.abs(turn - c) < e.cross + 2 * extra) return null;
          const points = [...prefix, toXY(stemCross, start), toXY(turn, start), toXY(turn, end), toXY(stemCross, end), ...suffix];
          const labelAt = toXY(center, start),
            box = boxAt(labelAt, r.label);
          if (seated.some(b => boxesOverlap(box, b))) return null;
          if (points.slice(1).some((p, i) => i !== supportingSegment && segmentHits(points[i], p, box))) return null;
          for (const obstacles of obstaclesFor(slot.ch)) {
            if (obstacles.head && boxesOverlap(obstacles.head, box)) return null;
            if (obstacles.route !== r && obstacles.segments.some(s => segmentHits(s.a, s.b, box))) return null;
          }
          // A detour must also respect captions already frozen in this pass.
          if (seated.some(box => points.slice(1).some((p, i) => segmentHits(points[i], p, box) || box.adjacent && segmentBoxDistance(box.adjacent.physical, points[i], p) <= CONNECTOR_LABEL_ATTACHMENT_GAP + ROUTING_GEOMETRY_EPS))) return null;
          const owners = spatial.crossingOwners([toXY(stemCross, start), toXY(turn, start), toXY(turn, end), toXY(stemCross, end)], r, new Set(fixedOwners), chosen?.crossings);
          const crossings = owners.size;
          if (chosen && crossings >= chosen.crossings) return null;
          return {
            points,
            labelAt,
            box,
            crossings,
            reach: Math.abs(turn - c)
          };
        };
        const candidate = evaluate();
        if (candidate && (!chosen || candidate.crossings < chosen.crossings)) chosen = candidate;
        if (chosen?.crossings === unavoidable) break;
      }
      if (!chosen) {
        const adjacentOwners = seated.filter(box => box.adjacent).map(box => box.adjacent.owner);
        if (adjacentOwners.length) {
          for (const owner of adjacentOwners) detourOnly.add(owner.index);
          retryAnnotations = true;
          break;
        }
        if (!forceExterior) return planCaptions({
          ...plan,
          channelWidths: naturalWidths
        }, nodes, dir, true);
        throw new Error('No caption detour available');
      }
      r.points = chosen.points;
      r.labelAt = chosen.labelAt;
      r.labelAttachment = {
        kind: 'inline',
        segment: supportingSegment,
        anchor: {
          ...chosen.labelAt
        }
      };
      seated.push(chosen.box);
      geometry.get(r).segments = r.points.slice(1).map((b, i) => ({
        a: r.points[i],
        b
      }));
      spatial = buildSegmentIndex(rs);
      channels.delete(slot.ch);
      crossCoordinates = undefined;
    }
    if (retryAnnotations) continue;
    let migrated = false;
    for (const r of rs) {
      if (!r.label || reserved.has(r.index)) continue;
      const ch = r._labelChannel,
        near = bands[ch]?.far,
        far = near + naturalWidths[ch];
      const preferred = toXY((r._labelSpan[0] + r._labelSpan[1]) / 2, r._labelMain);
      const candidates = onRouteCaptionCandidates(r, crosses(), near, far, dir, extra, measure(r.label), obstaclesFor(ch), seated);
      candidates.sort((a, b) => stableDistance(Math.hypot(a.x - preferred.x, a.y - preferred.y), Math.hypot(b.x - preferred.x, b.y - preferred.y)));
      const found = candidates.find(p => {
        const box = boxAt(p, r.label);
        if (r.points.slice(1).some((b, i) => i !== p.segment && segmentHits(r.points[i], b, box))) return false;
        return !seated.some(b => boxesOverlap(box, b)) && obstaclesFor(ch).every(obstacles => {
          if (obstacles.head && boxesOverlap(obstacles.head, box)) return false;
          return obstacles.route === r || !obstacles.segments.some(s => segmentHits(s.a, s.b, box));
        });
      });
      if (found) {
        r.labelAt = {
          x: found.x,
          y: found.y
        };
        r.labelAttachment = {
          kind: 'inline',
          segment: found.segment,
          anchor: {
            x: found.x,
            y: found.y
          }
        };
        seated.push(boxAt(found, r.label));
      } else {
        reserved.add(r.index);
        migrated = true;
      }
    }
    // A later constrained reroute must not steal an earlier annotation's
    // closest-shaft association. Ban that side placement and replan boundedly.
    for (const route of rs) if (route.labelAttachment?.kind === 'adjacent') {
      if (!adjacentOwnershipClear(route, physicalCaptionBox(route.labelAt, measure(route.label)), rs, route.labelAttachment.segment)) {
        detourOnly.add(route.index);
        migrated = true;
      }
    }
    if (!migrated) {
      finalRoutes = rs;
      finalBands = bands;
      break;
    }
  }
  if (!finalRoutes || !finalBands) throw new Error('Caption planning did not converge');
  if (reserved.size) {
    const points = finalRoutes.flatMap(r => r.points);
    const boxes = finalRoutes.filter(r => r.label).map(r => boxAt(r.labelAt, r.label));
    const min = Math.min(...points.map(crossOf), ...boxes.map(b => dir === 'LR' ? b.y : b.x));
    const max = Math.max(...points.map(crossOf), ...boxes.map(b => dir === 'LR' ? b.y + b.h : b.x + b.w));
    plan.lane.lowExtent = Math.max(plan.lane.lowExtent, Math.min(...nodes.map(n => n.cross0)) - min + extra);
    plan.lane.highExtent = Math.max(plan.lane.highExtent, max - Math.max(...nodes.map(n => n.cross1)) + extra);
  }
  plan.captionRoutes = finalRoutes;
  plan.captionBands = finalBands;
  return plan;
}
/**
 * Side annotation contract: the anchor stays on one existing support segment,
 * while the physical paper edge is at most one short gap from it. No leader or
 * navigation segment is drawn. Closest-segment checks reject ambiguous ties.
 * @param {*} route @param {*[]} routes @param {{x:number,y:number,w:number,h:number}[]} seated
 * @param {number} row @param {Direction} dir @param {{w:number,h:number}} text
 */
function placeAdjacentCaption(route, routes, seated, row, dir, text) {
  const mainOf = p => dir === 'LR' ? p.x : p.y,
    crossOf = p => dir === 'LR' ? p.y : p.x;
  const toXY = (cross, main) => dir === 'LR' ? {
    x: main,
    y: cross
  } : {
    x: cross,
    y: main
  };
  const main = (dir === 'LR' ? text.w : text.h) / 2 + CONNECTOR_LABEL_PAD + CONNECTOR_LABEL_SAFETY_PAD;
  const cross = (dir === 'LR' ? text.h : text.w) / 2 + CONNECTOR_LABEL_PAD + CONNECTOR_LABEL_ATTACHMENT_GAP;
  for (let segment = 0; segment < route.points.length - 1; segment++) {
    const a = route.points[segment],
      b = route.points[segment + 1];
    if (crossOf(a) !== crossOf(b)) continue;
    if (row - main < Math.min(mainOf(a), mainOf(b)) || row + main > Math.max(mainOf(a), mainOf(b))) continue;
    const anchor = toXY(crossOf(a), row);
    for (const side of [-1, 1]) {
      const labelAt = toXY(crossOf(a) + side * cross, row),
        box = captionBox(labelAt, route.label, text);
      if (seated.some(other => boxesOverlap(box, other))) continue;
      const physical = physicalCaptionBox(labelAt, text);
      if (adjacentOwnershipClear(route, physical, routes, segment)) return {
        labelAt,
        box: {
          ...box,
          adjacent: {
            physical,
            owner: route
          }
        },
        attachment: {
          kind: 'adjacent',
          segment,
          anchor,
          gap: CONNECTOR_LABEL_ATTACHMENT_GAP
        }
      };
    }
  }
  return null;
}
/** Actual drawn paper knockout, excluding the planner's extra safety margin.
 * @param {Point} p @param {{w:number,h:number}} text
 */
function physicalCaptionBox(p, text) {
  return {
    x: p.x - text.w / 2 - CONNECTOR_LABEL_PAD,
    y: p.y - text.h / 2 - CONNECTOR_LABEL_PAD,
    w: text.w + 2 * CONNECTOR_LABEL_PAD,
    h: text.h + 2 * CONNECTOR_LABEL_PAD
  };
}
/** The supporting shaft must be uniquely closest to an adjacent annotation.
 * @param {*} route @param {{x:number,y:number,w:number,h:number}} physical @param {*[]} routes @param {number} segment
 */
function adjacentOwnershipClear(route, physical, routes, segment) {
  for (const other of routes) {
    if (rectangleDistance(physical, arrowBox(other)) <= CONNECTOR_LABEL_ATTACHMENT_GAP + ROUTING_GEOMETRY_EPS) return false;
    for (let i = 0; i < other.points.length - 1; i++) {
      if (other === route && i === segment) continue;
      if (segmentBoxDistance(physical, other.points[i], other.points[i + 1]) <= CONNECTOR_LABEL_ATTACHMENT_GAP + ROUTING_GEOMETRY_EPS) return false;
    }
  }
  return true;
}
/** @param {{x:number,y:number,w:number,h:number}} a @param {{x:number,y:number,w:number,h:number}} b */
function rectangleDistance(a, b) {
  return Math.hypot(Math.max(a.x - b.x - b.w, b.x - a.x - a.w, 0), Math.max(a.y - b.y - b.h, b.y - a.y - a.h, 0));
}
/** @param {{x:number,y:number,w:number,h:number}} box @param {Point} a @param {Point} b */
function segmentBoxDistance(box, a, b) {
  return rectangleDistance(box, {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y)
  });
}

/**
 * Conservative axis index for exact proper-crossing tests. Index lifetime is one
 * planning pass, and every accepted reroute rebuilds it before another query.
 * @param {*[]} routes
 * @param {typeof segCross} [crossing] exact predicate, injectable for work-count tests
 */
export function buildSegmentIndex(routes, crossing = segCross) {
  const vertical = [],
    horizontal = [];
  for (const owner of routes) for (let i = 1; i < owner.points.length; i++) {
    const a = owner.points[i - 1],
      b = owner.points[i];
    const isVertical = a.x === b.x;
    (isVertical ? vertical : horizontal).push({
      a,
      b,
      owner,
      key: isVertical ? a.x : a.y
    });
  }
  vertical.sort((a, b) => a.key - b.key);
  horizontal.sort((a, b) => a.key - b.key);
  const lower = (array, key) => {
    let lo = 0,
      hi = array.length;
    while (lo < hi) {
      const mid = lo + hi >>> 1;
      if (array[mid].key < key) lo = mid + 1;else hi = mid;
    }
    return lo;
  };
  return {
    crossingOwners(points, exclude, owners = new Set(), limit = Infinity) {
      if (owners.size >= limit) return owners;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          isVertical = a.x === b.x;
        const opposite = isVertical ? horizontal : vertical;
        const min = isVertical ? Math.min(a.y, b.y) : Math.min(a.x, b.x);
        const max = isVertical ? Math.max(a.y, b.y) : Math.max(a.x, b.x);
        for (let j = lower(opposite, min); j < opposite.length && opposite[j].key <= max; j++) {
          const entry = opposite[j];
          if (entry.owner === exclude || owners.has(entry.owner)) continue;
          if (crossing(a, b, entry.a, entry.b)) {
            owners.add(entry.owner);
            if (owners.size >= limit) return owners;
          }
        }
      }
      return owners;
    }
  };
}

/** Allocate only the channel rows actually needed by detouring captions.
 * @param {*[]} routes @param {Set<number>} reserved @param {number[]} naturalWidths
 * @param {(label:string)=>{main:number,cross:number}} extent @param {number} extra
 */
function reserveCaptionSlots(routes, reserved, naturalWidths, extent, extra) {
  const reserve = naturalWidths.map(() => 0),
    slots = new Map();
  for (const r of routes) if (reserved.has(r.index)) {
    const ch = r.kind === 'adjacent' ? r.channel : r.tailChannel;
    const e = extent(r.label),
      step = e.main + 2 * extra,
      used = reserve[ch] ?? 0;
    slots.set(r.index, {
      ch,
      offset: naturalWidths[ch] + used + extra + e.main / 2,
      step
    });
    reserve[ch] = used + 2 * step;
  }
  return {
    widths: naturalWidths.map((w, i) => w + reserve[i]),
    slots
  };
}
/** A normalized band has no drawable content; only channel distances matter.
 * @param {number[]} widths @returns {{near:number,far:number}[]}
 */
function captionBands(widths) {
  const bands = [{
    near: 0,
    far: ROUTING_RANK_UNIT
  }];
  for (const width of widths) {
    const near = bands.at(-1).far + width;
    bands.push({
      near,
      far: near + ROUTING_RANK_UNIT
    });
  }
  return bands;
}
/** Candidate centers are ON a particular owning segment, never free-floating.
 * @param {*} r @param {number[]} crosses @param {number} near @param {number} far
 * @param {Direction} dir @param {number} extra @param {{w:number,h:number}} text
 * @param {*[]} obstacles @param {{x:number,y:number,w:number,h:number}[]} seated
 */
function onRouteCaptionCandidates(r, crosses, near, far, dir, extra, text, obstacles, seated) {
  const mainOf = p => dir === 'LR' ? p.x : p.y,
    crossOf = p => dir === 'LR' ? p.y : p.x;
  const toXY = (cross, main) => dir === 'LR' ? {
    x: main,
    y: cross
  } : {
    x: cross,
    y: main
  };
  const e = {
    main: dir === 'LR' ? text.w : text.h,
    cross: dir === 'LR' ? text.h : text.w
  };
  const half = e.main / 2 + CONNECTOR_LABEL_PAD + CONNECTOR_LABEL_SAFETY_PAD;
  const candidates = [];
  for (let i = 1; i < r.points.length; i++) {
    const a = r.points[i - 1],
      b = r.points[i];
    const ac = crossOf(a),
      bc = crossOf(b),
      am = mainOf(a),
      bm = mainOf(b);
    if (ac !== bc) {
      if (am < near + half || am > far - half) continue;
      const lo = Math.min(ac, bc),
        hi = Math.max(ac, bc);
      const cs = [(ac + bc) / 2, lo + e.cross / 2 + extra, hi - e.cross / 2 - extra];
      for (const cross of crosses) cs.push(cross - e.cross / 2 - extra, cross + e.cross / 2 + extra);
      for (const c of cs) if (c >= lo && c <= hi) candidates.push({
        ...toXY(c, am),
        segment: i - 1
      });
    } else {
      const lo = Math.max(Math.min(am, bm), near + half),
        hi = Math.min(Math.max(am, bm), far - half);
      if (lo <= hi) {
        const positions = [(lo + hi) / 2, lo, hi];
        const paddedMain = e.main / 2 + CONNECTOR_LABEL_PAD + CONNECTOR_LABEL_SAFETY_PAD;
        const paddedCross = e.cross / 2 + CONNECTOR_LABEL_PAD + CONNECTOR_LABEL_SAFETY_PAD;
        const note = (cross0, cross1, main0, main1) => {
          if (ac + paddedCross < cross0 || ac - paddedCross > cross1) return;
          positions.push(main0 - paddedMain - CONNECTOR_LABEL_SAFETY_PAD, main1 + paddedMain + CONNECTOR_LABEL_SAFETY_PAD);
        };
        const noteBox = box => {
          const cross = dir === 'LR' ? box.y : box.x,
            main = dir === 'LR' ? box.x : box.y;
          note(cross, cross + (dir === 'LR' ? box.h : box.w), main, main + (dir === 'LR' ? box.w : box.h));
        };
        for (const obstacle of obstacles) {
          if (obstacle.head) noteBox(obstacle.head);
          for (const segment of obstacle.segments) {
            if (obstacle.route === r && segment.a === a && segment.b === b) continue;
            note(Math.min(crossOf(segment.a), crossOf(segment.b)), Math.max(crossOf(segment.a), crossOf(segment.b)), Math.min(mainOf(segment.a), mainOf(segment.b)), Math.max(mainOf(segment.a), mainOf(segment.b)));
          }
        }
        for (const box of seated) noteBox(box);
        for (const m of positions) if (m >= lo && m <= hi) candidates.push({
          ...toXY(ac, m),
          segment: i - 1
        });
      }
    }
  }
  const seen = new Set();
  return candidates.filter(p => {
    const key = `${p.segment}:${p.x}:${p.y}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** @param {Point} p @param {string} label @param {{w:number,h:number}} [e] @returns {{x:number,y:number,w:number,h:number}} */
function captionBox(p, label, e = measureText(label, CONNECTOR_LABEL_FONT_SIZE)) {
  const pad = CONNECTOR_LABEL_PAD + CONNECTOR_LABEL_SAFETY_PAD;
  return {
    x: p.x - e.w / 2 - pad,
    y: p.y - e.h / 2 - pad,
    w: e.w + 2 * pad,
    h: e.h + 2 * pad
  };
}
/** Stable ties preserve declaration order under a uniform floating-point shift.
 * @param {number} a @param {number} b
 */
function stableDistance(a, b) {
  return Math.round(a / ROUTING_GEOMETRY_EPS) - Math.round(b / ROUTING_GEOMETRY_EPS);
}
/** @param {{x:number,y:number,w:number,h:number}} a @param {{x:number,y:number,w:number,h:number}} b */
function boxesOverlap(a, b) {
  return a.x < b.x + b.w - ROUTING_GEOMETRY_EPS && b.x < a.x + a.w - ROUTING_GEOMETRY_EPS && a.y < b.y + b.h - ROUTING_GEOMETRY_EPS && b.y < a.y + a.h - ROUTING_GEOMETRY_EPS;
}
/** @param {Point} a @param {Point} b @param {{x:number,y:number,w:number,h:number}} r */
function segmentHits(a, b, r) {
  if (a.x === b.x) return a.x > r.x + ROUTING_GEOMETRY_EPS && a.x < r.x + r.w - ROUTING_GEOMETRY_EPS && Math.max(a.y, b.y) > r.y + ROUTING_GEOMETRY_EPS && Math.min(a.y, b.y) < r.y + r.h - ROUTING_GEOMETRY_EPS;
  return a.y > r.y + ROUTING_GEOMETRY_EPS && a.y < r.y + r.h - ROUTING_GEOMETRY_EPS && Math.max(a.x, b.x) > r.x + ROUTING_GEOMETRY_EPS && Math.min(a.x, b.x) < r.x + r.w - ROUTING_GEOMETRY_EPS;
}
/** @param {{points:Point[]}} route @returns {{x:number,y:number,w:number,h:number}} */
function arrowBox(route) {
  const tip = route.points.at(-1),
    prev = route.points.at(-2);
  const vertical = tip.x === prev.x;
  const depth = ARROW_HEAD * Math.cos(ARROW_SPREAD) + CONNECTOR_STROKE_PAD;
  const wing = ARROW_HEAD * Math.sin(ARROW_SPREAD) + CONNECTOR_STROKE_PAD;
  const back = vertical ? {
    x: tip.x,
    y: tip.y + Math.sign(prev.y - tip.y) * depth
  } : {
    x: tip.x + Math.sign(prev.x - tip.x) * depth,
    y: tip.y
  };
  return {
    x: Math.min(tip.x, back.x) - (vertical ? wing : 0),
    y: Math.min(tip.y, back.y) - (vertical ? 0 : wing),
    w: Math.abs(tip.x - back.x) + (vertical ? 2 * wing : 0),
    h: Math.abs(tip.y - back.y) + (vertical ? 0 : 2 * wing)
  };
}

/**
 * Replay the frozen caption/route plan against the actual rank bands.
 * Production frame layout reserves these exact channel capacities. Manually
 * supplied rectangles with smaller gaps are a best-effort internal input: this
 * helper cannot move their frames or guarantee caption clearance in that space.
 * @param {*} plan @param {PlanNode[]} nodes @param {PlanEdge[]} _edges
 * @param {{near:number,far:number}[]} bands @param {*} _bbox @param {Direction} dir
 */
export function realizeRoutes(plan, nodes, _edges, bands, _bbox, dir) {
  const mainOf = p => dir === 'LR' ? p.x : p.y,
    crossOf = p => dir === 'LR' ? p.y : p.x;
  const toXY = (cross, main) => dir === 'LR' ? {
    x: main,
    y: cross
  } : {
    x: cross,
    y: main
  };
  const mapMain = m => {
    for (let i = 0; i < plan.captionBands.length; i++) {
      const b = plan.captionBands[i];
      if (m === b.near) return bands[i].near;
      if (m === b.far) return bands[i].far;
      if (i + 1 < plan.captionBands.length && m > b.far && m < plan.captionBands[i + 1].near) return bands[i].far + (m - b.far);
    }
    return m;
  };
  const byId = new Map(nodes.map(n => [n.id, n]));
  const routeByIndex = new Map(plan.routes.map(r => [r.index, r]));
  return plan.captionRoutes.map(r => {
    const spec = routeByIndex.get(r.index),
      s = byId.get(r.from),
      d = byId.get(r.to);
    const points = r.points.map(p => toXY(crossOf(p), mapMain(mainOf(p))));
    points[0] = toXY(spec.tailCross, spec.tailFace === 'far' ? s.mainFar : s.mainNear);
    points[points.length - 1] = toXY(spec.headCross, spec.headFace === 'far' ? d.mainFar : d.mainNear);
    /** @type {*} */
    const out = {
      index: r.index,
      from: r.from,
      to: r.to,
      tail: points[0],
      head: points.at(-1),
      points
    };
    if (r.label) {
      out.label = r.label;
      out.labelAt = toXY(crossOf(r.labelAt), mapMain(mainOf(r.labelAt)));
      out.labelAttachment = {
        ...r.labelAttachment,
        anchor: toXY(crossOf(r.labelAttachment.anchor), mapMain(mainOf(r.labelAttachment.anchor)))
      };
    }
    return out;
  });
}

/* -------------------------------------------------------------------------- */
/*  Infer -- recover component/rank structure from placed rects (render only).  */
/* -------------------------------------------------------------------------- */

/**
 * Recover the per-component rank structure from absolute placed rects, so render
 * can run the same `planFlow` layout did. Components are the connected groups over
 * the drawable edges; a frame's rank is the index of its main-start among its
 * component's sorted distinct main-starts (exact -- a rank shares one main-start).
 * @param {{ frame: { id?: string }, x: number, y: number, w: number, h: number }[]} placed
 * @param {{ edges: { from: string, to: string, label?: string }[] }} graph
 * @param {Direction} dir
 * @returns {{ nodes: PlanNode[], edges: PlanEdge[], bands: { near: number, far: number }[], bbox: { crossMin: number, crossMax: number } }[]}
 */
export function inferComponents(placed, graph, dir) {
  // First-declaration wins on a duplicate frame id, matching frame-layout.js's
  // byId (and layout.js). A last-wins map here would route an edge to a DIFFERENT
  // physical frame than layout sized the channel for -- a two-stage disagreement
  // that draws the connector straight through frames.
  const rectById = new Map();
  for (const p of placed) if (p.frame?.id != null && !rectById.has(p.frame.id)) rectById.set(p.frame.id, p);

  // Drawable edges keep their GLOBAL declaration index, so the plan matches the
  // one frame-layout built from the same graph.
  /** @type {{ from: string, to: string, label?: string, index: number }[]} */
  const drawn = [];
  visualEdges(graph.edges).forEach((e) => {
    const s = rectById.get(e.from), d = rectById.get(e.to);
    if (!s || !d || s === d) return;
    drawn.push({ from: e.from, to: e.to, label: e.label, index: e.index });
  });

  // Connected components over the undirected drawable edges (frames in no edge
  // are singletons with nothing to route, so they drop out).
  /** @type {Map<string, Set<string>>} */
  const adj = new Map();
  const link = (/** @type {string} */ a, /** @type {string} */ b) => {
    let s = adj.get(a);
    if (!s) { s = new Set(); adj.set(a, s); }
    s.add(b);
  };
  for (const e of drawn) { link(e.from, e.to); link(e.to, e.from); }

  const seen = new Set();
  /** @type {string[][]} */
  const comps = [];
  for (const start of rectById.keys()) {
    if (!adj.has(start) || seen.has(start)) continue;
    const members = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const u = /** @type {string} */ (stack.pop());
      members.push(u);
      for (const v of adj.get(u) ?? []) if (!seen.has(v)) { seen.add(v); stack.push(v); }
    }
    comps.push(members);
  }

  const mainNearOf = (/** @type {*} */ p) => (dir === 'LR' ? p.x : p.y);
  const mainFarOf = (/** @type {*} */ p) => (dir === 'LR' ? p.x + p.w : p.y + p.h);
  const cross0Of = (/** @type {*} */ p) => (dir === 'LR' ? p.y : p.x);
  const cross1Of = (/** @type {*} */ p) => (dir === 'LR' ? p.y + p.h : p.x + p.w);

  return comps.map((members) => {
    const set = new Set(members);
    const starts = [...new Set(members.map((id) => mainNearOf(rectById.get(id))))].sort((a, b) => a - b);
    const rankOf = new Map(starts.map((v, i) => [v, i]));
    /** @type {PlanNode[]} */
    const nodes = members.map((id) => {
      const p = rectById.get(id);
      return {
        id,
        rank: rankOf.get(mainNearOf(p)) ?? 0,
        cross0: cross0Of(p), cross1: cross1Of(p),
        mainNear: mainNearOf(p), mainFar: mainFarOf(p),
      };
    });
    const maxRank = starts.length - 1;
    /** @type {{ near: number, far: number }[]} */
    const bands = [];
    for (let r = 0; r <= maxRank; r++) {
      const rn = nodes.filter((n) => n.rank === r);
      bands[r] = {
        near: Math.min(...rn.map((n) => /** @type {number} */ (n.mainNear))),
        far: Math.max(...rn.map((n) => /** @type {number} */ (n.mainFar))),
      };
    }
    const bbox = {
      crossMin: Math.min(...nodes.map((n) => n.cross0)),
      crossMax: Math.max(...nodes.map((n) => n.cross1)),
    };
    /** @type {PlanEdge[]} */
    const edges = drawn.filter((e) => set.has(e.from) && set.has(e.to))
      .map((e) => ({ from: e.from, to: e.to, label: e.label, index: e.index }));
    return { nodes, edges, bands, bbox };
  });
}

/* -------------------------------------------------------------------------- */
/*  Shared geometry helpers (also used by render.js / tests).                  */
/* -------------------------------------------------------------------------- */

/** Unordered pair key for two frame ids. @param {string} a @param {string} b @returns {string} */
function pairKey(a, b) {
  return a < b ? `${a} ${b}` : `${b} ${a}`;
}

/** Directed edge key (declaration tie-break within a pair). @param {*} e @returns {string} */
function edgeKey(e) {
  return `${e.from} ${e.to}`;
}

/** Main-axis extent (px) a caption claims inside a channel: width in LR, height in TD. @param {string} label @param {Direction} dir @returns {number} */
function labelExtentMain(label, dir) {
  const { w, h } = measureText(label, CONNECTOR_LABEL_FONT_SIZE);
  return dir === 'LR' ? w : h;
}

/** Do two connector polylines properly intersect? @param {Point[]} a @param {Point[]} b @returns {boolean} */
export function pathsCross(a, b) {
  for (let i = 0; i < a.length - 1; i++)
    for (let j = 0; j < b.length - 1; j++)
      if (segCross(a[i], a[i + 1], b[j], b[j + 1])) return true;
  return false;
}

/** Proper segment intersection (endpoints touching don't count). @param {Point} p1 @param {Point} p2 @param {Point} p3 @param {Point} p4 @returns {boolean} */
export function segCross(p1, p2, p3, p4) {
  const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
  const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
  return t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99;
}
