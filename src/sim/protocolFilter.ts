export type TransportProtocol = 'TCP' | 'UDP' | 'ICMP';

export const TRANSPORT_PROTOCOLS: TransportProtocol[] = ['TCP', 'UDP', 'ICMP'];

export type ProtocolFilterState = Record<TransportProtocol, boolean>;

export const DEFAULT_PROTOCOL_FILTER: ProtocolFilterState = {
  TCP: true,
  UDP: true,
  ICMP: true,
};

export interface ProtocolMeta {
  id: TransportProtocol;
  label: string;
  description: string;
  accentHex: string;
}

export const PROTOCOL_META: Record<TransportProtocol, ProtocolMeta> = {
  TCP: {
    id: 'TCP',
    label: 'TCP',
    description: 'HTTPS, Streaming, Transfer File & BGP',
    accentHex: '#22d3ee',
  },
  UDP: {
    id: 'UDP',
    label: 'UDP',
    description: 'DNS Query, QUIC / HTTP/3 & VoIP',
    accentHex: '#facc15',
  },
  ICMP: {
    id: 'ICMP',
    label: 'ICMP',
    description: 'Ping Echo, Traceroute & Diagnostik Link',
    accentHex: '#e879f9',
  },
};

/**
 * Classifies any simulation packet (across Architecture, Globe, and PAN-WAN scopes)
 * into one of the three primary transport/network filter protocols: TCP, UDP, or ICMP.
 */
export function classifyPacketProtocol(
  kind: string,
  protocolText?: string,
  tag?: string
): TransportProtocol {
  if (kind === 'icmp') return 'ICMP';
  const raw = `${protocolText ?? ''} ${tag ?? ''}`.toUpperCase();
  if (raw.includes('ICMP') || raw.includes('PING') || raw.includes('ECHO')) {
    return 'ICMP';
  }
  if (
    kind === 'dns' ||
    raw.includes('UDP') ||
    raw.includes('DNS') ||
    raw.includes('QUIC') ||
    raw.includes('BLUETOOTH') ||
    raw.includes('BLE') ||
    raw.includes('AUDIO') ||
    raw.includes('VOIP')
  ) {
    return 'UDP';
  }
  return 'TCP';
}

export function isPacketVisibleForFilter(
  protocol: TransportProtocol,
  filter: ProtocolFilterState
): boolean {
  return Boolean(filter[protocol]);
}

export function toggleProtocolFilter(
  current: ProtocolFilterState,
  protocol: TransportProtocol
): ProtocolFilterState {
  return {
    ...current,
    [protocol]: !current[protocol],
  };
}

export function countVisibleByProtocol(
  protocols: TransportProtocol[],
  filter: ProtocolFilterState
): Record<TransportProtocol, number> {
  const counts: Record<TransportProtocol, number> = { TCP: 0, UDP: 0, ICMP: 0 };
  for (let i = 0; i < protocols.length; i++) {
    const p = protocols[i];
    if (filter[p]) {
      counts[p] += 1;
    }
  }
  return counts;
}
