import type {
  BushSegment,
  ChaosMutatorId,
  EscalationCardId,
  EscalationDraftState,
  FelhoundEntity,
  GameMode,
  GamePhase,
  KillFeedItem,
  LavaBallEntity,
  LavaPatch,
  MeteorStrike,
  NetworkSnapshot,
  PlayerCountOption,
  PlayerSacrifices,
  PowerupKind,
  PowerupPickup,
  RootZone,
  RoundModifier,
  RoundSummary,
  SizeBuffKind,
  SkillKey,
  SoundCue,
  UpgradeLevels,
} from './types';
import { clampSacrificeTier } from './rules';

const PHASES: readonly GamePhase[] = [
  'TITLE',
  'LOBBY',
  'SKILL_SELECT',
  'ESCALATION_DRAFT',
  'PLAYING',
  'FELHOUND',
  'SHOP',
  'MATCH_OVER',
];

const BUSH_STATES: readonly BushSegment['state'][] = [
  'intact',
  'burning',
  'regrowing',
  'destroyed',
];

const POWERUP_KINDS: readonly PowerupKind[] = ['heal', 'gigantism', 'dwarfism'];
const SIZE_BUFFS: readonly SizeBuffKind[] = ['none', 'gigantism', 'dwarfism'];
const SKILL_KEYS: readonly SkillKey[] = [
  'stealth',
  'ice_block',
  'root_orb',
  'blink',
  'detonate',
  'swap',
  'meteor',
];
const FELHOUND_BITE_STATES: readonly FelhoundEntity['biteState'][] = [
  'chase',
  'windup',
  'lunge',
  'recover',
];

type UpgradeTuple = [number, number, number, number, number, number];
type SacrificeTuple = [number, number, number];

type PlayerMetaTuple = [
  string, // 0: id
  string, // 1: name
  string, // 2: color
  string, // 3: accentColor
  number, // 4: isBot (0|1)
  number, // 5: slotIndex
  number, // 6: maxHp
  number, // 7: maxLives
  number, // 8: fireballMaxCd
  number, // 9: dashMaxCd
  number, // 10: shieldMaxCd
  number, // 11: shieldMaxDuration
  SkillKey | null, // 12: skill
  number, // 13: skillLocked (0|1)
  number, // 14: skillMaxCd
  UpgradeTuple, // 15: upgrades
  SacrificeTuple?, // 16: sacrifices [wealth, strength, health]
  Partial<Record<EscalationCardId, number>>?, // 17: escalationCards
];

interface PackedMeta {
  gm: GameMode;
  mp: PlayerCountOption;
  tk: number;
  me: number;
  pe?: number;
  se: number;
  es?: number;
  ud: number;
  r1v1?: number;
  am: RoundModifier[];
  cm?: ChaosMutatorId | null;
  amr: number;
  bt: string;
  bs: string;
  kf: KillFeedItem[];
  pm: PlayerMetaTuple[];
}

