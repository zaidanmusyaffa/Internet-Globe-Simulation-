import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendPingSample,
  computeInstantPingSample,
  computePingStats,
  createInitialPingHistory,
  formatPingTimeLabel,
} from './pingTelemetry';

test('formatPingTimeLabel formats elapsed simulation seconds cleanly', () => {
  assert.equal(formatPingTimeLabel(0), '00:00');
  assert.equal(formatPingTimeLabel(9.8), '00:09');
  assert.equal(formatPingTimeLabel(125), '02:05');
});

test('createInitialPingHistory seeds bounded realistic ping samples', () => {
  const history = createInitialPingHistory('searching', false, 14);
  assert.equal(history.length, 14);
  for (const sample of history) {
    assert.ok(sample.pingMs >= 8 && sample.pingMs < 200);
    assert.equal(sample.isFailover, false);
  }
});

test('failover cable cut spikes ping latency above normal fiber baseline', () => {
  const normal = computeInstantPingSample(
    {
      simTime: 10,
      scenario: 'normal',
      activeJourney: 'streaming',
      journeyStatus: {
        journeyId: 'streaming',
        activeStepIndex: 0,
        stepProgress: 0.5,
        completedCycles: 0,
        liveTotalLatencyMs: 60,
        isFailoverActive: false,
        activeConditionLabel: 'Normal',
        activeRouteLabel: 'Jakarta -> Singapura',
      },
      isPrimaryCableCut: false,
      leoBeamActive: false,
      backupCableActive: false,
      activePacketCount: 3,
    },
    10
  );

  const failover = computeInstantPingSample(
    {
      simTime: 10,
      scenario: 'normal',
      activeJourney: 'streaming',
      journeyStatus: {
        journeyId: 'streaming',
        activeStepIndex: 0,
        stepProgress: 0.5,
        completedCycles: 0,
        liveTotalLatencyMs: 120,
        isFailoverActive: true,
        activeConditionLabel: 'Failover',
        activeRouteLabel: 'Singapura -> Satelit LEO',
      },
      isPrimaryCableCut: true,
      leoBeamActive: true,
      backupCableActive: false,
      activePacketCount: 3,
    },
    11
  );

  assert.ok(
    failover.pingMs > normal.pingMs + 50,
    `Expected failover ping (${failover.pingMs}ms) to exceed normal (${normal.pingMs}ms) by >50ms`
  );
  assert.equal(failover.isFailover, true);
});

test('appendPingSample caps history length and computePingStats calculates aggregates', () => {
  let history = createInitialPingHistory('browsing', false, 28);
  for (let i = 0; i < 6; i++) {
    const s = computeInstantPingSample(
      {
        simTime: 20 + i,
        scenario: 'failover',
        activeJourney: null,
        journeyStatus: null,
        isPrimaryCableCut: true,
        leoBeamActive: true,
        backupCableActive: false,
        activePacketCount: 5,
        previousPingMs: history[history.length - 1]?.pingMs,
      },
      100 + i
    );
    history = appendPingSample(history, s, 30);
  }
  assert.equal(history.length, 30);

  const stats = computePingStats(history);
  assert.ok(stats.minMs <= stats.avgMs && stats.avgMs <= stats.maxMs);
  assert.equal(stats.status, 'degraded');
  assert.ok(stats.currentMs >= 180);
});
