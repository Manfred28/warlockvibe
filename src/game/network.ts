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
}

interface LocalEnvelope {
  channel: string;
  senderId: string;
  data: unknown;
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
 * Zero-backend P2P multiplayer manager for static hosting (GitHub Pages).
 * Runs WebRTC DataChannels via Trystero (Nostr relays + Google STUN + AES-GCM room password)
 * alongside a same-origin BroadcastChannel bridge so multi-tab local testing connects instantly.
 */
export class P2PNetworkManager {
  public localId: string;
  public isHost = false;
  public lobbyName = '';
  public members: LobbyMember[] = [];
  public gameMode: GameMode = 'warlock';
  public maxPlayers: PlayerCountOption = 4;
  public targetKills = 10;
  public matchOptions: MatchOptions = createDefaultMatchOptions();
  public hostId = '';
  public connected = false;

  private room: Room | null = null;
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

  private peerIdMap = new Map<string, string>(); // trystero peerId -> player localId
  private announceInterval: number | null = null;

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
    this.gameMode = options.gameMode;
    this.maxPlayers = options.maxPlayers ?? 4;
    this.targetKills = options.targetKills;
    this.matchOptions = normalizeMatchOptions(options.matchOptions);
    this.hostId = this.isHost ? this.localId : '';
    this.localAvatarUrl =
      options.avatarUrl && isValidAvatarDataUrl(options.avatarUrl) ? options.avatarUrl : null;
    this.avatars.clear();
    this.avatarBuffers.clear();
    if (this.localAvatarUrl) {
      this.avatars.set(this.localId, this.localAvatarUrl);
    }

    const cleanName = options.playerName.trim().slice(0, 16) || (this.isHost ? 'Host Warlock' : 'Guest Warlock');
    this.localPlayerName = cleanName;
    const roomId = makeRoomId(this.lobbyName);
    const pwd = options.password.trim() || 'warlock-open';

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
      this.isHost ? 'Lobby open · Waiting for peers via WebRTC' : 'Searching for lobby via WebRTC...'
    );

    // 1. Same-origin BroadcastChannel bridge (instant zero-latency local multi-tab P2P!)
    if (typeof BroadcastChannel !== 'undefined') {
      const bcKey = `warlock-caldera:${roomId}:${simpleHash(pwd)}`;
      this.bc = new BroadcastChannel(bcKey);
      this.bc.onmessage = (ev: MessageEvent<LocalEnvelope>) => {
        const msg = ev.data;
        if (!msg || msg.senderId === this.localId) return;
        this.handleIncoming(msg.channel, msg.data, msg.senderId);
      };
    }

