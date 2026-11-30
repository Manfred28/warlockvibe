import type { GameMode, GamePhase } from './types';

export interface BrokerDiagnostic {
  url: string;
  connected: boolean;
  subscribed: boolean;
  rttMs: number | null;
  bufferedAmount: number;
  sawPeerTraffic: boolean;
  isSelected: boolean;
  lastError: string | null;
}

export interface MqttDiagnostics {
  topic: string;
  openBrokers: number;
  selectedBroker: string | null;
  brokers: BrokerDiagnostic[];
  txPackets: number;
  rxPackets: number;
  txBytes: number;
  rxBytes: number;
  droppedBackpressure: number;
  droppedDirectDupes: number;
  decryptErrors: number;
}

export interface WebRtcPeerStat {
  peerId: string;
  playerId: string | null;
  playerName: string | null;
  connectionState: string;
  iceConnectionState: string;
  direct: boolean;
  hops: number;
  localCandidateType: string | null;
  remoteCandidateType: string | null;
  protocol: string | null;
  currentRttMs: number | null;
  bytesSent: number | null;
  bytesReceived: number | null;
  packetsLost: number | null;
}

export interface NetworkDiagnosticsSnapshot {
  role: 'solo' | 'host' | 'guest';
  lobbyName: string;
  localId: string;
  hostId: string;
  humanCount: number;
  directPeerCount: number;
  relayOnlyPeerCount: number;
  peerTransports: Array<{
    playerId: string;
    name: string;
    transport: 'bc' | 'rtc' | 'mqtt' | 'none';
    lastSeenAgoMs: number | null;
  }>;
  rttMs: StatSummary;
  jitterMs: number;
  txSnapCount: number;
  rxSnapCount: number;
  txInputCount: number;
  rxInputCount: number;
  snapSeqGaps: number;
  inputSeqGaps: number;
  snapBytes: StatSummary;
  snapInterArrivalMs: StatSummary;
  snapRateHz: number;
  inputRateHz: number;
  mqtt: MqttDiagnostics | null;
  webrtcPeers: WebRtcPeerStat[];
}

export interface StatSummary {
  count: number;
  avg: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  last: number;
}

export interface TimelineSample {
  sec: number;
  fps: number;
  frameMsAvg: number;
  frameMsMax: number;
  renderMsAvg: number;
  simMsAvg: number;
  hudMsAvg: number;
  longFrames: number;
  catchupTicks: number;
  rttMs: number | null;
  snapHz: number;
  snapMaxGapMs: number;
  snapAvgBytes: number;
  corrPxAvg: number;
  phase: GamePhase;
  entities: number;
  dpr: number;
}

export interface DiagnosticEvent {
  tSec: number;
  kind: string;
  detail: string;
}

export interface AnalyticsReport {
  schemaVersion: 1;
  exportedAtIso: string;
  sessionDurationSec: number;
  environment: {
    userAgent: string;
    platform: string;
    hardwareConcurrency: number | null;
    deviceMemoryGb: number | null;
    screen: string;
    viewport: string;
    nativeDpr: number;
    effectiveDpr: number;
    adaptiveDprTriggered: boolean;
    lowFxMode: boolean;
    gpuRenderer: string | null;
    jsHeapUsedMb: number | null;
    jsHeapLimitMb: number | null;
  };
  match: {
    role: 'solo' | 'host' | 'guest';
    gameMode: GameMode;
    phase: GamePhase;
    playerCount: number;
    humanCount: number;
    roundNumber: number;
    activeModifiers: string[];
  };
  performance: {
    fpsCurrent: number;
    frameMs: StatSummary;
    renderMs: StatSummary;
    simMs: StatSummary;
    hudMs: StatSummary;
    longFrames33ms: number;
    longFrames50ms: number;
    longFrames100ms: number;
    totalFrames: number;
    catchupFrames: number;
    interpCorrectionPx: StatSummary;
  };
  network: NetworkDiagnosticsSnapshot | null;
  diagnoses: string[];
  recentEvents: DiagnosticEvent[];
  timeline: TimelineSample[];
}

class RingStats {
  private readonly buf: Float64Array;
  private idx = 0;
  private filled = 0;
  private totalCount = 0;
  private lastVal = 0;

  constructor(capacity = 300) {
    this.buf = new Float64Array(capacity);
  }

  public push(val: number): void {
    if (!Number.isFinite(val)) return;
    this.buf[this.idx] = val;
    this.idx = (this.idx + 1) % this.buf.length;
    if (this.filled < this.buf.length) this.filled++;
    this.totalCount++;
    this.lastVal = val;
  }

