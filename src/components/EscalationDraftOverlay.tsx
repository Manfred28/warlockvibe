import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Crosshair,
  EyeOff,
  Flame,
  Gauge,
  Heart,
  Layers,
  Magnet,
  Orbit,
  RotateCcw,
  Shield,
  ShieldPlus,
  Snowflake,
  Sparkles,
  Swords,
  Wind,
  Zap,
} from 'lucide-react';
import { getSkillDef } from '../game/constants';
import {
  ESCALATION_CATEGORY_META,
  getEscalationCardDef,
} from '../game/escalation';
import {
  EscalationCardId,
  EscalationDraftState,
  PlayerState,
} from '../game/types';

interface EscalationDraftOverlayProps {
  players: PlayerState[];
  localPlayerId: string;
  draft: EscalationDraftState;
  targetWins: number;
  roundNumber: number;
  isHost: boolean;
  onPickCard: (cardId: EscalationCardId) => void;
  onReturnToLobby?: () => void;
}

function renderCardIcon(id: EscalationCardId, className: string): React.ReactNode {
  switch (id) {
    case 'boomerang':
      return <RotateCcw className={className} />;
    case 'scattershot':
      return <Sparkles className={className} />;
    case 'twin_cast':
      return <Layers className={className} />;
    case 'ricochet':
      return <Orbit className={className} />;
    case 'gravity_well':
      return <Magnet className={className} />;
    case 'frostbite':
      return <Snowflake className={className} />;
    case 'cluster_split':
      return <Flame className={className} />;
    case 'swift_cast':
      return <Zap className={className} />;
    case 'nimble_stride':
      return <Wind className={className} />;
    case 'heavy_core':
      return <Swords className={className} />;
    case 'vampiric_flame':
      return <Heart className={className} />;
    case 'homing_hex':
      return <Crosshair className={className} />;
    case 'phase_dash':
      return <Wind className={className} />;
    case 'aegis_dash':
      return <ShieldPlus className={className} />;
    case 'mirror_aegis':
      return <Shield className={className} />;
    case 'second_wind':
      return <Heart className={className} />;
    case 'skill_detonate':
      return <Flame className={className} />;
    case 'skill_swap':
      return <ArrowLeftRight className={className} />;
    case 'skill_meteor':
      return <Orbit className={className} />;
    case 'skill_blink':
      return <Zap className={className} />;
    case 'skill_stealth':
      return <EyeOff className={className} />;
    case 'skill_ice_block':
      return <Snowflake className={className} />;
    case 'skill_root_orb':
      return <Gauge className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export const EscalationDraftOverlay: React.FC<EscalationDraftOverlayProps> = ({
  players,
  localPlayerId,
  draft,
  targetWins,
  roundNumber,
  isHost,
  onPickCard,
  onReturnToLobby,
}) => {
  const [lockedPreviewId, setLockedPreviewId] = useState<EscalationCardId | null>(null);

  const localPlayer = players.find((p) => p.id === localPlayerId) ?? players[0] ?? null;
  const isLocalDrafting =
    Boolean(localPlayer) &&
    draft.pendingIds.includes(localPlayerId) &&
    draft.revealTimer <= 0;
  const localOffer = localPlayer ? draft.offers[localPlayerId] ?? [] : [];
  const localPickedId = localPlayer ? draft.picks[localPlayerId] ?? null : null;

  useEffect(() => {
    setLockedPreviewId(null);
  }, [draft.roundType, roundNumber, draft.lastLoserId]);

  // Keyboard shortcuts [1], [2], [3] when actively drafting
  useEffect(() => {
    if (!isLocalDrafting || localOffer.length === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1' && localOffer[0]) {
        e.preventDefault();
        setLockedPreviewId(localOffer[0]);
        onPickCard(localOffer[0]);
      } else if (e.key === '2' && localOffer[1]) {
        e.preventDefault();
        setLockedPreviewId(localOffer[1]);
        onPickCard(localOffer[1]);
      } else if (e.key === '3' && localOffer[2]) {
        e.preventDefault();
        setLockedPreviewId(localOffer[2]);
        onPickCard(localOffer[2]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocalDrafting, localOffer, onPickCard]);

  const sortedDuelists = [...players].sort((a, b) => a.slotIndex - b.slotIndex);
  const drafterNames = draft.pendingIds
    .map((id) => players.find((p) => p.id === id)?.name ?? 'Duelist')
    .join(' & ');

  const isReveal = draft.revealTimer > 0;
  const pickedEntries = Object.entries(draft.picks) as Array<[string, EscalationCardId]>;

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto bg-[#07070c]/88 backdrop-blur-md p-4 md:p-6">
      {/* Subtle chromatic atmospheric gradient wash */}
      <div
        className="pointer-events-none fixed inset-0 opacity-70"
        style={{
          background:
            'radial-gradient(circle at 20% 25%, rgba(251, 146, 60, 0.14), transparent 45%), radial-gradient(circle at 80% 25%, rgba(192, 132, 252, 0.14), transparent 45%), radial-gradient(circle at 50% 85%, rgba(56, 189, 248, 0.10), transparent 50%)',
        }}
      />

      {/* Top Header + Score + Dual Build Strip */}
      <div className="relative z-10 mx-auto w-full max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#12121a]/90 px-4 py-3 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 via-amber-500 to-fuchsia-600 text-white shadow-lg shadow-orange-500/20">
              <Swords className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-400">
                  1v1 ESCALATION
                </span>
                <span className="text-xs text-slate-500">·</span>
                <span className="text-xs font-semibold text-slate-300">
                  {draft.roundType === 'opening'
                    ? 'Opening Draft'
                    : `Before Round ${roundNumber + 1}`}
                </span>
              </div>
              <h2 className="text-lg md:text-xl font-black tracking-tight text-white">
                {isReveal
                  ? 'Upgrades Locked — Entering Arena!'
                  : isLocalDrafting
                    ? 'Choose 1 of 3 Escalation Upgrades'
                    : `Waiting for ${drafterNames} to draft...`}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Duel Scoreboard */}
            {sortedDuelists.length >= 2 && (
              <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/45 px-3.5 py-2">
                <span className="text-xs font-bold truncate max-w-[92px]" style={{ color: sortedDuelists[0].color }}>
                  {sortedDuelists[0].name}
                </span>
                <span className="font-mono text-lg font-black tabular-nums text-white">
                  {sortedDuelists[0].wins}
                </span>
                <span className="text-xs font-bold text-slate-500">–</span>
                <span className="font-mono text-lg font-black tabular-nums text-white">
                  {sortedDuelists[1].wins}
                </span>
                <span className="text-xs font-bold truncate max-w-[92px]" style={{ color: sortedDuelists[1].color }}>
                  {sortedDuelists[1].name}
                </span>
                <span className="ml-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  FT{targetWins}
                </span>
              </div>
            )}

            {/* Draft Timer */}
            <div
              className={`min-w-[68px] rounded-xl border px-3 py-2 text-center font-mono text-sm font-black tabular-nums ${
                isReveal
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : draft.timer <= 5
                    ? 'border-rose-500/50 bg-rose-500/20 text-rose-300 animate-pulse'
                    : 'border-amber-400/35 bg-amber-500/10 text-amber-300'
              }`}
            >
              {isReveal ? `${Math.ceil(draft.revealTimer)}s` : `${Math.ceil(draft.timer)}s`}
            </div>

            {isHost && onReturnToLobby && (
              <button
                onClick={onReturnToLobby}
                className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                Lobby
              </button>
            )}
          </div>
        </div>

        {/* Dual-Build Strip */}
        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {sortedDuelists.map((duelist) => {
            const cardEntries = Object.entries(duelist.escalationCards ?? {}).filter(
              ([, count]) => (count ?? 0) > 0
            ) as Array<[EscalationCardId, number]>;
            const skillDef = duelist.skill ? getSkillDef(duelist.skill) : null;
            const isPickingNow = draft.pendingIds.includes(duelist.id) && !isReveal;
            const justPicked = draft.picks[duelist.id];

            return (
              <div
                key={duelist.id}
                className={`rounded-xl border px-3.5 py-2.5 transition ${
                  isPickingNow
                    ? 'border-amber-400/50 bg-[#171522]/90 shadow-lg shadow-amber-500/10'
                    : 'border-white/10 bg-[#101018]/85'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: duelist.color }}
                    />
                    <span className="text-xs font-bold text-white truncate">
                      {duelist.name}
                      {duelist.id === localPlayerId ? ' (You)' : ''}
                    </span>
                    {isPickingNow && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Drafting
                      </span>
                    )}
                    {justPicked && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        Picked {getEscalationCardDef(justPicked).shortLabel}
                      </span>
                    )}
                  </div>
                  {skillDef && (
                    <span
                      className="shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                      style={{
                        borderColor: `${skillDef.accent}66`,
                        color: skillDef.accent,
                        backgroundColor: `${skillDef.accent}1a`,
                      }}
                    >
                      Q: {skillDef.shortLabel}
                    </span>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5 min-h-[22px]">
                  {cardEntries.length === 0 ? (
                    <span className="text-[11px] text-slate-500">No passive upgrades yet</span>
                  ) : (
                    cardEntries.map(([cid, count]) => {
                      const def = getEscalationCardDef(cid);
                      return (
                        <span
                          key={cid}
                          className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-slate-200"
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: def.accent }}
                          />
                          {def.shortLabel}
                          {count > 1 && (
                            <span className="font-mono text-[10px] font-black text-amber-300">
                              ×{count}
                            </span>
                          )}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Card Draft Stage */}
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-5xl flex-col items-center py-5">
        {isLocalDrafting ? (
          <>
            <div className="mb-4 text-center">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-slate-400">
                {draft.roundType === 'opening'
                  ? 'Forge your starting power — Click a card or press [1] [2] [3]'
                  : 'Comeback Draft — Pick 1 upgrade to turn the duel around · [1] [2] [3]'}
              </p>
            </div>

            <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-3 md:gap-5">
              {localOffer.map((cardId, idx) => {
                const def = getEscalationCardDef(cardId);
                const cat = ESCALATION_CATEGORY_META[def.category];
                const isSkill = Boolean(def.skillKey);
                const currentStacks = localPlayer?.escalationCards?.[cardId] ?? 0;
                const nextTier = Math.min(def.maxStacks, currentStacks + 1);
                const tierEffect = def.tierBadges[Math.min(def.tierBadges.length - 1, currentStacks)];
                const equippedSkillDef = localPlayer?.skill ? getSkillDef(localPlayer.skill) : null;
                const isChosen = lockedPreviewId === cardId;

                return (
                  <button
                    key={cardId}
                    type="button"
                    onClick={() => {
                      setLockedPreviewId(cardId);
                      onPickCard(cardId);
                    }}
                    className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border text-left transition-all duration-150 focus:outline-none ${
                      isChosen
                        ? 'scale-[1.03] border-white bg-[#1a1829] shadow-2xl'
                        : 'border-white/15 bg-[#12121c]/95 hover:-translate-y-1.5 hover:border-white/40 hover:bg-[#181826]'
                    }`}
                    style={{
                      boxShadow: `0 18px 40px -16px ${cat.bgGlow}, inset 0 1px 0 rgba(255,255,255,0.08)`,
                    }}
                  >
                    {/* Top Chromatic Glow Bar */}
                    <div
                      className="h-2 w-full"
                      style={{
                        background: `linear-gradient(90deg, ${def.accent}, ${cat.color})`,
                      }}
                    />

                    {/* Subtle internal corner glow */}
                    <div
                      className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-25 blur-2xl transition-opacity duration-150 group-hover:opacity-45"
                      style={{ backgroundColor: def.accent }}
                    />

                    <div className="relative flex flex-1 flex-col p-5">
                      {/* Category + Keybind + Upgrade Counter */}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[10px] font-black uppercase tracking-[0.18em]"
                          style={{ color: cat.color }}
                        >
                          {cat.label}
                        </span>
                        <span className="flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-black/50 font-mono text-xs font-black text-slate-300 group-hover:border-white/40 group-hover:text-white">
                          {idx + 1}
                        </span>
                      </div>

                      {/* Upgrade Progress / Skill Replacement Badge */}
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        {isSkill ? (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider"
                            style={{
                              borderColor: `${def.accent}66`,
                              backgroundColor: `${def.accent}20`,
                              color: def.accent,
                            }}
                          >
                            {equippedSkillDef
                              ? `REPLACES ${equippedSkillDef.shortLabel.toUpperCase()} · Q`
                              : 'NEW SKILL · Q'}
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider"
                              style={{
                                borderColor: `${def.accent}66`,
                                backgroundColor: `${def.accent}1f`,
                                color: def.accent,
                              }}
                            >
                              UPGRADE {nextTier} OF {def.maxStacks}
                            </span>
                            <div className="flex items-center gap-1">
                              {Array.from({ length: def.maxStacks }).map((_, pipIdx) => {
                                const filled = pipIdx < currentStacks;
                                const target = pipIdx === currentStacks;
                                return (
                                  <span
                                    key={pipIdx}
                                    className={`h-2 w-2 rounded-full transition-all ${
                                      target ? 'scale-125 ring-2 ring-white/50' : ''
                                    }`}
                                    style={{
                                      backgroundColor:
                                        filled || target ? def.accent : 'rgba(255,255,255,0.16)',
                                      opacity: filled ? 0.55 : 1,
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Emblem + Card Name */}
                      <div className="mt-4 flex items-center gap-3.5">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border shadow-lg transition-transform duration-150 group-hover:scale-110"
                          style={{
                            borderColor: `${def.accent}66`,
                            backgroundColor: `${def.accent}22`,
                            color: def.accent,
                          }}
                        >
                          {renderCardIcon(cardId, 'h-6 w-6')}
                        </div>
                        <h3 className="text-xl font-black tracking-tight text-white leading-tight">
                          {def.name}
                        </h3>
                      </div>

                      {/* Tagline */}
                      <p className="mt-3.5 text-sm leading-relaxed text-slate-300">
                        {def.tagline}
                      </p>

                      {/* Exact Current-Tier Effect Callout */}
                      <div
                        className="mt-auto pt-4"
                      >
                        <div
                          className="rounded-xl border px-3 py-2.5 text-xs font-bold leading-snug"
                          style={{
                            borderColor: `${def.accent}44`,
                            backgroundColor: `${def.accent}14`,
                            color: '#f8fafc',
                          }}
                        >
                          {tierEffect}
                        </div>
                      </div>
                    </div>

                    {/* Footer Action Strip */}
                    <div className="border-t border-white/10 bg-black/35 px-5 py-3 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400 group-hover:text-white transition">
                        Draft Upgrade
                      </span>
                      <span
                        className="text-xs font-black uppercase tracking-wider transition-transform group-hover:translate-x-0.5"
                        style={{ color: def.accent }}
                      >
                        Select →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : isReveal ? (
          /* Celebratory Reveal State before Round Starts */
          <div className="w-full max-w-3xl rounded-2xl border border-emerald-400/35 bg-[#12141f]/95 p-6 text-center shadow-2xl">
            <div className="text-xs font-black uppercase tracking-[0.24em] text-emerald-400">
              Draft Complete · Starting Round {roundNumber + (draft.roundType === 'opening' ? 0 : 1)}
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {pickedEntries.map(([pid, cid]) => {
                const pl = players.find((p) => p.id === pid);
                const def = getEscalationCardDef(cid);
                const stacks = pl?.escalationCards?.[cid] ?? 1;
                return (
                  <div
                    key={pid}
                    className="flex items-center gap-3.5 rounded-xl border bg-black/45 p-4 text-left"
                    style={{ borderColor: `${def.accent}66` }}
                  >
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
                      style={{
                        borderColor: `${def.accent}77`,
                        backgroundColor: `${def.accent}24`,
                        color: def.accent,
                      }}
                    >
                      {renderCardIcon(cid, 'h-6 w-6')}
                    </div>
                    <div className="min-w-0">
                      <div
                        className="text-xs font-bold truncate"
                        style={{ color: pl?.color ?? '#fff' }}
                      >
                        {pl?.name ?? 'Duelist'}
                      </div>
                      <div className="text-base font-black text-white truncate">
                        {def.name}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-300">
                        {def.skillKey
                          ? 'Equipped on Q'
                          : `Upgrade ${stacks} of ${def.maxStacks}`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Spectator / Waiting State (Winner watching loser draft, or finished opening draft first) */
          <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#12121c]/95 p-7 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Sparkles className="h-7 w-7 animate-pulse" />
            </div>
            <h3 className="mt-4 text-xl font-black text-white">
              {localPickedId
                ? `You locked in ${getEscalationCardDef(localPickedId).name}`
                : `${drafterNames} is drafting an upgrade`}
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              {localPickedId
                ? 'Waiting for your opponent to lock in their opening upgrade...'
                : 'You won the round! Brace yourself while your opponent chooses 1 of 3 Escalation cards.'}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Controls Hint */}
      <div className="relative z-10 mx-auto w-full max-w-5xl text-center">
        <p className="text-[11px] font-medium text-slate-500">
          WASD Move · LMB Fire · Space Dash · RMB / E Reflect · Q Active Skill · Escalation cards stack up to their max tier and are removed once maxed.
        </p>
      </div>
    </div>
  );
};
