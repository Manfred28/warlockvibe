import {
  ChaosMutatorId,
  EscalationCardCategory,
  EscalationCardId,
  PlayerState,
  SkillKey,
} from './types';

export interface EscalationCardDef {
  id: EscalationCardId;
  name: string;
  shortLabel: string;
  category: EscalationCardCategory;
  maxStacks: number;
  accent: string;
  tagline: string;
  tierBadges: readonly string[];
  skillKey?: SkillKey;
}

export interface ChaosMutatorDef {
  id: ChaosMutatorId;
  name: string;
  shortLabel: string;
  description: string;
  color: string;
  cardId: EscalationCardId;
  stacks: number;
}

export interface ComputedEscalationStats {
  boomerangLevel: number;
  boomerangTurnAge: number;
  boomerangLifeMult: number;
  boomerangReturnSpeedMult: number;
  boomerangReturnKbMult: number;
  scatterCount: number;
  scatterRadiusMult: number;
  scatterRangeMult: number;
  scatterDmgMult: number;
  scatterKbMult: number;
  twinCount: number;
  ricochetBounces: number;
  gravityRadius: number;
  gravityForce: number;
  frostSlow: number;
  frostDuration: number;
  clusterCount: number;
  fireballSpeedMult: number;
  fireballCdMult: number;
  fireballRadiusMult: number;
  fireballDmgMult: number;
  fireballKbMult: number;
  moveSpeedMult: number;
  dashCdMult: number;
  dashDistMult: number;
  phaseDash: boolean;
  phaseDashLinger: number;
  aegisDashDuration: number;
  kbTakenMult: number;
  shieldDurMult: number;
  shieldCdMult: number;
  reflectSpeedBonusMult: number;
  parryHealHp: number;
  homingTurnRate: number;
  lifestealRatio: number;
  bonusMaxHp: number;
  secondWindHp: number;
  secondWindInvuln: number;
}

export const ESCALATION_CATEGORY_META: Record<
  EscalationCardCategory,
  { label: string; color: string; bgGlow: string }
> = {
  projectile: {
    label: 'PROJECTILE',
    color: '#fb923c',
    bgGlow: 'rgba(251, 146, 60, 0.24)',
  },
  tempo: {
    label: 'TEMPO & POWER',
    color: '#facc15',
    bgGlow: 'rgba(250, 204, 21, 0.22)',
  },
  defense: {
    label: 'MOBILITY & DEFENSE',
    color: '#38bdf8',
    bgGlow: 'rgba(56, 189, 248, 0.24)',
  },
  skill: {
    label: 'ACTIVE SKILL · Q',
    color: '#c084fc',
    bgGlow: 'rgba(192, 132, 252, 0.26)',
  },
};