export interface PackedSnapshot {
  v: 2;
  t: number; // tick
  ph: number; // phase index
  r: number; // roundNumber
  ar: number; // arenaRadius
  rt: number; // roundTimer
  fe?: number; // felhoundElapsed
  st?: number; // shopTimer
  ct?: number; // countdownTimer
  sk?: number; // skillSelectTimer
  fl?: number; // flags: mayhem(1), tiebreaker(2)
  w?: string; // matchWinnerId
  rs?: RoundSummary; // roundSummary
  ed?: EscalationDraftState; // escalationDraft
  sc?: SoundCue[]; // soundCues
  m?: PackedMeta; // keyframe/changed metadata
  p: number[][]; // compact player tuples
  pr?: Array<Array<number | string>>; // projectiles
  mt?: Array<Array<number | string | null>>; // meteors
  lp?: number[][]; // lavaPatches
  lb?: number[][]; // lavaBalls
  rz?: Array<Array<number | string>>; // rootZones
  bu?: Array<Array<number | string | null>>; // bushes
  pu?: number[][]; // powerups
  fh?: Array<number | string | null>; // felhound
  bl?: Array<number | string | null>; // ball
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function encodeUpgrades(u: UpgradeLevels): UpgradeTuple {
  return [
    u.fireballSize,
    u.fireballSpeed,
    u.fireballCooldown,
    u.extraLife,
    u.dashCooldown,
    u.shieldCooldown,
  ];
}

function decodeUpgrades(t: UpgradeTuple): UpgradeLevels {
  return {
    fireballSize: t[0] ?? 0,
    fireballSpeed: t[1] ?? 0,
    fireballCooldown: t[2] ?? 0,
    extraLife: t[3] ?? 0,
    dashCooldown: t[4] ?? 0,
    shieldCooldown: t[5] ?? 0,
  };
}

function encodeSacrifices(s?: PlayerSacrifices): SacrificeTuple {
  return [s?.wealth ?? 0, s?.strength ?? 0, s?.health ?? 0];
}

function decodeSacrifices(t?: SacrificeTuple): PlayerSacrifices {
  return {
    wealth: clampSacrificeTier(t?.[0]),
    strength: clampSacrificeTier(t?.[1]),
    health: clampSacrificeTier(t?.[2]),
  };
}

function encodePlayerRef(id: string | null, idToIdx: Map<string, number>): number | string | null {
  if (id === null) return null;
  const idx = idToIdx.get(id);
  return idx !== undefined ? idx : id;
}

function decodePlayerRef(ref: number | string | null, pm: PlayerMetaTuple[]): string | null {
  if (ref === null || ref === undefined) return null;
  if (typeof ref === 'number') return pm[ref]?.[0] ?? null;
  return ref;
}

export class SnapshotPacker {
  private lastMetaJson = '';
  private snapsSinceMeta = 0;
  private forceNextMeta = true;

  public reset(): void {
    this.lastMetaJson = '';
    this.snapsSinceMeta = 0;
    this.forceNextMeta = true;
  }

  public forceKeyframe(): void {
    this.forceNextMeta = true;
  }

