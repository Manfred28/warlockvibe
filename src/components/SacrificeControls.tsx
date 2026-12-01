import React from 'react';
import { RotateCcw } from 'lucide-react';
import {
  createDefaultSacrifices,
  formatSacrificeTooltip,
  getTotalSacrificeTiers,
  hasAnySacrifice,
  SACRIFICE_KEYS,
  SACRIFICE_META,
} from '../game/rules';
import { PlayerSacrifices, SacrificeKey, SacrificeTier } from '../game/types';

const TIERS: readonly SacrificeTier[] = [0, 1, 2, 3];
const ROMAN: readonly ['0', 'I', 'II', 'III'] = ['0', 'I', 'II', 'III'];

interface SacrificeSelectorProps {
  sacrifices: PlayerSacrifices;
  onChange: (next: PlayerSacrifices) => void;
  compact?: boolean;
}

export const SacrificeSelector: React.FC<SacrificeSelectorProps> = ({
  sacrifices,
  onChange,
  compact = false,
}) => {
  const totalTiers = getTotalSacrificeTiers(sacrifices);

  const setTier = (key: SacrificeKey, tier: SacrificeTier) => {
    onChange({
      ...sacrifices,
      [key]: tier,
    });
  };

  return (
    <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-[#e6dbd0] whitespace-nowrap">
            Personal Sacrifices
          </span>
          <span className="text-[10px] text-[#8f8278] truncate">
            Self-imposed · Visible on scoreboard
          </span>
        </div>
        {totalTiers > 0 && (
          <button
            type="button"
            onClick={() => onChange(createDefaultSacrifices())}
            className="text-[10px] font-medium text-[#a5988d] hover:text-amber-200 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        {SACRIFICE_KEYS.map((key) => {
          const def = SACRIFICE_META[key];
          const current = sacrifices[key] ?? 0;
          return (
            <div
              key={key}
              className={`flex items-center justify-between gap-2 ${
                compact ? 'text-[11px]' : 'text-xs'
              }`}
              title={def.tierSummaries[current]}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="font-mono-num text-[10px] font-bold"
                    style={{ color: current > 0 ? def.color : '#786d65' }}
                  >
                    {def.shortCode}
                  </span>
                  <span className="font-medium text-[#d6cabe] truncate">
                    {def.name.replace('Sacrifice of ', '')}
                  </span>
                  <span
                    className="font-mono-num text-[10px] truncate"
                    style={{ color: current > 0 ? def.color : '#6f645d' }}
                  >
                    · {def.tierLabels[current]}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {TIERS.map((tier) => {
                  const selected = current === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      title={def.tierSummaries[tier]}
                      onClick={() => setTier(key, tier)}
                      className={`w-6 py-0.5 text-[10px] font-mono-num font-bold rounded border transition-colors cursor-pointer ${
                        selected
                          ? tier === 0
                            ? 'bg-[#221a1e] border-[#4b3b36] text-[#e6dbd0]'
                            : 'bg-[#22171b] text-white'
                          : 'bg-[#120d15] border-[#261d1c] text-[#6d625b] hover:text-[#c7bbb0]'
                      }`}
                      style={
                        selected && tier > 0
                          ? { borderColor: `${def.color}bb`, color: def.color }
                          : undefined
                      }
                    >
                      {ROMAN[tier]}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface SacrificeBadgesProps {
  sacrifices?: Partial<PlayerSacrifices> | null;
  compact?: boolean;
}

/**
 * Unboxed inline monospace indicators for active self-imposed Sacrifices (zero-pill discipline).
 * Example: "W2 · S1 · H3" with full penalty breakdown on hover tooltip.
 */
export const SacrificeBadges: React.FC<SacrificeBadgesProps> = ({ sacrifices, compact = false }) => {
  if (!hasAnySacrifice(sacrifices)) return null;

  const activeItems = SACRIFICE_KEYS.filter((k) => (sacrifices?.[k] ?? 0) > 0);
  const tooltip = formatSacrificeTooltip(sacrifices);

  return (
    <span
      title={`Self-Imposed Sacrifices: ${tooltip}`}
      className={`inline-flex items-center gap-1 font-mono-num font-bold whitespace-nowrap shrink-0 ${
        compact ? 'text-[10px]' : 'text-[11px]'
      }`}
    >
      {activeItems.map((key, idx) => {
        const def = SACRIFICE_META[key];
        const tier = sacrifices?.[key] ?? 0;
        return (
          <React.Fragment key={key}>
            {idx > 0 && <span className="text-[#5d514b]">·</span>}
            <span style={{ color: def.color }}>
              {def.shortCode}
              {tier}
            </span>
          </React.Fragment>
        );
      })}
    </span>
  );
};