export const ESCALATION_CARDS: readonly EscalationCardDef[] = [
  // A. Projectile Mutators
  {
    id: 'boomerang',
    name: 'Boomerang Flame',
    shortLabel: 'Boomerang',
    category: 'projectile',
    maxStacks: 3,
    accent: '#fb923c',
    tagline: 'Fireballs fly full range with extended lifetime, then whip back toward you—synergizes with Ricochet.',
    tierBadges: [
      '1.25s outbound · +35% lifetime · +15% return KB',
      '1.45s outbound · +18% return spd · +26% KB',
      '1.65s outbound · +30% return spd · +36% KB',
    ],
  },
  {
    id: 'scattershot',
    name: 'Scattershot',
    shortLabel: 'Scatter',
    category: 'projectile',
    maxStacks: 3,
    accent: '#f97316',
    tagline: 'Unleash a tight cone of smaller, shorter-range embers instead of a single orb.',
    tierBadges: [
      '3 pellets · compact spread · short range',
      '5 pellets · wider barrage · dense burst',
      '7 pellets · maximum shotgun spread',
    ],
  },
  {
    id: 'twin_cast',
    name: 'Twin Cast',
    shortLabel: 'Twin Cast',
    category: 'projectile',
    maxStacks: 2,
    accent: '#fb7185',
    tagline: 'Every cast fires an automatic rapid follow-up burst along your current aim.',
    tierBadges: [
      '2-orb rapid burst (0.15s stagger)',
      '3-orb rapid burst (0.14s stagger)',
    ],
  },
  {
    id: 'ricochet',
    name: 'Ricochet Ring',
    shortLabel: 'Ricochet',
    category: 'projectile',
    maxStacks: 3,
    accent: '#fbbf24',
    tagline: 'Fireballs rebound off the caldera lava rim, accelerating +16% on every bank shot.',
    tierBadges: [
      '1 lava-edge bounce · +16% speed',
      '2 lava-edge bounces · +16% each',
      '3 lava-edge bounces · pinball chaos',
    ],
  },
  {
    id: 'gravity_well',
    name: 'Gravity Well',
    shortLabel: 'Gravity',
    category: 'projectile',
    maxStacks: 3,
    accent: '#a855f7',
    tagline: 'Airborne fireballs emit a violet vortex that tugs nearby enemies off balance.',
    tierBadges: [
      '96px vortex · light gravity pull',
      '124px vortex · strong pull field',
      '145px vortex · crushing gravity well',
    ],
  },
  {
    id: 'frostbite',
    name: 'Frostbite Ember',
    shortLabel: 'Frostbite',
    category: 'projectile',
    maxStacks: 3,
    accent: '#38bdf8',
    tagline: 'Fireball hits chill the opponent, slowing their footing and lava escapes.',
    tierBadges: [
      '-28% enemy move speed for 2.2s',
      '-40% enemy move speed for 2.8s',
      '-48% enemy move speed for 3.3s',
    ],
  },
  {
    id: 'cluster_split',
    name: 'Cluster Split',
    shortLabel: 'Cluster',
    category: 'projectile',
    maxStacks: 3,
    accent: '#f59e0b',
    tagline: 'On hit or fade-out, your fireball shatters radially into burning mini-sparks.',
    tierBadges: [
      'Splits into 3 mini-sparks',
      'Splits into 5 mini-sparks',
      'Splits into 7 mini-sparks',
    ],
  },

  // B. Tempo & Power (diminishing returns on non-damage stats; linear damage on Heavy Core)
  {
    id: 'swift_cast',
    name: 'Swift Cast',
    shortLabel: 'Swift Cast',
    category: 'tempo',
    maxStacks: 3,
    accent: '#fde047',
    tagline: 'Faster projectile speed and cast tempo, trading orb size for crisp rapid pokes.',
    tierBadges: [
      '+20% orb spd · -14% CD · -8% orb size',
      '+33% orb spd · -24% CD · -14% orb size',
      '+42% orb spd · -31% CD · -18% orb size',
    ],
  },
  {
    id: 'nimble_stride',
    name: 'Nimble Stride',
    shortLabel: 'Stride',
    category: 'tempo',
    maxStacks: 2,
    accent: '#4ade80',
    tagline: 'Pure footwork acceleration and snappier Dash cycling for evasive dueling.',
    tierBadges: [
      '+12% move speed · -10% Dash CD',
      '+20% move speed · -17% Dash CD',
    ],
  },
  {
    id: 'heavy_core',
    name: 'Heavy Core',
    shortLabel: 'Heavy Core',
    category: 'tempo',
    maxStacks: 3,
    accent: '#ef4444',
    tagline: 'Slower, colossal volcanic orbs that overpower clashes with brutal damage & knockback.',
    tierBadges: [
      '-20% spd · +28% size · +25% KB · +20% dmg',
      '-30% spd · +44% size · +40% KB · +40% dmg',
      '-36% spd · +55% size · +50% KB · +60% dmg',
    ],
  },
  {
    id: 'vampiric_flame',
    name: 'Vampiric Flame',
    shortLabel: 'Vampiric',
    category: 'tempo',
    maxStacks: 3,
    accent: '#f43f5e',
    tagline: 'Siphon life force from every fireball hit to outlast lava burns and trades.',
    tierBadges: [
      'Heal 18% of fireball damage dealt',
      'Heal 34% of fireball damage dealt',
      'Heal 50% of fireball damage dealt',
    ],
  },
  {
    id: 'homing_hex',
    name: 'Homing Hex',
    shortLabel: 'Homing',
    category: 'tempo',
    maxStacks: 3,
    accent: '#e879f9',
    tagline: 'Your fireballs bend mid-flight toward the enemy warlock in a forward cone.',
    tierBadges: [
      'Gentle forward homing curve',
      'Stronger tracking arc (+60%)',
      'Relentless lock-on bend (+108%)',
    ],
  },

  // C. Mobility & Defense
  {
    id: 'phase_dash',
    name: 'Phase Dash',
    shortLabel: 'Phase Dash',
    category: 'defense',
    maxStacks: 3,
    accent: '#22d3ee',
    tagline: 'Become intangible through Dash (canceling hit projectiles) with lingering phase, reach & faster recharge.',
    tierBadges: [
      'Dash invuln (+0.10s) · +20% reach · -18% Dash CD',
      'Dash invuln (+0.18s) · +33% reach · -30% Dash CD',
      'Dash invuln (+0.25s) · +42% reach · -38% Dash CD',
    ],
  },
  {
    id: 'aegis_dash',
    name: 'Aegis Dash',
    shortLabel: 'Aegis Dash',
    category: 'defense',
    maxStacks: 3,
    accent: '#38bdf8',
    tagline: 'Ending a Dash flashes a free Reflect Shield without spending CD, plus faster dashes & knockback resistance.',
    tierBadges: [
      '0.38s free Reflect · -12% Dash CD · -12% KB taken',
      '0.52s free Reflect · -20% Dash CD · -20% KB taken',
      '0.64s free Reflect · -26% Dash CD · -26% KB taken',
    ],
  },
  {
    id: 'mirror_aegis',
    name: 'Mirror Aegis',
    shortLabel: 'Mirror',
    category: 'defense',
    maxStacks: 3,
    accent: '#60a5fa',
    tagline: 'Longer Reflect window, much faster recharge, blistering return volleys, and HP restored on every parry.',
    tierBadges: [
      '+28% dur · -24% CD · +30% spd · +10 HP on parry',
      '+46% dur · -38% CD · +48% spd · +16 HP on parry',
      '+58% dur · -48% CD · +60% spd · +20 HP on parry',
    ],
  },
  {
    id: 'second_wind',
    name: 'Second Wind',
    shortLabel: '2nd Wind',
    category: 'defense',
    maxStacks: 3,
    accent: '#34d399',
    tagline: 'Gain permanent bonus Max HP, and once per round cheat death with invuln, shockwave push & Dash reset.',
    tierBadges: [
      '+20 Max HP · Revive at 25 HP (1.0s invuln) + Dash reset',
      '+35 Max HP · Revive at 45 HP (1.15s invuln) + Dash reset',
      '+45 Max HP · Revive at 65 HP (1.3s invuln) + Dash reset',
    ],
  },

  // D. Active Skills (Q Slot — Max 1, replaces current Q skill)
  {
    id: 'skill_detonate',
    name: 'Blast Detonate',
    shortLabel: 'Detonate',
    category: 'skill',
    maxStacks: 1,
    accent: '#fb923c',
    tagline: 'Press Q to detonate all of your airborne fireballs on command in fiery AoE blasts.',
    tierBadges: ['Q Active · 2.4s CD · Manual mid-air blast'],
    skillKey: 'detonate',
  },
  {
    id: 'skill_swap',
    name: 'Swap Warp',
    shortLabel: 'Swap Warp',
    category: 'skill',
    maxStacks: 1,
    accent: '#d946ef',
    tagline: 'Fire a fast violet bolt; hitting the enemy instantly swaps both players’ positions.',
    tierBadges: ['Q Active · 12.5s CD · Position swap bolt'],
    skillKey: 'swap',
  },
  {
    id: 'skill_meteor',
    name: 'Meteor Call',
    shortLabel: 'Meteor Call',
    category: 'skill',
    maxStacks: 1,
    accent: '#f97316',
    tagline: 'Call a 0.85s telegraphed meteor strike at your cursor for heavy AoE damage & knockback.',
    tierBadges: ['Q Active · 13.5s CD · Targeted meteor strike'],
    skillKey: 'meteor',
  },
  {
    id: 'skill_blink',
    name: 'Arcane Blink',
    shortLabel: 'Blink',
    category: 'skill',
    maxStacks: 1,
    accent: '#a78bfa',
    tagline: 'Instantly teleport up to 245px toward your cursor, canceling knockback and roots.',
    tierBadges: ['Q Active · 11.0s CD · Instant teleport'],
    skillKey: 'blink',
  },
  {
    id: 'skill_stealth',
    name: 'Shadow Veil',
    shortLabel: 'Stealth',
    category: 'skill',
    maxStacks: 1,
    accent: '#c084fc',
    tagline: 'Turn invisible to your opponent for 3.2s to reposition or line up an ambush.',
    tierBadges: ['Q Active · 14.0s CD · 3.2s invisibility'],
    skillKey: 'stealth',
  },
  {
    id: 'skill_ice_block',
    name: 'Glacial Aegis',
    shortLabel: 'Ice Block',
    category: 'skill',
    maxStacks: 1,
    accent: '#67e8f9',
    tagline: 'Freeze in place for 1.75s—immune to lava & damage while reflecting all projectiles.',
    tierBadges: ['Q Active · 15.0s CD · 1.75s cryo reflect'],
    skillKey: 'ice_block',
  },
  {
    id: 'skill_root_orb',
    name: 'Snare Orb',
    shortLabel: 'Root Orb',
    category: 'skill',
    maxStacks: 1,
    accent: '#34d399',
    tagline: 'Launch a short-range snare orb that erupts into a 3s root zone locking enemies down.',
    tierBadges: ['Q Active · 11.5s CD · 3.0s root snare'],
    skillKey: 'root_orb',
  },
];

