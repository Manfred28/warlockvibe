import {
  ALL_CHAOS_MUTATOR_IDS,
  ALL_ESCALATION_CARD_IDS,
  createDefaultEnabledChaosMutators,
  createDefaultEnabledEscalationCards,
  DEFAULT_CHAOS_MUTATOR_CHANCE,
} from './escalation';
import {
  BaseRoundModifier,
  BotDifficulty,
  GameMode,
  MatchOptions,
  PlayerCountOption,
  PlayerState,
  PowerupKind,
  RoundModifier,
  SizeBuffKind,
  SkillDefinition,
  SkillKey,
  ToggleableModifier,
  UpgradeDefinition,
  UpgradeKey,
  UpgradeLevels,
} from './types';

export const FIXED_DT = 1 / 60;
export const MAX_PLAYERS = 8;
export const PLAYER_COUNT_OPTIONS: PlayerCountOption[] = [4, 6, 8];

export function isWarlockCombatMode(mode: GameMode): boolean {
  return mode === 'warlock' || mode === 'lms';
}

export function isEscalationMode(mode: GameMode): boolean {
  return mode === 'escalation';
}

export function supportsChaosMutators(mode: GameMode): boolean {
  return mode === 'warlock' || mode === 'lms';
}

export function getScorePresetsForMode(mode: GameMode): number[] {
  if (mode === 'escalation') return [3, 5, 7];
  if (mode === 'lms') return [3, 5, 8];
  if (mode === 'felhound') return [2, 3, 5, 7];
  return [5, 10, 15, 20];
}

export function getDefaultScoreGoalForMode(mode: GameMode): number {
  if (mode === 'escalation') return 5;
  if (mode === 'lms') return 5;
  if (mode === 'felhound') return 3;
  return 10;
}

// Arena Geometry (world coordinates centered at 0,0) — Scales cleanly for 4, 6, and 8 player modes
// Final map sizes are 15% smaller than previous baseline across all modes.
export const ARENA_INITIAL_RADIUS = 435;
export const ARENA_MIN_RADIUS = Math.round(290 * 0.85); // 247 (15% smaller final size)
export const ARENA_SHRINK_DURATION = 31;
export const FELHOUND_ARENA_RADIUS = Math.round(510 * 0.85); // 434 (15% smaller final size)
export const FELHOUND_DEFAULT_WINS = 3;
export const SHOP_DURATION = 35;
export const SHOP_AUTO_START_GRACE = 0.85;

export interface ArenaSizeConfig {
  initialRadius: number;
  minRadius: number;
  suddenDeathMinRadius: number;
  felhoundRadius: number;
  shrinkDuration: number;
}

/**
 * Scales initial map size for 4 / 6 / 8 players while keeping final shrunk size
 * 1.06x regular final size for 6-player and 1.1x regular final size for 8-player modes,
 * with all final map sizes 15% tighter across every mode.
 */
export function getArenaSizeConfig(playerCapacity: number): ArenaSizeConfig {
  const baseSuddenDeathMin = ARENA_INITIAL_RADIUS * 0.3 * 0.85;
  if (playerCapacity >= 7) {
    return {
      initialRadius: 600,
      minRadius: Math.round(ARENA_MIN_RADIUS * 1.1), // 1.1x regular final size (272)
      suddenDeathMinRadius: Math.round(baseSuddenDeathMin * 1.1), // 122
      felhoundRadius: Math.round(650 * 0.85), // 553
      shrinkDuration: 41,
    };
  }
  if (playerCapacity >= 5) {
    return {
      initialRadius: 520,
      minRadius: Math.round(ARENA_MIN_RADIUS * 1.06), // 1.06x regular final size (262)
      suddenDeathMinRadius: Math.round(baseSuddenDeathMin * 1.06), // 118
      felhoundRadius: Math.round(580 * 0.85), // 493
      shrinkDuration: 36,
    };
  }
  return {
    initialRadius: ARENA_INITIAL_RADIUS,
    minRadius: ARENA_MIN_RADIUS, // 247
    suddenDeathMinRadius: Math.round(baseSuddenDeathMin), // 111
    felhoundRadius: FELHOUND_ARENA_RADIUS, // 434
    shrinkDuration: ARENA_SHRINK_DURATION,
  };
}

