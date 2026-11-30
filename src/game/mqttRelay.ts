import type { BrokerDiagnostic, MqttDiagnostics } from './diagnostics';

/**
 * Zero-dependency MQTT v3.1.1 over WebSocket (WSS) room relay.
 * Provides instant (<200ms) serverless room discovery and an encrypted automatic
 * transport fallback whenever direct WebRTC DataChannels are blocked by NAT/firewalls.
 */

export const PUBLIC_MQTT_BROKERS = [
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
] as const;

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

function buildConnectPacket(clientId: string): Uint8Array<ArrayBuffer> {
  // Protocol Name "MQTT", Level 4 (3.1.1), CleanSession (0x02), KeepAlive 60s
  const varHeader = new Uint8Array([0, 4, 77, 81, 84, 84, 4, 0x02, 0, 60]);
  const payload = encodeMqttString(clientId);
  const remLen = encodeVarInt(varHeader.length + payload.length);
  const pkt = new Uint8Array(
    new ArrayBuffer(1 + remLen.length + varHeader.length + payload.length)
  );
  pkt[0] = 0x10; // CONNECT
  pkt.set(remLen, 1);
  pkt.set(varHeader, 1 + remLen.length);
  pkt.set(payload, 1 + remLen.length + varHeader.length);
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

function fallbackHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ (c + i), 2246822519);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'));
}

async function sha256Bytes(input: string): Promise<Uint8Array | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(input));
    return new Uint8Array(digest);
  } catch {
    return null;
  }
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
  ws: WebSocket | null;
  subscribed: boolean;
  buffer: Uint8Array;
  pingTimer: number | null;
  reconnectTimer: number | null;
  retryDelayMs: number;
  sawPeerTraffic: boolean;
  connectSentAt: number;
  rttMs: number | null;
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
  private pendingOutbox: Array<{ json: string; redundant: boolean }> = [];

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
    }));
    return {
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

  public async publish(jsonPayload: string, redundant: boolean): Promise<void> {
    if (this.closed) return;
    await this.readyPromise;
    if (this.closed) return;

    if (this.openBrokerCount === 0) {
      if (redundant) {
        if (this.pendingOutbox.length >= 24) this.pendingOutbox.shift();
        this.pendingOutbox.push({ json: jsonPayload, redundant });
      }
      return;
    }

    await this.sendEncrypted(jsonPayload, redundant);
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
    const topicHashBytes = await sha256Bytes(`warlock-caldera:topic:v2:${this.roomId}`);
    const topicHash = topicHashBytes
      ? bytesToHex(topicHashBytes).slice(0, 24)
      : fallbackHashHex(`warlock-caldera:topic:v2:${this.roomId}`);
    this.topic = `wc-caldera/v2/${topicHash}`;

    const keySeed = `warlock-caldera:key:v2:${this.roomId}:${this.password}`;
    this.keyTag = fallbackHashHex(keySeed);
    const keyHashBytes = await sha256Bytes(keySeed);
    if (keyHashBytes && typeof crypto !== 'undefined' && crypto.subtle) {
      try {
        // Copy into a standalone ArrayBuffer so TypeScript/WebCrypto BufferSource matches strictly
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

    this.slots = PUBLIC_MQTT_BROKERS.map((url) => ({
      url,
      ws: null,
      subscribed: false,
      buffer: new Uint8Array(0),
      pingTimer: null,
      reconnectTimer: null,
      retryDelayMs: 2000,
      sawPeerTraffic: false,
      connectSentAt: 0,
      rttMs: null,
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
    } catch {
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
        ws.send(buildConnectPacket(cid));
      } catch {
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
            if (slot.connectSentAt > 0) {
              slot.rttMs = Math.round(performance.now() - slot.connectSentAt);
            }
            try {
              ws.send(buildSubscribePacket(1, this.topic));
            } catch {
              this.scheduleReconnect(slot);
            }
          } else {
            this.scheduleReconnect(slot);
          }
        } else if (pkt.type === 'SUBACK') {
          slot.subscribed = true;
          slot.retryDelayMs = 2000;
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
      // onclose handles reconnect cleanly
    };

    ws.onclose = () => {
      if (slot.ws !== ws) return;
      slot.ws = null;
      slot.subscribed = false;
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
    slot.retryDelayMs = Math.min(slot.retryDelayMs * 1.8, 20000);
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
      void this.sendEncrypted(item.json, item.redundant);
    }
  }

  private pickTargetSlots(redundant: boolean): BrokerSlot[] {
    const active = this.slots.filter(
      (s) => s.subscribed && s.ws && s.ws.readyState === WebSocket.OPEN
    );
    if (active.length === 0) return [];
    if (redundant) return active;

    // Pick the lowest-latency broker where we have observed peer traffic; otherwise fastest active
    const byRtt = (a: BrokerSlot, b: BrokerSlot) =>
      (a.rttMs ?? 9999) - (b.rttMs ?? 9999);
    const observed = active.filter((s) => s.sawPeerTraffic).sort(byRtt);
    if (observed.length > 0) return [observed[0]];
    return [...active].sort(byRtt).slice(0, 1);
  }

  private async sendEncrypted(jsonPayload: string, redundant: boolean): Promise<void> {
    const targets = this.pickTargetSlots(redundant);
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
        slot.sawPeerTraffic = true;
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
      slot.sawPeerTraffic = true;
      this.rxPackets++;
      this.rxBytes += raw.length;
      this.onMessage(frame.p, frame.s, frame.p.length);
    }
  }
}
