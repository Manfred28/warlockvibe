import { BotController } from './ai';
import {
  ARENA_INITIAL_RADIUS,
  ARENA_MIN_RADIUS,
  ARENA_SHRINK_DURATION,
  BALL_PASS_COOLDOWN,
  BALL_RADIUS,
  BALL_THROW_GRACE,
  BALL_THROW_SPEED,
  canPlayerAffordAnyUpgrade,
  createDefaultUpgrades,
  DASH_CD_BY_LEVEL,
  DASH_DURATION_BY_LEVEL,
  DASH_INVULN_MAX_DURATION,
  DASH_KNOCKBACK_BY_LEVEL,
  DASH_SPEED,
  EXTRA_LIFE_REVIVE_HP_RATIO,
  EXTRA_LIVES_BY_LEVEL,
  FELHOUND_ARENA_RADIUS,
  FELHOUND_BASE_SPEED,
  FELHOUND_BASE_SPEED_PER_SEC,
  FELHOUND_DASH_CD_MULT,
  FELHOUND_DRIFT_ACCEL,
  FELHOUND_HIGH_SPEED_TURN_BONUS,
  FELHOUND_LATERAL_ACCEL,
  FELHOUND_MAX_BASE_SPEED,
  FELHOUND_MAX_SPEED,
  FELHOUND_MIN_TURN_RATE,
  FELHOUND_RADIUS,
  FELHOUND_SHIELD_CD_MULT,
  FELHOUND_STRAIGHT_ACCEL,
  FIREBALL_BASE_RADIUS,
  FIREBALL_BASE_SPEED,
  FIREBALL_CD_BY_LEVEL,
  FIREBALL_DOUBLE_CAST_DELAY,
  FIREBALL_HOMING_TURN_RATE,
  FIREBALL_MAX_AGE,
  FIREBALL_RADIUS_BY_LEVEL,
  FIREBALL_SPEED_BY_LEVEL,
  FIREBALL_SPLASH_DMG_RATIO,
  FIREBALL_SPLASH_KB_RATIO,
  FIREBALL_SPLASH_MIN_RADIUS,
  FIREBALL_SPLASH_RADIUS_MULT,
  FIXED_DT,
  getProjectileClashPower,
  getProjectileDamage,
  getProjectileKnockback,
  getUpgradePrice,
  KILL_GOLD_REWARD,
  LAST_HIT_CREDIT_WINDOW,
  LAVA_DPS,
  LAVA_TICK_SOUND_INTERVAL,
  MAX_HP_BY_LEVEL,
  PLAYER_BASE_HP,
  PLAYER_FRICTION,
  PLAYER_KNOCKBACK_FRICTION,
  PLAYER_MAX_SPEED,
  PLAYER_MOVE_ACCEL,
  PLAYER_PALETTES,
  PLAYER_RADIUS,
  REFLECT_MAX_RADIUS,
  REFLECT_MAX_SPEED,
  ROUND_BASE_GOLD,
  SHIELD_CD_BY_LEVEL,
  SHIELD_DURATION_BY_LEVEL,
  SHIELD_MAX_LV_SIZE_MULT,
  SHIELD_MAX_LV_SPEED_BONUS,
  SHOP_AUTO_START_GRACE,
  SHOP_DURATION,
} from './constants';
import {
  FelhoundEntity,
  FloatingText,
  GameMode,
  GamePhase,
  HotPotatoBall,
  KillFeedItem,
  LobbyMember,
  NetworkSnapshot,
  Particle,
  PlayerInput,
  PlayerState,
  Projectile,
  RoundSummary,
  Shockwave,
  SoundCue,
  UpgradeKey,
} from './types';

export class WarlockEngine {
  public tick = 0;
  public gameMode: GameMode = 'warlock';
  public phase: GamePhase = 'TITLE';
  public roundNumber = 1;
  public targetKills = 10;
  public arenaRadius = ARENA_INITIAL_RADIUS;
  public arenaMaxRadius = ARENA_INITIAL_RADIUS;
  public roundTimer = 0;
  public felhoundElapsed = 0;
  public felhoundNextRoundTimer = 0;
  public shopTimer = SHOP_DURATION;
  public shopAutoStartTimer = -1;
  public countdownTimer = 0;
  public roundEndHoldTimer = 0;
  public bannerText = '';
  public bannerSubtext = '';
  public roundSummary: RoundSummary | null = null;
  public matchWinnerId: string | null = null;
  public isPaused = false;

  public players: PlayerState[] = [];
  public projectiles: Projectile[] = [];
  public felhound: FelhoundEntity | null = null;
  public ball: HotPotatoBall | null = null;
  public particles: Particle[] = [];
  public shockwaves: Shockwave[] = [];
  public floatingTexts: FloatingText[] = [];
  public killFeed: KillFeedItem[] = [];

  // Juice / tactile feedback
  public hitstopTimer = 0;
  public shakeMagnitude = 0;
  public shakeX = 0;
  public shakeY = 0;

  // Input management & Host fairness input buffer (2-frame delay in P2P host mode)
  private remoteInputs = new Map<string, PlayerInput>();
  private hostInputQueue: PlayerInput[] = [];
  public hostInputDelayFrames = 0;

  private botController = new BotController();
  private nextProjId = 1;
  private nextFeedId = 1;
  private looseBallTimer = 0;
  private pendingSoundCues: SoundCue[] = [];
  private lavaSoundAccum = new Map<string, number>();

  public isRemoteClient = false;

  public initMatch(
    members: LobbyMember[],
    targetKills: number,
    hostDelayFrames = 0,
    gameMode: GameMode = 'warlock'
  ): void {
    this.tick = 0;
    this.gameMode = gameMode;
    this.roundNumber = 1;
    this.targetKills = Math.max(1, Math.min(50, targetKills));
    this.hostInputDelayFrames = hostDelayFrames;
    this.hostInputQueue = [];
    this.remoteInputs.clear();
    this.matchWinnerId = null;
    this.roundSummary = null;
    this.isPaused = false;
    this.felhoundNextRoundTimer = 0;
    this.killFeed = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.projectiles = [];
    this.felhound = null;
    this.ball = null;

    this.players = members.map((m, idx) => {
      const palette = PLAYER_PALETTES[idx % PLAYER_PALETTES.length];
      return this.createPlayer(m.id, m.name, palette.color, palette.accent, m.isBot, idx);
    });

    if (gameMode === 'felhound') {
      this.startFelhoundTiebreaker(undefined, 1);
    } else {
      this.startRound(1);
    }
  }

  private createPlayer(
    id: string,
    name: string,
    color: string,
    accentColor: string,
    isBot: boolean,
    slotIndex: number
  ): PlayerState {
    const upgrades = createDefaultUpgrades();
    return {
      id,
      name,
      color,
      accentColor,
      isBot,
      slotIndex,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      aimAngle: 0,
      radius: PLAYER_RADIUS,
      hp: PLAYER_BASE_HP,
      maxHp: PLAYER_BASE_HP,
      alive: true,
      livesRemaining: 0,
      maxLives: 0,
      kills: 0,
      roundKills: 0,
      gold: 0,
      upgrades,
      fireballCd: 0,
      fireballMaxCd: FIREBALL_CD_BY_LEVEL[0],
      dashCd: 0,
      dashMaxCd: DASH_CD_BY_LEVEL[0],
      dashTimer: 0,
      dashInvulnTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      doubleCastTimer: 0,
      shieldCd: 0,
      shieldMaxCd: SHIELD_CD_BY_LEVEL[0],
      shieldTimer: 0,
      shieldMaxDuration: SHIELD_DURATION_BY_LEVEL[0],
      invulnTimer: 0,
      hitFlashTimer: 0,
      castRecoilTimer: 0,
      lavaExposure: 0,
      inLava: false,
      lastDamagedBy: null,
      lastDamagedTimer: 0,
      deathTime: -1,
      shopReady: false,
      afterimages: [],
    };
  }

  public startRound(roundNum: number): void {
    this.roundNumber = roundNum;
    this.phase = 'PLAYING';
    this.arenaRadius = ARENA_INITIAL_RADIUS;
    this.arenaMaxRadius = ARENA_INITIAL_RADIUS;
    this.roundTimer = 0;
    this.countdownTimer = 2.0;
    this.roundEndHoldTimer = 0;
    this.shopAutoStartTimer = -1;
    this.bannerText = `Round ${roundNum}`;
    this.bannerSubtext = 'Cast foes into the molten caldera';
    this.projectiles = [];
    this.felhound = null;
    this.ball = null;
    this.shockwaves = [];
    this.roundSummary = null;
    this.lavaSoundAccum.clear();

    const count = this.players.length;
    const spawnDist = ARENA_INITIAL_RADIUS * 0.62;
    this.players.forEach((p, idx) => {
      const angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 4;
      p.x = Math.cos(angle) * spawnDist;
      p.y = Math.sin(angle) * spawnDist;
      p.vx = 0;
      p.vy = 0;
      p.aimAngle = Math.atan2(-p.y, -p.x);
      p.maxHp = MAX_HP_BY_LEVEL[p.upgrades.extraLife];
      p.hp = p.maxHp;
      p.alive = true;
      p.maxLives = EXTRA_LIVES_BY_LEVEL[p.upgrades.extraLife];
      p.livesRemaining = p.maxLives;
      p.roundKills = 0;
      p.fireballMaxCd = FIREBALL_CD_BY_LEVEL[p.upgrades.fireballCooldown];
      p.fireballCd = 0.25;
      p.dashMaxCd = DASH_CD_BY_LEVEL[p.upgrades.dashCooldown];
      p.dashCd = 0;
      p.dashTimer = 0;
      p.dashInvulnTimer = 0;
      p.doubleCastTimer = 0;
      p.shieldMaxCd = SHIELD_CD_BY_LEVEL[p.upgrades.shieldCooldown];
      p.shieldMaxDuration = SHIELD_DURATION_BY_LEVEL[p.upgrades.shieldCooldown];
      p.shieldCd = 0;
      p.shieldTimer = 0;
      p.invulnTimer = 0.6;
      p.hitFlashTimer = 0;
      p.castRecoilTimer = 0;
      p.inLava = false;
      p.lavaExposure = 0;
      p.lastDamagedBy = null;
      p.lastDamagedTimer = 0;
      p.deathTime = -1;
      p.shopReady = false;
      p.afterimages = [];
    });
  }