  public pack(snap: NetworkSnapshot): PackedSnapshot {
    const idToIdx = new Map<string, number>();
    const colorByIdx: string[] = [];
    const pm: PlayerMetaTuple[] = snap.players.map((pl, idx) => {
      idToIdx.set(pl.id, idx);
      colorByIdx.push(pl.color);
      return [
        pl.id,
        pl.name,
        pl.color,
        pl.accentColor,
        pl.isBot ? 1 : 0,
        pl.slotIndex,
        pl.maxHp,
        pl.maxLives,
        r2(pl.fireballMaxCd),
        r2(pl.dashMaxCd),
        r2(pl.shieldMaxCd),
        r2(pl.shieldMaxDuration),
        pl.skill,
        pl.skillLocked ? 1 : 0,
        r2(pl.skillMaxCd),
        encodeUpgrades(pl.upgrades),
        encodeSacrifices(pl.sacrifices),
        pl.escalationCards && Object.keys(pl.escalationCards).length > 0 ? pl.escalationCards : undefined,
      ];
    });

    let esMask = 0;
    for (let i = 0; i < SKILL_KEYS.length; i++) {
      const sk = SKILL_KEYS[i];
      if (snap.enabledSkills?.[sk] ?? true) {
        esMask |= 1 << i;
      }
    }

    const meta: PackedMeta = {
      gm: snap.gameMode,
      mp: snap.maxPlayers,
      tk: snap.targetKills,
      me: snap.modifiersEnabled ? 1 : 0,
      pe: snap.powerupsEnabled ? 1 : 0,
      se: snap.skillsEnabled ? 1 : 0,
      es: esMask,
      ud: snap.underdogMode ? 1 : 0,
      r1v1: snap.rebalance1v1 ? 1 : 0,
      am: snap.activeModifiers,
      cm: snap.activeChaosMutator ?? null,
      amr: snap.arenaMaxRadius,
      bt: snap.bannerText,
      bs: snap.bannerSubtext,
      kf: snap.killFeed,
      pm,
    };

    const metaJson = JSON.stringify(meta);
    const shouldIncludeMeta =
      this.forceNextMeta ||
      metaJson !== this.lastMetaJson ||
      this.snapsSinceMeta >= 45 ||
      snap.phase === 'SHOP' ||
      snap.phase === 'SKILL_SELECT' ||
      snap.phase === 'ESCALATION_DRAFT' ||
      snap.phase === 'MATCH_OVER';

    if (shouldIncludeMeta) {
      this.lastMetaJson = metaJson;
      this.snapsSinceMeta = 0;
      this.forceNextMeta = false;
    } else {
      this.snapsSinceMeta++;
    }

    const players: number[][] = snap.players.map((pl, idx) => {
      const sizeBuffIdx = Math.max(0, SIZE_BUFFS.indexOf(pl.sizeBuff ?? 'none'));
      const flags =
        (pl.alive ? 1 : 0) |
        (pl.inBush ? 2 : 0) |
        (pl.inLava ? 4 : 0) |
        (pl.shopReady ? 8 : 0) |
        ((sizeBuffIdx & 3) << 4) |
        (pl.secondWindUsed ? 64 : 0);

      const row: number[] = [
        idx,
        r1(pl.x),
        r1(pl.y),
        Math.round(pl.vx),
        Math.round(pl.vy),
        r2(pl.aimAngle),
        r1(pl.hp),
        flags,
        pl.livesRemaining,
        pl.kills,
        pl.wins,
        pl.roundKills,
        pl.gold,
        r2(pl.fireballCd),
        r2(pl.dashCd),
        r2(pl.dashTimer),
        r2(pl.dashInvulnTimer),
        r2(pl.shieldCd),
        r2(pl.shieldTimer),
        r2(pl.skillCd),
        r2(pl.stealthTimer),
        r2(pl.iceBlockTimer),
        r2(pl.rootedTimer),
        r2(pl.bushRevealTimer),
        r2(pl.invulnTimer),
        r2(pl.hitFlashTimer),
        r2(pl.castRecoilTimer),
        r1(pl.sizeBuffTimer ?? 0),
        r2(pl.chillTimer ?? 0),
      ];
      // Trim trailing zeros past gold (index 12) for huge savings during normal movement
      while (row.length > 13 && row[row.length - 1] === 0) {
        row.pop();
      }
      return row;
    });

    const phaseIdx = Math.max(0, PHASES.indexOf(snap.phase));
    const fl = (snap.mayhemTriggered ? 1 : 0) | (snap.isTiebreakerRound ? 2 : 0);

    const out: PackedSnapshot = {
      v: 2,
      t: snap.tick,
      ph: phaseIdx,
      r: snap.roundNumber,
      ar: r1(snap.arenaRadius),
      rt: r2(snap.roundTimer),
      p: players,
    };

    if (shouldIncludeMeta) out.m = meta;
    if (snap.felhoundElapsed > 0) out.fe = r2(snap.felhoundElapsed);
    if (snap.shopTimer > 0) out.st = r1(snap.shopTimer);
    if (snap.countdownTimer > 0) out.ct = r2(snap.countdownTimer);
    if (snap.phase === 'SKILL_SELECT') out.sk = r1(snap.skillSelectTimer);
    if (fl !== 0) out.fl = fl;
    if (snap.matchWinnerId) out.w = snap.matchWinnerId;
    if (snap.roundSummary) out.rs = snap.roundSummary;
    if (snap.escalationDraft) out.ed = snap.escalationDraft;
    if (snap.soundCues.length > 0) out.sc = snap.soundCues;

    if (snap.projectiles.length > 0) {
      out.pr = snap.projectiles.map((pr) => {
        const ownerIdx = idToIdx.get(pr.ownerId);
        const ownerRef: number | string = ownerIdx !== undefined ? ownerIdx : pr.ownerId;
        const colorRef: number | string =
          ownerIdx !== undefined && colorByIdx[ownerIdx] === pr.color ? 0 : pr.color;
        const pFlags =
          (pr.supercharged ? 1 : 0) |
          (pr.hasSplash ? 2 : 0) |
          (pr.hasHoming ? 4 : 0) |
          (pr.lavaBoosted ? 8 : 0) |
          ((pr.reflectedCount & 0xff) << 4) |
          (pr.isBoomerang ? 1 << 12 : 0) |
          (pr.hasGravity ? 1 << 13 : 0) |
          (pr.hasFrost ? 1 << 14 : 0) |
          (pr.hasRicochet ? 1 << 15 : 0);
        const kindCode = pr.kind === 'swap_bolt' ? 2 : pr.kind === 'root_orb' ? 1 : 0;
        return [
          pr.id,
          ownerRef,
          kindCode,
          colorRef,
          r1(pr.x),
          r1(pr.y),
          Math.round(pr.vx),
          Math.round(pr.vy),
          r1(pr.radius),
          r1(pr.baseRadius),
          Math.round(pr.speed),
          r2(pr.age),
          r2(pr.maxAge),
          pFlags,
        ];
      });
    }

    if (snap.meteors.length > 0) {
      out.mt = snap.meteors.map((m) => [
        m.id,
        r1(m.x),
        r1(m.y),
        r1(m.radius),
        r2(m.timer),
        r2(m.maxTimer),
        encodePlayerRef(m.ownerId ?? null, idToIdx),
        m.isSkillMeteor ? 1 : 0,
      ]);
    }

    if (snap.lavaPatches.length > 0) {
      out.lp = snap.lavaPatches.map((lp) => [
        lp.id,
        r1(lp.x),
        r1(lp.y),
        r1(lp.radius),
        r1(lp.life),
        r1(lp.maxLife),
      ]);
    }

    if (snap.lavaBalls.length > 0) {
      out.lb = snap.lavaBalls.map((lb) => [
        lb.id,
        r1(lb.x),
        r1(lb.y),
        Math.round(lb.vx),
        Math.round(lb.vy),
        r1(lb.radius),
        r2(lb.age),
        r2(lb.maxAge),
      ]);
    }

    if (snap.rootZones.length > 0) {
      out.rz = snap.rootZones.map((rz) => {
        const ownerIdx = idToIdx.get(rz.ownerId);
        const ownerRef: number | string = ownerIdx !== undefined ? ownerIdx : rz.ownerId;
        const colorRef: number | string =
          ownerIdx !== undefined && colorByIdx[ownerIdx] === rz.color ? 0 : rz.color;
        return [
          rz.id,
          ownerRef,
          colorRef,
          r1(rz.x),
          r1(rz.y),
          r1(rz.radius),
          r1(rz.life),
          r1(rz.maxLife),
        ];
      });
    }

    if (snap.bushes.length > 0) {
      out.bu = snap.bushes.map((b) => [
        b.id,
        r1(b.x),
        r1(b.y),
        r1(b.width),
        r1(b.height),
        Math.max(0, BUSH_STATES.indexOf(b.state)),
        r1(b.stateTimer),
        r1(b.maxTimer),
        encodePlayerRef(b.burnedBy, idToIdx),
      ]);
    }

    if (snap.powerups && snap.powerups.length > 0) {
      out.pu = snap.powerups.map((pu) => [
        pu.id,
        Math.max(0, POWERUP_KINDS.indexOf(pu.kind)),
        r1(pu.x),
        r1(pu.y),
        r1(pu.radius),
        r1(pu.age),
        r1(pu.maxAge),
      ]);
    }

    if (snap.felhound) {
      const f = snap.felhound;
      out.fh = [
        r1(f.x),
        r1(f.y),
        Math.round(f.vx),
        Math.round(f.vy),
        r2(f.angle),
        r1(f.radius),
        Math.round(f.speed),
        Math.round(f.baseSpeed),
        Math.round(f.maxSpeed),
        encodePlayerRef(f.targetPlayerId, idToIdx),
        r2(f.chompTimer),
        r2(f.stridePhase),
        r2(f.angerLevel),
        r2(f.confusedTimer),
        r2(f.rootedSlowTimer),
        r2(f.iceRamCd),
        r2(f.focusTime),
        r2(f.decayTimer),
        Math.max(0, FELHOUND_BITE_STATES.indexOf(f.biteState ?? 'chase')),
        r2(f.biteTimer ?? 0),
        r2(f.biteAngle ?? f.angle),
      ];
    }

    if (snap.ball) {
      const b = snap.ball;
      out.bl = [
        encodePlayerRef(b.holderId, idToIdx),
        encodePlayerRef(b.lastThrowerId, idToIdx),
        r2(b.throwGraceTimer),
        r1(b.x),
        r1(b.y),
        Math.round(b.vx),
        Math.round(b.vy),
        r1(b.radius),
        Math.round(b.speed),
      ];
    }

    return out;
  }
}

export class SnapshotUnpacker {
  private lastMeta: PackedMeta | null = null;

