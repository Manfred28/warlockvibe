import type { BrokerDiagnostic, MqttDiagnostics } from './diagnostics';

/**
 * Zero-dependency MQTT v3.1.1 over WebSocket (WSS) room relay.
 * Provides instant (<200ms) serverless room discovery and an encrypted automatic
 * transport fallback whenever direct WebRTC DataChannels are blocked by NAT/firewalls.
 * Includes a standard port-443 WSS broker (public.cloud.shiftr.io) so networks that
 * block non-443 ports still connect seamlessly.
 */

export interface MqttBrokerConfig {
  url: string;
  username?: string;
  password?: string;
}

export const PUBLIC_MQTT_BROKERS: readonly MqttBrokerConfig[] = [
  { url: 'wss://public.cloud.shiftr.io', username: 'public', password: 'public' },
  { url: 'wss://test.mosquitto.org:8081/mqtt' },
  { url: 'wss://broker.emqx.io:8084/mqtt' },
];

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function encodeVarInt(len: number): number[] {
  const out: number[] = [];
  let rem = len;
  do {
    let byte = rem % 128;
    rem = Math.floor(rem / 128);
    if (rem > 0) byte |= 0x80;
    out.push(byte);
  } while (rem > 0);
  return out;
}

function encodeMqttString(str: string): Uint8Array<ArrayBuffer> {
  const utf8 = textEncoder.encode(str);
  const out = new Uint8Array(new ArrayBuffer(2 + utf8.length));
  out[0] = (utf8.length >> 8) & 0xff;
  out[1] = utf8.length & 0xff;
  out.set(utf8, 2);
  return out;
}

function buildConnectPacket(
  clientId: string,
  username?: string,
  password?: string
): Uint8Array<ArrayBuffer> {
  // Protocol Name "MQTT", Level 4 (3.1.1), CleanSession (0x02) + optional User (0x80) / Pass (0x40), KeepAlive 60s
  const flags = 0x02 | (username ? 0x80 : 0) | (password ? 0x40 : 0);
  const varHeader = new Uint8Array([0, 4, 77, 81, 84, 84, 4, flags, 0, 60]);
  const parts: Uint8Array<ArrayBuffer>[] = [encodeMqttString(clientId)];
  if (username) parts.push(encodeMqttString(username));
  if (password) parts.push(encodeMqttString(password));

  let payloadLen = 0;
  for (const part of parts) payloadLen += part.length;

  const remLen = encodeVarInt(varHeader.length + payloadLen);
  const pkt = new Uint8Array(new ArrayBuffer(1 + remLen.length + varHeader.length + payloadLen));
  let pos = 0;
  pkt[pos++] = 0x10; // CONNECT
  pkt.set(remLen, pos);
  pos += remLen.length;
  pkt.set(varHeader, pos);
  pos += varHeader.length;
  for (const part of parts) {
    pkt.set(part, pos);
    pos += part.length;
  }
  return pkt;
}

function buildSubscribePacket(packetId: number, topic: string): Uint8Array<ArrayBuffer> {
  const topicBytes = encodeMqttString(topic);
  const bodyLen = 2 + topicBytes.length + 1;
  const remLen = encodeVarInt(bodyLen);
  const pkt = new Uint8Array(new ArrayBuffer(1 + remLen.length + bodyLen));
  let pos = 0;
  pkt[pos++] = 0x82; // SUBSCRIBE (QoS 1 required)
  pkt.set(remLen, pos);
  pos += remLen.length;
  pkt[pos++] = (packetId >> 8) & 0xff;
  pkt[pos++] = packetId & 0xff;
  pkt.set(topicBytes, pos);
  pos += topicBytes.length;
  pkt[pos] = 0x00; // Requested QoS 0
  return pkt;
}

function buildPublishPacket(topic: string, payloadUtf8: Uint8Array): Uint8Array<ArrayBuffer> {
  const topicBytes = encodeMqttString(topic);
  const bodyLen = topicBytes.length + payloadUtf8.length;
  const remLen = encodeVarInt(bodyLen);
  const pkt = new Uint8Array(new ArrayBuffer(1 + remLen.length + bodyLen));
  let pos = 0;
  pkt[pos++] = 0x30; // PUBLISH QoS 0
  pkt.set(remLen, pos);
  pos += remLen.length;
  pkt.set(topicBytes, pos);
  pos += topicBytes.length;
  pkt.set(payloadUtf8, pos);
  return pkt;
}

