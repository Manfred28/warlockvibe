import { joinRoom, type MessageAction, type Room, type JsonValue } from 'trystero';
import { BOT_NAMES, MAX_PLAYERS, PLAYER_PALETTES } from './constants';
import { GameMode, LobbyMember, NetworkSnapshot, PlayerInput, UpgradeKey } from './types';

export interface LobbySyncPayload {
  members: LobbyMember[];
  gameMode: GameMode;
  targetKills: number;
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
  onStatusChange: (status: string) => void;
}

interface LocalEnvelope {
  channel: string;
  senderId: string;
  data: unknown;
}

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
  public targetKills = 10;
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

  private peerIdMap = new Map<string, string>(); // trystero peerId -> player localId
  private announceInterval: number | null = null;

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
    targetKills: number;
  }): void {
    this.disconnect();

    this.isHost = options.mode === 'create';
    this.lobbyName = options.lobbyName.trim();
    this.gameMode = options.gameMode;
    this.targetKills = options.targetKills;
    this.hostId = this.isHost ? this.localId : '';

    const cleanName = options.playerName.trim() || (this.isHost ? 'Host Warlock' : 'Guest Warlock');
    const roomId = makeRoomId(this.lobbyName);
    const pwd = options.password.trim() || 'warlock-open';

    this.members = [
      {
        id: this.localId,
        name: cleanName,
        isHost: this.isHost,
        isBot: false,
        color: PLAYER_PALETTES[0].color,
        slotIndex: 0,
        connected: true,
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

      this.room.onPeerJoin(({ peerId }) => {
        this.connected = true;
        if (!this.isHost) {
          this.sendAll('hello', { playerId: this.localId, name: cleanName });
        } else {
          this.broadcastLobby(false);
          // Ask new peer to identify
          this.sendAll('hello', { playerId: this.localId, name: cleanName, fromHost: true });
        }
        void peerId;
      });

      this.room.onPeerLeave(({ peerId }) => {
        const playerId = this.peerIdMap.get(peerId) || peerId;
        this.peerIdMap.delete(peerId);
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
      this.sendAll('hello', { playerId: this.localId, name: cleanName });
      this.announceInterval = window.setInterval(() => {
        if (!this.hostId) {
          this.sendAll('hello', { playerId: this.localId, name: cleanName });
        }
      }, 1200);
    } else {
      this.broadcastLobby(false);
    }
  }

  public addBot(): void {
    if (!this.isHost || this.members.length >= MAX_PLAYERS) return;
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

  public removeBot(botId: string): void {
    if (!this.isHost) return;
    this.members = this.members.filter((m) => m.id !== botId);
    this.reassignSlots();
    this.broadcastLobby(false);
  }

  public setGameMode(gameMode: GameMode): void {
    if (!this.isHost) return;
    this.gameMode = gameMode;
    this.targetKills = gameMode === 'felhound' ? 3 : 10;
    this.broadcastLobby(false);
  }

  public setTargetKills(kills: number): void {
    if (!this.isHost) return;
    this.targetKills = Math.max(1, Math.min(50, kills));
    this.broadcastLobby(false);
  }

  public startMatch(): void {
    if (!this.isHost) return;
    const payload: LobbySyncPayload = {
      members: this.members,
      gameMode: this.gameMode,
      targetKills: this.targetKills,
      hostId: this.localId,
      started: true,
    };
    this.sendAll('start', payload);
    this.callbacks.onMatchStart(payload);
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
    this.connected = false;
    this.hostId = '';
  }

  private reassignSlots(): void {
    this.members = this.members.map((m, idx) => ({
      ...m,
      slotIndex: idx,
      color: PLAYER_PALETTES[idx % PLAYER_PALETTES.length].color,
    }));
  }

  private broadcastLobby(started: boolean): void {
    const payload: LobbySyncPayload = {
      members: this.members,
      gameMode: this.gameMode,
      targetKills: this.targetKills,
      hostId: this.localId,
      started,
    };
    this.sendAll('lobby', payload);
    this.callbacks.onLobbyUpdate(payload);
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
        if (this.isHost && !msg?.fromHost) {
          if (!this.members.some((m) => m.id === pid) && this.members.length < MAX_PLAYERS) {
            this.members.push({
              id: pid,
              name: msg?.name || 'Warlock',
              isHost: false,
              isBot: false,
              color: PLAYER_PALETTES[this.members.length % PLAYER_PALETTES.length].color,
              slotIndex: this.members.length,
              connected: true,
            });
            this.reassignSlots();
          }
          this.connected = true;
          this.callbacks.onStatusChange(`${this.members.filter((m) => !m.isBot).length} player(s) connected`);
          this.broadcastLobby(false);
        } else if (!this.isHost && msg?.fromHost) {
          const selfMember = this.members.find((m) => m.id === this.localId);
          this.sendAll('hello', { playerId: this.localId, name: selfMember?.name || 'Warlock' });
        }
        break;
      }
      case 'lobby': {
        if (this.isHost) return;
        const payload = data as LobbySyncPayload;
        if (!payload?.members) return;
        this.members = payload.members;
        this.gameMode = payload.gameMode ?? 'warlock';
        this.targetKills = payload.targetKills;
        this.hostId = payload.hostId;
        this.connected = true;
        this.callbacks.onStatusChange('Connected to Host');
        this.callbacks.onLobbyUpdate(payload);
        break;
      }
      case 'start': {
        if (this.isHost) return;
        const payload = data as LobbySyncPayload;
        this.members = payload.members;
        this.gameMode = payload.gameMode ?? 'warlock';
        this.targetKills = payload.targetKills;
        this.hostId = payload.hostId;
        this.callbacks.onMatchStart(payload);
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
    }
  }
}
