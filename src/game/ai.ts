import {
  BALL_THROW_SPEED,
  BUSH_PROXIMITY_REVEAL,
  DETONATE_RADIUS,
  FIREBALL_SPEED_BY_LEVEL,
  getUpgradePrice,
  SKILL_METEOR_MAX_RANGE,
  UPGRADE_DEFS,
} from './constants';
import { getEscalationCardDef } from './escalation';
import {
  BotDifficulty,
  BushSegment,
  EscalationCardId,
  FelhoundEntity,
  GamePhase,
  HotPotatoBall,
  LavaBallEntity,
  LavaPatch,
  MeteorStrike,
  PlayerInput,
  PlayerState,
  PowerupPickup,
  Projectile,
  UpgradeKey,
} from './types';

interface BotDifficultyProfile {
  // Aiming & target tracking
  aimLeadFactor: number;
  aimJitterRad: number;
  shotSpreadRad: number;
  targetTrackLagSec: number;
  // Attack cadence
  shootDelayMin: number;
  shootDelayRange: number;
  // Realistic human reaction delays (seconds)
  reactionTimeMin: number;
  reactionTimeMax: number;
  lavaRecoveryDelayMin: number;
  lavaRecoveryDelayMax: number;
  hazardReactionDelay: number;
  felhoundLungeReactMin: number;
  felhoundLungeReactMax: number;
  // Defensive & tactical tendencies (evaluated once per threat)
  shieldReactionChance: number;
  dashReflectChance: number;
  sidestepChance: number;
  hazardWeightMult: number;
  powerupDesire: number;
  skillUseMult: number;
  felhoundShieldChance: number;
  felhoundDashDodgeChance: number;
  felhoundLeadFactor: number;
  felhoundPassDelayAdd: number;
}

export const BOT_DIFFICULTY_PROFILES: Record<BotDifficulty, BotDifficultyProfile> = {
  // Hard (internal key 'high'): roughly matches previous Medium overall strength, now with crisp human-like reflexes
  high: {
    aimLeadFactor: 0.5,
    aimJitterRad: 0.15,
    shotSpreadRad: 0.06,
    targetTrackLagSec: 0.09,
    shootDelayMin: 0.3,
    shootDelayRange: 0.46,
    reactionTimeMin: 0.17,
    reactionTimeMax: 0.25,
    lavaRecoveryDelayMin: 0.16,
    lavaRecoveryDelayMax: 0.26,
    hazardReactionDelay: 0.18,
    felhoundLungeReactMin: 0.15,
    felhoundLungeReactMax: 0.22,
    shieldReactionChance: 0.42,
    dashReflectChance: 0.11,
    sidestepChance: 0.9,
    hazardWeightMult: 0.85,
    powerupDesire: 0.9,
    skillUseMult: 0.72,
    felhoundShieldChance: 0.34,
    felhoundDashDodgeChance: 0.75,
    felhoundLeadFactor: 0.46,
    felhoundPassDelayAdd: 0.0,
  },
  // Medium: balanced human-paced challenge for an average player
  medium: {
    aimLeadFactor: 0.34,
    aimJitterRad: 0.21,
    shotSpreadRad: 0.09,
    targetTrackLagSec: 0.18,
    shootDelayMin: 0.44,
    shootDelayRange: 0.58,
    reactionTimeMin: 0.26,
    reactionTimeMax: 0.38,
    lavaRecoveryDelayMin: 0.28,
    lavaRecoveryDelayMax: 0.44,
    hazardReactionDelay: 0.3,
    felhoundLungeReactMin: 0.22,
    felhoundLungeReactMax: 0.32,
    shieldReactionChance: 0.27,
    dashReflectChance: 0.04,
    sidestepChance: 0.76,
    hazardWeightMult: 0.72,
    powerupDesire: 0.68,
    skillUseMult: 0.5,
    felhoundShieldChance: 0.22,
    felhoundDashDodgeChance: 0.45,
    felhoundLeadFactor: 0.35,
    felhoundPassDelayAdd: 0.2,
  },
  // Easy: approachable, moderate challenge tailored for casual players
  easy: {
    aimLeadFactor: 0.2,
    aimJitterRad: 0.27,
    shotSpreadRad: 0.12,
    targetTrackLagSec: 0.28,
    shootDelayMin: 0.58,
    shootDelayRange: 0.74,
    reactionTimeMin: 0.38,
    reactionTimeMax: 0.54,
    lavaRecoveryDelayMin: 0.44,
    lavaRecoveryDelayMax: 0.66,
    hazardReactionDelay: 0.44,
    felhoundLungeReactMin: 0.3,
    felhoundLungeReactMax: 0.44,
    shieldReactionChance: 0.15,
    dashReflectChance: 0.0,
    sidestepChance: 0.56,
    hazardWeightMult: 0.58,
    powerupDesire: 0.45,
    skillUseMult: 0.32,
    felhoundShieldChance: 0.12,
    felhoundDashDodgeChance: 0.2,
    felhoundLeadFactor: 0.22,
    felhoundPassDelayAdd: 0.4,
  },
};

function randRange(min: number, max: number): number {
  return min + Math.random() * Math.max(0, max - min);
}

interface SeenProjectile {
  sig: string;
  firstSeenAt: number;
  reactDelay: number;
  shieldRoll: number;
  dashReflectRoll: number;
  sidestepRoll: number;
  iceBlockRoll: number;
  sidestepSide: number;
}

interface SeenOwnFireball {
  enteredRangeAt: number;
  delay: number;
  roll: number;
}

interface SeenMeteor {
  seenAt: number;
  delay: number;
  skillRoll: number;
}