const PKT_PINGREQ = new Uint8Array([0xc0, 0x00]);
const PKT_DISCONNECT = new Uint8Array([0xe0, 0x00]);

type ParsedMqttPacket =
  | { type: 'CONNACK'; returnCode: number }
  | { type: 'SUBACK' }
  | { type: 'PINGRESP' }
  | { type: 'PUBLISH'; topic: string; payload: string };

function parseMqttBuffer(buf: Uint8Array): { packets: ParsedMqttPacket[]; rest: Uint8Array } {
  const packets: ParsedMqttPacket[] = [];
  let offset = 0;

  while (offset < buf.length) {
    const header = buf[offset];
    const pktType = header >> 4;
    let multiplier = 1;
    let remLen = 0;
    let pos = offset + 1;
    let encodedByte = 0;
    let incomplete = false;

    do {
      if (pos >= buf.length) {
        incomplete = true;
        break;
      }
      encodedByte = buf[pos++];
      remLen += (encodedByte & 0x7f) * multiplier;
      multiplier *= 128;
      if (multiplier > 128 * 128 * 128 * 128) {
        // Malformed stream; drop buffer
        return { packets, rest: new Uint8Array(0) };
      }
    } while ((encodedByte & 0x80) !== 0);

    if (incomplete || pos + remLen > buf.length) {
      return { packets, rest: buf.slice(offset) };
    }

    const body = buf.subarray(pos, pos + remLen);
    if (pktType === 2 && body.length >= 2) {
      packets.push({ type: 'CONNACK', returnCode: body[1] });
    } else if (pktType === 9) {
      packets.push({ type: 'SUBACK' });
    } else if (pktType === 13) {
      packets.push({ type: 'PINGRESP' });
    } else if (pktType === 3 && body.length >= 2) {
      const topicLen = (body[0] << 8) | body[1];
      const qos = (header >> 1) & 0x03;
      const payloadStart = 2 + topicLen + (qos > 0 ? 2 : 0);
      if (payloadStart <= body.length) {
        const topic = textDecoder.decode(body.subarray(2, 2 + topicLen));
        const payload = textDecoder.decode(body.subarray(payloadStart));
        packets.push({ type: 'PUBLISH', topic, payload });
      }
    }

    offset = pos + remLen;
  }

  return { packets, rest: new Uint8Array(0) };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

// Deterministic pure-JS SHA-256 so MQTT room topics match identically across HTTPS, HTTP, and restricted contexts
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Sync(input: string): Uint8Array {
  const msg = textEncoder.encode(input);
  const bitLen = msg.length * 8;
  const paddedLen = Math.ceil((msg.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg, 0);
  padded[msg.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false); outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false); outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false); outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false); outView.setUint32(28, h7, false);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

interface WireFrame {
  e?: 1;
  rt?: 1;
  s: string;
  iv?: string;
  ct?: string;
  p?: string;
  kh?: string;
}

interface BrokerSlot {
  url: string;
  username?: string;
  password?: string;
  ws: WebSocket | null;
  subscribed: boolean;
  buffer: Uint8Array;
  pingTimer: number | null;
  reconnectTimer: number | null;
  retryDelayMs: number;
  sawPeerTraffic: boolean;
  peersSeen: Map<string, number>;
  connectSentAt: number;
  rttMs: number | null;
  lastError: string | null;
}

export interface MqttRelayOptions {
  roomId: string;
  password: string;
  senderId: string;
  onMessage: (rawJson: string, senderId: string, byteLength: number) => void;
  onReadyChange?: (openBrokerCount: number) => void;
  onDecryptError?: () => void;
  /** Return true when realtime frames from this sender can be skipped because a Direct P2P link exists */
  shouldDropRealtimeFrom?: (senderId: string) => boolean;
}