// Hungry Hungry Felhound Tuning (WC3-style Fixed Turn Rate, Hold-Time Escalation, Pass Reset & Telegraphed Bite Lunge)
export const FELHOUND_RADIUS = 26;
export const FELHOUND_BASE_SPEED = 165; // ~0.9x player walk speed (182)
export const FELHOUND_BASE_SPEED_PER_SEC = 1.5; // Base speed creeps up from 165 to 210 over ~30s
export const FELHOUND_MAX_BASE_SPEED = 210; // ~1.15x player walk speed
export const FELHOUND_FOCUS_ACCEL = 14; // Speed gain while chasing the same target
export const FELHOUND_FOCUS_RAMP_PER_SEC = 6; // Additional acceleration ramp while focused
export const FELHOUND_FOCUS_RAMP_CAP = 95; // Hard cap on focus acceleration ramp
export const FELHOUND_HOLD_ESCALATION_DELAY = 3.0; // Seconds of holding the ball before hot-potato escalation starts
export const FELHOUND_HOLD_TURN_RATE_PER_SEC = 0.22; // +0.22 rad/s turn rate per second held past 3s (reset on pass)
export const FELHOUND_HOLD_TURN_RATE_MAX_BONUS = 2.6; // Cap bonus turn rate (up to 4.6 rad/s total)
export const FELHOUND_HOLD_SPEED_PER_SEC = 10; // +10 px/s max burst speed per second held past 3s (speed buildup resets only on kills)
export const FELHOUND_HOLD_SPEED_MAX_BONUS = 110; // Cap bonus burst speed (up to 365 px/s total)
export const FELHOUND_RETARGET_PAUSE = 0; // No stop delay on switching targets; hound turns immediately without halting
export const FELHOUND_PASS_DECAY_DURATION = FELHOUND_RETARGET_PAUSE;
export const FELHOUND_PASS_DECAY_RATE = 115;
export const FELHOUND_TURN_RATE = 2.0; // Base fixed turn rate (rad/s); escalates only with hold-time past 3s
export const FELHOUND_TURN_SPEED_MIN_MULT = 0.3; // Minimum forward speed multiplier when facing away: max(0.3, cos(err))
export const FELHOUND_MAX_SPEED = 255; // ~1.4x player walk speed base burst cap while chasing
export const FELHOUND_HEAD_OFFSET = 18; // Forward offset from hound center to jaws/head hitbox
export const FELHOUND_HEAD_RADIUS = 14; // Lethal head/jaws contact radius (anyone hitting the head dies in any state)
export const FELHOUND_BITE_TRIGGER_MARGIN = 70; // Trigger charge from further out: fel.radius + p.radius + 70 (~115px)
export const FELHOUND_BITE_TRIGGER_CONE = 0.85; // ~49° forward half-cone at full charge range
export const FELHOUND_BITE_CLOSE_CONE = 1.4; // ~80° forward half-cone at close range
export const FELHOUND_BITE_WINDUP = 0.22; // Crisp fixed-direction charge windup telegraph (s)
export const FELHOUND_BITE_WINDUP_SPEED_MULT = 0.55; // Forward crouch-glide during windup
export const FELHOUND_BITE_LUNGE_DURATION = 0.21; // Fast charge strike duration (s, ~164px travel)
export const FELHOUND_BITE_LUNGE_SPEED = 780; // Fast fixed-direction charge speed (px/s)
export const FELHOUND_BITE_RECOVER = 0.36; // Short recovery pause after a missed charge (s)
export const FELHOUND_BITE_HIT_INSET = 9; // Lunge strike kill radius: 26 + 19 - 9 = 36px
export const FELHOUND_MIN_ARENA_RADIUS_RATIO = 0.52; // Standalone Felhound ring shrinks slowly to 52% of initial radius
export const FELHOUND_SHRINK_DURATION = 42; // Seconds for gradual standalone Felhound arena shrink
export const FELHOUND_DASH_CD_MULT = 1.0; // No cooldown penalty on Dash in Felhound mode
export const FELHOUND_SHIELD_CD_MULT = 1.28;
export const BALL_RADIUS = 11.5;
export const BALL_THROW_SPEED = 580;
export const BALL_THROW_GRACE = 0.28;
export const BALL_PASS_COOLDOWN = 0.45;

