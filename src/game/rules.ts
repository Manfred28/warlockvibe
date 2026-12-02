import {
  ArenaSizeConfig,
  BALL_PASS_COOLDOWN,
  DASH_CD_BY_LEVEL,
  FELHOUND_DASH_CD_MULT,
  FELHOUND_SHIELD_CD_MULT,
  FIREBALL_CD_BY_LEVEL,
  FIREBALL_RADIUS_BY_LEVEL,
  FIREBALL_SPEED_BY_LEVEL,
  getArenaSizeConfig,
  getSkillDef,
  getTopKillCount,
  GIGANTISM_FIREBALL_SIZE_MULT,
  KILL_GOLD_REWARD,
  MAX_HP_BY_LEVEL,
  REFLECT_MAX_RADIUS,
  ROUND_BASE_GOLD,
  SHIELD_CD_BY_LEVEL,
  SHIELD_DURATION_BY_LEVEL,
  UNDERDOG_BOUNTY_GOLD,
  UNDERDOG_KILL_DEFICIT,
} from './constants';
import { ComputedEscalationStats } from './escalation';
import {
  PlayerSacrifices,
  PlayerState,
  SacrificeKey,
  SacrificeTier,
  SizeBuffKind,
  SkillKey,
  UpgradeLevels,
} from './types';

// ============================================================================
// 1v1 Rebalance Ruleset Tuning (Manual toggle in Arena Rules for any size)
// ============================================================================
export const REBALANCE_1V1_MAP_MULT = 0.7; // 30% smaller initial and final map size
export const REBALANCE_1V1_COOLDOWN_MULT = 0.7; // 30% lower cooldowns on base kit (fireball, dash, reflect)
export const REBALANCE_1V1_REFLECT_DURATION_MULT = 0.8; // 20% shorter reflect duration
export const REBALANCE_1V1_KILL_GOLD = 0; // No base gold gain on kills

// ============================================================================
// Self-Imposed Handicaps ("Sacrifices") — Progressive Tiers 0..3
// ============================================================================
export const SACRIFICE_KEYS: readonly SacrificeKey[] = ['wealth', 'strength', 'health'];

export const SACRIFICE_STRENGTH_RADIUS_MULT = 0.8; // Tier 1+: 20% smaller fireballs
export const SACRIFICE_STRENGTH_SPEED_MULT = 0.82; // Tier 2+: 18% slower fireballs
export const SACRIFICE_STRENGTH_CD_MULT = 1.25; // Tier 3: +25% longer cooldowns
export const SACRIFICE_HEALTH_MULT_BY_TIER: readonly [number, number, number, number] = [
  1.0,
  0.83,
  0.67,
  0.5,
];

export interface SacrificeDefinition {
  key: SacrificeKey;
  name: string;
  shortCode: 'W' | 'S' | 'H';
  color: string;
  tierLabels: readonly [string, string, string, string];
  tierSummaries: readonly [string, string, string, string];
}

export const SACRIFICE_META: Record<SacrificeKey, SacrificeDefinition> = {
  wealth: {
    key: 'wealth',
    name: 'Sacrifice of Wealth',
    shortCode: 'W',
    color: '#fbbf24',
    tierLabels: ['None', '-1g/rd', '-2g/rd', '-2g/rd · -1g/kill'],
    tierSummaries: [
      'No wealth penalty.',
      'Tier I: -1 gold per round.',
      'Tier II: -2 gold per round.',
      'Tier III: -2 gold per round and -1 gold per kill.',
    ],
  },
  strength: {
    key: 'strength',
    name: 'Sacrifice of Strength',
    shortCode: 'S',
    color: '#fb923c',
    tierLabels: ['None', 'Smaller ball', '+Slower ball', '+25% CD'],
    tierSummaries: [
      'No offensive penalty.',
      'Tier I: 20% smaller fireballs.',
      'Tier II: 20% smaller and 18% slower fireballs.',
      'Tier III: Smaller & slower fireballs plus +25% longer cooldowns.',
    ],
  },
  health: {
    key: 'health',
    name: 'Sacrifice of Health',
    shortCode: 'H',
    color: '#f87171',
    tierLabels: ['None', '83% HP', '67% HP', '50% HP'],
    tierSummaries: [
      'No health penalty.',
      'Tier I: Max HP reduced to 83%.',
      'Tier II: Max HP reduced to 67%.',
      'Tier III: Max HP reduced to 50%.',
    ],
  },
};

