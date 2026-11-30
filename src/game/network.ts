import { joinRoom, type MessageAction, type Room, type JsonValue } from 'trystero';
import { isValidAvatarDataUrl } from './avatar';
import {
  BOT_NAMES,
  createDefaultEnabledModifiers,
  createDefaultMatchOptions,
  DEFAULT_MODIFIER_CHANCE,
  getDefaultScoreGoalForMode,
  MAX_PLAYERS,
  PLAYER_PALETTES,
} from './constants';
import { MqttRoomRelay } from './mqttRelay';
import {
  GameMode,
  LobbyMember,
  MatchOptions,
  NetworkSnapshot,
  PlayerCountOption,
  PlayerInput,
  SkillKey,
  UpgradeKey,
} from './types';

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
  onAvatarUpdate: (playerId: string, avatarUrl: string | null) => void;
  onStatusChange: (status: string) => void;
  onRoleChange?: (isHost: boolean) => void;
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

// Verified high-uptime Nostr relays that accept browser Origin headers & ephemeral kind 20000-29999 events
const VERIFIED_NOSTR_RELAYS = [
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://nostr.mom',
  'wss://relay.ditto.pub',
  'wss://relay.nostr.net',
  'wss://yabu.me',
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

function normalizeMatchOptions(raw?: Partial<MatchOptions>): MatchOptions {
  const defaults = createDefaultMatchOptions();
  const chance =
    typeof raw?.modifierChance === 'number' && Number.isFinite(raw.modifierChance)
      ? Math.max(0, Math.min(100, Math.round(raw.modifierChance)))
      : DEFAULT_MODIFIER_CHANCE;
  return {
    modifiersEnabled: raw?.modifiersEnabled ?? defaults.modifiersEnabled,
    modifierChance: chance,
    enabledModifiers: {
      ...createDefaultEnabledModifiers(),
      ...(raw?.enabledModifiers ?? {}),
    },
    skillsEnabled: raw?.skillsEnabled ?? defaults.skillsEnabled,
  };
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
  private actAvatar: MessageAction<JsonValue> | null = null;
  private actLeave: MessageAction<JsonValue> | null = null;
  private actPing: MessageAction<JsonValue> | null = null;

  private peerIdMap = new Map<string, string>(); // trystero peerId -> player localId
  private directPeerIds = new Set<string>(); // playerIds reachable via WebRTC or BroadcastChannel
  private peerLastSeen = new Map<string, number>(); // playerId -> timestamp ms
  private seenControlSeqs = new Map<string, Set<number>>(); // senderId -> recent control seqs
  private lastStreamSeq = new Map<string, number>(); // `${senderId}:${channel}` -> highest seq

  private outSeq = 0;
  private createdAt = 0;
  private matchStarted = false;
  private lastMqttSnapAt = 0;
  private lastMqttInputAt = 0;
  private lastDecryptWarnAt = 0;

  private announceInterval: number | null = null;
  private hostHeartbeatInterval: number | null = null;
  private beforeUnloadHandler: (() => void) | null = null;

  private localPlayerName = 'Archmage';
  private localAvatarUrl: string | null = null;
  private avatars = new Map<string, string>();
  private avatarBuffers = new Map<
    string,
    { txId: string; total: number; chunks: string[]; received: number }
  >();

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
    this.localId = `p-${Math.random().toString(36).slice(2, 9)}`;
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
  }): void {
    this.disconnect();

    this.isHost = options.mode === 'create';
    this.lobbyName = options.lobbyName.trim();
    this.lobbyPassword = options.password.trim();
    this.gameMode = options.gameMode;
    this.maxPlayers = options.maxPlayers ?? 4;
    this.targetKills = options.targetKills;
    this.matchOptions = normalizeMatchOptions(options.matchOptions);
    this.hostId = this.isHost ? this.localId : '';
    this.createdAt = Date.now();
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

    // 2. Encrypted MQTT-over-WSS room relay (instant discovery + NAT/firewall fallback)
    this.mqtt = new MqttRoomRelay({
      roomId,
      password: pwd || 'warlock-open',
      senderId: this.localId,
      onMessage: (rawJson) => {
        try {
          const env = JSON.parse(rawJson) as WireEnvelope;
          if (!env || typeof env.ch !== 'string' || typeof env.s !== 'string') return;
          if (env.s === this.localId) return;
          this.receiveEnvelope(env, 'mqtt');
        } catch {
          // Ignore malformed relay payloads
        }
      },
      onReadyChange: (openCount) => {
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
      this.actAvatar = this.room.makeAction<JsonValue>('avatar');
      this.actLeave = this.room.makeAction<JsonValue>('leave');
      this.actPing = this.room.makeAction<JsonValue>('ping');

      const bindAction = (ch: string, action: MessageAction<JsonValue>) => {
        action.onMessage((data, ctx) => {
          const env = data as unknown as WireEnvelope;
          if (env && typeof env === 'object' && typeof env.s === 'string' && typeof env.seq === 'number') {
            this.peerIdMap.set(ctx.peerId, env.s);
            this.directPeerIds.add(env.s);
            this.receiveEnvelope(env, 'rtc');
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
      bindAction('avatar', this.actAvatar);
      bindAction('leave', this.actLeave);
      bindAction('ping', this.actPing);

      this.room.onPeerJoin(({ peerId }) => {
        this.connected = true;
        const sendJoinSync = () => {
          if (!this.room) return;
          if (!this.isHost) {
            this.sendGuestHello();
          } else {
            this.broadcastLobby(false);
            this.sendControl('hello', {
              playerId: this.localId,
              name: this.localPlayerName,
              fromHost: true,
              hostCreatedAt: this.createdAt,
              memberCount: this.members.length,
              started: this.matchStarted,
            });
            for (const [pid, url] of this.avatars.entries()) {
              this.broadcastAvatar(pid, url);
            }
          }
        };
        sendJoinSync();
        // Follow-up sync beats Trystero's hsready activation race window between peers
        window.setTimeout(sendJoinSync, 400);
        this.updateStatusDisplay();
        void peerId;
      });

      this.room.onPeerLeave(({ peerId }) => {
        const playerId = this.peerIdMap.get(peerId);
        this.peerIdMap.delete(peerId);
        if (playerId) {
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

    // Periodic guest hello (until admitted by host) & lightweight keepalive
    this.announceInterval = window.setInterval(() => {
      if (!this.isHost) {
        const admitted = Boolean(this.hostId) && this.members.some((m) => m.id === this.localId);
        if (!admitted) {
          this.sendGuestHello();
        } else {
          this.sendControl('ping', { playerId: this.localId });
        }
      }
    }, 1500);

    // Periodic host presence pulse + stale WSS-only peer cleanup while in lobby
    this.hostHeartbeatInterval = window.setInterval(() => {
      if (!this.isHost) return;
      const now = Date.now();
      let pruned = false;
      for (const m of [...this.members]) {
        if (m.isBot || m.id === this.localId) continue;
        if (this.directPeerIds.has(m.id)) continue;
        const lastSeen = this.peerLastSeen.get(m.id) ?? now;
        if (now - lastSeen > 14000) {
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

  public getAvatar(playerId: string): string | undefined {
    return this.avatars.get(playerId);
  }

  public addBot(): void {
    if (!this.isHost || this.members.length >= this.maxPlayers) return;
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
    if (!this.isHost || this.members.length >= this.maxPlayers) return;
    let added = 0;
    while (this.members.length < this.maxPlayers) {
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
    if (!this.isHost) return;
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
    });
    this.broadcastLobby(false);
  }

  public startMatch(): void {
    if (!this.isHost) return;
    this.matchStarted = true;
    for (const [pid, url] of this.avatars.entries()) {
      this.broadcastAvatar(pid, url);
    }
    const wirePayload = this.buildWireLobbyPayload(true);
    this.sendControl('start', wirePayload);
    this.callbacks.onMatchStart(this.buildLobbyPayload(true));
  }

  public sendInput(input: PlayerInput): void {
    if (this.isHost) return;
    const payload = {
      playerId: this.localId,
      moveX: Math.round(input.moveX * 100) / 100,
      moveY: Math.round(input.moveY * 100) / 100,
      aimX: Math.round(input.aimX),
      aimY: Math.round(input.aimY),
      fire: input.fire,
      dash: input.dash,
      shield: input.shield,
      skill: input.skill,
    };
    const hostHasDirect = Boolean(this.hostId && this.directPeerIds.has(this.hostId));
    const hasActionTrigger = input.fire || input.dash || input.shield || input.skill;
    this.sendRealtime('input', payload, !hostHasDirect, hasActionTrigger);
  }

  public sendSnapshot(snap: NetworkSnapshot): void {
    if (!this.isHost) return;
    const needsRelay = this.members.some(
      (m) => !m.isBot && m.id !== this.localId && !this.directPeerIds.has(m.id)
    );
    const hasUrgentEvent = (snap.soundCues?.length ?? 0) > 0;
    this.sendRealtime('snap', snap, needsRelay, hasUrgentEvent);
  }

  public sendShopBuy(key: UpgradeKey): void {
    if (this.isHost) return;
    this.sendControl('buy', { playerId: this.localId, key });
  }

  public sendShopReady(ready: boolean): void {
    if (this.isHost) return;
    this.sendControl('ready', { playerId: this.localId, ready });
  }

  public sendSkillSelect(skill: SkillKey): void {
    if (this.isHost) return;
    this.sendControl('skill', { playerId: this.localId, skill });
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
    this.actAvatar = null;
    this.actLeave = null;
    this.actPing = null;

    this.peerIdMap.clear();
    this.directPeerIds.clear();
    this.peerLastSeen.clear();
    this.seenControlSeqs.clear();
    this.lastStreamSeq.clear();
    this.avatarBuffers.clear();
    this.connected = false;
    this.matchStarted = false;
    this.hostId = '';
  }

  private sendGuestHello(): void {
    this.sendControl('hello', { playerId: this.localId, name: this.localPlayerName });
    if (this.localAvatarUrl) {
      this.broadcastAvatar(this.localId, this.localAvatarUrl);
    }
  }

  private removeRemotePeer(playerId: string): void {
    if (!playerId || playerId === this.localId) return;
    this.directPeerIds.delete(playerId);
    this.peerLastSeen.delete(playerId);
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
    const hasDirect = remoteHumans.some((m) => this.directPeerIds.has(m.id));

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
        const transport = this.directPeerIds.has(this.hostId) ? 'Direct P2P' : 'Relay';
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
      })),
      gameMode: this.gameMode,
      maxPlayers: this.maxPlayers,
      targetKills: this.targetKills,
      matchOptions: {
        ...this.matchOptions,
        enabledModifiers: { ...this.matchOptions.enabledModifiers },
      },
      hostId: this.isHost ? this.localId : this.hostId,
      hostCreatedAt: this.createdAt,
      started,
    };
  }

  /** Strips heavy avatar data URLs from control payloads (sent separately via chunked 'avatar' channel) */
  private buildWireLobbyPayload(started: boolean): LobbySyncPayload {
    return {
      members: this.members.map(({ avatarUrl: _omit, ...rest }) => rest),
      gameMode: this.gameMode,
      maxPlayers: this.maxPlayers,
      targetKills: this.targetKills,
      matchOptions: {
        ...this.matchOptions,
        enabledModifiers: { ...this.matchOptions.enabledModifiers },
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

  private broadcastAvatar(playerId: string, avatarUrl: string | null): void {
    if (!avatarUrl) {
      this.sendControl('avatar', { playerId, clear: true } satisfies AvatarChunkMsg);
      return;
    }
    const txId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const total = Math.max(1, Math.ceil(avatarUrl.length / AVATAR_CHUNK_SIZE));
    for (let idx = 0; idx < total; idx++) {
      const chunk = avatarUrl.slice(idx * AVATAR_CHUNK_SIZE, (idx + 1) * AVATAR_CHUNK_SIZE);
      this.sendControl('avatar', {
        playerId,
        txId,
        idx,
        total,
        chunk,
      } satisfies AvatarChunkMsg);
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
      case 'avatar':
        return this.actAvatar;
      case 'leave':
        return this.actLeave;
      case 'ping':
        return this.actPing;
      default:
        return null;
    }
  }

  /** Sends reliable control messages across BroadcastChannel + WebRTC + all connected MQTT relays */
  private sendControl(channel: string, data: unknown): void {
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
      action.send(env as unknown as JsonValue).catch(() => {});
    }

    if (this.mqtt) {
      void this.mqtt.publish(JSON.stringify(env), true);
    }
  }

  /**
   * Sends high-frequency realtime messages (snapshots / player inputs).
   * Always sends over BroadcastChannel & direct WebRTC; only uses MQTT-over-WSS
   * (throttled to ~20Hz unless an urgent action/sound cue occurred) when a peer lacks WebRTC.
   */
  private sendRealtime(
    channel: 'snap' | 'input',
    data: unknown,
    needsMqttRelay: boolean,
    urgent: boolean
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
      action.send(env as unknown as JsonValue).catch(() => {});
    }

    if (needsMqttRelay && this.mqtt && this.mqtt.openBrokerCount > 0) {
      const now = performance.now();
      if (channel === 'snap') {
        if (urgent || now - this.lastMqttSnapAt >= 48) {
          this.lastMqttSnapAt = now;
          void this.mqtt.publish(JSON.stringify(env), false);
        }
      } else {
        if (urgent || now - this.lastMqttInputAt >= 45) {
          this.lastMqttInputAt = now;
          void this.mqtt.publish(JSON.stringify(env), false);
        }
      }
    }
  }

  private receiveEnvelope(env: WireEnvelope, source: TransportSource): void {
    const senderId = env.s;
    if (!senderId || senderId === this.localId) return;

    this.peerLastSeen.set(senderId, Date.now());
    if (source === 'bc' || source === 'rtc') {
      this.directPeerIds.add(senderId);
    }

    // Deduplicate across simultaneous transports (BroadcastChannel / WebRTC / multiple MQTT brokers)
    if (env.ch === 'snap' || env.ch === 'input') {
      const streamKey = `${senderId}:${env.ch}`;
      const prev = this.lastStreamSeq.get(streamKey) ?? 0;
      if (env.seq <= prev) return;
      this.lastStreamSeq.set(streamKey, env.seq);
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
        };
        const pid = msg?.playerId || senderId;
        const incomingName = msg?.name?.replace(/\s+/g, ' ').trim().slice(0, 16) || 'Warlock';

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
            // ALWAYS reply with lobby sync in case the guest missed an earlier lobby packet
            this.broadcastLobby(false);
            for (const [aid, url] of this.avatars.entries()) {
              this.broadcastAvatar(aid, url);
            }
            this.updateStatusDisplay();
            break;
          }
          if (this.members.length < this.maxPlayers) {
            this.members.push({
              id: pid,
              name: incomingName,
              isHost: false,
              isBot: false,
              color: PLAYER_PALETTES[this.members.length % PLAYER_PALETTES.length].color,
              slotIndex: this.members.length,
              connected: true,
              avatarUrl: this.avatars.get(pid),
            });
            this.reassignSlots();
          }
          this.connected = true;
          this.broadcastLobby(false);
          for (const [aid, url] of this.avatars.entries()) {
            this.broadcastAvatar(aid, url);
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
        // Presence timestamp already updated in receiveEnvelope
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
        this.callbacks.onSnapshot(data as NetworkSnapshot);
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
    }
  }
}