export const ALL_ESCALATION_CARD_IDS: EscalationCardId[] = ESCALATION_CARDS.map((c) => c.id);

export const ESCALATION_CARD_MAP: Record<EscalationCardId, EscalationCardDef> = Object.fromEntries(
  ESCALATION_CARDS.map((c) => [c.id, c])
) as Record<EscalationCardId, EscalationCardDef>;

export function getEscalationCardDef(id: EscalationCardId): EscalationCardDef {
  return ESCALATION_CARD_MAP[id];
}

export function createDefaultEnabledEscalationCards(): Record<EscalationCardId, boolean> {
  const rec = {} as Record<EscalationCardId, boolean>;
  for (const id of ALL_ESCALATION_CARD_IDS) {
    rec[id] = true;
  }
  return rec;
}

// ============================================================================
// Chaos Mutators (Round Modifiers for Warlock & LMS ONLY — NOT Felhound)
// ============================================================================
export const DEFAULT_CHAOS_MUTATOR_CHANCE = 100;

export const CHAOS_MUTATORS: readonly ChaosMutatorDef[] = [
  {
    id: 'boomerang_storm',
    name: 'Boomerang Storm',
    shortLabel: 'BOOMERANG',
    description: 'Every warlock’s fireballs curve back toward their caster and can strike on return.',
    color: '#fb923c',
    cardId: 'boomerang',
    stacks: 1,
  },
  {
    id: 'scatter_volley',
    name: 'Scatter Volley',
    shortLabel: 'SCATTER',
    description: 'Everyone casts 3-pellet close-range fireball cones.',
    color: '#f97316',
    cardId: 'scattershot',
    stacks: 1,
  },
  {
    id: 'ricochet_arena',
    name: 'Ricochet Caldera',
    shortLabel: 'RICOCHET',
    description: 'Fireballs bank off the lava edge up to twice, speeding up each bounce.',
    color: '#fbbf24',
    cardId: 'ricochet',
    stacks: 2,
  },
  {
    id: 'phase_dash',
    name: 'Phantom Dashes',
    shortLabel: 'PHASE DASH',
    description: 'Everyone gains intangible Phase Dash with extended dash reach.',
    color: '#22d3ee',
    cardId: 'phase_dash',
    stacks: 1,
  },
  {
    id: 'aegis_dash',
    name: 'Aegis Dashes',
    shortLabel: 'AEGIS DASH',
    description: 'Ending any Dash flashes an automatic Reflect Shield pulse.',
    color: '#38bdf8',
    cardId: 'aegis_dash',
    stacks: 1,
  },
  {
    id: 'gravity_shots',
    name: 'Gravity Orbs',
    shortLabel: 'GRAVITY',
    description: 'All fireballs emit a violet vortex pulling nearby warlocks inward.',
    color: '#a855f7',
    cardId: 'gravity_well',
    stacks: 1,
  },
  {
    id: 'swift_barrage',
    name: 'Hyper Tempo',
    shortLabel: 'SWIFT CAST',
    description: 'Everyone fires faster, sleeker fireballs on reduced cooldown.',
    color: '#fde047',
    cardId: 'swift_cast',
    stacks: 1,
  },
  {
    id: 'heavy_core',
    name: 'Titan Cores',
    shortLabel: 'HEAVY CORE',
    description: 'Slower, massive fireballs with heavy knockback and +20% damage.',
    color: '#ef4444',
    cardId: 'heavy_core',
    stacks: 1,
  },
  {
    id: 'frostbite',
    name: 'Frostbite Burn',
    shortLabel: 'FROSTBITE',
    description: 'All fireball hits chill victims, slowing movement speed by 28%.',
    color: '#67e8f9',
    cardId: 'frostbite',
    stacks: 1,
  },
  {
    id: 'cluster_burst',
    name: 'Cluster Sparks',
    shortLabel: 'CLUSTER',
    description: 'Fireballs burst into 3 radial sparks on hit or expiration.',
    color: '#f59e0b',
    cardId: 'cluster_split',
    stacks: 1,
  },
];