const REALTIME_BACKPRESSURE_LIMIT_BYTES = 24_000;
const PEER_BROKER_FRESH_MS = 25_000;

export class MqttRoomRelay {
  private readonly roomId: string;
  private readonly password: string;
  private readonly senderId: string;
  private readonly onMessage: (rawJson: string, senderId: string, byteLength: number) => void;
  private readonly onReadyChange?: (openBrokerCount: number) => void;
  private readonly onDecryptError?: () => void;
  private readonly shouldDropRealtimeFrom?: (senderId: string) => boolean;

  private topic = '';
  private aesKey: CryptoKey | null = null;
  private keyTag = '';
  private closed = false;
  private readyPromise: Promise<void>;
  private slots: BrokerSlot[] = [];
  private lastReadyCount = -1;
  private pendingOutbox: Array<{ json: string; redundant: boolean; targetPeerIds?: string[] }> = [];

  private txPackets = 0;
  private rxPackets = 0;
  private txBytes = 0;
  private rxBytes = 0;
  private droppedBackpressure = 0;
  private droppedDirectDupes = 0;
  private decryptErrors = 0;

  constructor(options: MqttRelayOptions) {
    this.roomId = options.roomId;
    this.password = options.password;
    this.senderId = options.senderId;
    this.onMessage = options.onMessage;
    this.onReadyChange = options.onReadyChange;
    this.onDecryptError = options.onDecryptError;
    this.shouldDropRealtimeFrom = options.shouldDropRealtimeFrom;

    this.readyPromise = this.initCryptoAndConnect();
  }

  public get openBrokerCount(): number {
    let count = 0;
    for (const s of this.slots) {
      if (s.subscribed && s.ws && s.ws.readyState === WebSocket.OPEN) count++;
    }
    return count;
  }

  public get totalBrokerCount(): number {
    return this.slots.length || PUBLIC_MQTT_BROKERS.length;
  }

  public get topicName(): string {
    return this.topic;
  }

  public getDiagnostics(): MqttDiagnostics {
    const selected = this.pickTargetSlots(false)[0] ?? null;
    const brokers: BrokerDiagnostic[] = this.slots.map((s) => ({
      url: s.url,
      connected: Boolean(s.ws && s.ws.readyState === WebSocket.OPEN),
      subscribed: s.subscribed,
      rttMs: s.rttMs,
      bufferedAmount: s.ws ? s.ws.bufferedAmount : 0,
      sawPeerTraffic: s.sawPeerTraffic,
      isSelected: selected === s,
      lastError: s.lastError,
    }));
    return {
      topic: this.topic,
      openBrokers: this.openBrokerCount,
      selectedBroker: selected?.url ?? null,
      brokers,
      txPackets: this.txPackets,
      rxPackets: this.rxPackets,
      txBytes: this.txBytes,
      rxBytes: this.rxBytes,
      droppedBackpressure: this.droppedBackpressure,
      droppedDirectDupes: this.droppedDirectDupes,
      decryptErrors: this.decryptErrors,
    };
  }

  public async publish(
    jsonPayload: string,
    redundant: boolean,
    targetPeerIds?: string[]
  ): Promise<void> {
    if (this.closed) return;
    await this.readyPromise;
    if (this.closed) return;

    if (this.openBrokerCount === 0) {
      if (redundant) {
        if (this.pendingOutbox.length >= 24) this.pendingOutbox.shift();
        this.pendingOutbox.push({ json: jsonPayload, redundant, targetPeerIds });
      }
      return;
    }

    await this.sendEncrypted(jsonPayload, redundant, targetPeerIds);
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    this.pendingOutbox.length = 0;
    for (const slot of this.slots) {
      this.teardownSlot(slot, true);
    }
    this.slots = [];
  }