  public reset(): void {
    this.idx = 0;
    this.filled = 0;
    this.totalCount = 0;
    this.lastVal = 0;
  }

  public summarize(): StatSummary {
    if (this.filled === 0) {
      return { count: 0, avg: 0, p50: 0, p95: 0, p99: 0, max: 0, last: 0 };
    }
    const copy = new Float64Array(this.filled);
    let sum = 0;
    for (let i = 0; i < this.filled; i++) {
      const v = this.buf[i];
      copy[i] = v;
      sum += v;
    }
    copy.sort();
    const at = (q: number) => copy[Math.min(copy.length - 1, Math.floor(copy.length * q))];
    return {
      count: this.totalCount,
      avg: Math.round((sum / this.filled) * 100) / 100,
      p50: Math.round(at(0.5) * 100) / 100,
      p95: Math.round(at(0.95) * 100) / 100,
      p99: Math.round(at(0.99) * 100) / 100,
      max: Math.round(copy[copy.length - 1] * 100) / 100,
      last: Math.round(this.lastVal * 100) / 100,
    };
  }
}

let cachedGpuRenderer: string | null | undefined;
function detectGpuRenderer(): string | null {
  if (cachedGpuRenderer !== undefined) return cachedGpuRenderer;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedGpuRenderer = null;
      return null;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    cachedGpuRenderer = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') || null
      : String(gl.getParameter(gl.RENDERER) || '') || null;
  } catch {
    cachedGpuRenderer = null;
  }
  return cachedGpuRenderer;
}

export class PerformanceDiagnostics {
  private startedAtMs = performance.now();

  private frameStats = new RingStats(360);
  private renderStats = new RingStats(360);
  private simStats = new RingStats(360);
  private hudStats = new RingStats(180);
  private interpCorrStats = new RingStats(240);

  private totalFrames = 0;
  private longFrames33 = 0;
  private longFrames50 = 0;
  private longFrames100 = 0;
  private catchupFrames = 0;

  // Per-second accumulator for timeline
  private secStartMs = performance.now();
  private secFrames = 0;
  private secFrameSum = 0;
  private secFrameMax = 0;
  private secRenderSum = 0;
  private secSimSum = 0;
  private secHudSum = 0;
  private secHudCount = 0;
  private secLongFrames = 0;
  private secCatchupTicks = 0;
  private secSnapCount = 0;
  private secSnapMaxGap = 0;
  private secSnapBytesSum = 0;
  private secSnapBytesCount = 0;
  private secCorrSum = 0;
  private secCorrCount = 0;

  public effectiveDpr = 1;
  public adaptiveDprTriggered = false;
  public lowFxMode = false;

  private timeline: TimelineSample[] = [];
  private events: DiagnosticEvent[] = [];

  public reset(): void {
    this.startedAtMs = performance.now();
    this.secStartMs = this.startedAtMs;
    this.frameStats.reset();
    this.renderStats.reset();
    this.simStats.reset();
    this.hudStats.reset();
    this.interpCorrStats.reset();
    this.totalFrames = 0;
    this.longFrames33 = 0;
    this.longFrames50 = 0;
    this.longFrames100 = 0;
    this.catchupFrames = 0;
    this.resetSecWindow(this.startedAtMs);
    this.timeline = [];
    this.events = [];
  }

  private resetSecWindow(now: number): void {
    this.secStartMs = now;
    this.secFrames = 0;
    this.secFrameSum = 0;
    this.secFrameMax = 0;
    this.secRenderSum = 0;
    this.secSimSum = 0;
    this.secHudSum = 0;
    this.secHudCount = 0;
    this.secLongFrames = 0;
    this.secCatchupTicks = 0;
    this.secSnapCount = 0;
    this.secSnapMaxGap = 0;
    this.secSnapBytesSum = 0;
    this.secSnapBytesCount = 0;
    this.secCorrSum = 0;
    this.secCorrCount = 0;
  }

  public recordEvent(kind: string, detail: string): void {
    const tSec = Math.round(((performance.now() - this.startedAtMs) / 1000) * 10) / 10;
    this.events.push({ tSec, kind, detail });
    if (this.events.length > 80) {
      this.events.shift();
    }
  }

  public recordHudRefresh(hudMs: number): void {
    this.hudStats.push(hudMs);
    this.secHudSum += hudMs;
    this.secHudCount++;
  }