  public reset(): void {
    this.lastMeta = null;
  }

  public unpack(raw: unknown): NetworkSnapshot | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    // Backwards-compatible passthrough if an unpacked snapshot ever arrives
    if (typeof obj.tick === 'number' && Array.isArray(obj.players)) {
      return raw as NetworkSnapshot;
    }
    if (obj.v !== 2) return null;

    const pk = raw as PackedSnapshot;
    if (pk.m) {
      this.lastMeta = pk.m;
    }
    const meta = this.lastMeta;
    if (!meta) return null;

    const pm = meta.pm;
    const players: NetworkSnapshot['players'] = pk.p.map((row) => {
      const m = pm[row[0]] ?? pm[0];
      const flags = row[7] ?? 0;
      return {
        id: m[0],
        name: m[1],
        color: m[2],
        accentColor: m[3],
        isBot: m[4] === 1,
        slotIndex: m[5],
        x: row[1],
        y: row[2],
        vx: row[3],
        vy: row[4],
        aimAngle: row[5],
        hp: row[6],
        maxHp: m[6],
        alive: (flags & 1) !== 0,
        livesRemaining: row[8],
        maxLives: m[7],
        kills: row[9],
        wins: row[10],
        roundKills: row[11],
        gold: row[12],
        upgrades: decodeUpgrades(m[15]),
        sacrifices: decodeSacrifices(m[16]),
        escalationCards: m[17] ? { ...m[17] } : {},
        fireballCd: row[13] ?? 0,
        fireballMaxCd: m[8],
        dashCd: row[14] ?? 0,
        dashMaxCd: m[9],
        dashTimer: row[15] ?? 0,
        dashInvulnTimer: row[16] ?? 0,
        shieldCd: row[17] ?? 0,
        shieldMaxCd: m[10],
        shieldTimer: row[18] ?? 0,
        shieldMaxDuration: m[11],
        skill: m[12],
        skillLocked: m[13] === 1,
        skillCd: row[19] ?? 0,
        skillMaxCd: m[14],
        stealthTimer: row[20] ?? 0,
        iceBlockTimer: row[21] ?? 0,
        rootedTimer: row[22] ?? 0,
        chillTimer: row[28] ?? 0,
        secondWindUsed: (flags & 64) !== 0,
        inBush: (flags & 2) !== 0,
        bushRevealTimer: row[23] ?? 0,
        invulnTimer: row[24] ?? 0,
        hitFlashTimer: row[25] ?? 0,
        castRecoilTimer: row[26] ?? 0,
        inLava: (flags & 4) !== 0,
        shopReady: (flags & 8) !== 0,
        sizeBuff: SIZE_BUFFS[(flags >> 4) & 3] ?? 'none',
        sizeBuffTimer: row[27] ?? 0,
      };
    });

