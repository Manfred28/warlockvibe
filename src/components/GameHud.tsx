import React from 'react';
import {
  ArrowLeftRight,
  CircleDot,
  EyeOff,
  Flame,
  Orbit,
  Pause,
  Shield,
  Snowflake,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import {
  getSkillDef,
  hasBountyForViewer,
  isEscalationMode,
  isPlayerUnderdog,
  MODIFIER_META,
} from '../game/constants';
import { getChaosMutatorDef, getEscalationCardDef } from '../game/escalation';
import {
  ChaosMutatorId,
  EscalationCardId,
  GameMode,
  GamePhase,
  KillFeedItem,
  PlayerState,
  RoundModifier,
  SkillKey,
} from '../game/types';
import { SacrificeBadges } from './SacrificeControls';
import { PlayerUpgradesStrip } from './UpgradeIcons';

export interface HudState {
  gameMode: GameMode;
  phase: GamePhase;
  roundNumber: number;
  targetKills: number;
  activeModifiers: RoundModifier[];
  activeChaosMutator: ChaosMutatorId | null;
  mayhemTriggered: boolean;
  isTiebreakerRound: boolean;
  powerupsEnabled: boolean;
  skillsEnabled: boolean;
  underdogMode: boolean;
  rebalance1v1: boolean;
  arenaPercent: number;
  felhoundSpeed: number;
  felhoundBaseSpeed: number;
  ballHolderId: string | null;
  ballHolderName: string | null;
  bannerText: string;
  bannerSubtext: string;
  players: PlayerState[];
  localPlayerId: string;
  killFeed: KillFeedItem[];
}

const SKILL_ICON: Record<SkillKey, React.ReactNode> = {
  stealth: <EyeOff className="w-4 h-4" />,
  ice_block: <Snowflake className="w-4 h-4" />,
  root_orb: <CircleDot className="w-4 h-4" />,
  blink: <Zap className="w-4 h-4" />,
  detonate: <Flame className="w-4 h-4" />,
  swap: <ArrowLeftRight className="w-4 h-4" />,
  meteor: <Orbit className="w-4 h-4" />,
};

interface GameHudProps {
  hud: HudState;
  muted: boolean;
  onToggleMute: () => void;
  onOpenPause: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onOpenPause,
}) => {
  const local = hud.players.find((p) => p.id === hud.localPlayerId);
  const isFelhound = hud.phase === 'FELHOUND';
  const isStandaloneFelhound = hud.gameMode === 'felhound';
  const isLms = hud.gameMode === 'lms';
  const isEscalation = isEscalationMode(hud.gameMode);
  const chaosDef = getChaosMutatorDef(hud.activeChaosMutator);
  const isLargeRoster = hud.players.length > 4;
  const hasFelhoundMod = !isFelhound && hud.activeModifiers.includes('felhound_arena');
  const passMode = isFelhound || hasFelhoundMod;
  const localHoldsBall = passMode && hud.ballHolderId === hud.localPlayerId;
  const underdogActive = hud.underdogMode && !hud.isTiebreakerRound && !isFelhound && !isEscalation;
  const localIsUnderdog = local ? isPlayerUnderdog(local, hud.players, underdogActive) : false;

  const sortedPlayers = [...hud.players].sort((a, b) => {
    if (isStandaloneFelhound) {
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      return 0;
    }
    if (isFelhound) {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
    }
    if (isLms || isEscalation) {
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.kills - a.kills;
    }
    return b.kills - a.kills;
  });

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 select-none">
      {/* Top Row: Compact Scoreboard (left), Arena/Felhound Status (center), Controls (right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-left Scoreboard */}
        <div
          className={`bg-[#110d14]/88 border border-[#352724] rounded-md min-w-[248px] max-w-[292px] ${
            isLargeRoster ? 'px-3 py-2' : 'px-3.5 py-2.5'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-[#9e9186] pb-1.5 mb-1.5 border-b border-[#291f1e]">
            <span>
              {isEscalation
                ? `1v1 Escalation · R${hud.roundNumber}`
                : isStandaloneFelhound
                  ? `Round ${hud.roundNumber}`
                  : isFelhound
                    ? 'Hungry Hungry Felhound'
                    : hud.isTiebreakerRound
                      ? 'Sudden Death Tiebreaker'
                      : isLms
                        ? `LMS · Round ${hud.roundNumber}`
                        : `Round ${hud.roundNumber}`}
            </span>
            <span className="font-mono-num">
              {isEscalation
                ? `First to ${hud.targetKills}`
                : isStandaloneFelhound || isLms
                  ? `Goal ${hud.targetKills} Wins`
                  : isFelhound
                    ? 'Survivors'
                    : hud.isTiebreakerRound
                      ? 'Finalists'
                      : `Goal ${hud.targetKills}`}
            </span>
          </div>
          <div className={isLargeRoster ? 'space-y-1' : 'space-y-1.5'}>
            {sortedPlayers.map((p) => {
              const isMe = p.id === hud.localPlayerId;
              const holdsBall = passMode && hud.ballHolderId === p.id;
              const isBounty = hasBountyForViewer(p, local ?? null, hud.players, underdogActive);
              const hasAnyUpgrade =
                !isFelhound && !isEscalation && Object.values(p.upgrades).some((lvl) => lvl > 0);
              const escCards = isEscalation
                ? (Object.entries(p.escalationCards ?? {}).filter(
                    ([, count]) => (count ?? 0) > 0
                  ) as Array<[EscalationCardId, number]>)
                : [];
              const escSkillDef = isEscalation && p.skill ? getSkillDef(p.skill) : null;
              return (
                <div
                  key={p.id}
                  className={`flex flex-col ${isLargeRoster ? 'gap-0.5' : 'gap-1'} ${
                    !p.alive ? 'opacity-45' : ''
                  }`}
                >
                  <div
                    className={`flex items-center justify-between gap-2 ${
                      isLargeRoster ? 'text-[11px]' : 'text-xs'
                    } ${!p.alive ? 'line-through' : ''}`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span
                        className={`truncate max-w-[104px] ${
                          isMe ? 'font-bold text-amber-200' : 'font-medium text-[#ebe2d8]'
                        }`}
                      >
                        {p.name}
                      </span>
                      <SacrificeBadges sacrifices={p.sacrifices} compact />
                      {isBounty && (
                        <span
                          title="Underdog Bounty Target (+1g bonus on kill)"
                          className="font-mono-num text-[10px] font-bold text-yellow-300 shrink-0"
                        >
                          +1g
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-mono-num shrink-0">
                      {isFelhound ? (
                        <>
                          <span className={holdsBall ? 'text-amber-300 font-bold' : 'text-[#9e9186]'}>
                            {!p.alive ? 'OUT' : holdsBall ? 'BALL' : 'ALIVE'}
                          </span>
                          {isStandaloneFelhound && (
                            <span className="font-bold text-[#f5efe6] w-5 text-right">{p.kills}</span>
                          )}
                        </>
                      ) : isEscalation ? (
                        <>
                          {holdsBall && p.alive && (
                            <span className="text-amber-300 font-bold text-[10px]">BALL</span>
                          )}
                          <span className="font-bold text-[#f5efe6] w-7 text-right">
                            {p.wins}W
                          </span>
                        </>
                      ) : isLms ? (
                        <>
                          {holdsBall && p.alive && (
                            <span className="text-amber-300 font-bold text-[10px]">BALL</span>
                          )}
                          <span className="text-amber-300">{p.gold}g</span>
                          <span className="text-[#9e9186] text-[10px]">{p.kills}k</span>
                          <span className="font-bold text-[#f5efe6] w-7 text-right">
                            {p.wins}W
                          </span>
                        </>
                      ) : (
                        <>
                          {holdsBall && p.alive && (
                            <span className="text-amber-300 font-bold text-[10px]">BALL</span>
                          )}
                          <span className="text-amber-300">{p.gold}g</span>
                          <span className="font-bold text-[#f5efe6] w-7 text-right">{p.kills}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {hasAnyUpgrade && (
                    <div className="pl-4">
                      <PlayerUpgradesStrip upgrades={p.upgrades} compact />
                    </div>
                  )}
                  {isEscalation && (escCards.length > 0 || escSkillDef) && (
                    <div className="pl-4 flex flex-wrap items-center gap-1">
                      {escSkillDef && (
                        <span
                          className="text-[9px] font-bold px-1 py-0.5 rounded border"
                          style={{
                            borderColor: `${escSkillDef.accent}66`,
                            color: escSkillDef.accent,
                            backgroundColor: `${escSkillDef.accent}18`,
                          }}
                        >
                          Q:{escSkillDef.shortLabel}
                        </span>
                      )}
                      {escCards.map(([cid, cnt]) => {
                        const def = getEscalationCardDef(cid);
                        return (
                          <span
                            key={cid}
                            className="text-[9px] font-semibold px-1 py-0.5 rounded bg-white/5 border border-white/10 text-[#dfd4c8]"
                          >
                            {def.shortLabel}
                            {cnt > 1 ? `×${cnt}` : ''}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Top-center Arena Status */}
        <div className="bg-[#110d14]/88 border border-[#352724] rounded-md px-4 py-2 text-center">
          {isFelhound ? (
            <div className="flex items-center gap-3 text-xs">
              <span className="font-display font-bold text-purple-300 tracking-wide">
                Hungry Hungry Felhound
              </span>
              <span className="text-[#786b63]">·</span>
              <span className="font-mono-num text-[#d6cabe]">
                Hound <strong className="text-rose-300">{hud.felhoundSpeed}</strong>{' '}
                <span className="text-[#9e9186]">(Base {hud.felhoundBaseSpeed})</span>
              </span>
              <span className="text-[#786b63]">·</span>
              <span className="text-amber-300 font-medium">
                {hud.ballHolderName ? `Ball: ${hud.ballHolderName}` : 'Ball in flight'}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs">
              <span className="text-[#b8aca0]">Safe Basalt</span>
              <span
                className={`font-mono-num font-bold ${
                  hud.arenaPercent < 35 ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                {hud.arenaPercent}%
              </span>
              {hud.activeModifiers.length > 0 && (
                <>
                  <span className="text-[#786b63]">·</span>
                  {hud.mayhemTriggered && (
                    <span
                      className="font-mono-num font-bold tracking-wide"
                      style={{ color: MODIFIER_META.mayhem.color }}
                    >
                      MAYHEM:
                    </span>
                  )}
                  {hud.activeModifiers.map((mod, idx) => (
                    <React.Fragment key={mod}>
                      {idx > 0 && <span className="text-[#786b63]">+</span>}
                      <span
                        className="font-mono-num font-bold tracking-wide"
                        style={{ color: MODIFIER_META[mod].color }}
                      >
                        {MODIFIER_META[mod].shortLabel}
                      </span>
                    </React.Fragment>
                  ))}
                </>
              )}
              {chaosDef && (
                <>
                  <span className="text-[#786b63]">·</span>
                  <span
                    title={chaosDef.description}
                    className="font-mono-num font-bold tracking-wide"
                    style={{ color: chaosDef.color }}
                  >
                    CHAOS: {chaosDef.shortLabel}
                  </span>
                </>
              )}
              {hud.powerupsEnabled && !isEscalation && (
                <>
                  <span className="text-[#786b63]">·</span>
                  <span className="font-mono-num font-bold text-teal-300 tracking-wide">
                    POWERUPS
                  </span>
                </>
              )}
              {hud.rebalance1v1 && (
                <>
                  <span className="text-[#786b63]">·</span>
                  <span className="font-mono-num font-bold text-sky-300 tracking-wide">1V1</span>
                </>
              )}
              {localIsUnderdog && (
                <>
                  <span className="text-[#786b63]">·</span>
                  <span
                    title="You are 2+ kills behind the leader. Marked targets grant +1g bonus."
                    className="font-mono-num font-bold text-yellow-300 tracking-wide"
                  >
                    UNDERDOG (+1g)
                  </span>
                </>
              )}
              {hasFelhoundMod && (
                <>
                  <span className="text-[#786b63]">·</span>
                  <span className="font-mono-num text-[#d6cabe]">
                    Hound <strong className="text-rose-300">{hud.felhoundSpeed}</strong>
                  </span>
                  <span className="text-amber-300 font-medium">
                    {hud.ballHolderName ? `Ball: ${hud.ballHolderName}` : 'Ball loose'}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Top-right Kill Feed & Utility Buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 bg-[#110d14]/90 border border-[#352724] hover:border-orange-500/60 rounded-md text-[#d6cabe] hover:text-amber-200 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenPause}
              aria-label="Pause game"
              className="p-2 bg-[#110d14]/90 border border-[#352724] hover:border-orange-500/60 rounded-md text-[#d6cabe] hover:text-amber-200 transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {hud.killFeed.length > 0 && (
            <div className="space-y-1 text-right max-w-[280px]">
              {hud.killFeed.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  className="text-[11px] bg-[#110d14]/82 px-2.5 py-1 rounded border border-[#2a2020] truncate"
                  style={{ color: item.color }}
                >
                  {item.text}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center Announcement Banner */}
      {hud.bannerText && (
        <div className="self-center text-center my-auto">
          <div className="font-display text-4xl sm:text-5xl font-extrabold tracking-wider text-amber-200 drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)]">
            {hud.bannerText}
          </div>
          {hud.bannerSubtext && (
            <div className="mt-1.5 text-sm font-medium text-[#e6dbd0] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {hud.bannerSubtext}
            </div>
          )}
        </div>
      )}

      {/* Bottom-center Ability Cooldown Bar & Player Vitals */}
      {local && (
        <div className="self-center flex flex-col items-center gap-2">
          {/* Status bar */}
          {isFelhound ? (
            <div className="flex items-center gap-3 bg-[#110d14]/90 border border-[#352724] rounded-md px-4 py-1.5 text-xs">
              {!local.alive ? (
                <span className="text-[#9e9186] font-medium">Spectating tiebreaker</span>
              ) : localHoldsBall ? (
                <span className="text-amber-300 font-bold">
                  YOU HOLD THE BALL · Kite the Felhound or pass with LMB!
                </span>
              ) : (
                <span className="text-[#d6cabe]">
                  Evade the ball carrier · Dodge incoming passes with Space Dash
                </span>
              )}
            </div>
          ) : hud.isTiebreakerRound && !local.alive ? (
            <div className="flex items-center gap-3 bg-[#110d14]/90 border border-[#352724] rounded-md px-4 py-1.5 text-xs">
              <span className="text-[#9e9186] font-medium">
                Spectating Sudden Death tiebreaker
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3 bg-[#110d14]/90 border border-[#352724] rounded-md px-3.5 py-1.5">
              <div className="w-36 h-2.5 bg-[#09070b] rounded-sm overflow-hidden border border-[#2a2120]">
                <div
                  className="h-full transition-transform duration-75 origin-left"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, local.hp / local.maxHp))})`,
                    backgroundColor: local.inLava
                      ? '#ef4444'
                      : local.hp > 45
                        ? '#22c55e'
                        : '#f59e0b',
                  }}
                />
              </div>
              <span className="font-mono-num text-xs font-bold text-[#f5efe6] w-16 text-right">
                {Math.max(0, Math.ceil(local.hp))}/{local.maxHp}
              </span>
              {local.livesRemaining > 0 && (
                <span className="text-xs font-mono-num text-amber-300">
                  +{local.livesRemaining} {local.livesRemaining === 1 ? 'Life' : 'Lives'}
                </span>
              )}
              {localHoldsBall && local.alive && (
                <span className="text-xs font-bold text-amber-300">BALL!</span>
              )}
              {local.inBush && local.bushRevealTimer <= 0 && local.alive && (
                <span className="text-xs font-bold text-emerald-400">HIDDEN</span>
              )}
              {local.inLava && local.alive && (
                <span className="text-xs font-bold text-red-400">LAVA!</span>
              )}
              {local.rootedTimer > 0 && local.alive && (
                <span className="text-xs font-bold text-emerald-400">ROOTED</span>
              )}
              {local.stealthTimer > 0 && local.alive && (
                <span className="text-xs font-bold text-purple-300">STEALTH</span>
              )}
              {local.chillTimer > 0 && local.alive && (
                <span className="text-xs font-bold text-cyan-300">CHILLED</span>
              )}
              {(local.escalationCards?.second_wind ?? 0) > 0 && !local.secondWindUsed && local.alive && (
                <span className="text-xs font-bold text-emerald-300">2ND WIND</span>
              )}
              {local.iceBlockTimer > 0 && local.alive && (
                <span className="text-xs font-bold text-cyan-300">ICE BLOCK</span>
              )}
              {local.sizeBuff !== 'none' && local.sizeBuffTimer > 0 && local.alive && (
                <span
                  className={`text-xs font-mono-num font-bold ${
                    local.sizeBuff === 'gigantism' ? 'text-orange-400' : 'text-sky-400'
                  }`}
                >
                  {local.sizeBuff === 'gigantism' ? 'GIANT' : 'DWARF'}{' '}
                  {Math.ceil(local.sizeBuffTimer)}s
                </span>
              )}
            </div>
          )}

          {/* Ability Cooldown Tiles */}
          <div className="flex items-center gap-2.5">
            <AbilityTile
              label={passMode ? 'Pass Ball' : 'Fireball'}
              hotkey="LMB"
              cd={local.fireballCd}
              maxCd={local.fireballMaxCd}
              disabled={passMode && !localHoldsBall}
              active={localHoldsBall && local.fireballCd <= 0.02}
              accent={passMode ? '#facc15' : '#f97316'}
              icon={<Flame className="w-4 h-4" />}
            />
            <AbilityTile
              label="Dash"
              hotkey="SPACE"
              cd={local.dashCd}
              maxCd={local.dashMaxCd}
              disabled={!isFelhound && (local.rootedTimer > 0 || local.iceBlockTimer > 0)}
              active={local.dashTimer > 0}
              accent="#fbbf24"
              icon={<Wind className="w-4 h-4" />}
            />
            {!isFelhound && (
              <AbilityTile
                label="Reflect"
                hotkey="RMB / E"
                cd={local.shieldCd}
                maxCd={local.shieldMaxCd}
                disabled={local.iceBlockTimer > 0}
                active={local.shieldTimer > 0}
                accent="#38bdf8"
                icon={<Shield className="w-4 h-4" />}
              />
            )}
            {!isFelhound && (hud.skillsEnabled || isEscalation) && local.skill && (() => {
              const sDef = getSkillDef(local.skill);
              if (!sDef) return null;
              const isSkillActive = local.stealthTimer > 0 || local.iceBlockTimer > 0;
              return (
                <AbilityTile
                  label={sDef.shortLabel}
                  hotkey="Q / R"
                  cd={local.skillCd}
                  maxCd={local.skillMaxCd}
                  active={isSkillActive}
                  accent={sDef.accent}
                  icon={SKILL_ICON[local.skill]}
                />
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

interface AbilityTileProps {
  label: string;
  hotkey: string;
  cd: number;
  maxCd: number;
  active?: boolean;
  disabled?: boolean;
  accent: string;
  icon: React.ReactNode;
}

const AbilityTile: React.FC<AbilityTileProps> = ({
  label,
  hotkey,
  cd,
  maxCd,
  active,
  disabled,
  accent,
  icon,
}) => {
  const ready = !disabled && cd <= 0.02;
  const cdFrac = maxCd > 0 ? Math.max(0, Math.min(1, cd / maxCd)) : 0;

  return (
    <div
      className={`relative w-24 h-14 bg-[#110d14]/92 border rounded-md overflow-hidden flex flex-col justify-between px-2.5 py-1.5 ${
        disabled ? 'opacity-50' : ''
      }`}
      style={{
        borderColor: active ? '#fde047' : ready ? accent : '#2e2423',
      }}
    >
      {!ready && !disabled && (
        <div
          className="absolute inset-0 bg-black/60 origin-bottom transition-transform duration-75"
          style={{ transform: `scaleY(${cdFrac})` }}
        />
      )}

      <div className="relative z-10 flex items-center justify-between text-[11px]">
        <span style={{ color: ready || active ? accent : '#80746c' }}>{icon}</span>
        <span className="font-mono-num text-[10px] text-[#9e9186]">{hotkey}</span>
      </div>

      <div className="relative z-10 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[#f5efe6]">{label}</span>
        <span className="font-mono-num text-[11px] font-bold text-amber-200">
          {disabled ? '—' : active ? 'ON' : ready ? 'RDY' : `${cd.toFixed(1)}s`}
        </span>
      </div>
    </div>
  );
};