interface BotMemory {
  simTime: number;
  lastAlive: boolean;
  strafeDir: number;
  strafeTimer: number;
  shootDelay: number;
  shotSpreadOffset: number;
  orbitDir: number;
  ballHoldTimer: number;
  // Perceived target state (smoothed to simulate human visual tracking lag)
  trackedTargetId: string | null;
  perceivedX: number;
  perceivedY: number;
  perceivedVx: number;
  perceivedVy: number;
  targetAcquiredAt: number;
  targetAcquireDelay: number;
  // Per-threat perception & reaction timers
  seenProjectiles: Map<number, SeenProjectile>;
  seenOwnFireballs: Map<number, SeenOwnFireball>;
  seenMeteors: Map<number, SeenMeteor>;
  lavaExposedTimer: number;
  lavaRecoveryDelay: number;
  rootedExposedTimer: number;
  rootRecoveryDelay: number;
  // Felhound-specific reaction tracking
  felhoundLungeActive: boolean;
  felhoundLungeSeenAt: number;
  felhoundLungeDelay: number;
  felhoundLungeDashRoll: number;
  ballThreatSig: string | null;
  ballThreatSeenAt: number;
  ballThreatDelay: number;
  ballShieldRoll: number;
  ballSidestepSide: number;
  felhoundStealthCloseTimer: number;
  felhoundStealthRoll: number;
}

export class BotController {
  private memory = new Map<string, BotMemory>();

  private getMem(id: string, prof: BotDifficultyProfile): BotMemory {
    let mem = this.memory.get(id);
    if (!mem) {
      mem = {
        simTime: 0,
        lastAlive: true,
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        strafeTimer: 1.0 + Math.random() * 1.4,
        shootDelay: prof.shootDelayMin + Math.random() * prof.shootDelayRange,
        shotSpreadOffset: (Math.random() * 2 - 1) * prof.shotSpreadRad,
        orbitDir: Math.random() < 0.5 ? 1 : -1,
        ballHoldTimer: 0,
        trackedTargetId: null,
        perceivedX: 0,
        perceivedY: 0,
        perceivedVx: 0,
        perceivedVy: 0,
        targetAcquiredAt: 0,
        targetAcquireDelay: 0,
        seenProjectiles: new Map(),
        seenOwnFireballs: new Map(),
        seenMeteors: new Map(),
        lavaExposedTimer: 0,
        lavaRecoveryDelay: randRange(prof.lavaRecoveryDelayMin, prof.lavaRecoveryDelayMax),
        rootedExposedTimer: 0,
        rootRecoveryDelay: randRange(prof.lavaRecoveryDelayMin, prof.lavaRecoveryDelayMax),
        felhoundLungeActive: false,
        felhoundLungeSeenAt: 0,
        felhoundLungeDelay: randRange(prof.felhoundLungeReactMin, prof.felhoundLungeReactMax),
        felhoundLungeDashRoll: 1,
        ballThreatSig: null,
        ballThreatSeenAt: 0,
        ballThreatDelay: randRange(prof.reactionTimeMin, prof.reactionTimeMax),
        ballShieldRoll: 1,
        ballSidestepSide: 1,
        felhoundStealthCloseTimer: 0,
        felhoundStealthRoll: Math.random(),
      };
      this.memory.set(id, mem);
    }
    return mem;
  }

  private resetTransientMemory(mem: BotMemory, prof: BotDifficultyProfile): void {
    mem.seenProjectiles.clear();
    mem.seenOwnFireballs.clear();
    mem.seenMeteors.clear();
    mem.trackedTargetId = null;
    mem.lavaExposedTimer = 0;
    mem.lavaRecoveryDelay = randRange(prof.lavaRecoveryDelayMin, prof.lavaRecoveryDelayMax);
    mem.rootedExposedTimer = 0;
    mem.rootRecoveryDelay = randRange(prof.lavaRecoveryDelayMin, prof.lavaRecoveryDelayMax);
    mem.felhoundLungeActive = false;
    mem.ballThreatSig = null;
    mem.ballHoldTimer = 0;
    mem.felhoundStealthCloseTimer = 0;
    mem.felhoundStealthRoll = Math.random();
    mem.shootDelay = prof.shootDelayMin + Math.random() * prof.shootDelayRange;
  }