    const projectiles: NetworkSnapshot['projectiles'] = pk.pr
      ? pk.pr.map((row) => {
          const ownerRef = row[1];
          const ownerMeta = typeof ownerRef === 'number' ? pm[ownerRef] : undefined;
          const ownerId = ownerMeta ? ownerMeta[0] : String(ownerRef);
          const color = row[3] === 0 && ownerMeta ? ownerMeta[2] : String(row[3] || '#f97316');
          const pFlags = Number(row[13]) || 0;
          return {
            id: Number(row[0]),
            ownerId,
            kind: row[2] === 2 ? 'swap_bolt' : row[2] === 1 ? 'root_orb' : 'fireball',
            color,
            x: Number(row[4]),
            y: Number(row[5]),
            vx: Number(row[6]),
            vy: Number(row[7]),
            radius: Number(row[8]),
            baseRadius: Number(row[9]),
            speed: Number(row[10]),
            age: Number(row[11]),
            maxAge: Number(row[12]),
            reflectedCount: (pFlags >> 4) & 0xff,
            supercharged: (pFlags & 1) !== 0,
            hasSplash: (pFlags & 2) !== 0,
            hasHoming: (pFlags & 4) !== 0,
            lavaBoosted: (pFlags & 8) !== 0,
            isBoomerang: (pFlags & (1 << 12)) !== 0,
            hasGravity: (pFlags & (1 << 13)) !== 0,
            hasFrost: (pFlags & (1 << 14)) !== 0,
            hasRicochet: (pFlags & (1 << 15)) !== 0,
          };
        })
      : [];