// Player Physics (Crisp WC3-style stopping in every mode, unchanged knockback DI)
export const PLAYER_RADIUS = 19;
export const PLAYER_BASE_HP = 100;
export const PLAYER_MOVE_ACCEL = 2650; // Base accel reference (preserved for knockback DI)
export const PLAYER_NORMAL_ACCEL = 4650; // Snappy ground acceleration paired with crisp stopping friction
export const PLAYER_MAX_SPEED = 182;
export const PLAYER_FRICTION = 17.5; // Crisp stopping across all modes (~10px stop distance)
export const PLAYER_KNOCKBACK_FRICTION = 2.6;
export const DASH_SPEED = 600;
export const DASH_DURATION = 0.165;
export const DASH_INVULN_MAX_DURATION = 0.5;

// Combat & Lava (Lower lava DPS creates real survival tension when knocked out!)
export const LAVA_DPS = 29;
export const LAVA_TICK_SOUND_INTERVAL = 0.3;
export const LAST_HIT_CREDIT_WINDOW = 8.0;
export const ROUND_BASE_GOLD = 3;
export const KILL_GOLD_REWARD = 1;
export const UNDERDOG_KILL_DEFICIT = 2;
export const UNDERDOG_BOUNTY_GOLD = 1;

export function getTopKillCount(players: ReadonlyArray<Pick<PlayerState, 'kills'>>): number {
  if (players.length === 0) return 0;
  let top = players[0].kills;
  for (let i = 1; i < players.length; i++) {
    if (players[i].kills > top) top = players[i].kills;
  }
  return top;
}

export function isPlayerUnderdog(
  player: Pick<PlayerState, 'kills'>,
  players: ReadonlyArray<Pick<PlayerState, 'kills'>>,
  underdogMode: boolean
): boolean {
  if (!underdogMode || players.length < 2) return false;
  return getTopKillCount(players) - player.kills >= UNDERDOG_KILL_DEFICIT;
}

export function hasBountyForViewer(
  target: Pick<PlayerState, 'id' | 'kills'>,
  viewer: Pick<PlayerState, 'id' | 'kills'> | null,
  players: ReadonlyArray<Pick<PlayerState, 'kills'>>,
  underdogMode: boolean
): boolean {
  if (!viewer || !underdogMode || target.id === viewer.id) return false;
  if (!isPlayerUnderdog(viewer, players, true)) return false;
  return target.kills > viewer.kills;
}

// Random Round Modifiers (OFF by default; 15% chance by default when enabled)
export const DEFAULT_MODIFIER_CHANCE = 15; // Percentage 0..100
export const MODIFIER_TRIGGER_CHANCE = 0.15;
export const SUDDEN_DEATH_SHRINK_DURATION = 16; // Rapid lava close-in
export const SUDDEN_DEATH_MIN_RADIUS = Math.round(ARENA_INITIAL_RADIUS * 0.3 * 0.85); // 111px (15% smaller final size)
export const METEOR_TELEGRAPH_TIME = 1.35;
export const LAVA_PATCH_DURATION = 12.0;
export const LAVA_BALL_CONTACT_DPS = 30;
export const LAVA_BALL_PUSH_FORCE = 680;
export const LAVA_BALL_BOOST_SIZE_MULT = 1.45;
export const LAVA_BALL_BOOST_DMG_MULT = 1.35;
export const LAVA_BALL_BOOST_KB_MULT = 1.35;

// Powerups Constants (Independent toggle from Map Modifiers)
export const POWERUP_RADIUS = 16;
export const POWERUP_BUFF_DURATION = 20.0; // Gigantism & Dwarfism expire in 20s
export const POWERUP_HEAL_AMOUNT = 35;
export const POWERUP_MAX_ON_ARENA = 3;
export const POWERUP_SPAWN_INTERVAL_MIN = 6.2;
export const POWERUP_SPAWN_INTERVAL_MAX = 9.2;
export const POWERUP_MIN_PLAYER_DIST = 115; // Min distance from every alive player when spawning
export const POWERUP_DESPAWN_TIME = 18.0;
export const GIGANTISM_RADIUS_MULT = 1.38;
export const GIGANTISM_FIREBALL_SIZE_MULT = 1.42;
export const DWARFISM_RADIUS_MULT = 0.72;
export const DWARFISM_SPEED_MULT = 1.15;

