import React from 'react';
import { ArrowLeft, ArrowRight, Check, Coins } from 'lucide-react';
import {
  canPlayerAffordAnyUpgrade,
  EXTRA_LIVES_BY_LEVEL,
  getUpgradePrice,
  UPGRADE_DEFS,
} from '../game/constants';
import {
  getEffectiveDashCd,
  getEffectiveFireballCd,
  getEffectiveFireballRadius,
  getEffectiveFireballSpeed,
  getEffectiveMaxHp,
  getEffectiveShieldCd,
  getEffectiveShieldDuration,
} from '../game/rules';
import { GameMode, PlayerState, RoundSummary, UpgradeKey, UpgradeLevels } from '../game/types';
import { SacrificeBadges } from './SacrificeControls';
import { PlayerUpgradesStrip, UpgradeIconBadge } from './UpgradeIcons';

interface ShopOverlayProps {
  gameMode: GameMode;
  roundSummary: RoundSummary | null;
  shopTimer: number;
  players: PlayerState[];
  localPlayerId: string;
  targetKills: number;
  rebalance1v1: boolean;
  canReturnToLobby: boolean;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onToggleReady: () => void;
  onReturnToLobby?: () => void;
}

function formatEffectiveUpgradeLabel(
  key: UpgradeKey,
  level: number,
  player: PlayerState,
  rebalance1v1: boolean
): string {
  const simUpgrades: UpgradeLevels = { ...player.upgrades, [key]: level };
  switch (key) {
    case 'fireballSize': {
      const r = getEffectiveFireballRadius(simUpgrades, player.sacrifices, 'none');
      return level >= 3 ? `${r}px + Splash` : `${r}px radius`;
    }
    case 'fireballSpeed': {
      const spd = getEffectiveFireballSpeed(simUpgrades, player.sacrifices);
      return level >= 3 ? `${spd} + Homing` : `${spd} px/s`;
    }
    case 'fireballCooldown': {
      const cd = getEffectiveFireballCd(simUpgrades, player.sacrifices, rebalance1v1, false);
      return level >= 3 ? `${cd.toFixed(2)}s · 2x Cast` : `${cd.toFixed(2)}s CD`;
    }
    case 'dashCooldown': {
      const cd = getEffectiveDashCd(simUpgrades, player.sacrifices, rebalance1v1, false);
      return level >= 3 ? `${cd.toFixed(2)}s · Phase` : `${cd.toFixed(2)}s CD`;
    }
    case 'shieldCooldown': {
      const cd = getEffectiveShieldCd(simUpgrades, player.sacrifices, rebalance1v1, false);
      const dur = getEffectiveShieldDuration(simUpgrades, rebalance1v1);
      return level >= 3
        ? `${cd.toFixed(2)}s / ${dur.toFixed(2)}s + Amp`
        : `${cd.toFixed(2)}s CD / ${dur.toFixed(2)}s`;
    }
    case 'extraLife': {
      const hp = getEffectiveMaxHp(simUpgrades, player.sacrifices);
      const lives = EXTRA_LIVES_BY_LEVEL[level] ?? 0;
      return lives > 0 ? `${hp} HP + ${lives} ${lives === 1 ? 'Life' : 'Lives'}` : `${hp} HP`;
    }
  }
}

