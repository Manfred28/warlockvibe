import { BotController } from './ai';
import {
  ALL_TOGGLEABLE_MODIFIERS,
  ARENA_INITIAL_RADIUS,
  ARENA_MIN_RADIUS,
  ARENA_SHRINK_DURATION,
  BALL_PASS_COOLDOWN,
  BALL_RADIUS,
  BALL_THROW_GRACE,
  BALL_THROW_SPEED,
  BASE_ROUND_MODIFIERS,
  BLINK_MAX_RANGE,
  BUSH_BURN_DPS,
  BUSH_BURN_DURATION,
  BUSH_REGROW_DURATION,
  BUSH_REVEAL_ON_CAST,
  canPlayerAffordAnyUpgrade,
  createDefaultEnabledModifiers,
  createDefaultMatchOptions,
  createDefaultUpgrades,
  DASH_CD_BY_LEVEL,
  DASH_DURATION_BY_LEVEL,
  DASH_INVULN_MAX_DURATION,
  DASH_KNOCKBACK_BY_LEVEL,
  DASH_SPEED,
  DEFAULT_MODIFIER_CHANCE,
  EXTRA_LIFE_REVIVE_HP_RATIO,
  EXTRA_LIVES_BY_LEVEL,
  FELHOUND_ARENA_RADIUS,
  FELHOUND_BASE_SPEED,
  FELHOUND_BASE_SPEED_PER_SEC,
  FELHOUND_CONFUSE_DURATION,
  FELHOUND_DASH_CD_MULT,
  FELHOUND_DRIFT_ACCEL,
  FELHOUND_HIGH_SPEED_TURN_BONUS,
  FELHOUND_ICE_BASE_KB,
  FELHOUND_ICE_RAM_CD,
  FELHOUND_LATERAL_ACCEL,
  FELHOUND_MAX_BASE_SPEED,
  FELHOUND_MAX_SPEED,
  FELHOUND_MIN_TURN_RATE,
  FELHOUND_RADIUS,
  FELHOUND_ROOT_SLOW_MULT,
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
  FIREBALL_SPLASH_AUTO_RANGE,
  FIREBALL_SPLASH_DMG_RATIO,
  FIREBALL_SPLASH_KB_RATIO,
  FIREBALL_SPLASH_MAX_FUSE,
  FIREBALL_SPLASH_MIN_RADIUS,
  FIREBALL_SPLASH_RADIUS_MULT,
  FIXED_DT,
  getProjectileClashPower,
  getProjectileDamage,
  getProjectileKnockback,
  getSkillDef,
  getUpgradePrice,
  ICE_BLOCK_DURATION,
  KILL_GOLD_REWARD,
  LAST_HIT_CREDIT_WINDOW,
  LAVA_BALL_BOOST_DMG_MULT,
  LAVA_BALL_BOOST_KB_MULT,
  LAVA_BALL_BOOST_SIZE_MULT,
  LAVA_BALL_CONTACT_DPS,
  LAVA_BALL_PUSH_FORCE,
  LAVA_DPS,
  LAVA_PATCH_DURATION,
  LAVA_TICK_SOUND_INTERVAL,
  MAX_HP_BY_LEVEL,
  METEOR_TELEGRAPH_TIME,
  MODIFIER_META,
  PLAYER_BASE_HP,
  PLAYER_FRICTION,
  PLAYER_KNOCKBACK_FRICTION,
  PLAYER_MAX_SPEED,
  PLAYER_MOVE_ACCEL,
  PLAYER_PALETTES,
  PLAYER_RADIUS,
  REFLECT_MAX_RADIUS,
  REFLECT_MAX_SPEED,
  ROOT_ORB_MAX_AGE,
  ROOT_ORB_RADIUS,
  ROOT_ORB_SPEED,
  ROOT_ZONE_DURATION,
  ROOT_ZONE_RADIUS,
  ROUND_BASE_GOLD,
  SHIELD_CD_BY_LEVEL,
  SHIELD_DURATION_BY_LEVEL,
  SHIELD_MAX_LV_SIZE_MULT,
  SHIELD_MAX_LV_SPEED_BONUS,
  SHOP_AUTO_START_GRACE,
  SHOP_DURATION,
  SKILL_DEFS,
  SKILL_SELECT_DURATION,
  STEALTH_DURATION,
  SUDDEN_DEATH_MIN_RADIUS,
  SUDDEN_DEATH_SHRINK_DURATION,
} from './constants';
import {
  BaseRoundModifier,
  BushSegment,
  FelhoundEntity,
  FloatingText,
  GameMode,
  GamePhase,
  HotPotatoBall,
  KillFeedItem,
  LavaBallEntity,
  LavaPatch,
  LobbyMember,
  MatchOptions,
  MeteorStrike,
  NetworkSnapshot,
  Particle,
  PlayerInput,
  PlayerState,
  Projectile,
  RootZone,
  RoundModifier,
  RoundSummary,
  Shockwave,
  SkillKey,
  SoundCue,
  ToggleableModifier,
  UpgradeKey,
} from './types';

export class WarlockEngine {
  public tick = 0;
  public gameMode: GameMode = 'warlock';
  public phase: GamePhase = 'TITLE';
  public roundNumber = 1;
  public targetKills = 10;
  public modifiersEnabled = false;
  public modifierChance = DEFAULT_MODIFIER_CHANCE;
  public enabledModifiers: Record<ToggleableModifier, boolean> = createDefaultEnabledModifiers();
  public skillsEnabled = false;
  public activeModifiers: RoundModifier[] = [];
  public mayhemTriggered = false;
  public skillSelectTimer = SKILL_SELECT_DURATION;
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
  public isTiebreakerRound = false;
  private tiebreakerContenderIds: string[] = [];
  public isPaused = false;

  public players: PlayerState[] = [];
  public projectiles: Projectile[] = [];
  public meteors: MeteorStrike[] = [];
  public lavaPatches: LavaPatch[] = [];
  public lavaBalls: LavaBallEntity[] = [];
  public rootZones: RootZone[] = [];
  public bushes: BushSegment[] = [];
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
  private nextHazardId = 1;
  private nextFeedId = 1;
  private meteorSpawnTimer = 0;
  private lavaBallSpawnTimer = 0;
  private looseBallTimer = 0;
  private pendingSoundCues: SoundCue[] = [];
  private lavaSoundAccum = new Map<string, number>();
  private avatarMap = new Map<string, string>();

  public isRemoteClient = false;

  public hasModifier(mod: BaseRoundModifier): boolean {
    return this.activeModifiers.includes(mod);
  }

  public setPlayerAvatar(playerId: string, avatarUrl: string | null): void {
    if (avatarUrl) {
      this.avatarMap.set(playerId, avatarUrl);
    } else {
      this.avatarMap.delete(playerId);
    }
    const p = this.players.find((pl) => pl.id === playerId);
    if (p) {
      p.avatarUrl = avatarUrl ?? undefined;
    }
  }

  public initMatch(
    members: LobbyMember[],
    targetKills: number,
    hostDelayFrames = 0,
    gameMode: GameMode = 'warlock',
    options: MatchOptions = createDefaultMatchOptions()
  ): void {
    this.tick = 0;
    this.gameMode = gameMode;
    this.modifiersEnabled = options.modifiersEnabled;
    this.modifierChance = Math.max(0, Math.min(100, Math.round(options.modifierChance)));
    this.enabledModifiers = {
      ...createDefaultEnabledModifiers(),
      ...(options.enabledModifiers ?? {}),
    };
    this.skillsEnabled = options.skillsEnabled;
    this.activeModifiers = [];
    this.mayhemTriggered = false;
    this.skillSelectTimer = SKILL_SELECT_DURATION;
    this.roundNumber = 1;
    this.targetKills = Math.max(1, Math.min(50, targetKills));
    this.hostInputDelayFrames = hostDelayFrames;
    this.hostInputQueue = [];
    this.remoteInputs.clear();
    this.matchWinnerId = null;
    this.roundSummary = null;
    this.isTiebreakerRound = false;
    this.tiebreakerContenderIds = [];
    this.isPaused = false;
    this.felhoundNextRoundTimer = 0;
    this.killFeed = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.projectiles = [];
    this.meteors = [];
    this.lavaPatches = [];
    this.lavaBalls = [];
    this.rootZones = [];
    this.bushes = [];
    this.felhound = null;
    this.ball = null;

    for (const m of members) {
      if (m.avatarUrl) {
        this.avatarMap.set(m.id, m.avatarUrl);
      }
    }

    const botSkillPool: SkillKey[] = [...SKILL_DEFS.map((s) => s.key)].sort(
      () => Math.random() - 0.5
    );
    let botIdx = 0;

    this.players = members.map((m, idx) => {
      const palette = PLAYER_PALETTES[idx % PLAYER_PALETTES.length];
      const avatar = m.avatarUrl ?? this.avatarMap.get(m.id);
      const player = this.createPlayer(
        m.id,
        m.name,
        palette.color,
        palette.accent,
        m.isBot,
        idx,
        avatar
      );
      if (gameMode === 'warlock' && this.skillsEnabled && m.isBot) {
        const chosenSkill = botSkillPool[botIdx % botSkillPool.length];
        botIdx++;
        const def = getSkillDef(chosenSkill);
        player.skill = chosenSkill;
        player.skillLocked = true;
        player.skillMaxCd = def ? def.cooldown : 12;
        player.skillCd = 0;
      }
      return player;
    });

    if (gameMode === 'felhound') {
      this.startFelhoundTiebreaker(undefined, 1);
    } else if (this.skillsEnabled && this.players.some((p) => !p.isBot)) {
      this.phase = 'SKILL_SELECT';
      this.skillSelectTimer = SKILL_SELECT_DURATION;
      this.arenaRadius = ARENA_INITIAL_RADIUS;
      this.arenaMaxRadius = ARENA_INITIAL_RADIUS;
      this.bannerText = 'Choose Your Skill';
      this.bannerSubtext = 'Locked for the entire match · Cannot be upgraded';
      const count = this.players.length;
      const spawnDist = ARENA_INITIAL_RADIUS * 0.62;
      this.players.forEach((p, idx) => {
        const angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 4;
        p.x = Math.cos(angle) * spawnDist;
        p.y = Math.sin(angle) * spawnDist;
        p.aimAngle = Math.atan2(-p.y, -p.x);
      });
    } else {
      this.startRound(1);
    }
  }

  public selectSkill(playerId: string, skill: SkillKey): boolean {
    if (this.phase !== 'SKILL_SELECT' || !this.skillsEnabled) return false;
    const player = this.players.find((p) => p.id === playerId);
    if (!player || player.skillLocked) return false;
    const def = getSkillDef(skill);
    if (!def) return false;

    player.skill = skill;
    player.skillLocked = true;
    player.skillMaxCd = def.cooldown;
    player.skillCd = 0;
    this.emitSound('buy');
    return true;
  }