export function getPlayerRadiusForBuff(buff: SizeBuffKind): number {
  if (buff === 'gigantism') return Math.round(PLAYER_RADIUS * GIGANTISM_RADIUS_MULT * 10) / 10;
  if (buff === 'dwarfism') return Math.round(PLAYER_RADIUS * DWARFISM_RADIUS_MULT * 10) / 10;
  return PLAYER_RADIUS;
}

// Bushes Modifier Constants
export const BUSH_BURN_DURATION = 2.4;
export const BUSH_BURN_DPS = 18; // Slight burn damage to players inside burning bushes
export const BUSH_REGROW_DURATION = 7.5;
export const BUSH_REVEAL_ON_CAST = 0.45;
export const BUSH_PROXIMITY_REVEAL = 54;

// Felhound-in-Warlock Modifier Skill Interactions
export const FELHOUND_CONFUSE_DURATION = 1.0; // Stealth briefly confuses hound for 1s
export const FELHOUND_ROOT_SLOW_MULT = 0.72; // Root slightly slows the Felhound
export const FELHOUND_ICE_RAM_CD = 0.28; // Escalating ice-block rams into lava
export const FELHOUND_ICE_BASE_KB = 420;

export const BASE_ROUND_MODIFIERS: BaseRoundModifier[] = [
  'meteor_shower',
  'sudden_death',
  'lava_balls',
  'felhound_arena',
  'bushes',
];

export const ALL_TOGGLEABLE_MODIFIERS: ToggleableModifier[] = [
  ...BASE_ROUND_MODIFIERS,
  'mayhem',
];

export const ALL_POWERUP_KINDS: PowerupKind[] = ['heal', 'gigantism', 'dwarfism'];
export const ALL_SKILL_KEYS: SkillKey[] = [
  'stealth',
  'ice_block',
  'root_orb',
  'blink',
  'detonate',
  'swap',
  'meteor',
];
export const DEFAULT_BOT_DIFFICULTY: BotDifficulty = 'medium';

export const POWERUP_META: Record<
  PowerupKind,
  { name: string; shortLabel: string; description: string; color: string }
> = {
  heal: {
    name: 'Heal',
    shortLabel: 'HEAL',
    description: `Instantly restores +${POWERUP_HEAL_AMOUNT} HP.`,
    color: '#4ade80',
  },
  gigantism: {
    name: 'Gigantism',
    shortLabel: 'GIANT',
    description: 'Bigger hitbox and bigger fireballs for 20s.',
    color: '#fb923c',
  },
  dwarfism: {
    name: 'Dwarfism',
    shortLabel: 'DWARF',
    description: 'Smaller hitbox and slightly faster movement for 20s.',
    color: '#38bdf8',
  },
};

export function createDefaultEnabledModifiers(): Record<ToggleableModifier, boolean> {
  return {
    meteor_shower: true,
    sudden_death: true,
    lava_balls: true,
    felhound_arena: true,
    bushes: true,
    mayhem: true,
  };
}

export function createDefaultEnabledPowerups(): Record<PowerupKind, boolean> {
  return {
    heal: true,
    gigantism: true,
    dwarfism: true,
  };
}

export function createDefaultEnabledSkills(): Record<SkillKey, boolean> {
  return {
    stealth: true,
    ice_block: true,
    root_orb: true,
    blink: true,
    detonate: true,
    swap: true,
    meteor: true,
  };
}

export function createDefaultMatchOptions(): MatchOptions {
  return {
    modifiersEnabled: false,
    modifierChance: DEFAULT_MODIFIER_CHANCE,
    enabledModifiers: createDefaultEnabledModifiers(),
    chaosMutatorsEnabled: false,
    chaosMutatorChance: DEFAULT_CHAOS_MUTATOR_CHANCE,
    enabledChaosMutators: createDefaultEnabledChaosMutators(),
    powerupsEnabled: false,
    enabledPowerups: createDefaultEnabledPowerups(),
    skillsEnabled: false,
    enabledSkills: createDefaultEnabledSkills(),
    underdogMode: false,
    rebalance1v1: false,
    botDifficulty: DEFAULT_BOT_DIFFICULTY,
    enabledEscalationCards: createDefaultEnabledEscalationCards(),
  };
}