    const meteors: MeteorStrike[] = pk.mt
      ? pk.mt.map((row) => ({
          id: Number(row[0]),
          x: Number(row[1]),
          y: Number(row[2]),
          radius: Number(row[3]),
          timer: Number(row[4]),
          maxTimer: Number(row[5]),
          ownerId: decodePlayerRef(row[6] ?? null, pm),
          isSkillMeteor: row[7] === 1,
        }))
      : [];

    const lavaPatches: LavaPatch[] = pk.lp
      ? pk.lp.map((row) => ({
          id: row[0],
          x: row[1],
          y: row[2],
          radius: row[3],
          life: row[4],
          maxLife: row[5],
        }))
      : [];

    const lavaBalls: LavaBallEntity[] = pk.lb
      ? pk.lb.map((row) => ({
          id: row[0],
          x: row[1],
          y: row[2],
          vx: row[3],
          vy: row[4],
          radius: row[5],
          age: row[6],
          maxAge: row[7],
        }))
      : [];

    const rootZones: RootZone[] = pk.rz
      ? pk.rz.map((row) => {
          const ownerRef = row[1];
          const ownerMeta = typeof ownerRef === 'number' ? pm[ownerRef] : undefined;
          const ownerId = ownerMeta ? ownerMeta[0] : String(ownerRef);
          const color = row[2] === 0 && ownerMeta ? ownerMeta[2] : String(row[2] || '#22c55e');
          return {
            id: Number(row[0]),
            ownerId,
            color,
            x: Number(row[3]),
            y: Number(row[4]),
            radius: Number(row[5]),
            life: Number(row[6]),
            maxLife: Number(row[7]),
          };
        })
      : [];

    const bushes: BushSegment[] = pk.bu
      ? pk.bu.map((row) => ({
          id: Number(row[0]),
          x: Number(row[1]),
          y: Number(row[2]),
          width: Number(row[3]),
          height: Number(row[4]),
          state: BUSH_STATES[Number(row[5])] ?? 'intact',
          stateTimer: Number(row[6]),
          maxTimer: Number(row[7]),
          burnedBy: decodePlayerRef(row[8], pm),
        }))
      : [];

