import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeJourneyAccumulatedLatency,
  getJourneySegmentsForStep,
  GLOBE_JOURNEY_IDS,
  GLOBE_JOURNEYS,
} from './globeJourneys';

test('All 5 Globe Internet journeys have 5 ordered structured steps with valid routes and failover paths', () => {
  assert.deepEqual(GLOBE_JOURNEY_IDS, [
    'searching',
    'browsing',
    'streaming',
    'download',
    'upload',
  ]);

  for (const id of GLOBE_JOURNEY_IDS) {
    const spec = GLOBE_JOURNEYS[id];
    assert.equal(spec.steps.length, 5, `${id} should have 5 structured breakdown steps`);
    spec.steps.forEach((step, idx) => {
      assert.equal(step.stepNumber, idx + 1);
      assert.ok(step.title.length > 0);
      assert.ok(step.protocol.length > 0);
      assert.ok(step.normalSegments.length >= 1);
      assert.ok(step.failoverSegments.length >= 1);
    });
  }
});

test('Failover switches ocean-crossing steps to LEO or Eurasia routes and increases real-time latency', () => {
  const normalSegs = getJourneySegmentsForStep('searching', 2, false);
  const failoverSegs = getJourneySegmentsForStep('searching', 2, true);
  assert.ok(normalSegs.includes('tyo-to-sjc'), 'Normal searching uses FASTER Trans-Pacific');
  assert.ok(!failoverSegs.includes('tyo-to-sjc'), 'Failover avoids cut Trans-Pacific cable');
  assert.ok(failoverSegs.includes('sgp-to-leo'), 'Failover reroutes via LEO Satellite');

  const normalMs = computeJourneyAccumulatedLatency('searching', 4, 1, false);
  const failoverMs = computeJourneyAccumulatedLatency('searching', 4, 1, true);
  assert.ok(failoverMs > normalMs, 'Failover total RTT should exceed normal fiber RTT');
});

test('GlobeEngine advances sequentially through steps 0..4 and adapts live on toggleGlobeCableCut', async () => {
  const {
    createInitialGlobeState,
    getGlobeJourneyLiveStatus,
    setGlobeJourney,
    stepGlobeSimulation,
    toggleGlobeCableCut,
  } = await import('./globeEngine');

  const state = createInitialGlobeState();
  setGlobeJourney(state, 'upload', false);
  const visitedSteps = new Set<number>([state.journeyStepIndex]);

  for (let i = 0; i < 400; i++) {
    stepGlobeSimulation(state, 0.08);
    visitedSteps.add(state.journeyStepIndex);
    if (visitedSteps.size === 5 && state.journeyCompletedCycles >= 1) break;
  }

  assert.equal(visitedSteps.size, 5, 'Should visit all 5 sequential steps of Upload journey');
  assert.ok(state.journeyCompletedCycles >= 1, 'Should complete at least 1 full cycle');

  toggleGlobeCableCut(state, true);
  const live = getGlobeJourneyLiveStatus(state);
  assert.ok(live !== null);
  assert.equal(live.isFailoverActive, true);
  assert.ok(live.activeConditionLabel.includes('Failover') || live.activeConditionLabel.includes('Reroute'));
});

