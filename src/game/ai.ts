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
  aimLeadFactor: number;
  aimJitterRad: number;
  shootDelayMin: number;
  shootDelayRange: number;
  shieldReactionChance: number;
  dashReflectChance: number;
  hazardWeightMult: number;
  skillUseMult: number;
  felhoundShieldChance: number;
  felhoundLeadFactor: number;
}

export const BOT_DIFFICULTY_PROFILES: Record<BotDifficulty, BotDifficultyProfile> = {
  high: {
    aimLeadFactor: 0.65,
    aimJitterRad: 0.11,
    shootDelayMin: 0.22,
    shootDelayRange: 0.42,
    shieldReactionChance: 0.58,
    dashReflectChance: 0.22,
    hazardWeightMult: 1.0,
    skillUseMult: 1.0,
    felhoundShieldChance: 0.48,
    felhoundLeadFactor: 0.6,
  },
  medium: {
    aimLeadFactor: 0.46,
    aimJitterRad: 0.19,
    shootDelayMin: 0.34,
    shootDelayRange: 0.52,
    shieldReactionChance: 0.4,
    dashReflectChance: 0.11,
    hazardWeightMult: 0.82,
    skillUseMult: 0.68,
    felhoundShieldChance: 0.32,
    felhoundLeadFactor: 0.45,
  },
  easy: {
    aimLeadFactor: 0.28,
    aimJitterRad: 0.3,
    shootDelayMin: 0.48,
    shootDelayRange: 0.64,
    shieldReactionChance: 0.22,
    dashReflectChance: 0.04,
    hazardWeightMult: 0.62,
    skillUseMult: 0.42,
    felhoundShieldChance: 0.16,
    felhoundLeadFactor: 0.3,
  },
};

interface BotMemory {
  strafeDir: number;
  strafeTimer: number;
  shootDelay: number;
  shieldReactionRoll: number;
  lastCheckedProjId: number;
  orbitDir: number;
  ballHoldTimer: number;
}

export class BotController {
  private memory = new Map<string, BotMemory>();