  public computeInput(
    bot: PlayerState,
    players: PlayerState[],
    projectiles: Projectile[],
    felhound: FelhoundEntity | null,
    ball: HotPotatoBall | null,
    arenaRadius: number,
    phase: GamePhase,
    dt: number,
    meteors: MeteorStrike[] = [],
    lavaPatches: LavaPatch[] = [],
    lavaBalls: LavaBallEntity[] = [],
    bushes: BushSegment[] = [],
    hasFelhoundModifier = false,
    powerups: PowerupPickup[] = [],
    difficulty: BotDifficulty = 'medium'
  ): PlayerInput {
    const prof = BOT_DIFFICULTY_PROFILES[difficulty] ?? BOT_DIFFICULTY_PROFILES.medium;
    const mem = this.getMem(bot.id, prof);
    mem.simTime += dt;

    if (mem.lastAlive !== bot.alive) {
      mem.lastAlive = bot.alive;
      this.resetTransientMemory(mem, prof);
    }

    mem.strafeTimer -= dt;
    if (mem.strafeTimer <= 0) {
      mem.strafeDir = -mem.strafeDir;
      mem.strafeTimer = 0.85 + Math.random() * 1.5;
    }
    mem.shootDelay = Math.max(0, mem.shootDelay - dt);

    if (phase === 'FELHOUND' || (phase === 'PLAYING' && hasFelhoundModifier)) {
      return this.computeFelhoundInput(
        bot,
        players,
        felhound,
        ball,
        arenaRadius,
        mem,
        dt,
        phase === 'PLAYING',
        meteors,
        lavaPatches,
        lavaBalls,
        bushes,
        prof
      );
    }

    const distFromCenter = Math.hypot(bot.x, bot.y);
    const safeRadius = Math.max(38, arenaRadius - 38);
    const dt60 = dt * 60;

    // Update lava & root reaction timers
    if (distFromCenter > arenaRadius) {
      mem.lavaExposedTimer += dt;
    } else if (distFromCenter < arenaRadius - 6) {
      if (mem.lavaExposedTimer > 0) {
        mem.lavaExposedTimer = 0;
        mem.lavaRecoveryDelay = randRange(prof.lavaRecoveryDelayMin, prof.lavaRecoveryDelayMax);
      }
    }
    if (bot.rootedTimer > 0) {
      mem.rootedExposedTimer += dt;
    } else if (mem.rootedExposedTimer > 0) {
      mem.rootedExposedTimer = 0;
      mem.rootRecoveryDelay = randRange(prof.lavaRecoveryDelayMin, prof.lavaRecoveryDelayMax);
    }

    let moveX = 0;
    let moveY = 0;
    let aimX = 0;
    let aimY = 0;
    let fire = false;
    let dash = false;
    let shield = false;
    let skill = false;

    // 1. Find nearest living visible opponent (respect enemy Stealth and Bush concealment!)
    let target: PlayerState | null = null;
    let bestTargetDist = Infinity;
    for (const p of players) {
      if (p.id === bot.id || !p.alive) continue;
      if (p.stealthTimer > 0 && p.hitFlashTimer <= 0) continue;
      const d = Math.hypot(p.x - bot.x, p.y - bot.y);
      if (
        p.inBush &&
        p.bushRevealTimer <= 0 &&
        p.hitFlashTimer <= 0 &&
        d > BUSH_PROXIMITY_REVEAL
      ) {
        continue;
      }
      if (d < bestTargetDist) {
        bestTargetDist = d;
        target = p;
      }
    }

    // Update smoothed target perception (simulates human tracking lag & target-acquisition beat)
    if (target) {
      if (mem.trackedTargetId !== target.id) {
        mem.trackedTargetId = target.id;
        mem.perceivedX = target.x;
        mem.perceivedY = target.y;
        mem.perceivedVx = target.vx * 0.4;
        mem.perceivedVy = target.vy * 0.4;
        mem.targetAcquiredAt = mem.simTime;
        mem.targetAcquireDelay = randRange(prof.reactionTimeMin * 0.65, prof.reactionTimeMax * 0.8);
      } else {
        const posAlpha = 1 - Math.exp(-dt / Math.max(0.025, prof.targetTrackLagSec * 0.35));
        const velAlpha = 1 - Math.exp(-dt / Math.max(0.03, prof.targetTrackLagSec));
        mem.perceivedX += (target.x - mem.perceivedX) * posAlpha;
        mem.perceivedY += (target.y - mem.perceivedY) * posAlpha;
        mem.perceivedVx += (target.vx - mem.perceivedVx) * velAlpha;
        mem.perceivedVy += (target.vy - mem.perceivedVy) * velAlpha;
      }
    } else {
      mem.trackedTargetId = null;
    }

    // 2. Scan incoming threatening enemy projectiles with realistic perception & reaction time
    let imminentThreat: Projectile | null = null;
    let imminentThreatSeen: SeenProjectile | null = null;
    let imminentTime = Infinity;

    if (mem.seenProjectiles.size > 0) {
      for (const projId of mem.seenProjectiles.keys()) {
        if (!projectiles.some((p) => p.id === projId)) {
          mem.seenProjectiles.delete(projId);
        }
      }
    }

    for (const proj of projectiles) {
      if (proj.ownerId === bot.id) continue;
      const dx = bot.x - proj.x;
      const dy = bot.y - proj.y;
      const pSpeed = Math.hypot(proj.vx, proj.vy);
      if (pSpeed < 10) continue;
      const nx = proj.vx / pSpeed;
      const ny = proj.vy / pSpeed;
      const along = dx * nx + dy * ny;
      if (along < -10) continue;
      const perp = Math.abs(dx * -ny + dy * nx);
      const hitThreshold = bot.radius + proj.radius + 14;
      if (perp < hitThreshold) {
        const tti = along / pSpeed;
        // Start spotting threatening shots as soon as they head toward the bot
        if (tti > 0 && tti < 1.25) {
          const sig = `${proj.ownerId}:${proj.reflectedCount}:${proj.boomerangReturning ? 1 : 0}`;
          let seen = mem.seenProjectiles.get(proj.id);
          if (!seen || seen.sig !== sig) {
            seen = {
              sig,
              firstSeenAt: mem.simTime,
              reactDelay: randRange(prof.reactionTimeMin, prof.reactionTimeMax),
              shieldRoll: Math.random(),
              dashReflectRoll: Math.random(),
              sidestepRoll: Math.random(),
              iceBlockRoll: Math.random(),
              sidestepSide: 0,
            };
            mem.seenProjectiles.set(proj.id, seen);
          }

          const reacted = mem.simTime - seen.firstSeenAt >= seen.reactDelay;
          if (reacted && tti < 0.65 && tti < imminentTime) {
            imminentTime = tti;
            imminentThreat = proj;
            imminentThreatSeen = seen;
          }
        }
      }
    }

    // 3. Lava survival priority (walks inward naturally; emergency Dash waits for human reaction beat)
    if (distFromCenter > arenaRadius - 12) {
      const toCenterX = -bot.x / Math.max(1, distFromCenter);
      const toCenterY = -bot.y / Math.max(1, distFromCenter);
      moveX = toCenterX;
      moveY = toCenterY;
      if (
        bot.dashCd <= 0 &&
        distFromCenter > arenaRadius + 4 &&
        mem.lavaExposedTimer >= mem.lavaRecoveryDelay
      ) {
        dash = true;
      }
    } else if (distFromCenter > safeRadius) {
      const urgency = (distFromCenter - safeRadius) / Math.max(1, arenaRadius - safeRadius);
      moveX += (-bot.x / Math.max(1, distFromCenter)) * (0.9 + urgency * 1.6);
      moveY += (-bot.y / Math.max(1, distFromCenter)) * (0.9 + urgency * 1.6);
    }

    // 4. React to perceived incoming projectile (Reflex Shield or Sidestep)
    if (imminentThreat && imminentThreatSeen) {
      if (
        bot.shieldCd <= 0 &&
        imminentTime < 0.28 &&
        imminentThreatSeen.shieldRoll < prof.shieldReactionChance
      ) {
        shield = true;
        if (target) {
          aimX = mem.perceivedX;
          aimY = mem.perceivedY;
        } else {
          aimX = imminentThreat.x;
          aimY = imminentThreat.y;
        }
        if (
          bot.dashCd <= 0 &&
          distFromCenter < safeRadius * 0.72 &&
          imminentThreatSeen.dashReflectRoll < prof.dashReflectChance
        ) {
          dash = true;
          const dx = aimX - bot.x;
          const dy = aimY - bot.y;
          const len = Math.hypot(dx, dy) || 1;
          moveX = dx / len;
          moveY = dy / len;
        }
      } else if (imminentThreatSeen.sidestepRoll < prof.sidestepChance) {
        const pLen = Math.hypot(imminentThreat.vx, imminentThreat.vy) || 1;
        const perpX = -imminentThreat.vy / pLen;
        const perpY = imminentThreat.vx / pLen;
        if (imminentThreatSeen.sidestepSide === 0) {
          const optA = Math.hypot(bot.x + perpX * 45, bot.y + perpY * 45);
          const optB = Math.hypot(bot.x - perpX * 45, bot.y - perpY * 45);
          imminentThreatSeen.sidestepSide = optA < optB ? 1 : -1;
        }
        moveX += perpX * imminentThreatSeen.sidestepSide * 1.3 * prof.hazardWeightMult;
        moveY += perpY * imminentThreatSeen.sidestepSide * 1.3 * prof.hazardWeightMult;
      }
    }

    // 5. Combat positioning & aiming at target
    if (target) {
      const dx = mem.perceivedX - bot.x;
      const dy = mem.perceivedY - bot.y;
      const dist = Math.hypot(dx, dy) || 1;

      const desiredDist = Math.min(250, Math.max(105, arenaRadius * 0.62));
      if (distFromCenter <= safeRadius) {
        const radialBias = dist > desiredDist ? 0.45 : dist < desiredDist * 0.65 ? -0.45 : 0;
        const nx = dx / dist;
        const ny = dy / dist;
        moveX += nx * radialBias + -ny * mem.strafeDir * 0.65;
        moveY += ny * radialBias + nx * mem.strafeDir * 0.65;
      }

      if (!shield) {
        const projSpeed = FIREBALL_SPEED_BY_LEVEL[bot.upgrades.fireballSpeed];
        const flightTime = Math.min(0.75, dist / projSpeed);
        const jitterAngle =
          Math.sin(mem.simTime * 2.1 + bot.slotIndex * 2.1) * prof.aimJitterRad +
          mem.shotSpreadOffset;
        const predX = mem.perceivedX + mem.perceivedVx * flightTime * prof.aimLeadFactor;
        const predY = mem.perceivedY + mem.perceivedVy * flightTime * prof.aimLeadFactor;
        const baseAngle = Math.atan2(predY - bot.y, predX - bot.x) + jitterAngle;
        aimX = bot.x + Math.cos(baseAngle) * 200;
        aimY = bot.y + Math.sin(baseAngle) * 200;
      }

      const targetReady = mem.simTime - mem.targetAcquiredAt >= mem.targetAcquireDelay;
      if (bot.fireballCd <= 0 && mem.shootDelay <= 0 && targetReady) {
        fire = true;
        mem.shootDelay = prof.shootDelayMin + Math.random() * prof.shootDelayRange;
        mem.shotSpreadOffset = (Math.random() * 2 - 1) * prof.shotSpreadRad;
      }
    } else {
      aimX = 0;
      aimY = 0;
    }

    // 5b. Opportunistically collect nearby safe powerups
    if (powerups.length > 0 && distFromCenter <= safeRadius && !imminentThreat) {
      let bestPu: PowerupPickup | null = null;
      let bestScore = Infinity;
      for (const pu of powerups) {
        if (Math.hypot(pu.x, pu.y) > safeRadius) continue;
        if (pu.kind === 'heal' && bot.hp >= bot.maxHp * 0.92) continue;
        const d = Math.hypot(pu.x - bot.x, pu.y - bot.y);
        const priority = pu.kind === 'heal' && bot.hp < bot.maxHp * 0.65 ? d * 0.55 : d;
        if (d < 220 && priority < bestScore) {
          bestScore = priority;
          bestPu = pu;
        }
      }
      if (bestPu) {
        const dx = bestPu.x - bot.x;
        const dy = bestPu.y - bot.y;
        const len = Math.hypot(dx, dy) || 1;
        moveX += (dx / len) * 1.15 * prof.powerupDesire;
        moveY += (dy / len) * 1.15 * prof.powerupDesire;
      }
    }

    // 6. Dodge modifier hazards (with human perception delay on fresh meteors)
    if (mem.seenMeteors.size > 0) {
      for (const mId of mem.seenMeteors.keys()) {
        if (!meteors.some((m) => m.id === mId)) {
          mem.seenMeteors.delete(mId);
        }
      }
    }

    let inDangerMeteor = false;
    let dangerMeteorSkillAllowed = false;
    for (const m of meteors) {
      const dx = bot.x - m.x;
      const dy = bot.y - m.y;
      const d = Math.hypot(dx, dy);
      if (d < m.radius + bot.radius + 24) {
        let seenM = mem.seenMeteors.get(m.id);
        if (!seenM) {
          seenM = {
            seenAt: mem.simTime,
            delay: prof.hazardReactionDelay * (0.8 + Math.random() * 0.45),
            skillRoll: Math.random(),
          };
          mem.seenMeteors.set(m.id, seenM);
        }
        if (mem.simTime - seenM.seenAt >= seenM.delay) {
          if (m.timer < 0.46) {
            inDangerMeteor = true;
            if (seenM.skillRoll < 0.35 + prof.skillUseMult * 0.65) {
              dangerMeteorSkillAllowed = true;
            }
          }
          const len = d || 1;
          moveX += (dx / len) * 2.1 * prof.hazardWeightMult;
          moveY += (dy / len) * 2.1 * prof.hazardWeightMult;
        }
      }
    }
    for (const lp of lavaPatches) {
      const dx = bot.x - lp.x;
      const dy = bot.y - lp.y;
      const d = Math.hypot(dx, dy);
      if (d < lp.radius + bot.radius + 14) {
        const len = d || 1;
        moveX += (dx / len) * 1.6 * prof.hazardWeightMult;
        moveY += (dy / len) * 1.6 * prof.hazardWeightMult;
      }
    }
    for (const lb of lavaBalls) {
      const dx = bot.x - lb.x;
      const dy = bot.y - lb.y;
      const d = Math.hypot(dx, dy);
      if (d < lb.radius + bot.radius + 45) {
        const len = d || 1;
        moveX += (dx / len) * 1.9 * prof.hazardWeightMult;
        moveY += (dy / len) * 1.9 * prof.hazardWeightMult;
      }
    }
    for (const b of bushes) {
      if (b.state !== 'burning') continue;
      const dx = bot.x - b.x;
      const dy = bot.y - b.y;
      if (
        Math.abs(dx) < b.width * 0.5 + bot.radius + 12 &&
        Math.abs(dy) < b.height * 0.5 + bot.radius + 12
      ) {
        const len = Math.hypot(dx, dy) || 1;
        moveX += (dx / len) * 1.4 * prof.hazardWeightMult;
        moveY += (dy / len) * 1.4 * prof.hazardWeightMult;
      }
    }

    // Prune stale own-fireball detonation trackers
    if (mem.seenOwnFireballs.size > 0) {
      for (const projId of mem.seenOwnFireballs.keys()) {
        if (!projectiles.some((p) => p.id === projId)) {
          mem.seenOwnFireballs.delete(projId);
        }
      }
    }

    // 7. Warlock Skill usage with realistic reaction delays & once-per-event rolls
    if (bot.skill && bot.skillCd <= 0) {
      if (bot.skill === 'blink') {
        const lavaUrgent =
          distFromCenter > arenaRadius + 2 && mem.lavaExposedTimer >= mem.lavaRecoveryDelay;
        const rootUrgent =
          bot.rootedTimer > 0 && mem.rootedExposedTimer >= mem.rootRecoveryDelay;
        if (lavaUrgent || rootUrgent || (inDangerMeteor && dangerMeteorSkillAllowed)) {
          skill = true;
          aimX = 0;
          aimY = 0;
        }
      } else if (bot.skill === 'ice_block') {
        if (
          (inDangerMeteor && dangerMeteorSkillAllowed) ||
          (imminentThreat &&
            imminentThreatSeen &&
            bot.shieldCd > 0.2 &&
            imminentTime < 0.26 &&
            imminentThreatSeen.iceBlockRoll < prof.skillUseMult * 0.85)
        ) {
          skill = true;
        }
      } else if (bot.skill === 'stealth') {
        if (
          target &&
          (bot.hp < bot.maxHp * 0.65 || bestTargetDist > 210) &&
          Math.random() < 0.028 * prof.skillUseMult * dt60
        ) {
          skill = true;
          fire = false;
        }
      } else if (bot.skill === 'root_orb') {
        if (
          target &&
          bestTargetDist < 290 &&
          mem.simTime - mem.targetAcquiredAt >= mem.targetAcquireDelay &&
          Math.random() < 0.036 * prof.skillUseMult * dt60
        ) {
          skill = true;
          aimX = mem.perceivedX + mem.perceivedVx * 0.22 * prof.aimLeadFactor;
          aimY = mem.perceivedY + mem.perceivedVy * 0.22 * prof.aimLeadFactor;
        }
      } else if (bot.skill === 'detonate') {
        if (target) {
          for (const proj of projectiles) {
            if (proj.ownerId !== bot.id || proj.kind !== 'fireball') continue;
            const dToTarget = Math.hypot(proj.x - target.x, proj.y - target.y);
            if (dToTarget <= DETONATE_RADIUS * 0.92) {
              let tracker = mem.seenOwnFireballs.get(proj.id);
              if (!tracker) {
                tracker = {
                  enteredRangeAt: mem.simTime,
                  delay: randRange(prof.reactionTimeMin * 0.45, prof.reactionTimeMax * 0.65),
                  roll: Math.random(),
                };
                mem.seenOwnFireballs.set(proj.id, tracker);
              }
              if (
                mem.simTime - tracker.enteredRangeAt >= tracker.delay &&
                tracker.roll < 0.35 + prof.skillUseMult * 0.6
              ) {
                skill = true;
                break;
              }
            }
          }
        }
      } else if (bot.skill === 'swap') {
        if (
          target &&
          bestTargetDist < 340 &&
          mem.simTime - mem.targetAcquiredAt >= mem.targetAcquireDelay &&
          ((distFromCenter > arenaRadius * 0.88 &&
            mem.lavaExposedTimer >= mem.lavaRecoveryDelay * 0.5 &&
            Math.random() < 0.12 * prof.skillUseMult * dt60) ||
            Math.random() < 0.022 * prof.skillUseMult * dt60)
        ) {
          skill = true;
          aimX = mem.perceivedX + mem.perceivedVx * 0.18 * prof.aimLeadFactor;
          aimY = mem.perceivedY + mem.perceivedVy * 0.18 * prof.aimLeadFactor;
        }
      } else if (bot.skill === 'meteor') {
        if (
          target &&
          bestTargetDist < SKILL_METEOR_MAX_RANGE &&
          mem.simTime - mem.targetAcquiredAt >= mem.targetAcquireDelay &&
          Math.random() < 0.028 * prof.skillUseMult * dt60
        ) {
          skill = true;
          aimX = mem.perceivedX + mem.perceivedVx * 0.55 * prof.aimLeadFactor;
          aimY = mem.perceivedY + mem.perceivedVy * 0.55 * prof.aimLeadFactor;
        }
      }
    }

    const mLen = Math.hypot(moveX, moveY);
    if (mLen > 0.01) {
      moveX /= mLen;
      moveY /= mLen;
    }

    return { moveX, moveY, aimX, aimY, fire, dash, shield, skill };
  }