export function normalizeMatchOptions(raw?: Partial<MatchOptions>): MatchOptions {
  const defaults = createDefaultMatchOptions();
  const chance =
    typeof raw?.modifierChance === 'number' && Number.isFinite(raw.modifierChance)
      ? Math.max(0, Math.min(100, Math.round(raw.modifierChance)))
      : DEFAULT_MODIFIER_CHANCE;
  const chaosChance =
    typeof raw?.chaosMutatorChance === 'number' && Number.isFinite(raw.chaosMutatorChance)
      ? Math.max(0, Math.min(100, Math.round(raw.chaosMutatorChance)))
      : DEFAULT_CHAOS_MUTATOR_CHANCE;
  const enabledModifiers = createDefaultEnabledModifiers();
  if (raw?.enabledModifiers) {
    for (const mod of ALL_TOGGLEABLE_MODIFIERS) {
      if (typeof raw.enabledModifiers[mod] === 'boolean') {
        enabledModifiers[mod] = raw.enabledModifiers[mod];
      }
    }
  }
  const enabledChaosMutators = createDefaultEnabledChaosMutators();
  if (raw?.enabledChaosMutators) {
    for (const cm of ALL_CHAOS_MUTATOR_IDS) {
      if (typeof raw.enabledChaosMutators[cm] === 'boolean') {
        enabledChaosMutators[cm] = raw.enabledChaosMutators[cm];
      }
    }
  }
  const enabledSkills = createDefaultEnabledSkills();
  if (raw?.enabledSkills) {
    for (const sk of ALL_SKILL_KEYS) {
      if (typeof raw.enabledSkills[sk] === 'boolean') {
        enabledSkills[sk] = raw.enabledSkills[sk];
      }
    }
  }
  const enabledEscalationCards = createDefaultEnabledEscalationCards();
  if (raw?.enabledEscalationCards) {
    for (const cid of ALL_ESCALATION_CARD_IDS) {
      if (typeof raw.enabledEscalationCards[cid] === 'boolean') {
        enabledEscalationCards[cid] = raw.enabledEscalationCards[cid];
      }
    }
  }
  const botDifficulty: BotDifficulty =
    raw?.botDifficulty === 'easy' || raw?.botDifficulty === 'medium' || raw?.botDifficulty === 'high'
      ? raw.botDifficulty
      : DEFAULT_BOT_DIFFICULTY;
  return {
    modifiersEnabled: raw?.modifiersEnabled ?? defaults.modifiersEnabled,
    modifierChance: chance,
    enabledModifiers,
    chaosMutatorsEnabled: raw?.chaosMutatorsEnabled ?? defaults.chaosMutatorsEnabled,
    chaosMutatorChance: chaosChance,
    enabledChaosMutators,
    powerupsEnabled: raw?.powerupsEnabled ?? defaults.powerupsEnabled,
    enabledPowerups: {
      ...createDefaultEnabledPowerups(),
      ...(raw?.enabledPowerups ?? {}),
    },
    skillsEnabled: raw?.skillsEnabled ?? defaults.skillsEnabled,
    enabledSkills,
    underdogMode: raw?.underdogMode ?? defaults.underdogMode,
    rebalance1v1: raw?.rebalance1v1 ?? defaults.rebalance1v1,
    botDifficulty,
    enabledEscalationCards,
  };
}

export const MODIFIER_META: Record<
  RoundModifier,
  { name: string; shortLabel: string; description: string; color: string }
> = {
  none: {
    name: 'Standard Round',
    shortLabel: '',
    description: '',
    color: '#fbbf24',
  },
  meteor_shower: {
    name: 'Meteor Shower',
    shortLabel: 'METEOR SHOWER',
    description: 'Telegraphed meteors rain down, dealing heavy damage & knockback and leaving lava patches.',
    color: '#fb923c',
  },
  sudden_death: {
    name: 'Sudden Death',
    shortLabel: 'SUDDEN DEATH',
    description: 'Lava closes in rapidly into a tiny final island.',
    color: '#f87171',
  },
  lava_balls: {
    name: 'Lava Balls',
    shortLabel: 'LAVA BALLS',
    description: 'Molten spheres cross the arena—pushing players and supercharging fireballs shot through them.',
    color: '#facc15',
  },
  felhound_arena: {
    name: 'Felhound Hunt',
    shortLabel: 'FELHOUND HUNT',
    description: 'Fireball replaced with Pass Ball while the Felhound stalks you across the shrinking lava arena.',
    color: '#e879f9',
  },
  bushes: {
    name: 'Shadow Bushes',
    shortLabel: 'BUSHES',
    description: 'Outer vertical, inner horizontal & central bushes conceal warlocks. Fireballs briefly burn them; lava destroys them.',
    color: '#4ade80',
  },
  mayhem: {
    name: 'Mayhem',
    shortLabel: 'MAYHEM',
    description: 'Two random map modifiers trigger at the exact same time!',
    color: '#f472b6',
  },
};