  private getMem(id: string): BotMemory {
    let mem = this.memory.get(id);
    if (!mem) {
      mem = {
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        strafeTimer: 1.0 + Math.random() * 1.4,
        shootDelay: 0.25 + Math.random() * 0.4,
        shieldReactionRoll: 0.5,
        lastCheckedProjId: -1,
        orbitDir: Math.random() < 0.5 ? 1 : -1,
        ballHoldTimer: 0,
      };
      this.memory.set(id, mem);
    }
    return mem;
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
    difficulty: BotDifficulty = 'high'
  ): PlayerInput {
    const prof = BOT_DIFFICULTY_PROFILES[difficulty] ?? BOT_DIFFICULTY_PROFILES.high;
    const mem = this.getMem(bot.id);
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

    // 2. Scan incoming threatening enemy projectiles
    let imminentThreat: Projectile | null = null;
    let imminentTime = Infinity;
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
        if (tti > 0 && tti < 0.65 && tti < imminentTime) {
          imminentTime = tti;
          imminentThreat = proj;
        }
      }
    }

    // 3. Lava survival priority (high urgency with deadlier lava)
    if (distFromCenter > arenaRadius - 12) {
      const toCenterX = -bot.x / Math.max(1, distFromCenter);
      const toCenterY = -bot.y / Math.max(1, distFromCenter);
      moveX = toCenterX;
      moveY = toCenterY;
      if (bot.dashCd <= 0 && distFromCenter > arenaRadius + 4) {
        dash = true;
      }
    } else if (distFromCenter > safeRadius) {
      const urgency = (distFromCenter - safeRadius) / Math.max(1, arenaRadius - safeRadius);
      moveX += (-bot.x / Math.max(1, distFromCenter)) * (0.9 + urgency * 1.6);
      moveY += (-bot.y / Math.max(1, distFromCenter)) * (0.9 + urgency * 1.6);
    }

    // 4. React to incoming projectile (Reflex Shield or Sidestep)
    if (imminentThreat) {
      if (mem.lastCheckedProjId !== imminentThreat.id) {
        mem.lastCheckedProjId = imminentThreat.id;
        mem.shieldReactionRoll = Math.random();
      }

      if (
        bot.shieldCd <= 0 &&
        imminentTime < 0.27 &&
        mem.shieldReactionRoll < prof.shieldReactionChance
      ) {
        shield = true;
        if (target) {
          aimX = target.x;
          aimY = target.y;
        } else {
          aimX = imminentThreat.x;
          aimY = imminentThreat.y;
        }
        if (
          bot.dashCd <= 0 &&
          distFromCenter < safeRadius * 0.72 &&
          mem.shieldReactionRoll < prof.dashReflectChance
        ) {
          dash = true;
          const dx = aimX - bot.x;
          const dy = aimY - bot.y;
          const len = Math.hypot(dx, dy) || 1;
          moveX = dx / len;
          moveY = dy / len;
        }
      } else {
        const pLen = Math.hypot(imminentThreat.vx, imminentThreat.vy) || 1;
        const perpX = -imminentThreat.vy / pLen;
        const perpY = imminentThreat.vx / pLen;
        const optA = Math.hypot(bot.x + perpX * 45, bot.y + perpY * 45);
        const optB = Math.hypot(bot.x - perpX * 45, bot.y - perpY * 45);
        const sideSign = optA < optB ? 1 : -1;
        moveX += perpX * sideSign * 1.3 * prof.hazardWeightMult;
        moveY += perpY * sideSign * 1.3 * prof.hazardWeightMult;
      }
    }

    // 5. Combat positioning & aiming at target
    if (target) {
      const dx = target.x - bot.x;
      const dy = target.y - bot.y;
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
          Math.sin(performance.now() * 0.0023 + bot.slotIndex * 2.1) * prof.aimJitterRad;
        const predX = target.x + target.vx * flightTime * prof.aimLeadFactor;
        const predY = target.y + target.vy * flightTime * prof.aimLeadFactor;
        const baseAngle = Math.atan2(predY - bot.y, predX - bot.x) + jitterAngle;
        aimX = bot.x + Math.cos(baseAngle) * 200;
        aimY = bot.y + Math.sin(baseAngle) * 200;
      }

      if (bot.fireballCd <= 0 && mem.shootDelay <= 0) {
        fire = true;
        mem.shootDelay = prof.shootDelayMin + Math.random() * prof.shootDelayRange;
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
        moveX += (dx / len) * 1.15 * prof.hazardWeightMult;
        moveY += (dy / len) * 1.15 * prof.hazardWeightMult;
      }
    }

    // 6. Dodge modifier hazards (meteors, lava patches, lava balls, burning bushes)
    let inDangerMeteor = false;
    for (const m of meteors) {
      const dx = bot.x - m.x;
      const dy = bot.y - m.y;
      const d = Math.hypot(dx, dy);
      if (d < m.radius + bot.radius + 24) {
        inDangerMeteor = m.timer < 0.48;
        const len = d || 1;
        moveX += (dx / len) * 2.1 * prof.hazardWeightMult;
        moveY += (dy / len) * 2.1 * prof.hazardWeightMult;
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

    // 7. Smart Warlock Skill usage when off cooldown
    if (bot.skill && bot.skillCd <= 0) {
      if (bot.skill === 'blink') {
        if (distFromCenter > arenaRadius + 2 || bot.rootedTimer > 0 || inDangerMeteor) {
          skill = true;
          aimX = 0;
          aimY = 0;
        }
      } else if (bot.skill === 'ice_block') {
        if (
          inDangerMeteor ||
          (imminentThreat &&
            bot.shieldCd > 0.2 &&
            imminentTime < 0.26 &&
            Math.random() < prof.skillUseMult)
        ) {
          skill = true;
        }
      } else if (bot.skill === 'stealth') {
        if (
          target &&
          (bot.hp < bot.maxHp * 0.65 || bestTargetDist > 210) &&
          Math.random() < 0.03 * prof.skillUseMult
        ) {
          skill = true;
          fire = false;
        }
      } else if (bot.skill === 'root_orb') {
        if (target && bestTargetDist < 290 && Math.random() < 0.04 * prof.skillUseMult) {
          skill = true;
          aimX = target.x + target.vx * 0.22 * prof.aimLeadFactor;
          aimY = target.y + target.vy * 0.22 * prof.aimLeadFactor;
        }
      } else if (bot.skill === 'detonate') {
        if (target) {
          for (const proj of projectiles) {
            if (proj.ownerId !== bot.id || proj.kind !== 'fireball') continue;
            const dToTarget = Math.hypot(proj.x - target.x, proj.y - target.y);
            if (dToTarget <= DETONATE_RADIUS * 0.92 && Math.random() < 0.35 * prof.skillUseMult) {
              skill = true;
              break;
            }
          }
        }
      } else if (bot.skill === 'swap') {
        if (
          target &&
          bestTargetDist < 340 &&
          ((distFromCenter > arenaRadius * 0.88 && Math.random() < 0.14 * prof.skillUseMult) ||
            Math.random() < 0.024 * prof.skillUseMult)
        ) {
          skill = true;
          aimX = target.x + target.vx * 0.18 * prof.aimLeadFactor;
          aimY = target.y + target.vy * 0.18 * prof.aimLeadFactor;
        }
      } else if (bot.skill === 'meteor') {
        if (
          target &&
          bestTargetDist < SKILL_METEOR_MAX_RANGE &&
          Math.random() < 0.032 * prof.skillUseMult
        ) {
          skill = true;
          aimX = target.x + target.vx * 0.55 * prof.aimLeadFactor;
          aimY = target.y + target.vy * 0.55 * prof.aimLeadFactor;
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
    prof: BotDifficultyProfile = BOT_DIFFICULTY_PROFILES.high
  ): PlayerInput {
    let moveX = 0;
    let moveY = 0;
    let aimX = 0;
    let aimY = 0;
    let fire = false;
    let dash = false;
    let shield = false;
    let skill = false;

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

    let fDist = Infinity;
    if (holdingBall && felhound) {
      const fDx = bot.x - felhound.x;
      const fDy = bot.y - felhound.y;
      fDist = Math.hypot(fDx, fDy) || 1;

      const tangX = baseTangX * mem.orbitDir;
      const tangY = baseTangY * mem.orbitDir;
      const radialCorr = (orbitRadius - distFromCenter) / 140;

      moveX = tangX * 1.15 + (fDx / fDist) * 0.85 + radX * radialCorr;
      moveY = tangY * 1.15 + (fDy / fDist) * 0.85 + radY * radialCorr;

      if (bot.dashCd <= 0 && fDist < 110) {
        dash = true;
      }

      if (nearestRival) {
        const flightTime = Math.min(0.45, nearestRivalDist / BALL_THROW_SPEED);
        aimX = nearestRival.x + nearestRival.vx * flightTime * prof.felhoundLeadFactor;
        aimY = nearestRival.y + nearestRival.vy * flightTime * prof.felhoundLeadFactor;

        const wantToPass =
          (mem.ballHoldTimer > 1.25 && nearestRivalDist < 340) ||
          (fDist < 155 && mem.ballHoldTimer > 0.48) ||
          mem.ballHoldTimer > 2.6;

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
      const radialSpring = Math.max(-0.85, Math.min(0.85, (orbitRadius - distFromCenter) / Math.max(70, arenaRadius * 0.35)));
      moveX += baseTangX * preferredTangDir * 0.78 + radX * radialSpring;
      moveY += baseTangY * preferredTangDir * 0.78 + radY * radialSpring;

      if (ball && !ball.holderId) {
        const bSpd = Math.hypot(ball.vx, ball.vy);
        if (bSpd > 20) {
          const dx = bot.x - ball.x;
          const dy = bot.y - ball.y;
          const nx = ball.vx / bSpd;
          const ny = ball.vy / bSpd;
          const along = dx * nx + dy * ny;
          const perp = Math.abs(dx * -ny + dy * nx);
          if (along > 0 && along < 230 && perp < bot.radius + ball.radius + 18) {
            if (
              isWarlockArena &&
              bot.shieldCd <= 0 &&
              along / bSpd < 0.24 &&
              Math.random() < prof.felhoundShieldChance
            ) {
              shield = true;
              if (nearestRival) {
                aimX = nearestRival.x;
                aimY = nearestRival.y;
              }
            } else {
              const px = -ny;
              const py = nx;
              moveX += px * mem.strafeDir * 1.8 * prof.hazardWeightMult;
              moveY += py * mem.strafeDir * 1.8 * prof.hazardWeightMult;
            }
          }
        }
      }
    }

    // React to telegraphed Felhound charge windup: sidestep perpendicular to the locked lunge lane!
    if (felhound && (felhound.biteState === 'windup' || felhound.biteState === 'lunge')) {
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
          if (bot.dashCd <= 0 && bDist < 125 && prof.hazardWeightMult >= 0.7) {
            dash = true;
          }
        }
      }
    }

    // Arena edge & lava awareness
    if (isWarlockArena) {
      if (distFromCenter > arenaRadius - 14) {
        moveX += (-bot.x / Math.max(1, distFromCenter)) * 2.6;
        moveY += (-bot.y / Math.max(1, distFromCenter)) * 2.6;
        if (bot.dashCd <= 0 && distFromCenter > arenaRadius + 2) {
          dash = true;
        }
      } else if (distFromCenter > safeRadius) {
        moveX += (-bot.x / Math.max(1, distFromCenter)) * 1.5;
        moveY += (-bot.y / Math.max(1, distFromCenter)) * 1.5;
      }

      for (const m of meteors) {
        const dx = bot.x - m.x;
        const dy = bot.y - m.y;
        const d = Math.hypot(dx, dy);
        if (d < m.radius + bot.radius + 22) {
          const len = d || 1;
          moveX += (dx / len) * 2.0 * prof.hazardWeightMult;
          moveY += (dy / len) * 2.0 * prof.hazardWeightMult;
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

      // Skill usage in Felhound Hunt Warlock modifier
      if (bot.skill && bot.skillCd <= 0) {
        if (bot.skill === 'blink') {
          if (distFromCenter > arenaRadius + 2 || (holdingBall && fDist < 105)) {
            skill = true;
            aimX = 0;
            aimY = 0;
          }
        } else if (bot.skill === 'stealth') {
          if (holdingBall && fDist < 135 && felhound && felhound.confusedTimer <= 0) {
            skill = true;
          }
        } else if (bot.skill === 'root_orb') {
          if (felhound && fDist < 220 && Math.random() < 0.08 * prof.skillUseMult) {
            skill = true;
            aimX = felhound.x + felhound.vx * 0.16;
            aimY = felhound.y + felhound.vy * 0.16;
          }
        } else if (bot.skill === 'ice_block') {
          // Only Ice Block when NOT holding the ball (freezing with ball enrages hound!)
          if (!holdingBall && ball && !ball.holderId) {
            const bDist = Math.hypot(ball.x - bot.x, ball.y - bot.y);
            if (bDist < 95 && bot.shieldCd > 0.2) {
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