  public recordSnapshotArrival(gapMs: number, approxBytes: number): void {
    this.secSnapCount++;
    if (gapMs > this.secSnapMaxGap) this.secSnapMaxGap = gapMs;
    if (approxBytes > 0) {
      this.secSnapBytesSum += approxBytes;
      this.secSnapBytesCount++;
    }
  }

  public recordInterpCorrection(px: number): void {
    this.interpCorrStats.push(px);
    this.secCorrSum += px;
    this.secCorrCount++;
  }

  public recordFrame(params: {
    nowMs: number;
    frameMs: number;
    simMs: number;
    renderMs: number;
    simTicks: number;
    phase: GamePhase;
    entityCount: number;
    latestRttMs: number | null;
  }): void {
    const { nowMs, frameMs, simMs, renderMs, simTicks, phase, entityCount, latestRttMs } = params;
    // Ignore huge tab-background jumps when computing FPS stats
    if (frameMs > 0 && frameMs < 500) {
      this.frameStats.push(frameMs);
      this.renderStats.push(renderMs);
      this.simStats.push(simMs);
      this.totalFrames++;

      if (frameMs > 33.4) {
        this.longFrames33++;
        this.secLongFrames++;
      }
      if (frameMs > 50) this.longFrames50++;
      if (frameMs > 100) {
        this.longFrames100++;
        this.recordEvent(
          'frame-spike',
          `frame=${Math.round(frameMs)}ms render=${Math.round(renderMs)}ms sim=${Math.round(simMs)}ms entities=${entityCount}`
        );
      }
      if (simTicks > 1) {
        this.catchupFrames++;
        this.secCatchupTicks += simTicks - 1;
      }

      this.secFrames++;
      this.secFrameSum += frameMs;
      if (frameMs > this.secFrameMax) this.secFrameMax = frameMs;
      this.secRenderSum += renderMs;
      this.secSimSum += simMs;
    }

    const elapsed = nowMs - this.secStartMs;
    if (elapsed >= 1000) {
      const fps = Math.round((this.secFrames * 1000) / Math.max(1, elapsed));
      const sample: TimelineSample = {
        sec: Math.round((nowMs - this.startedAtMs) / 1000),
        fps,
        frameMsAvg: this.secFrames > 0 ? Math.round((this.secFrameSum / this.secFrames) * 10) / 10 : 0,
        frameMsMax: Math.round(this.secFrameMax * 10) / 10,
        renderMsAvg: this.secFrames > 0 ? Math.round((this.secRenderSum / this.secFrames) * 10) / 10 : 0,
        simMsAvg: this.secFrames > 0 ? Math.round((this.secSimSum / this.secFrames) * 10) / 10 : 0,
        hudMsAvg:
          this.secHudCount > 0 ? Math.round((this.secHudSum / this.secHudCount) * 10) / 10 : 0,
        longFrames: this.secLongFrames,
        catchupTicks: this.secCatchupTicks,
        rttMs: latestRttMs !== null ? Math.round(latestRttMs) : null,
        snapHz: Math.round((this.secSnapCount * 1000) / Math.max(1, elapsed)),
        snapMaxGapMs: Math.round(this.secSnapMaxGap),
        snapAvgBytes:
          this.secSnapBytesCount > 0
            ? Math.round(this.secSnapBytesSum / this.secSnapBytesCount)
            : 0,
        corrPxAvg:
          this.secCorrCount > 0 ? Math.round((this.secCorrSum / this.secCorrCount) * 10) / 10 : 0,
        phase,
        entities: entityCount,
        dpr: this.effectiveDpr,
      };
      this.timeline.push(sample);
      if (this.timeline.length > 120) {
        this.timeline.shift();
      }
      this.resetSecWindow(nowMs);
    }
  }

  public getRollingRenderAvgMs(): number {
    return this.renderStats.summarize().avg;
  }

  public getRollingFps(): number {
    const f = this.frameStats.summarize();
    if (f.avg <= 0) return 0;
    return Math.round(1000 / f.avg);
  }