// Warlock Skills (Picked at match start or drafted in Escalation)
export const SKILL_SELECT_DURATION = 20;
export const ESCALATION_DRAFT_DURATION = 20;
export const ESCALATION_REVEAL_DURATION = 0.9;
export const STEALTH_DURATION = 3.2;
export const ICE_BLOCK_DURATION = 1.75; // Longer than Reflect Shield; reflects while frozen in place
export const ROOT_ORB_SPEED = 470;
export const ROOT_ORB_MAX_AGE = 0.64; // ~300px limited range
export const ROOT_ORB_RADIUS = 10;
export const ROOT_ZONE_RADIUS = 56;
export const ROOT_ZONE_DURATION = 3.0;
export const BLINK_MAX_RANGE = 245;
export const DETONATE_RADIUS = 108;
export const DETONATE_DMG_RATIO = 0.78;
export const DETONATE_KB_RATIO = 0.85;
export const SWAP_BOLT_SPEED = 660;
export const SWAP_BOLT_MAX_AGE = 0.72;
export const SWAP_BOLT_RADIUS = 10;
export const SKILL_METEOR_TELEGRAPH = 0.85;
export const SKILL_METEOR_RADIUS = 58;
export const SKILL_METEOR_MAX_RANGE = 350;

export const SKILL_DEFS: SkillDefinition[] = [
  {
    key: 'stealth',
    name: 'Shadow Veil',
    shortLabel: 'Stealth',
    cooldown: 14.0,
    summary: 'Turn invisible to enemies for 3.2s to reposition or ambush. Casting a fireball breaks stealth.',
    accent: '#c084fc',
  },
  {
    key: 'ice_block',
    name: 'Glacial Aegis',
    shortLabel: 'Ice Block',
    cooldown: 15.0,
    summary: 'Freeze in place for 1.75s—immune to lava and hazards while reflecting all incoming projectiles.',
    accent: '#67e8f9',
  },
  {
    key: 'root_orb',
    name: 'Snare Orb',
    shortLabel: 'Root Orb',
    cooldown: 11.5,
    summary: 'Fire a short-range orb that erupts into a small 3s root zone on hit or expiration, locking foes in place.',
    accent: '#34d399',
  },
  {
    key: 'blink',
    name: 'Arcane Blink',
    shortLabel: 'Blink',
    cooldown: 11.0,
    summary: 'Instantly teleport up to 245px toward your cursor, clearing knockback momentum and breaking roots.',
    accent: '#a78bfa',
  },
  {
    key: 'detonate',
    name: 'Blast Detonate',
    shortLabel: 'Detonate',
    cooldown: 2.4,
    summary: 'Detonate all of your airborne fireballs on command in fiery AoE knockback shockwaves.',
    accent: '#fb923c',
  },
  {
    key: 'swap',
    name: 'Swap Warp',
    shortLabel: 'Swap Warp',
    cooldown: 12.5,
    summary: 'Fire a fast violet bolt; hitting an enemy instantly swaps both warlocks’ positions.',
    accent: '#d946ef',
  },
  {
    key: 'meteor',
    name: 'Meteor Call',
    shortLabel: 'Meteor Call',
    cooldown: 13.5,
    summary: 'Call a delayed 0.85s telegraphed meteor strike at your cursor for heavy AoE damage and knockback.',
    accent: '#f97316',
  },
];

export function getSkillDef(key: SkillKey | null): SkillDefinition | null {
  if (!key) return null;
  return SKILL_DEFS.find((s) => s.key === key) ?? null;
}