  private async initCryptoAndConnect(): Promise<void> {
    // Pure-JS SHA-256 guarantees identical topics across HTTPS, HTTP, and strict privacy browsers
    const topicHash = bytesToHex(sha256Sync(`warlock-caldera:topic:v2:${this.roomId}`)).slice(0, 24);
    this.topic = `wc-caldera/v2/${topicHash}`;

    const keySeed = `warlock-caldera:key:v2:${this.roomId}:${this.password}`;
    const keyHashBytes = sha256Sync(keySeed);
    this.keyTag = bytesToHex(keyHashBytes).slice(0, 16);

    if (typeof crypto !== 'undefined' && crypto.subtle) {
      try {
        const rawKey = new Uint8Array(keyHashBytes.byteLength);
        rawKey.set(keyHashBytes);
        this.aesKey = await crypto.subtle.importKey(
          'raw',
          rawKey.buffer,
          { name: 'AES-GCM' },
          false,
          ['encrypt', 'decrypt']
        );
      } catch {
        this.aesKey = null;
      }
    }

    if (this.closed) return;

    this.slots = PUBLIC_MQTT_BROKERS.map((cfg) => ({
      url: cfg.url,
      username: cfg.username,
      password: cfg.password,
      ws: null,
      subscribed: false,
      buffer: new Uint8Array(0),
      pingTimer: null,
      reconnectTimer: null,
      retryDelayMs: 1800,
      sawPeerTraffic: false,
      peersSeen: new Map<string, number>(),
      connectSentAt: 0,
      rttMs: null,
      lastError: null,
    }));

    for (const slot of this.slots) {
      this.connectSlot(slot);
    }
  }

  private notifyReadyCount(): void {
    const count = this.openBrokerCount;
    if (count !== this.lastReadyCount) {
      this.lastReadyCount = count;
      this.onReadyChange?.(count);
    }
  }