export function clampSacrificeTier(val: unknown): SacrificeTier {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : 0;
  if (n <= 0) return 0;
  if (n === 1) return 1;
  if (n === 2) return 2;
  return 3;
}

export function createDefaultSacrifices(): PlayerSacrifices {
  return { wealth: 0, strength: 0, health: 0 };
}

export function normalizeSacrifices(raw?: Partial<PlayerSacrifices> | null): PlayerSacrifices {
  return {
    wealth: clampSacrificeTier(raw?.wealth),
    strength: clampSacrificeTier(raw?.strength),
    health: clampSacrificeTier(raw?.health),
  };
}

export function cloneSacrifices(raw?: Partial<PlayerSacrifices> | null): PlayerSacrifices {
  return normalizeSacrifices(raw);
}

export function sacrificesEqual(a?: Partial<PlayerSacrifices> | null, b?: Partial<PlayerSacrifices> | null): boolean {
  const na = normalizeSacrifices(a);
  const nb = normalizeSacrifices(b);
  return na.wealth === nb.wealth && na.strength === nb.strength && na.health === nb.health;
}

export function hasAnySacrifice(s?: Partial<PlayerSacrifices> | null): boolean {
  if (!s) return false;
  return (s.wealth ?? 0) > 0 || (s.strength ?? 0) > 0 || (s.health ?? 0) > 0;
}

export function getTotalSacrificeTiers(s?: Partial<PlayerSacrifices> | null): number {
  if (!s) return 0;
  return (s.wealth ?? 0) + (s.strength ?? 0) + (s.health ?? 0);
}

export function formatSacrificeTooltip(s?: Partial<PlayerSacrifices> | null): string {
  const norm = normalizeSacrifices(s);
  const parts: string[] = [];
  for (const key of SACRIFICE_KEYS) {
    const tier = norm[key];
    if (tier > 0) {
      parts.push(`${SACRIFICE_META[key].name} (${SACRIFICE_META[key].tierSummaries[tier]})`);
    }
  }
  return parts.join(' | ');
}

// ============================================================================
// Effective Arena Geometry Resolver (Base -15% Final + Optional 1v1 -30%)
// Escalation uses tighter 1v1 initial ring, but shrinks LESS so the final ring
// stays larger for Ricochet Ring & wild stacked projectile duels.
// ============================================================================
export const ESCALATION_MIN_RADIUS_MULT = 0.84; // ~207px final ring vs 173px in standard 1v1
export const ESCALATION_SUDDEN_DEATH_MULT = 1.2; // ~133px sudden death min vs 78px in 1v1

export function getEffectiveArenaSizeConfig(
  playerCapacity: number,
  rebalance1v1: boolean,
  isEscalation = false
): ArenaSizeConfig {
  const base = getArenaSizeConfig(playerCapacity);
  if (isEscalation) {
    return {
      initialRadius: Math.round(base.initialRadius * REBALANCE_1V1_MAP_MULT),
      minRadius: Math.round(base.minRadius * ESCALATION_MIN_RADIUS_MULT),
      suddenDeathMinRadius: Math.round(base.suddenDeathMinRadius * ESCALATION_SUDDEN_DEATH_MULT),
      felhoundRadius: Math.round(base.felhoundRadius * REBALANCE_1V1_MAP_MULT),
      shrinkDuration: base.shrinkDuration,
    };
  }
  if (!rebalance1v1) return base;
  return {
    initialRadius: Math.round(base.initialRadius * REBALANCE_1V1_MAP_MULT),
    minRadius: Math.round(base.minRadius * REBALANCE_1V1_MAP_MULT),
    suddenDeathMinRadius: Math.round(base.suddenDeathMinRadius * REBALANCE_1V1_MAP_MULT),
    felhoundRadius: Math.round(base.felhoundRadius * REBALANCE_1V1_MAP_MULT),
    shrinkDuration: base.shrinkDuration,
  };
}