  private createPlayer(
    id: string,
    name: string,
    color: string,
    accentColor: string,
    isBot: boolean,
    slotIndex: number,
    avatarUrl?: string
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
      skill: null,
      skillLocked: false,
      skillCd: 0,
      skillMaxCd: 12,
      stealthTimer: 0,
      iceBlockTimer: 0,
      rootedTimer: 0,
      inBush: false,
      bushRevealTimer: 0,
      avatarUrl,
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

  private circleHitsRect(
    cx: number,
    cy: number,
    r: number,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ): boolean {
    const hw = bw * 0.5;
    const hh = bh * 0.5;
    const closestX = Math.max(bx - hw, Math.min(cx, bx + hw));
    const closestY = Math.max(by - hh, Math.min(cy, by + hh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= r * r;
  }

  private spawnBushes(): void {
    this.bushes = [];
    // Outer edge: 2 large vertical rectangular hedges (left & right), seamlessly segmented so players traverse invisibly
    const verticalYs = [-106, 0, 106];
    for (const bx of [-300, 300]) {
      for (const by of verticalYs) {
        this.bushes.push({
          id: this.nextHazardId++,
          x: bx,
          y: by,
          width: 76,
          height: 106,
          state: 'intact',
          stateTimer: 0,
          maxTimer: 0,
          burnedBy: null,
        });
      }
    }

    // Inner edge: 2 large horizontal rectangular hedges (top & bottom), wide enough to easily conceal & traverse
    const horizontalXs = [-104, 0, 104];
    for (const by of [-158, 158]) {
      for (const bx of horizontalXs) {
        this.bushes.push({
          id: this.nextHazardId++,
          x: bx,
          y: by,
          width: 104,
          height: 76,
          state: 'intact',
          stateTimer: 0,
          maxTimer: 0,
          burnedBy: null,
        });
      }
    }
  }

  public startRound(roundNum: number): void {
    this.roundNumber = roundNum;
    this.phase = 'PLAYING';
    this.isTiebreakerRound = false;
    this.tiebreakerContenderIds = [];
    this.arenaRadius = ARENA_INITIAL_RADIUS;
    this.arenaMaxRadius = ARENA_INITIAL_RADIUS;
    this.roundTimer = 0;
    this.felhoundElapsed = 0;
    this.looseBallTimer = 0;
    this.countdownTimer = 2.0;
    this.roundEndHoldTimer = 0;
    this.shopAutoStartTimer = -1;
    this.projectiles = [];
    this.meteors = [];
    this.lavaPatches = [];
    this.lavaBalls = [];
    this.rootZones = [];
    this.bushes = [];
    this.felhound = null;
    this.ball = null;
    this.shockwaves = [];
    this.roundSummary = null;
    this.lavaSoundAccum.clear();

    // Roll configurable chance for a random Round Modifier (including Mayhem = 2 at once!)
    this.activeModifiers = [];
    this.mayhemTriggered = false;
    const enabledPool = ALL_TOGGLEABLE_MODIFIERS.filter((m) => this.enabledModifiers[m]);
    if (
      this.modifiersEnabled &&
      enabledPool.length > 0 &&
      Math.random() * 100 < this.modifierChance
    ) {
      const picked = enabledPool[Math.floor(Math.random() * enabledPool.length)];
      if (picked === 'mayhem') {
        this.mayhemTriggered = true;
        let basePool = BASE_ROUND_MODIFIERS.filter((m) => this.enabledModifiers[m]);
        if (basePool.length < 2) {
          basePool = [...BASE_ROUND_MODIFIERS];
        }
        const shuffled = [...basePool].sort(() => Math.random() - 0.5);
        this.activeModifiers = [shuffled[0], shuffled[1]];
      } else {
        this.activeModifiers = [picked];
      }
    }

    this.meteorSpawnTimer = 1.1;
    this.lavaBallSpawnTimer = 0.8;

    if (this.mayhemTriggered && this.activeModifiers.length >= 2) {
      const m1 = MODIFIER_META[this.activeModifiers[0]];
      const m2 = MODIFIER_META[this.activeModifiers[1]];
      this.bannerText = `Round ${roundNum} · MAYHEM!`;
      this.bannerSubtext = `${m1.name} + ${m2.name}`;
      this.pushKillFeed(`MAYHEM: ${m1.name} + ${m2.name}!`, MODIFIER_META.mayhem.color);
      this.emitSound('felhoundStart');
    } else if (this.activeModifiers.length === 1) {
      const meta = MODIFIER_META[this.activeModifiers[0]];
      this.bannerText = `Round ${roundNum} · ${meta.name}`;
      this.bannerSubtext = meta.description;
      this.pushKillFeed(`MODIFIER: ${meta.name} — ${meta.description}`, meta.color);
      this.emitSound('felhoundStart');
    } else {
      this.bannerText = `Round ${roundNum}`;
      this.bannerSubtext = 'Cast foes into the molten caldera';
    }

    const isFelhoundMod = this.hasModifier('felhound_arena');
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
      const hasteRatio = FIREBALL_CD_BY_LEVEL[p.upgrades.fireballCooldown] / FIREBALL_CD_BY_LEVEL[0];
      p.fireballMaxCd = isFelhoundMod
        ? Math.round(BALL_PASS_COOLDOWN * hasteRatio * 100) / 100
        : FIREBALL_CD_BY_LEVEL[p.upgrades.fireballCooldown];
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
      p.skillCd = 0;
      p.stealthTimer = 0;
      p.iceBlockTimer = 0;
      p.rootedTimer = 0;
      p.inBush = false;
      p.bushRevealTimer = 0;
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

    if (this.hasModifier('bushes')) {
      this.spawnBushes();
    }

    if (isFelhoundMod && this.players.length > 0) {
      const firstHolder = this.players[Math.floor(Math.random() * this.players.length)];
      this.felhound = {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: Math.atan2(firstHolder.y, firstHolder.x),
        radius: FELHOUND_RADIUS,
        speed: FELHOUND_BASE_SPEED,
        baseSpeed: FELHOUND_BASE_SPEED,
        maxSpeed: FELHOUND_MAX_SPEED,
        targetPlayerId: firstHolder.id,
        chompTimer: 0,
        stridePhase: 0,
        angerLevel: 0,
        confusedTimer: 0,
        rootedSlowTimer: 0,
        iceRamCd: 0,
      };
      this.ball = {
        holderId: firstHolder.id,
        lastThrowerId: null,
        throwGraceTimer: 0,
        x: firstHolder.x,
        y: firstHolder.y,
        vx: 0,
        vy: 0,
        radius: BALL_RADIUS,
        speed: 0,
        trail: [],
      };
      this.pushKillFeed(`${firstHolder.name} starts with the Ball!`, '#fde047');
    }
  }

  /**
   * Sudden Death Tiebreaker:
   * Triggered whenever 2+ warlocks tie for the top score at or above targetKills.
   * Forces the Sudden Death modifier (regardless of lobby modifier settings) and only spawns the tied finalists.
   */
  public startSuddenDeathTiebreaker(contenderIds: string[]): void {
    this.phase = 'PLAYING';
    this.isTiebreakerRound = true;
    this.tiebreakerContenderIds = [...contenderIds];
    this.arenaRadius = ARENA_INITIAL_RADIUS;
    this.arenaMaxRadius = ARENA_INITIAL_RADIUS;
    this.roundTimer = 0;
    this.felhoundElapsed = 0;
    this.looseBallTimer = 0;
    this.countdownTimer = 2.1;
    this.roundEndHoldTimer = 0;
    this.shopAutoStartTimer = -1;
    this.projectiles = [];
    this.meteors = [];
    this.lavaPatches = [];
    this.lavaBalls = [];
    this.rootZones = [];
    this.bushes = [];
    this.felhound = null;
    this.ball = null;
    this.shockwaves = [];
    this.roundSummary = null;
    this.lavaSoundAccum.clear();

    // Always force Sudden Death regardless of enabled modifiers
    this.activeModifiers = ['sudden_death'];
    this.mayhemTriggered = false;

    this.bannerText = 'SUDDEN DEATH!';
    this.bannerSubtext = 'Tiebreaker · Only tied leaders compete · Lava closes to 30%';
    this.emitSound('felhoundStart');

    const contenderSet = new Set(contenderIds);
    const contenders = this.players.filter((p) => contenderSet.has(p.id));
    const spawnDist = ARENA_INITIAL_RADIUS * 0.62;
    let cIdx = 0;

    for (const p of this.players) {
      p.vx = 0;
      p.vy = 0;
      p.roundKills = 0;
      p.dashCd = 0;
      p.dashTimer = 0;
      p.dashInvulnTimer = 0;
      p.doubleCastTimer = 0;
      p.shieldCd = 0;
      p.shieldTimer = 0;
      p.skillCd = 0;
      p.stealthTimer = 0;
      p.iceBlockTimer = 0;
      p.rootedTimer = 0;
      p.inBush = false;
      p.bushRevealTimer = 0;
      p.hitFlashTimer = 0;
      p.castRecoilTimer = 0;
      p.inLava = false;
      p.lavaExposure = 0;
      p.lastDamagedBy = null;
      p.lastDamagedTimer = 0;
      p.deathTime = -1;
      p.shopReady = false;
      p.afterimages = [];

      if (contenderSet.has(p.id)) {
        const angle = (cIdx / Math.max(1, contenders.length)) * Math.PI * 2 - Math.PI / 4;
        cIdx++;
        p.x = Math.cos(angle) * spawnDist;
        p.y = Math.sin(angle) * spawnDist;
        p.aimAngle = Math.atan2(-p.y, -p.x);
        p.maxHp = MAX_HP_BY_LEVEL[p.upgrades.extraLife];
        p.hp = p.maxHp;
        p.alive = true;
        p.maxLives = EXTRA_LIVES_BY_LEVEL[p.upgrades.extraLife];
        p.livesRemaining = p.maxLives;
        p.fireballMaxCd = FIREBALL_CD_BY_LEVEL[p.upgrades.fireballCooldown];
        p.fireballCd = 0.25;
        p.dashMaxCd = DASH_CD_BY_LEVEL[p.upgrades.dashCooldown];
        p.shieldMaxCd = SHIELD_CD_BY_LEVEL[p.upgrades.shieldCooldown];
        p.shieldMaxDuration = SHIELD_DURATION_BY_LEVEL[p.upgrades.shieldCooldown];
        p.invulnTimer = 0.6;
      } else {
        p.alive = false;
        p.hp = 0;
        p.livesRemaining = 0;
        p.x = 9999;
        p.y = 9999;
        p.invulnTimer = 0;
      }
    }
  }

  /**
   * Classic Warcraft III Hungry Hungry Felhound mode:
   * No lava. One player holds the Ball. A giant accelerating Felhound chases the ball-holder.
   * Pass the ball with LMB to make the Felhound switch targets, or kite it in circles!
   * Last warlock standing wins the round.
   */
  public startFelhoundTiebreaker(contenderIds?: string[], roundNum?: number): void {
    this.phase = 'FELHOUND';
    this.isTiebreakerRound = false;
    this.tiebreakerContenderIds = [];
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
    this.activeModifiers = [];
    this.mayhemTriggered = false;
    this.projectiles = [];
    this.meteors = [];
    this.lavaPatches = [];
    this.lavaBalls = [];
    this.rootZones = [];
    this.bushes = [];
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
      p.inBush = false;
      p.bushRevealTimer = 0;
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
      p.skillCd = 0;
      p.stealthTimer = 0;
      p.iceBlockTimer = 0;
      p.rootedTimer = 0;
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
      angerLevel: 0,
      confusedTimer: 0,
      rootedSlowTimer: 0,
      iceRamCd: 0,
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
        localInput = { ...localRawInput, fire: false, dash: false, shield: false, skill: false };
      }
    }
    this.remoteInputs.set(localPlayerId, localInput);

    if (this.phase === 'SKILL_SELECT') {
      this.stepSkillSelect(FIXED_DT);
      return;
    }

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

  private stepSkillSelect(dt: number): void {
    this.skillSelectTimer = Math.max(0, this.skillSelectTimer - dt);
    const humans = this.players.filter((p) => !p.isBot);
    const allLocked = humans.every((p) => p.skillLocked);
    if (allLocked || this.skillSelectTimer <= 0) {
      for (const p of humans) {
        if (!p.skillLocked) {
          const fallback: SkillKey = 'blink';
          const def = getSkillDef(fallback)!;
          p.skill = fallback;
          p.skillLocked = true;
          p.skillMaxCd = def.cooldown;
          p.skillCd = 0;
        }
      }
      this.startRound(1);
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
      if (this.ball?.holderId) {
        const holder = this.players.find((p) => p.id === this.ball!.holderId && p.alive);
        if (holder) {
          this.ball.x = holder.x + Math.cos(holder.aimAngle) * 20;
          this.ball.y = holder.y + Math.sin(holder.aimAngle) * 20;
        }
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

    // Continuously shrink safe basalt arena (Sudden Death shrinks much faster & down to 30%!)
    const isSuddenDeath = this.hasModifier('sudden_death');
    const shrinkDuration = isSuddenDeath ? SUDDEN_DEATH_SHRINK_DURATION : ARENA_SHRINK_DURATION;
    const minRadius = isSuddenDeath ? SUDDEN_DEATH_MIN_RADIUS : ARENA_MIN_RADIUS;
    const progress = Math.min(1, this.roundTimer / shrinkDuration);
    const eased = progress * 0.74 + progress * progress * 0.26;
    this.arenaRadius = ARENA_INITIAL_RADIUS - (ARENA_INITIAL_RADIUS - minRadius) * eased;

    this.stepRootZones(dt);
    this.stepModifiers(dt);
    if (this.bushes.length > 0) {
      this.stepBushes(dt);
    }

    for (const p of this.players) {
      if (!p.alive) continue;
      const input = this.getPlayerInput(p, dt);
      this.stepPlayerCombat(p, input, dt);
    }

    this.resolvePlayerCollisions();
    this.stepProjectiles(dt);

    if (this.hasModifier('felhound_arena') && this.felhound && this.ball) {
      this.stepFelhoundInWarlock(dt);
    }

    this.checkCombatRoundOutcome(dt);
  }

  private stepBushes(dt: number): void {
    for (const b of this.bushes) {
      if (b.state === 'destroyed') continue;

      // Lava permanently destroys rectangular bush sections (shrinking caldera rim or Meteor Lava Patches)
      const rimClearance = Math.min(b.width, b.height) * 0.28;
      let touchedLava = Math.hypot(b.x, b.y) > this.arenaRadius - rimClearance;
      if (!touchedLava) {
        for (const patch of this.lavaPatches) {
          if (this.circleHitsRect(patch.x, patch.y, patch.radius * 0.9, b.x, b.y, b.width, b.height)) {
            touchedLava = true;
            break;
          }
        }
      }
      if (touchedLava) {
        b.state = 'destroyed';
        b.stateTimer = 0;
        b.burnedBy = null;
        this.spawnBurst(b.x, b.y, 14, '#fb923c', 160, 3.4);
        continue;
      }

      if (b.state === 'burning') {
        b.stateTimer -= dt;
        if (this.tick % 3 === 0) {
          this.particles.push({
            x: b.x + (Math.random() - 0.5) * b.width * 0.85,
            y: b.y + (Math.random() - 0.5) * b.height * 0.85,
            vx: (Math.random() - 0.5) * 32,
            vy: -42 - Math.random() * 48,
            radius: 2.3 + Math.random() * 2.5,
            color: Math.random() < 0.5 ? '#fb923c' : '#fde047',
            alpha: 0.9,
            life: 0.34,
            maxLife: 0.34,
          });
        }

        // Deal slight burn damage to players standing inside a burning bush rectangle
        for (const p of this.players) {
          if (!p.alive || p.invulnTimer > 0 || p.dashInvulnTimer > 0 || p.iceBlockTimer > 0) {
            continue;
          }
          if (this.circleHitsRect(p.x, p.y, p.radius * 0.45, b.x, b.y, b.width, b.height)) {
            p.hp -= BUSH_BURN_DPS * dt;
            p.hitFlashTimer = Math.max(p.hitFlashTimer, 0.08);
            if (b.burnedBy && b.burnedBy !== p.id) {
              p.lastDamagedBy = b.burnedBy;
              p.lastDamagedTimer = LAST_HIT_CREDIT_WINDOW;
            }
            if (p.hp <= 0) {
              this.handlePlayerDeath(p, p.lastDamagedBy, false);
            }
          }
        }

        if (b.stateTimer <= 0) {
          b.state = 'regrowing';
          b.stateTimer = BUSH_REGROW_DURATION;
          b.maxTimer = BUSH_REGROW_DURATION;
          b.burnedBy = null;
        }
      } else if (b.state === 'regrowing') {
        b.stateTimer -= dt;
        if (b.stateTimer <= 0) {
          b.state = 'intact';
          b.stateTimer = 0;
          b.maxTimer = 0;
        }
      }
    }

    // Determine which players are currently concealed inside intact rectangular bushes
    for (const p of this.players) {
      if (!p.alive) {
        p.inBush = false;
        continue;
      }
      let hidden = false;
      for (const b of this.bushes) {
        if (b.state !== 'intact') continue;
        if (
          Math.abs(p.x - b.x) <= b.width * 0.5 + p.radius * 0.18 &&
          Math.abs(p.y - b.y) <= b.height * 0.5 + p.radius * 0.18
        ) {
          hidden = true;
          break;
        }
      }
      p.inBush = hidden;
    }
  }

  private stepFelhoundInWarlock(dt: number): void {
    const fel = this.felhound;
    const ball = this.ball;
    if (!fel || !ball) return;

    this.felhoundElapsed += dt;

    // 1. Step Hot Potato Ball (no stone wall; won't home toward stealthed or frozen warlocks!)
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
      this.looseBallTimer += dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 12) ball.trail.shift();

      // Magnetic homing: skips stealthed and frozen (Ice Block) warlocks!
      const validTargets = this.players.filter(
        (p) =>
          p.alive &&
          p.stealthTimer <= 0 &&
          p.iceBlockTimer <= 0 &&
          (p.id !== ball.lastThrowerId || this.looseBallTimer > 1.75)
      );
      let nearest: PlayerState | null = null;
      let bestD = Infinity;
      for (const c of validTargets) {
        const d = Math.hypot(c.x - ball.x, c.y - ball.y);
        if (d < bestD) {
          bestD = d;
          nearest = c;
        }
      }
      if (nearest) {
        const toX = nearest.x - ball.x;
        const toY = nearest.y - ball.y;
        const dist = Math.max(1, Math.hypot(toX, toY));
        const dirX = toX / dist;
        const dirY = toY / dist;
        const desiredAngle = Math.atan2(dirY, dirX);
        const curSpd = Math.max(540, Math.hypot(ball.vx, ball.vy));
        const currentAngle = Math.atan2(ball.vy, ball.vx);
        let angleDiff = desiredAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

        // Orbit-proof homing: turn rate tightens sharply as distance closes so ball never orbits players
        const closeBoost = dist < 220 ? ((220 - dist) / 220) * 14.5 : 0;
        const turnRate = 3.8 + Math.min(5.2, this.looseBallTimer * 4.5) + closeBoost;
        const maxStep = turnRate * dt;
        const nextAngle =
          Math.abs(angleDiff) <= maxStep
            ? desiredAngle
            : currentAngle + Math.sign(angleDiff) * maxStep;

        let nextSpd = curSpd;
        if (dist < 180 && Math.abs(angleDiff) > 0.5) {
          nextSpd = Math.max(430, curSpd - 460 * dt);
        }

        ball.vx = Math.cos(nextAngle) * nextSpd;
        ball.vy = Math.sin(nextAngle) * nextSpd;

        if (dist < 150 && Math.abs(angleDiff) > 0.6) {
          const pull = Math.min(1, 8.5 * dt);
          ball.vx = ball.vx * (1 - pull) + dirX * nextSpd * pull;
          ball.vy = ball.vy * (1 - pull) + dirY * nextSpd * pull;
        }
      }

      // Soft outer leash so loose ball doesn't fly off-screen forever (no stone wall!)
      const leashR = ARENA_INITIAL_RADIUS + 150;
      const bDist = Math.hypot(ball.x, ball.y);
      if (bDist > leashR) {
        const nx = ball.x / bDist;
        const ny = ball.y / bDist;
        ball.x = nx * leashR;
        ball.y = ny * leashR;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot > 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
        }
      }

      // Check player catch or Shield / Ice Block reflect!
      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.id === ball.lastThrowerId && ball.throwGraceTimer > 0) continue;

        const reflectActive = p.shieldTimer > 0 || p.iceBlockTimer > 0;
        const sizeBonus = p.upgrades.fireballSize * 2;
        const catchDist = (reflectActive ? p.radius + 14 : p.radius + 6 + sizeBonus) + ball.radius;
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d <= catchDist) {
          if (reflectActive) {
            const pSpd = Math.hypot(p.vx, p.vy);
            const boostSpd = Math.min(1020, Math.max(ball.speed, BALL_THROW_SPEED) + pSpd * 0.65);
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
            ball.holderId = p.id;
            ball.vx = 0;
            ball.vy = 0;
            ball.speed = 0;
            ball.radius = BALL_RADIUS;
            p.fireballCd = p.fireballMaxCd;
            if (ball.lastThrowerId && ball.lastThrowerId !== p.id) {
              p.lastDamagedBy = ball.lastThrowerId;
              p.lastDamagedTimer = LAST_HIT_CREDIT_WINDOW;
            }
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

    // 2. Step the Felhound in Warlock Caldera (no wall reset; reacts to Ice Block, Root, Stealth!)
    fel.chompTimer = Math.max(0, fel.chompTimer - dt);
    fel.confusedTimer = Math.max(0, fel.confusedTimer - dt);
    fel.rootedSlowTimer = Math.max(0, fel.rootedSlowTimer - dt);
    fel.iceRamCd = Math.max(0, fel.iceRamCd - dt);

    // Root zones slightly slow the Felhound
    for (const rz of this.rootZones) {
      if (Math.hypot(fel.x - rz.x, fel.y - rz.y) <= rz.radius + fel.radius * 0.5) {
        fel.rootedSlowTimer = Math.max(fel.rootedSlowTimer, 0.25);
      }
    }

    fel.baseSpeed = Math.min(
      FELHOUND_MAX_BASE_SPEED,
      FELHOUND_BASE_SPEED + this.felhoundElapsed * FELHOUND_BASE_SPEED_PER_SEC
    );
    fel.speed = Math.max(fel.speed, fel.baseSpeed);

    const targetHolder = ball.holderId
      ? this.players.find((p) => p.id === ball.holderId && p.alive) ?? null
      : null;

    fel.targetPlayerId = targetHolder?.id ?? null;

    // Ice Block on ball holder enrages the Felhound!
    const holderFrozen = Boolean(targetHolder && targetHolder.iceBlockTimer > 0);
    if (holderFrozen) {
      fel.angerLevel = Math.min(4.0, fel.angerLevel + dt * 1.45);
      fel.speed = Math.min(fel.maxSpeed + 80, fel.speed + 110 * dt);
    } else {
      fel.angerLevel = Math.max(0, fel.angerLevel - dt * 0.65);
    }

    const chaseX = targetHolder ? targetHolder.x : ball.x;
    const chaseY = targetHolder ? targetHolder.y : ball.y;
    const desiredAngle = Math.atan2(chaseY - fel.y, chaseX - fel.x);

    const curVelMag = Math.hypot(fel.vx, fel.vy);
    let velAngle = curVelMag > 1 ? Math.atan2(fel.vy, fel.vx) : fel.angle;

    if (fel.confusedTimer > 0) {
      // Confused by Stealth for 1.0s: wanders aimlessly before resuming chase
      velAngle += Math.sin(this.felhoundElapsed * 10.5) * 4.1 * dt;
      fel.angle = velAngle;
      const confusedSpeed = Math.min(fel.speed, fel.baseSpeed * 0.85);
      const slowMult = fel.rootedSlowTimer > 0 ? FELHOUND_ROOT_SLOW_MULT : 1.0;
      fel.vx = Math.cos(velAngle) * confusedSpeed * slowMult;
      fel.vy = Math.sin(velAngle) * confusedSpeed * slowMult;
    } else {
      const toX = chaseX - fel.x;
      const toY = chaseY - fel.y;
      const distToTarget = Math.max(1, Math.hypot(toX, toY));
      const dirX = toX / distToTarget;
      const dirY = toY / distToTarget;

      let velDiff = desiredAngle - velAngle;
      while (velDiff > Math.PI) velDiff -= Math.PI * 2;
      while (velDiff < -Math.PI) velDiff += Math.PI * 2;

      const alignment = Math.cos(velDiff);
      const maxSpdCap = fel.maxSpeed + fel.angerLevel * 20;
      if (alignment > 0.68) {
        // Lined up: surge straight toward the target!
        const straightFactor = (alignment - 0.68) / 0.32;
        fel.speed = Math.min(
          maxSpdCap,
          fel.speed + (FELHOUND_DRIFT_ACCEL + straightFactor * FELHOUND_STRAIGHT_ACCEL) * dt
        );
      } else if (alignment > 0.35) {
        // Gentle curve: maintain momentum with slight build
        fel.speed = Math.min(maxSpdCap, fel.speed + FELHOUND_DRIFT_ACCEL * 0.45 * dt);
      } else {
        // Sharp turn in open lava arena (no wall crash): brake excess drift speed so hound whips back in instead of orbiting!
        const cornerTarget = fel.baseSpeed * 1.02;
        if (fel.speed > cornerTarget) {
          fel.speed = Math.max(cornerTarget, fel.speed - 290 * dt);
        }
      }

      const baseDriftTurn = FELHOUND_LATERAL_ACCEL / Math.max(150, fel.speed);
      const highSpeedFactor = Math.max(0, Math.min(1, (fel.speed - 240) / (fel.maxSpeed - 240)));
      const closeTurnBonus = distToTarget < 240 ? ((240 - distToTarget) / 240) * 4.2 : 0;
      const minActiveTurn =
        2.55 + highSpeedFactor * 1.9 + closeTurnBonus + fel.angerLevel * 0.75;
      const maxVelTurn = Math.max(baseDriftTurn, minActiveTurn) * dt;
      if (Math.abs(velDiff) <= maxVelTurn) {
        velAngle = desiredAngle;
      } else {
        velAngle += Math.sign(velDiff) * maxVelTurn;
      }

      let bodyDiff = desiredAngle - fel.angle;
      while (bodyDiff > Math.PI) bodyDiff -= Math.PI * 2;
      while (bodyDiff < -Math.PI) bodyDiff += Math.PI * 2;
      const bodyTurn = 5.4 * dt;
      fel.angle =
        Math.abs(bodyDiff) <= bodyTurn ? desiredAngle : fel.angle + Math.sign(bodyDiff) * bodyTurn;
      let slip = fel.angle - velAngle;
      while (slip > Math.PI) slip -= Math.PI * 2;
      while (slip < -Math.PI) slip += Math.PI * 2;
      if (Math.abs(slip) > 0.42) {
        fel.angle = velAngle + Math.sign(slip) * 0.42;
      }

      const slowMult = fel.rootedSlowTimer > 0 ? FELHOUND_ROOT_SLOW_MULT : 1.0;
      const moveSpd = fel.speed * slowMult;
      fel.vx = Math.cos(velAngle) * moveSpd;
      fel.vy = Math.sin(velAngle) * moveSpd;

      // Direct inward pull when circling close so Felhound NEVER infinitely orbits a player in Warlock Arena
      if (distToTarget < 210 && Math.abs(velDiff) > 0.52) {
        const pull = Math.min(0.65, 4.4 * dt);
        fel.vx = fel.vx * (1 - pull) + dirX * moveSpd * pull;
        fel.vy = fel.vy * (1 - pull) + dirY * moveSpd * pull;
      }
    }

    fel.x += fel.vx * dt;
    fel.y += fel.vy * dt;
    fel.stridePhase += dt * (Math.hypot(fel.vx, fel.vy) / 26);

    // Soft world boundary (NO stone wall, freely crosses lava!)
    const maxWorld = ARENA_INITIAL_RADIUS + 185;
    const felDist = Math.hypot(fel.x, fel.y);
    if (felDist > maxWorld) {
      fel.x = (fel.x / felDist) * maxWorld;
      fel.y = (fel.y / felDist) * maxWorld;
    }

    // Visual trail particles
    if ((fel.speed > fel.baseSpeed + 35 || fel.angerLevel > 0.2) && this.tick % 2 === 0) {
      this.particles.push({
        x: fel.x - Math.cos(velAngle) * 18 + (Math.random() - 0.5) * 16,
        y: fel.y - Math.sin(velAngle) * 18 + (Math.random() - 0.5) * 16,
        vx: -fel.vx * 0.22 + (Math.random() - 0.5) * 60,
        vy: -fel.vy * 0.22 + (Math.random() - 0.5) * 60,
        radius: 2.5 + Math.random() * 2.8,
        color: fel.angerLevel > 0.2 ? '#ef4444' : fel.rootedSlowTimer > 0 ? '#34d399' : '#c084fc',
        alpha: 0.88,
        life: 0.28,
        maxLife: 0.28,
      });
    }

    // Felhound collision with alive players
    for (const p of this.players) {
      if (!p.alive) continue;
      const distToPlayer = Math.hypot(p.x - fel.x, p.y - fel.y);
      const catchDist = fel.radius + p.radius - 3;
      if (distToPlayer > catchDist) continue;

      if (p.iceBlockTimer > 0) {
        // Frozen ball-holder makes the hound angrier & knocks them further and further into the lava!
        if (ball.holderId === p.id && fel.iceRamCd <= 0) {
          fel.iceRamCd = FELHOUND_ICE_RAM_CD;
          fel.angerLevel = Math.min(4.0, fel.angerLevel + 0.65);
          fel.chompTimer = 0.28;

          const pDist = Math.hypot(p.x, p.y);
          let outX: number;
          let outY: number;
          if (pDist > 20) {
            outX = p.x / pDist;
            outY = p.y / pDist;
          } else {
            const dx = p.x - fel.x;
            const dy = p.y - fel.y;
            const dLen = Math.hypot(dx, dy) || 1;
            outX = dx / dLen;
            outY = dy / dLen;
          }

          const ramKb = FELHOUND_ICE_BASE_KB + fel.angerLevel * 175;
          p.vx += outX * ramKb;
          p.vy += outY * ramKb;
          // Slight recoil so the furious hound winds up for the next slam
          fel.vx = -outX * 150;
          fel.vy = -outY * 150;

          this.emitSound('bump');
          this.triggerShake(8.5);
          this.spawnBurst(p.x, p.y, 18, '#67e8f9', 240, 3.8);
          this.spawnBurst(fel.x, fel.y, 12, '#ef4444', 200, 3.5);
          this.shockwaves.push({
            x: p.x,
            y: p.y,
            radius: p.radius + 6,
            maxRadius: 84,
            color: '#f43f5e',
            lineWidth: 3.5,
            alpha: 0.95,
          });
          this.spawnFloatingText(p.x, p.y - 34, 'ANGRY SLAM!', '#fb7185', 1.15);
        }
        continue;
      }

      if (p.invulnTimer > 0 || p.dashInvulnTimer > 0) continue;

      // Devour warlock! Uses handlePlayerDeath so Lv 3 Vitality revive & kill credit still work!
      const wasHolder = ball.holderId === p.id;
      fel.chompTimer = 0.45;
      this.hitstopTimer = 0.065;
      this.spawnFloatingText(p.x, p.y - 34, 'DEVOURED!', '#f472b6', 1.3);
      this.handlePlayerDeath(p, p.lastDamagedBy, false);

      if (!p.alive && wasHolder) {
        const remaining = this.players.filter((pl) => pl.alive);
        if (remaining.length > 0) {
          const nextHolder = remaining[Math.floor(Math.random() * remaining.length)];
          ball.holderId = nextHolder.id;
          ball.lastThrowerId = null;
          ball.throwGraceTimer = 0;
          ball.vx = 0;
          ball.vy = 0;
          nextHolder.invulnTimer = Math.max(nextHolder.invulnTimer, 0.85);
          nextHolder.fireballCd = nextHolder.fireballMaxCd;
          fel.targetPlayerId = nextHolder.id;
          fel.speed = fel.baseSpeed;
          fel.angerLevel = 0;
          const towardNext = Math.atan2(nextHolder.y - fel.y, nextHolder.x - fel.x);
          fel.vx = Math.cos(towardNext) * fel.speed;
          fel.vy = Math.sin(towardNext) * fel.speed;
          this.pushKillFeed(`${nextHolder.name} has the Ball!`, '#fde047');
        } else {
          ball.holderId = null;
        }
      }
      break;
    }
  }

  private stepRootZones(dt: number): void {
    for (let i = this.rootZones.length - 1; i >= 0; i--) {
      const z = this.rootZones[i];
      z.life -= dt;
      if (z.life <= 0) {
        this.rootZones.splice(i, 1);
        continue;
      }

      if (this.tick % 4 === 0) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * z.radius;
        this.particles.push({
          x: z.x + Math.cos(a) * r,
          y: z.y + Math.sin(a) * r,
          vx: (Math.random() - 0.5) * 20,
          vy: -25 - Math.random() * 35,
          radius: 2 + Math.random() * 2,
          color: '#34d399',
          alpha: 0.85,
          life: 0.3,
          maxLife: 0.3,
        });
      }

      for (const p of this.players) {
        if (!p.alive || p.id === z.ownerId) continue;
        if (p.iceBlockTimer > 0 || p.invulnTimer > 0) continue;
        const d = Math.hypot(p.x - z.x, p.y - z.y);
        if (d <= z.radius + p.radius * 0.35) {
          if (p.rootedTimer <= 0) {
            this.spawnFloatingText(p.x, p.y - 28, 'ROOTED!', '#34d399', 1.0);
            this.emitSound('rootSnare');
          }
          p.rootedTimer = Math.max(p.rootedTimer, 0.14);
          p.dashTimer = 0;
          p.dashInvulnTimer = 0;
        }
      }
    }
  }

  private stepModifiers(dt: number): void {
    // 1. Decay any active Lava Patches (left behind by Meteor Shower)
    for (let i = this.lavaPatches.length - 1; i >= 0; i--) {
      const patch = this.lavaPatches[i];
      patch.life -= dt;
      if (patch.life <= 0) {
        this.lavaPatches.splice(i, 1);
        continue;
      }
      if (this.tick % 5 === 0) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * patch.radius * 0.85;
        this.particles.push({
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
    if (this.hasModifier('meteor_shower')) {
      this.meteorSpawnTimer -= dt;
      if (this.meteorSpawnTimer <= 0 && this.meteors.length < 4) {
        this.meteorSpawnTimer = 1.65 + Math.random() * 0.9;
        const alive = this.players.filter((p) => p.alive);
        let mx = 0;
        let my = 0;
        if (alive.length > 0 && Math.random() < 0.4) {
          const target = alive[Math.floor(Math.random() * alive.length)];
          const jitterA = Math.random() * Math.PI * 2;
          const jitterR = Math.random() * 75;
          mx = target.x + Math.cos(jitterA) * jitterR;
          my = target.y + Math.sin(jitterA) * jitterR;
          const d = Math.hypot(mx, my);
          const clampR = Math.max(40, this.arenaRadius * 0.92);
          if (d > clampR) {
            mx = (mx / d) * clampR;
            my = (my / d) * clampR;
          }
        } else {
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * Math.max(50, this.arenaRadius * 0.9);
          mx = Math.cos(a) * r;
          my = Math.sin(a) * r;
        }
        const radius = 30 + Math.random() * 24; // Small-moderate size with variance (30..54px)
        this.meteors.push({
          id: this.nextHazardId++,
          x: mx,
          y: my,
          radius,
          timer: METEOR_TELEGRAPH_TIME,
          maxTimer: METEOR_TELEGRAPH_TIME,
        });
      }
    }

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.timer -= dt;
      if (m.timer <= 0) {
        this.detonateMeteor(m);
        this.meteors.splice(i, 1);
      }
    }

    // 3. Lava Balls modifier
    if (this.hasModifier('lava_balls')) {
      this.lavaBallSpawnTimer -= dt;
      if (this.lavaBallSpawnTimer <= 0 && this.lavaBalls.length < 4) {
        this.lavaBallSpawnTimer = 2.35 + Math.random() * 1.1;
        const entryAngle = Math.random() * Math.PI * 2;
        const spawnR = ARENA_INITIAL_RADIUS + 85;
        const sx = Math.cos(entryAngle) * spawnR;
        const sy = Math.sin(entryAngle) * spawnR;

        // Aim through a random point inside the safe arena so balls cross the fight
        const chordAngle = Math.random() * Math.PI * 2;
        const chordDist = Math.random() * Math.max(40, this.arenaRadius * 0.68);
        const tx = Math.cos(chordAngle) * chordDist;
        const ty = Math.sin(chordAngle) * chordDist;
        const dirAngle = Math.atan2(ty - sy, tx - sx);
        const speed = 185 + Math.random() * 70;
        const radius = 26 + Math.random() * 10;

        this.lavaBalls.push({
          id: this.nextHazardId++,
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

    for (let i = this.lavaBalls.length - 1; i >= 0; i--) {
      const lb = this.lavaBalls[i];
      lb.age += dt;
      lb.x += lb.vx * dt;
      lb.y += lb.vy * dt;

      if (this.tick % 2 === 0) {
        this.particles.push({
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

      // Constant damage & push along path when colliding with players
      const lbSpd = Math.hypot(lb.vx, lb.vy) || 1;
      const lbDirX = lb.vx / lbSpd;
      const lbDirY = lb.vy / lbSpd;

      for (const p of this.players) {
        if (!p.alive || p.invulnTimer > 0 || p.dashInvulnTimer > 0 || p.iceBlockTimer > 0) continue;
        const dx = p.x - lb.x;
        const dy = p.y - lb.y;
        const dist = Math.hypot(dx, dy);
        const hitDist = lb.radius + p.radius;
        if (dist <= hitDist) {
          const nx = dist > 0.01 ? dx / dist : lbDirX;
          const ny = dist > 0.01 ? dy / dist : lbDirY;

          // Deal constant contact damage
          p.hp -= LAVA_BALL_CONTACT_DPS * dt;
          p.hitFlashTimer = Math.max(p.hitFlashTimer, 0.08);
          p.dashTimer = 0;

          // Push player along the lava ball's travel direction + slight radial shove
          p.vx += (lbDirX * 0.72 + nx * 0.28) * LAVA_BALL_PUSH_FORCE * dt;
          p.vy += (lbDirY * 0.72 + ny * 0.28) * LAVA_BALL_PUSH_FORCE * dt;

          // Prevent tunneling through the core of the lava ball
          const overlap = hitDist - dist;
          if (overlap > 0) {
            p.x += (nx * 0.65 + lbDirX * 0.35) * overlap * 0.45;
            p.y += (ny * 0.65 + lbDirY * 0.35) * overlap * 0.45;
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
      }

      if (lb.age >= lb.maxAge || Math.hypot(lb.x, lb.y) > ARENA_INITIAL_RADIUS + 260) {
        this.lavaBalls.splice(i, 1);
      }
    }
  }

  private detonateMeteor(m: MeteorStrike): void {
    this.emitSound('meteor');
    this.triggerShake(9.5);
    this.spawnBurst(m.x, m.y, 28, '#fb923c', 320, 4.8);
    this.spawnBurst(m.x, m.y, 14, '#fef08a', 210, 3.6);
    this.shockwaves.push({
      x: m.x,
      y: m.y,
      radius: 10,
      maxRadius: m.radius * 1.45,
      color: '#f97316',
      lineWidth: 4.5,
      alpha: 0.98,
    });
    this.shockwaves.push({
      x: m.x,
      y: m.y,
      radius: 6,
      maxRadius: m.radius * 0.95,
      color: '#fde047',
      lineWidth: 3,
      alpha: 0.9,
    });

    // Leave a molten lava splotch on the arena floor
    this.lavaPatches.push({
      id: this.nextHazardId++,
      x: m.x,
      y: m.y,
      radius: m.radius * 0.92,
      life: LAVA_PATCH_DURATION,
      maxLife: LAVA_PATCH_DURATION,
    });
    if (this.lavaPatches.length > 7) {
      this.lavaPatches.shift();
    }

    const meteorDmg = Math.round(26 + (m.radius - 30) * 0.55);
    const meteorKb = 650 + (m.radius - 30) * 7.5;

    for (const p of this.players) {
      if (!p.alive || p.invulnTimer > 0 || p.dashInvulnTimer > 0 || p.iceBlockTimer > 0) continue;
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= m.radius + p.radius) {
        const falloff = Math.max(0.55, 1 - (dist / (m.radius + p.radius)) * 0.45);
        const dmg = Math.round(meteorDmg * falloff);
        const kb = meteorKb * falloff;
        const nx = dist > 0.01 ? dx / dist : Math.cos(Math.random() * Math.PI * 2);
        const ny = dist > 0.01 ? dy / dist : Math.sin(Math.random() * Math.PI * 2);

        p.hp -= dmg;
        p.vx += nx * kb;
        p.vy += ny * kb;
        p.dashTimer = 0;
        p.hitFlashTimer = 0.2;
        this.spawnFloatingText(p.x, p.y - 30, `METEOR -${dmg}`, '#fb923c', 1.1);

        if (p.hp <= 0) {
          // Keeps p.lastDamagedBy intact — if nobody damaged them recently, this causes a suicide (-1 pt)
          this.handlePlayerDeath(p, p.lastDamagedBy, false);
        }
      }
    }
  }

  private activateSkill(p: PlayerState, input: PlayerInput): void {
    if (!this.skillsEnabled || !p.skill || p.skillCd > 0 || p.iceBlockTimer > 0) return;

    const skill = p.skill;
    p.skillCd = p.skillMaxCd;

    if (skill === 'stealth') {
      p.stealthTimer = STEALTH_DURATION;
      this.emitSound('stealth');
      this.spawnBurst(p.x, p.y, 16, '#c084fc', 150, 3.4);
      this.shockwaves.push({
        x: p.x,
        y: p.y,
        radius: p.radius,
        maxRadius: p.radius + 32,
        color: '#c084fc',
        lineWidth: 2.2,
        alpha: 0.75,
      });
      this.spawnFloatingText(p.x, p.y - 28, 'SHADOW VEIL', '#d8b4fe', 0.95);
      // In Felhound Hunt modifier: stealth briefly confuses the Felhound for 1.0s if holding the ball!
      if (this.hasModifier('felhound_arena') && this.felhound && this.ball?.holderId === p.id) {
        this.felhound.confusedTimer = FELHOUND_CONFUSE_DURATION;
        this.spawnFloatingText(this.felhound.x, this.felhound.y - 34, 'CONFUSED?!', '#d8b4fe', 1.15);
      }
      return;
    }

    if (skill === 'ice_block') {
      p.iceBlockTimer = ICE_BLOCK_DURATION;
      p.vx = 0;
      p.vy = 0;
      p.dashTimer = 0;
      p.dashInvulnTimer = 0;
      p.doubleCastTimer = 0;
      p.stealthTimer = 0;
      p.rootedTimer = 0;
      this.emitSound('iceBlock');
      this.spawnBurst(p.x, p.y, 20, '#67e8f9', 180, 3.6);
      this.shockwaves.push({
        x: p.x,
        y: p.y,
        radius: p.radius + 2,
        maxRadius: p.radius + 38,
        color: '#67e8f9',
        lineWidth: 3.2,
        alpha: 0.95,
      });
      this.spawnFloatingText(p.x, p.y - 30, 'ICE BLOCK!', '#67e8f9', 1.05);
      return;
    }

    if (skill === 'root_orb') {
      p.stealthTimer = 0;
      if (p.inBush) {
        p.bushRevealTimer = Math.max(p.bushRevealTimer, BUSH_REVEAL_ON_CAST);
      }
      p.castRecoilTimer = 0.12;
      const dirX = Math.cos(p.aimAngle);
      const dirY = Math.sin(p.aimAngle);
      const spawnOffset = p.radius + ROOT_ORB_RADIUS + 5;
      this.projectiles.push({
        id: this.nextProjId++,
        ownerId: p.id,
        kind: 'root_orb',
        color: '#34d399',
        x: p.x + dirX * spawnOffset,
        y: p.y + dirY * spawnOffset,
        vx: dirX * ROOT_ORB_SPEED,
        vy: dirY * ROOT_ORB_SPEED,
        radius: ROOT_ORB_RADIUS,
        baseRadius: ROOT_ORB_RADIUS,
        speed: ROOT_ORB_SPEED,
        age: 0,
        maxAge: ROOT_ORB_MAX_AGE,
        reflectedCount: 0,
        supercharged: false,
        hasSplash: false,
        hasHoming: false,
        lavaBoosted: false,
        trail: [],
      });
      this.emitSound('orb');
      this.spawnBurst(
        p.x + dirX * (p.radius + 6),
        p.y + dirY * (p.radius + 6),
        10,
        '#34d399',
        140,
        3
      );
      return;
    }

    if (skill === 'blink') {
      const originX = p.x;
      const originY = p.y;
      const dx = input.aimX - p.x;
      const dy = input.aimY - p.y;
      const rawDist = Math.hypot(dx, dy);
      const travelDist = Math.min(BLINK_MAX_RANGE, rawDist > 12 ? rawDist : BLINK_MAX_RANGE);
      const angle = rawDist > 12 ? Math.atan2(dy, dx) : p.aimAngle;

      let nx = p.x + Math.cos(angle) * travelDist;
      let ny = p.y + Math.sin(angle) * travelDist;
      const maxBlinkWorld = ARENA_INITIAL_RADIUS + 150;
      const destDist = Math.hypot(nx, ny);
      if (destDist > maxBlinkWorld) {
        nx = (nx / destDist) * maxBlinkWorld;
        ny = (ny / destDist) * maxBlinkWorld;
      }

      // Departure FX
      this.spawnBurst(originX, originY, 16, '#a78bfa', 190, 3.2);
      this.shockwaves.push({
        x: originX,
        y: originY,
        radius: 6,
        maxRadius: 42,
        color: '#a78bfa',
        lineWidth: 2.5,
        alpha: 0.9,
      });

      p.x = nx;
      p.y = ny;
      p.vx = 0;
      p.vy = 0;
      p.dashTimer = 0;
      p.dashInvulnTimer = 0;
      p.rootedTimer = 0;

      // Arrival FX
      this.emitSound('blink');
      this.spawnBurst(p.x, p.y, 18, '#c4b5fd', 210, 3.6);
      this.shockwaves.push({
        x: p.x,
        y: p.y,
        radius: p.radius + 2,
        maxRadius: 54,
        color: '#c4b5fd',
        lineWidth: 3,
        alpha: 0.95,
      });
    }
  }

  private spawnRootZone(x: number, y: number, ownerId: string, color: string): void {
    this.rootZones.push({
      id: this.nextHazardId++,
      ownerId,
      color,
      x,
      y,
      radius: ROOT_ZONE_RADIUS,
      life: ROOT_ZONE_DURATION,
      maxLife: ROOT_ZONE_DURATION,
    });
    this.emitSound('rootSnare');
    this.spawnBurst(x, y, 18, '#34d399', 180, 3.2);
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: ROOT_ZONE_RADIUS,
      color: '#34d399',
      lineWidth: 3,
      alpha: 0.95,
    });
  }

  private stepPlayerCombat(p: PlayerState, input: PlayerInput, dt: number): void {
    p.fireballCd = Math.max(0, p.fireballCd - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.shieldCd = Math.max(0, p.shieldCd - dt);
    p.skillCd = Math.max(0, p.skillCd - dt);
    p.stealthTimer = Math.max(0, p.stealthTimer - dt);
    p.iceBlockTimer = Math.max(0, p.iceBlockTimer - dt);
    p.rootedTimer = Math.max(0, p.rootedTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.dashInvulnTimer = Math.max(0, p.dashInvulnTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.castRecoilTimer = Math.max(0, p.castRecoilTimer - dt);
    p.bushRevealTimer = Math.max(0, p.bushRevealTimer - dt);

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

    // Activate Warlock Skill (Q / R)
    if (input.skill && this.skillsEnabled && p.skill && p.skillCd <= 0 && p.iceBlockTimer <= 0) {
      this.activateSkill(p, input);
    }

    // Ice Block stasis: stuck in place, reflects projectiles, immune to lava/hazards, cannot act.
    // Still integrates external slide velocity so an enraged Felhound can slam a frozen ball-holder further into lava!
    if (p.iceBlockTimer > 0) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const iceDamp = Math.exp(-5.5 * dt);
      p.vx *= iceDamp;
      p.vy *= iceDamp;
      if (Math.hypot(p.vx, p.vy) < 4) {
        p.vx = 0;
        p.vy = 0;
      }
      const maxWorld = ARENA_INITIAL_RADIUS + 185;
      const dC = Math.hypot(p.x, p.y);
      if (dC > maxWorld) {
        p.x = (p.x / dC) * maxWorld;
        p.y = (p.y / dC) * maxWorld;
      }
      p.dashTimer = 0;
      p.dashInvulnTimer = 0;
      p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      p.inLava = false;
      p.lavaExposure = Math.max(0, p.lavaExposure - dt * 2);
      for (let i = p.afterimages.length - 1; i >= 0; i--) {
        p.afterimages[i].alpha -= dt * 2.8;
        if (p.afterimages[i].alpha <= 0) p.afterimages.splice(i, 1);
      }
      return;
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

    const isRooted = p.rootedTimer > 0;

    if (!isRooted && input.dash && p.dashCd <= 0 && p.dashTimer <= 0) {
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

    if (isRooted) {
      p.dashTimer = 0;
      p.dashInvulnTimer = 0;
      // Root locks the player in place (strongly damps velocity to 0)
      const rootDamp = Math.exp(-22 * dt);
      p.vx *= rootDamp;
      p.vy *= rootDamp;
    } else if (p.dashTimer > 0) {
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
      if (this.hasModifier('felhound_arena') && this.ball) {
        if (this.ball.holderId === p.id) {
          this.throwHotPotatoBall(p, this.ball, true);
        }
      } else {
        this.castFireball(p);
      }
    }

    // Lava hazard check: outer caldera lava OR meteor lava patches!
    let inLavaPatch = false;
    for (const patch of this.lavaPatches) {
      if (Math.hypot(p.x - patch.x, p.y - patch.y) <= patch.radius + p.radius * 0.2) {
        inLavaPatch = true;
        break;
      }
    }
    const inLava = distFromCenter > this.arenaRadius + p.radius * 0.25 || inLavaPatch;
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
    // Casting an attack breaks Stealth and briefly reveals from Bushes
    if (p.stealthTimer > 0) {
      p.stealthTimer = 0;
    }
    if (p.inBush) {
      p.bushRevealTimer = Math.max(p.bushRevealTimer, BUSH_REVEAL_ON_CAST);
    }

    const radius = FIREBALL_RADIUS_BY_LEVEL[p.upgrades.fireballSize];
    const speed = FIREBALL_SPEED_BY_LEVEL[p.upgrades.fireballSpeed];
    const dirX = Math.cos(p.aimAngle);
    const dirY = Math.sin(p.aimAngle);

    const spawnOffset = p.radius + radius + 5;
    const hasSplash = p.upgrades.fireballSize >= 3;
    const maxAge = hasSplash
      ? Math.min(FIREBALL_SPLASH_MAX_FUSE, FIREBALL_SPLASH_AUTO_RANGE / Math.max(1, speed))
      : FIREBALL_MAX_AGE;
    this.projectiles.push({
      id: this.nextProjId++,
      ownerId: p.id,
      kind: 'fireball',
      color: p.color,
      x: p.x + dirX * spawnOffset,
      y: p.y + dirY * spawnOffset,
      vx: dirX * speed,
      vy: dirY * speed,
      radius,
      baseRadius: radius,
      speed,
      age: 0,
      maxAge,
      reflectedCount: 0,
      supercharged: false,
      hasSplash,
      hasHoming: p.upgrades.fireballSpeed >= 3,
      lavaBoosted: false,
      trail: [],
    });

    if (!isEcho) {
      p.fireballCd = p.fireballMaxCd;
      if (p.upgrades.fireballCooldown >= 3) {
        p.doubleCastTimer = FIREBALL_DOUBLE_CAST_DELAY;
      }
    }
    p.castRecoilTimer = 0.14;
    if (p.rootedTimer <= 0) {
      const recoil = isEcho ? 14 : 28;
      p.vx -= dirX * recoil;
      p.vy -= dirY * recoil;
    }
    this.emitSound('fireball');
    this.spawnBurst(p.x + dirX * (p.radius + 6), p.y + dirY * (p.radius + 6), 6, '#fb923c', 120, 3);
  }

  private stepProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.age += dt;

      // Lv 3 Fireball Speed: very slight forward-cone homing (ignores stealthed or bush-hidden targets!)
      if (proj.kind === 'fireball' && proj.hasHoming) {
        const curAngle = Math.atan2(proj.vy, proj.vx);
        let bestTargetAngle: number | null = null;
        let bestDist = 440;
        for (const p of this.players) {
          if (!p.alive || p.id === proj.ownerId || p.stealthTimer > 0) continue;
          if (p.inBush && p.bushRevealTimer <= 0 && p.hitFlashTimer <= 0) continue;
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

      // Fireballs passing through intact rectangular Bushes ignite them briefly!
      if (proj.kind === 'fireball' && this.bushes.length > 0) {
        for (const b of this.bushes) {
          if (b.state !== 'intact') continue;
          if (this.circleHitsRect(proj.x, proj.y, proj.radius * 0.85, b.x, b.y, b.width, b.height)) {
            b.state = 'burning';
            b.stateTimer = BUSH_BURN_DURATION;
            b.maxTimer = BUSH_BURN_DURATION;
            b.burnedBy = proj.ownerId;
            this.spawnBurst(b.x, b.y, 10, '#fb923c', 130, 3);
          }
        }
      }

      // Shooting a fireball through a Lava Ball significantly boosts size, damage & knockback!
      if (proj.kind === 'fireball' && !proj.lavaBoosted && this.lavaBalls.length > 0) {
        for (const lb of this.lavaBalls) {
          const d = Math.hypot(proj.x - lb.x, proj.y - lb.y);
          if (d <= lb.radius + proj.radius) {
            proj.lavaBoosted = true;
            proj.supercharged = true;
            proj.radius = Math.min(46, proj.radius * LAVA_BALL_BOOST_SIZE_MULT);
            proj.vx *= 1.12;
            proj.vy *= 1.12;
            proj.speed = Math.hypot(proj.vx, proj.vy);
            this.emitSound('superReflect');
            this.triggerShake(6.5);
            this.spawnBurst(proj.x, proj.y, 22, '#fde047', 260, 4.2);
            this.shockwaves.push({
              x: proj.x,
              y: proj.y,
              radius: proj.radius * 0.6,
              maxRadius: proj.radius * 2.5,
              color: '#facc15',
              lineWidth: 3.5,
              alpha: 0.95,
            });
            this.spawnFloatingText(proj.x, proj.y - 24, 'MAGMA BOOST!', '#fde047', 1.1);
            break;
          }
        }
      }

      if (this.tick % 2 === 0) {
        const pColor =
          proj.kind === 'root_orb'
            ? '#34d399'
            : proj.lavaBoosted
              ? '#fde047'
              : proj.supercharged
                ? '#fef9c3'
                : proj.hasHoming
                  ? '#fde047'
                  : '#fb923c';
        this.particles.push({
          x: proj.x + (Math.random() - 0.5) * proj.radius * 0.9,
          y: proj.y + (Math.random() - 0.5) * proj.radius * 0.9,
          vx: -proj.vx * 0.15 + (Math.random() - 0.5) * 40,
          vy: -proj.vy * 0.15 + (Math.random() - 0.5) * 40,
          radius: 2 + Math.random() * (proj.supercharged ? 3.5 : 2.2),
          color: pColor,
          alpha: 0.9,
          life: 0.25,
          maxLife: 0.25,
        });
      }

      const expiredInFlight = proj.age >= proj.maxAge;
      const outOfBounds = Math.hypot(proj.x, proj.y) > ARENA_INITIAL_RADIUS + 340;
      if (expiredInFlight || outOfBounds) {
        if (proj.kind === 'root_orb') {
          this.spawnRootZone(proj.x, proj.y, proj.ownerId, proj.color);
        } else if (expiredInFlight && proj.kind === 'fireball' && proj.hasSplash) {
          this.triggerFireballSplash(proj.x, proj.y, proj, null);
          this.emitSound('clash');
          this.triggerShake(5.5);
        }
        this.projectiles.splice(i, 1);
      }
    }

    // Projectile-vs-Projectile Clash (only fireballs clash; root orbs pass through)
    const toRemove = new Set<number>();
    for (let i = 0; i < this.projectiles.length; i++) {
      const a = this.projectiles[i];
      if (a.kind !== 'fireball' || toRemove.has(a.id)) continue;

      for (let j = i + 1; j < this.projectiles.length; j++) {
        const b = this.projectiles[j];
        if (b.kind !== 'fireball' || toRemove.has(b.id)) continue;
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

        const reflectActive = p.shieldTimer > 0 || p.iceBlockTimer > 0;
        const effectiveRadius = reflectActive ? p.radius + 14 : p.radius;
        const dx = p.x - proj.x;
        const dy = p.y - proj.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= effectiveRadius + proj.radius) {
          if (reflectActive) {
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
          } else if (proj.kind === 'root_orb') {
            consumed = true;
            if (p.invulnTimer <= 0) {
              p.hp = Math.max(1, p.hp - 6);
              p.hitFlashTimer = 0.12;
              p.lastDamagedBy = proj.ownerId;
              p.lastDamagedTimer = LAST_HIT_CREDIT_WINDOW;
            }
            this.spawnRootZone(p.x, p.y, proj.ownerId, proj.color);
          } else {
            this.hitPlayerWithProjectile(p, proj);
            consumed = true;
          }
          break;
        }
      }

      // Root Orb direct hit on Felhound (in Felhound Hunt modifier): spawns Root Zone & slows hound!
      if (
        !consumed &&
        proj.kind === 'root_orb' &&
        this.felhound &&
        Math.hypot(this.felhound.x - proj.x, this.felhound.y - proj.y) <=
          this.felhound.radius + proj.radius
      ) {
        consumed = true;
        this.felhound.rootedSlowTimer = Math.max(this.felhound.rootedSlowTimer, 0.8);
        this.spawnRootZone(this.felhound.x, this.felhound.y, proj.ownerId, proj.color);
        this.spawnFloatingText(this.felhound.x, this.felhound.y - 34, 'SLOWED!', '#34d399', 1.05);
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
    if (proj.hasSplash) {
      proj.maxAge = Math.max(
        0.48,
        Math.min(FIREBALL_SPLASH_MAX_FUSE, FIREBALL_SPLASH_AUTO_RANGE / Math.max(1, newSpeed))
      );
    }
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
    if (target.invulnTimer > 0 || target.iceBlockTimer > 0) {
      this.spawnBurst(proj.x, proj.y, 10, '#ffffff', 160, 3);
      return;
    }

    const lavaDmgMult = proj.lavaBoosted ? LAVA_BALL_BOOST_DMG_MULT : 1.0;
    const lavaKbMult = proj.lavaBoosted ? LAVA_BALL_BOOST_KB_MULT : 1.0;
    const dmg = getProjectileDamage(proj.radius) * (proj.supercharged ? 1.25 : 1.0) * lavaDmgMult;
    const kb = getProjectileKnockback(proj.radius, proj.speed) * (proj.supercharged ? 1.25 : 1.0) * lavaKbMult;
    const pLen = Math.hypot(proj.vx, proj.vy) || 1;
    const nx = proj.vx / pLen;
    const ny = proj.vy / pLen;

    target.hp -= dmg;
    if (target.rootedTimer <= 0) {
      target.vx += nx * kb;
      target.vy += ny * kb;
    }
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
    const lavaDmgMult = proj.lavaBoosted ? LAVA_BALL_BOOST_DMG_MULT : 1.0;
    const lavaKbMult = proj.lavaBoosted ? LAVA_BALL_BOOST_KB_MULT : 1.0;
    const baseDmg =
      getProjectileDamage(proj.radius) * FIREBALL_SPLASH_DMG_RATIO * (proj.supercharged ? 1.2 : 1.0) * lavaDmgMult;
    const baseKb =
      getProjectileKnockback(proj.radius, proj.speed) * FIREBALL_SPLASH_KB_RATIO * (proj.supercharged ? 1.15 : 1.0) * lavaKbMult;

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

    // Splash detonation also ignites intact bushes within blast radius
    if (this.bushes.length > 0) {
      for (const b of this.bushes) {
        if (b.state !== 'intact') continue;
        if (this.circleHitsRect(cx, cy, splashRadius, b.x, b.y, b.width, b.height)) {
          b.state = 'burning';
          b.stateTimer = BUSH_BURN_DURATION;
          b.maxTimer = BUSH_BURN_DURATION;
          b.burnedBy = proj.ownerId;
        }
      }
    }

    for (const p of this.players) {
      if (!p.alive || p.id === proj.ownerId || p.id === directHitId) continue;
      if (p.invulnTimer > 0 || p.dashInvulnTimer > 0 || p.iceBlockTimer > 0) continue;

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
        if (p.rootedTimer <= 0) {
          p.vx += nx * kb;
          p.vy += ny * kb;
        }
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
    victim.stealthTimer = 0;
    victim.iceBlockTimer = 0;
    victim.rootedTimer = 0;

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
      victim.kills -= 1;
      this.spawnFloatingText(victim.x, victim.y - 34, '-1 SUICIDE', '#f87171', 1.2);
      this.pushKillFeed(`${victim.name} suicided (-1 pt)`, '#f87171');
    }
  }

  private resolveRemainingBotSkirmish(survivors: PlayerState[]): PlayerState | null {
    if (survivors.length === 0) return null;
    if (survivors.length === 1) return survivors[0];

    const pool = [...survivors];
    while (pool.length > 1) {
      // Weight each bot's survival odds by remaining HP + extra lives + slight skirmish variance
      let weakestIdx = 0;
      let weakestScore = Infinity;
      for (let i = 0; i < pool.length; i++) {
        const b = pool[i];
        const effectiveHp = Math.max(1, b.hp) + b.livesRemaining * b.maxHp * 0.5;
        const score = (effectiveHp + 20) * (0.65 + Math.random() * 0.7);
        if (score < weakestScore) {
          weakestScore = score;
          weakestIdx = i;
        }
      }

      const victim = pool.splice(weakestIdx, 1)[0];

      // Pick killer from remaining bots (favor lastDamagedBy if that bot is still in the fight)
      let killer: PlayerState | null = null;
      if (victim.lastDamagedBy) {
        const recentAttacker = pool.find((b) => b.id === victim.lastDamagedBy);
        if (recentAttacker && Math.random() < 0.75) {
          killer = recentAttacker;
        }
      }
      if (!killer) {
        let totalWeight = 0;
        const weights = pool.map((b) => {
          const w = Math.max(15, b.hp + b.livesRemaining * 40 + 25);
          totalWeight += w;
          return w;
        });
        let roll = Math.random() * totalWeight;
        killer = pool[0];
        for (let i = 0; i < pool.length; i++) {
          roll -= weights[i];
          if (roll <= 0) {
            killer = pool[i];
            break;
          }
        }
      }

      victim.alive = false;
      victim.hp = 0;
      victim.livesRemaining = 0;
      victim.deathTime = this.roundTimer;

      if (!this.isTiebreakerRound) {
        killer.kills += 1;
        killer.roundKills += 1;
        killer.gold += KILL_GOLD_REWARD;
        this.pushKillFeed(`${killer.name} finished ${victim.name}`, killer.color);
      }
    }

    return pool[0] ?? null;
  }

  private checkCombatRoundOutcome(dt: number): void {
    const alivePlayers = this.players.filter((p) => p.alive);
    const activeRoster = this.isTiebreakerRound
      ? this.players.filter((p) => this.tiebreakerContenderIds.includes(p.id))
      : this.players;
    const hasHumans = activeRoster.some((p) => !p.isBot);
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
          : this.resolveRemainingBotSkirmish(finalAlive);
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
        const toX = nearest.x - ball.x;
        const toY = nearest.y - ball.y;
        const dist = Math.max(1, Math.hypot(toX, toY));
        const dirX = toX / dist;
        const dirY = toY / dist;
        const desiredAngle = Math.atan2(dirY, dirX);
        const curSpd = Math.max(560, Math.hypot(ball.vx, ball.vy));
        const currentAngle = Math.atan2(ball.vy, ball.vx);
        let angleDiff = desiredAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

        // Orbit-proof homing: turn rate tightens sharply as distance closes so ball never orbits players
        const closeBoost = dist < 220 ? ((220 - dist) / 220) * 14.5 : 0;
        const turnRate = 3.8 + Math.min(5.2, this.looseBallTimer * 4.5) + closeBoost;
        const maxStep = turnRate * dt;
        const nextAngle =
          Math.abs(angleDiff) <= maxStep
            ? desiredAngle
            : currentAngle + Math.sign(angleDiff) * maxStep;

        let nextSpd = curSpd;
        if (dist < 180 && Math.abs(angleDiff) > 0.5) {
          nextSpd = Math.max(440, curSpd - 460 * dt);
        }

        ball.vx = Math.cos(nextAngle) * nextSpd;
        ball.vy = Math.sin(nextAngle) * nextSpd;

        if (dist < 150 && Math.abs(angleDiff) > 0.6) {
          const pull = Math.min(1, 8.5 * dt);
          ball.vx = ball.vx * (1 - pull) + dirX * nextSpd * pull;
          ball.vy = ball.vy * (1 - pull) + dirY * nextSpd * pull;
        }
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

    const distToTarget = Math.max(1, Math.hypot(toDx, toDy));
    // Speed gain: gentle build while drifting, rapid straight-line rocket charge when lined up!
    if (alignment > 0.78) {
      const straightFactor = (alignment - 0.78) / 0.22;
      fel.speed = Math.min(
        fel.maxSpeed,
        fel.speed + (FELHOUND_DRIFT_ACCEL + straightFactor * FELHOUND_STRAIGHT_ACCEL) * dt
      );
    } else if (alignment < 0.22 && distToTarget < 175) {
      // Prevent tight endless orbiting around a player in open space
      fel.speed = Math.max(fel.baseSpeed, fel.speed - 170 * dt);
    } else {
      fel.speed = Math.min(fel.maxSpeed, fel.speed + FELHOUND_DRIFT_ACCEL * dt);
    }

    // Turn rate stays strong enough at high speeds to pull inward toward the player (never trapped orbiting)
    const baseDriftTurn = FELHOUND_LATERAL_ACCEL / Math.max(150, fel.speed);
    const highSpeedFactor = Math.max(0, Math.min(1, (fel.speed - 260) / (fel.maxSpeed - 260)));
    const closeTurnBonus = distToTarget < 185 ? ((185 - distToTarget) / 185) * 1.9 : 0;
    const minActiveTurn =
      FELHOUND_MIN_TURN_RATE + highSpeedFactor * FELHOUND_HIGH_SPEED_TURN_BONUS + closeTurnBonus;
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

  private throwHotPotatoBall(
    thrower: PlayerState,
    ball: HotPotatoBall,
    useUpgrades = false
  ): void {
    if (thrower.inBush) {
      thrower.bushRevealTimer = Math.max(thrower.bushRevealTimer, BUSH_REVEAL_ON_CAST);
    }

    // Generous aim assist toward the closest rival inside a 45-degree cone of cursor aim
    // Never auto-aims toward stealthed or frozen (Ice Block) warlocks!
    let aimAngle = thrower.aimAngle;
    let bestTargetAngle: number | null = null;
    let bestScore = Infinity;
    const maxCone = 0.78; // ~45 degrees

    for (const other of this.players) {
      if (other.id === thrower.id || !other.alive) continue;
      if (other.stealthTimer > 0 || other.iceBlockTimer > 0) continue;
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
    const speedScale = useUpgrades
      ? FIREBALL_SPEED_BY_LEVEL[thrower.upgrades.fireballSpeed] / FIREBALL_BASE_SPEED
      : 1.0;
    const speed = BALL_THROW_SPEED * speedScale + Math.hypot(thrower.vx, thrower.vy) * 0.25;

    ball.holderId = null;
    ball.lastThrowerId = thrower.id;
    ball.throwGraceTimer = BALL_THROW_GRACE;
    ball.radius = useUpgrades
      ? Math.round(BALL_RADIUS * (1 + thrower.upgrades.fireballSize * 0.14) * 10) / 10
      : BALL_RADIUS;
    ball.x = thrower.x + dirX * (thrower.radius + ball.radius + 6);
    ball.y = thrower.y + dirY * (thrower.radius + ball.radius + 6);
    ball.vx = dirX * speed;
    ball.vy = dirY * speed;
    ball.speed = speed;
    ball.trail = [];
    this.looseBallTimer = 0;

    thrower.castRecoilTimer = 0.14;
    thrower.fireballCd = useUpgrades ? thrower.fireballMaxCd : BALL_PASS_COOLDOWN;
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

    // Sudden Death Tiebreaker resolution: last tied finalist standing wins the match immediately!
    if (this.isTiebreakerRound) {
      if (winner) {
        this.isTiebreakerRound = false;
        this.tiebreakerContenderIds = [];
        this.matchWinnerId = winner.id;
        this.phase = 'MATCH_OVER';
        this.roundSummary = {
          roundNumber: this.roundNumber,
          winnerId: winner.id,
          winnerName: winner.name,
          wasDraw: false,
          wasFelhoundTiebreaker: false,
          goldAwarded: {},
          reason: `${winner.name} won the Sudden Death tiebreaker to claim the Caldera!`,
        };
        return;
      }
      // Mutual elimination during tiebreaker: rematch Sudden Death between the same tied players!
      this.pushKillFeed('Mutual kill in tiebreaker! Sudden Death rematch!', '#f87171');
      this.startSuddenDeathTiebreaker(this.tiebreakerContenderIds);
      return;
    }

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

    if (qualifiers.length > 0) {
      const topKills = qualifiers[0].kills;
      const tiedLeaders = qualifiers.filter((p) => p.kills === topKills);

      if (tiedLeaders.length >= 2) {
        // Draw: 2+ warlocks tied at the top score! Final Sudden Death round with only tied players.
        const names = tiedLeaders.map((p) => p.name).join(' vs ');
        this.pushKillFeed(
          `DRAW at ${topKills} kills (${names})! Sudden Death tiebreaker!`,
          '#f87171'
        );
        this.startSuddenDeathTiebreaker(tiedLeaders.map((p) => p.id));
        return;
      }

      const champion = tiedLeaders[0];
      this.matchWinnerId = champion.id;
      this.phase = 'MATCH_OVER';
      this.roundSummary = {
        roundNumber: this.roundNumber,
        winnerId: champion.id,
        winnerName: champion.name,
        wasDraw: false,
        wasFelhoundTiebreaker: false,
        goldAwarded,
        reason: `${champion.name} reached ${champion.kills} kills and claimed the Caldera!`,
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

            if (target.iceBlockTimer > 0) {
              // Bounces off Ice Block without moving the frozen warlock!
              rammer.dashTimer = 0;
              rammer.vx = -dirX * 180;
              rammer.vy = -dirY * 180;
              this.emitSound('iceBlock');
              this.spawnBurst(target.x, target.y, 12, '#67e8f9', 180, 3);
              continue;
            }

            const dashKnockback = DASH_KNOCKBACK_BY_LEVEL[rammer.upgrades.dashCooldown];
            if (target.rootedTimer <= 0) {
              target.vx += dirX * dashKnockback;
              target.vy += dirY * dashKnockback;
            }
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

          if (a.iceBlockTimer > 0 || b.iceBlockTimer > 0) {
            // Keep Ice Block anchored in place
            if (a.iceBlockTimer > 0) {
              a.x += nx * overlap;
              a.y += ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;
            } else {
              b.x -= nx * overlap;
              b.y -= ny * overlap;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
            }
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
        dt,
        this.meteors,
        this.lavaPatches,
        this.lavaBalls,
        this.bushes,
        this.hasModifier('felhound_arena')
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
        skill: false,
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
      modifiersEnabled: this.modifiersEnabled,
      skillsEnabled: this.skillsEnabled,
      activeModifiers: [...this.activeModifiers],
      mayhemTriggered: this.mayhemTriggered,
      isTiebreakerRound: this.isTiebreakerRound,
      skillSelectTimer: Math.round(this.skillSelectTimer * 10) / 10,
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
        skill: p.skill,
        skillLocked: p.skillLocked,
        skillCd: Math.round(p.skillCd * 100) / 100,
        skillMaxCd: p.skillMaxCd,
        stealthTimer: Math.round(p.stealthTimer * 100) / 100,
        iceBlockTimer: Math.round(p.iceBlockTimer * 100) / 100,
        rootedTimer: Math.round(p.rootedTimer * 100) / 100,
        inBush: p.inBush,
        bushRevealTimer: Math.round(p.bushRevealTimer * 100) / 100,
        invulnTimer: Math.round(p.invulnTimer * 100) / 100,
        hitFlashTimer: Math.round(p.hitFlashTimer * 100) / 100,
        castRecoilTimer: Math.round(p.castRecoilTimer * 100) / 100,
        inLava: p.inLava,
        shopReady: p.shopReady,
      })),
      projectiles: this.projectiles.map((pr) => ({
        id: pr.id,
        ownerId: pr.ownerId,
        kind: pr.kind,
        color: pr.color,
        x: Math.round(pr.x * 10) / 10,
        y: Math.round(pr.y * 10) / 10,
        vx: Math.round(pr.vx),
        vy: Math.round(pr.vy),
        radius: Math.round(pr.radius * 10) / 10,
        baseRadius: pr.baseRadius,
        speed: Math.round(pr.speed),
        age: Math.round(pr.age * 100) / 100,
        maxAge: Math.round(pr.maxAge * 100) / 100,
        reflectedCount: pr.reflectedCount,
        supercharged: pr.supercharged,
        hasSplash: pr.hasSplash,
        hasHoming: pr.hasHoming,
        lavaBoosted: pr.lavaBoosted,
      })),
      meteors: this.meteors.map((m) => ({
        ...m,
        x: Math.round(m.x * 10) / 10,
        y: Math.round(m.y * 10) / 10,
        radius: Math.round(m.radius * 10) / 10,
        timer: Math.round(m.timer * 100) / 100,
      })),
      lavaPatches: this.lavaPatches.map((lp) => ({
        ...lp,
        x: Math.round(lp.x * 10) / 10,
        y: Math.round(lp.y * 10) / 10,
        radius: Math.round(lp.radius * 10) / 10,
        life: Math.round(lp.life * 10) / 10,
      })),
      lavaBalls: this.lavaBalls.map((lb) => ({
        ...lb,
        x: Math.round(lb.x * 10) / 10,
        y: Math.round(lb.y * 10) / 10,
        vx: Math.round(lb.vx),
        vy: Math.round(lb.vy),
        radius: Math.round(lb.radius * 10) / 10,
      })),
      rootZones: this.rootZones.map((rz) => ({
        ...rz,
        x: Math.round(rz.x * 10) / 10,
        y: Math.round(rz.y * 10) / 10,
        life: Math.round(rz.life * 10) / 10,
      })),
      bushes: this.bushes.map((b) => ({
        ...b,
        stateTimer: Math.round(b.stateTimer * 10) / 10,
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
            angerLevel: Math.round(this.felhound.angerLevel * 100) / 100,
            confusedTimer: Math.round(this.felhound.confusedTimer * 100) / 100,
            rootedSlowTimer: Math.round(this.felhound.rootedSlowTimer * 100) / 100,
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
    this.modifiersEnabled = snap.modifiersEnabled ?? false;
    this.skillsEnabled = snap.skillsEnabled ?? false;
    this.activeModifiers = snap.activeModifiers ? [...snap.activeModifiers] : [];
    this.mayhemTriggered = Boolean(snap.mayhemTriggered);
    this.isTiebreakerRound = Boolean(snap.isTiebreakerRound);
    this.skillSelectTimer = snap.skillSelectTimer ?? SKILL_SELECT_DURATION;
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
        avatarUrl: this.avatarMap.get(sp.id) ?? prev?.avatarUrl,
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
        age: spr.age ?? 0,
        maxAge: spr.maxAge ?? (spr.kind === 'root_orb' ? ROOT_ORB_MAX_AGE : FIREBALL_MAX_AGE),
        trail,
      };
    });

    this.meteors = (snap.meteors ?? []).map((m) => ({ ...m }));
    this.lavaPatches = (snap.lavaPatches ?? []).map((lp) => ({ ...lp }));
    this.lavaBalls = (snap.lavaBalls ?? []).map((lb) => ({ ...lb }));
    this.rootZones = (snap.rootZones ?? []).map((rz) => ({ ...rz }));
    this.bushes = (snap.bushes ?? []).map((b) => ({ ...b }));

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
      if (cue === 'superReflect' || cue === 'meteor') this.triggerShake(10);
      else if (cue === 'death') this.triggerShake(13);
      else if (cue === 'hit' || cue === 'clash') this.triggerShake(5);
    }

    return snap.soundCues;
  }
}