  /**
   * Classic Warcraft III Hungry Hungry Felhound tiebreaker:
   * No lava. One player holds the Ball. A giant accelerating Felhound chases the ball-holder.
   * Pass the ball with LMB to make the Felhound switch targets, or kite it in circles!
   * Last warlock standing wins the match.
   */
  public startFelhoundTiebreaker(contenderIds?: string[], roundNum?: number): void {
    this.phase = 'FELHOUND';
    if (roundNum !== undefined) {
      this.roundNumber = roundNum;
    }
    this.arenaRadius = FELHOUND_ARENA_RADIUS;
    this.arenaMaxRadius = FELHOUND_ARENA_RADIUS;
    this.felhoundElapsed = 0;
    this.felhoundNextRoundTimer = 0;
    this.countdownTimer = 2.1;
    this.roundEndHoldTimer = 0;
    this.looseBallTimer = 0;
    this.bannerText =
      this.gameMode === 'felhound'
        ? `Round ${this.roundNumber}`
        : 'Hungry Hungry Felhound!';
    this.bannerSubtext =
      this.gameMode === 'felhound'
        ? `Last warlock standing wins the round · First to ${this.targetKills}`
        : 'No lava · Kite the hound & pass the ball (LMB) to survive';
    this.projectiles = [];
    this.shockwaves = [];
    this.emitSound('felhoundStart');

    const activeIds = new Set(
      contenderIds && contenderIds.length >= 2
        ? contenderIds
        : this.players.map((p) => p.id)
    );

    const contenders = this.players.filter((p) => activeIds.has(p.id));
    const spawnDist = FELHOUND_ARENA_RADIUS * 0.68;

    let contenderIdx = 0;
    for (const p of this.players) {
      const participating = activeIds.has(p.id);
      p.alive = participating;
      p.hp = p.maxHp;
      p.inLava = false;
      p.livesRemaining = 0;
      p.vx = 0;
      p.vy = 0;
      p.dashCd = 0;
      p.dashMaxCd = Math.round(DASH_CD_BY_LEVEL[p.upgrades.dashCooldown] * FELHOUND_DASH_CD_MULT * 100) / 100;
      p.dashTimer = 0;
      p.dashInvulnTimer = 0;
      p.doubleCastTimer = 0;
      p.shieldCd = 0;
      p.shieldMaxCd = Math.round(SHIELD_CD_BY_LEVEL[p.upgrades.shieldCooldown] * FELHOUND_SHIELD_CD_MULT * 100) / 100;
      p.shieldMaxDuration = SHIELD_DURATION_BY_LEVEL[p.upgrades.shieldCooldown];
      p.shieldTimer = 0;
      p.fireballCd = BALL_PASS_COOLDOWN;
      p.fireballMaxCd = BALL_PASS_COOLDOWN;
      p.invulnTimer = 0;
      p.hitFlashTimer = 0;
      p.afterimages = [];

      if (participating) {
        const angle = (contenderIdx / Math.max(1, contenders.length)) * Math.PI * 2;
        p.x = Math.cos(angle) * spawnDist;
        p.y = Math.sin(angle) * spawnDist;
        p.aimAngle = Math.atan2(-p.y, -p.x);
        contenderIdx++;
      } else {
        p.x = 0;
        p.y = 0;
      }
    }

    const firstHolder = contenders[Math.floor(Math.random() * contenders.length)] ?? this.players[0];

    this.felhound = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: firstHolder ? Math.atan2(firstHolder.y, firstHolder.x) : 0,
      radius: FELHOUND_RADIUS,
      speed: FELHOUND_BASE_SPEED,
      baseSpeed: FELHOUND_BASE_SPEED,
      maxSpeed: FELHOUND_MAX_SPEED,
      targetPlayerId: firstHolder?.id ?? null,
      chompTimer: 0,
      stridePhase: 0,
    };

    this.ball = {
      holderId: firstHolder?.id ?? null,
      lastThrowerId: null,
      throwGraceTimer: 0,
      x: firstHolder?.x ?? 0,
      y: firstHolder?.y ?? 0,
      vx: 0,
      vy: 0,
      radius: BALL_RADIUS,
      speed: 0,
      trail: [],
    };

