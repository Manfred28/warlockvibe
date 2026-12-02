import { BotController } from './ai';
import { diagnostics } from './diagnostics';
import {
  ALL_SKILL_KEYS,
  ARENA_INITIAL_RADIUS,
  ARENA_MIN_RADIUS,
  ARENA_SHRINK_DURATION,
  BALL_PASS_COOLDOWN,
  BALL_RADIUS,
  BALL_THROW_GRACE,
  BALL_THROW_SPEED,
  BLINK_MAX_RANGE,
  BUSH_BURN_DPS,
  BUSH_BURN_DURATION,
  BUSH_REGROW_DURATION,
  BUSH_REVEAL_ON_CAST,
  canPlayerAffordAnyUpgrade,
  createDefaultEnabledModifiers,
  createDefaultEnabledPowerups,
  createDefaultEnabledSkills,
  createDefaultMatchOptions,
  createDefaultUpgrades,
  DASH_DURATION_BY_LEVEL,
  DASH_INVULN_MAX_DURATION,
  DASH_KNOCKBACK_BY_LEVEL,
  DASH_SPEED,
  DEFAULT_BOT_DIFFICULTY,
  DEFAULT_MODIFIER_CHANCE,
  DETONATE_DMG_RATIO,
  DETONATE_KB_RATIO,
  DETONATE_RADIUS,
  DWARFISM_SPEED_MULT,
  ESCALATION_DRAFT_DURATION,
  ESCALATION_REVEAL_DURATION,
  EXTRA_LIFE_REVIVE_HP_RATIO,
  EXTRA_LIVES_BY_LEVEL,
  FELHOUND_ARENA_RADIUS,
  FELHOUND_BASE_SPEED,
  FELHOUND_BASE_SPEED_PER_SEC,
  FELHOUND_BITE_CLOSE_CONE,
  FELHOUND_BITE_HIT_INSET,
  FELHOUND_BITE_LUNGE_DURATION,
  FELHOUND_BITE_LUNGE_SPEED,
  FELHOUND_BITE_RECOVER,
  FELHOUND_BITE_TRIGGER_CONE,
  FELHOUND_BITE_TRIGGER_MARGIN,
  FELHOUND_BITE_WINDUP,
  FELHOUND_BITE_WINDUP_SPEED_MULT,
  FELHOUND_CONFUSE_DURATION,
  FELHOUND_FOCUS_ACCEL,
  FELHOUND_FOCUS_RAMP_CAP,
  FELHOUND_FOCUS_RAMP_PER_SEC,
  FELHOUND_HEAD_OFFSET,
  FELHOUND_HEAD_RADIUS,
  FELHOUND_HOLD_ESCALATION_DELAY,
  FELHOUND_HOLD_SPEED_MAX_BONUS,
  FELHOUND_HOLD_SPEED_PER_SEC,
  FELHOUND_HOLD_TURN_RATE_MAX_BONUS,
  FELHOUND_HOLD_TURN_RATE_PER_SEC,
  FELHOUND_ICE_BASE_KB,
  FELHOUND_ICE_RAM_CD,
  FELHOUND_MAX_BASE_SPEED,
  FELHOUND_MAX_SPEED,
  FELHOUND_MIN_ARENA_RADIUS_RATIO,
  FELHOUND_RADIUS,
  FELHOUND_ROOT_SLOW_MULT,
  FELHOUND_SHRINK_DURATION,
  FELHOUND_TURN_RATE,
  FELHOUND_TURN_SPEED_MIN_MULT,
  FIREBALL_BASE_RADIUS,
  FIREBALL_BASE_SPEED,
  FIREBALL_DOUBLE_CAST_DELAY,
  FIREBALL_ECHO_HOMING_MULT,
  FIREBALL_HOMING_TURN_RATE,
  FIREBALL_MAX_AGE,
  FIREBALL_SPEED_BY_LEVEL,
  FIREBALL_SPLASH_AUTO_RANGE,
  FIREBALL_SPLASH_DMG_RATIO,
  FIREBALL_SPLASH_KB_RATIO,
  FIREBALL_SPLASH_MAX_FUSE,
  FIREBALL_SPLASH_MIN_RADIUS,
  FIREBALL_SPLASH_RADIUS_MULT,
  FIXED_DT,
  getPlayerRadiusForBuff,
  getProjectileClashPower,
  getProjectileDamage,
  getProjectileKnockback,
  getSkillDef,
  getUpgradePrice,
  ICE_BLOCK_DURATION,
  isEscalationMode,
  isWarlockCombatMode,
  LAST_HIT_CREDIT_WINDOW,
  LAVA_BALL_BOOST_DMG_MULT,
  LAVA_BALL_BOOST_KB_MULT,
  LAVA_BALL_BOOST_SIZE_MULT,
  LAVA_DPS,
  LAVA_PATCH_DURATION,
  LAVA_TICK_SOUND_INTERVAL,
  MODIFIER_META,
  PLAYER_FRICTION,
  PLAYER_KNOCKBACK_FRICTION,
  PLAYER_MAX_SPEED,
  PLAYER_MOVE_ACCEL,
  PLAYER_NORMAL_ACCEL,
  PLAYER_PALETTES,
  PLAYER_RADIUS,
  REFLECT_HITSTOP_COOLDOWN,
  REFLECT_MAX_RADIUS,
  REFLECT_MAX_SPEED,
  REFLECT_MAX_VOLLEYS,
  REFLECT_MIN_RADIUS,
  REFLECT_REBOUNCE_COOLDOWN,
  REFLECT_SIZE_DECAY_MULT,
  ROOT_ORB_MAX_AGE,
  ROOT_ORB_RADIUS,
  ROOT_ORB_SPEED,
  ROOT_ZONE_DURATION,
  ROOT_ZONE_RADIUS,
  SHIELD_MAX_LV_SIZE_MULT,
  SHIELD_MAX_LV_SPEED_BONUS,
  SHOP_AUTO_START_GRACE,
  SHOP_DURATION,
  SKILL_DEFS,
  SKILL_METEOR_MAX_RANGE,
  SKILL_METEOR_RADIUS,
  SKILL_METEOR_TELEGRAPH,
  SKILL_SELECT_DURATION,
  STEALTH_DURATION,
  SUDDEN_DEATH_MIN_RADIUS,
  SUDDEN_DEATH_SHRINK_DURATION,
  supportsChaosMutators,
  SWAP_BOLT_MAX_AGE,
  SWAP_BOLT_RADIUS,
  SWAP_BOLT_SPEED,
} from './constants';
import {
  ALL_CHAOS_MUTATOR_IDS,
  computeEscalationStats,
  type ComputedEscalationStats,
  createDefaultEnabledChaosMutators,
  createDefaultEnabledEscalationCards,
  DEFAULT_CHAOS_MUTATOR_CHANCE,
  DEFAULT_ESCALATION_STATS,
  getChaosMutatorDef,
  getEscalationCardDef,
  rollEscalationOffer,
} from './escalation';
import {
  generateBushLayout,
  rollRoundModifiers,
  stepModularHazardsAndPowerups,
} from './modifiers';
import {
  applyPlayerDerivedStats,
  computeUnderdogBountyGold,
  createDefaultSacrifices,
  getEffectiveArenaSizeConfig,
  getEffectiveFireballRadius,
  getEffectiveFireballSpeed,
  getEffectiveKillGold,
  getEffectiveMaxHp,
  getEffectiveRoundBaseGold,
  getEffectiveSkillCd,
  normalizeSacrifices,
} from './rules';
import {
  BaseRoundModifier,
  BotDifficulty,
  BushSegment,
  ChaosMutatorId,
  EscalationCardId,
  EscalationDraftState,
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
  PlayerCountOption,
  PlayerInput,
  PlayerSacrifices,
  PlayerState,
  PowerupKind,
  PowerupPickup,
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
  public maxPlayers: PlayerCountOption = 4;
  public phase: GamePhase = 'TITLE';
  public roundNumber = 1;
  public targetKills = 10;
  public modifiersEnabled = false;
  public modifierChance = DEFAULT_MODIFIER_CHANCE;
  public enabledModifiers: Record<ToggleableModifier, boolean> = createDefaultEnabledModifiers();
  public chaosMutatorsEnabled = false;
  public chaosMutatorChance = DEFAULT_CHAOS_MUTATOR_CHANCE;
  public enabledChaosMutators: Record<ChaosMutatorId, boolean> = createDefaultEnabledChaosMutators();
  public enabledEscalationCards: Record<EscalationCardId, boolean> =
    createDefaultEnabledEscalationCards();
  public botDifficulty: BotDifficulty = DEFAULT_BOT_DIFFICULTY;
  public powerupsEnabled = false;
  public enabledPowerups: Record<PowerupKind, boolean> = createDefaultEnabledPowerups();
  public skillsEnabled = false;
  public enabledSkills: Record<SkillKey, boolean> = createDefaultEnabledSkills();
  public underdogMode = false;
  public rebalance1v1 = false;
  public activeModifiers: RoundModifier[] = [];
  public activeChaosMutator: ChaosMutatorId | null = null;
  public escalationDraft: EscalationDraftState | null = null;
  private escalationBotPickTimer = 0;
  private pendingEscalationRound = 1;
  private playerEscalationStats = new Map<string, ComputedEscalationStats>();
  public mayhemTriggered = false;
  public skillSelectTimer = SKILL_SELECT_DURATION;
  public arenaRadius = ARENA_INITIAL_RADIUS;
  public arenaMaxRadius = ARENA_INITIAL_RADIUS;
  public arenaInitialRadius = ARENA_INITIAL_RADIUS;
  public arenaMinRadius = ARENA_MIN_RADIUS;
  public arenaSuddenDeathMinRadius = SUDDEN_DEATH_MIN_RADIUS;
  public arenaShrinkDuration = ARENA_SHRINK_DURATION;
  public felhoundArenaRadius = FELHOUND_ARENA_RADIUS;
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
  public powerups: PowerupPickup[] = [];
  public felhound: FelhoundEntity | null = null;
  public ball: HotPotatoBall | null = null;
  public particles: Particle[] = [];
  public shockwaves: Shockwave[] = [];
  public floatingTexts: FloatingText[] = [];
  public killFeed: KillFeedItem[] = [];

  // Juice / tactile feedback
  public hitstopTimer = 0;
  private reflectHitstopCooldown = 0;
  public shakeMagnitude = 0;
  public shakeX = 0;
  public shakeY = 0;

  // Input management & Host fairness input buffer (2-frame delay in P2P host mode)
  private remoteInputs = new Map<string, PlayerInput>();
  private remoteLatchedActions = new Map<
    string,
    { fire: boolean; dash: boolean; shield: boolean; skill: boolean }
  >();
  private hostInputQueue: PlayerInput[] = [];
  public hostInputDelayFrames = 0;

  private botController = new BotController();
  private nextProjId = 1;
  private nextDoubleCastGroupId = 1;
  private nextHazardId = 1;
  private nextFeedId = 1;
  private meteorSpawnTimer = 0;
  private lavaBallSpawnTimer = 0;
  private powerupSpawnTimer = 0;
  private looseBallTimer = 0;
  private pendingSoundCues: SoundCue[] = [];
  private lavaSoundAccum = new Map<string, number>();
  private avatarMap = new Map<string, string>();
  private remoteSinceSnapSec = 0;
  private lastRemoteLocalId = '';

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

  public resetToLobby(): void {
    this.phase = 'LOBBY';
    this.isPaused = false;
    this.roundSummary = null;
    this.matchWinnerId = null;
    this.isTiebreakerRound = false;
    this.tiebreakerContenderIds = [];
    this.activeModifiers = [];
    this.mayhemTriggered = false;
    this.bannerText = '';
    this.bannerSubtext = '';
    this.shopAutoStartTimer = -1;
    this.roundEndHoldTimer = 0;
    this.countdownTimer = 0;
    this.hitstopTimer = 0;
    this.reflectHitstopCooldown = 0;
    this.projectiles = [];
    this.meteors = [];
    this.lavaPatches = [];
    this.lavaBalls = [];
    this.rootZones = [];
    this.bushes = [];
    this.powerups = [];
    this.felhound = null;
    this.ball = null;
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.hostInputQueue = [];
    this.remoteInputs.clear();
    this.remoteLatchedActions.clear();
    this.lavaSoundAccum.clear();
  }

  public initMatch(
    members: LobbyMember[],
    targetKills: number,
    hostDelayFrames = 0,
    gameMode: GameMode = 'warlock',
    options: MatchOptions = createDefaultMatchOptions(),
    maxPlayers: PlayerCountOption = 4
  ): void {
    this.tick = 0;
    this.gameMode = gameMode;
    const isEsc = isEscalationMode(gameMode);
    const activeMembers = isEsc ? members.slice(0, 2) : members;
    const effectiveCap: PlayerCountOption = isEsc
      ? 4
      : Math.max(maxPlayers, activeMembers.length) >= 7
        ? 8
        : Math.max(maxPlayers, activeMembers.length) >= 5
          ? 6
          : 4;
    this.maxPlayers = effectiveCap;
    this.rebalance1v1 = isEsc ? true : Boolean(options.rebalance1v1);
    const sizeCfg = getEffectiveArenaSizeConfig(effectiveCap, this.rebalance1v1, isEsc);
    this.arenaInitialRadius = sizeCfg.initialRadius;
    this.arenaMinRadius = sizeCfg.minRadius;
    this.arenaSuddenDeathMinRadius = sizeCfg.suddenDeathMinRadius;
    this.arenaShrinkDuration = sizeCfg.shrinkDuration;
    this.felhoundArenaRadius = sizeCfg.felhoundRadius;

    this.botDifficulty = options.botDifficulty ?? DEFAULT_BOT_DIFFICULTY;
    this.modifiersEnabled = Boolean(options.modifiersEnabled);
    this.modifierChance = Math.max(0, Math.min(100, Math.round(options.modifierChance)));
    this.enabledModifiers = {
      ...createDefaultEnabledModifiers(),
      ...(options.enabledModifiers ?? {}),
    };
    this.chaosMutatorsEnabled = supportsChaosMutators(gameMode)
      ? Boolean(options.chaosMutatorsEnabled)
      : false;
    this.chaosMutatorChance = Math.max(
      0,
      Math.min(100, Math.round(options.chaosMutatorChance ?? DEFAULT_CHAOS_MUTATOR_CHANCE))
    );
    this.enabledChaosMutators = {
      ...createDefaultEnabledChaosMutators(),
      ...(options.enabledChaosMutators ?? {}),
    };
    this.enabledEscalationCards = {
      ...createDefaultEnabledEscalationCards(),
      ...(options.enabledEscalationCards ?? {}),
    };
    this.powerupsEnabled = isEsc ? false : Boolean(options.powerupsEnabled);
    this.enabledPowerups = {
      ...createDefaultEnabledPowerups(),
      ...(options.enabledPowerups ?? {}),
    };
    this.enabledSkills = {
      ...createDefaultEnabledSkills(),
      ...(options.enabledSkills ?? {}),
    };
    const activeSkillKeys = ALL_SKILL_KEYS.filter((k) => this.enabledSkills[k]);
    this.skillsEnabled = isEsc
      ? false
      : Boolean(options.skillsEnabled && activeSkillKeys.length > 0);
    this.underdogMode = isEsc ? false : Boolean(options.underdogMode);
    this.activeModifiers = [];
    this.activeChaosMutator = null;
    this.escalationDraft = null;
    this.escalationBotPickTimer = 0;
    this.pendingEscalationRound = 1;
    this.playerEscalationStats.clear();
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
    this.hitstopTimer = 0;
    this.reflectHitstopCooldown = 0;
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
    this.powerups = [];
    this.felhound = null;
    this.ball = null;

    for (const m of activeMembers) {
      if (m.avatarUrl) {
        this.avatarMap.set(m.id, m.avatarUrl);
      }
    }

    const enabledSkillPool = ALL_SKILL_KEYS.filter((k) => this.enabledSkills[k]);
    const botSkillPool: SkillKey[] = [...enabledSkillPool].sort(() => Math.random() - 0.5);
    const singleAutoSkill: SkillKey | null =
      this.skillsEnabled && enabledSkillPool.length === 1 ? enabledSkillPool[0] : null;
    let botIdx = 0;

    this.players = activeMembers.map((m, idx) => {
      const palette = PLAYER_PALETTES[idx % PLAYER_PALETTES.length];
      const avatar = m.avatarUrl ?? this.avatarMap.get(m.id);
      const sacrifices =
        m.isBot || isEsc ? createDefaultSacrifices() : normalizeSacrifices(m.sacrifices);
      const player = this.createPlayer(
        m.id,
        m.name,
        palette.color,
        palette.accent,
        m.isBot,
        idx,
        avatar,
        sacrifices
      );
      this.refreshPlayerEscStats(player, false);
      player.hp = player.maxHp;
      if (isWarlockCombatMode(gameMode) && this.skillsEnabled && enabledSkillPool.length > 0) {
        if (singleAutoSkill) {
          player.skill = singleAutoSkill;
          player.skillLocked = true;
          player.skillMaxCd = getEffectiveSkillCd(singleAutoSkill, player.sacrifices);
          player.skillCd = 0;
        } else if (m.isBot) {
          const chosenSkill = botSkillPool[botIdx % botSkillPool.length];
          botIdx++;
          player.skill = chosenSkill;
          player.skillLocked = true;
          player.skillMaxCd = getEffectiveSkillCd(chosenSkill, player.sacrifices);
          player.skillCd = 0;
        }
      }
      return player;
    });

    if (gameMode === 'felhound') {
      this.startFelhoundTiebreaker(undefined, 1);
    } else if (isEsc) {
      this.startEscalationDraft(
        'opening',
        this.players.map((p) => p.id),
        1,
        null
      );
    } else if (
      this.skillsEnabled &&
      enabledSkillPool.length > 1 &&
      this.players.some((p) => !p.isBot)
    ) {
      this.phase = 'SKILL_SELECT';
      this.skillSelectTimer = SKILL_SELECT_DURATION;
      this.arenaRadius = this.arenaInitialRadius;
      this.arenaMaxRadius = this.arenaInitialRadius;
      this.bannerText = 'Choose Your Skill';
      this.bannerSubtext = 'Locked for the entire match · Cannot be upgraded';
      const count = this.players.length;
      const spawnDist = this.arenaInitialRadius * 0.64;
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

  private getPlayerEscStats(p: PlayerState): ComputedEscalationStats {
    return this.playerEscalationStats.get(p.id) ?? DEFAULT_ESCALATION_STATS;
  }

  private refreshPlayerEscStats(p: PlayerState, isFelhoundMod = false): void {
    const stats = computeEscalationStats(p.escalationCards, this.activeChaosMutator);
    this.playerEscalationStats.set(p.id, stats);
    applyPlayerDerivedStats(p, this.rebalance1v1, {
      isFelhoundMod,
      escalationStats: stats,
    });
  }

  private startEscalationDraft(
    roundType: 'opening' | 'loser',
    drafterIds: string[],
    nextRoundNum: number,
    lastLoserId: string | null
  ): void {
    this.phase = 'ESCALATION_DRAFT';
    this.pendingEscalationRound = nextRoundNum;
    this.arenaRadius = this.arenaInitialRadius;
    this.arenaMaxRadius = this.arenaInitialRadius;
    this.projectiles = [];
    this.meteors = [];
    this.lavaPatches = [];
    this.lavaBalls = [];
    this.rootZones = [];
    this.powerups = [];
    this.shockwaves = [];

    const count = this.players.length;
    const spawnDist = this.arenaInitialRadius * 0.62;
    this.players.forEach((p, idx) => {
      const angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 4;
      p.x = Math.cos(angle) * spawnDist;
      p.y = Math.sin(angle) * spawnDist;
      p.vx = 0;
      p.vy = 0;
      p.aimAngle = Math.atan2(-p.y, -p.x);
      p.alive = true;
      p.hp = p.maxHp;
      p.inLava = false;
    });

    const offers: Record<string, EscalationCardId[]> = {};
    const validPending: string[] = [];
    for (const pid of drafterIds) {
      const pl = this.players.find((p) => p.id === pid);
      if (!pl) continue;
      const rolled = rollEscalationOffer(pl, this.enabledEscalationCards, 3);
      if (rolled.length > 0) {
        offers[pid] = rolled;
        validPending.push(pid);
      }
    }

    if (validPending.length === 0) {
      this.escalationDraft = null;
      this.startRound(nextRoundNum);
      return;
    }

    this.escalationDraft = {
      roundType,
      pendingIds: validPending,
      offers,
      picks: {},
      timer: ESCALATION_DRAFT_DURATION,
      revealTimer: 0,
      lastLoserId,
    };
    this.escalationBotPickTimer = 0.85;
    this.bannerText = roundType === 'opening' ? 'Opening Draft' : 'Escalation Draft';
    this.bannerSubtext =
      roundType === 'opening'
        ? 'Both duelists pick 1 opening upgrade'
        : 'Round loser chooses 1 of 3 upgrades';
  }

  public selectEscalationCard(playerId: string, cardId: EscalationCardId): boolean {
    if (this.phase !== 'ESCALATION_DRAFT' || !this.escalationDraft) return false;
    const draft = this.escalationDraft;
    if (!draft.pendingIds.includes(playerId)) return false;
    const offered = draft.offers[playerId];
    if (!offered || !offered.includes(cardId)) return false;
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return false;
    const cardDef = getEscalationCardDef(cardId);
    if (!cardDef) return false;

    draft.picks[playerId] = cardId;
    draft.pendingIds = draft.pendingIds.filter((id) => id !== playerId);

    if (cardDef.skillKey) {
      player.skill = cardDef.skillKey;
      player.skillLocked = true;
      player.skillMaxCd = getEffectiveSkillCd(cardDef.skillKey, player.sacrifices);
      player.skillCd = 0;
    } else {
      const current = player.escalationCards[cardId] ?? 0;
      player.escalationCards[cardId] = Math.min(cardDef.maxStacks, current + 1);
    }
    this.refreshPlayerEscStats(player, false);
    this.emitSound('cardPick');
    this.pushKillFeed(`${player.name} drafted ${cardDef.name}!`, cardDef.accent);

    if (draft.pendingIds.length === 0) {
      draft.revealTimer = ESCALATION_REVEAL_DURATION;
    }
    return true;
  }

  public selectSkill(playerId: string, skill: SkillKey): boolean {
    if (this.phase !== 'SKILL_SELECT' || !this.skillsEnabled) return false;
    if (!this.enabledSkills[skill]) return false;
    const player = this.players.find((p) => p.id === playerId);
    if (!player || player.skillLocked) return false;
    const def = getSkillDef(skill);
    if (!def) return false;

    player.skill = skill;
    player.skillLocked = true;
    player.skillMaxCd = getEffectiveSkillCd(skill, player.sacrifices);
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
    avatarUrl?: string,
    sacrifices: PlayerSacrifices = createDefaultSacrifices()
  ): PlayerState {
    const upgrades = createDefaultUpgrades();
    const normSacrifices = normalizeSacrifices(sacrifices);
    const maxHp = getEffectiveMaxHp(upgrades, normSacrifices);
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
      hp: maxHp,
      maxHp,
      alive: true,
      livesRemaining: 0,
      maxLives: 0,
      kills: 0,
      wins: 0,
      roundKills: 0,
      gold: 0,
      upgrades,
      sacrifices: normSacrifices,
      escalationCards: {},
      fireballCd: 0,
      fireballMaxCd: 0.72,
      dashCd: 0,
      dashMaxCd: 3.1,
      dashTimer: 0,
      dashInvulnTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      doubleCastTimer: 0,
      shieldCd: 0,
      shieldMaxCd: 5.5,
      shieldTimer: 0,
      shieldMaxDuration: 0.9,
      skill: null,
      skillLocked: false,
      skillCd: 0,
      skillMaxCd: 12,
      stealthTimer: 0,
      iceBlockTimer: 0,
      rootedTimer: 0,
      chillTimer: 0,
      chillSlowMult: 1,
      secondWindUsed: false,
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
      sizeBuff: 'none',
      sizeBuffTimer: 0,
      roundBountyGold: 0,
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
    this.bushes = generateBushLayout(this.arenaInitialRadius, () => this.nextHazardId++);
  }

  public startRound(roundNum: number): void {
    this.roundNumber = roundNum;
    this.phase = 'PLAYING';
    this.isTiebreakerRound = false;
    this.tiebreakerContenderIds = [];
    this.arenaRadius = this.arenaInitialRadius;
    this.arenaMaxRadius = this.arenaInitialRadius;
    this.roundTimer = 0;
    this.felhoundElapsed = 0;
    this.looseBallTimer = 0;
    this.countdownTimer = 2.0;
    this.roundEndHoldTimer = 0;
    this.shopAutoStartTimer = -1;
    this.hitstopTimer = 0;
    this.reflectHitstopCooldown = 0;
    this.projectiles = [];
    this.meteors = [];
    this.lavaPatches = [];
    this.lavaBalls = [];
    this.rootZones = [];
    this.bushes = [];
    this.powerups = [];
    this.felhound = null;
    this.ball = null;
    this.shockwaves = [];
    this.roundSummary = null;
    this.lavaSoundAccum.clear();

    // Roll configurable chance for a random Map Modifier (including Mayhem = 2 at once!)
    const rolled = rollRoundModifiers({
      modifiersEnabled: this.modifiersEnabled,
      modifierChance: this.modifierChance,
      enabledModifiers: this.enabledModifiers,
    });
    this.activeModifiers = rolled.activeModifiers;
    this.mayhemTriggered = rolled.mayhemTriggered;

    // Roll Chaos Mutator (Warlock & LMS ONLY — NOT Felhound, NOT Escalation)
    this.activeChaosMutator = null;
    if (
      supportsChaosMutators(this.gameMode) &&
      this.chaosMutatorsEnabled &&
      this.chaosMutatorChance > 0 &&
      Math.random() * 100 < this.chaosMutatorChance
    ) {
      const isFelhoundModActive = this.activeModifiers.includes('felhound_arena');
      const pool = ALL_CHAOS_MUTATOR_IDS.filter((id) => {
        if (!this.enabledChaosMutators[id]) return false;
        if (isFelhoundModActive && id !== 'phase_dash' && id !== 'aegis_dash') return false;
        return true;
      });
      if (pool.length > 0) {
        this.activeChaosMutator = pool[Math.floor(Math.random() * pool.length)];
      }
    }

    this.meteorSpawnTimer = 1.1;
    this.lavaBallSpawnTimer = 0.8;
    this.powerupSpawnTimer = 3.5;

    const chaosDef = getChaosMutatorDef(this.activeChaosMutator);

    if (this.mayhemTriggered && this.activeModifiers.length >= 2) {
      const m1 = MODIFIER_META[this.activeModifiers[0]];
      const m2 = MODIFIER_META[this.activeModifiers[1]];
      this.bannerText = `Round ${roundNum} · MAYHEM!`;
      this.bannerSubtext = chaosDef
        ? `${m1.name} + ${m2.name} · Chaos: ${chaosDef.name}`
        : `${m1.name} + ${m2.name}`;
      this.pushKillFeed(`MAYHEM: ${m1.name} + ${m2.name}!`, MODIFIER_META.mayhem.color);
      this.emitSound('felhoundStart');
    } else if (this.activeModifiers.length === 1) {
      const meta = MODIFIER_META[this.activeModifiers[0]];
      this.bannerText = `Round ${roundNum} · ${meta.name}`;
      this.bannerSubtext = chaosDef
        ? `${meta.name} · Chaos: ${chaosDef.name}`
        : meta.description;
      this.pushKillFeed(`MODIFIER: ${meta.name} — ${meta.description}`, meta.color);
      this.emitSound('felhoundStart');
    } else if (chaosDef) {
      this.bannerText = `Round ${roundNum} · ${chaosDef.name}`;
      this.bannerSubtext = chaosDef.description;
      this.pushKillFeed(`CHAOS: ${chaosDef.name} — ${chaosDef.description}`, chaosDef.color);
      this.emitSound('felhoundStart');
    } else {
      this.bannerText = `Round ${roundNum}`;
      this.bannerSubtext = isEscalationMode(this.gameMode)
        ? `1v1 Escalation · First to ${this.targetKills}`
        : 'Cast foes into the molten caldera';
    }
    if (chaosDef && this.activeModifiers.length > 0) {
      this.pushKillFeed(`CHAOS: ${chaosDef.name} — ${chaosDef.description}`, chaosDef.color);
    }

    const isFelhoundMod = this.hasModifier('felhound_arena');
    const count = this.players.length;
    const spawnDist = this.arenaInitialRadius * 0.64;
    this.players.forEach((p, idx) => {
      const angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 4;
      p.x = Math.cos(angle) * spawnDist;
      p.y = Math.sin(angle) * spawnDist;
      p.vx = 0;
      p.vy = 0;
      p.aimAngle = Math.atan2(-p.y, -p.x);
      p.radius = PLAYER_RADIUS;
      p.sizeBuff = 'none';
      p.sizeBuffTimer = 0;
      p.roundBountyGold = 0;
      this.refreshPlayerEscStats(p, isFelhoundMod);
      p.hp = p.maxHp;
      p.alive = true;
      p.maxLives = EXTRA_LIVES_BY_LEVEL[p.upgrades.extraLife];
      p.livesRemaining = p.maxLives;
      p.roundKills = 0;
      p.fireballCd = 0.25;
      p.dashCd = 0;
      p.dashTimer = 0;
      p.dashInvulnTimer = 0;
      p.doubleCastTimer = 0;
      p.twinCastRemaining = 0;
      p.twinCastTimer = 0;
      p.fireballShotCount = 0;
      p.pendingDoubleCastGroupId = 0;
      p.pendingDoubleCastPrimaryHit = false;
      p.shieldCd = 0;
      p.shieldTimer = 0;
      p.skillCd = 0;
      p.stealthTimer = 0;
      p.iceBlockTimer = 0;
      p.rootedTimer = 0;
      p.chillTimer = 0;
      p.chillSlowMult = 1;
      p.secondWindUsed = false;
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
      const initialAngle = Math.atan2(firstHolder.y, firstHolder.x);
      this.felhound = {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: initialAngle,
        radius: FELHOUND_RADIUS,
        speed: FELHOUND_BASE_SPEED,
        baseSpeed: FELHOUND_BASE_SPEED,
        maxSpeed: FELHOUND_MAX_SPEED,
        targetPlayerId: firstHolder.id,
        focusTime: 0,
        decayTimer: 0,
        chompTimer: 0,
        stridePhase: 0,
        angerLevel: 0,
        confusedTimer: 0,
        rootedSlowTimer: 0,
        iceRamCd: 0,
        biteState: 'chase',
        biteTimer: 0,
        biteAngle: initialAngle,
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
    this.arenaRadius = this.arenaInitialRadius;
    this.arenaMaxRadius = this.arenaInitialRadius;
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
    this.powerups = [];
    this.felhound = null;
    this.ball = null;
    this.shockwaves = [];
    this.roundSummary = null;
    this.lavaSoundAccum.clear();

    // Always force Sudden Death regardless of enabled modifiers
    this.activeModifiers = ['sudden_death'];
    this.mayhemTriggered = false;

    this.bannerText = 'SUDDEN DEATH!';
    this.bannerSubtext = 'Tiebreaker · Only tied leaders compete · Rapid lava close-in';
    this.emitSound('felhoundStart');

    const contenderSet = new Set(contenderIds);
    const contenders = this.players.filter((p) => contenderSet.has(p.id));
    const spawnDist = this.arenaInitialRadius * 0.64;
    let cIdx = 0;

    for (const p of this.players) {
      p.vx = 0;
      p.vy = 0;
      p.radius = PLAYER_RADIUS;
      p.sizeBuff = 'none';
      p.sizeBuffTimer = 0;
      p.roundBountyGold = 0;
      p.roundKills = 0;
      p.dashCd = 0;
      p.dashTimer = 0;
      p.dashInvulnTimer = 0;
      p.doubleCastTimer = 0;
      p.fireballShotCount = 0;
      p.pendingDoubleCastGroupId = 0;
      p.pendingDoubleCastPrimaryHit = false;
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
        applyPlayerDerivedStats(p, this.rebalance1v1);
        p.hp = p.maxHp;
        p.alive = true;
        p.maxLives = EXTRA_LIVES_BY_LEVEL[p.upgrades.extraLife];
        p.livesRemaining = p.maxLives;
        p.fireballCd = 0.25;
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
    this.arenaRadius = this.felhoundArenaRadius;
    this.arenaMaxRadius = this.felhoundArenaRadius;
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
        ? `No shield · Last warlock standing wins the round · First to ${this.targetKills}`
        : 'No lava · No shield · Kite the hound & pass the ball (LMB)';
    this.activeModifiers = [];
    this.mayhemTriggered = false;
    this.projectiles = [];
    this.meteors = [];
    this.lavaPatches = [];
    this.lavaBalls = [];
    this.rootZones = [];
    this.bushes = [];
    this.powerups = [];
    this.shockwaves = [];
    this.emitSound('felhoundStart');

    const activeIds = new Set(
      contenderIds && contenderIds.length >= 2
        ? contenderIds
        : this.players.map((p) => p.id)
    );

    const contenders = this.players.filter((p) => activeIds.has(p.id));
    const spawnDist = this.felhoundArenaRadius * 0.68;

    let contenderIdx = 0;
    for (const p of this.players) {
      const participating = activeIds.has(p.id);
      p.alive = participating;
      p.radius = PLAYER_RADIUS;
      p.sizeBuff = 'none';
      p.sizeBuffTimer = 0;
      p.roundBountyGold = 0;
      applyPlayerDerivedStats(p, this.rebalance1v1, { isFelhoundPhase: true });
      p.hp = p.maxHp;
      p.inLava = false;
      p.inBush = false;
      p.bushRevealTimer = 0;
      p.livesRemaining = 0;
      p.vx = 0;
      p.vy = 0;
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
      p.fireballCd = BALL_PASS_COOLDOWN;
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

    const initialAngle = firstHolder ? Math.atan2(firstHolder.y, firstHolder.x) : 0;
    this.felhound = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: initialAngle,
      radius: FELHOUND_RADIUS,
      speed: FELHOUND_BASE_SPEED,
      baseSpeed: FELHOUND_BASE_SPEED,
      maxSpeed: FELHOUND_MAX_SPEED,
      targetPlayerId: firstHolder?.id ?? null,
      focusTime: 0,
      decayTimer: 0,
      chompTimer: 0,
      stridePhase: 0,
      angerLevel: 0,
      confusedTimer: 0,
      rootedSlowTimer: 0,
      iceRamCd: 0,
      biteState: 'chase',
      biteTimer: 0,
      biteAngle: initialAngle,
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
    if (input.fire || input.dash || input.shield || input.skill) {
      const prev = this.remoteLatchedActions.get(playerId) ?? {
        fire: false,
        dash: false,
        shield: false,
        skill: false,
      };
      this.remoteLatchedActions.set(playerId, {
        fire: prev.fire || input.fire,
        dash: prev.dash || input.dash,
        shield: prev.shield || input.shield,
        skill: prev.skill || input.skill,
      });
    }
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
    applyPlayerDerivedStats(player, this.rebalance1v1);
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
      this.lastRemoteLocalId = localPlayerId;
      this.stepRemoteClient(FIXED_DT);
      return;
    }

    if (this.reflectHitstopCooldown > 0) {
      this.reflectHitstopCooldown = Math.max(0, this.reflectHitstopCooldown - FIXED_DT);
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

    if (this.phase === 'ESCALATION_DRAFT') {
      this.stepEscalationDraft(FIXED_DT);
      return;
    }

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

  private stepEscalationDraft(dt: number): void {
    const draft = this.escalationDraft;
    if (!draft) {
      this.startRound(this.pendingEscalationRound);
      return;
    }

    if (draft.revealTimer > 0) {
      draft.revealTimer = Math.max(0, draft.revealTimer - dt);
      if (draft.revealTimer <= 0) {
        this.escalationDraft = null;
        this.startRound(this.pendingEscalationRound);
      }
      return;
    }

    draft.timer = Math.max(0, draft.timer - dt);

    // Bots draft after a brief readable delay so humans see the draft flow
    if (this.escalationBotPickTimer > 0) {
      this.escalationBotPickTimer = Math.max(0, this.escalationBotPickTimer - dt);
    }
    if (this.escalationBotPickTimer <= 0 && draft.pendingIds.length > 0) {
      for (const pid of [...draft.pendingIds]) {
        const pl = this.players.find((p) => p.id === pid);
        if (!pl || !pl.isBot) continue;
        const offered = draft.offers[pid] ?? [];
        if (offered.length > 0) {
          const choice = this.botController.chooseEscalationCard(pl, offered, this.botDifficulty);
          this.selectEscalationCard(pid, choice);
        }
      }
    }

    if (draft.timer <= 0 && draft.pendingIds.length > 0) {
      for (const pid of [...draft.pendingIds]) {
        const offered = draft.offers[pid] ?? [];
        if (offered.length > 0) {
          this.selectEscalationCard(pid, offered[0]);
        }
      }
    }
  }

  private stepSkillSelect(dt: number): void {
    this.skillSelectTimer = Math.max(0, this.skillSelectTimer - dt);
    const humans = this.players.filter((p) => !p.isBot);
    const allLocked = humans.every((p) => p.skillLocked);
    if (allLocked || this.skillSelectTimer <= 0) {
      const enabledPool = ALL_SKILL_KEYS.filter((k) => this.enabledSkills[k]);
      const fallback: SkillKey = this.enabledSkills.blink
        ? 'blink'
        : (enabledPool[0] ?? 'blink');
      for (const p of humans) {
        if (!p.skillLocked) {
          p.skill = fallback;
          p.skillLocked = true;
          p.skillMaxCd = getEffectiveSkillCd(fallback, p.sacrifices);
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
    const shrinkDuration = isSuddenDeath ? SUDDEN_DEATH_SHRINK_DURATION : this.arenaShrinkDuration;
    const minRadius = isSuddenDeath ? this.arenaSuddenDeathMinRadius : this.arenaMinRadius;
    const progress = Math.min(1, this.roundTimer / shrinkDuration);
    const eased = progress * 0.74 + progress * progress * 0.26;
    this.arenaRadius = this.arenaMaxRadius - (this.arenaMaxRadius - minRadius) * eased;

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

  private normalizeAngleDiff(diff: number): number {
    let a = diff;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  private retargetFelhoundOnPass(fel: FelhoundEntity, newTargetId: string | null): void {
    fel.targetPlayerId = newTargetId;
    fel.focusTime = 0; // Resets per-holder turn-rate escalation; speed buildup is preserved until a kill
    fel.decayTimer = 0;
    if (fel.biteState === 'windup') {
      fel.biteState = 'chase';
      fel.biteTimer = 0;
    }
    this.shockwaves.push({
      x: fel.x,
      y: fel.y,
      radius: fel.radius * 0.8,
      maxRadius: fel.radius * 2.1,
      color: '#fde047',
      lineWidth: 2.4,
      alpha: 0.78,
    });
  }

  private resetFelhoundOnKill(fel: FelhoundEntity, newTargetId?: string | null): void {
    fel.speed = fel.baseSpeed;
    fel.focusTime = 0;
    fel.angerLevel = 0;
    fel.biteState = 'chase';
    fel.biteTimer = 0;
    fel.decayTimer = 0;
    if (newTargetId !== undefined) {
      fel.targetPlayerId = newTargetId;
      this.shockwaves.push({
        x: fel.x,
        y: fel.y,
        radius: fel.radius * 0.8,
        maxRadius: fel.radius * 2.1,
        color: '#fde047',
        lineWidth: 2.4,
        alpha: 0.78,
      });
    }
  }

  private getFelhoundEffectiveTurnRate(fel: FelhoundEntity): number {
    const overtime = Math.max(0, fel.focusTime - FELHOUND_HOLD_ESCALATION_DELAY);
    const holdTurnBonus = Math.min(
      FELHOUND_HOLD_TURN_RATE_MAX_BONUS,
      overtime * FELHOUND_HOLD_TURN_RATE_PER_SEC
    );
    return FELHOUND_TURN_RATE + holdTurnBonus;
  }

  private getFelhoundEffectiveMaxSpeed(fel: FelhoundEntity, extraBonus = 0): number {
    const overtime = Math.max(0, fel.focusTime - FELHOUND_HOLD_ESCALATION_DELAY);
    const holdSpeedBonus = Math.min(
      FELHOUND_HOLD_SPEED_MAX_BONUS,
      overtime * FELHOUND_HOLD_SPEED_PER_SEC
    );
    return fel.maxSpeed + holdSpeedBonus + extraBonus;
  }

  private findBiteTriggerTarget(
    fel: FelhoundEntity,
    preferredId: string | null
  ): PlayerState | null {
    let bestTarget: PlayerState | null = null;
    let bestScore = Infinity;
    for (const p of this.players) {
      if (!p.alive || p.invulnTimer > 0 || p.iceBlockTimer > 0) continue;
      const dx = p.x - fel.x;
      const dy = p.y - fel.y;
      const dist = Math.hypot(dx, dy);
      const triggerDist = fel.radius + p.radius + FELHOUND_BITE_TRIGGER_MARGIN; // ~115px for standard players
      if (dist > triggerDist) continue;
      const closeDist = fel.radius + p.radius + 18;
      const maxCone = dist <= closeDist ? FELHOUND_BITE_CLOSE_CONE : FELHOUND_BITE_TRIGGER_CONE;
      const angleToPlayer = Math.atan2(dy, dx);
      const angleDiff = Math.abs(this.normalizeAngleDiff(angleToPlayer - fel.angle));
      if (angleDiff > maxCone) continue;
      const score = dist - (p.id === preferredId ? 24 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestTarget = p;
      }
    }
    return bestTarget;
  }

  private isHittingFelhoundHead(
    fel: FelhoundEntity,
    p: PlayerState,
    sampleX = fel.x,
    sampleY = fel.y
  ): boolean {
    const headX = sampleX + Math.cos(fel.angle) * FELHOUND_HEAD_OFFSET;
    const headY = sampleY + Math.sin(fel.angle) * FELHOUND_HEAD_OFFSET;
    const hitDist = FELHOUND_HEAD_RADIUS + p.radius - 3;
    return Math.hypot(p.x - headX, p.y - headY) <= hitDist;
  }

  private devourPlayerInWarlock(p: PlayerState, fel: FelhoundEntity, ball: HotPotatoBall): void {
    const wasHolder = ball.holderId === p.id;
    fel.chompTimer = 0.45;
    fel.biteState = 'chase';
    fel.biteTimer = 0;
    this.hitstopTimer = 0.065;
    this.spawnFloatingText(p.x, p.y - 34, 'DEVOURED!', '#f472b6', 1.3);
    this.handlePlayerDeath(p, p.lastDamagedBy, false);

    if (!p.alive) {
      if (wasHolder) {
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
          this.resetFelhoundOnKill(fel, nextHolder.id);
          this.pushKillFeed(`${nextHolder.name} has the Ball!`, '#fde047');
        } else {
          ball.holderId = null;
          this.resetFelhoundOnKill(fel);
        }
      } else {
        this.resetFelhoundOnKill(fel);
      }
    }
  }

  private beginFelhoundBiteWindup(fel: FelhoundEntity, target: PlayerState): void {
    const biteAngle = Math.atan2(target.y - fel.y, target.x - fel.x);
    fel.biteState = 'windup';
    fel.biteTimer = FELHOUND_BITE_WINDUP;
    fel.biteAngle = biteAngle;
    fel.angle = biteAngle;
    this.emitSound('felhoundWindup');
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
        const angleDiff = this.normalizeAngleDiff(desiredAngle - currentAngle);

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
      const leashR = this.arenaMaxRadius + 150;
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
            const switchedTarget = fel.targetPlayerId !== null && fel.targetPlayerId !== p.id;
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
            if (switchedTarget) {
              this.retargetFelhoundOnPass(fel, p.id);
            } else {
              fel.targetPlayerId = p.id;
            }
            this.looseBallTimer = 0;
            this.emitSound('goldenOrb');
            this.spawnBurst(p.x, p.y, 14, '#fde047', 180, 3.5);
            this.spawnFloatingText(p.x, p.y - 28, 'HOUND TARGET!', '#fde047', 1.1);
          }
          break;
        }
      }
    }

    // 2. Step the Felhound in Warlock Caldera (WC3 fixed turn rate, turn-before-run, pass reset & bite lunge)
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

    if (targetHolder && fel.targetPlayerId !== targetHolder.id) {
      this.retargetFelhoundOnPass(fel, targetHolder.id);
    }

    // Hot-potato hold timer always ticks while the same warlock holds the ball (resets turn-rate escalation on pass)
    if (targetHolder && fel.decayTimer <= 0 && fel.confusedTimer <= 0) {
      fel.focusTime += dt;
    }

    // Ice Block on ball holder enrages the Felhound!
    const holderFrozen = Boolean(targetHolder && targetHolder.iceBlockTimer > 0);
    if (holderFrozen) {
      fel.angerLevel = Math.min(4.0, fel.angerLevel + dt * 1.45);
      const enrageCap = Math.max(fel.speed, this.getFelhoundEffectiveMaxSpeed(fel, 60));
      fel.speed = Math.min(enrageCap, fel.speed + 70 * dt);
    } else {
      fel.angerLevel = Math.max(0, fel.angerLevel - dt * 0.65);
    }

    const chaseX = targetHolder ? targetHolder.x : ball.x;
    const chaseY = targetHolder ? targetHolder.y : ball.y;
    const toX = chaseX - fel.x;
    const toY = chaseY - fel.y;
    const desiredAngle = Math.atan2(toY, toX);
    const slowMult = fel.rootedSlowTimer > 0 ? FELHOUND_ROOT_SLOW_MULT : 1.0;

    if (fel.confusedTimer > 0) {
      // Confused by Stealth for 1.0s: cancels windup and wanders aimlessly
      if (fel.biteState === 'windup') {
        fel.biteState = 'chase';
        fel.biteTimer = 0;
      }
      fel.angle += Math.sin(this.felhoundElapsed * 10.5) * 4.1 * dt;
      fel.vx = Math.cos(fel.angle) * fel.speed * 0.7 * slowMult;
      fel.vy = Math.sin(fel.angle) * fel.speed * 0.7 * slowMult;
    } else if (fel.biteState === 'windup') {
      fel.biteTimer = Math.max(0, fel.biteTimer - dt);
      fel.angle = fel.biteAngle;
      const windupSpd = Math.max(105, fel.speed * FELHOUND_BITE_WINDUP_SPEED_MULT) * slowMult;
      fel.vx = Math.cos(fel.biteAngle) * windupSpd;
      fel.vy = Math.sin(fel.biteAngle) * windupSpd;
      if (fel.biteTimer <= 0) {
        fel.biteState = 'lunge';
        fel.biteTimer = FELHOUND_BITE_LUNGE_DURATION;
        fel.chompTimer = 0.26;
        this.emitSound('felhoundBite');
        this.spawnBurst(
          fel.x + Math.cos(fel.biteAngle) * 16,
          fel.y + Math.sin(fel.biteAngle) * 16,
          12,
          '#f43f5e',
          220,
          3.4
        );
      }
    } else if (fel.biteState === 'lunge') {
      fel.biteTimer = Math.max(0, fel.biteTimer - dt);
      fel.angle = fel.biteAngle;
      const lungeSpd = FELHOUND_BITE_LUNGE_SPEED * slowMult;
      fel.vx = Math.cos(fel.biteAngle) * lungeSpd;
      fel.vy = Math.sin(fel.biteAngle) * lungeSpd;
    } else if (fel.biteState === 'recover') {
      fel.biteTimer = Math.max(0, fel.biteTimer - dt);
      const recoverDamp = Math.exp(-12 * dt);
      fel.vx *= recoverDamp;
      fel.vy *= recoverDamp;
      if (fel.biteTimer <= 0) {
        fel.biteState = 'chase';
      }
    } else if (fel.decayTimer > 0) {
      // Pass retarget pause: pauses movement while turning toward new target without resetting speed buildup
      fel.decayTimer = Math.max(0, fel.decayTimer - dt);
      fel.speed = Math.max(fel.speed, fel.baseSpeed);
      const angleDiff = this.normalizeAngleDiff(desiredAngle - fel.angle);
      const maxTurn = FELHOUND_TURN_RATE * dt;
      fel.angle =
        Math.abs(angleDiff) <= maxTurn
          ? desiredAngle
          : fel.angle + Math.sign(angleDiff) * maxTurn;
      fel.vx = 0;
      fel.vy = 0;
    } else {
      // Fixed base turn rate + hold-time escalation (past 3s) + WC3 turn-before-run speed multiplier
      const angleDiff = this.normalizeAngleDiff(desiredAngle - fel.angle);
      const maxTurn = this.getFelhoundEffectiveTurnRate(fel) * dt;
      if (Math.abs(angleDiff) <= maxTurn) {
        fel.angle = desiredAngle;
      } else {
        fel.angle += Math.sign(angleDiff) * maxTurn;
      }

      const angleError = this.normalizeAngleDiff(desiredAngle - fel.angle);
      const cosErr = Math.cos(angleError);
      const turnSpeedMult = Math.max(FELHOUND_TURN_SPEED_MIN_MULT, cosErr);

      if (targetHolder) {
        const focusAccel =
          FELHOUND_FOCUS_ACCEL +
          Math.min(FELHOUND_FOCUS_RAMP_CAP, fel.focusTime * FELHOUND_FOCUS_RAMP_PER_SEC);
        const accelFactor = cosErr > 0.25 ? 1.0 : 0.55;
        const maxSpdCap = Math.max(
          fel.speed,
          this.getFelhoundEffectiveMaxSpeed(fel, fel.angerLevel * 15)
        );
        fel.speed = Math.min(
          maxSpdCap,
          Math.max(fel.baseSpeed, fel.speed + focusAccel * accelFactor * dt)
        );
      } else {
        fel.speed = Math.max(fel.baseSpeed, fel.speed);
      }

      const moveSpd = fel.speed * turnSpeedMult * slowMult;
      fel.vx = Math.cos(fel.angle) * moveSpd;
      fel.vy = Math.sin(fel.angle) * moveSpd;
    }

    const prevFelX = fel.x;
    const prevFelY = fel.y;
    fel.x += fel.vx * dt;
    fel.y += fel.vy * dt;
    fel.stridePhase += dt * (Math.hypot(fel.vx, fel.vy) / 26);

    // Soft world boundary (NO stone wall, freely crosses lava!)
    const maxWorld = this.arenaMaxRadius + 185;
    const felDist = Math.hypot(fel.x, fel.y);
    if (felDist > maxWorld) {
      fel.x = (fel.x / felDist) * maxWorld;
      fel.y = (fel.y / felDist) * maxWorld;
    }

    // Visual trail particles
    if (
      (fel.biteState === 'lunge' || fel.speed > fel.baseSpeed + 22 || fel.angerLevel > 0.2) &&
      fel.decayTimer <= 0 &&
      this.tick % 2 === 0
    ) {
      this.particles.push({
        x: fel.x - Math.cos(fel.angle) * 18 + (Math.random() - 0.5) * 16,
        y: fel.y - Math.sin(fel.angle) * 18 + (Math.random() - 0.5) * 16,
        vx: -fel.vx * 0.22 + (Math.random() - 0.5) * 60,
        vy: -fel.vy * 0.22 + (Math.random() - 0.5) * 60,
        radius: 2.5 + Math.random() * 2.8,
        color:
          fel.biteState === 'lunge' || fel.angerLevel > 0.2
            ? '#ef4444'
            : fel.rootedSlowTimer > 0
              ? '#34d399'
              : '#c084fc',
        alpha: 0.88,
        life: 0.28,
        maxLife: 0.28,
      });
    }

    // Ice Block angry slam (on contact during chase or lunge)
    if (fel.biteState === 'chase' || fel.biteState === 'lunge') {
      for (const p of this.players) {
        if (!p.alive || p.iceBlockTimer <= 0) continue;
        const distToPlayer = Math.hypot(p.x - fel.x, p.y - fel.y);
        if (distToPlayer > fel.radius + p.radius - 3) continue;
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
          fel.x -= outX * 14;
          fel.y -= outY * 14;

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
      }
    }

    // Charge trigger check during chase
    if (fel.biteState === 'chase' && fel.decayTimer <= 0 && fel.confusedTimer <= 0) {
      const biteTarget = this.findBiteTriggerTarget(fel, ball.holderId);
      if (biteTarget) {
        this.beginFelhoundBiteWindup(fel, biteTarget);
      }
    }

    // Devour check: anyone hitting the Felhound's head dies in ANY state; lunge also sweeps forward strike zone!
    const midFelX = (prevFelX + fel.x) * 0.5;
    const midFelY = (prevFelY + fel.y) * 0.5;
    if (fel.biteState === 'lunge') {
      let devouredAny = false;
      const lungeDirX = Math.cos(fel.biteAngle);
      const lungeDirY = Math.sin(fel.biteAngle);
      for (const p of this.players) {
        if (!p.alive || p.invulnTimer > 0 || p.iceBlockTimer > 0) continue;
        const headHit =
          this.isHittingFelhoundHead(fel, p) ||
          this.isHittingFelhoundHead(fel, p, midFelX, midFelY);
        const dx = p.x - fel.x;
        const dy = p.y - fel.y;
        const distToPlayer = Math.hypot(dx, dy);
        const biteHitDist = fel.radius + p.radius - FELHOUND_BITE_HIT_INSET;
        const forwardDot = dx * lungeDirX + dy * lungeDirY;
        const lungeHit = distToPlayer <= biteHitDist && forwardDot >= -8;
        if (!headHit && !lungeHit) continue;

        devouredAny = true;
        this.devourPlayerInWarlock(p, fel, ball);
        break;
      }

      if (!devouredAny && fel.biteTimer <= 0) {
        // Missed lunge -> short recovery pause (speed buildup only resets on kills!)
        fel.biteState = 'recover';
        fel.biteTimer = FELHOUND_BITE_RECOVER;
        this.spawnBurst(fel.x, fel.y, 10, '#d8b4fe', 135, 2.8);
        this.spawnFloatingText(fel.x, fel.y - 30, 'WHIFF!', '#d8b4fe', 0.95);
      }
    } else {
      // Anyone running into the Felhound's head/jaws still dies!
      for (const p of this.players) {
        if (!p.alive || p.invulnTimer > 0 || p.iceBlockTimer > 0) continue;
        if (this.isHittingFelhoundHead(fel, p)) {
          this.devourPlayerInWarlock(p, fel, ball);
          break;
        }
      }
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
    const timers = stepModularHazardsAndPowerups({
      tick: this.tick,
      dt,
      arenaRadius: this.arenaRadius,
      arenaMaxRadius: this.arenaMaxRadius,
      players: this.players,
      meteors: this.meteors,
      lavaPatches: this.lavaPatches,
      lavaBalls: this.lavaBalls,
      powerups: this.powerups,
      particles: this.particles,
      shockwaves: this.shockwaves,
      powerupsEnabled: this.powerupsEnabled && !this.isTiebreakerRound,
      enabledPowerups: this.enabledPowerups,
      lavaSoundAccum: this.lavaSoundAccum,
      meteorSpawnTimer: this.meteorSpawnTimer,
      lavaBallSpawnTimer: this.lavaBallSpawnTimer,
      powerupSpawnTimer: this.powerupSpawnTimer,
      hasModifier: (mod) => this.hasModifier(mod),
      nextHazardId: () => this.nextHazardId++,
      detonateMeteor: (m) => this.detonateMeteor(m),
      handlePlayerDeath: (v, k, byLava) => this.handlePlayerDeath(v, k, byLava),
      emitSound: (cue) => this.emitSound(cue),
      spawnBurst: (x, y, count, color, speed, radius) =>
        this.spawnBurst(x, y, count, color, speed, radius),
      spawnFloatingText: (x, y, text, color, scale) =>
        this.spawnFloatingText(x, y, text, color, scale),
    });
    this.meteorSpawnTimer = timers.meteorSpawnTimer;
    this.lavaBallSpawnTimer = timers.lavaBallSpawnTimer;
    this.powerupSpawnTimer = timers.powerupSpawnTimer;
  }

  private detonateMeteor(m: MeteorStrike): void {
    this.emitSound('meteor');
    this.triggerShake(m.isSkillMeteor ? 8.5 : 9.5);
    this.spawnBurst(m.x, m.y, 28, m.isSkillMeteor ? '#e879f9' : '#fb923c', 320, 4.8);
    this.spawnBurst(m.x, m.y, 14, '#fef08a', 210, 3.6);
    this.shockwaves.push({
      x: m.x,
      y: m.y,
      radius: 10,
      maxRadius: m.radius * 1.45,
      color: m.isSkillMeteor ? '#c084fc' : '#f97316',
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

    // Map-modifier meteors leave a molten lava splotch; targeted Meteor Call skills do not clutter the floor
    if (!m.isSkillMeteor) {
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
    }

    const meteorDmg = m.isSkillMeteor ? 28 : Math.round(26 + (m.radius - 30) * 0.55);
    const meteorKb = m.isSkillMeteor ? 720 : 650 + (m.radius - 30) * 7.5;

    for (const p of this.players) {
      if (!p.alive || p.invulnTimer > 0 || p.dashInvulnTimer > 0 || p.iceBlockTimer > 0) continue;
      if (m.isSkillMeteor && m.ownerId && p.id === m.ownerId) continue;
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= m.radius + p.radius) {
        const falloff = Math.max(0.55, 1 - (dist / (m.radius + p.radius)) * 0.45);
        const dmg = Math.round(meteorDmg * falloff);
        const kb = meteorKb * falloff * this.getPlayerEscStats(p).kbTakenMult;
        const nx = dist > 0.01 ? dx / dist : Math.cos(Math.random() * Math.PI * 2);
        const ny = dist > 0.01 ? dy / dist : Math.sin(Math.random() * Math.PI * 2);

        p.hp -= dmg;
        if (p.rootedTimer <= 0) {
          p.vx += nx * kb;
          p.vy += ny * kb;
        }
        p.dashTimer = 0;
        p.hitFlashTimer = 0.2;
        if (m.isSkillMeteor && m.ownerId) {
          p.lastDamagedBy = m.ownerId;
          p.lastDamagedTimer = LAST_HIT_CREDIT_WINDOW;
        }
        this.spawnFloatingText(
          p.x,
          p.y - 30,
          m.isSkillMeteor ? `METEOR -${dmg}` : `METEOR -${dmg}`,
          m.isSkillMeteor ? '#f0abfc' : '#fb923c',
          1.1
        );

        if (p.hp <= 0) {
          this.handlePlayerDeath(p, m.isSkillMeteor ? (m.ownerId ?? p.lastDamagedBy) : p.lastDamagedBy, false);
        }
      }
    }
  }

  private activateSkill(p: PlayerState, input: PlayerInput): void {
    const canUseSkill = this.skillsEnabled || isEscalationMode(this.gameMode);
    if (!canUseSkill || !p.skill || p.skillCd > 0 || p.iceBlockTimer > 0) return;

    const skill = p.skill;

    // Blast Detonate only consumes cooldown if the caster has at least one airborne fireball
    if (skill === 'detonate') {
      const ownedFireballs = this.projectiles.filter(
        (pr) => pr.ownerId === p.id && pr.kind === 'fireball'
      );
      if (ownedFireballs.length === 0) return;
      p.skillCd = p.skillMaxCd;
      const detIds = new Set(ownedFireballs.map((fb) => fb.id));
      this.projectiles = this.projectiles.filter((pr) => !detIds.has(pr.id));
      for (const fb of ownedFireballs) {
        this.detonateFireballCommand(fb);
      }
      return;
    }

    p.skillCd = p.skillMaxCd;

    if (skill === 'swap') {
      p.stealthTimer = 0;
      if (p.inBush) {
        p.bushRevealTimer = Math.max(p.bushRevealTimer, BUSH_REVEAL_ON_CAST);
      }
      p.castRecoilTimer = 0.12;
      const dirX = Math.cos(p.aimAngle);
      const dirY = Math.sin(p.aimAngle);
      const spawnOffset = p.radius + SWAP_BOLT_RADIUS + 5;
      this.projectiles.push({
        id: this.nextProjId++,
        ownerId: p.id,
        kind: 'swap_bolt',
        color: '#d946ef',
        x: p.x + dirX * spawnOffset,
        y: p.y + dirY * spawnOffset,
        vx: dirX * SWAP_BOLT_SPEED,
        vy: dirY * SWAP_BOLT_SPEED,
        radius: SWAP_BOLT_RADIUS,
        baseRadius: SWAP_BOLT_RADIUS,
        speed: SWAP_BOLT_SPEED,
        age: 0,
        maxAge: SWAP_BOLT_MAX_AGE,
        reflectedCount: 0,
        supercharged: false,
        hasSplash: false,
        hasHoming: false,
        lavaBoosted: false,
        trail: [],
      });
      this.emitSound('swap');
      this.spawnBurst(
        p.x + dirX * (p.radius + 6),
        p.y + dirY * (p.radius + 6),
        12,
        '#e879f9',
        160,
        3.2
      );
      return;
    }

    if (skill === 'meteor') {
      p.stealthTimer = 0;
      if (p.inBush) {
        p.bushRevealTimer = Math.max(p.bushRevealTimer, BUSH_REVEAL_ON_CAST);
      }
      p.castRecoilTimer = 0.12;
      const dx = input.aimX - p.x;
      const dy = input.aimY - p.y;
      const rawDist = Math.hypot(dx, dy);
      const clampDist = Math.min(SKILL_METEOR_MAX_RANGE, rawDist > 8 ? rawDist : 160);
      const angle = rawDist > 8 ? Math.atan2(dy, dx) : p.aimAngle;
      let tx = p.x + Math.cos(angle) * clampDist;
      let ty = p.y + Math.sin(angle) * clampDist;
      const maxWorld = this.arenaMaxRadius + 130;
      const tDist = Math.hypot(tx, ty);
      if (tDist > maxWorld) {
        tx = (tx / tDist) * maxWorld;
        ty = (ty / tDist) * maxWorld;
      }
      this.meteors.push({
        id: this.nextHazardId++,
        x: tx,
        y: ty,
        radius: SKILL_METEOR_RADIUS,
        timer: SKILL_METEOR_TELEGRAPH,
        maxTimer: SKILL_METEOR_TELEGRAPH,
        ownerId: p.id,
        isSkillMeteor: true,
      });
      this.emitSound('orb');
      this.spawnFloatingText(p.x, p.y - 28, 'METEOR CALL!', '#f0abfc', 0.98);
      return;
    }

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
        if (this.felhound.biteState === 'windup') {
          this.felhound.biteState = 'chase';
          this.felhound.biteTimer = 0;
        }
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
      p.twinCastRemaining = 0;
      p.twinCastTimer = 0;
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
      const maxBlinkWorld = this.arenaMaxRadius + 150;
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

  private detonateFireballCommand(proj: Projectile): void {
    const blastRadius = Math.max(DETONATE_RADIUS, proj.radius * 4.4);
    const lavaDmgMult = proj.lavaBoosted ? LAVA_BALL_BOOST_DMG_MULT : 1.0;
    const lavaKbMult = proj.lavaBoosted ? LAVA_BALL_BOOST_KB_MULT : 1.0;
    const baseDmg =
      getProjectileDamage(proj.radius) *
      DETONATE_DMG_RATIO *
      (proj.dmgMult ?? 1) *
      (proj.supercharged ? 1.2 : 1.0) *
      lavaDmgMult;
    const baseKb =
      getProjectileKnockback(proj.radius, proj.speed) *
      DETONATE_KB_RATIO *
      (proj.kbMult ?? 1) *
      (proj.supercharged ? 1.18 : 1.0) *
      lavaKbMult;

    this.emitSound('detonate');
    this.triggerShake(7.5);
    this.spawnBurst(proj.x, proj.y, 24, '#fb923c', 310, 4.4);
    this.spawnBurst(proj.x, proj.y, 12, '#fef08a', 210, 3.2);
    this.shockwaves.push({
      x: proj.x,
      y: proj.y,
      radius: proj.radius * 0.8,
      maxRadius: blastRadius,
      color: '#f97316',
      lineWidth: 4.5,
      alpha: 0.98,
    });
    this.shockwaves.push({
      x: proj.x,
      y: proj.y,
      radius: proj.radius * 0.4,
      maxRadius: blastRadius * 0.72,
      color: '#fde047',
      lineWidth: 2.8,
      alpha: 0.9,
    });

    if (this.bushes.length > 0) {
      for (const b of this.bushes) {
        if (b.state !== 'intact') continue;
        if (this.circleHitsRect(proj.x, proj.y, blastRadius, b.x, b.y, b.width, b.height)) {
          b.state = 'burning';
          b.stateTimer = BUSH_BURN_DURATION;
          b.maxTimer = BUSH_BURN_DURATION;
          b.burnedBy = proj.ownerId;
        }
      }
    }

    let totalLifesteal = 0;
    for (const p of this.players) {
      if (!p.alive || p.id === proj.ownerId) continue;
      if (p.invulnTimer > 0 || p.dashInvulnTimer > 0 || p.iceBlockTimer > 0) continue;
      const dx = p.x - proj.x;
      const dy = p.y - proj.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= blastRadius + p.radius) {
        const falloff = Math.max(0.55, 1 - (dist / (blastRadius + p.radius)) * 0.45);
        const dmg = baseDmg * falloff;
        const kb = baseKb * falloff * this.getPlayerEscStats(p).kbTakenMult;
        const nx = dist > 0.01 ? dx / dist : Math.cos(Math.random() * Math.PI * 2);
        const ny = dist > 0.01 ? dy / dist : Math.sin(Math.random() * Math.PI * 2);

        p.hp -= dmg;
        if (p.rootedTimer <= 0) {
          p.vx += nx * kb;
          p.vy += ny * kb;
        }
        p.dashTimer = 0;
        p.hitFlashTimer = 0.16;
        p.lastDamagedBy = proj.ownerId;
        p.lastDamagedTimer = LAST_HIT_CREDIT_WINDOW;
        if ((proj.frostSlow ?? 0) > 0 && (proj.frostDuration ?? 0) > 0) {
          p.chillTimer = Math.max(p.chillTimer, proj.frostDuration!);
          p.chillSlowMult = Math.min(p.chillSlowMult, 1 - proj.frostSlow!);
          this.emitSound('frost');
        }
        if ((proj.lifestealRatio ?? 0) > 0) {
          totalLifesteal += dmg * proj.lifestealRatio!;
        }
        this.spawnFloatingText(p.x, p.y - 28, `BLAST -${Math.round(dmg)}`, '#fb923c', 1.05);
        if (p.hp <= 0) {
          this.handlePlayerDeath(p, proj.ownerId, false);
        }
      }
    }

    if (totalLifesteal >= 1) {
      const owner = this.players.find((pl) => pl.id === proj.ownerId && pl.alive);
      if (owner && owner.hp < owner.maxHp) {
        const heal = Math.min(owner.maxHp - owner.hp, Math.round(totalLifesteal));
        if (heal > 0) {
          owner.hp += heal;
          this.spawnFloatingText(owner.x, owner.y - 28, `+${heal} HP`, '#fb7185', 0.92);
        }
      }
    }

    if (!proj.isSubProjectile && (proj.clusterCount ?? 0) > 0) {
      this.spawnClusterSparks(proj.x, proj.y, proj);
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
    if (p.chillTimer > 0) {
      p.chillTimer = Math.max(0, p.chillTimer - dt);
      if (p.chillTimer === 0) {
        p.chillSlowMult = 1;
      }
    }

    if (p.sizeBuffTimer > 0) {
      p.sizeBuffTimer = Math.max(0, p.sizeBuffTimer - dt);
      if (p.sizeBuffTimer === 0) {
        p.sizeBuff = 'none';
        p.radius = PLAYER_RADIUS;
        this.spawnFloatingText(p.x, p.y - 26, 'SIZE RESET', '#cbd5e1', 0.9);
      }
    }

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

    // Activate Warlock / Escalation Skill (Q / R)
    const canUseSkill = this.skillsEnabled || isEscalationMode(this.gameMode);
    if (input.skill && canUseSkill && p.skill && p.skillCd <= 0 && p.iceBlockTimer <= 0) {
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
      const maxWorld = this.arenaMaxRadius + 185;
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

    const esc = this.getPlayerEscStats(p);

    // Lv 3 Fireball Haste delayed second cast
    if (p.doubleCastTimer > 0) {
      p.doubleCastTimer -= dt;
      if (p.doubleCastTimer <= 0) {
        p.doubleCastTimer = 0;
        this.castFireball(p, true);
      }
    }

    // Escalation Twin Cast staggered echo bursts
    if ((p.twinCastRemaining ?? 0) > 0) {
      p.twinCastTimer = Math.max(0, (p.twinCastTimer ?? 0) - dt);
      if (p.twinCastTimer <= 0) {
        p.twinCastRemaining = (p.twinCastRemaining ?? 1) - 1;
        this.castFireball(p, true, true);
        if (p.twinCastRemaining > 0) {
          p.twinCastTimer = 0.14;
        }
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
      const dashDur = DASH_DURATION_BY_LEVEL[p.upgrades.dashCooldown] * esc.dashDistMult;
      p.dashTimer = dashDur;
      // Lv 3 Flame Step OR Escalation Phase Dash grants invuln against spells/hazards (never basic Felhound dash invuln)
      p.dashInvulnTimer =
        p.upgrades.dashCooldown >= 3 || esc.phaseDash
          ? Math.min(DASH_INVULN_MAX_DURATION, dashDur + esc.phaseDashLinger)
          : 0;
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
        if (esc.phaseDashLinger <= 0) {
          p.dashInvulnTimer = 0;
        }
        // Trim residual dash momentum so dash distance stays compact (~half original)
        p.vx *= 0.45;
        p.vy *= 0.45;
        // Aegis Dash: free automatic Reflect Shield pulse on dash completion (no shieldCd spent)
        if (esc.aegisDashDuration > 0) {
          p.shieldTimer = Math.max(p.shieldTimer, esc.aegisDashDuration);
          this.emitSound('shield');
          this.shockwaves.push({
            x: p.x,
            y: p.y,
            radius: p.radius + 4,
            maxRadius: p.radius + 32,
            color: '#38bdf8',
            lineWidth: 2.8,
            alpha: 0.9,
          });
        }
      }
    } else {
      let mx = input.moveX;
      let my = input.moveY;
      const mLen = Math.hypot(mx, my);
      if (mLen > 1) {
        mx /= mLen;
        my /= mLen;
      }

      const chillMult = p.chillTimer > 0 ? p.chillSlowMult : 1;
      const maxMoveSpeed =
        PLAYER_MAX_SPEED *
        esc.moveSpeedMult *
        (p.sizeBuff === 'dwarfism' ? DWARFISM_SPEED_MULT : 1) *
        chillMult;
      const speed = Math.hypot(p.vx, p.vy);
      const isKnockedBack = speed > maxMoveSpeed + 40;
      const moveAccel = isKnockedBack ? PLAYER_MOVE_ACCEL * 0.28 : PLAYER_NORMAL_ACCEL;
      p.vx += mx * moveAccel * dt;
      p.vy += my * moveAccel * dt;

      const damping = isKnockedBack ? PLAYER_KNOCKBACK_FRICTION : PLAYER_FRICTION;
      const dampFactor = Math.exp(-damping * dt);
      p.vx *= dampFactor;
      p.vy *= dampFactor;

      const newSpeed = Math.hypot(p.vx, p.vy);
      if (!isKnockedBack && newSpeed > maxMoveSpeed) {
        const s = maxMoveSpeed / newSpeed;
        p.vx *= s;
        p.vy *= s;
      } else if (!isKnockedBack && mLen < 0.05 && newSpeed < 2) {
        p.vx = 0;
        p.vy = 0;
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const maxWorldDist = this.arenaMaxRadius + 185;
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

  private castFireball(p: PlayerState, isEcho = false, isTwinEcho = false): void {
    // Casting an attack breaks Stealth and briefly reveals from Bushes
    if (p.stealthTimer > 0) {
      p.stealthTimer = 0;
    }
    if (p.inBush) {
      p.bushRevealTimer = Math.max(p.bushRevealTimer, BUSH_REVEAL_ON_CAST);
    }

    const esc = this.getPlayerEscStats(p);
    const baseRadius = getEffectiveFireballRadius(p.upgrades, p.sacrifices, p.sizeBuff);
    const baseSpeed = getEffectiveFireballSpeed(p.upgrades, p.sacrifices);
    const radius = Math.max(5.5, Math.min(44, baseRadius * esc.fireballRadiusMult * esc.scatterRadiusMult));
    const speed = Math.max(210, Math.min(940, baseSpeed * esc.fireballSpeedMult));
    const dirX = Math.cos(p.aimAngle);
    const dirY = Math.sin(p.aimAngle);

    const spawnOffset = p.radius + radius + 5;
    const hasSplash = p.upgrades.fireballSize >= 3;
    let maxAge = hasSplash
      ? Math.min(FIREBALL_SPLASH_MAX_FUSE, FIREBALL_SPLASH_AUTO_RANGE / Math.max(1, speed))
      : FIREBALL_MAX_AGE;
    maxAge *= esc.scatterRangeMult;
    if (esc.boomerangLevel > 0) {
      maxAge = Math.max(maxAge * esc.boomerangLifeMult, 3.6);
    }

    let doubleCastGroupId: number | undefined;
    const baseHomingTurn = Math.max(
      p.upgrades.fireballSpeed >= 3 ? FIREBALL_HOMING_TURN_RATE : 0,
      esc.homingTurnRate
    );
    let hasHoming = baseHomingTurn > 0;
    let homingScale = hasHoming ? 1.0 : 0;

    if (!isEcho) {
      p.fireballCd = p.fireballMaxCd;
      // Lv 3 Fireball Haste: every 2nd shot double-casts a delayed echo fireball
      if (p.upgrades.fireballCooldown >= 3) {
        p.fireballShotCount = (p.fireballShotCount ?? 0) + 1;
        if (p.fireballShotCount % 2 === 0) {
          doubleCastGroupId = this.nextDoubleCastGroupId++;
          p.doubleCastTimer = FIREBALL_DOUBLE_CAST_DELAY;
          p.pendingDoubleCastGroupId = doubleCastGroupId;
          p.pendingDoubleCastPrimaryHit = false;
        }
      }
      // Escalation Twin Cast: rapid staggered follow-up burst
      if (esc.twinCount > 1) {
        p.twinCastRemaining = esc.twinCount - 1;
        p.twinCastTimer = esc.twinCount >= 3 ? 0.14 : 0.15;
      }
    } else if (!isTwinEcho) {
      doubleCastGroupId = p.pendingDoubleCastGroupId || undefined;
      const primaryAlreadyHit = Boolean(p.pendingDoubleCastPrimaryHit);
      if (hasHoming) {
        if (primaryAlreadyHit) {
          hasHoming = false;
          homingScale = 0;
        } else {
          homingScale = FIREBALL_ECHO_HOMING_MULT;
        }
      }
      p.pendingDoubleCastGroupId = 0;
      p.pendingDoubleCastPrimaryHit = false;
    }

    const pelletCount = esc.scatterCount;
    const totalSpread =
      pelletCount >= 7 ? 0.64 : pelletCount >= 5 ? 0.5 : pelletCount >= 3 ? 0.34 : 0;
    const dmgMult = esc.fireballDmgMult * esc.scatterDmgMult * (isTwinEcho ? 0.85 : 1);
    const kbMult = esc.fireballKbMult * esc.scatterKbMult * (isTwinEcho ? 0.88 : 1);
    const boomerangTurnAge =
      esc.boomerangLevel > 0
        ? esc.boomerangTurnAge * (esc.scatterCount > 1 ? 0.72 : 1)
        : 0;
    const maxPerPlayer = this.players.length > 4 ? 10 : 16;

    for (let k = 0; k < pelletCount; k++) {
      // Per-player projectile cap protects 60Hz performance under Twin + Scatter + Cluster combos
      let ownedCount = 0;
      let oldestIdx = -1;
      for (let idx = 0; idx < this.projectiles.length; idx++) {
        if (this.projectiles[idx].ownerId === p.id && this.projectiles[idx].kind === 'fireball') {
          if (oldestIdx === -1) oldestIdx = idx;
          ownedCount++;
        }
      }
      if (ownedCount >= maxPerPlayer && oldestIdx !== -1) {
        this.projectiles.splice(oldestIdx, 1);
      }

      const angleOffset =
        pelletCount > 1 ? -totalSpread * 0.5 + (totalSpread * k) / (pelletCount - 1) : 0;
      const shotAngle = p.aimAngle + angleOffset;
      const sx = Math.cos(shotAngle);
      const sy = Math.sin(shotAngle);

      this.projectiles.push({
        id: this.nextProjId++,
        ownerId: p.id,
        kind: 'fireball',
        color: p.color,
        x: p.x + sx * spawnOffset,
        y: p.y + sy * spawnOffset,
        vx: sx * speed,
        vy: sy * speed,
        radius,
        baseRadius: radius,
        speed,
        age: 0,
        maxAge,
        reflectedCount: 0,
        supercharged: false,
        hasSplash,
        hasHoming,
        homingScale,
        homingTurnRate: baseHomingTurn > 0 ? baseHomingTurn : undefined,
        isEcho,
        doubleCastGroupId,
        lavaBoosted: false,
        dmgMult: dmgMult !== 1 ? dmgMult : undefined,
        kbMult: kbMult !== 1 ? kbMult : undefined,
        isBoomerang: esc.boomerangLevel > 0 ? true : undefined,
        boomerangReturning: false,
        boomerangTurnAge: boomerangTurnAge || undefined,
        boomerangReturnSpeed: esc.boomerangLevel > 0 ? esc.boomerangReturnSpeedMult : undefined,
        boomerangReturnKbMult: esc.boomerangLevel > 0 ? esc.boomerangReturnKbMult : undefined,
        ricochetsLeft: esc.ricochetBounces > 0 ? esc.ricochetBounces : undefined,
        gravityRadius: esc.gravityRadius > 0 ? esc.gravityRadius : undefined,
        gravityForce: esc.gravityForce > 0 ? esc.gravityForce : undefined,
        frostSlow: esc.frostSlow > 0 ? esc.frostSlow : undefined,
        frostDuration: esc.frostDuration > 0 ? esc.frostDuration : undefined,
        clusterCount: esc.clusterCount > 0 ? esc.clusterCount : undefined,
        lifestealRatio: esc.lifestealRatio > 0 ? esc.lifestealRatio : undefined,
        trail: [],
      });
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
    const maxParticles = this.players.length > 4 ? 170 : 240;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.age += dt;
      if (proj.reflectCooldown && proj.reflectCooldown > 0) {
        proj.reflectCooldown = Math.max(0, proj.reflectCooldown - dt);
      }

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
          const turnRate = proj.homingTurnRate ?? FIREBALL_HOMING_TURN_RATE;
          const maxTurn = turnRate * (proj.homingScale ?? 1) * dt;
          const nextAngle =
            Math.abs(diff) <= maxTurn ? bestTargetAngle : curAngle + Math.sign(diff) * maxTurn;
          const spd = Math.hypot(proj.vx, proj.vy) || proj.speed;
          proj.vx = Math.cos(nextAngle) * spd;
          proj.vy = Math.sin(nextAngle) * spd;
        }
      }

      // Boomerang Flame: fly full outbound lifetime (synergizing with Ricochet), then whip back toward caster
      let caughtBoomerang = false;
      if (proj.kind === 'fireball' && proj.isBoomerang && proj.boomerangTurnAge) {
        if (!proj.boomerangReturning) {
          const pastOuterEdge = Math.hypot(proj.x, proj.y) > this.arenaMaxRadius + 150;
          if (proj.age >= proj.boomerangTurnAge || pastOuterEdge) {
            proj.boomerangReturning = true;
            const owner = this.players.find((pl) => pl.id === proj.ownerId && pl.alive);
            const retSpd = Math.min(REFLECT_MAX_SPEED, proj.speed * (proj.boomerangReturnSpeed ?? 1));
            if (owner) {
              const ang = Math.atan2(owner.y - proj.y, owner.x - proj.x);
              proj.vx = Math.cos(ang) * retSpd;
              proj.vy = Math.sin(ang) * retSpd;
            } else {
              proj.vx = -proj.vx;
              proj.vy = -proj.vy;
            }
            this.spawnBurst(proj.x, proj.y, 7, '#fb923c', 150, 2.8);
          }
        } else {
          const owner = this.players.find((pl) => pl.id === proj.ownerId && pl.alive);
          if (owner) {
            const dx = owner.x - proj.x;
            const dy = owner.y - proj.y;
            const distToOwner = Math.hypot(dx, dy);
            if (distToOwner <= owner.radius + proj.radius + 10) {
              caughtBoomerang = true;
            } else {
              const targetAngle = Math.atan2(dy, dx);
              const curAngle = Math.atan2(proj.vy, proj.vx);
              let diff = targetAngle - curAngle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              const maxTurn = 4.6 * dt;
              const nextAngle =
                Math.abs(diff) <= maxTurn ? targetAngle : curAngle + Math.sign(diff) * maxTurn;
              const retSpd = Math.min(REFLECT_MAX_SPEED, proj.speed * (proj.boomerangReturnSpeed ?? 1));
              proj.vx = Math.cos(nextAngle) * retSpd;
              proj.vy = Math.sin(nextAngle) * retSpd;
            }
          }
        }
      }

      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      // Ricochet Ring: rebound off the caldera lava edge and accelerate +16% per bounce
      if (
        proj.kind === 'fireball' &&
        (proj.ricochetsLeft ?? 0) > 0 &&
        !proj.boomerangReturning
      ) {
        const distFromCenter = Math.hypot(proj.x, proj.y);
        const rimDist = Math.max(40, this.arenaRadius - proj.radius * 0.45);
        if (distFromCenter >= rimDist && distFromCenter > 0.01) {
          const nx = proj.x / distFromCenter;
          const ny = proj.y / distFromCenter;
          const outwardDot = proj.vx * nx + proj.vy * ny;
          if (outwardDot > 0) {
            proj.vx = proj.vx - 2 * outwardDot * nx;
            proj.vy = proj.vy - 2 * outwardDot * ny;
            const curSpd = Math.hypot(proj.vx, proj.vy) || proj.speed;
            const boosted = Math.min(REFLECT_MAX_SPEED, curSpd * 1.16);
            proj.vx = (proj.vx / curSpd) * boosted;
            proj.vy = (proj.vy / curSpd) * boosted;
            proj.speed = boosted;
            proj.x = nx * (rimDist - 1.5);
            proj.y = ny * (rimDist - 1.5);
            proj.ricochetsLeft = (proj.ricochetsLeft ?? 1) - 1;
            proj.age = Math.max(0, proj.age - 0.35);
            this.emitSound('ricochet');
            this.spawnBurst(proj.x, proj.y, 10, '#fbbf24', 190, 3.2);
          }
        }
      }

      // Gravity Well: airborne fireball gently tugs nearby enemy warlocks inward
      if (proj.kind === 'fireball' && (proj.gravityRadius ?? 0) > 0 && (proj.gravityForce ?? 0) > 0) {
        const gRad = proj.gravityRadius!;
        const gForce = proj.gravityForce!;
        for (const target of this.players) {
          if (
            !target.alive ||
            target.id === proj.ownerId ||
            target.invulnTimer > 0 ||
            target.dashInvulnTimer > 0 ||
            target.iceBlockTimer > 0 ||
            target.rootedTimer > 0
          ) {
            continue;
          }
          const dx = proj.x - target.x;
          const dy = proj.y - target.y;
          const d = Math.hypot(dx, dy);
          if (d > 8 && d <= gRad) {
            const falloff = 1 - (d / gRad) * 0.65;
            const pull = gForce * falloff * dt;
            target.vx += (dx / d) * pull;
            target.vy += (dy / d) * pull;
          }
        }
      }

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

      if (this.tick % 2 === 0 && this.particles.length < maxParticles) {
        const pColor =
          proj.kind === 'root_orb'
            ? '#34d399'
            : proj.kind === 'swap_bolt'
              ? '#e879f9'
              : (proj.frostSlow ?? 0) > 0
                ? '#67e8f9'
                : (proj.gravityRadius ?? 0) > 0
                  ? '#c084fc'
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
      const outOfBounds = Math.hypot(proj.x, proj.y) > this.arenaMaxRadius + 340;
      if (caughtBoomerang || expiredInFlight || outOfBounds) {
        if (proj.kind === 'root_orb') {
          this.spawnRootZone(proj.x, proj.y, proj.ownerId, proj.color);
        } else if (!caughtBoomerang && expiredInFlight && proj.kind === 'fireball') {
          if (proj.hasSplash) {
            this.triggerFireballSplash(proj.x, proj.y, proj, null);
            this.emitSound('clash');
            this.triggerShake(5.5);
          }
          if (!proj.isSubProjectile && (proj.clusterCount ?? 0) > 0) {
            this.spawnClusterSparks(proj.x, proj.y, proj);
          }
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
            if ((proj.reflectCooldown ?? 0) > 0) {
              // Brief post-reflect immunity prevents 60Hz ping-pong between overlapping shields
              continue;
            }
            if (this.reflectProjectile(p, proj)) {
              consumed = true;
            }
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
          } else if (proj.kind === 'swap_bolt') {
            consumed = true;
            if (p.invulnTimer <= 0) {
              const caster = this.players.find((pl) => pl.id === proj.ownerId && pl.alive);
              if (caster) {
                const cx = caster.x;
                const cy = caster.y;
                const tx = p.x;
                const ty = p.y;
                caster.x = tx;
                caster.y = ty;
                p.x = cx;
                p.y = cy;
                caster.vx *= 0.25;
                caster.vy *= 0.25;
                p.vx *= 0.25;
                p.vy *= 0.25;
                caster.dashTimer = 0;
                p.dashTimer = 0;
                p.hitFlashTimer = 0.18;
                p.lastDamagedBy = proj.ownerId;
                p.lastDamagedTimer = LAST_HIT_CREDIT_WINDOW;
                this.emitSound('swap');
                this.triggerShake(6.5);
                this.spawnBurst(cx, cy, 18, '#e879f9', 210, 3.6);
                this.spawnBurst(tx, ty, 18, '#e879f9', 210, 3.6);
                this.shockwaves.push(
                  { x: cx, y: cy, radius: 8, maxRadius: 56, color: '#d946ef', lineWidth: 3.2, alpha: 0.95 },
                  { x: tx, y: ty, radius: 8, maxRadius: 56, color: '#e879f9', lineWidth: 3.2, alpha: 0.95 }
                );
                this.spawnFloatingText(p.x, p.y - 30, 'SWAPPED!', '#f0abfc', 1.1);
                this.spawnFloatingText(caster.x, caster.y - 30, 'SWAP WARP!', '#e879f9', 1.05);
              }
            }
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

  private spawnClusterSparks(cx: number, cy: number, parent: Projectile): void {
    const count = Math.min(7, parent.clusterCount ?? 0);
    if (count <= 0) return;
    const maxPerPlayer = this.players.length > 4 ? 12 : 18;
    const baseAngle = Math.atan2(parent.vy, parent.vx);
    const sparkRadius = Math.max(5.5, parent.radius * 0.48);
    const sparkSpeed = Math.max(300, Math.min(540, parent.speed * 0.78));
    this.spawnBurst(cx, cy, 12, '#fbbf24', 210, 3);

    for (let i = 0; i < count; i++) {
      let owned = 0;
      for (const pr of this.projectiles) {
        if (pr.ownerId === parent.ownerId && pr.kind === 'fireball') owned++;
      }
      if (owned >= maxPerPlayer) break;
      const ang = baseAngle + (i / count) * Math.PI * 2;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      this.projectiles.push({
        id: this.nextProjId++,
        ownerId: parent.ownerId,
        kind: 'fireball',
        color: parent.color,
        x: cx + dx * (sparkRadius + 8),
        y: cy + dy * (sparkRadius + 8),
        vx: dx * sparkSpeed,
        vy: dy * sparkSpeed,
        radius: sparkRadius,
        baseRadius: sparkRadius,
        speed: sparkSpeed,
        age: 0,
        maxAge: 0.42,
        reflectedCount: 0,
        supercharged: false,
        hasSplash: false,
        hasHoming: false,
        lavaBoosted: false,
        dmgMult: 0.44 * (parent.dmgMult ?? 1),
        kbMult: 0.45 * (parent.kbMult ?? 1),
        frostSlow: parent.frostSlow,
        frostDuration: parent.frostDuration ? parent.frostDuration * 0.6 : undefined,
        lifestealRatio: parent.lifestealRatio,
        isSubProjectile: true,
        trail: [],
      });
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

  private reflectProjectile(defender: PlayerState, proj: Projectile): boolean {
    const priorReflects = proj.reflectedCount;
    const nextShrunkRadius =
      proj.kind === 'fireball' && priorReflects >= 1
        ? Math.round(proj.radius * REFLECT_SIZE_DECAY_MULT * 10) / 10
        : proj.radius;

    // Cleanly dissipate after max volleys or once a shrinking fireball becomes too small
    if (
      priorReflects >= REFLECT_MAX_VOLLEYS ||
      (proj.kind === 'fireball' && priorReflects >= 1 && nextShrunkRadius < REFLECT_MIN_RADIUS)
    ) {
      this.emitSound('clash');
      this.spawnBurst(proj.x, proj.y, 12, '#fde047', 200, 3.2);
      if (this.shockwaves.length < 12) {
        this.shockwaves.push({
          x: proj.x,
          y: proj.y,
          radius: Math.max(6, proj.radius * 0.5),
          maxRadius: Math.max(36, proj.radius * 2.1),
          color: '#fde047',
          lineWidth: 2.5,
          alpha: 0.85,
        });
      }
      this.spawnFloatingText(proj.x, proj.y - 22, 'FIZZLED!', '#fde047', 0.95);
      return true;
    }

    const playerSpeed = Math.hypot(defender.vx, defender.vy);
    const isDashReflect = defender.dashTimer > 0 || playerSpeed > PLAYER_MAX_SPEED * 1.45;
    const defEsc = this.getPlayerEscStats(defender);
    const hasMaxShield = defender.upgrades.shieldCooldown >= 3 || defEsc.reflectSpeedBonusMult > 1;
    // Diminishing bounce multiplier prevents runaway speed when two maxed shields volley back and forth
    const volleyDamp = priorReflects === 0 ? 1.0 : priorReflects === 1 ? 0.5 : 0.2;

    const baseSpeed = Math.max(proj.speed, FIREBALL_BASE_SPEED);
    const speedBonus =
      playerSpeed *
      (isDashReflect ? 0.82 : 0.45) *
      (priorReflects >= 2 ? 0.55 : 1.0) *
      defEsc.reflectSpeedBonusMult;
    const mirrorBonus =
      defEsc.reflectSpeedBonusMult > 1
        ? baseSpeed * (defEsc.reflectSpeedBonusMult - 1) * 0.75 * volleyDamp
        : 0;
    const maxShieldSpeedBonus =
      defender.upgrades.shieldCooldown >= 3 ? SHIELD_MAX_LV_SPEED_BONUS * volleyDamp : 0;
    const newSpeed = Math.min(
      REFLECT_MAX_SPEED,
      baseSpeed + speedBonus + mirrorBonus + maxShieldSpeedBonus
    );

    const dirX = Math.cos(defender.aimAngle);
    const dirY = Math.sin(defender.aimAngle);

    proj.ownerId = defender.id;
    proj.color = defender.color;
    proj.vx = dirX * newSpeed;
    proj.vy = dirY * newSpeed;
    proj.speed = newSpeed;
    proj.age = 0;
    if (proj.isBoomerang) {
      proj.boomerangReturning = false;
    }
    if (proj.hasSplash) {
      proj.maxAge = Math.max(
        0.48,
        Math.min(FIREBALL_SPLASH_MAX_FUSE, FIREBALL_SPLASH_AUTO_RANGE / Math.max(1, newSpeed))
      );
    }
    proj.reflectedCount = priorReflects + 1;
    proj.reflectCooldown = REFLECT_REBOUNCE_COOLDOWN;
    proj.supercharged = proj.supercharged || isDashReflect || hasMaxShield;

    // Mirror Aegis parry heal rewards skilled reflects
    if (defEsc.parryHealHp > 0 && defender.hp < defender.maxHp) {
      const healed = Math.min(defender.maxHp - defender.hp, defEsc.parryHealHp);
      defender.hp += healed;
      if (healed >= 1) {
        this.spawnFloatingText(
          defender.x + 18,
          defender.y - 16,
          `+${Math.round(healed)} HP`,
          '#4ade80',
          0.95
        );
      }
    }

    if (priorReflects === 0) {
      // First reflect keeps full rewarding size bonuses
      if (hasMaxShield) {
        proj.radius = Math.min(REFLECT_MAX_RADIUS, proj.radius * SHIELD_MAX_LV_SIZE_MULT);
      }
      if (isDashReflect) {
        proj.radius = Math.min(REFLECT_MAX_RADIUS, proj.radius * 1.1);
      }
    } else if (proj.kind === 'fireball') {
      // Subsequent volleys shrink fireball radius so overlapping shields cannot lock into giant ping-pong lag
      proj.radius = nextShrunkRadius;
    }

    const offset = defender.radius + proj.radius + 16;
    proj.x = defender.x + dirX * offset;
    proj.y = defender.y + dirY * offset;

    const isRapidVolley = proj.reflectedCount > 1;
    const allowHitstop = this.reflectHitstopCooldown <= 0 && proj.reflectedCount <= 2;

    if (isDashReflect || hasMaxShield) {
      const label = isRapidVolley
        ? `VOLLEY ×${proj.reflectedCount}!`
        : isDashReflect && hasMaxShield
          ? 'APEX DASH REFLECT!'
          : isDashReflect
            ? 'DASH REFLECT!'
            : 'APEX REFLECT!';
      if (allowHitstop) {
        this.hitstopTimer = isDashReflect ? 0.062 : 0.048;
        this.reflectHitstopCooldown = REFLECT_HITSTOP_COOLDOWN;
        this.triggerShake(isDashReflect ? 11 : 8.5);
      } else {
        this.triggerShake(3.5);
      }
      this.emitSound('superReflect');
      this.spawnBurst(
        proj.x,
        proj.y,
        isRapidVolley ? 10 : isDashReflect ? 26 : 22,
        '#fef08a',
        isRapidVolley ? 220 : 320,
        isRapidVolley ? 3.4 : 4.5
      );
      if (this.shockwaves.length < 12) {
        this.shockwaves.push({
          x: defender.x,
          y: defender.y,
          radius: defender.radius + 8,
          maxRadius: isRapidVolley ? 64 : isDashReflect ? 96 : 84,
          color: '#fef08a',
          lineWidth: isRapidVolley ? 2.8 : 4,
          alpha: isRapidVolley ? 0.85 : 1,
        });
      }
      this.spawnFloatingText(
        defender.x,
        defender.y - 34,
        label,
        '#fef08a',
        isRapidVolley ? 1.05 : isDashReflect ? 1.25 : 1.15
      );
    } else {
      const label = isRapidVolley ? `VOLLEY ×${proj.reflectedCount}` : 'PARRY!';
      if (allowHitstop) {
        this.hitstopTimer = 0.036;
        this.reflectHitstopCooldown = REFLECT_HITSTOP_COOLDOWN;
        this.triggerShake(6);
      } else {
        this.triggerShake(2.5);
      }
      this.emitSound('reflect');
      this.spawnBurst(
        proj.x,
        proj.y,
        isRapidVolley ? 8 : 16,
        '#38bdf8',
        isRapidVolley ? 170 : 220,
        isRapidVolley ? 2.8 : 3.5
      );
      if (this.shockwaves.length < 12) {
        this.shockwaves.push({
          x: defender.x,
          y: defender.y,
          radius: defender.radius + 8,
          maxRadius: isRapidVolley ? 54 : 68,
          color: '#38bdf8',
          lineWidth: isRapidVolley ? 2.2 : 3,
          alpha: isRapidVolley ? 0.8 : 0.95,
        });
      }
      this.spawnFloatingText(defender.x, defender.y - 30, label, '#7dd3fc', isRapidVolley ? 0.95 : 1.05);
    }

    return false;
  }

  private hitPlayerWithProjectile(target: PlayerState, proj: Projectile): void {
    if (target.invulnTimer > 0 || target.iceBlockTimer > 0) {
      this.spawnBurst(proj.x, proj.y, 10, '#ffffff', 160, 3);
      return;
    }

    // If the 1st ball of a double-cast connects, disable homing on its paired 2nd (echo) ball
    if (proj.doubleCastGroupId && !proj.isEcho) {
      for (const pl of this.players) {
        if (pl.id === proj.ownerId && pl.pendingDoubleCastGroupId === proj.doubleCastGroupId) {
          pl.pendingDoubleCastPrimaryHit = true;
          break;
        }
      }
      for (const other of this.projectiles) {
        if (other.isEcho && other.doubleCastGroupId === proj.doubleCastGroupId) {
          other.hasHoming = false;
          other.homingScale = 0;
        }
      }
    }

    const lavaDmgMult = proj.lavaBoosted ? LAVA_BALL_BOOST_DMG_MULT : 1.0;
    const lavaKbMult = proj.lavaBoosted ? LAVA_BALL_BOOST_KB_MULT : 1.0;
    const escDmgMult = proj.dmgMult ?? 1.0;
    const escKbMult =
      (proj.kbMult ?? 1.0) * (proj.boomerangReturning ? (proj.boomerangReturnKbMult ?? 1.0) : 1.0);
    const dmg =
      getProjectileDamage(proj.radius) * (proj.supercharged ? 1.25 : 1.0) * lavaDmgMult * escDmgMult;
    const kb =
      getProjectileKnockback(proj.radius, proj.speed) *
      (proj.supercharged ? 1.25 : 1.0) *
      lavaKbMult *
      escKbMult *
      this.getPlayerEscStats(target).kbTakenMult;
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

    // Frostbite Ember chill slow
    if ((proj.frostSlow ?? 0) > 0 && (proj.frostDuration ?? 0) > 0) {
      target.chillTimer = Math.max(target.chillTimer, proj.frostDuration!);
      target.chillSlowMult = Math.min(target.chillSlowMult, 1 - proj.frostSlow!);
      this.emitSound('frost');
      this.spawnBurst(target.x, target.y, 10, '#67e8f9', 160, 3);
    }

    // Vampiric Flame lifesteal
    if ((proj.lifestealRatio ?? 0) > 0 && dmg > 0) {
      const owner = this.players.find((pl) => pl.id === proj.ownerId && pl.alive);
      if (owner && owner.hp < owner.maxHp) {
        const heal = Math.min(owner.maxHp - owner.hp, Math.round(dmg * proj.lifestealRatio!));
        if (heal > 0) {
          owner.hp += heal;
          this.spawnFloatingText(owner.x, owner.y - 28, `+${heal} HP`, '#fb7185', 0.92);
        }
      }
    }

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

    // Escalation Cluster Split: burst into radial mini-sparks
    if (!proj.isSubProjectile && (proj.clusterCount ?? 0) > 0) {
      this.spawnClusterSparks(target.x, target.y, proj);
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
        const kb = baseKb * falloff * this.getPlayerEscStats(p).kbTakenMult;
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
    victim.twinCastRemaining = 0;
    victim.twinCastTimer = 0;
    victim.pendingDoubleCastGroupId = 0;
    victim.pendingDoubleCastPrimaryHit = false;

    // Escalation Second Wind: cheat death once per round with invulnerability & shockwave push
    const victimEsc = this.getPlayerEscStats(victim);
    if (!victim.secondWindUsed && victimEsc.secondWindHp > 0) {
      victim.secondWindUsed = true;
      victim.hp = Math.min(victim.maxHp, victimEsc.secondWindHp);
      victim.invulnTimer = victimEsc.secondWindInvuln || 1.0;
      victim.dashCd = 0;
      victim.dashTimer = 0;
      victim.dashInvulnTimer = 0;
      victim.rootedTimer = 0;
      victim.chillTimer = 0;
      victim.chillSlowMult = 1;
      // Nudge back toward the caldera rim if dying in lava
      const dist = Math.hypot(victim.x, victim.y);
      if (dist > this.arenaRadius * 0.85 && dist > 1) {
        const pullR = Math.max(20, this.arenaRadius * 0.72);
        victim.x = (victim.x / dist) * pullR;
        victim.y = (victim.y / dist) * pullR;
      }
      victim.vx = 0;
      victim.vy = 0;
      victim.inLava = false;

      for (const other of this.players) {
        if (!other.alive || other.id === victim.id || other.invulnTimer > 0 || other.iceBlockTimer > 0) continue;
        const dx = other.x - victim.x;
        const dy = other.y - victim.y;
        const d = Math.hypot(dx, dy);
        if (d < 165 && d > 0.01) {
          const push = 460 * (1 - d / 165);
          other.vx += (dx / d) * push;
          other.vy += (dy / d) * push;
        }
      }
      for (const pr of this.projectiles) {
        if (pr.ownerId === victim.id) continue;
        const dx = pr.x - victim.x;
        const dy = pr.y - victim.y;
        const d = Math.hypot(dx, dy);
        if (d < 145 && d > 0.01) {
          const spd = Math.hypot(pr.vx, pr.vy) || pr.speed;
          pr.vx = (dx / d) * spd;
          pr.vy = (dy / d) * spd;
        }
      }

      this.emitSound('revive');
      this.triggerShake(8.5);
      this.spawnBurst(victim.x, victim.y, 26, '#34d399', 260, 4.2);
      this.shockwaves.push({
        x: victim.x,
        y: victim.y,
        radius: 12,
        maxRadius: 120,
        color: '#34d399',
        lineWidth: 3.8,
        alpha: 1,
      });
      this.spawnFloatingText(
        victim.x,
        victim.y - 34,
        `SECOND WIND (${victim.hp} HP)!`,
        '#34d399',
        1.18
      );
      this.pushKillFeed(`${victim.name} triggered Second Wind!`, '#34d399');
      return;
    }

    victim.dashInvulnTimer = 0;
    victim.stealthTimer = 0;
    victim.iceBlockTimer = 0;
    victim.rootedTimer = 0;
    victim.chillTimer = 0;
    victim.chillSlowMult = 1;
    victim.sizeBuff = 'none';
    victim.sizeBuffTimer = 0;
    victim.radius = PLAYER_RADIUS;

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
    if (this.felhound) {
      this.resetFelhoundOnKill(this.felhound);
    }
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
      // Evaluate Underdog Bounty BEFORE incrementing killer.kills!
      const bountyGold = computeUnderdogBountyGold(
        killer,
        victim,
        this.players,
        this.underdogMode,
        this.isTiebreakerRound
      );
      const killGold = getEffectiveKillGold(killer.sacrifices, this.rebalance1v1);

      killer.kills += 1;
      killer.roundKills += 1;
      killer.gold += killGold + bountyGold;

      if (bountyGold > 0) {
        killer.roundBountyGold += bountyGold;
        this.emitSound('goldenOrb');
        this.spawnBurst(killer.x, killer.y, 16, '#facc15', 180, 3.6);
        const totalGold = killGold + bountyGold;
        this.spawnFloatingText(
          killer.x,
          killer.y - 34,
          this.gameMode === 'lms' ? `+${totalGold}g BOUNTY!` : `+1 KILL · +${totalGold}g BOUNTY!`,
          '#facc15',
          1.25
        );
        this.pushKillFeed(
          `${killer.name} claimed +${bountyGold}g bounty on ${victim.name}!`,
          '#facc15'
        );
      } else {
        const killLabel =
          this.gameMode === 'lms'
            ? killGold > 0
              ? `+${killGold}g KILL`
              : 'ELIMINATION'
            : killGold > 0
              ? `+1 KILL · +${killGold}g`
              : '+1 KILL';
        this.spawnFloatingText(killer.x, killer.y - 32, killLabel, '#fde047', 1.15);
        const verb = byLava ? 'cast into lava' : 'incinerated';
        this.pushKillFeed(`${killer.name} ${verb} ${victim.name}`, killer.color);
      }
    } else if (this.gameMode === 'lms') {
      this.spawnFloatingText(victim.x, victim.y - 34, 'ELIMINATED', '#f87171', 1.2);
      this.pushKillFeed(`${victim.name} fell into lava`, '#f87171');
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
        const bountyGold = computeUnderdogBountyGold(
          killer,
          victim,
          this.players,
          this.underdogMode,
          false
        );
        const killGold = getEffectiveKillGold(killer.sacrifices, this.rebalance1v1);
        killer.kills += 1;
        killer.roundKills += 1;
        killer.gold += killGold + bountyGold;
        if (bountyGold > 0) {
          killer.roundBountyGold += bountyGold;
          this.pushKillFeed(
            `${killer.name} claimed +${bountyGold}g bounty on ${victim.name}`,
            '#facc15'
          );
        } else {
          this.pushKillFeed(`${killer.name} finished ${victim.name}`, killer.color);
        }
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

    // Gradually shrink the stone ring so infinite circling runs out of room
    const minFelArenaR = Math.round(this.arenaMaxRadius * FELHOUND_MIN_ARENA_RADIUS_RATIO);
    const shrinkFrac = Math.min(1, this.felhoundElapsed / FELHOUND_SHRINK_DURATION);
    this.arenaRadius = this.arenaMaxRadius - (this.arenaMaxRadius - minFelArenaR) * shrinkFrac;

    // 1. Step alive contender Warlocks (NO LAVA, slowly shrinking solid stone perimeter)
    for (const p of this.players) {
      if (!p.alive) continue;
      const input = this.getPlayerInput(p, dt);

      p.fireballCd = Math.max(0, p.fireballCd - dt);
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.dashInvulnTimer = Math.max(0, p.dashInvulnTimer - dt);
      p.shieldCd = Math.max(0, p.shieldCd - dt);
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
      p.castRecoilTimer = Math.max(0, p.castRecoilTimer - dt);

      const aimDx = input.aimX - p.x;
      const aimDy = input.aimY - p.y;
      if (aimDx * aimDx + aimDy * aimDy > 1) {
        p.aimAngle = Math.atan2(aimDy, aimDx);
      }

      // No Reflect Shield in standalone Hungry Hungry Felhound mode!
      p.shieldTimer = 0;

      // Dash for kiting escapes (no dash invulnerability)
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
        p.dashInvulnTimer = 0;
        p.dashCd = p.dashMaxCd;
        p.vx = dx * DASH_SPEED;
        p.vy = dy * DASH_SPEED;
        this.emitSound('dash');
        this.spawnBurst(p.x, p.y, 10, p.accentColor, 175, 3.4);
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
        p.vx += mx * PLAYER_NORMAL_ACCEL * dt;
        p.vy += my * PLAYER_NORMAL_ACCEL * dt;
        const damp = Math.exp(-PLAYER_FRICTION * dt);
        p.vx *= damp;
        p.vy *= damp;
        const spd = Math.hypot(p.vx, p.vy);
        if (spd > PLAYER_MAX_SPEED) {
          p.vx = (p.vx / spd) * PLAYER_MAX_SPEED;
          p.vy = (p.vy / spd) * PLAYER_MAX_SPEED;
        } else if (mLen < 0.05 && spd < 2) {
          p.vx = 0;
          p.vy = 0;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Solid circular arena wall (NO LAVA, shrinks slowly over the round!)
      const maxR = this.arenaRadius - p.radius - 4;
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

      // Bounce off shrinking arena rim
      const maxBallR = this.arenaRadius - ball.radius - 4;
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

      // Check player catch (no Reflect Shield in standalone Felhound mode!)
      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.id === ball.lastThrowerId && ball.throwGraceTimer > 0) continue;

        const catchDist = p.radius + 6 + ball.radius;
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d <= catchDist) {
          const switchedTarget = fel.targetPlayerId !== null && fel.targetPlayerId !== p.id;
          ball.holderId = p.id;
          ball.vx = 0;
          ball.vy = 0;
          ball.speed = 0;
          p.fireballCd = BALL_PASS_COOLDOWN;
          if (switchedTarget) {
            this.retargetFelhoundOnPass(fel, p.id);
          } else {
            fel.targetPlayerId = p.id;
          }
          this.looseBallTimer = 0;
          this.emitSound('goldenOrb');
          this.spawnBurst(p.x, p.y, 14, '#fde047', 180, 3.5);
          this.spawnFloatingText(p.x, p.y - 28, 'HOUND TARGET!', '#fde047', 1.1);
          break;
        }
      }
    }

    // 3. Step the Felhound: WC3 fixed turn rate, turn-before-run, pass reset & telegraphed bite lunge
    fel.chompTimer = Math.max(0, fel.chompTimer - dt);

    // Base speed steadily rises as the round goes on (165 -> 210)
    fel.baseSpeed = Math.min(
      FELHOUND_MAX_BASE_SPEED,
      FELHOUND_BASE_SPEED + this.felhoundElapsed * FELHOUND_BASE_SPEED_PER_SEC
    );
    fel.speed = Math.max(fel.speed, fel.baseSpeed);

    const targetHolder = ball.holderId
      ? this.players.find((p) => p.id === ball.holderId && p.alive) ?? null
      : null;

    if (targetHolder && fel.targetPlayerId !== targetHolder.id) {
      this.retargetFelhoundOnPass(fel, targetHolder.id);
    }

    // Hot-potato hold timer always ticks while the same warlock holds the ball (resets turn-rate escalation on pass)
    if (targetHolder && fel.decayTimer <= 0) {
      fel.focusTime += dt;
    }

    const chaseX = targetHolder ? targetHolder.x : ball.x;
    const chaseY = targetHolder ? targetHolder.y : ball.y;
    const toDx = chaseX - fel.x;
    const toDy = chaseY - fel.y;
    const desiredAngle = Math.atan2(toDy, toDx);

    if (fel.biteState === 'windup') {
      fel.biteTimer = Math.max(0, fel.biteTimer - dt);
      fel.angle = fel.biteAngle;
      const windupSpd = Math.max(105, fel.speed * FELHOUND_BITE_WINDUP_SPEED_MULT);
      fel.vx = Math.cos(fel.biteAngle) * windupSpd;
      fel.vy = Math.sin(fel.biteAngle) * windupSpd;
      if (fel.biteTimer <= 0) {
        fel.biteState = 'lunge';
        fel.biteTimer = FELHOUND_BITE_LUNGE_DURATION;
        fel.chompTimer = 0.26;
        this.emitSound('felhoundBite');
        this.spawnBurst(
          fel.x + Math.cos(fel.biteAngle) * 16,
          fel.y + Math.sin(fel.biteAngle) * 16,
          12,
          '#f43f5e',
          220,
          3.4
        );
      }
    } else if (fel.biteState === 'lunge') {
      fel.biteTimer = Math.max(0, fel.biteTimer - dt);
      fel.angle = fel.biteAngle;
      fel.vx = Math.cos(fel.biteAngle) * FELHOUND_BITE_LUNGE_SPEED;
      fel.vy = Math.sin(fel.biteAngle) * FELHOUND_BITE_LUNGE_SPEED;
    } else if (fel.biteState === 'recover') {
      fel.biteTimer = Math.max(0, fel.biteTimer - dt);
      const recoverDamp = Math.exp(-12 * dt);
      fel.vx *= recoverDamp;
      fel.vy *= recoverDamp;
      if (fel.biteTimer <= 0) {
        fel.biteState = 'chase';
      }
    } else if (fel.decayTimer > 0) {
      // Pass retarget pause: pauses movement while turning toward new target without resetting speed buildup
      fel.decayTimer = Math.max(0, fel.decayTimer - dt);
      fel.speed = Math.max(fel.speed, fel.baseSpeed);
      const angleDiff = this.normalizeAngleDiff(desiredAngle - fel.angle);
      const maxTurn = FELHOUND_TURN_RATE * dt;
      fel.angle =
        Math.abs(angleDiff) <= maxTurn
          ? desiredAngle
          : fel.angle + Math.sign(angleDiff) * maxTurn;
      fel.vx = 0;
      fel.vy = 0;
    } else {
      // Fixed base turn rate + hold-time escalation (past 3s) + WC3 turn-before-run speed multiplier
      const angleDiff = this.normalizeAngleDiff(desiredAngle - fel.angle);
      const maxTurn = this.getFelhoundEffectiveTurnRate(fel) * dt;
      if (Math.abs(angleDiff) <= maxTurn) {
        fel.angle = desiredAngle;
      } else {
        fel.angle += Math.sign(angleDiff) * maxTurn;
      }

      const angleError = this.normalizeAngleDiff(desiredAngle - fel.angle);
      const cosErr = Math.cos(angleError);
      const turnSpeedMult = Math.max(FELHOUND_TURN_SPEED_MIN_MULT, cosErr);

      if (targetHolder) {
        const accel =
          FELHOUND_FOCUS_ACCEL +
          Math.min(FELHOUND_FOCUS_RAMP_CAP, fel.focusTime * FELHOUND_FOCUS_RAMP_PER_SEC);
        const accelFactor = cosErr > 0.25 ? 1.0 : 0.55;
        const maxSpdCap = Math.max(fel.speed, this.getFelhoundEffectiveMaxSpeed(fel));
        fel.speed = Math.min(
          maxSpdCap,
          Math.max(fel.baseSpeed, fel.speed + accel * accelFactor * dt)
        );
      } else {
        fel.speed = Math.max(fel.baseSpeed, fel.speed);
      }

      const moveSpd = fel.speed * turnSpeedMult;
      fel.vx = Math.cos(fel.angle) * moveSpd;
      fel.vy = Math.sin(fel.angle) * moveSpd;
    }

    const prevFelX = fel.x;
    const prevFelY = fel.y;
    fel.x += fel.vx * dt;
    fel.y += fel.vy * dt;
    fel.stridePhase += dt * (Math.hypot(fel.vx, fel.vy) / 26);

    // Shrinking arena rim redirect (or wall slam recovery if lunging headfirst into the wall)
    const maxFelR = this.arenaRadius - fel.radius - 2;
    const felDist = Math.hypot(fel.x, fel.y);
    if (felDist >= maxFelR) {
      const nx = fel.x / Math.max(1, felDist);
      const ny = fel.y / Math.max(1, felDist);
      fel.x = nx * maxFelR;
      fel.y = ny * maxFelR;

      const outwardDot = fel.vx * nx + fel.vy * ny;
      if (outwardDot > 0) {
        const curSpd = Math.max(1, Math.hypot(fel.vx, fel.vy));
        const impactCos = outwardDot / curSpd;
        if (fel.biteState === 'lunge' && impactCos >= 0.45) {
          fel.biteState = 'recover';
          fel.biteTimer = FELHOUND_BITE_RECOVER;
          fel.vx = -nx * 90;
          fel.vy = -ny * 90;
          this.emitSound('bump');
          this.triggerShake(6.5);
          this.spawnBurst(
            fel.x + nx * fel.radius * 0.65,
            fel.y + ny * fel.radius * 0.65,
            14,
            '#e879f9',
            220,
            3.6
          );
          this.spawnFloatingText(fel.x, fel.y - 30, 'WALL SLAM!', '#d8b4fe', 0.95);
        } else {
          const rx = fel.vx - (impactCos >= 0.58 ? 1.55 : 1.0) * outwardDot * nx;
          const ry = fel.vy - (impactCos >= 0.58 ? 1.55 : 1.0) * outwardDot * ny;
          const rMag = Math.hypot(rx, ry);
          if (rMag > 1) {
            fel.angle = Math.atan2(ry, rx);
            fel.vx = Math.cos(fel.angle) * curSpd;
            fel.vy = Math.sin(fel.angle) * curSpd;
          }
          if (impactCos >= 0.58 && fel.speed > fel.baseSpeed + 30) {
            this.emitSound('bump');
            this.triggerShake(5.5);
            this.spawnBurst(
              fel.x + nx * fel.radius * 0.65,
              fel.y + ny * fel.radius * 0.65,
              12,
              '#e879f9',
              220,
              3.6
            );
          }
        }
      }
    }

    // Visual trails: crimson fury during lunge or near burst cap
    const isFrenzied =
      fel.decayTimer <= 0 &&
      (fel.speed > fel.baseSpeed + 32 || fel.focusTime > FELHOUND_HOLD_ESCALATION_DELAY);
    if ((fel.biteState === 'lunge' || isFrenzied) && fel.decayTimer <= 0 && this.tick % 2 === 0) {
      this.particles.push({
        x: fel.x - Math.cos(fel.angle) * 18 + (Math.random() - 0.5) * 16,
        y: fel.y - Math.sin(fel.angle) * 18 + (Math.random() - 0.5) * 16,
        vx: -fel.vx * 0.2 + (Math.random() - 0.5) * 45,
        vy: -fel.vy * 0.2 + (Math.random() - 0.5) * 45,
        radius: 2.4 + Math.random() * (fel.biteState === 'lunge' ? 3.4 : 2.6),
        color: fel.biteState === 'lunge' || isFrenzied ? '#f43f5e' : '#c084fc',
        alpha: 0.86,
        life: 0.28,
        maxLife: 0.28,
      });
    }

    // Charge trigger check during chase
    if (fel.biteState === 'chase' && fel.decayTimer <= 0) {
      const biteTarget = this.findBiteTriggerTarget(fel, ball.holderId);
      if (biteTarget) {
        this.beginFelhoundBiteWindup(fel, biteTarget);
      }
    }

    // Devour check: anyone hitting the Felhound's head dies in ANY state; lunge also sweeps forward strike zone!
    const midFelX = (prevFelX + fel.x) * 0.5;
    const midFelY = (prevFelY + fel.y) * 0.5;
    if (fel.biteState === 'lunge') {
      let devouredAny = false;
      const lungeDirX = Math.cos(fel.biteAngle);
      const lungeDirY = Math.sin(fel.biteAngle);
      for (const p of this.players) {
        if (!p.alive || p.invulnTimer > 0) continue;
        const headHit =
          this.isHittingFelhoundHead(fel, p) ||
          this.isHittingFelhoundHead(fel, p, midFelX, midFelY);
        const dx = p.x - fel.x;
        const dy = p.y - fel.y;
        const distToPlayer = Math.hypot(dx, dy);
        const biteHitDist = fel.radius + p.radius - FELHOUND_BITE_HIT_INSET;
        const forwardDot = dx * lungeDirX + dy * lungeDirY;
        const lungeHit = distToPlayer <= biteHitDist && forwardDot >= -8;
        if (!headHit && !lungeHit) continue;

        devouredAny = true;
        this.devourBallHolder(p, fel, ball);
        break;
      }

      if (!devouredAny && fel.biteTimer <= 0) {
        // Missed lunge -> short recovery pause (speed buildup only resets on kills!)
        fel.biteState = 'recover';
        fel.biteTimer = FELHOUND_BITE_RECOVER;
        this.spawnBurst(fel.x, fel.y, 10, '#d8b4fe', 135, 2.8);
        this.spawnFloatingText(fel.x, fel.y - 30, 'WHIFF!', '#d8b4fe', 0.95);
      }
    } else {
      // Anyone running into the Felhound's head/jaws still dies!
      for (const p of this.players) {
        if (!p.alive || p.invulnTimer > 0) continue;
        if (this.isHittingFelhoundHead(fel, p)) {
          this.devourBallHolder(p, fel, ball);
          break;
        }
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
    this.resetFelhoundOnKill(fel);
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

    // Reassign the ball & start retarget pause if the devoured player was holding the ball
    if (ball.holderId === victim.id) {
      const nextHolder = remaining[Math.floor(Math.random() * remaining.length)];
      ball.holderId = nextHolder.id;
      ball.lastThrowerId = null;
      ball.throwGraceTimer = 0;
      ball.vx = 0;
      ball.vy = 0;
      nextHolder.invulnTimer = 0.9;
      nextHolder.fireballCd = BALL_PASS_COOLDOWN;
      this.resetFelhoundOnKill(fel, nextHolder.id);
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

    // 1v1 Escalation: Round winner scores 1 point; loser drafts 1 of 3 cards (draws replay with no draft)
    if (isEscalationMode(this.gameMode)) {
      if (!winner) {
        this.pushKillFeed(`Round ${this.roundNumber} Draw! Replaying round (no draft).`, '#fbbf24');
        this.startRound(this.roundNumber);
        return;
      }

      winner.wins += 1;
      this.pushKillFeed(
        `${winner.name} wins Round ${this.roundNumber}! (${winner.wins}/${this.targetKills})`,
        winner.color
      );

      if (winner.wins >= this.targetKills) {
        this.matchWinnerId = winner.id;
        this.phase = 'MATCH_OVER';
        this.escalationDraft = null;
        this.roundSummary = {
          roundNumber: this.roundNumber,
          winnerId: winner.id,
          winnerName: winner.name,
          wasDraw: false,
          wasFelhoundTiebreaker: false,
          goldAwarded: {},
          reason: `${winner.name} won 1v1 Escalation (${winner.wins} rounds)!`,
        };
        return;
      }

      const loser = this.players.find((p) => p.id !== winner.id) ?? null;
      this.startEscalationDraft(
        'loser',
        loser ? [loser.id] : [],
        this.roundNumber + 1,
        loser?.id ?? null
      );
      return;
    }

    const goldAwarded: Record<string, { base: number; kills: number; bonus: number }> = {};
    for (const p of this.players) {
      const baseGold = getEffectiveRoundBaseGold(p.sacrifices);
      const killGoldPerKill = getEffectiveKillGold(p.sacrifices, this.rebalance1v1);
      p.gold += baseGold;
      goldAwarded[p.id] = {
        base: baseGold,
        kills: p.roundKills * killGoldPerKill,
        bonus: p.roundBountyGold,
      };
    }

    if (this.gameMode === 'lms') {
      if (winner) {
        winner.wins += 1;
        this.pushKillFeed(
          `${winner.name} wins Round ${this.roundNumber}! (${winner.wins}/${this.targetKills})`,
          winner.color
        );
        if (winner.wins >= this.targetKills) {
          this.matchWinnerId = winner.id;
          this.phase = 'MATCH_OVER';
          this.roundSummary = {
            roundNumber: this.roundNumber,
            winnerId: winner.id,
            winnerName: winner.name,
            wasDraw: false,
            wasFelhoundTiebreaker: false,
            goldAwarded,
            reason: `${winner.name} won ${winner.wins} Last Man Standing rounds!`,
          };
          return;
        }
      }
    } else {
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

            const dashKnockback =
              DASH_KNOCKBACK_BY_LEVEL[rammer.upgrades.dashCooldown] *
              this.getPlayerEscStats(target).kbTakenMult;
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
        this.hasModifier('felhound_arena'),
        this.powerups,
        this.botDifficulty
      );
    }
    const base = this.remoteInputs.get(p.id) ?? {
      moveX: 0,
      moveY: 0,
      aimX: 0,
      aimY: 0,
      fire: false,
      dash: false,
      shield: false,
      skill: false,
    };
    const latched = this.remoteLatchedActions.get(p.id);
    if (latched) {
      this.remoteLatchedActions.delete(p.id);
      return {
        ...base,
        fire: base.fire || latched.fire,
        dash: base.dash || latched.dash,
        shield: base.shield || latched.shield,
        skill: base.skill || latched.skill,
      };
    }
    return base;
  }

  /**
   * Lightweight dead-reckoning on remote clients between 20–30Hz host snapshots so
   * players, projectiles, felhound, and hazards glide smoothly at 60–144 FPS.
   */
  private stepRemoteClient(dt: number): void {
    if (this.phase !== 'PLAYING' && this.phase !== 'FELHOUND') return;
    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      return;
    }
    // Cap extrapolation window so entities never run away during a network pause
    if (this.remoteSinceSnapSec >= 0.14) return;
    const stepDt = Math.min(dt, 0.14 - this.remoteSinceSnapSec);
    this.remoteSinceSnapSec += stepDt;

    for (const p of this.players) {
      if (!p.alive) continue;
      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;
      p.fireballCd = Math.max(0, p.fireballCd - stepDt);
      p.dashCd = Math.max(0, p.dashCd - stepDt);
      p.shieldCd = Math.max(0, p.shieldCd - stepDt);
      p.skillCd = Math.max(0, p.skillCd - stepDt);
      p.dashTimer = Math.max(0, p.dashTimer - stepDt);
      p.dashInvulnTimer = Math.max(0, p.dashInvulnTimer - stepDt);
      p.shieldTimer = Math.max(0, p.shieldTimer - stepDt);
      p.stealthTimer = Math.max(0, p.stealthTimer - stepDt);
      p.iceBlockTimer = Math.max(0, p.iceBlockTimer - stepDt);
      p.rootedTimer = Math.max(0, p.rootedTimer - stepDt);
      p.chillTimer = Math.max(0, p.chillTimer - stepDt);
      p.invulnTimer = Math.max(0, p.invulnTimer - stepDt);
      p.hitFlashTimer = Math.max(0, p.hitFlashTimer - stepDt);
      p.castRecoilTimer = Math.max(0, p.castRecoilTimer - stepDt);
      if (p.sizeBuffTimer > 0) {
        p.sizeBuffTimer = Math.max(0, p.sizeBuffTimer - stepDt);
        if (p.sizeBuffTimer === 0) {
          p.sizeBuff = 'none';
          p.radius = PLAYER_RADIUS;
        }
      }
      for (let i = p.afterimages.length - 1; i >= 0; i--) {
        p.afterimages[i].alpha -= stepDt * 2.8;
        if (p.afterimages[i].alpha <= 0) p.afterimages.splice(i, 1);
      }
    }

    for (const pr of this.projectiles) {
      pr.x += pr.vx * stepDt;
      pr.y += pr.vy * stepDt;
      pr.age += stepDt;
    }

    for (const lb of this.lavaBalls) {
      lb.x += lb.vx * stepDt;
      lb.y += lb.vy * stepDt;
    }

    for (const m of this.meteors) {
      m.timer = Math.max(0, m.timer - stepDt);
    }

    for (const pu of this.powerups) {
      pu.age += stepDt;
    }

    if (this.felhound) {
      this.felhound.x += this.felhound.vx * stepDt;
      this.felhound.y += this.felhound.vy * stepDt;
      this.felhound.stridePhase += stepDt * (Math.hypot(this.felhound.vx, this.felhound.vy) / 26);
      this.felhound.biteTimer = Math.max(0, this.felhound.biteTimer - stepDt);
      this.felhound.decayTimer = Math.max(0, this.felhound.decayTimer - stepDt);
      this.felhound.chompTimer = Math.max(0, this.felhound.chompTimer - stepDt);
    }

    if (this.ball) {
      if (this.ball.holderId) {
        const holder = this.players.find((pl) => pl.id === this.ball!.holderId && pl.alive);
        if (holder) {
          this.ball.x = holder.x + Math.cos(holder.aimAngle) * 20;
          this.ball.y = holder.y + Math.sin(holder.aimAngle) * 20;
        }
      } else {
        this.ball.x += this.ball.vx * stepDt;
        this.ball.y += this.ball.vy * stepDt;
      }
    }
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number, radius: number): void {
    const maxParticles = this.players.length > 4 ? 170 : 240;
    const budget = maxParticles - this.particles.length;
    if (budget <= 0) return;
    const n = Math.min(count, budget);
    for (let i = 0; i < n; i++) {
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
      maxPlayers: this.maxPlayers,
      phase: this.phase,
      roundNumber: this.roundNumber,
      targetKills: this.targetKills,
      modifiersEnabled: this.modifiersEnabled,
      powerupsEnabled: this.powerupsEnabled,
      skillsEnabled: this.skillsEnabled,
      enabledSkills: { ...this.enabledSkills },
      underdogMode: this.underdogMode,
      rebalance1v1: this.rebalance1v1,
      activeModifiers: [...this.activeModifiers],
      activeChaosMutator: this.activeChaosMutator,
      escalationDraft: this.escalationDraft
        ? {
            ...this.escalationDraft,
            pendingIds: [...this.escalationDraft.pendingIds],
            offers: Object.fromEntries(
              Object.entries(this.escalationDraft.offers).map(([k, v]) => [k, [...v]])
            ),
            picks: { ...this.escalationDraft.picks },
            timer: Math.round(this.escalationDraft.timer * 10) / 10,
            revealTimer: Math.round(this.escalationDraft.revealTimer * 10) / 10,
          }
        : null,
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
      roundSummary:
        this.phase === 'SHOP' || this.phase === 'MATCH_OVER' ? this.roundSummary : null,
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
        wins: p.wins,
        roundKills: p.roundKills,
        gold: p.gold,
        upgrades: { ...p.upgrades },
        sacrifices: { ...p.sacrifices },
        escalationCards: { ...p.escalationCards },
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
        chillTimer: Math.round(p.chillTimer * 100) / 100,
        secondWindUsed: p.secondWindUsed,
        inBush: p.inBush,
        bushRevealTimer: Math.round(p.bushRevealTimer * 100) / 100,
        invulnTimer: Math.round(p.invulnTimer * 100) / 100,
        hitFlashTimer: Math.round(p.hitFlashTimer * 100) / 100,
        castRecoilTimer: Math.round(p.castRecoilTimer * 100) / 100,
        inLava: p.inLava,
        shopReady: p.shopReady,
        sizeBuff: p.sizeBuff,
        sizeBuffTimer: Math.round(p.sizeBuffTimer * 10) / 10,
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
        isBoomerang: pr.isBoomerang,
        hasGravity: (pr.gravityRadius ?? 0) > 0,
        hasFrost: (pr.frostSlow ?? 0) > 0,
        hasRicochet: (pr.ricochetsLeft ?? 0) > 0,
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
      powerups: this.powerups.map((pu) => ({
        ...pu,
        x: Math.round(pu.x * 10) / 10,
        y: Math.round(pu.y * 10) / 10,
        age: Math.round(pu.age * 10) / 10,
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
            focusTime: Math.round(this.felhound.focusTime * 100) / 100,
            decayTimer: Math.round(this.felhound.decayTimer * 100) / 100,
            angerLevel: Math.round(this.felhound.angerLevel * 100) / 100,
            confusedTimer: Math.round(this.felhound.confusedTimer * 100) / 100,
            rootedSlowTimer: Math.round(this.felhound.rootedSlowTimer * 100) / 100,
            biteTimer: Math.round(this.felhound.biteTimer * 100) / 100,
            biteAngle: Math.round(this.felhound.biteAngle * 1000) / 1000,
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
      killFeed: this.killFeed.slice(0, 4),
      soundCues,
    };
  }

  public applySnapshot(snap: NetworkSnapshot): SoundCue[] {
    const phaseChanged = this.phase !== snap.phase || this.roundNumber !== snap.roundNumber;
    this.remoteSinceSnapSec = 0;
    this.tick = snap.tick;
    this.gameMode = snap.gameMode ?? 'warlock';
    this.maxPlayers = snap.maxPlayers ?? 4;
    this.phase = snap.phase;
    this.roundNumber = snap.roundNumber;
    this.targetKills = snap.targetKills;
    this.modifiersEnabled = snap.modifiersEnabled ?? false;
    this.powerupsEnabled = Boolean(snap.powerupsEnabled);
    this.skillsEnabled = snap.skillsEnabled ?? false;
    this.enabledSkills = {
      ...createDefaultEnabledSkills(),
      ...(snap.enabledSkills ?? {}),
    };
    this.underdogMode = Boolean(snap.underdogMode);
    this.rebalance1v1 = Boolean(snap.rebalance1v1);
    this.activeModifiers = snap.activeModifiers ? [...snap.activeModifiers] : [];
    this.activeChaosMutator = snap.activeChaosMutator ?? null;
    this.escalationDraft = snap.escalationDraft ?? null;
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
    if (snap.roundSummary !== null || snap.phase === 'SHOP' || snap.phase === 'MATCH_OVER') {
      this.roundSummary = snap.roundSummary;
    }
    this.matchWinnerId = snap.matchWinnerId;
    this.killFeed = snap.killFeed;

    const existingById = new Map(this.players.map((p) => [p.id, p]));
    this.players = snap.players.map((sp) => {
      const prev = existingById.get(sp.id);
      const afterimages = prev ? prev.afterimages : [];
      if (sp.dashTimer > 0 && this.tick % 2 === 0) {
        afterimages.push({ x: sp.x, y: sp.y, alpha: 0.5 });
      }
      // Smooth minor dead-reckoning drift; hard-snap teleports (Blink/respawn) & round changes
      let x = sp.x;
      let y = sp.y;
      if (!phaseChanged && prev && prev.alive && sp.alive) {
        const dx = sp.x - prev.x;
        const dy = sp.y - prev.y;
        const err = Math.hypot(dx, dy);
        if (sp.id === this.lastRemoteLocalId) {
          diagnostics.recordInterpCorrection(err);
        }
        if (err > 0.35 && err < 85) {
          x = prev.x + dx * 0.55;
          y = prev.y + dy * 0.55;
        }
      }
      const sizeBuff = sp.sizeBuff ?? 'none';
      return {
        ...sp,
        x,
        y,
        wins: sp.wins ?? 0,
        sacrifices: normalizeSacrifices(sp.sacrifices),
        escalationCards: { ...(sp.escalationCards ?? {}) },
        chillTimer: sp.chillTimer ?? 0,
        chillSlowMult: (sp.chillTimer ?? 0) > 0 ? 0.65 : 1,
        secondWindUsed: Boolean(sp.secondWindUsed),
        radius: getPlayerRadiusForBuff(sizeBuff),
        sizeBuff,
        sizeBuffTimer: sp.sizeBuffTimer ?? 0,
        roundBountyGold: 0,
        dashDirX: Math.cos(sp.aimAngle),
        dashDirY: Math.sin(sp.aimAngle),
        doubleCastTimer: 0,
        lavaExposure: sp.inLava ? 0.5 : 0,
        lastDamagedBy: null,
        lastDamagedTimer: 0,
        deathTime: -1,
        avatarUrl: this.avatarMap.get(sp.id) ?? prev?.avatarUrl,
        afterimages: afterimages.filter((a) => a.alpha > 0.05),
      };
    });

    const prevProjById = new Map(this.projectiles.map((p) => [p.id, p]));
    this.projectiles = snap.projectiles.map((spr) => {
      const prev = prevProjById.get(spr.id);
      let x = spr.x;
      let y = spr.y;
      if (!phaseChanged && prev) {
        const dx = spr.x - prev.x;
        const dy = spr.y - prev.y;
        if (dx * dx + dy * dy < 55 * 55) {
          x = prev.x + dx * 0.65;
          y = prev.y + dy * 0.65;
        }
      }
      const trail = prev
        ? [...prev.trail, { x, y, r: spr.radius }]
        : [{ x, y, r: spr.radius }];
      if (trail.length > (spr.supercharged ? 12 : 8)) trail.shift();
      return {
        ...spr,
        x,
        y,
        age: spr.age ?? 0,
        maxAge:
          spr.maxAge ??
          (spr.kind === 'root_orb'
            ? ROOT_ORB_MAX_AGE
            : spr.kind === 'swap_bolt'
              ? SWAP_BOLT_MAX_AGE
              : FIREBALL_MAX_AGE),
        isBoomerang: spr.isBoomerang ? true : undefined,
        gravityRadius: spr.hasGravity ? 105 : undefined,
        frostSlow: spr.hasFrost ? 0.3 : undefined,
        ricochetsLeft: spr.hasRicochet ? 1 : undefined,
        trail,
      };
    });

    this.meteors = (snap.meteors ?? []).map((m) => ({ ...m }));
    this.lavaPatches = (snap.lavaPatches ?? []).map((lp) => ({ ...lp }));
    this.lavaBalls = (snap.lavaBalls ?? []).map((lb) => ({ ...lb }));
    this.rootZones = (snap.rootZones ?? []).map((rz) => ({ ...rz }));
    this.bushes = (snap.bushes ?? []).map((b) => ({ ...b }));
    this.powerups = (snap.powerups ?? []).map((pu) => ({ ...pu }));

    if (snap.felhound) {
      let fx = snap.felhound.x;
      let fy = snap.felhound.y;
      if (!phaseChanged && this.felhound) {
        const dx = snap.felhound.x - this.felhound.x;
        const dy = snap.felhound.y - this.felhound.y;
        if (dx * dx + dy * dy < 95 * 95) {
          fx = this.felhound.x + dx * 0.58;
          fy = this.felhound.y + dy * 0.58;
        }
      }
      this.felhound = { ...snap.felhound, x: fx, y: fy };
    } else {
      this.felhound = null;
    }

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
