import test from 'node:test';
import assert from 'node:assert/strict';
import { getCircuit } from './circuits';
import { Strategy } from './models';
import { makeContext, simulateStrategy } from './simulator';
import { generateCandidates, pitWindow, recommend } from './strategist';
import { deterministicTotalTime } from './tyreModel';

test('reproduces PitWall v0.1 call for Yas Marina (H-S, pit lap 38, ~P4.4, ~3% win, ~32% podium)', () => {
  const circuit = getCircuit('yas_marina');
  assert.ok(circuit);
  const results = recommend(circuit, 0.0, null, 2000, 42);
  assert.ok(results.length >= 3);

  const top = results[0];
  assert.deepEqual(
    top.strategy.stints.map((s) => s.compound),
    ['H', 'S'],
  );
  assert.deepEqual(top.strategy.stopLaps, [38]);
  assert.ok(
    Math.abs(top.meanPosition - 4.4) <= 0.25,
    `Expected meanPosition ~4.4, got ${top.meanPosition.toFixed(2)}`,
  );
  assert.ok(
    Math.abs(top.winProb - 0.03) <= 0.025,
    `Expected winProb ~0.03, got ${top.winProb.toFixed(3)}`,
  );
  assert.ok(
    Math.abs(top.podiumProb - 0.32) <= 0.05,
    `Expected podiumProb ~0.32, got ${top.podiumProb.toFixed(3)}`,
  );
});

test('enforces FIA two-compound dry-race legality and full distance', () => {
  assert.equal(
    new Strategy([
      { compound: 'M', laps: 30 },
      { compound: 'M', laps: 22 },
    ]).isLegal(52),
    false,
  );
  assert.equal(
    new Strategy([
      { compound: 'M', laps: 30 },
      { compound: 'H', laps: 22 },
    ]).isLegal(52),
    true,
  );
  assert.equal(
    new Strategy([
      { compound: 'M', laps: 20 },
      { compound: 'H', laps: 22 },
    ]).isLegal(52),
    false,
  );
});

test('enforces maxStintLaps cap at Lusail (27 laps forces 2-stop)', () => {
  const lusail = getCircuit('lusail');
  assert.ok(lusail);
  const candidates = generateCandidates(lusail);
  assert.ok(candidates.length > 0);
  for (const s of candidates) {
    assert.ok(s.stints.every((st) => st.laps <= 27));
    assert.equal(s.stops, 2);
  }
});

test('same seed produces identical recommendations', () => {
  const spa = getCircuit('spa');
  assert.ok(spa);
  const a = recommend(spa, 0.0, null, 300, 123);
  const b = recommend(spa, 0.0, null, 300, 123);
  assert.equal(a[0].strategy.label(), b[0].strategy.label());
  assert.equal(a[0].meanTime, b[0].meanTime);
});

test('faster car finishes better on average and pitWindow contains bestLap', () => {
  const silverstone = getCircuit('silverstone');
  assert.ok(silverstone);

  const window = pitWindow(silverstone, 0.0, ['M', 'H']);
  assert.ok(window);
  assert.ok(window.windowStart <= window.bestLap && window.bestLap <= window.windowEnd);

  const ctx = makeContext(silverstone, 400, 3);
  const s = new Strategy([
    { compound: 'M', laps: 26 },
    { compound: 'H', laps: 26 },
  ]);
  const fast = simulateStrategy(s, silverstone, -1.0, ctx);
  const slow = simulateStrategy(s, silverstone, 1.0, ctx);
  const avg = (arr: Int32Array) => arr.reduce((a, b) => a + b, 0) / arr.length;
  assert.ok(avg(fast.positions) < avg(slow.positions));

  const t1 = deterministicTotalTime(
    new Strategy([
      { compound: 'S', laps: 26 },
      { compound: 'M', laps: 26 },
    ]),
    silverstone,
    0.0,
  );
  const t2 = deterministicTotalTime(s, silverstone, 0.0);
  assert.notEqual(Math.round(t1 * 1000), Math.round(t2 * 1000));
});