// ============================================================================
// Unified Player Stat Pipeline (Upgrades + Sacrifices + 1v1 + Size Buffs)
// ============================================================================
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getEffectiveMaxHp(
  upgrades: UpgradeLevels,
  sacrifices?: Partial<PlayerSacrifices> | null
): number {
  const baseHp = MAX_HP_BY_LEVEL[upgrades.extraLife] ?? MAX_HP_BY_LEVEL[0];
  const tier = clampSacrificeTier(sacrifices?.health);
  return Math.max(1, Math.round(baseHp * SACRIFICE_HEALTH_MULT_BY_TIER[tier]));
}

export function getEffectiveFireballRadius(
  upgrades: UpgradeLevels,
  sacrifices?: Partial<PlayerSacrifices> | null,
  sizeBuff: SizeBuffKind = 'none'
): number {
  let radius: number = FIREBALL_RADIUS_BY_LEVEL[upgrades.fireballSize] ?? FIREBALL_RADIUS_BY_LEVEL[0];
  if (clampSacrificeTier(sacrifices?.strength) >= 1) {
    radius *= SACRIFICE_STRENGTH_RADIUS_MULT;
  }
  if (sizeBuff === 'gigantism') {
    radius *= GIGANTISM_FIREBALL_SIZE_MULT;
  }
  return Math.min(REFLECT_MAX_RADIUS, Math.round(radius * 10) / 10);
}

export function getEffectiveFireballSpeed(
  upgrades: UpgradeLevels,
  sacrifices?: Partial<PlayerSacrifices> | null
): number {
  let speed: number = FIREBALL_SPEED_BY_LEVEL[upgrades.fireballSpeed] ?? FIREBALL_SPEED_BY_LEVEL[0];
  if (clampSacrificeTier(sacrifices?.strength) >= 2) {
    speed *= SACRIFICE_STRENGTH_SPEED_MULT;
  }
  return Math.round(speed);
}

export function getEffectiveFireballCd(
  upgrades: UpgradeLevels,
  sacrifices: Partial<PlayerSacrifices> | null | undefined,
  rebalance1v1: boolean,
  isFelhoundMod: boolean
): number {
  const hasteRatio =
    (FIREBALL_CD_BY_LEVEL[upgrades.fireballCooldown] ?? FIREBALL_CD_BY_LEVEL[0]) /
    FIREBALL_CD_BY_LEVEL[0];
  let cd = isFelhoundMod
    ? BALL_PASS_COOLDOWN * hasteRatio
    : FIREBALL_CD_BY_LEVEL[upgrades.fireballCooldown] ?? FIREBALL_CD_BY_LEVEL[0];
  if (rebalance1v1 && !isFelhoundMod) {
    cd *= REBALANCE_1V1_COOLDOWN_MULT;
  }
  if (clampSacrificeTier(sacrifices?.strength) >= 3) {
    cd *= SACRIFICE_STRENGTH_CD_MULT;
  }
  return round2(cd);
}

export function getEffectiveDashCd(
  upgrades: UpgradeLevels,
  sacrifices: Partial<PlayerSacrifices> | null | undefined,
  rebalance1v1: boolean,
  isFelhound: boolean
): number {
  let cd: number = DASH_CD_BY_LEVEL[upgrades.dashCooldown] ?? DASH_CD_BY_LEVEL[0];
  if (isFelhound) {
    cd *= FELHOUND_DASH_CD_MULT;
  }
  if (rebalance1v1) {
    cd *= REBALANCE_1V1_COOLDOWN_MULT;
  }
  if (clampSacrificeTier(sacrifices?.strength) >= 3) {
    cd *= SACRIFICE_STRENGTH_CD_MULT;
  }
  return round2(cd);
}

export function getEffectiveShieldCd(
  upgrades: UpgradeLevels,
  sacrifices: Partial<PlayerSacrifices> | null | undefined,
  rebalance1v1: boolean,
  isFelhound: boolean
): number {
  let cd: number = SHIELD_CD_BY_LEVEL[upgrades.shieldCooldown] ?? SHIELD_CD_BY_LEVEL[0];
  if (isFelhound) {
    cd *= FELHOUND_SHIELD_CD_MULT;
  }
  if (rebalance1v1) {
    cd *= REBALANCE_1V1_COOLDOWN_MULT;
  }
  if (clampSacrificeTier(sacrifices?.strength) >= 3) {
    cd *= SACRIFICE_STRENGTH_CD_MULT;
  }
  return round2(cd);
}