  private computeFelhoundInput(
    bot: PlayerState,
    players: PlayerState[],
    felhound: FelhoundEntity | null,
    ball: HotPotatoBall | null,
    arenaRadius: number,
    mem: BotMemory,
    dt: number,
    isWarlockArena: boolean,
    meteors: MeteorStrike[] = [],
    lavaPatches: LavaPatch[] = [],
    lavaBalls: LavaBallEntity[] = [],
    bushes: BushSegment[] = [],
    prof: BotDifficultyProfile = BOT_DIFFICULTY_PROFILES.medium
  ): PlayerInput {
    let moveX = 0;
    let moveY = 0;
    let aimX = 0;
    let aimY = 0;
    let fire = false;
    let dash = false;
    let shield = false;
    let skill = false;

    const dt60 = dt * 60;
    const aliveRivals = players.filter((p) => p.id !== bot.id && p.alive);
    const holdingBall = ball?.holderId === bot.id;

    if (holdingBall) {
      mem.ballHoldTimer += dt;
    } else {
      mem.ballHoldTimer = 0;
    }

    // Nearest valid rival to pass to (skip stealthed, frozen, or concealed-in-bush rivals)
    let nearestRival: PlayerState | null = null;
    let nearestRivalDist = Infinity;
    for (const r of aliveRivals) {
      if (isWarlockArena && (r.stealthTimer > 0 || r.iceBlockTimer > 0)) continue;
      const d = Math.hypot(r.x - bot.x, r.y - bot.y);
      if (
        isWarlockArena &&
        r.inBush &&
        r.bushRevealTimer <= 0 &&
        r.hitFlashTimer <= 0 &&
        d > BUSH_PROXIMITY_REVEAL
      ) {
        continue;
      }
      if (d < nearestRivalDist) {
        nearestRivalDist = d;
        nearestRival = r;
      }
    }

    const distFromCenter = Math.hypot(bot.x, bot.y);
    const safeRadius = isWarlockArena ? Math.max(40, arenaRadius - 36) : arenaRadius * 0.74;
    const orbitRadius = isWarlockArena ? Math.max(45, arenaRadius * 0.6) : arenaRadius * 0.6;
    const radX = distFromCenter > 1 ? bot.x / distFromCenter : 1;
    const radY = distFromCenter > 1 ? bot.y / distFromCenter : 0;
    const baseTangX = -radY;
    const baseTangY = radX;
    let preferredTangDir = mem.orbitDir;

    if (isWarlockArena) {
      if (distFromCenter > arenaRadius) {
        mem.lavaExposedTimer += dt;
      } else if (distFromCenter < arenaRadius - 6 && mem.lavaExposedTimer > 0) {
        mem.lavaExposedTimer = 0;
        mem.lavaRecoveryDelay = randRange(prof.lavaRecoveryDelayMin, prof.lavaRecoveryDelayMax);
      }
    }

    let fDist = Infinity;
    if (holdingBall && felhound) {
      mem.ballThreatSig = null;
      const fDx = bot.x - felhound.x;
      const fDy = bot.y - felhound.y;
      fDist = Math.hypot(fDx, fDy) || 1;

      const tangX = baseTangX * mem.orbitDir;
      const tangY = baseTangY * mem.orbitDir;
      const radialCorr = (orbitRadius - distFromCenter) / 140;

      moveX = tangX * 1.15 + (fDx / fDist) * 0.85 + radX * radialCorr;
      moveY = tangY * 1.15 + (fDy / fDist) * 0.85 + radY * radialCorr;

      if (bot.dashCd <= 0 && fDist < 110 && mem.ballHoldTimer >= prof.reactionTimeMin * 0.8) {
        dash = true;
      }

      if (nearestRival) {
        const flightTime = Math.min(0.45, nearestRivalDist / BALL_THROW_SPEED);
        const passJitter =
          Math.sin(mem.simTime * 1.9 + bot.slotIndex * 1.7) * (prof.aimJitterRad * 0.75);
        const predX = nearestRival.x + nearestRival.vx * flightTime * prof.felhoundLeadFactor;
        const predY = nearestRival.y + nearestRival.vy * flightTime * prof.felhoundLeadFactor;
        const passAngle = Math.atan2(predY - bot.y, predX - bot.x) + passJitter;
        aimX = bot.x + Math.cos(passAngle) * 200;
        aimY = bot.y + Math.sin(passAngle) * 200;

        const wantToPass =
          (mem.ballHoldTimer > 1.25 + prof.felhoundPassDelayAdd && nearestRivalDist < 340) ||
          (fDist < 155 && mem.ballHoldTimer > 0.48 + prof.felhoundPassDelayAdd * 0.65) ||
          mem.ballHoldTimer > 2.6 + prof.felhoundPassDelayAdd;

        if (wantToPass && bot.fireballCd <= 0) {
          fire = true;
        }
      }
    } else {
      const nearEdge = distFromCenter > safeRadius * 0.84;

      // Helper: add flee force, projecting away outward radial component near the wall so it curves tangentially instead of pinning/canceling!
      const addSmartFlee = (fx: number, fy: number, weight: number) => {
        let vx = fx;
        let vy = fy;
        if (nearEdge) {
          const outward = vx * radX + vy * radY;
          if (outward > 0) {
            vx -= radX * outward;
            vy -= radY * outward;
          }
          const tDot = vx * baseTangX + vy * baseTangY;
          if (Math.abs(tDot) > 0.15) {
            preferredTangDir = tDot >= 0 ? 1 : -1;
          }
        }
        moveX += vx * weight;
        moveY += vy * weight;
      };

      if (felhound) {
        const fDx = bot.x - felhound.x;
        const fDy = bot.y - felhound.y;
        fDist = Math.hypot(fDx, fDy) || 1;
        if (fDist < 230) {
          addSmartFlee(fDx / fDist, fDy / fDist, 1.35);
        }
      }

      const holder = ball?.holderId ? players.find((p) => p.id === ball.holderId) : null;
      if (holder) {
        const hDx = bot.x - holder.x;
        const hDy = bot.y - holder.y;
        const hDist = Math.hypot(hDx, hDy) || 1;
        if (hDist < 260) {
          addSmartFlee(hDx / hDist, hDy / hDist, 1.05);
        }
        aimX = holder.x;
        aimY = holder.y;
      }

      // Always keep non-holder bots actively orbiting around orbitRadius so they never freeze at the edge!
      const radialSpring = Math.max(
        -0.85,
        Math.min(0.85, (orbitRadius - distFromCenter) / Math.max(70, arenaRadius * 0.35))
      );
      moveX += baseTangX * preferredTangDir * 0.78 + radX * radialSpring;
      moveY += baseTangY * preferredTangDir * 0.78 + radY * radialSpring;

      // React to incoming thrown ball with realistic reaction time and a once-per-throw parry roll
      if (ball && !ball.holderId) {
        const bSpd = Math.hypot(ball.vx, ball.vy);
        if (bSpd > 20) {
          const dx = bot.x - ball.x;
          const dy = bot.y - ball.y;
          const nx = ball.vx / bSpd;
          const ny = ball.vy / bSpd;
          const along = dx * nx + dy * ny;
          const perp = Math.abs(dx * -ny + dy * nx);
          const tti = along / bSpd;
          if (along > 0 && tti < 1.0 && perp < bot.radius + ball.radius + 18) {
            const sig = `${Math.round(nx * 10)}:${Math.round(ny * 10)}:${ball.lastThrowerId ?? ''}`;
            if (mem.ballThreatSig !== sig) {
              mem.ballThreatSig = sig;
              mem.ballThreatSeenAt = mem.simTime;
              mem.ballThreatDelay = randRange(prof.reactionTimeMin, prof.reactionTimeMax);
              mem.ballShieldRoll = Math.random();
              mem.ballSidestepSide = Math.random() < 0.5 ? 1 : -1;
            }

            if (mem.simTime - mem.ballThreatSeenAt >= mem.ballThreatDelay && along < 260) {
              if (
                isWarlockArena &&
                bot.shieldCd <= 0 &&
                tti < 0.26 &&
                mem.ballShieldRoll < prof.felhoundShieldChance
              ) {
                shield = true;
                if (nearestRival) {
                  aimX = nearestRival.x;
                  aimY = nearestRival.y;
                }
              } else {
                const px = -ny;
                const py = nx;
                moveX += px * mem.ballSidestepSide * 1.8 * prof.hazardWeightMult;
                moveY += py * mem.ballSidestepSide * 1.8 * prof.hazardWeightMult;
              }
            }
          } else {
            mem.ballThreatSig = null;
          }
        } else {
          mem.ballThreatSig = null;
        }
      } else {
        mem.ballThreatSig = null;
      }
    }

    // React to telegraphed Felhound charge windup after a human reaction delay
    if (felhound && (felhound.biteState === 'windup' || felhound.biteState === 'lunge')) {
      if (!mem.felhoundLungeActive) {
        mem.felhoundLungeActive = true;
        mem.felhoundLungeSeenAt = mem.simTime;
        mem.felhoundLungeDelay = randRange(
          prof.felhoundLungeReactMin,
          prof.felhoundLungeReactMax
        );
        mem.felhoundLungeDashRoll = Math.random();
      }
      if (mem.simTime - mem.felhoundLungeSeenAt >= mem.felhoundLungeDelay) {
        const bDx = bot.x - felhound.x;
        const bDy = bot.y - felhound.y;
        const bDist = Math.hypot(bDx, bDy);
        if (bDist < 200) {
          const lx = Math.cos(felhound.biteAngle);
          const ly = Math.sin(felhound.biteAngle);
          const along = bDx * lx + bDy * ly;
          const side = bDx * -ly + bDy * lx;
          if (along > -12 && Math.abs(side) < 62) {
            const evadeSign = side >= 0 ? 1 : -1;
            moveX = -ly * evadeSign * 2.8;
            moveY = lx * evadeSign * 2.8;
            if (
              bot.dashCd <= 0 &&
              bDist < 125 &&
              mem.felhoundLungeDashRoll < prof.felhoundDashDodgeChance
            ) {
              dash = true;
            }
          }
        }
      }
    } else {
      mem.felhoundLungeActive = false;
    }

    // Arena edge & lava awareness
    if (isWarlockArena) {
      if (distFromCenter > arenaRadius - 14) {
        moveX += (-bot.x / Math.max(1, distFromCenter)) * 2.6;
        moveY += (-bot.y / Math.max(1, distFromCenter)) * 2.6;
        if (
          bot.dashCd <= 0 &&
          distFromCenter > arenaRadius + 2 &&
          mem.lavaExposedTimer >= mem.lavaRecoveryDelay
        ) {
          dash = true;
        }
      } else if (distFromCenter > safeRadius) {
        moveX += (-bot.x / Math.max(1, distFromCenter)) * 1.5;
        moveY += (-bot.y / Math.max(1, distFromCenter)) * 1.5;
      }

      if (mem.seenMeteors.size > 0) {
        for (const mId of mem.seenMeteors.keys()) {
          if (!meteors.some((m) => m.id === mId)) {
            mem.seenMeteors.delete(mId);
          }
        }
      }

      for (const m of meteors) {
        const dx = bot.x - m.x;
        const dy = bot.y - m.y;
        const d = Math.hypot(dx, dy);
        if (d < m.radius + bot.radius + 22) {
          let seenM = mem.seenMeteors.get(m.id);
          if (!seenM) {
            seenM = {
              seenAt: mem.simTime,
              delay: prof.hazardReactionDelay * (0.8 + Math.random() * 0.45),
              skillRoll: Math.random(),
            };
            mem.seenMeteors.set(m.id, seenM);
          }
          if (mem.simTime - seenM.seenAt >= seenM.delay) {
            const len = d || 1;
            moveX += (dx / len) * 2.0 * prof.hazardWeightMult;
            moveY += (dy / len) * 2.0 * prof.hazardWeightMult;
          }
        }
      }
      for (const lp of lavaPatches) {
        const dx = bot.x - lp.x;
        const dy = bot.y - lp.y;
        const d = Math.hypot(dx, dy);
        if (d < lp.radius + bot.radius + 14) {
          const len = d || 1;
          moveX += (dx / len) * 1.6 * prof.hazardWeightMult;
          moveY += (dy / len) * 1.6 * prof.hazardWeightMult;
        }
      }
      for (const lb of lavaBalls) {
        const dx = bot.x - lb.x;
        const dy = bot.y - lb.y;
        const d = Math.hypot(dx, dy);
        if (d < lb.radius + bot.radius + 42) {
          const len = d || 1;
          moveX += (dx / len) * 1.9 * prof.hazardWeightMult;
          moveY += (dy / len) * 1.9 * prof.hazardWeightMult;
        }
      }
      for (const b of bushes) {
        if (b.state !== 'burning') continue;
        const dx = bot.x - b.x;
        const dy = bot.y - b.y;
        if (
          Math.abs(dx) < b.width * 0.5 + bot.radius + 12 &&
          Math.abs(dy) < b.height * 0.5 + bot.radius + 12
        ) {
          const len = Math.hypot(dx, dy) || 1;
          moveX += (dx / len) * 1.3 * prof.hazardWeightMult;
          moveY += (dy / len) * 1.3 * prof.hazardWeightMult;
        }
      }

      // Track close-hound reaction timer for Stealth
      if (holdingBall && fDist < 135 && felhound && felhound.confusedTimer <= 0) {
        mem.felhoundStealthCloseTimer += dt;
      } else {
        if (mem.felhoundStealthCloseTimer > 0) {
          mem.felhoundStealthCloseTimer = 0;
          mem.felhoundStealthRoll = Math.random();
        }
      }

      // Skill usage in Felhound Hunt Warlock modifier
      if (bot.skill && bot.skillCd <= 0) {
        if (bot.skill === 'blink') {
          const lavaUrgent =
            distFromCenter > arenaRadius + 2 && mem.lavaExposedTimer >= mem.lavaRecoveryDelay;
          const houndUrgent =
            holdingBall && fDist < 105 && mem.felhoundStealthCloseTimer >= prof.reactionTimeMin;
          if (lavaUrgent || houndUrgent) {
            skill = true;
            aimX = 0;
            aimY = 0;
          }
        } else if (bot.skill === 'stealth') {
          if (
            mem.felhoundStealthCloseTimer >= prof.reactionTimeMin &&
            mem.felhoundStealthRoll < 0.35 + prof.skillUseMult * 0.65
          ) {
            skill = true;
          }
        } else if (bot.skill === 'root_orb') {
          if (felhound && fDist < 220 && Math.random() < 0.075 * prof.skillUseMult * dt60) {
            skill = true;
            aimX = felhound.x + felhound.vx * 0.16;
            aimY = felhound.y + felhound.vy * 0.16;
          }
        } else if (bot.skill === 'ice_block') {
          // Only Ice Block when NOT holding the ball (freezing with ball enrages hound!)
          if (
            !holdingBall &&
            ball &&
            !ball.holderId &&
            mem.ballThreatSig !== null &&
            mem.simTime - mem.ballThreatSeenAt >= mem.ballThreatDelay
          ) {
            const bDist = Math.hypot(ball.x - bot.x, ball.y - bot.y);
            if (bDist < 95 && bot.shieldCd > 0.2 && mem.ballShieldRoll < prof.skillUseMult) {
              skill = true;
            }
          }
        }
      }
    } else if (distFromCenter > safeRadius) {
      // Progressive inward push + tangential slide so bots smoothly pull inward as the ring shrinks and never stick
      const edgeFrac = Math.min(
        1.5,
        (distFromCenter - safeRadius) / Math.max(24, arenaRadius - safeRadius)
      );
      const edgePush = 1.6 + edgeFrac * 2.2;
      moveX += -radX * edgePush + baseTangX * preferredTangDir * 0.85;
      moveY += -radY * edgePush + baseTangY * preferredTangDir * 0.85;
    }

    let mLen = Math.hypot(moveX, moveY);
    if (mLen < 0.25) {
      // Anti-equilibrium fallback: glide tangentially and slightly inward if opposing forces nearly cancelled
      moveX = baseTangX * preferredTangDir * 0.9 - radX * 0.45;
      moveY = baseTangY * preferredTangDir * 0.9 - radY * 0.45;
      mLen = Math.hypot(moveX, moveY);
    }
    if (mLen > 0.01) {
      moveX /= mLen;
      moveY /= mLen;
    }

    return { moveX, moveY, aimX, aimY, fire, dash, shield, skill };
  }

