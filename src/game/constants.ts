import { PlayerState, UpgradeDefinition, UpgradeKey, UpgradeLevels } from './types';

export const FIXED_DT = 1 / 60;
export const MAX_PLAYERS = 4;

// Arena Geometry (world coordinates centered at 0,0) — Larger play area & faster shrink
export const ARENA_INITIAL_RADIUS = 435;
export const ARENA_MIN_RADIUS = 290;
export const ARENA_SHRINK_DURATION = 31; // Faster continuous shrink from max to min
export const FELHOUND_ARENA_RADIUS = 510; // Spacious circular arena for wide Felhound kiting
export const FELHOUND_DEFAULT_WINS = 3;
export const SHOP_DURATION = 35; // Longer shop window; auto-starts once everyone spends gold or readies
export const SHOP_AUTO_START_GRACE = 0.85; // Brief grace beat after final purchase/ready

// Hungry Hungry Felhound Tuning (Drift + Straight-Line Charge + Wall Reset + Rising Base Speed)
export const FELHOUND_RADIUS = 26;
export const FELHOUND_BASE_SPEED = 165; // Initial base speed (slower than player 248 walk speed)
export const FELHOUND_BASE_SPEED_PER_SEC = 4.2; // Base speed gradually rises over time
export const FELHOUND_MAX_BASE_SPEED = 325;
export const FELHOUND_DRIFT_ACCEL = 28; // Steady speed buildup while kiting/turning
export const FELHOUND_STRAIGHT_ACCEL = 128; // Rapid surge when charging in a straight line
export const FELHOUND_LATERAL_ACCEL = 580; // Drift grip at lower speeds
export const FELHOUND_MIN_TURN_RATE = 1.65; // Floor turn rate (rad/s) so hound never gets stuck orbiting the wall
export const FELHOUND_HIGH_SPEED_TURN_BONUS = 1.25; // Extra turn pull at high speeds to whip back toward player
export const FELHOUND_MAX_SPEED = 560;
export const FELHOUND_DASH_CD_MULT = 1.32; // Slightly longer dash cooldown in Felhound mode
export const FELHOUND_SHIELD_CD_MULT = 1.28; // Slightly longer shield cooldown in Felhound mode
export const BALL_RADIUS = 11.5;
export const BALL_THROW_SPEED = 660;
export const BALL_THROW_GRACE = 0.28; // Prevents instant self-recatch on throw
export const BALL_PASS_COOLDOWN = 0.45; // Brief hold moment before passing again

// Player Physics
export const PLAYER_RADIUS = 19;
export const PLAYER_BASE_HP = 100;
export const PLAYER_MOVE_ACCEL = 1800;
export const PLAYER_MAX_SPEED = 248;
export const PLAYER_FRICTION = 5.4;
export const PLAYER_KNOCKBACK_FRICTION = 2.6;
export const DASH_SPEED = 560;
export const DASH_DURATION = 0.135;
export const DASH_INVULN_MAX_DURATION = 0.5;

// Combat & Lava (Lava is significantly deadlier!)
export const LAVA_DPS = 68;
export const LAVA_TICK_SOUND_INTERVAL = 0.26;
export const LAST_HIT_CREDIT_WINDOW = 6.0;
export const ROUND_BASE_GOLD = 3;
export const KILL_GOLD_REWARD = 1;

// Fireball Base & Max-Level Perks
export const FIREBALL_BASE_RADIUS = 13;
export const FIREBALL_BASE_SPEED = 445;
export const FIREBALL_MAX_AGE = 3.0;
export const FIREBALL_BASE_DAMAGE = 16;
export const FIREBALL_BASE_KNOCKBACK = 490;
export const FIREBALL_SPLASH_RADIUS_MULT = 2.9;
export const FIREBALL_SPLASH_MIN_RADIUS = 84;
export const FIREBALL_SPLASH_DMG_RATIO = 0.58;
export const FIREBALL_SPLASH_KB_RATIO = 0.54;
export const FIREBALL_HOMING_TURN_RATE = 0.65; // Very slight forward-cone homing (rad/s)
export const FIREBALL_DOUBLE_CAST_DELAY = 0.145; // Slight delay before second cast at Lv 3 Haste