export function getEffectiveShieldDuration(
  upgrades: UpgradeLevels,
  rebalance1v1: boolean
): number {
  let dur: number = SHIELD_DURATION_BY_LEVEL[upgrades.shieldCooldown] ?? SHIELD_DURATION_BY_LEVEL[0];
  if (rebalance1v1) {
    dur *= REBALANCE_1V1_REFLECT_DURATION_MULT;
  }
  return round2(dur);
}

export function getEffectiveSkillCd(
  skill: SkillKey | null,
  sacrifices?: Partial<PlayerSacrifices> | null
): number {
  const def = getSkillDef(skill);
  let cd = def ? def.cooldown : 12;
  if (clampSacrificeTier(sacrifices?.strength) >= 3) {
    cd *= SACRIFICE_STRENGTH_CD_MULT;
  }
  return round2(cd);
}

// ============================================================================
// Economy & Underdog Bounty Evaluators
// ============================================================================
export function getEffectiveRoundBaseGold(
  sacrifices?: Partial<PlayerSacrifices> | null
): number {
  const tier = clampSacrificeTier(sacrifices?.wealth);
  const roundPenalty = tier >= 2 ? 2 : tier === 1 ? 1 : 0;
  return Math.max(0, ROUND_BASE_GOLD - roundPenalty);
}

export function getEffectiveKillGold(
  sacrifices: Partial<PlayerSacrifices> | null | undefined,
  rebalance1v1: boolean
): number {
  if (rebalance1v1) return REBALANCE_1V1_KILL_GOLD;
  const tier = clampSacrificeTier(sacrifices?.wealth);
  const killPenalty = tier >= 3 ? 1 : 0;
  return Math.max(0, KILL_GOLD_REWARD - killPenalty);
}

export function computeUnderdogBountyGold(
  killer: Pick<PlayerState, 'kills'>,
  victim: Pick<PlayerState, 'kills'>,
  players: ReadonlyArray<Pick<PlayerState, 'kills'>>,
  underdogMode: boolean,
  isTiebreakerRound: boolean
): number {
  if (!underdogMode || isTiebreakerRound || players.length < 2) return 0;
  const topKillsBefore = getTopKillCount(players);
  if (topKillsBefore - killer.kills >= UNDERDOG_KILL_DEFICIT && victim.kills > killer.kills) {
    return UNDERDOG_BOUNTY_GOLD;
  }
  return 0;
}

export function applyPlayerDerivedStats(
  p: PlayerState,
  rebalance1v1: boolean,
  opts?: {
    isFelhoundMod?: boolean;
    isFelhoundPhase?: boolean;
    escalationStats?: ComputedEscalationStats | null;
  }
): void {
  const isFelhoundMod = Boolean(opts?.isFelhoundMod);
  const isFelhoundPhase = Boolean(opts?.isFelhoundPhase);
  const esc = opts?.escalationStats ?? null;
  p.maxHp = getEffectiveMaxHp(p.upgrades, p.sacrifices) + (esc?.bonusMaxHp ?? 0);
  const baseFireballCd = isFelhoundPhase
    ? BALL_PASS_COOLDOWN
    : getEffectiveFireballCd(p.upgrades, p.sacrifices, rebalance1v1, isFelhoundMod);
  p.fireballMaxCd =
    esc && !isFelhoundPhase && !isFelhoundMod
      ? round2(Math.max(0.32, baseFireballCd * esc.fireballCdMult))
      : baseFireballCd;
  const baseDashCd = getEffectiveDashCd(p.upgrades, p.sacrifices, rebalance1v1, isFelhoundPhase);
  p.dashMaxCd = esc ? round2(Math.max(0.55, baseDashCd * esc.dashCdMult)) : baseDashCd;
  const baseShieldCd = getEffectiveShieldCd(p.upgrades, p.sacrifices, rebalance1v1, isFelhoundPhase);
  p.shieldMaxCd = esc ? round2(Math.max(1.1, baseShieldCd * esc.shieldCdMult)) : baseShieldCd;
  const baseShieldDur = getEffectiveShieldDuration(p.upgrades, rebalance1v1);
  p.shieldMaxDuration = esc ? round2(Math.min(1.4, baseShieldDur * esc.shieldDurMult)) : baseShieldDur;
  if (p.skill) {
    p.skillMaxCd = getEffectiveSkillCd(p.skill, p.sacrifices);
  }
}
