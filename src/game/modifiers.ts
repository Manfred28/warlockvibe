import {
  ALL_POWERUP_KINDS,
  ALL_TOGGLEABLE_MODIFIERS,
  ARENA_INITIAL_RADIUS,
  BASE_ROUND_MODIFIERS,
  getPlayerRadiusForBuff,
  LAVA_BALL_CONTACT_DPS,
  LAVA_BALL_PUSH_FORCE,
  LAVA_TICK_SOUND_INTERVAL,
  METEOR_TELEGRAPH_TIME,
  POWERUP_BUFF_DURATION,
  POWERUP_DESPAWN_TIME,
  POWERUP_HEAL_AMOUNT,
  POWERUP_MAX_ON_ARENA,
  POWERUP_META,
  POWERUP_MIN_PLAYER_DIST,
  POWERUP_RADIUS,
  POWERUP_SPAWN_INTERVAL_MAX,
  POWERUP_SPAWN_INTERVAL_MIN,
} from './constants';
import {
  BaseRoundModifier,
  BushSegment,
  LavaBallEntity,
  LavaPatch,
  MeteorStrike,
  Particle,
  PlayerState,
  PowerupKind,
  PowerupPickup,
  RoundModifier,
  Shockwave,
  SoundCue,
  ToggleableModifier,
} from './types';

export interface ModifierRollResult {
  activeModifiers: RoundModifier[];
  mayhemTriggered: boolean;
}

/**
 * Modular round map-modifier roller honoring modifierChance, individual map modifier toggles,
 * and Mayhem (2 concurrent base map modifiers). Powerups are toggled independently.
 */
export function rollRoundModifiers(params: {
  modifiersEnabled: boolean;
  modifierChance: number;
  enabledModifiers: Record<ToggleableModifier, boolean>;
}): ModifierRollResult {
  const { modifiersEnabled, modifierChance, enabledModifiers } = params;
  if (!modifiersEnabled || modifierChance <= 0) {
    return { activeModifiers: [], mayhemTriggered: false };
  }

  const isModSelectable = (m: ToggleableModifier) => Boolean(enabledModifiers[m]);

  const enabledPool = ALL_TOGGLEABLE_MODIFIERS.filter(isModSelectable);
  if (enabledPool.length === 0 || Math.random() * 100 >= modifierChance) {
    return { activeModifiers: [], mayhemTriggered: false };
  }

  const picked = enabledPool[Math.floor(Math.random() * enabledPool.length)];
  if (picked === 'mayhem') {
    let basePool = BASE_ROUND_MODIFIERS.filter(isModSelectable);
    if (basePool.length < 2) {
      basePool = [...BASE_ROUND_MODIFIERS];
    }
    if (basePool.length < 2) {
      return { activeModifiers: basePool.slice(0, 1), mayhemTriggered: false };
    }
    const shuffled = [...basePool].sort(() => Math.random() - 0.5);
    return { activeModifiers: [shuffled[0], shuffled[1]], mayhemTriggered: true };
  }

  return { activeModifiers: [picked], mayhemTriggered: false };
}

/**
 * Generates rectangular bush segments scaled proportionally to the current initial arena radius.
 * Works cleanly across 4P, 6P, 8P, and 1v1 Rebalance (-30%) map sizes.
 */