export const ALL_CHAOS_MUTATOR_IDS: ChaosMutatorId[] = CHAOS_MUTATORS.map((m) => m.id);

export const CHAOS_MUTATOR_MAP: Record<ChaosMutatorId, ChaosMutatorDef> = Object.fromEntries(
  CHAOS_MUTATORS.map((m) => [m.id, m])
) as Record<ChaosMutatorId, ChaosMutatorDef>;

export function getChaosMutatorDef(id: ChaosMutatorId | null): ChaosMutatorDef | null {
  if (!id) return null;
  return CHAOS_MUTATOR_MAP[id] ?? null;
}

export function createDefaultEnabledChaosMutators(): Record<ChaosMutatorId, boolean> {
  const rec = {} as Record<ChaosMutatorId, boolean>;
  for (const id of ALL_CHAOS_MUTATOR_IDS) {
    rec[id] = true;
  }
  return rec;
}

// ============================================================================
// Diminishing-Return Stat Evaluator (Shared by 1v1 Escalation & Chaos Mutators)
// ============================================================================
function pickTier<T>(table: readonly T[], stacks: number): T {
  const idx = Math.max(0, Math.min(table.length - 1, Math.floor(stacks)));
  return table[idx];
}

export const DEFAULT_ESCALATION_STATS: ComputedEscalationStats = {
  boomerangLevel: 0,
  boomerangTurnAge: 0,
  boomerangLifeMult: 1,
  boomerangReturnSpeedMult: 1,
  boomerangReturnKbMult: 1,
  scatterCount: 1,
  scatterRadiusMult: 1,
  scatterRangeMult: 1,
  scatterDmgMult: 1,
  scatterKbMult: 1,
  twinCount: 1,
  ricochetBounces: 0,
  gravityRadius: 0,
  gravityForce: 0,
  frostSlow: 0,
  frostDuration: 0,
  clusterCount: 0,
  fireballSpeedMult: 1,
  fireballCdMult: 1,
  fireballRadiusMult: 1,
  fireballDmgMult: 1,
  fireballKbMult: 1,
  moveSpeedMult: 1,
  dashCdMult: 1,
  dashDistMult: 1,
  phaseDash: false,
  phaseDashLinger: 0,
  aegisDashDuration: 0,
  kbTakenMult: 1,
  shieldDurMult: 1,
  shieldCdMult: 1,
  reflectSpeedBonusMult: 1,
  parryHealHp: 0,
  homingTurnRate: 0,
  lifestealRatio: 0,
  bonusMaxHp: 0,
  secondWindHp: 0,
  secondWindInvuln: 0,
};

