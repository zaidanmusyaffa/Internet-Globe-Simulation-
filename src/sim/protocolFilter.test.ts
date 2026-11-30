import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPacketProtocol,
  countVisibleByProtocol,
  DEFAULT_PROTOCOL_FILTER,
  isPacketVisibleForFilter,
  toggleProtocolFilter,
} from './protocolFilter';

test('classifyPacketProtocol accurately distinguishes TCP, UDP, and ICMP traffic', () => {
  assert.equal(classifyPacketProtocol('http', 'TCP / HTTPS (TLS 1.3)'), 'TCP');
  assert.equal(classifyPacketProtocol('response', 'TCP / HTTPS'), 'TCP');
  assert.equal(classifyPacketProtocol('failover', 'BGP Fast Reroute'), 'TCP');
  assert.equal(classifyPacketProtocol('dns', 'UDP / DNS (Anycast)'), 'UDP');
  assert.equal(classifyPacketProtocol('http', 'QUIC / HTTP/3 (UDP/443)'), 'UDP');
  assert.equal(classifyPacketProtocol('icmp', 'ICMP Echo Request'), 'ICMP');
  assert.equal(classifyPacketProtocol('response', 'ICMPv4 Ping Reply'), 'ICMP');
});

test('toggleProtocolFilter flips individual protocol visibility without mutating others', () => {
  const noTcp = toggleProtocolFilter(DEFAULT_PROTOCOL_FILTER, 'TCP');
  assert.equal(noTcp.TCP, false);
  assert.equal(noTcp.UDP, true);
  assert.equal(noTcp.ICMP, true);

  assert.equal(isPacketVisibleForFilter('TCP', noTcp), false);
  assert.equal(isPacketVisibleForFilter('UDP', noTcp), true);
  assert.equal(isPacketVisibleForFilter('ICMP', noTcp), true);

  const onlyIcmp = toggleProtocolFilter(noTcp, 'UDP');
  assert.deepEqual(onlyIcmp, { TCP: false, UDP: false, ICMP: true });
});

test('countVisibleByProtocol counts only active filtered protocols', () => {
  const sample = ['TCP', 'TCP', 'UDP', 'ICMP', 'ICMP', 'ICMP'] as const;
  const onlyIcmp = { TCP: false, UDP: false, ICMP: true };
  assert.deepEqual(countVisibleByProtocol([...sample], onlyIcmp), {
    TCP: 0,
    UDP: 0,
    ICMP: 3,
  });
  assert.deepEqual(countVisibleByProtocol([...sample], DEFAULT_PROTOCOL_FILTER), {
    TCP: 2,
    UDP: 1,
    ICMP: 3,
  });
});