  private connectSlot(slot: BrokerSlot): void {
    if (this.closed) return;
    this.teardownSlot(slot, false);

    let ws: WebSocket;
    try {
      ws = new WebSocket(slot.url, 'mqtt');
    } catch (err) {
      slot.lastError = `init:${String(err).slice(0, 32)}`;
      this.scheduleReconnect(slot);
      return;
    }

    ws.binaryType = 'arraybuffer';
    slot.ws = ws;
    slot.subscribed = false;
    slot.buffer = new Uint8Array(0);

    ws.onopen = () => {
      if (this.closed || slot.ws !== ws) return;
      const cid = `wc${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
      slot.connectSentAt = performance.now();
      try {
        ws.send(buildConnectPacket(cid, slot.username, slot.password));
      } catch {
        slot.lastError = 'connect-send-failed';
        this.scheduleReconnect(slot);
      }
    };

    ws.onmessage = (ev: MessageEvent) => {
      if (this.closed || slot.ws !== ws) return;
      if (!(ev.data instanceof ArrayBuffer)) return;
      const chunk = new Uint8Array(ev.data);
      const merged = new Uint8Array(slot.buffer.length + chunk.length);
      merged.set(slot.buffer, 0);
      merged.set(chunk, slot.buffer.length);
      const { packets, rest } = parseMqttBuffer(merged);
      slot.buffer = rest;

      for (const pkt of packets) {
        if (pkt.type === 'CONNACK') {
          if (pkt.returnCode === 0) {
            slot.lastError = null;
            if (slot.connectSentAt > 0) {
              slot.rttMs = Math.round(performance.now() - slot.connectSentAt);
            }
            try {
              ws.send(buildSubscribePacket(1, this.topic));
            } catch {
              slot.lastError = 'sub-send-failed';
              this.scheduleReconnect(slot);
            }
          } else {
            slot.lastError = `connack-${pkt.returnCode}`;
            this.scheduleReconnect(slot);
          }
        } else if (pkt.type === 'SUBACK') {
          slot.subscribed = true;
          slot.retryDelayMs = 1800;
          slot.lastError = null;
          if (slot.pingTimer === null) {
            slot.pingTimer = globalThis.setInterval(() => {
              if (slot.ws && slot.ws.readyState === WebSocket.OPEN) {
                slot.connectSentAt = performance.now();
                try {
                  slot.ws.send(PKT_PINGREQ);
                } catch {
                  // Ignore send error; onclose will reconnect
                }
              }
            }, 25000) as unknown as number;
          }
          this.notifyReadyCount();
          this.flushOutbox();
        } else if (pkt.type === 'PINGRESP') {
          if (slot.connectSentAt > 0) {
            slot.rttMs = Math.round(performance.now() - slot.connectSentAt);
          }
        } else if (pkt.type === 'PUBLISH') {
          void this.handleIncomingFrame(slot, pkt.payload);
        }
      }
    };

    ws.onerror = () => {
      slot.lastError = slot.lastError ?? 'ws-error';
    };

    ws.onclose = (ev: CloseEvent) => {
      if (slot.ws !== ws) return;
      slot.ws = null;
      slot.subscribed = false;
      if (!this.closed && ev.code !== 1000) {
        slot.lastError = `closed-${ev.code}`;
      }
      if (slot.pingTimer !== null) {
        globalThis.clearInterval(slot.pingTimer);
        slot.pingTimer = null;
      }
      this.notifyReadyCount();
      if (!this.closed) {
        this.scheduleReconnect(slot);
      }
    };
  }

  private scheduleReconnect(slot: BrokerSlot): void {
    if (this.closed || slot.reconnectTimer !== null) return;
    const delay = slot.retryDelayMs;
    slot.retryDelayMs = Math.min(slot.retryDelayMs * 1.7, 15000);
    slot.reconnectTimer = globalThis.setTimeout(() => {
      slot.reconnectTimer = null;
      if (!this.closed) this.connectSlot(slot);
    }, delay) as unknown as number;
  }

  private teardownSlot(slot: BrokerSlot, sendDisconnect: boolean): void {
    if (slot.pingTimer !== null) {
      globalThis.clearInterval(slot.pingTimer);
      slot.pingTimer = null;
    }
    if (slot.reconnectTimer !== null) {
      globalThis.clearTimeout(slot.reconnectTimer);
      slot.reconnectTimer = null;
    }
    if (slot.ws) {
      const ws = slot.ws;
      slot.ws = null;
      slot.subscribed = false;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        if (sendDisconnect && ws.readyState === WebSocket.OPEN) {
          ws.send(PKT_DISCONNECT);
        }
        ws.close();
      } catch {
        // Ignore close errors
      }
    }
  }

  private flushOutbox(): void {
    if (this.pendingOutbox.length === 0 || this.openBrokerCount === 0) return;
    const batch = this.pendingOutbox.splice(0);
    for (const item of batch) {
      void this.sendEncrypted(item.json, item.redundant, item.targetPeerIds);
    }
  }

  private pickTargetSlots(redundant: boolean, targetPeerIds?: string[]): BrokerSlot[] {
    const active = this.slots.filter(
      (s) => s.subscribed && s.ws && s.ws.readyState === WebSocket.OPEN
    );
    if (active.length === 0) return [];
    if (redundant) return active;

    const byRtt = (a: BrokerSlot, b: BrokerSlot) => (a.rttMs ?? 9999) - (b.rttMs ?? 9999);
    const sortedActive = [...active].sort(byRtt);
    const now = Date.now();

    // Per-peer broker coverage: guarantee every relay-only peer receives realtime frames
    // on a broker we actually observed them on (prevents single-broker split-brain when
    // one player can only reach port-443 shiftr.io while another is on mosquitto:8081).
    if (targetPeerIds && targetPeerIds.length > 0) {
      const chosen = new Set<BrokerSlot>();
      let hasUnknownPeer = false;
      for (const peerId of targetPeerIds) {
        const peerSlots = sortedActive.filter((s) => {
          const seenAt = s.peersSeen.get(peerId);
          return seenAt !== undefined && now - seenAt < PEER_BROKER_FRESH_MS;
        });
        if (peerSlots.length > 0) {
          chosen.add(peerSlots[0]);
        } else {
          hasUnknownPeer = true;
        }
      }
      if (hasUnknownPeer || chosen.size === 0) {
        for (const s of sortedActive.slice(0, 2)) {
          chosen.add(s);
        }
      }
      return [...chosen];
    }

    const observed = sortedActive.filter((s) => s.sawPeerTraffic);
    if (observed.length > 0) return [observed[0]];
    return sortedActive.slice(0, 2);
  }

  private async sendEncrypted(
    jsonPayload: string,
    redundant: boolean,
    targetPeerIds?: string[]
  ): Promise<void> {
    const targets = this.pickTargetSlots(redundant, targetPeerIds);
    if (targets.length === 0) return;

    // Drop stale realtime frames if WebSocket send buffer is congested (prevents TCP bufferbloat lag)
    if (!redundant) {
      const uncongested = targets.filter(
        (s) => s.ws && s.ws.bufferedAmount < REALTIME_BACKPRESSURE_LIMIT_BYTES
      );
      if (uncongested.length === 0) {
        this.droppedBackpressure++;
        return;
      }
    }

    let wireStr: string;
    if (this.aesKey && typeof crypto !== 'undefined' && crypto.subtle) {
      try {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const cipherBuf = await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv },
          this.aesKey,
          textEncoder.encode(jsonPayload)
        );
        const frame: WireFrame = {
          e: 1,
          ...(redundant ? {} : { rt: 1 as const }),
          s: this.senderId,
          iv: bytesToBase64(iv),
          ct: bytesToBase64(new Uint8Array(cipherBuf)),
        };
        wireStr = JSON.stringify(frame);
      } catch {
        return;
      }
    } else {
      const frame: WireFrame = {
        ...(redundant ? {} : { rt: 1 as const }),
        s: this.senderId,
        p: jsonPayload,
        kh: this.keyTag,
      };
      wireStr = JSON.stringify(frame);
    }

    if (this.closed) return;
    const pkt = buildPublishPacket(this.topic, textEncoder.encode(wireStr));
    for (const slot of targets) {
      if (slot.ws && slot.ws.readyState === WebSocket.OPEN) {
        if (!redundant && slot.ws.bufferedAmount >= REALTIME_BACKPRESSURE_LIMIT_BYTES) {
          this.droppedBackpressure++;
          continue;
        }
        try {
          slot.ws.send(pkt);
          this.txPackets++;
          this.txBytes += pkt.byteLength;
        } catch {
          // Ignore transient send errors
        }
      }
    }
  }

  private async handleIncomingFrame(slot: BrokerSlot, raw: string): Promise<void> {
    let frame: WireFrame;
    try {
      frame = JSON.parse(raw) as WireFrame;
    } catch {
      return;
    }
    if (!frame || typeof frame.s !== 'string' || frame.s === this.senderId) {
      return;
    }

    // Record peer observation on this broker before any direct-dupe skip so failover stays warm
    slot.sawPeerTraffic = true;
    slot.peersSeen.set(frame.s, Date.now());

    // Skip expensive AES-GCM decryption on duplicate realtime frames from peers already on Direct P2P!
    if (frame.rt === 1 && this.shouldDropRealtimeFrom?.(frame.s)) {
      this.droppedDirectDupes++;
      return;
    }

    if (frame.e === 1 && typeof frame.iv === 'string' && typeof frame.ct === 'string') {
      if (!this.aesKey || typeof crypto === 'undefined' || !crypto.subtle) return;
      try {
        const ivBytes = base64ToBytes(frame.iv);
        const ctBytes = base64ToBytes(frame.ct);
        const ivCopy = new Uint8Array(ivBytes.byteLength);
        ivCopy.set(ivBytes);
        const ctCopy = new Uint8Array(ctBytes.byteLength);
        ctCopy.set(ctBytes);
        const plainBuf = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: ivCopy },
          this.aesKey,
          ctCopy.buffer
        );
        this.rxPackets++;
        this.rxBytes += raw.length;
        const decoded = textDecoder.decode(plainBuf);
        this.onMessage(decoded, frame.s, decoded.length);
      } catch {
        this.decryptErrors++;
        this.onDecryptError?.();
      }
      return;
    }

    if (typeof frame.p === 'string') {
      if (frame.kh && frame.kh !== this.keyTag) {
        this.decryptErrors++;
        this.onDecryptError?.();
        return;
      }
      this.rxPackets++;
      this.rxBytes += raw.length;
      this.onMessage(frame.p, frame.s, frame.p.length);
    }
  }
}