    const powerups: PowerupPickup[] = pk.pu
      ? pk.pu.map((row) => ({
          id: Number(row[0]),
          kind: POWERUP_KINDS[Number(row[1])] ?? 'heal',
          x: Number(row[2]),
          y: Number(row[3]),
          radius: Number(row[4]),
          age: Number(row[5]),
          maxAge: Number(row[6]),
        }))
      : [];

    let felhound: FelhoundEntity | null = null;
    if (pk.fh) {
      const f = pk.fh;
      felhound = {
        x: Number(f[0]),
        y: Number(f[1]),
        vx: Number(f[2]),
        vy: Number(f[3]),
        angle: Number(f[4]),
        radius: Number(f[5]),
        speed: Number(f[6]),
        baseSpeed: Number(f[7]),
        maxSpeed: Number(f[8]),
        targetPlayerId: decodePlayerRef(f[9], pm),
        chompTimer: Number(f[10]),
        stridePhase: Number(f[11]),
        angerLevel: Number(f[12]),
        confusedTimer: Number(f[13]),
        rootedSlowTimer: Number(f[14]),
        iceRamCd: Number(f[15]),
        focusTime: Number(f[16]),
        decayTimer: Number(f[17]),
        biteState: FELHOUND_BITE_STATES[Number(f[18] ?? 0)] ?? 'chase',
        biteTimer: Number(f[19] ?? 0),
        biteAngle: Number(f[20] ?? f[4] ?? 0),
      };
    }

    let ball: NetworkSnapshot['ball'] = null;
    if (pk.bl) {
      const b = pk.bl;
      ball = {
        holderId: decodePlayerRef(b[0], pm),
        lastThrowerId: decodePlayerRef(b[1], pm),
        throwGraceTimer: Number(b[2]),
        x: Number(b[3]),
        y: Number(b[4]),
        vx: Number(b[5]),
        vy: Number(b[6]),
        radius: Number(b[7]),
        speed: Number(b[8]),
      };
    }

    const esMask = typeof meta.es === 'number' ? meta.es : 0x7f;
    const enabledSkills: Record<SkillKey, boolean> = {
      stealth: (esMask & 1) !== 0,
      ice_block: (esMask & 2) !== 0,
      root_orb: (esMask & 4) !== 0,
      blink: (esMask & 8) !== 0,
      detonate: (esMask & 16) !== 0,
      swap: (esMask & 32) !== 0,
      meteor: (esMask & 64) !== 0,
    };

    const fl = pk.fl ?? 0;
    return {
      tick: pk.t,
      gameMode: meta.gm,
      maxPlayers: meta.mp,
      phase: PHASES[pk.ph] ?? 'PLAYING',
      roundNumber: pk.r,
      targetKills: meta.tk,
      modifiersEnabled: meta.me === 1,
      powerupsEnabled: meta.pe === 1,
      skillsEnabled: meta.se === 1,
      enabledSkills,
      underdogMode: meta.ud === 1,
      rebalance1v1: meta.r1v1 === 1,
      activeModifiers: meta.am,
      activeChaosMutator: meta.cm ?? null,
      escalationDraft: pk.ed ?? null,
      mayhemTriggered: (fl & 1) !== 0,
      isTiebreakerRound: (fl & 2) !== 0,
      skillSelectTimer: pk.sk ?? 0,
      arenaRadius: pk.ar,
      arenaMaxRadius: meta.amr,
      roundTimer: pk.rt,
      felhoundElapsed: pk.fe ?? 0,
      shopTimer: pk.st ?? 0,
      countdownTimer: pk.ct ?? 0,
      bannerText: meta.bt,
      bannerSubtext: meta.bs,
      roundSummary: pk.rs ?? null,
      matchWinnerId: pk.w ?? null,
      players,
      projectiles,
      meteors,
      lavaPatches,
      lavaBalls,
      rootZones,
      bushes,
      powerups,
      felhound,
      ball,
      killFeed: meta.kf,
      soundCues: pk.sc ?? [],
    };
  }
}
