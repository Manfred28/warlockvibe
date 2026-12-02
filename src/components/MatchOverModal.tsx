import React from 'react';
import { ArrowLeft, Crown, Home, Play, RotateCcw, Sparkles } from 'lucide-react';
import { getSkillDef, isEscalationMode, isWarlockCombatMode } from '../game/constants';
import { getEscalationCardDef } from '../game/escalation';
import { EscalationCardId, GameMode, PlayerState, RoundSummary } from '../game/types';
import { SacrificeBadges } from './SacrificeControls';
import { PlayerUpgradesStrip } from './UpgradeIcons';

interface MatchOverModalProps {
  gameMode: GameMode;
  players: PlayerState[];
  winnerId: string | null;
  targetKills: number;
  summary: RoundSummary | null;
  isHostOrSolo: boolean;
  canReturnToLobby?: boolean;
  onPlayAgain: () => void;
  onReturnToLobby?: () => void;
  onReturnToTitle: () => void;
}

export const MatchOverModal: React.FC<MatchOverModalProps> = ({
  gameMode,
  players,
  winnerId,
  targetKills,
  summary,
  isHostOrSolo,
  canReturnToLobby = false,
  onPlayAgain,
  onReturnToLobby,
  onReturnToTitle,
}) => {
  const isFelhoundMode = gameMode === 'felhound';
  const isLmsMode = gameMode === 'lms';
  const isEscMode = isEscalationMode(gameMode);
  const sorted = [...players].sort((a, b) => {
    if (a.id === winnerId) return -1;
    if (b.id === winnerId) return 1;
    if ((isLmsMode || isEscMode) && b.wins !== a.wins) return b.wins - a.wins;
    return b.kills - a.kills;
  });
  const winner = players.find((p) => p.id === winnerId) ?? sorted[0];

  return (
    <div className="fixed inset-0 z-40 bg-[#0b080d]/92 flex items-center justify-center p-6 select-none overflow-y-auto">
      <div className="w-full max-w-[540px] bg-[#161119] border border-[#423028] rounded-lg p-7 text-center my-auto">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-300 mb-3">
          <Crown className="w-6 h-6" />
        </div>

        <h2 className="font-display text-3xl font-extrabold text-amber-200 tracking-wide">
          {winner?.name ?? 'Champion'} Wins
        </h2>
        <p className="mt-1.5 text-sm text-[#b8aca0]">
          {summary?.reason ??
            (isEscMode
              ? `First to ${targetKills} rounds in 1v1 Escalation`
              : isFelhoundMode
                ? `First to ${targetKills} rounds in Hungry Hungry Felhound`
                : isLmsMode
                  ? `First to ${targetKills} round wins in Last Man Standing`
                  : `First to ${targetKills} kills in the Caldera`)}
        </p>

        {/* Final Leaderboard */}
        <div className="mt-6 space-y-2 text-left max-h-[52vh] overflow-y-auto pr-1">
          {sorted.map((p, idx) => {
            const hasUpgrades =
              !isFelhoundMode && !isEscMode && Object.values(p.upgrades).some((lvl) => lvl > 0);
            const escCards = isEscMode
              ? (Object.entries(p.escalationCards ?? {}).filter(
                  ([, count]) => (count ?? 0) > 0
                ) as Array<[EscalationCardId, number]>)
              : [];
            const escSkill = isEscMode && p.skill ? getSkillDef(p.skill) : null;
            return (
              <div
                key={p.id}
                className={`px-4 py-2.5 rounded-md border flex flex-col gap-1.5 ${
                  idx === 0
                    ? 'bg-[#21181e] border-amber-500/40'
                    : 'bg-[#110d14] border-[#2c2120]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num text-xs text-[#9e9186] w-4 shrink-0">
                      #{idx + 1}
                    </span>
                    <span
                      className="w-3 h-3 rounded-[2px] shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="text-sm font-semibold text-[#f5efe6] truncate">
                      {p.name}
                    </span>
                    <SacrificeBadges sacrifices={p.sacrifices} compact />
                  </div>
                  <div className="font-mono-num text-xs flex items-center gap-3.5 shrink-0">
                    {!isFelhoundMode && !isEscMode && (
                      <span className="text-amber-300">{p.gold}g left</span>
                    )}
                    {isLmsMode && <span className="text-[#9e9186]">{p.kills}k</span>}
                    <span className="font-bold text-[#f5efe6] text-sm">
                      {isLmsMode || isEscMode
                        ? `${p.wins} ${p.wins === 1 ? 'Win' : 'Wins'}`
                        : isFelhoundMode
                          ? `${p.kills} ${p.kills === 1 ? 'Win' : 'Wins'}`
                          : `${p.kills} ${p.kills === 1 ? 'Kill' : 'Kills'}`}
                    </span>
                  </div>
                </div>
                {hasUpgrades && (
                  <div className="pl-7">
                    <PlayerUpgradesStrip upgrades={p.upgrades} compact />
                  </div>
                )}
                {isEscMode && (escCards.length > 0 || escSkill) && (
                  <div className="pl-7 flex flex-wrap items-center gap-1.5">
                    {escSkill && (
                      <span
                        className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          borderColor: `${escSkill.accent}66`,
                          color: escSkill.accent,
                          backgroundColor: `${escSkill.accent}1a`,
                        }}
                      >
                        Q: {escSkill.shortLabel}
                      </span>
                    )}
                    {escCards.map(([cid, count]) => {
                      const def = getEscalationCardDef(cid);
                      return (
                        <span
                          key={cid}
                          className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200"
                        >
                          {def.shortLabel}
                          {count > 1 ? ` ×${count}` : ''}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {isHostOrSolo && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="px-5 py-2.5 bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold rounded-md flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          )}
          {canReturnToLobby && onReturnToLobby && (
            <button
              type="button"
              onClick={onReturnToLobby}
              className="px-5 py-2.5 bg-[#221a20] hover:bg-[#2d2329] border border-orange-500/40 text-amber-100 text-sm font-semibold rounded-md flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Lobby</span>
            </button>
          )}
          <button
            type="button"
            onClick={onReturnToTitle}
            className="px-5 py-2.5 bg-[#221a20] hover:bg-[#2d2329] border border-[#3d2e2b] text-[#e6dbd0] text-sm font-semibold rounded-md flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>Title Screen</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface PauseModalProps {
  isSoloMode: boolean;
  gameMode: GameMode;
  onResume: () => void;
  onTriggerFelhoundTest: () => void;
  onReturnToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  isSoloMode,
  gameMode,
  onResume,
  onTriggerFelhoundTest,
  onReturnToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-40 bg-[#0b080d]/85 flex items-center justify-center p-6 select-none">
      <div className="w-full max-w-[400px] bg-[#161119] border border-[#3c2c26] rounded-lg p-6 text-center">
        <h2 className="font-display text-2xl font-bold text-[#f5efe6] tracking-wide">
          Arena Paused
        </h2>
        <p className="mt-1.5 text-xs text-[#a5988d] font-mono-num">
          {gameMode === 'felhound'
            ? 'WASD Move · LMB Pass Ball · Space Dash'
            : 'WASD Move · LMB Fireball · Space Dash · RMB/E Shield'}
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold rounded-md flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Resume Match</span>
          </button>

          {isSoloMode && isWarlockCombatMode(gameMode) && !isEscalationMode(gameMode) && (
            <button
              type="button"
              onClick={onTriggerFelhoundTest}
              className="w-full py-2.5 px-4 bg-[#22182b] hover:bg-[#2e203a] border border-purple-500/40 text-purple-200 text-sm font-semibold rounded-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Test Hungry Hungry Felhound</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full py-2.5 px-4 bg-[#1f171e] hover:bg-[#2a2028] border border-[#3a2b28] text-[#dfd4c8] text-sm font-semibold rounded-md flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Leave Match</span>
          </button>
        </div>
      </div>
    </div>
  );
};