// Fireball Base & Max-Level Perks (Deliberate projectile speeds)
export const FIREBALL_BASE_RADIUS = 13;
export const FIREBALL_BASE_SPEED = 330;
export const FIREBALL_MAX_AGE = 4.0;
export const FIREBALL_BASE_DAMAGE = 16;
export const FIREBALL_BASE_KNOCKBACK = 490;
export const FIREBALL_SPLASH_RADIUS_MULT = 2.9;
export const FIREBALL_SPLASH_MIN_RADIUS = 88;
export const FIREBALL_SPLASH_DMG_RATIO = 0.58;
export const FIREBALL_SPLASH_KB_RATIO = 0.54;
export const FIREBALL_SPLASH_AUTO_RANGE = 470; // Auto-detonates after traveling this far
export const FIREBALL_SPLASH_MAX_FUSE = 1.5; // Max flight seconds before auto-detonation
export const FIREBALL_HOMING_TURN_RATE = 0.65; // Very slight forward-cone homing (rad/s)
export const FIREBALL_ECHO_HOMING_MULT = 0.55; // Reduced homing on Lv 3 Double Cast 2nd ball (0 if 1st ball hits)
export const FIREBALL_DOUBLE_CAST_DELAY = 0.17; // Slight delay before second cast at Lv 3 Haste

// Max-Level Reflect Bonus & Safe Ping-Pong Caps
export const SHIELD_MAX_LV_SPEED_BONUS = 205;
export const SHIELD_MAX_LV_SIZE_MULT = 1.14;
export const REFLECT_MAX_SPEED = 1100;
export const REFLECT_MAX_RADIUS = 54;
export const REFLECT_REBOUNCE_COOLDOWN = 0.11; // Brief lock to prevent 60Hz shield-to-shield traps
export const REFLECT_SIZE_DECAY_MULT = 0.78; // -22% fireball radius on each reflect after the 1st
export const REFLECT_MIN_RADIUS = 7.5; // Dissipate cleanly if shrunk below this radius
export const REFLECT_MAX_VOLLEYS = 5; // Hard cap on consecutive reflects per projectile
export const REFLECT_HITSTOP_COOLDOWN = 0.28; // Min seconds between reflect-triggered hitstop freezes

// Upgrade Level Curves (Index 0 = Base, 1 = Lv1, 2 = Lv2, 3 = Lv3)
export const FIREBALL_RADIUS_BY_LEVEL = [13, 18.5, 25, 33] as const;
export const FIREBALL_SPEED_BY_LEVEL = [330, 385, 440, 505] as const;
export const FIREBALL_CD_BY_LEVEL = [1.75, 1.58, 1.41, 1.25] as const;
export const MAX_HP_BY_LEVEL = [100, 125, 155, 200] as const;
export const EXTRA_LIVES_BY_LEVEL = [0, 0, 0, 1] as const;
export const EXTRA_LIFE_REVIVE_HP_RATIO = [0, 0, 0, 0.5] as const;
export const DASH_CD_BY_LEVEL = [2.15, 1.78, 1.45, 1.15] as const;
export const DASH_DURATION_BY_LEVEL = [0.165, 0.1815, 0.198, 0.2145] as const; // +10% dash range per upgrade level
export const DASH_KNOCKBACK_BY_LEVEL = [500, 585, 675, 770] as const;
export const SHIELD_CD_BY_LEVEL = [4.7, 3.95, 3.3, 2.7] as const;
export const SHIELD_DURATION_BY_LEVEL = [0.62, 0.69, 0.76, 0.84] as const;

export const UPGRADE_PRICES: [number, number, number] = [1, 3, 5];