    if (firstHolder) {
      this.pushKillFeed(`${firstHolder.name} starts with the Ball!`, '#fde047');
    }
  }

  public setRemoteInput(playerId: string, input: PlayerInput): void {
    this.remoteInputs.set(playerId, input);
  }

  public purchaseUpgrade(playerId: string, key: UpgradeKey): boolean {
    if (this.phase !== 'SHOP') return false;
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return false;
    const currentLevel = player.upgrades[key];
    const price = getUpgradePrice(key, currentLevel);
    if (price === null || player.gold < price) return false;

    player.gold -= price;
    player.upgrades[key] = currentLevel + 1;
    player.fireballMaxCd = FIREBALL_CD_BY_LEVEL[player.upgrades.fireballCooldown];
    player.dashMaxCd = DASH_CD_BY_LEVEL[player.upgrades.dashCooldown];
    player.shieldMaxCd = SHIELD_CD_BY_LEVEL[player.upgrades.shieldCooldown];
    player.shieldMaxDuration = SHIELD_DURATION_BY_LEVEL[player.upgrades.shieldCooldown];
    player.maxHp = MAX_HP_BY_LEVEL[player.upgrades.extraLife];
    player.maxLives = EXTRA_LIVES_BY_LEVEL[player.upgrades.extraLife];
    this.emitSound('buy');
    return true;
  }

  public setShopReady(playerId: string, ready: boolean): void {
    if (this.phase !== 'SHOP') return;
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return;
    player.shopReady = ready;
  }

  public drainSoundCues(): SoundCue[] {
    if (this.pendingSoundCues.length === 0) return [];
    const cues = [...this.pendingSoundCues];
    this.pendingSoundCues.length = 0;
    return cues;
  }

  private emitSound(cue: SoundCue): void {
    this.pendingSoundCues.push(cue);
  }

  public triggerShake(amount: number): void {
    this.shakeMagnitude = Math.min(22, Math.max(this.shakeMagnitude, amount));
  }

  public step(localPlayerId: string, localRawInput: PlayerInput): void {
    if (this.isPaused) return;
    this.tick++;

    this.updateVisualFx(FIXED_DT);

    if (this.isRemoteClient) {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - FIXED_DT);
      return;
    }

    let localInput = localRawInput;
    if (this.hostInputDelayFrames > 0) {
      this.hostInputQueue.push({ ...localRawInput });
      if (this.hostInputQueue.length > this.hostInputDelayFrames) {
        localInput = this.hostInputQueue.shift()!;
      } else {
        localInput = { ...localRawInput, fire: false, dash: false, shield: false };
      }
    }
    this.remoteInputs.set(localPlayerId, localInput);

    if (this.phase === 'SHOP') {
      this.stepShop(FIXED_DT);
      return;
    }

    if (this.phase === 'PLAYING') {
      this.stepCombatRound(FIXED_DT);
      return;
    }

    if (this.phase === 'FELHOUND') {
      this.stepFelhoundRound(FIXED_DT);
      return;
    }
  }

  private stepShop(dt: number): void {
    this.shopTimer -= dt;
    const humans = this.players.filter((p) => !p.isBot);
    const allHumansReadyOrSpent = humans.every(
      (p) => p.shopReady || !canPlayerAffordAnyUpgrade(p)
    );

    if (allHumansReadyOrSpent) {
      if (this.shopAutoStartTimer < 0) {
        const allClickedReady = humans.every((p) => p.shopReady);
        this.shopAutoStartTimer = allClickedReady ? 0.35 : SHOP_AUTO_START_GRACE;
      } else {
        this.shopAutoStartTimer -= dt;
      }
      if (this.shopAutoStartTimer <= 0) {
        this.startRound(this.roundNumber + 1);
        return;
      }
    } else {
      this.shopAutoStartTimer = -1;
    }

    if (this.shopTimer <= 0) {
      this.startRound(this.roundNumber + 1);
    }
  }

  private stepCombatRound(dt: number): void {
    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      if (this.countdownTimer <= 0.4) {
        this.bannerText = 'FIGHT!';
        this.bannerSubtext = '';
      }
      for (const p of this.players) {
        const input = this.getPlayerInput(p, dt);
        p.aimAngle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
      }
      return;
    }

    if (this.bannerText === 'FIGHT!' && this.roundTimer > 0.7) {
      this.bannerText = '';
    }

    this.roundTimer += dt;

    // Continuously shrink safe basalt arena faster!
    const progress = Math.min(1, this.roundTimer / ARENA_SHRINK_DURATION);
    const eased = progress * 0.74 + progress * progress * 0.26;
    this.arenaRadius = ARENA_INITIAL_RADIUS - (ARENA_INITIAL_RADIUS - ARENA_MIN_RADIUS) * eased;

    for (const p of this.players) {
      if (!p.alive) continue;
      const input = this.getPlayerInput(p, dt);
      this.stepPlayerCombat(p, input, dt);
    }

    this.resolvePlayerCollisions();
    this.stepProjectiles(dt);
    this.checkCombatRoundOutcome(dt);
  }

  private stepPlayerCombat(p: PlayerState, input: PlayerInput, dt: number): void {
    p.fireballCd = Math.max(0, p.fireballCd - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.shieldCd = Math.max(0, p.shieldCd - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.dashInvulnTimer = Math.max(0, p.dashInvulnTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.castRecoilTimer = Math.max(0, p.castRecoilTimer - dt);

    if (p.lastDamagedTimer > 0) {
      p.lastDamagedTimer = Math.max(0, p.lastDamagedTimer - dt);
      if (p.lastDamagedTimer === 0) {
        p.lastDamagedBy = null;
      }
    }

    const aimDx = input.aimX - p.x;
    const aimDy = input.aimY - p.y;
    if (aimDx * aimDx + aimDy * aimDy > 1) {
      p.aimAngle = Math.atan2(aimDy, aimDx);
    }

    // Lv 3 Fireball Haste delayed second cast
    if (p.doubleCastTimer > 0) {
      p.doubleCastTimer -= dt;
      if (p.doubleCastTimer <= 0) {
        p.doubleCastTimer = 0;
        this.castFireball(p, true);
      }
    }

    if (input.shield && p.shieldCd <= 0 && p.shieldTimer <= 0) {
      p.shieldTimer = p.shieldMaxDuration;
      p.shieldCd = p.shieldMaxCd;
      this.emitSound('shield');
      this.shockwaves.push({
        x: p.x,
        y: p.y,
        radius: p.radius + 4,
        maxRadius: p.radius + 26,
        color: '#38bdf8',
        lineWidth: 2.5,
        alpha: 0.85,
      });
    }

    if (p.shieldTimer > 0) {
      p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    }

    if (input.dash && p.dashCd <= 0 && p.dashTimer <= 0) {
      let dx = input.moveX;
      let dy = input.moveY;
      const len = Math.hypot(dx, dy);
      if (len > 0.1) {
        dx /= len;
        dy /= len;
      } else {
        dx = Math.cos(p.aimAngle);
        dy = Math.sin(p.aimAngle);
      }
      p.dashDirX = dx;
      p.dashDirY = dy;
      const dashDur = DASH_DURATION_BY_LEVEL[p.upgrades.dashCooldown];
      p.dashTimer = dashDur;
      // Lv 3 Flame Step grants brief invuln/phase window while dashing (capped <= 0.5s)
      p.dashInvulnTimer =
        p.upgrades.dashCooldown >= 3 ? Math.min(DASH_INVULN_MAX_DURATION, dashDur) : 0;
      p.dashCd = p.dashMaxCd;
      p.vx = dx * DASH_SPEED;
      p.vy = dy * DASH_SPEED;
      this.emitSound('dash');
      this.spawnBurst(
        p.x,
        p.y,
        p.dashInvulnTimer > 0 ? 14 : 10,
        p.dashInvulnTimer > 0 ? '#67e8f9' : p.accentColor,
        180,
        3.5
      );
    }

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.vx = p.dashDirX * DASH_SPEED;
      p.vy = p.dashDirY * DASH_SPEED;
      if (this.tick % 2 === 0) {
        p.afterimages.push({ x: p.x, y: p.y, alpha: 0.55 });
      }
      if (p.dashTimer === 0) {
        p.dashInvulnTimer = 0;
        // Trim residual dash momentum so dash distance stays compact (~half original)
        p.vx *= 0.45;
        p.vy *= 0.45;
      }
    } else {
      let mx = input.moveX;
      let my = input.moveY;
      const mLen = Math.hypot(mx, my);
      if (mLen > 1) {
        mx /= mLen;
        my /= mLen;
      }

      const speed = Math.hypot(p.vx, p.vy);
      const isKnockedBack = speed > PLAYER_MAX_SPEED + 40;
      const accelScale = isKnockedBack ? 0.52 : 1.0;
      p.vx += mx * PLAYER_MOVE_ACCEL * accelScale * dt;
      p.vy += my * PLAYER_MOVE_ACCEL * accelScale * dt;

      const damping = isKnockedBack ? PLAYER_KNOCKBACK_FRICTION : PLAYER_FRICTION;
      const dampFactor = Math.exp(-damping * dt);
      p.vx *= dampFactor;
      p.vy *= dampFactor;

      const newSpeed = Math.hypot(p.vx, p.vy);
      if (!isKnockedBack && newSpeed > PLAYER_MAX_SPEED) {
        const s = PLAYER_MAX_SPEED / newSpeed;
        p.vx *= s;
        p.vy *= s;
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const maxWorldDist = ARENA_INITIAL_RADIUS + 185;
    const distFromCenter = Math.hypot(p.x, p.y);
    if (distFromCenter > maxWorldDist) {
      const nx = p.x / distFromCenter;
      const ny = p.y / distFromCenter;
      p.x = nx * maxWorldDist;
      p.y = ny * maxWorldDist;
      p.vx *= 0.4;
      p.vy *= 0.4;
    }

    if (input.fire && p.fireballCd <= 0) {
      this.castFireball(p);
    }

    // Lava hazard check (deadlier lava DPS!)
    const inLava = distFromCenter > this.arenaRadius + p.radius * 0.25;
    p.inLava = inLava;
    if (inLava) {
      p.lavaExposure += dt;
      if (p.invulnTimer <= 0 && p.dashInvulnTimer <= 0) {
        const lavaDmg = LAVA_DPS * dt;
        p.hp -= lavaDmg;
        if (this.tick % 2 === 0) {
          this.particles.push({
            x: p.x + (Math.random() - 0.5) * 22,
            y: p.y + (Math.random() - 0.5) * 22,
            vx: (Math.random() - 0.5) * 75,
            vy: -45 - Math.random() * 85,
            radius: 2.6 + Math.random() * 3.2,
            color: Math.random() < 0.5 ? '#fb923c' : '#fef08a',
            alpha: 0.95,
            life: 0.36,
            maxLife: 0.36,
          });
        }

        const accum = (this.lavaSoundAccum.get(p.id) ?? 0) + dt;
        if (accum >= LAVA_TICK_SOUND_INTERVAL) {
          this.lavaSoundAccum.set(p.id, 0);
          this.emitSound('lavaTick');
        } else {
          this.lavaSoundAccum.set(p.id, accum);
        }

        if (p.hp <= 0) {
          this.handlePlayerDeath(p, p.lastDamagedBy, true);
        }
      }
    } else {
      p.lavaExposure = Math.max(0, p.lavaExposure - dt * 2);
    }

    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].alpha -= dt * 2.8;
      if (p.afterimages[i].alpha <= 0) {
        p.afterimages.splice(i, 1);
      }
    }
  }

  private castFireball(p: PlayerState, isEcho = false): void {
    const radius = FIREBALL_RADIUS_BY_LEVEL[p.upgrades.fireballSize];
    const speed = FIREBALL_SPEED_BY_LEVEL[p.upgrades.fireballSpeed];
    const dirX = Math.cos(p.aimAngle);
    const dirY = Math.sin(p.aimAngle);

    const spawnOffset = p.radius + radius + 5;
    this.projectiles.push({
      id: this.nextProjId++,
      ownerId: p.id,
      color: p.color,
      x: p.x + dirX * spawnOffset,
      y: p.y + dirY * spawnOffset,
      vx: dirX * speed,
      vy: dirY * speed,
      radius,
      baseRadius: radius,
      speed,
      age: 0,
      maxAge: FIREBALL_MAX_AGE,
      reflectedCount: 0,
      supercharged: false,
      hasSplash: p.upgrades.fireballSize >= 3,
      hasHoming: p.upgrades.fireballSpeed >= 3,
      trail: [],
    });

    if (!isEcho) {
      p.fireballCd = p.fireballMaxCd;
      if (p.upgrades.fireballCooldown >= 3) {
        p.doubleCastTimer = FIREBALL_DOUBLE_CAST_DELAY;
      }
    }
    p.castRecoilTimer = 0.14;
    const recoil = isEcho ? 14 : 28;
    p.vx -= dirX * recoil;
    p.vy -= dirY * recoil;
    this.emitSound('fireball');
    this.spawnBurst(p.x + dirX * (p.radius + 6), p.y + dirY * (p.radius + 6), 6, '#fb923c', 120, 3);
  }

  private stepProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.age += dt;

      // Lv 3 Fireball Speed: very slight forward-cone homing
      if (proj.hasHoming) {
        const curAngle = Math.atan2(proj.vy, proj.vx);
        let bestTargetAngle: number | null = null;
        let bestDist = 440;
        for (const p of this.players) {
          if (!p.alive || p.id === proj.ownerId) continue;
          const dx = p.x - proj.x;
          const dy = p.y - proj.y;
          const d = Math.hypot(dx, dy);
          if (d >= bestDist || d < 1) continue;
          const tAngle = Math.atan2(dy, dx);
          let diff = tAngle - curAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) <= 0.92) {
            bestDist = d;
            bestTargetAngle = tAngle;
          }
        }
        if (bestTargetAngle !== null) {
          let diff = bestTargetAngle - curAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = FIREBALL_HOMING_TURN_RATE * dt;
          const nextAngle =
            Math.abs(diff) <= maxTurn ? bestTargetAngle : curAngle + Math.sign(diff) * maxTurn;
          const spd = Math.hypot(proj.vx, proj.vy) || proj.speed;
          proj.vx = Math.cos(nextAngle) * spd;
          proj.vy = Math.sin(nextAngle) * spd;
        }
      }

      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      proj.trail.push({ x: proj.x, y: proj.y, r: proj.radius });
      if (proj.trail.length > (proj.supercharged ? 14 : 9)) {
        proj.trail.shift();
      }

      if (this.tick % 2 === 0) {
        this.particles.push({
          x: proj.x + (Math.random() - 0.5) * proj.radius * 0.9,
          y: proj.y + (Math.random() - 0.5) * proj.radius * 0.9,
          vx: -proj.vx * 0.15 + (Math.random() - 0.5) * 40,
          vy: -proj.vy * 0.15 + (Math.random() - 0.5) * 40,
          radius: 2 + Math.random() * (proj.supercharged ? 3.5 : 2.2),
          color: proj.supercharged ? '#fef9c3' : proj.hasHoming ? '#fde047' : '#fb923c',
          alpha: 0.9,
          life: 0.25,
          maxLife: 0.25,
        });
      }

      if (proj.age >= proj.maxAge || Math.hypot(proj.x, proj.y) > ARENA_INITIAL_RADIUS + 340) {
        this.projectiles.splice(i, 1);
      }
    }

    // Projectile-vs-Projectile Clash
    const toRemove = new Set<number>();
    for (let i = 0; i < this.projectiles.length; i++) {
      const a = this.projectiles[i];
      if (toRemove.has(a.id)) continue;

      for (let j = i + 1; j < this.projectiles.length; j++) {
        const b = this.projectiles[j];
        if (toRemove.has(b.id)) continue;
        if (a.ownerId === b.ownerId && a.reflectedCount === 0 && b.reflectedCount === 0) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const hitDist = a.radius + b.radius;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          this.resolveProjectileClash(a, b, toRemove);
          if (toRemove.has(a.id)) break;
        }
      }
    }

    if (toRemove.size > 0) {
      this.projectiles = this.projectiles.filter((p) => !toRemove.has(p.id));
    }

    // Projectile-vs-Player
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      let consumed = false;

      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.id === proj.ownerId) continue;

        const shieldActive = p.shieldTimer > 0;
        const effectiveRadius = shieldActive ? p.radius + 14 : p.radius;
        const dx = p.x - proj.x;
        const dy = p.y - proj.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= effectiveRadius + proj.radius) {
          if (shieldActive) {
            this.reflectProjectile(p, proj);
          } else if (p.dashInvulnTimer > 0) {
            // Lv 3 Flame Step dash invuln cancels out collided projectiles cleanly!
            consumed = true;
            this.emitSound('clash');
            this.triggerShake(4.5);
            this.spawnBurst(proj.x, proj.y, 18, '#67e8f9', 230, 3.8);
            this.shockwaves.push({
              x: proj.x,
              y: proj.y,
              radius: 8,
              maxRadius: proj.radius * 2.4 + 24,
              color: '#67e8f9',
              lineWidth: 2.8,
              alpha: 0.95,
            });
            this.spawnFloatingText(p.x, p.y - 30, 'PHASE CANCEL!', '#67e8f9', 1.05);
          } else {
            this.hitPlayerWithProjectile(p, proj);
            consumed = true;
          }
          break;
        }
      }

      if (consumed) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private resolveProjectileClash(a: Projectile, b: Projectile, toRemove: Set<number>): void {
    const midX = (a.x + b.x) * 0.5;
    const midY = (a.y + b.y) * 0.5;

    const powerA = getProjectileClashPower(a.radius, a.speed, a.supercharged);
    const powerB = getProjectileClashPower(b.radius, b.speed, b.supercharged);
    const diff = powerA - powerB;
    const equalThreshold = Math.max(powerA, powerB) * 0.08;

    this.emitSound('clash');
    this.triggerShake(5.5);
    this.spawnBurst(midX, midY, 18, '#fde047', 260, 4);
    this.shockwaves.push({
      x: midX,
      y: midY,
      radius: 8,
      maxRadius: (a.radius + b.radius) * 2.1,
      color: '#fbbf24',
      lineWidth: 3,
      alpha: 0.9,
    });

    if (Math.abs(diff) <= equalThreshold) {
      toRemove.add(a.id);
      toRemove.add(b.id);
      this.spawnFloatingText(midX, midY - 12, 'CLASH!', '#fde047', 1.0);
      if (a.hasSplash) this.triggerFireballSplash(midX, midY, a, null);
      if (b.hasSplash) this.triggerFireballSplash(midX, midY, b, null);
    } else if (diff > 0) {
      toRemove.add(b.id);
      const remainRatio = Math.max(0.32, diff / powerA);
      a.radius = Math.max(6.5, a.radius * Math.sqrt(remainRatio));
      const speedRetain = 0.86 + 0.14 * remainRatio;
      a.vx *= speedRetain;
      a.vy *= speedRetain;
      a.speed = Math.hypot(a.vx, a.vy);
      this.spawnFloatingText(midX, midY - 12, 'OVERPOWER!', '#fb923c', 1.05);
      if (b.hasSplash) this.triggerFireballSplash(midX, midY, b, null);
    } else {
      toRemove.add(a.id);
      const remainRatio = Math.max(0.32, Math.abs(diff) / powerB);
      b.radius = Math.max(6.5, b.radius * Math.sqrt(remainRatio));
      const speedRetain = 0.86 + 0.14 * remainRatio;
      b.vx *= speedRetain;
      b.vy *= speedRetain;
      b.speed = Math.hypot(b.vx, b.vy);
      this.spawnFloatingText(midX, midY - 12, 'OVERPOWER!', '#fb923c', 1.05);
      if (a.hasSplash) this.triggerFireballSplash(midX, midY, a, null);
    }
  }

  private reflectProjectile(defender: PlayerState, proj: Projectile): void {
    const playerSpeed = Math.hypot(defender.vx, defender.vy);
    const isDashReflect = defender.dashTimer > 0 || playerSpeed > PLAYER_MAX_SPEED * 1.45;
    const hasMaxShield = defender.upgrades.shieldCooldown >= 3;
    // Diminishing bounce multiplier prevents runaway speed/size when two maxed shields volley back and forth
    const volleyDamp = proj.reflectedCount === 0 ? 1.0 : proj.reflectedCount === 1 ? 0.5 : 0.2;

    const baseSpeed = Math.max(proj.speed, FIREBALL_BASE_SPEED);
    const speedBonus = playerSpeed * (isDashReflect ? 0.82 : 0.45) * (proj.reflectedCount >= 2 ? 0.55 : 1.0);
    const maxShieldSpeedBonus = hasMaxShield ? SHIELD_MAX_LV_SPEED_BONUS * volleyDamp : 0;
    const newSpeed = Math.min(REFLECT_MAX_SPEED, baseSpeed + speedBonus + maxShieldSpeedBonus);

    const dirX = Math.cos(defender.aimAngle);
    const dirY = Math.sin(defender.aimAngle);

    proj.ownerId = defender.id;
    proj.color = defender.color;
    proj.vx = dirX * newSpeed;
    proj.vy = dirY * newSpeed;
    proj.speed = newSpeed;
    proj.age = 0;
    proj.reflectedCount += 1;
    proj.supercharged = proj.supercharged || isDashReflect || hasMaxShield;

    if (hasMaxShield) {
      proj.radius = Math.min(
        REFLECT_MAX_RADIUS,
        proj.radius * (1 + (SHIELD_MAX_LV_SIZE_MULT - 1) * volleyDamp)
      );
    }
    if (isDashReflect) {
      proj.radius = Math.min(REFLECT_MAX_RADIUS, proj.radius * (1 + 0.1 * volleyDamp));
    }

    const offset = defender.radius + proj.radius + 16;
    proj.x = defender.x + dirX * offset;
    proj.y = defender.y + dirY * offset;

    if (isDashReflect || hasMaxShield) {
      const label =
        isDashReflect && hasMaxShield
          ? 'APEX DASH REFLECT!'
          : isDashReflect
            ? 'DASH REFLECT!'
            : 'APEX REFLECT!';
      this.hitstopTimer = isDashReflect ? 0.062 : 0.048;
      this.triggerShake(isDashReflect ? 11 : 8.5);
      this.emitSound('superReflect');
      this.spawnBurst(proj.x, proj.y, isDashReflect ? 26 : 22, '#fef08a', 320, 4.5);
      this.shockwaves.push({
        x: defender.x,
        y: defender.y,
        radius: defender.radius + 8,
        maxRadius: isDashReflect ? 96 : 84,
        color: '#fef08a',
        lineWidth: 4,
        alpha: 1,
      });
      this.spawnFloatingText(defender.x, defender.y - 34, label, '#fef08a', isDashReflect ? 1.25 : 1.15);
    } else {
      this.hitstopTimer = 0.036;
      this.triggerShake(6);
      this.emitSound('reflect');
      this.spawnBurst(proj.x, proj.y, 16, '#38bdf8', 220, 3.5);
      this.shockwaves.push({
        x: defender.x,
        y: defender.y,
        radius: defender.radius + 8,
        maxRadius: 68,
        color: '#38bdf8',
        lineWidth: 3,
        alpha: 0.95,
      });
      this.spawnFloatingText(defender.x, defender.y - 30, 'PARRY!', '#7dd3fc', 1.05);
    }
  }

  private hitPlayerWithProjectile(target: PlayerState, proj: Projectile): void {
    if (target.invulnTimer > 0) {
      this.spawnBurst(proj.x, proj.y, 10, '#ffffff', 160, 3);
      return;
    }

    const dmg = getProjectileDamage(proj.radius) * (proj.supercharged ? 1.25 : 1.0);
    const kb = getProjectileKnockback(proj.radius, proj.speed) * (proj.supercharged ? 1.25 : 1.0);
    const pLen = Math.hypot(proj.vx, proj.vy) || 1;
    const nx = proj.vx / pLen;
    const ny = proj.vy / pLen;

    target.hp -= dmg;
    target.vx += nx * kb;
    target.vy += ny * kb;
    target.dashTimer = 0;
    target.hitFlashTimer = 0.16;
    target.lastDamagedBy = proj.ownerId;
    target.lastDamagedTimer = LAST_HIT_CREDIT_WINDOW;

    this.emitSound('hit');
    this.hitstopTimer = proj.supercharged || proj.radius >= 18 ? 0.048 : 0.025;
    this.triggerShake(proj.supercharged ? 12 : 6 + (proj.radius - FIREBALL_BASE_RADIUS) * 0.4);
    this.spawnBurst(target.x, target.y, proj.supercharged ? 26 : 16, proj.supercharged ? '#fef08a' : '#f97316', 280, 4);
    this.shockwaves.push({
      x: target.x,
      y: target.y,
      radius: 10,
      maxRadius: proj.radius * 3.4,
      color: proj.supercharged ? '#fef08a' : '#fb923c',
      lineWidth: 3,
      alpha: 0.9,
    });
    this.spawnFloatingText(target.x, target.y - 26, `-${Math.round(dmg)}`, '#fca5a5', 0.95);

    if (target.hp <= 0) {
      this.handlePlayerDeath(target, proj.ownerId, false);
    }

    // Lv 3 Fireball Size: fiery splash detonation on impact
    if (proj.hasSplash) {
      this.triggerFireballSplash(target.x, target.y, proj, target.id);
    }
  }

  private triggerFireballSplash(
    cx: number,
    cy: number,
    proj: Projectile,
    directHitId: string | null
  ): void {
    const splashRadius = Math.max(FIREBALL_SPLASH_MIN_RADIUS, proj.radius * FIREBALL_SPLASH_RADIUS_MULT);
    const baseDmg = getProjectileDamage(proj.radius) * FIREBALL_SPLASH_DMG_RATIO * (proj.supercharged ? 1.2 : 1.0);
    const baseKb =
      getProjectileKnockback(proj.radius, proj.speed) * FIREBALL_SPLASH_KB_RATIO * (proj.supercharged ? 1.15 : 1.0);

    this.spawnBurst(cx, cy, 22, '#fb923c', 310, 4.4);
    this.shockwaves.push({
      x: cx,
      y: cy,
      radius: proj.radius * 0.9,
      maxRadius: splashRadius,
      color: '#f97316',
      lineWidth: 4.5,
      alpha: 0.95,
    });
    this.shockwaves.push({
      x: cx,
      y: cy,
      radius: proj.radius * 0.5,
      maxRadius: splashRadius * 0.72,
      color: '#fde047',
      lineWidth: 2.5,
      alpha: 0.85,
    });

    for (const p of this.players) {
      if (!p.alive || p.id === proj.ownerId || p.id === directHitId) continue;
      if (p.invulnTimer > 0 || p.dashInvulnTimer > 0) continue;

      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= splashRadius + p.radius) {
        const falloff = Math.max(0.5, 1 - (dist / (splashRadius + p.radius)) * 0.5);
        const dmg = baseDmg * falloff;
        const kb = baseKb * falloff;
        const nx = dist > 0.01 ? dx / dist : Math.cos(Math.random() * Math.PI * 2);
        const ny = dist > 0.01 ? dy / dist : Math.sin(Math.random() * Math.PI * 2);

        p.hp -= dmg;
        p.vx += nx * kb;
        p.vy += ny * kb;
        p.dashTimer = 0;
        p.hitFlashTimer = 0.14;
        p.lastDamagedBy = proj.ownerId;
        p.lastDamagedTimer = LAST_HIT_CREDIT_WINDOW;
        this.spawnFloatingText(p.x, p.y - 26, `SPLASH -${Math.round(dmg)}`, '#fb923c', 0.95);

        if (p.hp <= 0) {
          this.handlePlayerDeath(p, proj.ownerId, false);
        }
      }
    }
  }

  private handlePlayerDeath(victim: PlayerState, killerId: string | null, byLava: boolean): void {
    victim.doubleCastTimer = 0;
    victim.dashInvulnTimer = 0;

    if (victim.livesRemaining > 0) {
      victim.livesRemaining -= 1;
      const ratio = EXTRA_LIFE_REVIVE_HP_RATIO[victim.upgrades.extraLife] || 0.5;
      victim.hp = Math.max(1, Math.round(victim.maxHp * ratio));
      const angle = Math.random() * Math.PI * 2;
      const r = Math.min(54, this.arenaRadius * 0.35);
      victim.x = Math.cos(angle) * r;
      victim.y = Math.sin(angle) * r;
      victim.vx = 0;
      victim.vy = 0;
      victim.invulnTimer = 1.25;
      victim.inLava = false;
      victim.dashTimer = 0;
      this.emitSound('revive');
      this.triggerShake(8);
      this.spawnBurst(victim.x, victim.y, 28, '#fde047', 240, 4.2);
      this.shockwaves.push({
        x: victim.x,
        y: victim.y,
        radius: 12,
        maxRadius: 88,
        color: '#facc15',
        lineWidth: 3.5,
        alpha: 1,
      });
      this.spawnFloatingText(victim.x, victim.y - 32, 'REVIVE (50% HP)!', '#fde047', 1.2);
      this.pushKillFeed(`${victim.name} revived at 50% HP (${victim.livesRemaining} left)`, '#facc15');
      return;
    }

    victim.alive = false;
    victim.hp = 0;
    victim.deathTime = this.roundTimer;
    this.emitSound('death');
    this.triggerShake(13);
    this.spawnBurst(victim.x, victim.y, 34, victim.color, 300, 4.8);
    this.shockwaves.push({
      x: victim.x,
      y: victim.y,
      radius: 12,
      maxRadius: 110,
      color: victim.color,
      lineWidth: 4,
      alpha: 0.95,
    });

    const killer = killerId && killerId !== victim.id
      ? this.players.find((p) => p.id === killerId)
      : null;

    if (killer) {
      killer.kills += 1;
      killer.roundKills += 1;
      killer.gold += KILL_GOLD_REWARD;
      this.spawnFloatingText(killer.x, killer.y - 32, '+1 KILL · +1g', '#fde047', 1.15);
      const verb = byLava ? 'cast into lava' : 'incinerated';
      this.pushKillFeed(`${killer.name} ${verb} ${victim.name}`, killer.color);
    } else {
      this.pushKillFeed(`${victim.name} succumbed to the caldera`, '#fb923c');
    }
  }

  private checkCombatRoundOutcome(dt: number): void {
    const alivePlayers = this.players.filter((p) => p.alive);
    const hasHumans = this.players.some((p) => !p.isBot);
    const anyHumanAlive = alivePlayers.some((p) => !p.isBot);
    const allHumansEliminated = hasHumans && !anyHumanAlive && alivePlayers.length > 1;

    if (alivePlayers.length <= 1 || allHumansEliminated) {
      this.roundEndHoldTimer += dt;
      if (this.roundEndHoldTimer < (allHumansEliminated ? 0.65 : 0.55)) {
        return;
      }
      const finalAlive = this.players.filter((p) => p.alive);
      const winner =
        finalAlive.length <= 1
          ? (finalAlive[0] ?? null)
          : finalAlive.reduce((best, p) => (p.hp > best.hp ? p : best), finalAlive[0]);
      this.finishRoundWithWinner(winner);
    } else {
      this.roundEndHoldTimer = 0;
    }
  }

  private stepFelhoundRound(dt: number): void {
    const fel = this.felhound;
    const ball = this.ball;
    if (!fel || !ball) return;

    // Inter-round pause in standalone Hungry Hungry Felhound mode
    if (this.felhoundNextRoundTimer > 0) {
      this.felhoundNextRoundTimer -= dt;
      if (this.felhoundNextRoundTimer <= 0) {
        this.startFelhoundTiebreaker(undefined, this.roundNumber + 1);
      }
      return;
    }

    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      if (this.countdownTimer <= 0.45) {
        this.bannerText = 'RUN!';
        this.bannerSubtext = '';
      }
      // Keep ball anchored to initial holder during countdown
      const holder = this.players.find((p) => p.id === ball.holderId && p.alive);
      if (holder) {
        ball.x = holder.x + Math.cos(holder.aimAngle) * 20;
        ball.y = holder.y + Math.sin(holder.aimAngle) * 20;
      }
      for (const p of this.players) {
        if (!p.alive) continue;
        const input = this.getPlayerInput(p, dt);
        p.aimAngle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
      }
      return;
    }

    if (this.bannerText === 'RUN!' && this.felhoundElapsed > 0.7) {
      this.bannerText = '';
    }

    this.felhoundElapsed += dt;

    // 1. Step alive contender Warlocks (NO LAVA, solid stone perimeter)
    for (const p of this.players) {
      if (!p.alive) continue;
      const input = this.getPlayerInput(p, dt);

      p.fireballCd = Math.max(0, p.fireballCd - dt);
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.shieldCd = Math.max(0, p.shieldCd - dt);
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
      p.castRecoilTimer = Math.max(0, p.castRecoilTimer - dt);

      const aimDx = input.aimX - p.x;
      const aimDy = input.aimY - p.y;
      if (aimDx * aimDx + aimDy * aimDy > 1) {
        p.aimAngle = Math.atan2(aimDy, aimDx);
      }

      // Reflect Shield can deflect incoming thrown passes!
      if (input.shield && p.shieldCd <= 0 && p.shieldTimer <= 0) {
        p.shieldTimer = p.shieldMaxDuration;
        p.shieldCd = p.shieldMaxCd;
        this.emitSound('shield');
        this.shockwaves.push({
          x: p.x,
          y: p.y,
          radius: p.radius + 4,
          maxRadius: p.radius + 26,
          color: '#38bdf8',
          lineWidth: 2.5,
          alpha: 0.85,
        });
      }
      if (p.shieldTimer > 0) {
        p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      }

      // Dash for kiting escapes
      if (input.dash && p.dashCd <= 0 && p.dashTimer <= 0) {
        let dx = input.moveX;
        let dy = input.moveY;
        const len = Math.hypot(dx, dy);
        if (len > 0.1) {
          dx /= len;
          dy /= len;
        } else {
          dx = Math.cos(p.aimAngle);
          dy = Math.sin(p.aimAngle);
        }
        p.dashDirX = dx;
        p.dashDirY = dy;
        p.dashTimer = DASH_DURATION_BY_LEVEL[p.upgrades.dashCooldown];
        p.dashCd = p.dashMaxCd;
        p.vx = dx * DASH_SPEED;
        p.vy = dy * DASH_SPEED;
        this.emitSound('dash');
        this.spawnBurst(p.x, p.y, 8, p.accentColor, 160, 3);
      }

      if (p.dashTimer > 0) {
        p.dashTimer = Math.max(0, p.dashTimer - dt);
        p.vx = p.dashDirX * DASH_SPEED;
        p.vy = p.dashDirY * DASH_SPEED;
        if (this.tick % 2 === 0) {
          p.afterimages.push({ x: p.x, y: p.y, alpha: 0.55 });
        }
        if (p.dashTimer === 0) {
          p.vx *= 0.45;
          p.vy *= 0.45;
        }
      } else {
        let mx = input.moveX;
        let my = input.moveY;
        const mLen = Math.hypot(mx, my);
        if (mLen > 1) {
          mx /= mLen;
          my /= mLen;
        }
        p.vx += mx * PLAYER_MOVE_ACCEL * dt;
        p.vy += my * PLAYER_MOVE_ACCEL * dt;
        const damp = Math.exp(-6.2 * dt);
        p.vx *= damp;
        p.vy *= damp;
        const spd = Math.hypot(p.vx, p.vy);
        if (spd > PLAYER_MAX_SPEED) {
          p.vx = (p.vx / spd) * PLAYER_MAX_SPEED;
          p.vy = (p.vy / spd) * PLAYER_MAX_SPEED;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Solid circular arena wall (NO LAVA!)
      const maxR = FELHOUND_ARENA_RADIUS - p.radius - 4;
      const dist = Math.hypot(p.x, p.y);
      if (dist > maxR) {
        const nx = p.x / dist;
        const ny = p.y / dist;
        p.x = nx * maxR;
        p.y = ny * maxR;
        const dot = p.vx * nx + p.vy * ny;
        if (dot > 0) {
          p.vx -= 1.2 * dot * nx;
          p.vy -= 1.2 * dot * ny;
        }
      }

      // Pass the Ball (LMB / J / F) when holding it!
      if (input.fire && ball.holderId === p.id && p.fireballCd <= 0) {
        this.throwHotPotatoBall(p, ball);
      }

      for (let i = p.afterimages.length - 1; i >= 0; i--) {
        p.afterimages[i].alpha -= dt * 3;
        if (p.afterimages[i].alpha <= 0) p.afterimages.splice(i, 1);
      }
    }

    this.resolvePlayerCollisions();

    // 2. Step the Hot Potato Ball
    if (ball.throwGraceTimer > 0) {
      ball.throwGraceTimer = Math.max(0, ball.throwGraceTimer - dt);
    }

    if (ball.holderId) {
      this.looseBallTimer = 0;
      const holder = this.players.find((p) => p.id === ball.holderId && p.alive);
      if (holder) {
        const orbitAngle = this.felhoundElapsed * 4.5;
        ball.x = holder.x + Math.cos(orbitAngle) * (holder.radius + 9);
        ball.y = holder.y + Math.sin(orbitAngle) * (holder.radius + 9);
        ball.vx = holder.vx;
        ball.vy = holder.vy;
        ball.trail.length = 0;
      } else {
        ball.holderId = null;
      }
    } else {
      // Ball is mid-pass!
      this.looseBallTimer += dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 12) ball.trail.shift();

      // Magnetic homing toward the closest rival so passes curve cleanly across the wider arena
      const aliveCandidates = this.players.filter(
        (p) => p.alive && (p.id !== ball.lastThrowerId || this.looseBallTimer > 1.75)
      );
      let nearest: PlayerState | null = null;
      let bestD = Infinity;
      for (const c of aliveCandidates) {
        const d = Math.hypot(c.x - ball.x, c.y - ball.y);
        if (d < bestD) {
          bestD = d;
          nearest = c;
        }
      }
      if (nearest) {
        const desiredAngle = Math.atan2(nearest.y - ball.y, nearest.x - ball.x);
        const currentAngle = Math.atan2(ball.vy, ball.vx);
        let angleDiff = desiredAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        const turnRate = 3.2 + Math.min(4.2, this.looseBallTimer * 4.0);
        const maxStep = turnRate * dt;
        const nextAngle =
          Math.abs(angleDiff) <= maxStep
            ? desiredAngle
            : currentAngle + Math.sign(angleDiff) * maxStep;
        const spd = Math.max(560, Math.hypot(ball.vx, ball.vy));
        ball.vx = Math.cos(nextAngle) * spd;
        ball.vy = Math.sin(nextAngle) * spd;
      }

      // Bounce off arena rim
      const maxBallR = FELHOUND_ARENA_RADIUS - ball.radius - 4;
      const bDist = Math.hypot(ball.x, ball.y);
      if (bDist > maxBallR) {
        const nx = ball.x / bDist;
        const ny = ball.y / bDist;
        ball.x = nx * maxBallR;
        ball.y = ny * maxBallR;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot > 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          this.emitSound('bump');
        }
      }

      // Check player catch or Reflect Shield parry!
      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.id === ball.lastThrowerId && ball.throwGraceTimer > 0) continue;

        const shieldActive = p.shieldTimer > 0;
        const catchDist = (shieldActive ? p.radius + 14 : p.radius + 6) + ball.radius;
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d <= catchDist) {
          if (shieldActive) {
            // Parry the hot potato ball right back toward aim!
            const pSpd = Math.hypot(p.vx, p.vy);
            const boostSpd = Math.min(980, BALL_THROW_SPEED + pSpd * 0.65);
            const dirX = Math.cos(p.aimAngle);
            const dirY = Math.sin(p.aimAngle);
            ball.lastThrowerId = p.id;
            ball.throwGraceTimer = BALL_THROW_GRACE;
            ball.vx = dirX * boostSpd;
            ball.vy = dirY * boostSpd;
            ball.speed = boostSpd;
            ball.x = p.x + dirX * (p.radius + ball.radius + 15);
            ball.y = p.y + dirY * (p.radius + ball.radius + 15);
            this.looseBallTimer = 0;
            this.hitstopTimer = 0.04;
            this.triggerShake(7);
            this.emitSound(p.dashTimer > 0 ? 'superReflect' : 'reflect');
            this.spawnFloatingText(p.x, p.y - 30, 'PARRY PASS!', '#7dd3fc', 1.15);
            this.shockwaves.push({
              x: p.x,
              y: p.y,
              radius: p.radius + 6,
              maxRadius: 72,
              color: '#38bdf8',
              lineWidth: 3,
              alpha: 0.95,
            });
          } else {
            // Caught the ball! Felhound switches target to this player!
            ball.holderId = p.id;
            ball.vx = 0;
            ball.vy = 0;
            ball.speed = 0;
            p.fireballCd = BALL_PASS_COOLDOWN;
            fel.targetPlayerId = p.id;
            this.looseBallTimer = 0;
            this.emitSound('goldenOrb');
            this.spawnBurst(p.x, p.y, 14, '#fde047', 180, 3.5);
            this.spawnFloatingText(p.x, p.y - 28, 'HOUND TARGET!', '#fde047', 1.1);
          }
          break;
        }
      }
    }

    // 3. Step the Drifting, Straight-Line Charging Felhound!
    fel.chompTimer = Math.max(0, fel.chompTimer - dt);

    // Base speed steadily rises as the round goes on
    fel.baseSpeed = Math.min(
      FELHOUND_MAX_BASE_SPEED,
      FELHOUND_BASE_SPEED + this.felhoundElapsed * FELHOUND_BASE_SPEED_PER_SEC
    );
    fel.speed = Math.max(fel.speed, fel.baseSpeed);

    const targetHolder = ball.holderId
      ? this.players.find((p) => p.id === ball.holderId && p.alive) ?? null
      : null;

    fel.targetPlayerId = targetHolder?.id ?? null;
    const chaseX = targetHolder ? targetHolder.x : ball.x;
    const chaseY = targetHolder ? targetHolder.y : ball.y;

    const toDx = chaseX - fel.x;
    const toDy = chaseY - fel.y;
    const desiredAngle = Math.atan2(toDy, toDx);

    // Maintain a true momentum velocity vector that drifts widely at high speed
    const curVelMag = Math.hypot(fel.vx, fel.vy);
    let velAngle = curVelMag > 1 ? Math.atan2(fel.vy, fel.vx) : fel.angle;

    let velDiff = desiredAngle - velAngle;
    while (velDiff > Math.PI) velDiff -= Math.PI * 2;
    while (velDiff < -Math.PI) velDiff += Math.PI * 2;

    const alignment = Math.cos(velDiff);

    // Speed gain: gentle build while drifting, rapid straight-line rocket charge when lined up!
    if (alignment > 0.78) {
      const straightFactor = (alignment - 0.78) / 0.22;
      fel.speed = Math.min(
        fel.maxSpeed,
        fel.speed + (FELHOUND_DRIFT_ACCEL + straightFactor * FELHOUND_STRAIGHT_ACCEL) * dt
      );
    } else {
      fel.speed = Math.min(fel.maxSpeed, fel.speed + FELHOUND_DRIFT_ACCEL * dt);
    }

    // Turn rate stays strong enough at high speeds to pull inward toward the player (never trapped orbiting the rim)
    const baseDriftTurn = FELHOUND_LATERAL_ACCEL / Math.max(150, fel.speed);
    const highSpeedFactor = Math.max(0, Math.min(1, (fel.speed - 260) / (fel.maxSpeed - 260)));
    const minActiveTurn = FELHOUND_MIN_TURN_RATE + highSpeedFactor * FELHOUND_HIGH_SPEED_TURN_BONUS;
    const nearRimBonus = Math.hypot(fel.x, fel.y) > FELHOUND_ARENA_RADIUS - fel.radius - 28 ? 0.85 : 0;
    const maxVelTurn = (Math.max(baseDriftTurn, minActiveTurn) + nearRimBonus) * dt;
    if (Math.abs(velDiff) <= maxVelTurn) {
      velAngle = desiredAngle;
    } else {
      velAngle += Math.sign(velDiff) * maxVelTurn;
    }

    // Visual body snout leans slightly ahead of velocity into the drift
    let bodyDiff = desiredAngle - fel.angle;
    while (bodyDiff > Math.PI) bodyDiff -= Math.PI * 2;
    while (bodyDiff < -Math.PI) bodyDiff += Math.PI * 2;
    const bodyTurn = 4.2 * dt;
    fel.angle = Math.abs(bodyDiff) <= bodyTurn ? desiredAngle : fel.angle + Math.sign(bodyDiff) * bodyTurn;
    let slip = fel.angle - velAngle;
    while (slip > Math.PI) slip -= Math.PI * 2;
    while (slip < -Math.PI) slip += Math.PI * 2;
    if (Math.abs(slip) > 0.45) {
      fel.angle = velAngle + Math.sign(slip) * 0.45;
    }

    fel.vx = Math.cos(velAngle) * fel.speed;
    fel.vy = Math.sin(velAngle) * fel.speed;
    fel.x += fel.vx * dt;
    fel.y += fel.vy * dt;
    fel.stridePhase += dt * (fel.speed / 26);

    // Wall collision: ONLY head-on hits reset speed to base; glancing rim kites preserve speed buildup!
    const maxFelR = FELHOUND_ARENA_RADIUS - fel.radius - 2;
    const felDist = Math.hypot(fel.x, fel.y);
    if (felDist >= maxFelR) {
      const nx = fel.x / Math.max(1, felDist);
      const ny = fel.y / Math.max(1, felDist);
      fel.x = nx * maxFelR;
      fel.y = ny * maxFelR;

      const outwardDot = fel.vx * nx + fel.vy * ny;
      if (outwardDot > 0) {
        const impactCos = outwardDot / Math.max(1, fel.speed);
        const isHeadOn = impactCos >= 0.58; // Within ~54° of perpendicular to the wall

        if (isHeadOn) {
          const prevSpeed = fel.speed;
          const bouncedVx = fel.vx - 1.65 * outwardDot * nx;
          const bouncedVy = fel.vy - 1.65 * outwardDot * ny;
          const bAngle = Math.atan2(bouncedVy, bouncedVx);

          fel.speed = fel.baseSpeed;
          fel.vx = Math.cos(bAngle) * fel.speed;
          fel.vy = Math.sin(bAngle) * fel.speed;
          fel.angle = bAngle;

          if (prevSpeed > fel.baseSpeed + 28) {
            this.emitSound('bump');
            this.triggerShake(7.5);
            this.spawnBurst(fel.x + nx * fel.radius * 0.7, fel.y + ny * fel.radius * 0.7, 20, '#e879f9', 260, 4.2);
            this.shockwaves.push({
              x: fel.x + nx * fel.radius * 0.5,
              y: fel.y + ny * fel.radius * 0.5,
              radius: 10,
              maxRadius: 78,
              color: '#c084fc',
              lineWidth: 3.5,
              alpha: 0.95,
            });
            this.spawnFloatingText(fel.x, fel.y - 34, 'WALL CRASH!', '#e879f9', 1.1);
          }
        } else {
          // Glancing touch along the circular wall: slide smoothly along tangent without losing speed!
          const slideVx = fel.vx - outwardDot * nx;
          const slideVy = fel.vy - outwardDot * ny;
          const slideMag = Math.hypot(slideVx, slideVy);
          if (slideMag > 1) {
            fel.vx = (slideVx / slideMag) * fel.speed;
            fel.vy = (slideVy / slideMag) * fel.speed;
          }
        }
      }
    }

    // Visual trails: crimson charge embers when shooting straight, purple sparks when drifting hard
    const isCharging = alignment > 0.78 && fel.speed > fel.baseSpeed + 50;
    const isDrifting = alignment < 0.72 && fel.speed > fel.baseSpeed + 30;
    if ((isCharging || isDrifting || fel.speed > 260) && this.tick % 2 === 0) {
      this.particles.push({
        x: fel.x - Math.cos(velAngle) * 18 + (Math.random() - 0.5) * 16,
        y: fel.y - Math.sin(velAngle) * 18 + (Math.random() - 0.5) * 16,
        vx: -fel.vx * 0.22 + (Math.random() - 0.5) * (isDrifting ? 90 : 30),
        vy: -fel.vy * 0.22 + (Math.random() - 0.5) * (isDrifting ? 90 : 30),
        radius: 2.5 + Math.random() * (isCharging ? 3.2 : 2.4),
        color: isCharging ? '#f43f5e' : isDrifting ? '#e879f9' : '#c084fc',
        alpha: 0.88,
        life: 0.28,
        maxLife: 0.28,
      });
    }

    // Check Felhound colliding with ANY alive player (lethal even if they aren't the ball holder!)
    for (const p of this.players) {
      if (!p.alive || p.invulnTimer > 0) continue;
      const distToPlayer = Math.hypot(p.x - fel.x, p.y - fel.y);
      const catchDist = fel.radius + p.radius - 4;
      if (distToPlayer <= catchDist) {
        this.devourBallHolder(p, fel, ball);
        break;
      }
    }
  }

  private throwHotPotatoBall(thrower: PlayerState, ball: HotPotatoBall): void {
    // Generous aim assist toward the closest rival inside a 45-degree cone of cursor aim
    let aimAngle = thrower.aimAngle;
    let bestTargetAngle: number | null = null;
    let bestScore = Infinity;
    const maxCone = 0.78; // ~45 degrees

    for (const other of this.players) {
      if (other.id === thrower.id || !other.alive) continue;
      const dx = other.x - thrower.x;
      const dy = other.y - thrower.y;
      const targetAngle = Math.atan2(dy, dx);
      let diff = targetAngle - aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) < maxCone) {
        const score = Math.abs(diff) * 420 + Math.hypot(dx, dy) * 0.35;
        if (score < bestScore) {
          bestScore = score;
          bestTargetAngle = targetAngle;
        }
      }
    }

    if (bestTargetAngle !== null) {
      // Blend 68% toward target so passes snap reliably while preserving skill expression
      let diff = bestTargetAngle - aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      aimAngle += diff * 0.68;
    }

    const dirX = Math.cos(aimAngle);
    const dirY = Math.sin(aimAngle);
    const speed = BALL_THROW_SPEED + Math.hypot(thrower.vx, thrower.vy) * 0.25;

    ball.holderId = null;
    ball.lastThrowerId = thrower.id;
    ball.throwGraceTimer = BALL_THROW_GRACE;
    ball.x = thrower.x + dirX * (thrower.radius + ball.radius + 6);
    ball.y = thrower.y + dirY * (thrower.radius + ball.radius + 6);
    ball.vx = dirX * speed;
    ball.vy = dirY * speed;
    ball.speed = speed;
    ball.trail = [];
    this.looseBallTimer = 0;

    thrower.castRecoilTimer = 0.14;
    thrower.fireballCd = BALL_PASS_COOLDOWN;
    this.emitSound('orb');
    this.spawnBurst(ball.x, ball.y, 10, '#fde047', 160, 3);
  }

  private devourBallHolder(victim: PlayerState, fel: FelhoundEntity, ball: HotPotatoBall): void {
    victim.alive = false;
    victim.hp = 0;
    fel.chompTimer = 0.45;
    this.hitstopTimer = 0.075;
    this.triggerShake(16);
    this.emitSound('death');
    this.spawnBurst(victim.x, victim.y, 38, '#c084fc', 320, 5);
    this.shockwaves.push({
      x: victim.x,
      y: victim.y,
      radius: 14,
      maxRadius: 120,
      color: '#e879f9',
      lineWidth: 4.5,
      alpha: 1,
    });
    this.spawnFloatingText(victim.x, victim.y - 34, 'DEVOURED!', '#f472b6', 1.35);
    this.pushKillFeed(`Felhound devoured ${victim.name}!`, '#e879f9');

    const remaining = this.players.filter((p) => p.alive);
    const hasHumans = this.players.some((p) => !p.isBot);
    const anyHumanAlive = remaining.some((p) => !p.isBot);
    const allHumansEliminated = hasHumans && !anyHumanAlive && remaining.length > 1;

    if (remaining.length <= 1 || allHumansEliminated) {
      const champion =
        remaining.length === 1
          ? remaining[0]
          : remaining.length > 1
            ? remaining[Math.floor(Math.random() * remaining.length)]
            : null;
      this.emitSound('roundWin');

      if (this.gameMode === 'felhound') {
        if (champion) {
          champion.kills += 1; // Tracks round wins in standalone Felhound mode
          this.pushKillFeed(
            `${champion.name} survived Round ${this.roundNumber} (${champion.kills}/${this.targetKills})`,
            champion.color
          );
        }

        if (champion && champion.kills >= this.targetKills) {
          this.matchWinnerId = champion.id;
          this.phase = 'MATCH_OVER';
          this.roundSummary = {
            roundNumber: this.roundNumber,
            winnerId: champion.id,
            winnerName: champion.name,
            wasDraw: false,
            wasFelhoundTiebreaker: true,
            goldAwarded: {},
            reason: `${champion.name} won ${champion.kills} rounds of Hungry Hungry Felhound!`,
          };
          return;
        }

        // Start brief celebration before next Felhound round
        ball.holderId = null;
        ball.vx = 0;
        ball.vy = 0;
        fel.vx = 0;
        fel.vy = 0;
        this.bannerText = allHumansEliminated
          ? 'Devoured!'
          : champion
            ? `${champion.name} Wins Round ${this.roundNumber}!`
            : 'Round Over!';
        this.bannerSubtext = champion
          ? `${champion.name} takes Round ${this.roundNumber} (${champion.kills}/${this.targetKills}) · Next round...`
          : 'Next round starting...';
        this.felhoundNextRoundTimer = allHumansEliminated ? 1.8 : 2.3;
        return;
      }

      this.matchWinnerId = champion?.id ?? null;
      this.phase = 'MATCH_OVER';
      this.roundSummary = {
        roundNumber: this.roundNumber,
        winnerId: champion?.id ?? null,
        winnerName: champion?.name ?? null,
        wasDraw: false,
        wasFelhoundTiebreaker: true,
        goldAwarded: {},
        reason: champion
          ? `${champion.name} outlasted the Hungry Hungry Felhound to claim the Caldera!`
          : 'Hungry Hungry Felhound tiebreaker complete!',
      };
      return;
    }

    // Only reassign the ball & reset charge if the devoured player was holding the ball
    if (ball.holderId === victim.id) {
      const nextHolder = remaining[Math.floor(Math.random() * remaining.length)];
      ball.holderId = nextHolder.id;
      ball.lastThrowerId = null;
      ball.throwGraceTimer = 0;
      ball.vx = 0;
      ball.vy = 0;
      nextHolder.invulnTimer = 0.9;
      nextHolder.fireballCd = BALL_PASS_COOLDOWN;
      fel.targetPlayerId = nextHolder.id;
      // Reset charge back to the current rising baseSpeed for the next chase
      fel.speed = fel.baseSpeed;
      const towardNext = Math.atan2(nextHolder.y - fel.y, nextHolder.x - fel.x);
      fel.vx = Math.cos(towardNext) * fel.speed;
      fel.vy = Math.sin(towardNext) * fel.speed;
      this.pushKillFeed(`${nextHolder.name} has the Ball!`, '#fde047');
    }
  }

  private finishRoundWithWinner(winner: PlayerState | null): void {
    this.emitSound('roundWin');

    const goldAwarded: Record<string, { base: number; kills: number; bonus: number }> = {};
    for (const p of this.players) {
      p.gold += ROUND_BASE_GOLD;
      goldAwarded[p.id] = {
        base: ROUND_BASE_GOLD,
        kills: p.roundKills * KILL_GOLD_REWARD,
        bonus: 0,
      };
    }

    // End-of-game check: Did one or more players reach the score goal (targetKills)?
    const qualifiers = this.players
      .filter((p) => p.kills >= this.targetKills)
      .sort((a, b) => b.kills - a.kills);

    if (qualifiers.length >= 2) {
      // Draw: 2 or more players reached the score goal! Decide via Hungry Hungry Felhound!
      this.pushKillFeed(
        `${qualifiers.length} warlocks reached ${this.targetKills} kills! Hungry Hungry Felhound tiebreaker!`,
        '#e879f9'
      );
      this.startFelhoundTiebreaker(qualifiers.map((p) => p.id));
      return;
    }

    if (qualifiers.length === 1) {
      this.matchWinnerId = qualifiers[0].id;
      this.phase = 'MATCH_OVER';
      this.roundSummary = {
        roundNumber: this.roundNumber,
        winnerId: qualifiers[0].id,
        winnerName: qualifiers[0].name,
        wasDraw: false,
        wasFelhoundTiebreaker: false,
        goldAwarded,
        reason: `${qualifiers[0].name} reached ${qualifiers[0].kills} kills and claimed the Caldera!`,
      };
      return;
    }

    // Otherwise proceed to between-round Arcane Forge Shop
    this.phase = 'SHOP';
    this.shopTimer = SHOP_DURATION;
    this.shopAutoStartTimer = -1;
    this.roundSummary = {
      roundNumber: this.roundNumber,
      winnerId: winner?.id ?? null,
      winnerName: winner?.name ?? null,
      wasDraw: winner === null,
      wasFelhoundTiebreaker: false,
      goldAwarded,
      reason: winner
        ? `${winner.name} survived Round ${this.roundNumber}!`
        : `Mutual elimination in Round ${this.roundNumber}!`,
    };

    for (const p of this.players) {
      p.shopReady = p.isBot;
      if (p.isBot) {
        const purchases = this.botController.chooseShopUpgrades(p);
        for (const key of purchases) {
          this.purchaseUpgrade(p.id, key);
        }
      }
    }
  }

  private resolvePlayerCollisions(): void {
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius;
        if (dist > 0.01 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.52;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const aDashing = a.dashTimer > 0;
          const bDashing = b.dashTimer > 0;

          if (aDashing && bDashing) {
            // Head-on Dash Clash! Both bounce away cleanly
            const clashForce = Math.round(
              (DASH_KNOCKBACK_BY_LEVEL[a.upgrades.dashCooldown] +
                DASH_KNOCKBACK_BY_LEVEL[b.upgrades.dashCooldown]) *
                0.42
            );
            a.dashTimer = 0;
            b.dashTimer = 0;
            a.vx = -nx * clashForce;
            a.vy = -ny * clashForce;
            b.vx = nx * clashForce;
            b.vy = ny * clashForce;
            a.hitFlashTimer = 0.12;
            b.hitFlashTimer = 0.12;
            const midX = (a.x + b.x) * 0.5;
            const midY = (a.y + b.y) * 0.5;
            this.emitSound('clash');
            this.hitstopTimer = 0.04;
            this.triggerShake(8);
            this.spawnBurst(midX, midY, 16, '#fde047', 240, 3.8);
            this.shockwaves.push({
              x: midX,
              y: midY,
              radius: 10,
              maxRadius: 68,
              color: '#fbbf24',
              lineWidth: 3,
              alpha: 0.95,
            });
            this.spawnFloatingText(midX, midY - 18, 'DASH CLASH!', '#fde047', 1.05);
            continue;
          }

          if (aDashing || bDashing) {
            const rammer = aDashing ? a : b;
            const target = aDashing ? b : a;
            const dirX = aDashing ? nx : -nx;
            const dirY = aDashing ? ny : -ny;

            const dashKnockback = DASH_KNOCKBACK_BY_LEVEL[rammer.upgrades.dashCooldown];
            target.vx += dirX * dashKnockback;
            target.vy += dirY * dashKnockback;
            target.hitFlashTimer = 0.14;
            target.lastDamagedBy = rammer.id;
            target.lastDamagedTimer = LAST_HIT_CREDIT_WINDOW;

            // Stop rammer cleanly at impact so they don't overshoot into lava with the target
            rammer.dashTimer = 0;
            rammer.vx = -dirX * 95;
            rammer.vy = -dirY * 95;

            const midX = (rammer.x + target.x) * 0.5;
            const midY = (rammer.y + target.y) * 0.5;
            this.emitSound('hit');
            this.hitstopTimer = 0.036;
            this.triggerShake(7.5);
            this.spawnBurst(midX, midY, 14, rammer.accentColor, 230, 3.6);
            this.shockwaves.push({
              x: midX,
              y: midY,
              radius: 8,
              maxRadius: 62,
              color: rammer.accentColor,
              lineWidth: 3,
              alpha: 0.9,
            });
            this.spawnFloatingText(target.x, target.y - 26, 'BASH!', '#fde047', 1.0);
            continue;
          }

          const relVx = b.vx - a.vx;
          const relVy = b.vy - a.vy;
          const sepVel = relVx * nx + relVy * ny;
          if (sepVel < 0) {
            const impulse = -sepVel * 0.65;
            a.vx -= nx * impulse;
            a.vy -= ny * impulse;
            b.vx += nx * impulse;
            b.vy += ny * impulse;
          }
        }
      }
    }
  }

  private getPlayerInput(p: PlayerState, dt: number): PlayerInput {
    if (p.isBot) {
      return this.botController.computeInput(
        p,
        this.players,
        this.projectiles,
        this.felhound,
        this.ball,
        this.arenaRadius,
        this.phase,
        dt
      );
    }
    return (
      this.remoteInputs.get(p.id) ?? {
        moveX: 0,
        moveY: 0,
        aimX: 0,
        aimY: 0,
        fire: false,
        dash: false,
        shield: false,
      }
    );
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number, radius: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 260) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      const maxLife = 0.22 + Math.random() * 0.28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: radius * (0.55 + Math.random() * 0.65),
        color,
        alpha: 1,
        life: maxLife,
        maxLife,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -44,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
      scale,
    });
  }

  private pushKillFeed(text: string, color: string): void {
    this.killFeed.unshift({
      id: this.nextFeedId++,
      text,
      color,
      timestamp: Date.now(),
    });
    if (this.killFeed.length > 5) {
      this.killFeed.length = 5;
    }
  }

  private updateVisualFx(dt: number): void {
    if (this.shakeMagnitude > 0.1) {
      this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
      this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
      this.shakeMagnitude *= Math.exp(-16 * dt);
    } else {
      this.shakeMagnitude = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-4.5 * dt);
      pt.vy *= Math.exp(-4.5 * dt);
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 13);
      sw.alpha -= dt * 2.9;
      if (sw.alpha <= 0) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-2.8 * dt);
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  public createSnapshot(soundCues: SoundCue[]): NetworkSnapshot {
    return {
      tick: this.tick,
      gameMode: this.gameMode,
      phase: this.phase,
      roundNumber: this.roundNumber,
      targetKills: this.targetKills,
      arenaRadius: Math.round(this.arenaRadius * 10) / 10,
      arenaMaxRadius: this.arenaMaxRadius,
      roundTimer: Math.round(this.roundTimer * 100) / 100,
      felhoundElapsed: Math.round(this.felhoundElapsed * 100) / 100,
      shopTimer: Math.round(this.shopTimer * 10) / 10,
      countdownTimer: Math.round(this.countdownTimer * 100) / 100,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      roundSummary: this.roundSummary,
      matchWinnerId: this.matchWinnerId,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        accentColor: p.accentColor,
        isBot: p.isBot,
        slotIndex: p.slotIndex,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        aimAngle: Math.round(p.aimAngle * 1000) / 1000,
        hp: Math.round(p.hp * 10) / 10,
        maxHp: p.maxHp,
        alive: p.alive,
        livesRemaining: p.livesRemaining,
        maxLives: p.maxLives,
        kills: p.kills,
        roundKills: p.roundKills,
        gold: p.gold,
        upgrades: { ...p.upgrades },
        fireballCd: Math.round(p.fireballCd * 100) / 100,
        fireballMaxCd: p.fireballMaxCd,
        dashCd: Math.round(p.dashCd * 100) / 100,
        dashMaxCd: p.dashMaxCd,
        dashTimer: Math.round(p.dashTimer * 100) / 100,
        dashInvulnTimer: Math.round(p.dashInvulnTimer * 100) / 100,
        shieldCd: Math.round(p.shieldCd * 100) / 100,
        shieldMaxCd: p.shieldMaxCd,
        shieldTimer: Math.round(p.shieldTimer * 100) / 100,
        shieldMaxDuration: p.shieldMaxDuration,
        invulnTimer: Math.round(p.invulnTimer * 100) / 100,
        hitFlashTimer: Math.round(p.hitFlashTimer * 100) / 100,
        castRecoilTimer: Math.round(p.castRecoilTimer * 100) / 100,
        inLava: p.inLava,
        shopReady: p.shopReady,
      })),
      projectiles: this.projectiles.map((pr) => ({
        id: pr.id,
        ownerId: pr.ownerId,
        color: pr.color,
        x: Math.round(pr.x * 10) / 10,
        y: Math.round(pr.y * 10) / 10,
        vx: Math.round(pr.vx),
        vy: Math.round(pr.vy),
        radius: Math.round(pr.radius * 10) / 10,
        baseRadius: pr.baseRadius,
        speed: Math.round(pr.speed),
        reflectedCount: pr.reflectedCount,
        supercharged: pr.supercharged,
        hasSplash: pr.hasSplash,
        hasHoming: pr.hasHoming,
      })),
      felhound: this.felhound
        ? {
            ...this.felhound,
            x: Math.round(this.felhound.x * 10) / 10,
            y: Math.round(this.felhound.y * 10) / 10,
            vx: Math.round(this.felhound.vx),
            vy: Math.round(this.felhound.vy),
            angle: Math.round(this.felhound.angle * 1000) / 1000,
            speed: Math.round(this.felhound.speed),
            baseSpeed: Math.round(this.felhound.baseSpeed),
          }
        : null,
      ball: this.ball
        ? {
            holderId: this.ball.holderId,
            lastThrowerId: this.ball.lastThrowerId,
            throwGraceTimer: Math.round(this.ball.throwGraceTimer * 100) / 100,
            x: Math.round(this.ball.x * 10) / 10,
            y: Math.round(this.ball.y * 10) / 10,
            vx: Math.round(this.ball.vx),
            vy: Math.round(this.ball.vy),
            radius: this.ball.radius,
            speed: Math.round(this.ball.speed),
          }
        : null,
      killFeed: this.killFeed,
      soundCues,
    };
  }

  public applySnapshot(snap: NetworkSnapshot): SoundCue[] {
    this.tick = snap.tick;
    this.gameMode = snap.gameMode ?? 'warlock';
    this.phase = snap.phase;
    this.roundNumber = snap.roundNumber;
    this.targetKills = snap.targetKills;
    this.arenaRadius = snap.arenaRadius;
    this.arenaMaxRadius = snap.arenaMaxRadius;
    this.roundTimer = snap.roundTimer;
    this.felhoundElapsed = snap.felhoundElapsed;
    this.shopTimer = snap.shopTimer;
    this.countdownTimer = snap.countdownTimer;
    this.bannerText = snap.bannerText;
    this.bannerSubtext = snap.bannerSubtext;
    this.roundSummary = snap.roundSummary;
    this.matchWinnerId = snap.matchWinnerId;
    this.killFeed = snap.killFeed;

    const existingById = new Map(this.players.map((p) => [p.id, p]));
    this.players = snap.players.map((sp) => {
      const prev = existingById.get(sp.id);
      const afterimages = prev ? prev.afterimages : [];
      if (sp.dashTimer > 0 && this.tick % 2 === 0) {
        afterimages.push({ x: sp.x, y: sp.y, alpha: 0.5 });
      }
      return {
        ...sp,
        radius: PLAYER_RADIUS,
        dashDirX: Math.cos(sp.aimAngle),
        dashDirY: Math.sin(sp.aimAngle),
        doubleCastTimer: 0,
        lavaExposure: sp.inLava ? 0.5 : 0,
        lastDamagedBy: null,
        lastDamagedTimer: 0,
        deathTime: -1,
        afterimages: afterimages.filter((a) => a.alpha > 0.05).map((a) => ({ ...a, alpha: a.alpha - 0.08 })),
      };
    });

    const prevProjById = new Map(this.projectiles.map((p) => [p.id, p]));
    this.projectiles = snap.projectiles.map((spr) => {
      const prev = prevProjById.get(spr.id);
      const trail = prev
        ? [...prev.trail, { x: spr.x, y: spr.y, r: spr.radius }]
        : [{ x: spr.x, y: spr.y, r: spr.radius }];
      if (trail.length > (spr.supercharged ? 12 : 8)) trail.shift();
      return {
        ...spr,
        age: 0,
        maxAge: FIREBALL_MAX_AGE,
        trail,
      };
    });

    this.felhound = snap.felhound ? { ...snap.felhound } : null;

    if (snap.ball) {
      const prevTrail = this.ball && !snap.ball.holderId ? this.ball.trail : [];
      const trail = snap.ball.holderId
        ? []
        : [...prevTrail, { x: snap.ball.x, y: snap.ball.y }].slice(-12);
      this.ball = { ...snap.ball, trail };
    } else {
      this.ball = null;
    }

    for (const cue of snap.soundCues) {
      if (cue === 'superReflect') this.triggerShake(10);
      else if (cue === 'death') this.triggerShake(13);
      else if (cue === 'hit' || cue === 'clash') this.triggerShake(5);
    }

    return snap.soundCues;
  }
}