  public buildReport(params: {
    role: 'solo' | 'host' | 'guest';
    gameMode: GameMode;
    phase: GamePhase;
    playerCount: number;
    humanCount: number;
    roundNumber: number;
    activeModifiers: string[];
    network: NetworkDiagnosticsSnapshot | null;
  }): AnalyticsReport {
    const frameMs = this.frameStats.summarize();
    const renderMs = this.renderStats.summarize();
    const simMs = this.simStats.summarize();
    const hudMs = this.hudStats.summarize();
    const interpCorrectionPx = this.interpCorrStats.summarize();
    const fpsCurrent = frameMs.avg > 0 ? Math.round(1000 / frameMs.avg) : 0;

    const perfMem = (
      performance as Performance & {
        memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
      }
    ).memory;
    const navExt = navigator as Navigator & { deviceMemory?: number };

    const diagnoses: string[] = [];
    if (renderMs.p95 > 16 || renderMs.avg > 11) {
      diagnoses.push(
        `GPU/Canvas render bottleneck: avg ${renderMs.avg}ms, p95 ${renderMs.p95}ms (enable Low-FX / 1x DPR mode or check browser hardware acceleration).`
      );
    }
    if (simMs.p95 > 8) {
      diagnoses.push(`High CPU simulation cost: sim p95 ${simMs.p95}ms.`);
    }
    if (hudMs.p95 > 6) {
      diagnoses.push(`Heavy React HUD redraws: hud p95 ${hudMs.p95}ms.`);
    }
    if (frameMs.p95 > 34 && renderMs.p95 < 10 && simMs.p95 < 5) {
      diagnoses.push(
        `Main-thread or compositor stalls outside game code (frame p95 ${frameMs.p95}ms while render=${renderMs.p95}ms) — check battery saver / background tabs / browser throttling.`
      );
    }
    if (params.network) {
      const net = params.network;
      if (net.mqtt && net.mqtt.openBrokers === 0) {
        diagnoses.push(
          `All MQTT-WSS relay brokers failed to connect (0/${net.mqtt.brokers.length} open). A local firewall, VPN, or browser extension may be blocking WebSocket connections.`
        );
      }
      if (net.role === 'guest' && !net.hostId) {
        diagnoses.push(
          `No host discovered yet on room topic ${net.mqtt?.topic ?? 'unknown'}. Verify the exact lobby name & password match the host.`
        );
      }
      if (net.role === 'guest' && net.relayOnlyPeerCount > 0 && net.directPeerCount === 0) {
        diagnoses.push(
          `Guest is using public MQTT-WSS relay instead of Direct LAN WebRTC (avg RTT ${net.rttMs.avg}ms). On the same Wi-Fi, this is usually caused by local firewall, VPN/iCloud Private Relay, or browser WebRTC privacy settings blocking local ICE.`
        );
      }
      if (net.role === 'host' && net.relayOnlyPeerCount > 0) {
        diagnoses.push(
          `Host is relaying snapshots over public WSS for ${net.relayOnlyPeerCount} peer(s) that could not establish Direct WebRTC.`
        );
      }
      if (net.rttMs.p95 > 120 || net.jitterMs > 35) {
        diagnoses.push(
          `High network latency/jitter: RTT avg ${net.rttMs.avg}ms / p95 ${net.rttMs.p95}ms, jitter ${net.jitterMs}ms.`
        );
      }
      if (net.role === 'guest' && net.snapInterArrivalMs.p95 > 110) {
        diagnoses.push(
          `Irregular snapshot delivery: p95 gap ${net.snapInterArrivalMs.p95}ms (max ${net.snapInterArrivalMs.max}ms), rate ${net.snapRateHz}Hz.`
        );
      }
      if (net.mqtt && net.mqtt.droppedBackpressure > 0) {
        diagnoses.push(
          `MQTT relay hit send backpressure (${net.mqtt.droppedBackpressure} stale realtime frames dropped to prevent bufferbloat).`
        );
      }
      if (net.snapSeqGaps > 5) {
        diagnoses.push(`Detected ${net.snapSeqGaps} snapshot sequence gaps (dropped or out-of-order packets).`);
      }
      const srflxOnly = net.webrtcPeers.some(
        (p) => p.localCandidateType === 'srflx' || p.remoteCandidateType === 'srflx'
      );
      if (srflxOnly) {
        diagnoses.push(
          `WebRTC is routing via NAT reflection (srflx) instead of direct LAN (host) candidates.`
        );
      }
    }
    if (diagnoses.length === 0) {
      diagnoses.push('No major performance or network bottlenecks detected in this session.');
    }

    return {
      schemaVersion: 1,
      exportedAtIso: new Date().toISOString(),
      sessionDurationSec: Math.round((performance.now() - this.startedAtMs) / 1000),
      environment: {
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
        platform: typeof navigator !== 'undefined' ? navigator.platform : '',
        hardwareConcurrency:
          typeof navigator !== 'undefined' && navigator.hardwareConcurrency
            ? navigator.hardwareConcurrency
            : null,
        deviceMemoryGb: navExt?.deviceMemory ?? null,
        screen:
          typeof window !== 'undefined' && window.screen
            ? `${window.screen.width}x${window.screen.height}`
            : '',
        viewport:
          typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '',
        nativeDpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
        effectiveDpr: this.effectiveDpr,
        adaptiveDprTriggered: this.adaptiveDprTriggered,
        lowFxMode: this.lowFxMode,
        gpuRenderer: detectGpuRenderer(),
        jsHeapUsedMb: perfMem ? Math.round((perfMem.usedJSHeapSize / 1048576) * 10) / 10 : null,
        jsHeapLimitMb: perfMem ? Math.round((perfMem.jsHeapSizeLimit / 1048576) * 10) / 10 : null,
      },
      match: {
        role: params.role,
        gameMode: params.gameMode,
        phase: params.phase,
        playerCount: params.playerCount,
        humanCount: params.humanCount,
        roundNumber: params.roundNumber,
        activeModifiers: params.activeModifiers,
      },
      performance: {
        fpsCurrent,
        frameMs,
        renderMs,
        simMs,
        hudMs,
        longFrames33ms: this.longFrames33,
        longFrames50ms: this.longFrames50,
        longFrames100ms: this.longFrames100,
        totalFrames: this.totalFrames,
        catchupFrames: this.catchupFrames,
        interpCorrectionPx,
      },
      network: params.network,
      diagnoses,
      recentEvents: [...this.events],
      timeline: [...this.timeline],
    };
  }
}