export const ShopOverlay: React.FC<ShopOverlayProps> = ({
  gameMode,
  roundSummary,
  shopTimer,
  players,
  localPlayerId,
  targetKills,
  rebalance1v1,
  canReturnToLobby,
  onBuyUpgrade,
  onToggleReady,
  onReturnToLobby,
}) => {
  const local = players.find((p) => p.id === localPlayerId);
  if (!local) return null;

  const goldInfo = roundSummary?.goldAwarded[local.id];
  const humanPlayers = players.filter((p) => !p.isBot);
  const doneHumans = humanPlayers.filter(
    (p) => p.shopReady || !canPlayerAffordAnyUpgrade(p)
  ).length;
  const localSpentAll = !canPlayerAffordAnyUpgrade(local);

  return (
    <div className="fixed inset-0 z-30 bg-[#0c090e]/92 flex items-center justify-center p-5 select-none overflow-y-auto">
      <div className="w-full max-w-[920px] bg-[#161119] border border-[#3c2c26] rounded-lg p-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#2c2120]">
          <div>
            <div className="text-xs text-amber-300 font-medium">
              {roundSummary?.reason ?? 'Round Complete'}
            </div>
            <h2 className="font-display text-2xl font-bold text-[#f5efe6] mt-0.5 tracking-wide">
              Arcane Forge
            </h2>
            <p className="text-xs text-[#9e9186] mt-0.5">
              Next round starts automatically once all players spend their gold or click Ready.
            </p>
          </div>

          <div className="flex items-center gap-6">
            <div className="text-right">
              <div className="text-xs text-[#9e9186]">Your Gold</div>
              <div className="flex items-center justify-end gap-1.5 font-mono-num text-xl font-bold text-amber-300">
                <Coins className="w-4 h-4 text-amber-400" />
                <span>{local.gold}g</span>
              </div>
              {goldInfo && (
                <div className="text-[11px] font-mono-num text-[#a89b90]">
                  +{goldInfo.base}g round
                  {goldInfo.kills > 0 ? ` · +${goldInfo.kills}g kills` : ''}
                  {goldInfo.bonus > 0 ? (
                    <span className="text-yellow-300"> · +{goldInfo.bonus}g bounty</span>
                  ) : null}
                  {rebalance1v1 ? <span className="text-sky-300"> · 1v1</span> : null}
                </div>
              )}
            </div>

            <div className="text-right border-l border-[#2c2120] pl-5">
              <div className="text-xs text-[#9e9186]">Next Round</div>
              <div className="font-mono-num text-xl font-bold text-[#f5efe6]">
                {Math.max(0, Math.ceil(shopTimer))}s
              </div>
              <div className="text-[11px] text-[#a89b90]">
                {doneHumans}/{humanPlayers.length} Done
              </div>
            </div>
          </div>
        </div>

        {/* 6 Upgrades Grid (3 levels each, 1g / 3g / 5g) */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {UPGRADE_DEFS.map((upg) => {
            const level = local.upgrades[upg.key];
            const price = getUpgradePrice(upg.key, level);
            const isMax = level >= 3 || price === null;
            const canAfford = !isMax && local.gold >= price;

            return (
              <div
                key={upg.key}
                className="bg-[#110d14] border border-[#312523] rounded-md p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UpgradeIconBadge upgradeKey={upg.key} level={level} size="md" />
                      <h3 className="text-sm font-bold text-[#f5efe6] truncate">{upg.name}</h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" aria-label={`Level ${level} of 3`}>
                      {[1, 2, 3].map((pip) => (
                        <span
                          key={pip}
                          className={`w-3 h-1.5 rounded-[2px] ${
                            pip <= level ? 'bg-amber-400' : 'bg-[#2a2122]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <p className="mt-1.5 text-xs text-[#9e9186] leading-relaxed">
                    {upg.description}
                  </p>

                  <div className="mt-3 pt-2.5 border-t border-[#241c1d] text-[11px] font-mono-num flex items-center justify-between text-[#c8bbb0]">
                    <span>{formatEffectiveUpgradeLabel(upg.key, level, local, rebalance1v1)}</span>
                    {!isMax && (
                      <span className="text-amber-300 flex items-center gap-1">
                        <ArrowRight className="w-3 h-3" />
                        {formatEffectiveUpgradeLabel(upg.key, level + 1, local, rebalance1v1)}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onBuyUpgrade(upg.key)}
                  className={`mt-3.5 w-full py-2 px-3 rounded text-xs font-semibold font-mono-num transition-colors whitespace-nowrap ${
                    isMax
                      ? 'bg-[#1a151e] text-emerald-400/90 border border-emerald-500/25 cursor-default'
                      : canAfford
                        ? 'bg-orange-600 hover:bg-orange-500 text-white cursor-pointer'
                        : 'bg-[#1a141b] text-[#6d625c] border border-[#292021] cursor-not-allowed'
                  }`}
                >
                  {isMax ? 'MAXED (LV 3)' : `Upgrade Lv ${level + 1} · ${price}g`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Standings Strip + Ready Action */}
        <div className="mt-5 pt-4 border-t border-[#2c2120] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
            {[...players]
              .sort((a, b) =>
                gameMode === 'lms'
                  ? b.wins !== a.wins
                    ? b.wins - a.wins
                    : b.kills - a.kills
                  : b.kills - a.kills
              )
              .map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-1 bg-[#110d14] border border-[#2a2021] rounded px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-1.5 font-mono-num">
                    <span className="w-2.5 h-2.5 rounded-[2px] shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="text-[#e6dbd0] font-medium">{p.name}</span>
                    <SacrificeBadges sacrifices={p.sacrifices} compact />
                    {gameMode === 'lms' ? (
                      <>
                        <span className="text-amber-300 font-bold ml-1">
                          {p.wins}/{targetKills}W
                        </span>
                        <span className="text-[#9e9186] text-[10px]">({p.kills}k)</span>
                      </>
                    ) : (
                      <span className="text-amber-300 font-bold ml-1">
                        {p.kills}/{targetKills}
                      </span>
                    )}
                  </div>
                  <PlayerUpgradesStrip upgrades={p.upgrades} compact />
                </div>
              ))}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {canReturnToLobby && onReturnToLobby && (
              <button
                type="button"
                onClick={onReturnToLobby}
                className="px-4 py-2.5 rounded-md text-xs font-semibold bg-[#221a20] hover:bg-[#2d2329] border border-[#3d2e2b] text-[#e6dbd0] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Lobby</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleReady}
              className={`px-6 py-2.5 rounded-md text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                local.shopReady || localSpentAll
                  ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                  : 'bg-orange-600 hover:bg-orange-500 text-white'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>
                {localSpentAll
                  ? 'Gold Spent · Starting...'
                  : local.shopReady
                    ? 'Ready for Next Round'
                    : 'Ready Up'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