  public chooseEscalationCard(
    bot: PlayerState,
    offeredCards: EscalationCardId[],
    difficulty: BotDifficulty = 'high'
  ): EscalationCardId {
    if (offeredCards.length === 0) return 'swift_cast';
    if (difficulty === 'easy') {
      return offeredCards[Math.floor(Math.random() * offeredCards.length)];
    }

    let bestCard = offeredCards[0];
    let bestScore = -Infinity;
    const cards = bot.escalationCards ?? {};

    for (const id of offeredCards) {
      const def = getEscalationCardDef(id);
      let score = 1.0 + Math.random() * (difficulty === 'medium' ? 0.85 : 0.45);
      const current = cards[id] ?? 0;

      // Favor active skill if bot doesn't have one yet, penalize replacing one needlessly
      if (def.skillKey) {
        score += bot.skill ? -0.35 : 0.65;
      }
      // Synergies
      if (id === 'vampiric_flame' && ((cards.scattershot ?? 0) > 0 || (cards.twin_cast ?? 0) > 0)) {
        score += 0.55;
      }
      if (id === 'frostbite' && ((cards.scattershot ?? 0) > 0 || (cards.boomerang ?? 0) > 0)) {
        score += 0.45;
      }
      if (id === 'aegis_dash' && (cards.phase_dash ?? 0) > 0) {
        score += 0.5;
      }
      if (id === 'second_wind' || id === 'twin_cast' || id === 'swift_cast' || id === 'heavy_core') {
        score += 0.35;
      }
      if (current > 0 && current < def.maxStacks) {
        score += 0.25;
      }

      if (score > bestScore) {
        bestScore = score;
        bestCard = id;
      }
    }

    return bestCard;
  }

