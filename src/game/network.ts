import { joinRoom, type MessageAction, type Room, type JsonValue } from 'trystero';
import { isValidAvatarDataUrl } from './avatar';
import {
  BOT_NAMES,
  createDefaultMatchOptions,
  getDefaultScoreGoalForMode,
  MAX_PLAYERS,
  normalizeMatchOptions,
  PLAYER_PALETTES,
} from './constants';
import {
  diagnostics,
  type NetworkDiagnosticsSnapshot,
  type StatSummary,
  type WebRtcPeerStat,
} from './diagnostics';
import { MqttRoomRelay } from './mqttRelay';
import { createDefaultSacrifices, normalizeSacrifices } from './rules';
import { SnapshotPacker, SnapshotUnpacker } from './snapshotCodec';
import {
  EscalationCardId,
  GameMode,
  LobbyMember,
  MatchOptions,
  NetworkSnapshot,
  PlayerCountOption,
  PlayerInput,
  PlayerSacrifices,
  SkillKey,
  UpgradeKey,
} from './types';

function summarizeNumbers(values: number[], totalCount: number, lastVal: number): StatSummary {
  if (values.length === 0) {
    return { count: 0, avg: 0, p50: 0, p95: 0, p99: 0, max: 0, last: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) sum += sorted[i];
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  return {
    count: totalCount,
    avg: Math.round((sum / sorted.length) * 10) / 10,
    p50: Math.round(at(0.5) * 10) / 10,
    p95: Math.round(at(0.95) * 10) / 10,
    p99: Math.round(at(0.99) * 10) / 10,
    max: Math.round(sorted[sorted.length - 1] * 10) / 10,
    last: Math.round(lastVal * 10) / 10,
  };
}

export interface LobbySyncPayload {
  members: LobbyMember[];
  gameMode: GameMode;
  maxPlayers: PlayerCountOption;
  targetKills: number;
  matchOptions: MatchOptions;
  hostId: string;
  hostCreatedAt?: number;
  started: boolean;
}

export interface NetworkCallbacks {
  onLobbyUpdate: (payload: LobbySyncPayload) => void;
  onMatchStart: (payload: LobbySyncPayload) => void;
  onSnapshot: (snap: NetworkSnapshot) => void;
  onRemoteInput: (peerId: string, input: PlayerInput) => void;
  onShopBuy: (peerId: string, key: UpgradeKey) => void;
  onShopReady: (peerId: string, ready: boolean) => void;
  onSkillSelect: (peerId: string, skill: SkillKey) => void;
  onEscalationPick?: (peerId: string, cardId: EscalationCardId) => void;
  onAvatarUpdate: (playerId: string, avatarUrl: string | null) => void;
  onStatusChange: (status: string) => void;
  onRoleChange?: (isHost: boolean) => void;
  onReturnToLobby?: (payload: LobbySyncPayload) => void;
  onKicked?: (reason: string) => void;
}

interface WireEnvelope {
  ch: string;
  s: string;
  seq: number;
  d: unknown;
}

interface AvatarChunkMsg {
  playerId: string;
  clear?: boolean;
  txId?: string;
  idx?: number;
  total?: number;
  chunk?: string;
}

const AVATAR_CHUNK_SIZE = 12_000;

// Verified high-uptime port-443 Nostr relays that accept browser Origin headers & ephemeral kind 20000-29999 events
// Using exactly 6 verified relays with redundancy: 6 ensures all peers subscribe to the exact same relay set.
const VERIFIED_NOSTR_RELAYS = [
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://nostr.mom',
  'wss://relay.ditto.pub',
  'wss://relay.nostr.net',
  'wss://relay.wavlake.com',
];

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

type TransportSource = 'bc' | 'rtc' | 'mqtt';

function makeRoomId(lobbyName: string): string {
  const clean = lobbyName.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  return `wc-${clean || 'caldera'}`;
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Zero-backend multiplayer manager for static hosting (GitHub Pages).
 * Runs three transports in parallel with automatic deduplication:
 * 1. Same-origin BroadcastChannel (instant local multi-tab testing)
 * 2. Direct WebRTC DataChannels via Trystero over verified Nostr relays + multi-STUN
 * 3. Encrypted MQTT-over-WSS room relay (instant <200ms lobby discovery & automatic
 *    NAT/firewall fallback whenever direct WebRTC ICE cannot punch through)
 */
export class P2PNetworkManager {
  public localId: string;
  public isHost = false;
  public lobbyName = '';
  public lobbyPassword = '';
  public members: LobbyMember[] = [];
  public gameMode: GameMode = 'warlock';
  public maxPlayers: PlayerCountOption = 4;
  public targetKills = 10;
  public matchOptions: MatchOptions = createDefaultMatchOptions();
  public hostId = '';
  public connected = false;

  private room: Room | null = null;
  private mqtt: MqttRoomRelay | null = null;
  private bc: BroadcastChannel | null = null;
  private callbacks: NetworkCallbacks;

  private actHello: MessageAction<JsonValue> | null = null;
  private actLobby: MessageAction<JsonValue> | null = null;
  private actStart: MessageAction<JsonValue> | null = null;
  private actInput: MessageAction<JsonValue> | null = null;
  private actSnap: MessageAction<JsonValue> | null = null;
  private actBuy: MessageAction<JsonValue> | null = null;
  private actReady: MessageAction<JsonValue> | null = null;
  private actSkill: MessageAction<JsonValue> | null = null;
  private actEscPick: MessageAction<JsonValue> | null = null;
  private actAvatar: MessageAction<JsonValue> | null = null;
  private actLeave: MessageAction<JsonValue> | null = null;
  private actPing: MessageAction<JsonValue> | null = null;
  private actReturnLobby: MessageAction<JsonValue> | null = null;
  private actKick: MessageAction<JsonValue> | null = null;
  private actSacrifices: MessageAction<JsonValue> | null = null;

  private peerIdMap = new Map<string, string>(); // trystero peerId -> player localId
  private playerToRtcPeerId = new Map<string, string>(); // player localId -> trystero peerId
  private peerTransport = new Map<string, TransportSource>(); // player localId -> last observed transport
  private directPeerIds = new Set<string>(); // playerIds reachable via WebRTC or BroadcastChannel
  private peerLastDirectSeen = new Map<string, number>(); // playerId -> timestamp ms of last bc/rtc rx
  private peerLastSeen = new Map<string, number>(); // playerId -> timestamp ms
  private seenControlSeqs = new Map<string, Set<number>>(); // senderId -> recent control seqs
  private lastStreamSeq = new Map<string, number>(); // `${senderId}:${channel}` -> highest seq

  private outSeq = 0;
  private createdAt = 0;
  private lastPongAt = 0;
  private matchStarted = false;
  private lastMqttSnapAt = 0;
  private lastMqttInputAt = 0;
  private lastRtcInputAt = 0;
  private lastSentInputSig = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
  private lastDecryptWarnAt = 0;

  // Diagnostics & RTT telemetry
  private rttSamples: number[] = [];
  private rttTotalCount = 0;
  private lastRttMs: number | null = null;
  private jitterMs = 0;
  private txSnapCount = 0;
  private rxSnapCount = 0;
  private txInputCount = 0;
  private rxInputCount = 0;
  private snapSeqGaps = 0;
  private inputSeqGaps = 0;
  private snapBytesSamples: number[] = [];
  private snapBytesTotalCount = 0;
  private lastSnapBytes = 0;
  private snapGapSamples: number[] = [];
  private snapGapTotalCount = 0;
  private lastSnapArrivalAt = 0;
  private lastSnapGapMs = 0;
  private rateWindowStart = performance.now();
  private windowSnapCount = 0;
  private windowInputCount = 0;
  private snapRateHz = 0;
  private inputRateHz = 0;

  private announceInterval: number | null = null;
  private hostHeartbeatInterval: number | null = null;
  private beforeUnloadHandler: (() => void) | null = null;

  private localPlayerName = 'Archmage';
  private localAvatarUrl: string | null = null;
  private localSacrifices: PlayerSacrifices = createDefaultSacrifices();
  private avatars = new Map<string, string>();
  private avatarBuffers = new Map<
    string,
    { txId: string; total: number; chunks: string[]; received: number }
  >();
  private snapshotPacker = new SnapshotPacker();
  private snapshotUnpacker = new SnapshotUnpacker();

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
    this.localId = `p-${Math.random().toString(36).slice(2, 9)}`;
  }

  public get latestRttMs(): number | null {
    return this.lastRttMs;
  }

  public resetTelemetry(): void {
    this.rttSamples = [];
    this.rttTotalCount = 0;
    this.lastRttMs = null;
    this.jitterMs = 0;
    this.txSnapCount = 0;
    this.rxSnapCount = 0;
    this.txInputCount = 0;
    this.rxInputCount = 0;
    this.snapSeqGaps = 0;
    this.inputSeqGaps = 0;
    this.snapBytesSamples = [];
    this.snapBytesTotalCount = 0;
    this.lastSnapBytes = 0;
    this.snapGapSamples = [];
    this.snapGapTotalCount = 0;
    this.lastSnapArrivalAt = 0;
    this.lastSnapGapMs = 0;
    this.rateWindowStart = performance.now();
    this.windowSnapCount = 0;
    this.windowInputCount = 0;
    this.snapRateHz = 0;
    this.inputRateHz = 0;
  }

  public async getDiagnosticsAsync(): Promise<NetworkDiagnosticsSnapshot> {
    const remoteHumans = this.members.filter((m) => !m.isBot && m.id !== this.localId);
    const now = Date.now();
    const peerTransports = remoteHumans.map((m) => {
      const lastSeen = this.peerLastSeen.get(m.id);
      const t: 'bc' | 'rtc' | 'mqtt' | 'none' = this.isPeerDirectActive(m.id)
        ? this.peerTransport.get(m.id) === 'bc'
          ? 'bc'
          : 'rtc'
        : this.peerTransport.get(m.id) ?? 'none';
      return {
        playerId: m.id,
        name: m.name,
        transport: t,
        lastSeenAgoMs: lastSeen ? Math.max(0, now - lastSeen) : null,
      };
    });

    const directPeerCount = peerTransports.filter(
      (p) => p.transport === 'rtc' || p.transport === 'bc'
    ).length;
    const relayOnlyPeerCount = peerTransports.filter((p) => p.transport === 'mqtt').length;

    const webrtcPeers: WebRtcPeerStat[] = [];
    if (this.room) {
      const peersMap = this.room.getPeers();
      for (const [rtcPeerId, info] of Object.entries(peersMap)) {
        const playerId = this.peerIdMap.get(rtcPeerId) ?? null;
        const member = playerId ? this.members.find((m) => m.id === playerId) : null;
        const pc = info.connection;
        const stat: WebRtcPeerStat = {
          peerId: rtcPeerId,
          playerId,
          playerName: member?.name ?? null,
          connectionState: pc ? pc.connectionState : 'none',
          iceConnectionState: pc ? pc.iceConnectionState : 'none',
          direct: info.direct,
          hops: info.hops,
          localCandidateType: null,
          remoteCandidateType: null,
          protocol: null,
          currentRttMs: null,
          bytesSent: null,
          bytesReceived: null,
          packetsLost: null,
        };

        if (pc && typeof pc.getStats === 'function') {
          try {
            const report = await pc.getStats();
            let activePair: Record<string, unknown> | null = null;
            const candidates = new Map<string, Record<string, unknown>>();
            report.forEach((entry) => {
              const rec = entry as unknown as Record<string, unknown>;
              if (rec.type === 'local-candidate' || rec.type === 'remote-candidate') {
                candidates.set(String(rec.id), rec);
              } else if (
                rec.type === 'candidate-pair' &&
                (rec.state === 'succeeded' || rec.nominated === true)
              ) {
                if (!activePair || rec.nominated === true) {
                  activePair = rec;
                }
              } else if (rec.type === 'data-channel') {
                if (typeof rec.bytesSent === 'number') {
                  stat.bytesSent = (stat.bytesSent ?? 0) + rec.bytesSent;
                }
                if (typeof rec.bytesReceived === 'number') {
                  stat.bytesReceived = (stat.bytesReceived ?? 0) + rec.bytesReceived;
                }
              }
            });
            if (activePair) {
              const pair = activePair as Record<string, unknown>;
              const localCand = candidates.get(String(pair.localCandidateId ?? ''));
              const remoteCand = candidates.get(String(pair.remoteCandidateId ?? ''));
              stat.localCandidateType = localCand ? String(localCand.candidateType ?? '') || null : null;
              stat.remoteCandidateType = remoteCand ? String(remoteCand.candidateType ?? '') || null : null;
              stat.protocol = localCand ? String(localCand.protocol ?? '') || null : null;
              if (typeof pair.currentRoundTripTime === 'number') {
                stat.currentRttMs = Math.round(pair.currentRoundTripTime * 1000 * 10) / 10;
              }
              if (typeof pair.bytesSent === 'number' && stat.bytesSent === null) {
                stat.bytesSent = pair.bytesSent;
              }
              if (typeof pair.bytesReceived === 'number' && stat.bytesReceived === null) {
                stat.bytesReceived = pair.bytesReceived;
              }
            }
          } catch {
            // Ignore transient getStats failures
          }
        }
        webrtcPeers.push(stat);
      }
    }

    return {
      role: this.isHost ? 'host' : 'guest',
      lobbyName: this.lobbyName,
      localId: this.localId,
      hostId: this.hostId,
      humanCount: this.members.filter((m) => !m.isBot).length,
      directPeerCount,
      relayOnlyPeerCount,
      peerTransports,
      rttMs: summarizeNumbers(this.rttSamples, this.rttTotalCount, this.lastRttMs ?? 0),
      jitterMs: Math.round(this.jitterMs * 10) / 10,
      txSnapCount: this.txSnapCount,
      rxSnapCount: this.rxSnapCount,
      txInputCount: this.txInputCount,
      rxInputCount: this.rxInputCount,
      snapSeqGaps: this.snapSeqGaps,
      inputSeqGaps: this.inputSeqGaps,
      snapBytes: summarizeNumbers(
        this.snapBytesSamples,
        this.snapBytesTotalCount,
        this.lastSnapBytes
      ),
      snapInterArrivalMs: summarizeNumbers(
        this.snapGapSamples,
        this.snapGapTotalCount,
        this.lastSnapGapMs
      ),
      snapRateHz: this.snapRateHz,
      inputRateHz: this.inputRateHz,
      mqtt: this.mqtt ? this.mqtt.getDiagnostics() : null,
      webrtcPeers,
    };
  }

  public connect(options: {
    mode: 'create' | 'join';
    playerName: string;
    lobbyName: string;
    password: string;
    gameMode: GameMode;
    maxPlayers?: PlayerCountOption;
    targetKills: number;
    matchOptions?: MatchOptions;
    avatarUrl?: string | null;
    sacrifices?: PlayerSacrifices;
  }): string {
    this.disconnect();

    // Generate a fresh peer ID per connection so leaving and rejoining a lobby never collides
    // with the host's previously cached seenControlSeqs / lastStreamSeq for our old session.
    this.localId = `p-${Math.random().toString(36).slice(2, 9)}`;

    this.isHost = options.mode === 'create';
    this.lobbyName = options.lobbyName.trim();
    this.lobbyPassword = options.password.trim();
    this.gameMode = options.gameMode;
    this.maxPlayers = options.maxPlayers ?? 4;
    this.targetKills = options.targetKills;
    this.matchOptions = normalizeMatchOptions(options.matchOptions);
    this.localSacrifices = normalizeSacrifices(options.sacrifices);
    this.hostId = this.isHost ? this.localId : '';
    this.createdAt = Date.now();
    this.lastPongAt = 0;
    this.matchStarted = false;
    this.outSeq = 0;

    this.localAvatarUrl =
      options.avatarUrl && isValidAvatarDataUrl(options.avatarUrl) ? options.avatarUrl : null;
    this.avatars.clear();
    this.avatarBuffers.clear();
    if (this.localAvatarUrl) {
      this.avatars.set(this.localId, this.localAvatarUrl);
    }

    const cleanName =
      options.playerName.replace(/\s+/g, ' ').trim().slice(0, 16) ||
      (this.isHost ? 'Host Warlock' : 'Guest Warlock');
    this.localPlayerName = cleanName;
    const roomId = makeRoomId(this.lobbyName);
    const pwd = this.lobbyPassword;

    this.members = [
      {
        id: this.localId,
        name: this.localPlayerName,
        isHost: this.isHost,
        isBot: false,
        color: PLAYER_PALETTES[0].color,
        slotIndex: 0,
        connected: true,
        avatarUrl: this.localAvatarUrl ?? undefined,
        sacrifices: { ...this.localSacrifices },
      },
    ];

    this.callbacks.onStatusChange(
      this.isHost ? 'Opening lobby...' : 'Connecting to lobby...'
    );
    // Immediately sync UI so guests never see stale members or an empty 0-player roster
    this.callbacks.onLobbyUpdate(this.buildLobbyPayload(false));

    // 1. Same-origin BroadcastChannel bridge (instant zero-latency local multi-tab P2P)
    if (typeof BroadcastChannel !== 'undefined') {
      const bcKey = `warlock-caldera:${roomId}:${simpleHash(pwd || 'warlock-open')}`;
      this.bc = new BroadcastChannel(bcKey);
      this.bc.onmessage = (ev: MessageEvent<WireEnvelope>) => {
        const msg = ev.data;
        if (!msg || msg.s === this.localId) return;
        this.receiveEnvelope(msg, 'bc');
      };
    }

    // 2. Encrypted MQTT-over-WSS room relay (instant discovery + port-443 NAT/firewall fallback)
    this.mqtt = new MqttRoomRelay({
      roomId,
      password: pwd || 'warlock-open',
      senderId: this.localId,
      shouldDropRealtimeFrom: (senderId) => this.isPeerDirectActive(senderId),
      onMessage: (rawJson, _senderId, byteLength) => {
        try {
          const env = JSON.parse(rawJson) as WireEnvelope;
          if (!env || typeof env.ch !== 'string' || typeof env.s !== 'string') return;
          if (env.s === this.localId) return;
          this.receiveEnvelope(env, 'mqtt', byteLength);
        } catch {
          // Ignore malformed relay payloads
        }
      },
      onReadyChange: (openCount) => {
        diagnostics.recordEvent(
          'mqtt-brokers',
          `${openCount}/${this.mqtt?.totalBrokerCount ?? 3} subscribed`
        );
        if (openCount > 0) {
          if (this.isHost) {
            this.broadcastLobby(false);
            this.sendControl('hello', {
              playerId: this.localId,
              name: this.localPlayerName,
              fromHost: true,
              hostCreatedAt: this.createdAt,
              memberCount: this.members.length,
              started: this.matchStarted,
            });
          } else {
            this.sendGuestHello();
          }
        }
        this.updateStatusDisplay();
      },
      onDecryptError: () => {
        const now = Date.now();
        if (now - this.lastDecryptWarnAt > 3000) {
          this.lastDecryptWarnAt = now;
          this.callbacks.onStatusChange('Password mismatch detected with a peer');
        }
      },
    });

    // 3. Direct Internet WebRTC via Trystero (verified Nostr relays + multi-STUN)
    try {
      this.room = joinRoom(
        {
          appId: 'warlock-caldera-p2p-v2',
          ...(pwd ? { password: pwd } : {}),
          maxUsers: MAX_PLAYERS,
          relayConfig: {
            urls: VERIFIED_NOSTR_RELAYS,
            redundancy: 6,
          },
          rtcConfig: {
            iceServers: ICE_SERVERS,
          },
        },
        roomId
      );

      this.actHello = this.room.makeAction<JsonValue>('hello');
      this.actLobby = this.room.makeAction<JsonValue>('lobby');
      this.actStart = this.room.makeAction<JsonValue>('start');
      this.actInput = this.room.makeAction<JsonValue>('input');
      this.actSnap = this.room.makeAction<JsonValue>('snap');
      this.actBuy = this.room.makeAction<JsonValue>('buy');
      this.actReady = this.room.makeAction<JsonValue>('ready');
      this.actSkill = this.room.makeAction<JsonValue>('skill');
      this.actEscPick = this.room.makeAction<JsonValue>('esc_pick');
      this.actAvatar = this.room.makeAction<JsonValue>('avatar');
      this.actLeave = this.room.makeAction<JsonValue>('leave');
      this.actPing = this.room.makeAction<JsonValue>('ping');
      this.actReturnLobby = this.room.makeAction<JsonValue>('return_lobby');
      this.actKick = this.room.makeAction<JsonValue>('kick');
      this.actSacrifices = this.room.makeAction<JsonValue>('sacrifices');

      const bindAction = (ch: string, action: MessageAction<JsonValue>) => {
        action.onMessage((data, ctx) => {
          const env = data as unknown as WireEnvelope;
          if (env && typeof env === 'object' && typeof env.s === 'string' && typeof env.seq === 'number') {
            this.peerIdMap.set(ctx.peerId, env.s);
            this.playerToRtcPeerId.set(env.s, ctx.peerId);
            if (!this.directPeerIds.has(env.s)) {
              diagnostics.recordEvent('rtc-direct', `Direct WebRTC active with ${env.s}`);
            }
            this.directPeerIds.add(env.s);
            const approxBytes =
              ch === 'snap' && this.rxSnapCount % 5 === 0 ? JSON.stringify(env.d).length : 0;
            this.receiveEnvelope(env, 'rtc', approxBytes);
          } else {
            // Fallback for unexpected raw payloads
            const mappedId = this.peerIdMap.get(ctx.peerId) || ctx.peerId;
            this.directPeerIds.add(mappedId);
            this.handleIncoming(ch, data, mappedId, 'rtc');
          }
        });
      };

      bindAction('hello', this.actHello);
      bindAction('lobby', this.actLobby);
      bindAction('start', this.actStart);
      bindAction('input', this.actInput);
      bindAction('snap', this.actSnap);
      bindAction('buy', this.actBuy);
      bindAction('ready', this.actReady);
      bindAction('skill', this.actSkill);
      bindAction('esc_pick', this.actEscPick);
      bindAction('avatar', this.actAvatar);
      bindAction('leave', this.actLeave);
      bindAction('ping', this.actPing);
      bindAction('return_lobby', this.actReturnLobby);
      bindAction('kick', this.actKick);
      bindAction('sacrifices', this.actSacrifices);

      this.room.onPeerJoin(({ peerId }) => {
        this.connected = true;
        diagnostics.recordEvent('rtc-join', `WebRTC peer joined (${peerId.slice(0, 6)})`);
        if (this.isHost) {
          this.snapshotPacker.forceKeyframe();
        }
        const sendJoinSync = (includeAvatars: boolean) => {
          if (!this.room) return;
          if (!this.isHost) {
            this.sendControl(
              'hello',
              {
                playerId: this.localId,
                name: this.localPlayerName,
                sacrifices: this.localSacrifices,
              },
              peerId,
              true
            );
            if (includeAvatars && this.localAvatarUrl) {
              this.broadcastAvatar(this.localId, this.localAvatarUrl, {
                rtcTarget: peerId,
                skipMqtt: true,
              });
            }
          } else {
            this.sendControl('lobby', this.buildWireLobbyPayload(false), peerId, true);
            this.sendControl(
              'hello',
              {
                playerId: this.localId,
                name: this.localPlayerName,
                fromHost: true,
                hostCreatedAt: this.createdAt,
                memberCount: this.members.length,
                started: this.matchStarted,
              },
              peerId,
              true
            );
            if (includeAvatars) {
              for (const [pid, url] of this.avatars.entries()) {
                this.broadcastAvatar(pid, url, { rtcTarget: peerId, skipMqtt: true });
              }
            }
          }
        };
        sendJoinSync(false);
        // Follow-up sync beats Trystero's hsready activation race window between peers
        window.setTimeout(() => sendJoinSync(true), 400);
        this.updateStatusDisplay();
      });

      this.room.onPeerLeave(({ peerId }) => {
        const playerId = this.peerIdMap.get(peerId);
        this.peerIdMap.delete(peerId);
        diagnostics.recordEvent('rtc-leave', `WebRTC peer left (${playerId ?? peerId.slice(0, 6)})`);
        if (playerId) {
          this.playerToRtcPeerId.delete(playerId);
          this.directPeerIds.delete(playerId);
          // Only drop immediately if they aren't still actively talking over the WSS relay
          const lastSeen = this.peerLastSeen.get(playerId) ?? 0;
          if (Date.now() - lastSeen > 4500) {
            this.removeRemotePeer(playerId);
          }
        }
        this.updateStatusDisplay();
      });

      this.room.onError((err) => {
        diagnostics.recordEvent('rtc-error', `${err.code}: ${err.message ?? ''}`.slice(0, 80));
        if (err.code === 'decrypt-failed') {
          this.callbacks.onStatusChange('Password mismatch detected with a peer');
        } else if (err.code === 'room-full') {
          this.callbacks.onStatusChange('Lobby is full');
        } else if (err.code === 'relay-failed' && (this.mqtt?.openBrokerCount ?? 0) === 0) {
          this.callbacks.onStatusChange('Signaling relays unreachable — retrying...');
        }
      });
    } catch {
      // MQTT-over-WSS and BroadcastChannel remain active even if WebRTC initialization fails
    }

    // Notify peers cleanly on tab close
    this.beforeUnloadHandler = () => {
      this.sendControl('leave', { playerId: this.localId });
    };
    window.addEventListener('beforeunload', this.beforeUnloadHandler);

    // Periodic guest hello (until admitted by host, or if host goes silent) & lightweight RTT ping
    this.announceInterval = window.setInterval(() => {
      if (!this.isHost) {
        const admitted = Boolean(this.hostId) && this.members.some((m) => m.id === this.localId);
        const hostLastSeen = this.hostId ? this.peerLastSeen.get(this.hostId) ?? 0 : 0;
        const hostSilent = hostLastSeen > 0 && Date.now() - hostLastSeen > 6000;
        if (!admitted || hostSilent) {
          this.sendGuestHello();
        }
        if (admitted) {
          this.sendPingToHost();
        }
      }
    }, 1500);

    // Periodic host presence pulse + stale WebRTC demotion + lobby idle peer cleanup
    this.hostHeartbeatInterval = window.setInterval(() => {
      if (!this.isHost) return;
      const now = Date.now();
      let pruned = false;
      const staleLimitMs = this.matchStarted ? 45000 : 18000;
      for (const m of [...this.members]) {
        if (m.isBot || m.id === this.localId) continue;
        // If a Direct WebRTC peer silently stalls, demote back to MQTT relay immediately
        if (this.directPeerIds.has(m.id) && !this.isPeerDirectActive(m.id)) {
          this.directPeerIds.delete(m.id);
          this.peerTransport.set(m.id, 'mqtt');
          diagnostics.recordEvent('rtc-stale', `Direct P2P stalled for ${m.name}; failing over to relay`);
          this.updateStatusDisplay();
        }
        if (this.isPeerDirectActive(m.id)) continue;
        const lastSeen = this.peerLastSeen.get(m.id) ?? now;
        if (now - lastSeen > staleLimitMs) {
          this.removeRemotePeer(m.id);
          pruned = true;
        }
      }
      if (!this.matchStarted && !pruned) {
        this.sendControl('lobby', this.buildWireLobbyPayload(false));
      }
    }, 2800);

    if (!this.isHost) {
      this.sendGuestHello();
    } else {
      this.broadcastLobby(false);
    }

    return this.localId;
  }

  public setLocalName(nextName: string): void {
    const clean =
      nextName.replace(/\s+/g, ' ').trim().slice(0, 16) ||
      (this.isHost ? 'Host Warlock' : 'Guest Warlock');
    if (clean === this.localPlayerName) return;
    this.localPlayerName = clean;
    this.members = this.members.map((m) =>
      m.id === this.localId ? { ...m, name: clean } : m
    );
    if (this.isHost) {
      this.broadcastLobby(false);
    } else {
      this.sendControl('hello', { playerId: this.localId, name: clean });
      this.callbacks.onLobbyUpdate(this.buildLobbyPayload(false));
    }
  }

  public setLocalAvatar(avatarUrl: string | null): void {
    const valid = avatarUrl && isValidAvatarDataUrl(avatarUrl) ? avatarUrl : null;
    this.localAvatarUrl = valid;
    if (valid) {
      this.avatars.set(this.localId, valid);
    } else {
      this.avatars.delete(this.localId);
    }
    this.attachAvatarsToMembers();
    this.broadcastAvatar(this.localId, valid);
    this.callbacks.onAvatarUpdate(this.localId, valid);
    this.callbacks.onLobbyUpdate(this.buildLobbyPayload(false));
  }

  public setLocalSacrifices(sacrifices: PlayerSacrifices): void {
    const clean = normalizeSacrifices(sacrifices);
    this.localSacrifices = clean;
    this.members = this.members.map((m) =>
      m.id === this.localId ? { ...m, sacrifices: { ...clean } } : m
    );
    if (this.isHost) {
      this.broadcastLobby(false);
    } else {
      this.sendControl('sacrifices', { playerId: this.localId, sacrifices: clean }, this.getHostRtcTarget());
      this.callbacks.onLobbyUpdate(this.buildLobbyPayload(false));
    }
  }

  public kickPlayer(playerId: string): void {
    if (!this.isHost || !playerId || playerId === this.localId) return;
    const target = this.members.find((m) => m.id === playerId);
    if (!target) return;
    if (target.isBot) {
      this.removeBot(playerId);
      return;
    }
    // Notify target across all transports so they leave cleanly (and can rejoin later with a fresh peer ID)
    this.sendControl('kick', {
      targetId: playerId,
      reason: `You were kicked from "${this.lobbyName}" by the host. You can rejoin anytime.`,
    });
    this.removeRemotePeer(playerId);
  }

  public returnToLobby(): void {
    if (!this.isHost) return;
    this.matchStarted = false;
    this.snapshotPacker.reset();
    const wirePayload = this.buildWireLobbyPayload(false);
    this.sendControl('return_lobby', wirePayload);
    const fullPayload = this.buildLobbyPayload(false);
    this.callbacks.onLobbyUpdate(fullPayload);
    this.callbacks.onReturnToLobby?.(fullPayload);
  }

  public getAvatar(playerId: string): string | undefined {
    return this.avatars.get(playerId);
  }

  public getEffectiveCapacity(): number {
    return this.gameMode === 'escalation' ? 2 : this.maxPlayers;
  }

  public addBot(): void {
    if (!this.isHost || this.members.length >= this.getEffectiveCapacity()) return;
    const existingBotCount = this.members.filter((m) => m.isBot).length;
    const botName = BOT_NAMES[existingBotCount % BOT_NAMES.length];
    this.members.push({
      id: `bot-${Date.now().toString(36)}-${existingBotCount}`,
      name: `${botName} (Bot)`,
      isHost: false,
      isBot: true,
      color: PLAYER_PALETTES[this.members.length % PLAYER_PALETTES.length].color,
      slotIndex: this.members.length,
      connected: true,
    });
    this.reassignSlots();
    this.broadcastLobby(false);
  }

  public fillAllBots(): void {
    const cap = this.getEffectiveCapacity();
    if (!this.isHost || this.members.length >= cap) return;
    let added = 0;
    while (this.members.length < cap) {
      const existingBotCount = this.members.filter((m) => m.isBot).length;
      const botName = BOT_NAMES[existingBotCount % BOT_NAMES.length];
      this.members.push({
        id: `bot-${Date.now().toString(36)}-${existingBotCount}-${added}`,
        name: `${botName} (Bot)`,
        isHost: false,
        isBot: true,
        color: PLAYER_PALETTES[this.members.length % PLAYER_PALETTES.length].color,
        slotIndex: this.members.length,
        connected: true,
      });
      added += 1;
    }
    this.reassignSlots();
    this.broadcastLobby(false);
  }

  public removeBot(botId: string): void {
    if (!this.isHost) return;
    this.members = this.members.filter((m) => m.id !== botId);
    this.reassignSlots();
    this.broadcastLobby(false);
  }

  public setMaxPlayers(count: PlayerCountOption): void {
    if (!this.isHost || this.gameMode === 'escalation') return;
    const humanCount = this.members.filter((m) => !m.isBot).length;
    if (count < humanCount) return;
    this.maxPlayers = count;
    while (this.members.length > this.maxPlayers) {
      const lastBotIdx = [...this.members].reverse().findIndex((m) => m.isBot);
      if (lastBotIdx === -1) break;
      const actualIdx = this.members.length - 1 - lastBotIdx;
      this.members.splice(actualIdx, 1);
    }
    this.reassignSlots();
    this.broadcastLobby(false);
  }

  public setGameMode(gameMode: GameMode): void {
    if (!this.isHost) return;
    if (gameMode === 'escalation' && this.members.length > 2) return;
    this.gameMode = gameMode;
    this.targetKills = getDefaultScoreGoalForMode(gameMode);
    this.broadcastLobby(false);
  }

  public setTargetKills(kills: number): void {
    if (!this.isHost) return;
    this.targetKills = Math.max(1, Math.min(50, kills));
    this.broadcastLobby(false);
  }

  public setMatchOptions(opts: Partial<MatchOptions>): void {
    if (!this.isHost) return;
    this.matchOptions = normalizeMatchOptions({
      ...this.matchOptions,
      ...opts,
      enabledModifiers: {
        ...this.matchOptions.enabledModifiers,
        ...(opts.enabledModifiers ?? {}),
      },
      enabledChaosMutators: {
        ...this.matchOptions.enabledChaosMutators,
        ...(opts.enabledChaosMutators ?? {}),
      },
      enabledPowerups: {
        ...this.matchOptions.enabledPowerups,
        ...(opts.enabledPowerups ?? {}),
      },
      enabledSkills: {
        ...this.matchOptions.enabledSkills,
        ...(opts.enabledSkills ?? {}),
      },
      enabledEscalationCards: {
        ...this.matchOptions.enabledEscalationCards,
        ...(opts.enabledEscalationCards ?? {}),
      },
    });
    this.broadcastLobby(false);
  }

  public startMatch(): void {
    if (!this.isHost) return;
    this.matchStarted = true;
    this.snapshotPacker.reset();
    const wirePayload = this.buildWireLobbyPayload(true);
    this.sendControl('start', wirePayload);
    this.callbacks.onMatchStart(this.buildLobbyPayload(true));
  }

  public sendInput(input: PlayerInput): void {
    if (this.isHost) return;
    const moveX = Math.round(input.moveX * 100) / 100;
    const moveY = Math.round(input.moveY * 100) / 100;
    const aimX = Math.round(input.aimX);
    const aimY = Math.round(input.aimY);
    const hasActionTrigger = input.fire || input.dash || input.shield || input.skill;

    const prev = this.lastSentInputSig;
    const moveChanged = moveX !== prev.moveX || moveY !== prev.moveY;
    const aimDeltaSq = (aimX - prev.aimX) * (aimX - prev.aimX) + (aimY - prev.aimY) * (aimY - prev.aimY);
    const now = performance.now();

    // Send immediately on any action or movement change; otherwise cap steady-state to ~30Hz (32ms)
    if (!hasActionTrigger && !moveChanged && (aimDeltaSq <= 16 ? now - this.lastRtcInputAt < 90 : now - this.lastRtcInputAt < 32)) {
      return;
    }

    this.lastRtcInputAt = now;
    this.lastSentInputSig = { moveX, moveY, aimX, aimY };
    this.txInputCount++;
    this.recordRateTick(false);

    const payload = {
      playerId: this.localId,
      moveX,
      moveY,
      aimX,
      aimY,
      fire: input.fire,
      dash: input.dash,
      shield: input.shield,
      skill: input.skill,
    };
    const hostHasDirect = Boolean(this.hostId && this.isPeerDirectActive(this.hostId));
    const hostRtcTarget = this.hostId ? this.playerToRtcPeerId.get(this.hostId) : undefined;
    const mqttTargets = this.hostId ? [this.hostId] : undefined;
    this.sendRealtime(
      'input',
      payload,
      !hostHasDirect,
      hasActionTrigger || moveChanged,
      hostRtcTarget,
      mqttTargets
    );
  }

  public sendSnapshot(snap: NetworkSnapshot): void {
    if (!this.isHost) return;
    const relayPeerIds = this.members
      .filter((m) => !m.isBot && m.id !== this.localId && !this.isPeerDirectActive(m.id))
      .map((m) => m.id);
    const hasUrgentEvent = (snap.soundCues?.length ?? 0) > 0;
    const packed = this.snapshotPacker.pack(snap);
    this.txSnapCount++;
    this.recordRateTick(true);
    this.sendRealtime('snap', packed, relayPeerIds.length > 0, hasUrgentEvent, undefined, relayPeerIds);
  }

  public sendShopBuy(key: UpgradeKey): void {
    if (this.isHost) return;
    this.sendControl('buy', { playerId: this.localId, key }, this.getHostRtcTarget());
  }

  public sendShopReady(ready: boolean): void {
    if (this.isHost) return;
    this.sendControl('ready', { playerId: this.localId, ready }, this.getHostRtcTarget());
  }

  public sendSkillSelect(skill: SkillKey): void {
    if (this.isHost) return;
    this.sendControl('skill', { playerId: this.localId, skill }, this.getHostRtcTarget());
  }

  public sendEscalationPick(cardId: EscalationCardId): void {
    if (this.isHost) return;
    this.sendControl('esc_pick', { playerId: this.localId, cardId }, this.getHostRtcTarget());
  }

  public disconnect(): void {
    if (this.beforeUnloadHandler) {
      window.removeEventListener('beforeunload', this.beforeUnloadHandler);
      this.beforeUnloadHandler = null;
    }
    if (this.room || this.mqtt || this.bc) {
      this.sendControl('leave', { playerId: this.localId });
    }
    if (this.announceInterval !== null) {
      window.clearInterval(this.announceInterval);
      this.announceInterval = null;
    }
    if (this.hostHeartbeatInterval !== null) {
      window.clearInterval(this.hostHeartbeatInterval);
      this.hostHeartbeatInterval = null;
    }
    if (this.mqtt) {
      this.mqtt.close();
      this.mqtt = null;
    }
    if (this.room) {
      this.room.leave().catch(() => {});
      this.room = null;
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    this.actHello = null;
    this.actLobby = null;
    this.actStart = null;
    this.actInput = null;
    this.actSnap = null;
    this.actBuy = null;
    this.actReady = null;
    this.actSkill = null;
    this.actEscPick = null;
    this.actAvatar = null;
    this.actLeave = null;
    this.actPing = null;
    this.actReturnLobby = null;
    this.actKick = null;
    this.actSacrifices = null;

    this.peerIdMap.clear();
    this.playerToRtcPeerId.clear();
    this.peerTransport.clear();
    this.directPeerIds.clear();
    this.peerLastDirectSeen.clear();
    this.peerLastSeen.clear();
    this.seenControlSeqs.clear();
    this.lastStreamSeq.clear();
    this.avatarBuffers.clear();
    this.snapshotPacker.reset();
    this.snapshotUnpacker.reset();
    this.resetTelemetry();
    this.connected = false;
    this.matchStarted = false;
    this.lastPongAt = 0;
    this.hostId = '';
  }

  private isPeerDirectActive(peerId: string): boolean {
    if (!peerId || !this.directPeerIds.has(peerId)) return false;
    const lastDirect = this.peerLastDirectSeen.get(peerId) ?? 0;
    return Date.now() - lastDirect < 6000;
  }

  private getHostRtcTarget(): string | undefined {
    return this.hostId ? this.playerToRtcPeerId.get(this.hostId) : undefined;
  }

  private recordRateTick(isSnap: boolean): void {
    if (isSnap) this.windowSnapCount++;
    else this.windowInputCount++;
    const now = performance.now();
    const elapsed = now - this.rateWindowStart;
    if (elapsed >= 1000) {
      this.snapRateHz = Math.round((this.windowSnapCount * 1000) / elapsed);
      this.inputRateHz = Math.round((this.windowInputCount * 1000) / elapsed);
      this.windowSnapCount = 0;
      this.windowInputCount = 0;
      this.rateWindowStart = now;
    }
  }

  private sendPingToHost(): void {
    if (this.isHost || !this.hostId) return;
    const hostHasDirect = this.isPeerDirectActive(this.hostId);
    const pongStale = this.lastPongAt === 0 || Date.now() - this.lastPongAt > 4500;
    const env: WireEnvelope = {
      ch: 'ping',
      s: this.localId,
      seq: ++this.outSeq,
      d: { playerId: this.localId, t: performance.now() },
    };
    if (this.bc) {
      try {
        this.bc.postMessage(env);
      } catch {
        // Ignore
      }
    }
    if (this.actPing && hostHasDirect) {
      const target = this.getHostRtcTarget();
      this.actPing.send(env as unknown as JsonValue, target ? { target } : undefined).catch(() => {});
    }
    // Always relay ping over MQTT when direct P2P isn't active or if pongs stopped arriving;
    // send redundantly across all open brokers in lobby or during recovery so host never prunes us.
    if ((!hostHasDirect || pongStale) && this.mqtt && this.mqtt.openBrokerCount > 0) {
      const redundant = !this.matchStarted || pongStale;
      void this.mqtt.publish(JSON.stringify(env), redundant, [this.hostId]);
    }
  }

  private sendGuestHello(): void {
    this.sendControl('hello', {
      playerId: this.localId,
      name: this.localPlayerName,
      sacrifices: this.localSacrifices,
    });
    if (this.localAvatarUrl) {
      this.broadcastAvatar(this.localId, this.localAvatarUrl);
    }
  }

  private removeRemotePeer(playerId: string): void {
    if (!playerId || playerId === this.localId) return;
    this.directPeerIds.delete(playerId);
    this.peerLastDirectSeen.delete(playerId);
    this.playerToRtcPeerId.delete(playerId);
    this.peerTransport.delete(playerId);
    this.peerLastSeen.delete(playerId);
    this.seenControlSeqs.delete(playerId);
    this.lastStreamSeq.delete(`${playerId}:snap`);
    this.lastStreamSeq.delete(`${playerId}:input`);
    this.avatars.delete(playerId);
    this.avatarBuffers.delete(playerId);
    if (this.isHost) {
      const before = this.members.length;
      this.members = this.members.filter((m) => m.id !== playerId);
      if (this.members.length !== before) {
        this.reassignSlots();
        this.broadcastLobby(false);
        this.updateStatusDisplay();
      }
    } else if (playerId === this.hostId) {
      this.hostId = '';
      this.callbacks.onStatusChange('Host left the lobby · Waiting for host...');
    }
  }

  private updateStatusDisplay(): void {
    const relayOpen = (this.mqtt?.openBrokerCount ?? 0) > 0;
    const remoteHumans = this.members.filter((m) => !m.isBot && m.id !== this.localId);
    const hasDirect = remoteHumans.some((m) => this.isPeerDirectActive(m.id));

    if (this.isHost) {
      const humanCount = this.members.filter((m) => !m.isBot).length;
      if (humanCount > 1) {
        const transport = hasDirect ? 'Direct P2P' : 'Relay';
        this.callbacks.onStatusChange(`${humanCount} players connected (${transport})`);
      } else if (relayOpen) {
        this.callbacks.onStatusChange('Lobby open · Ready for peers');
      } else {
        this.callbacks.onStatusChange('Lobby open · Connecting to relays...');
      }
    } else {
      if (this.hostId && this.members.some((m) => m.id === this.localId)) {
        const transport = this.isPeerDirectActive(this.hostId) ? 'Direct P2P' : 'Relay';
        this.callbacks.onStatusChange(`Connected to Host (${transport})`);
      } else if (relayOpen) {
        this.callbacks.onStatusChange('Searching for host...');
      } else {
        this.callbacks.onStatusChange('Connecting to signaling relays...');
      }
    }
  }

  private reassignSlots(): void {
    this.members = this.members.map((m, idx) => ({
      ...m,
      slotIndex: idx,
      color: PLAYER_PALETTES[idx % PLAYER_PALETTES.length].color,
      avatarUrl: this.avatars.get(m.id),
    }));
  }

  private attachAvatarsToMembers(): void {
    this.members = this.members.map((m) => ({
      ...m,
      avatarUrl: this.avatars.get(m.id),
    }));
  }

  private buildLobbyPayload(started: boolean): LobbySyncPayload {
    return {
      members: this.members.map((m) => ({
        ...m,
        avatarUrl: this.avatars.get(m.id),
        sacrifices: normalizeSacrifices(m.sacrifices),
      })),
      gameMode: this.gameMode,
      maxPlayers: this.maxPlayers,
      targetKills: this.targetKills,
      matchOptions: {
        ...this.matchOptions,
        enabledModifiers: { ...this.matchOptions.enabledModifiers },
        enabledPowerups: { ...this.matchOptions.enabledPowerups },
        enabledSkills: { ...this.matchOptions.enabledSkills },
      },
      hostId: this.isHost ? this.localId : this.hostId,
      hostCreatedAt: this.createdAt,
      started,
    };
  }

  /** Strips heavy avatar data URLs from control payloads (sent separately via chunked 'avatar' channel) */
  private buildWireLobbyPayload(started: boolean): LobbySyncPayload {
    return {
      members: this.members.map(({ avatarUrl: _omit, ...rest }) => ({
        ...rest,
        sacrifices: normalizeSacrifices(rest.sacrifices),
      })),
      gameMode: this.gameMode,
      maxPlayers: this.maxPlayers,
      targetKills: this.targetKills,
      matchOptions: {
        ...this.matchOptions,
        enabledModifiers: { ...this.matchOptions.enabledModifiers },
        enabledPowerups: { ...this.matchOptions.enabledPowerups },
        enabledSkills: { ...this.matchOptions.enabledSkills },
      },
      hostId: this.isHost ? this.localId : this.hostId,
      hostCreatedAt: this.createdAt,
      started,
    };
  }

  private broadcastLobby(started: boolean): void {
    this.sendControl('lobby', this.buildWireLobbyPayload(started));
    this.callbacks.onLobbyUpdate(this.buildLobbyPayload(started));
  }

  private broadcastAvatar(
    playerId: string,
    avatarUrl: string | null,
    options?: { rtcTarget?: string; skipMqtt?: boolean }
  ): void {
    const rtcTarget = options?.rtcTarget;
    const skipMqtt = Boolean(options?.skipMqtt);
    if (!avatarUrl) {
      this.sendControl('avatar', { playerId, clear: true } satisfies AvatarChunkMsg, rtcTarget, skipMqtt);
      return;
    }
    const txId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const total = Math.max(1, Math.ceil(avatarUrl.length / AVATAR_CHUNK_SIZE));
    for (let idx = 0; idx < total; idx++) {
      const chunk = avatarUrl.slice(idx * AVATAR_CHUNK_SIZE, (idx + 1) * AVATAR_CHUNK_SIZE);
      this.sendControl(
        'avatar',
        {
          playerId,
          txId,
          idx,
          total,
          chunk,
        } satisfies AvatarChunkMsg,
        rtcTarget,
        skipMqtt
      );
    }
  }

  private getRtcAction(channel: string): MessageAction<JsonValue> | null {
    switch (channel) {
      case 'hello':
        return this.actHello;
      case 'lobby':
        return this.actLobby;
      case 'start':
        return this.actStart;
      case 'input':
        return this.actInput;
      case 'snap':
        return this.actSnap;
      case 'buy':
        return this.actBuy;
      case 'ready':
        return this.actReady;
      case 'skill':
        return this.actSkill;
      case 'esc_pick':
        return this.actEscPick;
      case 'avatar':
        return this.actAvatar;
      case 'leave':
        return this.actLeave;
      case 'ping':
        return this.actPing;
      case 'return_lobby':
        return this.actReturnLobby;
      case 'kick':
        return this.actKick;
      case 'sacrifices':
        return this.actSacrifices;
      default:
        return null;
    }
  }

  /** Sends reliable control messages across BroadcastChannel + WebRTC + (optionally) all connected MQTT relays */
  private sendControl(
    channel: string,
    data: unknown,
    rtcTarget?: string,
    skipMqtt = false
  ): void {
    const env: WireEnvelope = {
      ch: channel,
      s: this.localId,
      seq: ++this.outSeq,
      d: data,
    };

    if (this.bc && !skipMqtt) {
      try {
        this.bc.postMessage(env);
      } catch {
        // Ignore closed channel
      }
    }

    const action = this.getRtcAction(channel);
    if (action) {
      action
        .send(env as unknown as JsonValue, rtcTarget ? { target: rtcTarget } : undefined)
        .catch(() => {});
    }

    if (this.mqtt && !skipMqtt) {
      void this.mqtt.publish(JSON.stringify(env), true);
    }
  }

  /**
   * Sends high-frequency realtime messages (snapshots / player inputs).
   * Always sends over BroadcastChannel & direct WebRTC (targeted to host for guest inputs);
   * only uses MQTT-over-WSS (throttled to ~20Hz unless urgent) when a peer lacks WebRTC.
   */
  private sendRealtime(
    channel: 'snap' | 'input',
    data: unknown,
    needsMqttRelay: boolean,
    urgent: boolean,
    rtcTarget?: string,
    mqttTargetPeerIds?: string[]
  ): void {
    const env: WireEnvelope = {
      ch: channel,
      s: this.localId,
      seq: ++this.outSeq,
      d: data,
    };

    if (this.bc) {
      try {
        this.bc.postMessage(env);
      } catch {
        // Ignore closed channel
      }
    }

    const action = this.getRtcAction(channel);
    if (action) {
      action
        .send(env as unknown as JsonValue, rtcTarget ? { target: rtcTarget } : undefined)
        .catch(() => {});
    }

    if (needsMqttRelay && this.mqtt && this.mqtt.openBrokerCount > 0) {
      const now = performance.now();
      if (channel === 'snap') {
        if (urgent || now - this.lastMqttSnapAt >= 48) {
          this.lastMqttSnapAt = now;
          const json = JSON.stringify(env);
          this.lastSnapBytes = json.length;
          this.snapBytesTotalCount++;
          this.snapBytesSamples.push(json.length);
          if (this.snapBytesSamples.length > 120) this.snapBytesSamples.shift();
          void this.mqtt.publish(json, false, mqttTargetPeerIds);
        }
      } else {
        if (urgent || now - this.lastMqttInputAt >= 45) {
          this.lastMqttInputAt = now;
          void this.mqtt.publish(JSON.stringify(env), false, mqttTargetPeerIds);
        }
      }
    }
  }

  private receiveEnvelope(env: WireEnvelope, source: TransportSource, approxBytes = 0): void {
    const senderId = env.s;
    if (!senderId || senderId === this.localId) return;

    const nowMs = Date.now();
    this.peerLastSeen.set(senderId, nowMs);
    const prevTransport = this.peerTransport.get(senderId);
    if (source === 'bc' || source === 'rtc') {
      this.directPeerIds.add(senderId);
      this.peerLastDirectSeen.set(senderId, nowMs);
      this.peerTransport.set(senderId, source);
    } else if (!this.isPeerDirectActive(senderId)) {
      this.peerTransport.set(senderId, 'mqtt');
    }
    if (prevTransport && prevTransport !== this.peerTransport.get(senderId)) {
      diagnostics.recordEvent(
        'transport-change',
        `${senderId}: ${prevTransport} -> ${this.peerTransport.get(senderId)}`
      );
    }

    // Deduplicate across simultaneous transports (BroadcastChannel / WebRTC / multiple MQTT brokers)
    if (env.ch === 'snap' || env.ch === 'input') {
      const streamKey = `${senderId}:${env.ch}`;
      const prev = this.lastStreamSeq.get(streamKey) ?? 0;
      if (env.seq <= prev) return;
      if (prev > 0 && env.seq > prev + 1 && env.ch === 'snap') {
        // Count multi-step jumps (note: outSeq increments across all channels so only flag big drops)
        if (env.seq - prev > 3) this.snapSeqGaps++;
      } else if (prev > 0 && env.seq > prev + 3 && env.ch === 'input') {
        this.inputSeqGaps++;
      }
      this.lastStreamSeq.set(streamKey, env.seq);

      if (env.ch === 'snap' && !this.isHost) {
        const now = performance.now();
        this.rxSnapCount++;
        this.recordRateTick(true);
        let gapMs = 0;
        if (this.lastSnapArrivalAt > 0) {
          gapMs = now - this.lastSnapArrivalAt;
          if (gapMs < 2000) {
            this.lastSnapGapMs = gapMs;
            this.snapGapTotalCount++;
            this.snapGapSamples.push(gapMs);
            if (this.snapGapSamples.length > 180) this.snapGapSamples.shift();
          }
        }
        this.lastSnapArrivalAt = now;
        if (approxBytes > 0) {
          this.lastSnapBytes = approxBytes;
          this.snapBytesTotalCount++;
          this.snapBytesSamples.push(approxBytes);
          if (this.snapBytesSamples.length > 120) this.snapBytesSamples.shift();
        }
        diagnostics.recordSnapshotArrival(gapMs, approxBytes);
      } else if (env.ch === 'input' && this.isHost) {
        this.rxInputCount++;
        this.recordRateTick(false);
      }
    } else {
      let seen = this.seenControlSeqs.get(senderId);
      if (!seen) {
        seen = new Set<number>();
        this.seenControlSeqs.set(senderId, seen);
      }
      if (seen.has(env.seq)) return;
      seen.add(env.seq);
      if (seen.size > 160) {
        const first = seen.values().next().value;
        if (first !== undefined) seen.delete(first);
      }
    }

    this.handleIncoming(env.ch, env.d, senderId, source);
  }

  /**
   * Resolves split-brain when two players both click "Create Lobby" with the same room name.
   * Returns true if the remote host should take precedence over this local host.
   */
  private shouldYieldHostTo(
    remoteHostId: string,
    remoteCreatedAt: number | undefined,
    remoteMemberCount: number,
    remoteStarted: boolean
  ): boolean {
    if (!this.isHost || !remoteHostId || remoteHostId === this.localId) return false;
    if (this.matchStarted && !remoteStarted) return false;
    if (remoteStarted && !this.matchStarted) return true;
    const localHumans = this.members.filter((m) => !m.isBot).length;
    if (remoteMemberCount > localHumans && localHumans <= 1) return true;
    if (localHumans > 1 && remoteMemberCount <= 1) return false;
    const rTime = typeof remoteCreatedAt === 'number' ? remoteCreatedAt : Number.MAX_SAFE_INTEGER;
    if (Math.abs(rTime - this.createdAt) > 150) {
      return rTime < this.createdAt;
    }
    return remoteHostId < this.localId;
  }

  private demoteToGuest(payload?: LobbySyncPayload): void {
    this.isHost = false;
    this.hostId = payload?.hostId ?? '';
    this.callbacks.onRoleChange?.(false);
    if (payload?.members) {
      this.applyRemoteLobbyPayload(payload);
    }
    this.sendGuestHello();
  }

  private applyRemoteLobbyPayload(payload: LobbySyncPayload): void {
    this.members = payload.members.map((m) => ({
      ...m,
      avatarUrl: this.avatars.get(m.id),
    }));
    this.gameMode = payload.gameMode ?? 'warlock';
    this.maxPlayers = payload.maxPlayers ?? 4;
    this.targetKills = payload.targetKills;
    this.matchOptions = normalizeMatchOptions(payload.matchOptions);
    this.hostId = payload.hostId;
    this.connected = true;
    this.updateStatusDisplay();
    this.callbacks.onLobbyUpdate(this.buildLobbyPayload(false));
  }

  private handleIncoming(
    channel: string,
    data: unknown,
    senderId: string,
    _source: TransportSource
  ): void {
    switch (channel) {
      case 'hello': {
        const msg = data as {
          playerId?: string;
          name?: string;
          fromHost?: boolean;
          hostCreatedAt?: number;
          memberCount?: number;
          started?: boolean;
          sacrifices?: PlayerSacrifices;
        };
        const pid = msg?.playerId || senderId;
        const incomingName = msg?.name?.replace(/\s+/g, ' ').trim().slice(0, 16) || 'Warlock';
        const incomingSacrifices = msg?.sacrifices ? normalizeSacrifices(msg.sacrifices) : undefined;

        if (this.isHost && msg?.fromHost) {
          // Two players both clicked "Create Lobby" for the same lobby name — merge cleanly!
          if (
            this.shouldYieldHostTo(
              pid,
              msg.hostCreatedAt,
              msg.memberCount ?? 1,
              Boolean(msg.started)
            )
          ) {
            this.demoteToGuest();
          } else {
            this.broadcastLobby(false);
          }
          break;
        }

        if (this.isHost && !msg?.fromHost) {
          const existing = this.members.find((m) => m.id === pid);
          if (existing) {
            if (existing.name !== incomingName) {
              existing.name = incomingName;
            }
            if (incomingSacrifices) {
              existing.sacrifices = incomingSacrifices;
            }
            // Reply with lightweight lobby sync without re-flooding heavy avatars over MQTT
            this.broadcastLobby(false);
            this.updateStatusDisplay();
            break;
          }
          if (this.members.length < this.getEffectiveCapacity()) {
            this.members.push({
              id: pid,
              name: incomingName,
              isHost: false,
              isBot: false,
              color: PLAYER_PALETTES[this.members.length % PLAYER_PALETTES.length].color,
              slotIndex: this.members.length,
              connected: true,
              avatarUrl: this.avatars.get(pid),
              sacrifices: incomingSacrifices ?? createDefaultSacrifices(),
            });
            this.reassignSlots();
          } else if (this.gameMode === 'escalation') {
            this.sendControl('kick', {
              targetId: pid,
              reason: 'Lobby is locked to 2 players for 1v1 Escalation.',
            });
            break;
          }
          this.connected = true;
          this.broadcastLobby(false);
          const rtcTarget = this.playerToRtcPeerId.get(pid);
          const skipMqttAvatars = Boolean(rtcTarget && this.isPeerDirectActive(pid));
          for (const [aid, url] of this.avatars.entries()) {
            this.broadcastAvatar(aid, url, { rtcTarget, skipMqtt: skipMqttAvatars });
          }
          this.updateStatusDisplay();
        } else if (!this.isHost && msg?.fromHost) {
          this.sendGuestHello();
        }
        break;
      }
      case 'lobby': {
        const payload = data as LobbySyncPayload;
        if (!payload?.members) return;
        if (this.isHost) {
          const remoteHumans = payload.members.filter((m) => !m.isBot).length;
          if (
            this.shouldYieldHostTo(
              payload.hostId || senderId,
              payload.hostCreatedAt,
              remoteHumans,
              Boolean(payload.started)
            )
          ) {
            this.demoteToGuest(payload);
          } else {
            this.broadcastLobby(false);
          }
          return;
        }
        const wasAdmitted = this.members.some((m) => m.id === this.localId) && Boolean(this.hostId);
        this.applyRemoteLobbyPayload(payload);
        // If host doesn't list us yet, immediately re-send hello so host admits us
        if (!payload.members.some((m) => m.id === this.localId)) {
          this.sendGuestHello();
        } else if (!wasAdmitted && this.localAvatarUrl) {
          this.broadcastAvatar(this.localId, this.localAvatarUrl);
        }
        break;
      }
      case 'start': {
        const payload = data as LobbySyncPayload;
        if (!payload?.members) return;
        if (this.isHost) {
          if (this.shouldYieldHostTo(payload.hostId || senderId, payload.hostCreatedAt, payload.members.length, true)) {
            this.isHost = false;
            this.callbacks.onRoleChange?.(false);
          } else {
            return;
          }
        }
        this.matchStarted = true;
        this.snapshotUnpacker.reset();
        this.members = payload.members.map((m) => ({
          ...m,
          avatarUrl: this.avatars.get(m.id),
        }));
        this.gameMode = payload.gameMode ?? 'warlock';
        this.maxPlayers = payload.maxPlayers ?? 4;
        this.targetKills = payload.targetKills;
        this.matchOptions = normalizeMatchOptions(payload.matchOptions);
        this.hostId = payload.hostId;
        this.callbacks.onMatchStart(this.buildLobbyPayload(true));
        break;
      }
      case 'leave': {
        const msg = data as { playerId?: string };
        this.removeRemotePeer(msg?.playerId || senderId);
        break;
      }
      case 'ping': {
        const msg = data as { playerId?: string; to?: string; t?: number; pong?: boolean };
        if (this.isHost && !msg?.pong && typeof msg?.t === 'number') {
          // Echo timestamp back to sender over the active transport for accurate RTT measurement
          const env: WireEnvelope = {
            ch: 'ping',
            s: this.localId,
            seq: ++this.outSeq,
            d: { playerId: this.localId, to: senderId, t: msg.t, pong: true },
          };
          if (this.bc) {
            try {
              this.bc.postMessage(env);
            } catch {
              // Ignore
            }
          }
          const rtcTarget = this.playerToRtcPeerId.get(senderId);
          if (this.actPing && rtcTarget && this.isPeerDirectActive(senderId)) {
            this.actPing.send(env as unknown as JsonValue, { target: rtcTarget }).catch(() => {});
          } else if (this.mqtt && this.mqtt.openBrokerCount > 0) {
            void this.mqtt.publish(JSON.stringify(env), !this.matchStarted, [senderId]);
          }
        } else if (!this.isHost && msg?.pong && msg.to === this.localId && typeof msg.t === 'number') {
          this.lastPongAt = Date.now();
          const rtt = Math.max(0, performance.now() - msg.t);
          if (rtt < 5000) {
            if (this.lastRttMs !== null) {
              this.jitterMs = this.jitterMs * 0.75 + Math.abs(rtt - this.lastRttMs) * 0.25;
            }
            this.lastRttMs = rtt;
            this.rttTotalCount++;
            this.rttSamples.push(rtt);
            if (this.rttSamples.length > 60) this.rttSamples.shift();
          }
        }
        break;
      }
      case 'avatar': {
        const msg = data as AvatarChunkMsg;
        const pid = msg?.playerId || senderId;
        if (!pid || pid === this.localId) return;

        if (msg.clear) {
          this.avatars.delete(pid);
          this.avatarBuffers.delete(pid);
          this.attachAvatarsToMembers();
          this.callbacks.onAvatarUpdate(pid, null);
          this.callbacks.onLobbyUpdate(this.buildLobbyPayload(false));
          if (this.isHost) {
            this.broadcastAvatar(pid, null);
          }
          return;
        }

        if (
          typeof msg.txId !== 'string' ||
          typeof msg.idx !== 'number' ||
          typeof msg.total !== 'number' ||
          typeof msg.chunk !== 'string' ||
          msg.total < 1 ||
          msg.total > 80 ||
          msg.idx < 0 ||
          msg.idx >= msg.total
        ) {
          return;
        }

        let buf = this.avatarBuffers.get(pid);
        if (!buf || buf.txId !== msg.txId || buf.total !== msg.total) {
          buf = {
            txId: msg.txId,
            total: msg.total,
            chunks: new Array<string>(msg.total).fill(''),
            received: 0,
          };
          this.avatarBuffers.set(pid, buf);
        }
        if (buf.chunks[msg.idx] === '') {
          buf.chunks[msg.idx] = msg.chunk;
          buf.received += 1;
        }

        if (buf.received === buf.total) {
          const full = buf.chunks.join('');
          this.avatarBuffers.delete(pid);
          if (isValidAvatarDataUrl(full)) {
            const changed = this.avatars.get(pid) !== full;
            this.avatars.set(pid, full);
            this.attachAvatarsToMembers();
            this.callbacks.onAvatarUpdate(pid, full);
            this.callbacks.onLobbyUpdate(this.buildLobbyPayload(false));
            if (this.isHost && changed) {
              this.broadcastAvatar(pid, full);
            }
          }
        }
        break;
      }
      case 'input': {
        if (!this.isHost) return;
        const inp = data as PlayerInput & { playerId?: string };
        this.callbacks.onRemoteInput(inp.playerId || senderId, {
          moveX: inp.moveX ?? 0,
          moveY: inp.moveY ?? 0,
          aimX: inp.aimX ?? 0,
          aimY: inp.aimY ?? 0,
          fire: Boolean(inp.fire),
          dash: Boolean(inp.dash),
          shield: Boolean(inp.shield),
          skill: Boolean(inp.skill),
        });
        break;
      }
      case 'snap': {
        if (this.isHost) return;
        const unpacked = this.snapshotUnpacker.unpack(data);
        if (unpacked) {
          this.callbacks.onSnapshot(unpacked);
        }
        break;
      }
      case 'buy': {
        if (!this.isHost) return;
        const msg = data as { playerId?: string; key: UpgradeKey };
        if (msg?.key) {
          this.callbacks.onShopBuy(msg.playerId || senderId, msg.key);
        }
        break;
      }
      case 'ready': {
        if (!this.isHost) return;
        const msg = data as { playerId?: string; ready: boolean };
        this.callbacks.onShopReady(msg.playerId || senderId, Boolean(msg.ready));
        break;
      }
      case 'skill': {
        if (!this.isHost) return;
        const msg = data as { playerId?: string; skill: SkillKey };
        if (msg?.skill) {
          this.callbacks.onSkillSelect(msg.playerId || senderId, msg.skill);
        }
        break;
      }
      case 'esc_pick': {
        if (!this.isHost) return;
        const msg = data as { playerId?: string; cardId?: EscalationCardId };
        if (msg?.cardId) {
          this.callbacks.onEscalationPick?.(msg.playerId || senderId, msg.cardId);
        }
        break;
      }
      case 'sacrifices': {
        if (!this.isHost) return;
        const msg = data as { playerId?: string; sacrifices?: PlayerSacrifices };
        const pid = msg?.playerId || senderId;
        const member = this.members.find((m) => m.id === pid);
        if (member && !member.isBot && msg?.sacrifices) {
          member.sacrifices = normalizeSacrifices(msg.sacrifices);
          this.broadcastLobby(false);
        }
        break;
      }
      case 'return_lobby': {
        if (this.isHost) return;
        const payload = data as LobbySyncPayload;
        if (!payload?.members) return;
        this.matchStarted = false;
        this.snapshotUnpacker.reset();
        this.applyRemoteLobbyPayload(payload);
        this.callbacks.onReturnToLobby?.(this.buildLobbyPayload(false));
        break;
      }
      case 'kick': {
        if (this.isHost) return;
        const msg = data as { targetId?: string; reason?: string };
        if (msg?.targetId === this.localId) {
          const reason =
            msg.reason || 'You were removed from the lobby by the host. You can rejoin anytime.';
          this.disconnect();
          this.callbacks.onKicked?.(reason);
        }
        break;
      }
    }
  }
}