    // 2. Real Internet WebRTC via Trystero (zero backend, Google STUN, encrypted room password)
    try {
      this.room = joinRoom(
        {
          appId: 'warlock-caldera-p2p-v1',
          password: pwd,
          maxUsers: MAX_PLAYERS,
          rtcConfig: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' },
            ],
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

      this.actHello.onMessage((data, ctx) => {
        const payload = data as { playerId?: string; name?: string };
        if (payload?.playerId) {
          this.peerIdMap.set(ctx.peerId, payload.playerId);
        }
        this.handleIncoming('hello', data, payload?.playerId || ctx.peerId);
      });
      this.actLobby.onMessage((data, ctx) => this.handleIncoming('lobby', data, ctx.peerId));
      this.actStart.onMessage((data, ctx) => this.handleIncoming('start', data, ctx.peerId));
      this.actInput.onMessage((data, ctx) => {
        const mappedId = this.peerIdMap.get(ctx.peerId) || ctx.peerId;
        this.handleIncoming('input', data, mappedId);
      });
      this.actSnap.onMessage((data, ctx) => this.handleIncoming('snap', data, ctx.peerId));
      this.actBuy.onMessage((data, ctx) => {
        const mappedId = this.peerIdMap.get(ctx.peerId) || ctx.peerId;
        this.handleIncoming('buy', data, mappedId);
      });
      this.actReady.onMessage((data, ctx) => {
        const mappedId = this.peerIdMap.get(ctx.peerId) || ctx.peerId;
        this.handleIncoming('ready', data, mappedId);
      });
      this.actSkill.onMessage((data, ctx) => {
        const mappedId = this.peerIdMap.get(ctx.peerId) || ctx.peerId;
        this.handleIncoming('skill', data, mappedId);
      });
      this.actAvatar.onMessage((data, ctx) => {
        const mappedId = this.peerIdMap.get(ctx.peerId) || ctx.peerId;
        this.handleIncoming('avatar', data, mappedId);
      });

      this.room.onPeerJoin(({ peerId }) => {
        this.connected = true;
        if (!this.isHost) {
          this.sendAll('hello', { playerId: this.localId, name: this.localPlayerName });
          if (this.localAvatarUrl) {
            this.broadcastAvatar(this.localId, this.localAvatarUrl);
          }
        } else {
          this.broadcastLobby(false);
          this.sendAll('hello', { playerId: this.localId, name: this.localPlayerName, fromHost: true });
          // Sync all known custom avatars to newly connected peers
          for (const [pid, url] of this.avatars.entries()) {
            this.broadcastAvatar(pid, url);
          }
        }
        void peerId;
      });

      this.room.onPeerLeave(({ peerId }) => {
        const playerId = this.peerIdMap.get(peerId) || peerId;
        this.peerIdMap.delete(peerId);
        this.avatars.delete(playerId);
        this.avatarBuffers.delete(playerId);
        if (this.isHost) {
          this.members = this.members.filter((m) => m.id !== playerId);
          this.reassignSlots();
          this.broadcastLobby(false);
        }
      });

      this.room.onError((err) => {
        if (err.code === 'decrypt-failed') {
          this.callbacks.onStatusChange('Password mismatch detected with a peer');
        }
      });
    } catch {
      this.callbacks.onStatusChange('Local P2P mode active');
    }

    // Periodic hello pulse for guest until host responds
    if (!this.isHost) {
      this.sendAll('hello', { playerId: this.localId, name: this.localPlayerName });
      if (this.localAvatarUrl) {
        this.broadcastAvatar(this.localId, this.localAvatarUrl);
      }
      this.announceInterval = window.setInterval(() => {
        if (!this.hostId) {
          this.sendAll('hello', { playerId: this.localId, name: this.localPlayerName });
          if (this.localAvatarUrl) {
            this.broadcastAvatar(this.localId, this.localAvatarUrl);
          }
        }
      }, 1200);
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
      this.sendAll('hello', { playerId: this.localId, name: clean });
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
    // Trim excess trailing bots if shrinking lobby capacity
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
    // Re-sync all avatars right before match start so nobody misses a peer's custom model
    for (const [pid, url] of this.avatars.entries()) {
      this.broadcastAvatar(pid, url);
    }
    const wirePayload = this.buildWireLobbyPayload(true);
    this.sendAll('start', wirePayload);
    this.callbacks.onMatchStart(this.buildLobbyPayload(true));
  }

  public sendInput(input: PlayerInput): void {
    if (this.isHost) return;
    this.sendAll('input', {
      playerId: this.localId,
      moveX: Math.round(input.moveX * 100) / 100,
      moveY: Math.round(input.moveY * 100) / 100,
      aimX: Math.round(input.aimX),
      aimY: Math.round(input.aimY),
      fire: input.fire,
      dash: input.dash,
      shield: input.shield,
      skill: input.skill,
    });
  }

  public sendSnapshot(snap: NetworkSnapshot): void {
    if (!this.isHost) return;
    this.sendAll('snap', snap);
  }

  public sendShopBuy(key: UpgradeKey): void {
    if (this.isHost) return;
    this.sendAll('buy', { playerId: this.localId, key });
  }

  public sendShopReady(ready: boolean): void {
    if (this.isHost) return;
    this.sendAll('ready', { playerId: this.localId, ready });
  }

  public sendSkillSelect(skill: SkillKey): void {
    if (this.isHost) return;
    this.sendAll('skill', { playerId: this.localId, skill });
  }

  public disconnect(): void {
    if (this.announceInterval !== null) {
      window.clearInterval(this.announceInterval);
      this.announceInterval = null;
    }
    if (this.room) {
      this.room.leave().catch(() => {});
      this.room = null;
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    this.peerIdMap.clear();
    this.avatarBuffers.clear();
    this.connected = false;
    this.hostId = '';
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
      started,
    };
  }

  private broadcastLobby(started: boolean): void {
    this.sendAll('lobby', this.buildWireLobbyPayload(started));
    this.callbacks.onLobbyUpdate(this.buildLobbyPayload(started));
  }

  private broadcastAvatar(playerId: string, avatarUrl: string | null): void {
    if (!avatarUrl) {
      this.sendAll('avatar', { playerId, clear: true } satisfies AvatarChunkMsg);
      return;
    }
    const txId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const total = Math.max(1, Math.ceil(avatarUrl.length / AVATAR_CHUNK_SIZE));
    for (let idx = 0; idx < total; idx++) {
      const chunk = avatarUrl.slice(idx * AVATAR_CHUNK_SIZE, (idx + 1) * AVATAR_CHUNK_SIZE);
      this.sendAll('avatar', {
        playerId,
        txId,
        idx,
        total,
        chunk,
      } satisfies AvatarChunkMsg);
    }
  }

  private sendAll(channel: string, data: unknown): void {
    if (this.bc) {
      try {
        this.bc.postMessage({ channel, senderId: this.localId, data } satisfies LocalEnvelope);
      } catch {
        // Ignore closed channel
      }
    }

    const actionMap: Record<string, MessageAction<JsonValue> | null> = {
      hello: this.actHello,
      lobby: this.actLobby,
      start: this.actStart,
      input: this.actInput,
      snap: this.actSnap,
      buy: this.actBuy,
      ready: this.actReady,
      skill: this.actSkill,
      avatar: this.actAvatar,
    };
    const action = actionMap[channel];
    if (action) {
      action.send(data as JsonValue).catch(() => {});
    }
  }

  private handleIncoming(channel: string, data: unknown, senderId: string): void {
    switch (channel) {
      case 'hello': {
        const msg = data as { playerId?: string; name?: string; fromHost?: boolean };
        const pid = msg?.playerId || senderId;
        const incomingName = msg?.name?.replace(/\s+/g, ' ').trim().slice(0, 16) || 'Warlock';
        if (this.isHost && !msg?.fromHost) {
          const existing = this.members.find((m) => m.id === pid);
          if (existing) {
            if (existing.name !== incomingName) {
              existing.name = incomingName;
              this.broadcastLobby(false);
            }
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
          this.callbacks.onStatusChange(`${this.members.filter((m) => !m.isBot).length} player(s) connected`);
          this.broadcastLobby(false);
          for (const [aid, url] of this.avatars.entries()) {
            this.broadcastAvatar(aid, url);
          }
        } else if (!this.isHost && msg?.fromHost) {
          this.sendAll('hello', { playerId: this.localId, name: this.localPlayerName });
          if (this.localAvatarUrl) {
            this.broadcastAvatar(this.localId, this.localAvatarUrl);
          }
        }
        break;
      }
      case 'lobby': {
        if (this.isHost) return;
        const payload = data as LobbySyncPayload;
        if (!payload?.members) return;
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
        this.callbacks.onStatusChange('Connected to Host');
        this.callbacks.onLobbyUpdate(this.buildLobbyPayload(false));
        break;
      }
      case 'start': {
        if (this.isHost) return;
        const payload = data as LobbySyncPayload;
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
            // Host relays newly received guest avatars to all other guests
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