export function downloadAnalyticsReport(report: AnalyticsReport): void {
  const json = JSON.stringify(report, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = report.exportedAtIso.replace(/[:.]/g, '-').slice(0, 19);
  const a = document.createElement('a');
  a.href = url;
  a.download = `warlock-analytics-${report.match.role}-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatAnalyticsSummary(report: AnalyticsReport): string {
  const p = report.performance;
  const n = report.network;
  const env = report.environment;
  const lines = [
    `Warlock Caldera Analytics (${report.match.role.toUpperCase()} · ${report.match.gameMode} · ${report.match.playerCount}p · ${report.match.phase})`,
    `Device: ${env.viewport} @ ${env.effectiveDpr}x DPR (native ${env.nativeDpr}x, lowFx=${env.lowFxMode}) | Cores: ${env.hardwareConcurrency ?? '?'} | GPU: ${env.gpuRenderer ?? 'unknown'}`,
    `FPS: ${p.fpsCurrent} | Frame avg/p95/max: ${p.frameMs.avg}/${p.frameMs.p95}/${p.frameMs.max}ms | Render: ${p.renderMs.avg}/${p.renderMs.p95}ms | Sim: ${p.simMs.avg}/${p.simMs.p95}ms | Long(>33ms): ${p.longFrames33ms}`,
  ];
  if (n) {
    const rtcInfo = n.webrtcPeers
      .map(
        (w) =>
          `${w.playerName || w.peerId.slice(0, 6)}[${w.iceConnectionState}/${w.localCandidateType ?? '?'}->${w.remoteCandidateType ?? '?'} rtt=${w.currentRttMs ?? '?'}ms]`
      )
      .join(', ');
    lines.push(
      `Net: direct=${n.directPeerCount} relayOnly=${n.relayOnlyPeerCount} | RTT avg/p95: ${n.rttMs.avg}/${n.rttMs.p95}ms (jitter ${n.jitterMs}ms) | Snap: ${n.snapRateHz}Hz avg=${n.snapBytes.avg}B p95Gap=${n.snapInterArrivalMs.p95}ms gaps=${n.snapSeqGaps}`
    );
    if (rtcInfo) lines.push(`WebRTC: ${rtcInfo}`);
    if (n.mqtt) {
      lines.push(
        `MQTT: ${n.mqtt.openBrokers}/${n.mqtt.brokers.length} open (${n.mqtt.topic}), selected=${n.mqtt.selectedBroker ?? 'none'}, bpDrops=${n.mqtt.droppedBackpressure}, directSkips=${n.mqtt.droppedDirectDupes}`
      );
    }
  }
  lines.push(`Findings: ${report.diagnoses.join(' | ')}`);
  return lines.join('\n');
}

export const diagnostics = new PerformanceDiagnostics();
