import React, { useState } from 'react';
import { Check, Copy, Play, X } from 'lucide-react';
import {
  formatPacketHeaderBlock,
  getSegmentDisplayLabel,
  type PacketHeaderDetails,
} from '../sim/networkEngine';

export interface PacketInspectorModalProps {
  packet: PacketHeaderDetails;
  onClose: () => void;
}

export const PacketInspectorModal: React.FC<PacketInspectorModalProps> = ({
  packet,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const rawCodeBlock = formatPacketHeaderBlock(packet);

  const handleCopy = () => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(rawCodeBlock).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }).catch(() => {
        setCopied(false);
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#020611]/72 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="packet-inspector-title"
        data-testid="packet-inspector-modal"
        className="w-full max-w-lg rounded-xl border border-slate-700/90 bg-[#070d1a] p-5 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span
                className="inline-block h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: packet.colorHex }}
                aria-hidden="true"
              />
              <span>{packet.label}</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="font-mono text-amber-300">Simulasi Dijeda</span>
            </div>
            <h2
              id="packet-inspector-title"
              className="mt-1 font-display text-lg font-bold tracking-tight text-slate-50"
            >
              Packet Inspector
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Packet Inspector"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/90 text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Key Header Summary Grid */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4 text-xs">
          <div>
            <span className="block text-slate-400">Source IP</span>
            <span
              data-testid="packet-source-ip"
              className="mt-0.5 block font-mono font-semibold text-cyan-300 tabular-nums"
            >
              {packet.sourceIp}:{packet.sourcePort}
            </span>
          </div>
          <div>
            <span className="block text-slate-400">Destination IP</span>
            <span
              data-testid="packet-dest-ip"
              className="mt-0.5 block font-mono font-semibold text-emerald-300 tabular-nums"
            >
              {packet.destinationIp}:{packet.destinationPort}
            </span>
          </div>
          <div>
            <span className="block text-slate-400">Protocol</span>
            <span
              data-testid="packet-protocol"
              className="mt-0.5 block font-mono font-semibold text-slate-100"
            >
              {packet.protocol}
            </span>
          </div>
          <div>
            <span className="block text-slate-400">TTL (Time to Live)</span>
            <span
              data-testid="packet-ttl"
              className="mt-0.5 block font-mono font-semibold text-amber-300 tabular-nums"
            >
              {packet.ttl} hops remaining ({packet.hopIndex}/{packet.totalHops})
            </span>
          </div>
        </div>

        {/* Code-Block Style Packet Header Dump */}
        <div className="mt-4">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-medium text-slate-400">
              Captured Packet Header
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Salin</span>
                </>
              )}
            </button>
          </div>

          <pre
            data-testid="packet-header-codeblock"
            className="terminal-scroll overflow-x-auto rounded-lg border border-slate-800 bg-[#030712] p-3.5 font-mono text-[12px] leading-relaxed text-slate-200 tabular-nums"
          >
            <code>
              <span className="text-slate-500">{'{\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;packetId&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-amber-300">
                &quot;#{String(packet.packetId).padStart(4, '0')}&quot;
              </span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;version&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-emerald-300">&quot;{packet.version}&quot;</span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;sourceIP&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-emerald-300">
                &quot;{packet.sourceIp}:{packet.sourcePort}&quot;
              </span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;destinationIP&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-emerald-300">
                &quot;{packet.destinationIp}:{packet.destinationPort}&quot;
              </span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;protocol&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-emerald-300">&quot;{packet.protocol}&quot;</span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;ttl&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-amber-300">{packet.ttl}</span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;flags&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-emerald-300">&quot;{packet.flags}&quot;</span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;payloadLength&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-amber-300">{packet.payloadSizeBytes}</span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;checksum&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-amber-300">&quot;{packet.checksum}&quot;</span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;activeLink&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-emerald-300">
                &quot;{getSegmentDisplayLabel(packet.currentSegment)}&quot;
              </span>
              <span className="text-slate-500">{',\n'}</span>
              {'  '}
              <span className="text-cyan-400">&quot;payload&quot;</span>
              <span className="text-slate-500">: </span>
              <span className="text-slate-200">&quot;{packet.payloadSummary}&quot;</span>
              <span className="text-slate-500">{'\n}'}</span>
            </code>
          </pre>
        </div>

        {/* Footer Action */}
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/70 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/30 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Lanjutkan Simulasi</span>
          </button>
        </div>
      </div>
    </div>
  );
};