export function computeEscalationStats(
  cards?: Partial<Record<EscalationCardId, number>> | null,
  activeChaosMutator?: ChaosMutatorId | null
): ComputedEscalationStats {
  const hasCards = cards && Object.keys(cards).length > 0;
  if (!hasCards && !activeChaosMutator) {
    return DEFAULT_ESCALATION_STATS;
  }

  const getStacks = (id: EscalationCardId): number => {
    const def = ESCALATION_CARD_MAP[id];
    let total = cards?.[id] ?? 0;
    if (activeChaosMutator) {
      const cm = CHAOS_MUTATOR_MAP[activeChaosMutator];
      if (cm && cm.cardId === id) {
        total += cm.stacks;
      }
    }
    return Math.max(0, Math.min(def.maxStacks, total));
  };

  const boomerang = getStacks('boomerang');
  const scatter = getStacks('scattershot');
  const twin = getStacks('twin_cast');
  const ricochet = getStacks('ricochet');
  const gravity = getStacks('gravity_well');
  const frost = getStacks('frostbite');
  const cluster = getStacks('cluster_split');
  const swift = getStacks('swift_cast');
  const stride = getStacks('nimble_stride');
  const heavy = getStacks('heavy_core');
  const vamp = getStacks('vampiric_flame');
  const homing = getStacks('homing_hex');
  const phase = getStacks('phase_dash');
  const aegisDash = getStacks('aegis_dash');
  const mirror = getStacks('mirror_aegis');
  const secondWind = getStacks('second_wind');

  const swiftSpd = pickTier([1, 1.2, 1.33, 1.42], swift);
  const heavySpd = pickTier([1, 0.8, 0.7, 0.64], heavy);
  const swiftRadius = pickTier([1, 0.92, 0.86, 0.82], swift);
  const heavyRadius = pickTier([1, 1.28, 1.44, 1.55], heavy);

  return {
    boomerangLevel: boomerang,
    boomerangTurnAge: pickTier([0, 1.25, 1.45, 1.65], boomerang),
    boomerangLifeMult: pickTier([1, 1.35, 1.5, 1.65], boomerang),
    boomerangReturnSpeedMult: pickTier([1, 1.0, 1.18, 1.3], boomerang),
    boomerangReturnKbMult: pickTier([1, 1.15, 1.26, 1.36], boomerang),
    scatterCount: pickTier([1, 3, 5, 7], scatter),
    scatterRadiusMult: scatter > 0 ? 0.64 : 1,
    scatterRangeMult: scatter > 0 ? 0.56 : 1,
    scatterDmgMult: pickTier([1, 0.62, 0.52, 0.45], scatter),
    scatterKbMult: pickTier([1, 0.64, 0.56, 0.5], scatter),
    twinCount: pickTier([1, 2, 3], twin),
    ricochetBounces: ricochet,
    gravityRadius: pickTier([0, 96, 124, 145], gravity),
    gravityForce: pickTier([0, 215, 315, 390], gravity),
    frostSlow: pickTier([0, 0.28, 0.4, 0.48], frost),
    frostDuration: pickTier([0, 2.2, 2.8, 3.3], frost),
    clusterCount: pickTier([0, 3, 5, 7], cluster),
    fireballSpeedMult: Math.round(swiftSpd * heavySpd * 1000) / 1000,
    fireballCdMult: pickTier([1, 0.86, 0.76, 0.69], swift),
    fireballRadiusMult: Math.round(swiftRadius * heavyRadius * 1000) / 1000,
    // Linear scaling for Heavy Core damage; diminishing for all other modifiers
    fireballDmgMult: pickTier([1, 1.2, 1.4, 1.6], heavy),
    fireballKbMult: pickTier([1, 1.25, 1.4, 1.5], heavy),
    moveSpeedMult: pickTier([1, 1.12, 1.2], stride),
    dashCdMult:
      Math.round(
        pickTier([1, 0.9, 0.83], stride) *
          pickTier([1, 0.82, 0.7, 0.62], phase) *
          pickTier([1, 0.88, 0.8, 0.74], aegisDash) *
          1000
      ) / 1000,
    dashDistMult: pickTier([1, 1.2, 1.33, 1.42], phase),
    phaseDash: phase > 0,
    phaseDashLinger: pickTier([0, 0.1, 0.18, 0.25], phase),
    aegisDashDuration: pickTier([0, 0.38, 0.52, 0.64], aegisDash),
    kbTakenMult: pickTier([1, 0.88, 0.8, 0.74], aegisDash),
    shieldDurMult: pickTier([1, 1.28, 1.46, 1.58], mirror),
    shieldCdMult: pickTier([1, 0.76, 0.62, 0.52], mirror),
    reflectSpeedBonusMult: pickTier([1, 1.3, 1.48, 1.6], mirror),
    parryHealHp: pickTier([0, 10, 16, 20], mirror),
    homingTurnRate: pickTier([0, 0.65, 1.05, 1.35], homing),
    lifestealRatio: pickTier([0, 0.18, 0.34, 0.5], vamp),
    bonusMaxHp: pickTier([0, 20, 35, 45], secondWind),
    secondWindHp: pickTier([0, 25, 45, 65], secondWind),
    secondWindInvuln: pickTier([0, 1.0, 1.15, 1.3], secondWind),
  };
}

