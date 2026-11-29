import {
  BALL_THROW_SPEED,
  FIREBALL_SPEED_BY_LEVEL,
  getUpgradePrice,
  UPGRADE_DEFS,
} from './constants';
import {
  FelhoundEntity,
  GamePhase,
  HotPotatoBall,
  PlayerInput,
  PlayerState,
  Projectile,
  UpgradeKey,
} from './types';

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
    dt: number
  ): PlayerInput {
    const mem = this.getMem(bot.id);
    mem.strafeTimer -= dt;
    if (mem.strafeTimer <= 0) {
      mem.strafeDir = -mem.strafeDir;
      mem.strafeTimer = 0.85 + Math.random() * 1.5;
    }
    mem.shootDelay = Math.max(0, mem.shootDelay - dt);

    if (phase === 'FELHOUND') {
      return this.computeFelhoundInput(bot, players, felhound, ball, arenaRadius, mem, dt);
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

    // 1. Find nearest living opponent
    let target: PlayerState | null = null;
    let bestTargetDist = Infinity;
    for (const p of players) {
      if (p.id === bot.id || !p.alive) continue;
      const d = Math.hypot(p.x - bot.x, p.y - bot.y);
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

      if (bot.shieldCd <= 0 && imminentTime < 0.27 && mem.shieldReactionRoll < 0.58) {
        shield = true;
        if (target) {
          aimX = target.x;
          aimY = target.y;
        } else {
          aimX = imminentThreat.x;
          aimY = imminentThreat.y;
        }
        if (bot.dashCd <= 0 && distFromCenter < safeRadius * 0.72 && mem.shieldReactionRoll < 0.22) {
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
        moveX += perpX * sideSign * 1.3;
        moveY += perpY * sideSign * 1.3;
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
        const jitterAngle = Math.sin(performance.now() * 0.0023 + bot.slotIndex * 2.1) * 0.11;
        const predX = target.x + target.vx * flightTime * 0.65;
        const predY = target.y + target.vy * flightTime * 0.65;
        const baseAngle = Math.atan2(predY - bot.y, predX - bot.x) + jitterAngle;
        aimX = bot.x + Math.cos(baseAngle) * 200;
        aimY = bot.y + Math.sin(baseAngle) * 200;
      }

      if (bot.fireballCd <= 0 && mem.shootDelay <= 0) {
        fire = true;
        mem.shootDelay = 0.22 + Math.random() * 0.42;
      }
    } else {
      aimX = 0;
      aimY = 0;
    }

    const mLen = Math.hypot(moveX, moveY);
    if (mLen > 0.01) {
      moveX /= mLen;
      moveY /= mLen;
    }

    return { moveX, moveY, aimX, aimY, fire, dash, shield };
  }

  private computeFelhoundInput(
    bot: PlayerState,
    players: PlayerState[],
    felhound: FelhoundEntity | null,
    ball: HotPotatoBall | null,
    arenaRadius: number,
    mem: BotMemory,
    dt: number
  ): PlayerInput {
    let moveX = 0;
    let moveY = 0;
    let aimX = 0;
    let aimY = 0;
    let fire = false;
    let dash = false;
    let shield = false;

    const aliveRivals = players.filter((p) => p.id !== bot.id && p.alive);
    const holdingBall = ball?.holderId === bot.id;

    if (holdingBall) {
      mem.ballHoldTimer += dt;
    } else {
      mem.ballHoldTimer = 0;
    }

    // Nearest rival to pass to (or stay away from)
    let nearestRival: PlayerState | null = null;
    let nearestRivalDist = Infinity;
    for (const r of aliveRivals) {
      const d = Math.hypot(r.x - bot.x, r.y - bot.y);
      if (d < nearestRivalDist) {
        nearestRivalDist = d;
        nearestRival = r;
      }
    }

    const distFromCenter = Math.hypot(bot.x, bot.y);
    const orbitRadius = arenaRadius * 0.68;

    if (holdingBall && felhound) {
      // Kite the Felhound in wide circles!
      const fDx = bot.x - felhound.x;
      const fDy = bot.y - felhound.y;
      const fDist = Math.hypot(fDx, fDy) || 1;

      // Tangent direction around arena center for smooth circular kiting
      const cAngle = Math.atan2(bot.y, bot.x);
      const tangX = -Math.sin(cAngle) * mem.orbitDir;
      const tangY = Math.cos(cAngle) * mem.orbitDir;

      // Blend circular kiting + fleeing directly away from the Felhound + staying near ideal orbit ring
      const radialCorr = (orbitRadius - distFromCenter) / 140;
      const radX = distFromCenter > 1 ? bot.x / distFromCenter : 1;
      const radY = distFromCenter > 1 ? bot.y / distFromCenter : 0;

      moveX = tangX * 1.15 + (fDx / fDist) * 0.85 + radX * radialCorr;
      moveY = tangY * 1.15 + (fDy / fDist) * 0.85 + radY * radialCorr;

      // Emergency dash if Felhound is dangerously close!
      if (bot.dashCd <= 0 && fDist < 110) {
        dash = true;
      }

      // Pass the ball to a rival once we've held it briefly or when Felhound closes in!
      if (nearestRival) {
        const flightTime = Math.min(0.45, nearestRivalDist / BALL_THROW_SPEED);
        aimX = nearestRival.x + nearestRival.vx * flightTime * 0.6;
        aimY = nearestRival.y + nearestRival.vy * flightTime * 0.6;

        const wantToPass =
          (mem.ballHoldTimer > 1.25 && nearestRivalDist < 340) ||
          (fDist < 155 && mem.ballHoldTimer > 0.48) ||
          mem.ballHoldTimer > 2.6;

        if (wantToPass && bot.fireballCd <= 0) {
          fire = true;
        }
      }
    } else {
      // Not holding the ball: stay away from both the Felhound and the current ball holder!
      if (felhound) {
        const fDx = bot.x - felhound.x;
        const fDy = bot.y - felhound.y;
        const fDist = Math.hypot(fDx, fDy) || 1;
        if (fDist < 220) {
          moveX += (fDx / fDist) * 1.2;
          moveY += (fDy / fDist) * 1.2;
        }
      }

      const holder = ball?.holderId ? players.find((p) => p.id === ball.holderId) : null;
      if (holder) {
        const hDx = bot.x - holder.x;
        const hDy = bot.y - holder.y;
        const hDist = Math.hypot(hDx, hDy) || 1;
        if (hDist < 260) {
          moveX += (hDx / hDist) * 1.1;
          moveY += (hDy / hDist) * 1.1;
        }
        aimX = holder.x;
        aimY = holder.y;
      }

      // React to incoming thrown ball: sidestep or Reflect Shield!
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
            if (bot.shieldCd <= 0 && along / bSpd < 0.24 && Math.random() < 0.45) {
              shield = true;
              if (nearestRival) {
                aimX = nearestRival.x;
                aimY = nearestRival.y;
              }
            } else {
              // Dodge perpendicular
              const px = -ny;
              const py = nx;
              moveX += px * mem.strafeDir * 1.8;
              moveY += py * mem.strafeDir * 1.8;
            }
          }
        }
      }

      // Gently pull inward from wall so bots don't trap themselves in corners
      if (distFromCenter > arenaRadius * 0.78) {
        moveX += (-bot.x / distFromCenter) * 1.3;
        moveY += (-bot.y / distFromCenter) * 1.3;
      }
    }

    const mLen = Math.hypot(moveX, moveY);
    if (mLen > 0.01) {
      moveX /= mLen;
      moveY /= mLen;
    }

    return { moveX, moveY, aimX, aimY, fire, dash, shield };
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
