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

export type GameMode = 'warlock' | 'lms' | 'felhound';
export type PlayerCountOption = 4 | 6 | 8;

export type BaseRoundModifier =
  | 'meteor_shower'
  | 'sudden_death'
  | 'lava_balls'
  | 'felhound_arena'
  | 'bushes';

export type ToggleableModifier = BaseRoundModifier | 'mayhem';

export type RoundModifier = 'none' | ToggleableModifier;

export type PowerupKind = 'heal' | 'gigantism' | 'dwarfism';
export type SizeBuffKind = 'none' | 'gigantism' | 'dwarfism';

export type SacrificeKey = 'wealth' | 'strength' | 'health';
export type SacrificeTier = 0 | 1 | 2 | 3;
export type PlayerSacrifices = Record<SacrificeKey, SacrificeTier>;

export type SkillKey = 'stealth' | 'ice_block' | 'root_orb' | 'blink';

export interface SkillDefinition {
  key: SkillKey;
  name: string;
  shortLabel: string;
  cooldown: number;
  summary: string;
  accent: string;
}

export interface MatchOptions {
  modifiersEnabled: boolean;
  modifierChance: number; // 0..100 (default 15)
  enabledModifiers: Record<ToggleableModifier, boolean>;
  powerupsEnabled: boolean;
  enabledPowerups: Record<PowerupKind, boolean>;
  skillsEnabled: boolean;
  enabledSkills: Record<SkillKey, boolean>;
  underdogMode: boolean;
  rebalance1v1: boolean;
}

export type GamePhase =
  | 'TITLE'
  | 'LOBBY'
  | 'SKILL_SELECT'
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
  skill: boolean;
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
  wins: number;
  roundKills: number;
  gold: number;
  upgrades: UpgradeLevels;
  sacrifices: PlayerSacrifices;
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
  fireballShotCount?: number; // Simulation-only counter for Lv 3 Haste double-cast every 2nd shot
  pendingDoubleCastGroupId?: number; // Links primary shot to delayed echo fireball
  pendingDoubleCastPrimaryHit?: boolean; // Disables echo homing if primary ball already hit
  shieldCd: number;
  shieldMaxCd: number;
  shieldTimer: number;
  shieldMaxDuration: number;
  // Chosen match-locked Warlock Skill
  skill: SkillKey | null;
  skillLocked: boolean;
  skillCd: number;
  skillMaxCd: number;
  stealthTimer: number;
  iceBlockTimer: number;
  rootedTimer: number;
  // Bush stealth & custom model
  inBush: boolean;
  bushRevealTimer: number;
  avatarUrl?: string;
  // Combat feel & attribution
  invulnTimer: number;
  hitFlashTimer: number;
  castRecoilTimer: number;
  lavaExposure: number;
  inLava: boolean;
  lastDamagedBy: string | null;
  lastDamagedTimer: number;
  deathTime: number;
  // Powerup size buffs & underdog bounty tracking
  sizeBuff: SizeBuffKind;
  sizeBuffTimer: number;
  roundBountyGold: number;
  // Shop readiness
  shopReady: boolean;
  // Visual trail points
  afterimages: Array<{ x: number; y: number; alpha: number }>;
}

export interface Projectile {
  id: number;
  ownerId: string;
  kind: 'fireball' | 'root_orb';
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
  reflectCooldown?: number; // Simulation-only brief lock to prevent 60Hz shield-to-shield traps
  supercharged: boolean; // True when dash-reflected, max-shield reflected, or lava-ball boosted
  hasSplash: boolean; // Lv 3 Fireball Size splash explosion
  hasHoming: boolean; // Lv 3 Fireball Speed slight homing
  homingScale?: number; // Simulation-only multiplier for homing effectiveness (reduced on echo casts)
  isEcho?: boolean; // Simulation-only flag for Lv 3 Haste delayed 2nd ball
  doubleCastGroupId?: number; // Simulation-only pair ID linking primary & echo balls
  lavaBoosted: boolean; // Passed through a Lava Ball modifier orb
  trail: Array<{ x: number; y: number; r: number }>;
}

export interface MeteorStrike {
  id: number;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
}

export interface LavaPatch {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface LavaBallEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  maxAge: number;
}

export interface RootZone {
  id: number;
  ownerId: string;
  color: string;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface BushSegment {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  state: 'intact' | 'burning' | 'regrowing' | 'destroyed';
  stateTimer: number;
  maxTimer: number;
  burnedBy: string | null;
}

export interface PowerupPickup {
  id: number;
  kind: PowerupKind;
  x: number;
  y: number;
  radius: number;
  age: number;
  maxAge: number;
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
  angerLevel: number;
  confusedTimer: number;
  rootedSlowTimer: number;
  iceRamCd: number;
  focusTime: number;
  decayTimer: number;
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
  avatarUrl?: string;
  sacrifices?: PlayerSacrifices;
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
  | 'felhoundStart'
  | 'meteor'
  | 'blink'
  | 'iceBlock'
  | 'stealth'
  | 'rootSnare';

export interface NetworkSnapshot {
  tick: number;
  gameMode: GameMode;
  maxPlayers: PlayerCountOption;
  phase: GamePhase;
  roundNumber: number;
  targetKills: number;
  modifiersEnabled: boolean;
  powerupsEnabled: boolean;
  skillsEnabled: boolean;
  enabledSkills: Record<SkillKey, boolean>;
  underdogMode: boolean;
  rebalance1v1: boolean;
  activeModifiers: RoundModifier[];
  mayhemTriggered: boolean;
  isTiebreakerRound: boolean;
  skillSelectTimer: number;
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
    wins: number;
    roundKills: number;
    gold: number;
    upgrades: UpgradeLevels;
    sacrifices: PlayerSacrifices;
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
    skill: SkillKey | null;
    skillLocked: boolean;
    skillCd: number;
    skillMaxCd: number;
    stealthTimer: number;
    iceBlockTimer: number;
    rootedTimer: number;
    inBush: boolean;
    bushRevealTimer: number;
    invulnTimer: number;
    hitFlashTimer: number;
    castRecoilTimer: number;
    inLava: boolean;
    shopReady: boolean;
    sizeBuff: SizeBuffKind;
    sizeBuffTimer: number;
  }>;
  projectiles: Array<{
    id: number;
    ownerId: string;
    kind: 'fireball' | 'root_orb';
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
    supercharged: boolean;
    hasSplash: boolean;
    hasHoming: boolean;
    lavaBoosted: boolean;
  }>;
  meteors: MeteorStrike[];
  lavaPatches: LavaPatch[];
  lavaBalls: LavaBallEntity[];
  rootZones: RootZone[];
  bushes: BushSegment[];
  powerups: PowerupPickup[];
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