export function generateBushLayout(
  arenaInitialRadius: number,
  nextId: () => number
): BushSegment[] {
  const bushes: BushSegment[] = [];
  const scale = arenaInitialRadius / ARENA_INITIAL_RADIUS;
  const hedgeThickness = Math.max(46, Math.round(78 * Math.min(1, scale)));

  const verticalYs = [-106, 0, 106].map((v) => Math.round(v * scale));
  const vertHeight = Math.round(106 * scale);
  for (const bx of [-300, 300].map((v) => Math.round(v * scale))) {
    for (const by of verticalYs) {
      bushes.push({
        id: nextId(),
        x: bx,
        y: by,
        width: hedgeThickness,
        height: vertHeight,
        state: 'intact',
        stateTimer: 0,
        maxTimer: 0,
        burnedBy: null,
      });
    }
  }

  const horizontalXs = [-104, 0, 104].map((v) => Math.round(v * scale));
  const horizWidth = Math.round(104 * scale);
  for (const by of [-158, 158].map((v) => Math.round(v * scale))) {
    for (const bx of horizontalXs) {
      bushes.push({
        id: nextId(),
        x: bx,
        y: by,
        width: horizWidth,
        height: hedgeThickness,
        state: 'intact',
        stateTimer: 0,
        maxTimer: 0,
        burnedBy: null,
      });
    }
  }

  // Single central bush in the middle of the map
  const centerSize = Math.max(54, Math.round(86 * Math.min(1.15, scale)));
  bushes.push({
    id: nextId(),
    x: 0,
    y: 0,
    width: centerSize,
    height: centerSize,
    state: 'intact',
    stateTimer: 0,
    maxTimer: 0,
    burnedBy: null,
  });

  return bushes;
}

export interface ModifierStepContext {
  tick: number;
  dt: number;
  arenaRadius: number;
  arenaMaxRadius: number;
  players: PlayerState[];
  meteors: MeteorStrike[];
  lavaPatches: LavaPatch[];
  lavaBalls: LavaBallEntity[];
  powerups: PowerupPickup[];
  particles: Particle[];
  shockwaves: Shockwave[];
  powerupsEnabled: boolean;
  enabledPowerups: Record<PowerupKind, boolean>;
  lavaSoundAccum: Map<string, number>;
  meteorSpawnTimer: number;
  lavaBallSpawnTimer: number;
  powerupSpawnTimer: number;
  hasModifier: (mod: BaseRoundModifier) => boolean;
  nextHazardId: () => number;
  detonateMeteor: (m: MeteorStrike) => void;
  handlePlayerDeath: (victim: PlayerState, killerId: string | null, byLava: boolean) => void;
  emitSound: (cue: SoundCue) => void;
  spawnBurst: (x: number, y: number, count: number, color: string, speed: number, radius: number) => void;
  spawnFloatingText: (x: number, y: number, text: string, color: string, scale?: number) => void;
}

export interface ModifierTimerUpdates {
  meteorSpawnTimer: number;
  lavaBallSpawnTimer: number;
  powerupSpawnTimer: number;
}

/**
 * Steps all modular environmental modifiers (Lava Patches, Meteor Shower, Lava Balls, Powerups).
 * Uses distance-squared early-outs and scales particle density for high player counts (6–8P).
 */