// Max-Level Reflect Bonus & Safe Ping-Pong Caps
export const SHIELD_MAX_LV_SPEED_BONUS = 260;
export const SHIELD_MAX_LV_SIZE_MULT = 1.14;
export const REFLECT_MAX_SPEED = 1380;
export const REFLECT_MAX_RADIUS = 40;

// Upgrade Level Curves (Index 0 = Base, 1 = Lv1, 2 = Lv2, 3 = Lv3)
export const FIREBALL_RADIUS_BY_LEVEL = [13, 18.5, 25, 33] as const;
export const FIREBALL_SPEED_BY_LEVEL = [445, 515, 590, 670] as const;
export const FIREBALL_CD_BY_LEVEL = [1.45, 1.20, 0.98, 0.78] as const;
export const MAX_HP_BY_LEVEL = [100, 125, 155, 200] as const;
export const EXTRA_LIVES_BY_LEVEL = [0, 0, 0, 1] as const;
export const EXTRA_LIFE_REVIVE_HP_RATIO = [0, 0, 0, 0.5] as const;
export const DASH_CD_BY_LEVEL = [2.75, 2.25, 1.85, 1.48] as const;
export const DASH_DURATION_BY_LEVEL = [0.135, 0.155, 0.175, 0.2] as const;
export const DASH_KNOCKBACK_BY_LEVEL = [500, 585, 675, 770] as const;
export const SHIELD_CD_BY_LEVEL = [4.7, 3.95, 3.3, 2.7] as const;
export const SHIELD_DURATION_BY_LEVEL = [0.62, 0.69, 0.76, 0.84] as const;

export const UPGRADE_PRICES: [number, number, number] = [1, 3, 5];

export const UPGRADE_DEFS: UpgradeDefinition[] = [
  {
    key: 'fireballSize',
    name: 'Fireball Size',
    shortLabel: 'Size',
    description: 'Larger orbs deal heavier damage & overpower smaller shots; max level explodes with splash damage.',
    prices: [1, 3, 5],
    levelLabels: ['13r · 16 dmg', '18.5r · 21 dmg', '25r · 26 dmg', '33r · 31 dmg · Splash'],
  },
  {
    key: 'fireballSpeed',
    name: 'Fireball Speed',
    shortLabel: 'Speed',
    description: 'Faster projectiles hit with much stronger knockback & clash power; max level adds slight homing.',
    prices: [1, 3, 5],
    levelLabels: ['445 px/s', '515 px/s', '590 px/s', '670 px/s · Homing'],
  },
  {
    key: 'fireballCooldown',
    name: 'Fireball Haste',
    shortLabel: 'Cast CD',
    description: 'Shorter cooldown between casts; max level double-casts a second fireball after a slight delay.',
    prices: [1, 3, 5],
    levelLabels: ['1.45s', '1.20s', '0.98s', '0.78s · Double Cast'],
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
    description: 'Shorter CD, longer dash & heavier knockback; max level grants dash invuln that cancels hit projectiles.',
    prices: [1, 3, 5],
    levelLabels: ['2.75s · 500 kb', '2.25s · +15% · 585 kb', '1.85s · +30% · 675 kb', '1.48s · +48% · Phase'],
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
] as const;

export const BOT_NAMES = ['Malakar', 'Vespera', 'Ignis', 'Thalor'] as const;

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
  return FIREBALL_BASE_KNOCKBACK * Math.pow(sizeScale, 0.56) * Math.pow(speedScale, 0.78);
}

export function getProjectileClashPower(radius: number, speed: number, supercharged: boolean): number {
  const speedFactor = 0.6 + 0.4 * (speed / FIREBALL_BASE_SPEED);
  return radius * speedFactor * (supercharged ? 1.18 : 1.0);
}
