import React, { useState } from 'react';
import { Check, Copy, Download, Gauge, RotateCcw, Wifi, X, Zap } from 'lucide-react';
import {
  AnalyticsReport,
  downloadAnalyticsReport,
  formatAnalyticsSummary,
} from '../game/diagnostics';

interface DiagnosticsModalProps {
  report: AnalyticsReport | null;
  lowFxMode: boolean;
  onToggleLowFx: () => void;
  onRefresh: () => void;
  onReset: () => void;
  onClose: () => void;
}

export const DiagnosticsModal: React.FC<DiagnosticsModalProps> = ({
  report,
  lowFxMode,
  onToggleLowFx,
  onRefresh,
  onReset,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!report) return;
    const text = formatAnalyticsSummary(report);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  const handleDownload = () => {
    if (!report) return;
    downloadAnalyticsReport(report);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#08060a]/82 flex items-center justify-center p-4 select-text">
      <div className="w-full max-w-[760px] max-h-[88vh] overflow-y-auto bg-[#140f18] border border-[#3e2e29] rounded-lg shadow-2xl p-5 text-[#efe6dc]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#2b2022]">
          <div className="flex items-center gap-2.5">
            <Gauge className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-[#f7f1e8]">
                Performance &amp; Network Analytics
              </h2>
              <p className="text-[11px] text-[#9e9186]">
                Press <span className="font-mono-num text-amber-300">F1</span> to toggle ·{' '}
                <span className="font-mono-num text-amber-300">Shift+F1</span> to export JSON directly
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!report}
              className="px-3 py-1.5 rounded bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!report}
              className="px-3 py-1.5 rounded bg-[#211924] hover:bg-[#2c212f] border border-[#3c2d34] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#c8bbb0]" />
                  <span>Copy Summary</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onReset}
              title="Reset counters"
              className="p-1.5 rounded bg-[#1d1620] hover:bg-[#29202d] border border-[#34272c] text-[#c8bbb0] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close (F1 / Esc)"
              className="p-1.5 rounded bg-[#1d1620] hover:bg-[#29202d] border border-[#34272c] text-[#c8bbb0] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Performance Mode Toggle */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#100c13] border border-[#2a2024] rounded-md px-3.5 py-2.5">
          <div className="flex items-center gap-2.5">
            <Zap className={`w-4 h-4 ${lowFxMode ? 'text-emerald-400' : 'text-[#8b7e75]'}`} />
            <div>
              <div className="text-xs font-semibold text-[#f3eae0]">
                Low-FX Performance Mode (1x DPR + Simplified Lava)
              </div>
              <div className="text-[11px] text-[#95887e]">
                Recommended for Retina laptops, integrated GPUs, or Firefox/Safari if render time is high.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleLowFx}
            className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer transition-colors ${
              lowFxMode
                ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                : 'bg-[#211a25] hover:bg-[#2c2231] border border-[#3c2d34] text-[#d6c9be]'
            }`}
          >
            {lowFxMode ? 'Enabled' : 'Off (Auto)'}
          </button>
        </div>

        {!report ? (
          <div className="py-10 text-center text-xs text-[#9e9186]">Collecting telemetry...</div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Automatic Findings */}
            <div className="bg-[#100c13] border border-[#332524] rounded-md p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 mb-1.5">
                Automated Findings
              </div>
              <ul className="space-y-1 text-xs text-[#dfd4c9] list-disc list-inside">
                {report.diagnoses.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </div>

            {/* Frame & CPU Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
              <StatTile
                label="FPS"
                value={String(report.performance.fpsCurrent)}
                sub={`long >33ms: ${report.performance.longFrames33ms}`}
                warn={report.performance.fpsCurrent > 0 && report.performance.fpsCurrent < 48}
              />
              <StatTile
                label="Frame (avg / p95)"
                value={`${report.performance.frameMs.avg} / ${report.performance.frameMs.p95}ms`}
                sub={`max ${report.performance.frameMs.max}ms`}
                warn={report.performance.frameMs.p95 > 28}
              />
              <StatTile
                label="Render (avg / p95)"
                value={`${report.performance.renderMs.avg} / ${report.performance.renderMs.p95}ms`}
                sub={`DPR ${report.environment.effectiveDpr}x (native ${report.environment.nativeDpr}x)`}
                warn={report.performance.renderMs.p95 > 14}
              />
              <StatTile
                label="Sim / HUD (avg)"
                value={`${report.performance.simMs.avg} / ${report.performance.hudMs.avg}ms`}
                sub={`catch-up frames: ${report.performance.catchupFrames}`}
                warn={report.performance.simMs.p95 > 8}
              />
            </div>

            {/* Network Diagnostics */}
            {report.network ? (
              <div className="bg-[#100c13] border border-[#2a2024] rounded-md p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#f3eae0]">
                    <Wifi className="w-4 h-4 text-sky-400" />
                    <span>
                      Network ({report.network.role.toUpperCase()} · Lobby &ldquo;
                      {report.network.lobbyName}&rdquo;)
                    </span>
                  </div>
                  <div className="text-[11px] font-mono-num text-[#a89b90]">
                    Direct P2P: <span className="text-emerald-300">{report.network.directPeerCount}</span> ·
                    Relay-Only:{' '}
                    <span
                      className={
                        report.network.relayOnlyPeerCount > 0 ? 'text-amber-300' : 'text-[#a89b90]'
                      }
                    >
                      {report.network.relayOnlyPeerCount}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                  <StatTile
                    label="RTT (avg / p95)"
                    value={
                      report.network.rttMs.count > 0
                        ? `${report.network.rttMs.avg} / ${report.network.rttMs.p95}ms`
                        : '—'
                    }
                    sub={`jitter ${report.network.jitterMs}ms`}
                    warn={report.network.rttMs.p95 > 110 || report.network.jitterMs > 30}
                  />
                  <StatTile
                    label="Snapshots"
                    value={`${report.network.snapRateHz} Hz`}
                    sub={
                      report.network.role === 'guest'
                        ? `p95 gap ${report.network.snapInterArrivalMs.p95}ms`
                        : `tx ${report.network.txSnapCount}`
                    }
                    warn={report.network.role === 'guest' && report.network.snapInterArrivalMs.p95 > 100}
                  />
                  <StatTile
                    label="Snap Size / Gaps"
                    value={
                      report.network.snapBytes.avg > 0
                        ? `${Math.round(report.network.snapBytes.avg)} B`
                        : '—'
                    }
                    sub={`seq gaps: ${report.network.snapSeqGaps}`}
                    warn={report.network.snapSeqGaps > 5}
                  />
                  <StatTile
                    label="Interp Drift"
                    value={`${report.performance.interpCorrectionPx.avg} px`}
                    sub={`max ${report.performance.interpCorrectionPx.max}px`}
                    warn={report.performance.interpCorrectionPx.p95 > 24}
                  />
                </div>

                {/* Peer Transports & WebRTC ICE Details */}
                {report.network.peerTransports.length > 0 && (
                  <div className="text-[11px] font-mono-num space-y-1 pt-1 border-t border-[#221a1e]">
                    <div className="text-[#9e9186]">Peer Transports:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {report.network.peerTransports.map((pt) => (
                        <span
                          key={pt.playerId}
                          className={`px-2 py-0.5 rounded border ${
                            pt.transport === 'rtc' || pt.transport === 'bc'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                              : pt.transport === 'mqtt'
                                ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                                : 'border-[#33272b] bg-[#18121c] text-[#8d8179]'
                          }`}
                        >
                          {pt.name}: {pt.transport.toUpperCase()}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {report.network.webrtcPeers.length > 0 && (
                  <div className="text-[11px] font-mono-num space-y-1 pt-1 border-t border-[#221a1e]">
                    <div className="text-[#9e9186]">WebRTC ICE Pairs:</div>
                    {report.network.webrtcPeers.map((wp) => (
                      <div key={wp.peerId} className="text-[#d4c8be]">
                        {wp.playerName ?? wp.peerId.slice(0, 8)} · ICE={wp.iceConnectionState} ·{' '}
                        {wp.localCandidateType ?? '?'} → {wp.remoteCandidateType ?? '?'} (
                        {wp.protocol ?? '?'})
                        {wp.currentRttMs !== null ? ` · rtt=${wp.currentRttMs}ms` : ''}
                      </div>
                    ))}
                  </div>
                )}

                {report.network.mqtt && (
                  <div className="text-[11px] font-mono-num space-y-1 pt-1 border-t border-[#221a1e]">
                    <div className="text-[#9e9186] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        MQTT Relay ({report.network.mqtt.openBrokers}/{report.network.mqtt.brokers.length} open ·
                        bpDrops={report.network.mqtt.droppedBackpressure} · directSkips=
                        {report.network.mqtt.droppedDirectDupes})
                      </span>
                      <span className="text-[10px] text-[#7c7068]">
                        topic: {report.network.mqtt.topic}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      {report.network.mqtt.brokers.map((b) => (
                        <div
                          key={b.url}
                          className={`px-2 py-1 rounded border text-[10px] ${
                            b.isSelected
                              ? 'border-amber-400/50 bg-amber-500/10 text-amber-200'
                              : b.subscribed
                                ? 'border-[#2f2529] bg-[#16111a] text-[#bfb3a9]'
                                : 'border-[#251d20] bg-[#120e15] text-[#6d625c]'
                          }`}
                        >
                          <div className="truncate">{b.url.replace('wss://', '')}</div>
                          <div>
                            {b.subscribed
                              ? `${b.rttMs ?? '?'}ms · buf=${b.bufferedAmount}B`
                              : b.lastError
                                ? `offline (${b.lastError})`
                                : 'connecting...'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-[#100c13] border border-[#2a2024] rounded-md px-3.5 py-2.5 text-xs text-[#9e9186]">
                Solo / Title session — multiplayer network telemetry activates once you create or join a lobby.
              </div>
            )}

            {/* Environment Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[#8f8278] pt-1 border-t border-[#251d20]">
              <div className="truncate max-w-[560px]">
                {report.environment.viewport} · {report.environment.hardwareConcurrency ?? '?'} cores
                {report.environment.jsHeapUsedMb !== null
                  ? ` · heap ${report.environment.jsHeapUsedMb}MB`
                  : ''}
                {report.environment.gpuRenderer ? ` · ${report.environment.gpuRenderer}` : ''}
              </div>
              <button
                type="button"
                onClick={onRefresh}
                className="text-amber-300 hover:text-amber-200 underline cursor-pointer"
              >
                Refresh now
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const StatTile: React.FC<{
  label: string;
  value: string;
  sub: string;
  warn?: boolean;
}> = ({ label, value, sub, warn }) => (
  <div
    className={`rounded-md p-2.5 border ${
      warn
        ? 'bg-red-950/25 border-red-500/35'
        : 'bg-[#100c13] border-[#292024]'
    }`}
  >
    <div className="text-[10px] text-[#9e9186]">{label}</div>
    <div className={`text-sm font-bold mt-0.5 ${warn ? 'text-amber-300' : 'text-[#f5efe6]'}`}>
      {value}
    </div>
    <div className="text-[10px] text-[#84776d] mt-0.5 truncate">{sub}</div>
  </div>
);