export function stepModularHazardsAndPowerups(ctx: ModifierStepContext): ModifierTimerUpdates {
  const { dt, players } = ctx;
  const highPlayerCount = players.length > 4;
  let { meteorSpawnTimer, lavaBallSpawnTimer, powerupSpawnTimer } = ctx;

  // 1. Decay Lava Patches
  const patchParticleMod = highPlayerCount ? 9 : 5;
  for (let i = ctx.lavaPatches.length - 1; i >= 0; i--) {
    const patch = ctx.lavaPatches[i];
    patch.life -= dt;
    if (patch.life <= 0) {
      ctx.lavaPatches.splice(i, 1);
      continue;
    }
    if (ctx.tick % patchParticleMod === 0 && ctx.particles.length < 220) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * patch.radius * 0.85;
      ctx.particles.push({
        x: patch.x + Math.cos(a) * r,
        y: patch.y + Math.sin(a) * r,
        vx: (Math.random() - 0.5) * 24,
        vy: -30 - Math.random() * 45,
        radius: 2 + Math.random() * 2.5,
        color: Math.random() < 0.5 ? '#fb923c' : '#fde047',
        alpha: 0.85,
        life: 0.32,
        maxLife: 0.32,
      });
    }
  }

  // 2. Meteor Shower modifier
  if (ctx.hasModifier('meteor_shower')) {
    meteorSpawnTimer -= dt;
    if (meteorSpawnTimer <= 0 && ctx.meteors.length < 4) {
      meteorSpawnTimer = 1.65 + Math.random() * 0.9;
      let aliveCount = 0;
      for (let i = 0; i < players.length; i++) {
        if (players[i].alive) aliveCount++;
      }
      let mx = 0;
      let my = 0;
      if (aliveCount > 0 && Math.random() < 0.4) {
        let pickIdx = Math.floor(Math.random() * aliveCount);
        let target: PlayerState | null = null;
        for (let i = 0; i < players.length; i++) {
          if (!players[i].alive) continue;
          if (pickIdx === 0) {
            target = players[i];
            break;
          }
          pickIdx--;
        }
        if (target) {
          const jitterA = Math.random() * Math.PI * 2;
          const jitterR = Math.random() * 75;
          mx = target.x + Math.cos(jitterA) * jitterR;
          my = target.y + Math.sin(jitterA) * jitterR;
          const dSq = mx * mx + my * my;
          const clampR = Math.max(40, ctx.arenaRadius * 0.92);
          if (dSq > clampR * clampR) {
            const invD = clampR / Math.sqrt(dSq);
            mx *= invD;
            my *= invD;
          }
        }
      } else {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * Math.max(50, ctx.arenaRadius * 0.9);
        mx = Math.cos(a) * r;
        my = Math.sin(a) * r;
      }
      const radius = 30 + Math.random() * 24;
      ctx.meteors.push({
        id: ctx.nextHazardId(),
        x: mx,
        y: my,
        radius,
        timer: METEOR_TELEGRAPH_TIME,
        maxTimer: METEOR_TELEGRAPH_TIME,
      });
    }
  }

  for (let i = ctx.meteors.length - 1; i >= 0; i--) {
    const m = ctx.meteors[i];
    m.timer -= dt;
    if (m.timer <= 0) {
      ctx.detonateMeteor(m);
      ctx.meteors.splice(i, 1);
    }
  }

  // 3. Lava Balls modifier
  if (ctx.hasModifier('lava_balls')) {
    lavaBallSpawnTimer -= dt;
    if (lavaBallSpawnTimer <= 0 && ctx.lavaBalls.length < 4) {
      lavaBallSpawnTimer = 2.35 + Math.random() * 1.1;
      const entryAngle = Math.random() * Math.PI * 2;
      const spawnR = ctx.arenaMaxRadius + 85;
      const sx = Math.cos(entryAngle) * spawnR;
      const sy = Math.sin(entryAngle) * spawnR;

      const chordAngle = Math.random() * Math.PI * 2;
      const chordDist = Math.random() * Math.max(40, ctx.arenaRadius * 0.68);
      const tx = Math.cos(chordAngle) * chordDist;
      const ty = Math.sin(chordAngle) * chordDist;
      const dirAngle = Math.atan2(ty - sy, tx - sx);
      const speed = 185 + Math.random() * 70;
      const radius = 26 + Math.random() * 10;

      ctx.lavaBalls.push({
        id: ctx.nextHazardId(),
        x: sx,
        y: sy,
        vx: Math.cos(dirAngle) * speed,
        vy: Math.sin(dirAngle) * speed,
        radius,
        age: 0,
        maxAge: 9.0,
      });
    }
  }

  const lbParticleMod = highPlayerCount ? 4 : 2;
  const maxLbDistSq = (ctx.arenaMaxRadius + 260) * (ctx.arenaMaxRadius + 260);
  for (let i = ctx.lavaBalls.length - 1; i >= 0; i--) {
    const lb = ctx.lavaBalls[i];
    lb.age += dt;
    lb.x += lb.vx * dt;
    lb.y += lb.vy * dt;

    if (ctx.tick % lbParticleMod === 0 && ctx.particles.length < 220) {
      ctx.particles.push({
        x: lb.x + (Math.random() - 0.5) * lb.radius * 1.2,
        y: lb.y + (Math.random() - 0.5) * lb.radius * 1.2,
        vx: -lb.vx * 0.25 + (Math.random() - 0.5) * 45,
        vy: -lb.vy * 0.25 + (Math.random() - 0.5) * 45,
        radius: 3 + Math.random() * 3.2,
        color: Math.random() < 0.45 ? '#fde047' : '#f97316',
        alpha: 0.9,
        life: 0.34,
        maxLife: 0.34,
      });
    }

    const lbSpd = Math.hypot(lb.vx, lb.vy) || 1;
    const lbDirX = lb.vx / lbSpd;
    const lbDirY = lb.vy / lbSpd;

    for (let pi = 0; pi < players.length; pi++) {
      const p = players[pi];
      if (!p.alive || p.invulnTimer > 0 || p.dashInvulnTimer > 0 || p.iceBlockTimer > 0) continue;
      const dx = p.x - lb.x;
      const dy = p.y - lb.y;
      const hitDist = lb.radius + p.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq <= hitDist * hitDist) {
        const dist = Math.sqrt(distSq);
        const nx = dist > 0.01 ? dx / dist : lbDirX;
        const ny = dist > 0.01 ? dy / dist : lbDirY;

        p.hp -= LAVA_BALL_CONTACT_DPS * dt;
        p.hitFlashTimer = Math.max(p.hitFlashTimer, 0.08);
        p.dashTimer = 0;

        p.vx += (lbDirX * 0.72 + nx * 0.28) * LAVA_BALL_PUSH_FORCE * dt;
        p.vy += (lbDirY * 0.72 + ny * 0.28) * LAVA_BALL_PUSH_FORCE * dt;

        const overlap = hitDist - dist;
        if (overlap > 0) {
          p.x += (nx * 0.65 + lbDirX * 0.35) * overlap * 0.45;
          p.y += (ny * 0.65 + lbDirY * 0.35) * overlap * 0.45;
        }

        const accum = (ctx.lavaSoundAccum.get(p.id) ?? 0) + dt;
        if (accum >= LAVA_TICK_SOUND_INTERVAL) {
          ctx.lavaSoundAccum.set(p.id, 0);
          ctx.emitSound('lavaTick');
        } else {
          ctx.lavaSoundAccum.set(p.id, accum);
        }

        if (p.hp <= 0) {
          ctx.handlePlayerDeath(p, p.lastDamagedBy, true);
        }
      }
    }

    if (lb.age >= lb.maxAge || lb.x * lb.x + lb.y * lb.y > maxLbDistSq) {
      ctx.lavaBalls.splice(i, 1);
    }
  }

  // 4. Independent Powerups (Heal, Gigantism, Dwarfism) — separate from Map Modifiers
  if (ctx.powerupsEnabled) {
    const enabledKinds: PowerupKind[] = [];
    for (let i = 0; i < ALL_POWERUP_KINDS.length; i++) {
      const k = ALL_POWERUP_KINDS[i];
      if (ctx.enabledPowerups[k]) enabledKinds.push(k);
    }

    if (enabledKinds.length > 0) {
      powerupSpawnTimer -= dt;
      if (powerupSpawnTimer <= 0 && ctx.powerups.length < POWERUP_MAX_ON_ARENA) {
        const kind = enabledKinds[Math.floor(Math.random() * enabledKinds.length)];
        const maxSpawnR = Math.max(36, ctx.arenaRadius * 0.78);
        const minPlayerDist = Math.min(
          POWERUP_MIN_PLAYER_DIST,
          Math.max(64, ctx.arenaRadius * 0.42)
        );
        const minPlayerDistSq = minPlayerDist * minPlayerDist;

        let foundSpot = false;
        let px = 0;
        let py = 0;
        for (let attempt = 0; attempt < 24; attempt++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * maxSpawnR;
          const cx = Math.cos(a) * r;
          const cy = Math.sin(a) * r;
          let tooClose = false;

          // Keep a minimum fair distance from every alive player
          for (let pi = 0; pi < players.length; pi++) {
            const pl = players[pi];
            if (!pl.alive) continue;
            const ddx = pl.x - cx;
            const ddy = pl.y - cy;
            if (ddx * ddx + ddy * ddy < minPlayerDistSq) {
              tooClose = true;
              break;
            }
          }

          if (!tooClose) {
            for (let j = 0; j < ctx.powerups.length; j++) {
              const ex = ctx.powerups[j];
              const ddx = ex.x - cx;
              const ddy = ex.y - cy;
              if (ddx * ddx + ddy * ddy < 72 * 72) {
                tooClose = true;
                break;
              }
            }
          }

          if (!tooClose) {
            for (let j = 0; j < ctx.lavaPatches.length; j++) {
              const lp = ctx.lavaPatches[j];
              const ddx = lp.x - cx;
              const ddy = lp.y - cy;
              const lim = lp.radius + POWERUP_RADIUS + 12;
              if (ddx * ddx + ddy * ddy < lim * lim) {
                tooClose = true;
                break;
              }
            }
          }

          if (!tooClose) {
            px = cx;
            py = cy;
            foundSpot = true;
            break;
          }
        }

        if (foundSpot) {
          powerupSpawnTimer =
            POWERUP_SPAWN_INTERVAL_MIN +
            Math.random() * (POWERUP_SPAWN_INTERVAL_MAX - POWERUP_SPAWN_INTERVAL_MIN);
          ctx.powerups.push({
            id: ctx.nextHazardId(),
            kind,
            x: px,
            y: py,
            radius: POWERUP_RADIUS,
            age: 0,
            maxAge: POWERUP_DESPAWN_TIME,
          });
          ctx.spawnBurst(px, py, 10, POWERUP_META[kind].color, 110, 2.8);
        } else {
          // Arena is currently too crowded around players; retry shortly rather than spawning unfairly close
          powerupSpawnTimer = 1.2;
        }
      }
    }
  }

  // Update & pickup active Powerups
  for (let i = ctx.powerups.length - 1; i >= 0; i--) {
    const pu = ctx.powerups[i];
    pu.age += dt;
    const safeLim = Math.max(0, ctx.arenaRadius - pu.radius * 0.5);
    if (pu.age >= pu.maxAge || pu.x * pu.x + pu.y * pu.y > safeLim * safeLim) {
      ctx.powerups.splice(i, 1);
      continue;
    }

    let picked = false;
    for (let pi = 0; pi < players.length; pi++) {
      const p = players[pi];
      if (!p.alive || p.iceBlockTimer > 0) continue;
      const dx = p.x - pu.x;
      const dy = p.y - pu.y;
      const pickLim = p.radius + pu.radius + 4;
      if (dx * dx + dy * dy <= pickLim * pickLim) {
        applyPowerupPickup(p, pu, ctx);
        picked = true;
        break;
      }
    }
    if (picked) {
      ctx.powerups.splice(i, 1);
    }
  }

  return { meteorSpawnTimer, lavaBallSpawnTimer, powerupSpawnTimer };
}