export const UPGRADE_DEFS: UpgradeDefinition[] = [
  {
    key: 'fireballSize',
    name: 'Fireball Size',
    shortLabel: 'Size',
    description: 'Larger orbs deal heavier damage & overpower smaller shots; max level auto-detonates in a fiery splash blast.',
    prices: [1, 3, 5],
    levelLabels: ['13r · 16 dmg', '18.5r · 21 dmg', '25r · 26 dmg', '33r · 31 dmg · Auto-Splash'],
  },
  {
    key: 'fireballSpeed',
    name: 'Fireball Speed',
    shortLabel: 'Speed',
    description: 'Faster projectiles hit with stronger knockback & clash power; max level adds slight homing.',
    prices: [1, 3, 5],
    levelLabels: ['330 px/s', '385 px/s', '440 px/s', '505 px/s · Homing'],
  },
  {
    key: 'fireballCooldown',
    name: 'Fireball Haste',
    shortLabel: 'Cast CD',
    description: 'Shorter cooldown between casts; max level double-casts a second fireball on every 2nd shot.',
    prices: [1, 3, 5],
    levelLabels: ['1.75s', '1.58s', '1.41s', '1.25s · 2x Every 2nd'],
  },
  {
    key: 'extraLife',
    name: 'Vitality',
    shortLabel: 'Vitality',
    description: 'Increases max health each tier; max level grants bonus HP and 1 extra life reviving at 50% HP.',
    prices: [1, 3, 5],
    levelLabels: ['100 HP', '125 HP', '155 HP', '200 HP + 1 Life (50%)'],
  },
  {
    key: 'dashCooldown',
    name: 'Flame Step',
    shortLabel: 'Dash',
    description: 'Shorter CD, +10% dash range per level & heavier knockback; max level grants dash invuln that cancels hit projectiles.',
    prices: [1, 3, 5],
    levelLabels: ['2.15s · 500 kb', '1.78s · +10% rng · 585 kb', '1.45s · +20% rng · 675 kb', '1.15s · +30% rng · Phase'],
  },
  {
    key: 'shieldCooldown',
    name: 'Aegis Reflex',
    shortLabel: 'Shield',
    description: 'Faster reflect recharge & wider parry window; max level supercharges reflected speed and size.',
    prices: [1, 3, 5],
    levelLabels: ['4.70s / 0.62s', '3.95s / 0.69s', '3.30s / 0.76s', '2.70s / 0.84s · +Spd/Size'],
  },
];

export const PLAYER_PALETTES = [
  { color: '#ef4444', accent: '#fca5a5', label: 'Crimson' },
  { color: '#38bdf8', accent: '#bae6fd', label: 'Azure' },
  { color: '#22c55e', accent: '#bbf7d0', label: 'Fel' },
  { color: '#c084fc', accent: '#f3e8ff', label: 'Amethyst' },
  { color: '#facc15', accent: '#fef08a', label: 'Solar' },
  { color: '#ec4899', accent: '#fbcfe8', label: 'Magenta' },
  { color: '#2dd4bf', accent: '#99f6e4', label: 'Turquoise' },
  { color: '#e2e8f0', accent: '#ffffff', label: 'Frost' },
] as const;

export const BOT_NAMES = [
  'Malakar',
  'Vespera',
  'Ignis',
  'Thalor',
  'Nyxara',
  'Kaelen',
  'Morgath',
  'Sylvara',
] as const;

export function createDefaultUpgrades(): UpgradeLevels {
  return {
    fireballSize: 0,
    fireballSpeed: 0,
    fireballCooldown: 0,
    extraLife: 0,
    dashCooldown: 0,
    shieldCooldown: 0,
  };
}

export function getUpgradePrice(key: UpgradeKey, currentLevel: number): number | null {
  const def = UPGRADE_DEFS.find((u) => u.key === key);
  if (!def || currentLevel >= 3) return null;
  return def.prices[currentLevel];
}

export function canPlayerAffordAnyUpgrade(player: Pick<PlayerState, 'gold' | 'upgrades'>): boolean {
  for (const def of UPGRADE_DEFS) {
    const price = getUpgradePrice(def.key, player.upgrades[def.key]);
    if (price !== null && player.gold >= price) {
      return true;
    }
  }
  return false;
}

export function getProjectileDamage(radius: number): number {
  const scale = radius / FIREBALL_BASE_RADIUS;
  return Math.round(FIREBALL_BASE_DAMAGE * Math.pow(scale, 0.72));
}

export function getProjectileKnockback(radius: number, speed: number): number {
  const sizeScale = radius / FIREBALL_BASE_RADIUS;
  const speedScale = Math.max(0.75, Math.min(2.6, speed / FIREBALL_BASE_SPEED));
  return FIREBALL_BASE_KNOCKBACK * Math.pow(sizeScale, 0.56) * Math.pow(speedScale, 0.56);
}

export function getProjectileClashPower(radius: number, speed: number, supercharged: boolean): number {
  const speedFactor = 0.6 + 0.4 * (speed / FIREBALL_BASE_SPEED);
  return radius * speedFactor * (supercharged ? 1.18 : 1.0);
}
