export type UpgradeKey =
  | 'fireballSize'
  | 'fireballSpeed'
  | 'fireballCooldown'
  | 'extraLife'
  | 'dashCooldown'
  | 'shieldCooldown';

export type UpgradeLevels = Record<UpgradeKey, number>;

export interface UpgradeDefinition {
  key: UpgradeKey;
  name: string;
  shortLabel: string;
  description: string;
  prices: [number, number, number];
  levelLabels: [string, string, string, string];
}

export type GameMode = 'warlock' | 'felhound';

export type GamePhase =
  | 'TITLE'
  | 'LOBBY'
  | 'PLAYING'
  | 'FELHOUND'
  | 'SHOP'
  | 'MATCH_OVER';

export interface PlayerInput {
  moveX: number; // -1..1
  moveY: number; // -1..1
  aimX: number; // world coordinates
  aimY: number;
  fire: boolean;
  dash: boolean;
  shield: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  accentColor: string;
  isBot: boolean;
  slotIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  livesRemaining: number;
  maxLives: number;
  kills: number;
  roundKills: number;
  gold: number;
  upgrades: UpgradeLevels;
  // Ability cooldowns & states
  fireballCd: number;
  fireballMaxCd: number;
  dashCd: number;
  dashMaxCd: number;
  dashTimer: number;
  dashInvulnTimer: number;
  dashDirX: number;
  dashDirY: number;
  doubleCastTimer: number;
  shieldCd: number;
  shieldMaxCd: number;
  shieldTimer: number;
  shieldMaxDuration: number;
  // Combat feel & attribution
  invulnTimer: number;
  hitFlashTimer: number;
  castRecoilTimer: number;
  lavaExposure: number;
  inLava: boolean;
  lastDamagedBy: string | null;
  lastDamagedTimer: number;
  deathTime: number;
  // Shop readiness
  shopReady: boolean;
  // Visual trail points
  afterimages: Array<{ x: number; y: number; alpha: number }>;
}

export interface Projectile {
  id: number;
  ownerId: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseRadius: number;
  speed: number;
  age: number;
  maxAge: number;
  reflectedCount: number;
  supercharged: boolean; // True when dash-reflected or max-shield reflected
  hasSplash: boolean; // Lv 3 Fireball Size splash explosion
  hasHoming: boolean; // Lv 3 Fireball Speed slight homing
  trail: Array<{ x: number; y: number; r: number }>;
}

export interface FelhoundEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  speed: number;
  baseSpeed: number;
  maxSpeed: number;
  targetPlayerId: string | null;
  chompTimer: number;
  stridePhase: number;
}

export interface HotPotatoBall {
  holderId: string | null;
  lastThrowerId: string | null;
  throwGraceTimer: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  speed: number;
  trail: Array<{ x: number; y: number }>;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity?: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  alpha: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface KillFeedItem {
  id: number;
  text: string;
  color: string;
  timestamp: number;
}

export interface LobbyMember {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  color: string;
  slotIndex: number;
  connected: boolean;
}

export interface RoundSummary {
  roundNumber: number;
  winnerId: string | null;
  winnerName: string | null;
  wasDraw: boolean;
  wasFelhoundTiebreaker: boolean;
  goldAwarded: Record<string, { base: number; kills: number; bonus: number }>;
  reason: string;
}

export interface MatchConfig {
  targetKills: number;
  hostInputDelayFrames: number;
}

export type SoundCue =
  | 'fireball'
  | 'hit'
  | 'clash'
  | 'shield'
  | 'reflect'
  | 'superReflect'
  | 'dash'
  | 'lavaTick'
  | 'death'
  | 'revive'
  | 'orb'
  | 'goldenOrb'
  | 'bump'
  | 'buy'
  | 'roundWin'
  | 'felhoundStart';

export interface NetworkSnapshot {
  tick: number;
  gameMode: GameMode;
  phase: GamePhase;
  roundNumber: number;
  targetKills: number;
  arenaRadius: number;
  arenaMaxRadius: number;
  roundTimer: number;
  felhoundElapsed: number;
  shopTimer: number;
  countdownTimer: number;
  bannerText: string;
  bannerSubtext: string;
  roundSummary: RoundSummary | null;
  matchWinnerId: string | null;
  players: Array<{
    id: string;
    name: string;
    color: string;
    accentColor: string;
    isBot: boolean;
    slotIndex: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    aimAngle: number;
    hp: number;
    maxHp: number;
    alive: boolean;
    livesRemaining: number;
    maxLives: number;
    kills: number;
    roundKills: number;
    gold: number;
    upgrades: UpgradeLevels;
    fireballCd: number;
    fireballMaxCd: number;
    dashCd: number;
    dashMaxCd: number;
    dashTimer: number;
    dashInvulnTimer: number;
    shieldCd: number;
    shieldMaxCd: number;
    shieldTimer: number;
    shieldMaxDuration: number;
    invulnTimer: number;
    hitFlashTimer: number;
    castRecoilTimer: number;
    inLava: boolean;
    shopReady: boolean;
  }>;
  projectiles: Array<{
    id: number;
    ownerId: string;
    color: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    baseRadius: number;
    speed: number;
    reflectedCount: number;
    supercharged: boolean;
    hasSplash: boolean;
    hasHoming: boolean;
  }>;
  felhound: FelhoundEntity | null;
  ball: {
    holderId: string | null;
    lastThrowerId: string | null;
    throwGraceTimer: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    speed: number;
  } | null;
  killFeed: KillFeedItem[];
  soundCues: SoundCue[];
}