function applyPowerupPickup(
  p: PlayerState,
  pu: PowerupPickup,
  ctx: ModifierStepContext
): void {
  const meta = POWERUP_META[pu.kind];
  ctx.emitSound('goldenOrb');
  ctx.spawnBurst(pu.x, pu.y, 18, meta.color, 190, 3.6);
  ctx.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: p.radius + 4,
    maxRadius: p.radius + 54,
    color: meta.color,
    lineWidth: 3,
    alpha: 0.92,
  });

  if (pu.kind === 'heal') {
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + POWERUP_HEAL_AMOUNT);
    const gained = Math.round(p.hp - before);
    ctx.spawnFloatingText(
      p.x,
      p.y - 30,
      gained > 0 ? `+${gained} HP` : 'FULL HP',
      meta.color,
      1.15
    );
    return;
  }

  if (pu.kind === 'gigantism') {
    p.sizeBuff = 'gigantism';
    p.sizeBuffTimer = POWERUP_BUFF_DURATION;
    p.radius = getPlayerRadiusForBuff('gigantism');
    ctx.spawnFloatingText(p.x, p.y - 32, 'GIGANTISM (20s)', meta.color, 1.15);
    return;
  }

  if (pu.kind === 'dwarfism') {
    p.sizeBuff = 'dwarfism';
    p.sizeBuffTimer = POWERUP_BUFF_DURATION;
    p.radius = getPlayerRadiusForBuff('dwarfism');
    ctx.spawnFloatingText(p.x, p.y - 32, 'DWARFISM (20s)', meta.color, 1.15);
  }
}