// ============================================================================
// Eligible Draft Offer Roller (Strictly excludes maxed cards & equipped skill)
// ============================================================================
export function isCardEligibleForPlayer(
  card: EscalationCardDef,
  player: Pick<PlayerState, 'escalationCards' | 'skill'>
): boolean {
  if (card.skillKey) {
    // Never offer the skill the player already holds
    return player.skill !== card.skillKey;
  }
  const currentStacks = player.escalationCards[card.id] ?? 0;
  return currentStacks < card.maxStacks;
}

export function rollEscalationOffer(
  player: Pick<PlayerState, 'escalationCards' | 'skill'>,
  enabledCards: Record<EscalationCardId, boolean>,
  count = 3
): EscalationCardId[] {
  let eligible = ESCALATION_CARDS.filter(
    (card) => enabledCards[card.id] !== false && isCardEligibleForPlayer(card, player)
  );

  // Fallback only if enabled pool is completely exhausted by maxing everything
  if (eligible.length === 0) {
    eligible = ESCALATION_CARDS.filter((card) => isCardEligibleForPlayer(card, player));
  }

  const nonSkills = eligible.filter((c) => !c.skillKey);
  const skills = eligible.filter((c) => Boolean(c.skillKey));

  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const picked: EscalationCardDef[] = [];
  const shuffledNonSkills = shuffle(nonSkills);
  const shuffledSkills = shuffle(skills);

  // Include at most 1 active skill in a standard 3-card offer (higher chance if player has no skill yet)
  const wantSkill =
    shuffledSkills.length > 0 &&
    (shuffledNonSkills.length < count || Math.random() < (player.skill ? 0.28 : 0.48));

  if (wantSkill) {
    picked.push(shuffledSkills.shift()!);
  }

  for (const c of shuffledNonSkills) {
    if (picked.length >= count) break;
    picked.push(c);
  }
  for (const c of shuffledSkills) {
    if (picked.length >= count) break;
    picked.push(c);
  }

  return shuffle(picked).map((c) => c.id);
}