  public chooseShopUpgrades(bot: PlayerState): UpgradeKey[] {
    const purchases: UpgradeKey[] = [];
    let gold = bot.gold;
    const levels = { ...bot.upgrades };

    const weights: Record<UpgradeKey, number> = {
      fireballSize: bot.slotIndex === 1 ? 1.5 : 1.15,
      fireballSpeed: bot.slotIndex === 2 ? 1.45 : 1.1,
      fireballCooldown: 1.25,
      extraLife: bot.slotIndex === 3 ? 1.4 : 1.0,
      dashCooldown: 1.1,
      shieldCooldown: 0.95,
    };

    for (let attempt = 0; attempt < 6; attempt++) {
      const affordable = UPGRADE_DEFS.filter((u) => {
        const price = getUpgradePrice(u.key, levels[u.key]);
        return price !== null && price <= gold;
      });
      if (affordable.length === 0) break;

      let totalWeight = 0;
      const scored = affordable.map((u) => {
        const w = weights[u.key] * (1 + Math.random() * 0.65);
        totalWeight += w;
        return { key: u.key, weight: w };
      });
      let roll = Math.random() * totalWeight;
      let chosen: UpgradeKey = scored[0].key;
      for (const item of scored) {
        roll -= item.weight;
        if (roll <= 0) {
          chosen = item.key;
          break;
        }
      }

      const price = getUpgradePrice(chosen, levels[chosen]);
      if (price !== null && price <= gold) {
        gold -= price;
        levels[chosen] += 1;
        purchases.push(chosen);
      }
    }
    return purchases;
  }
}
