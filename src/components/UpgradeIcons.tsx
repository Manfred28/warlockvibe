import React from 'react';
import { Flame, Heart, Hourglass, Shield, Wind, Zap } from 'lucide-react';
import { UPGRADE_DEFS } from '../game/constants';
import { UpgradeKey, UpgradeLevels } from '../game/types';

export interface UpgradeVisualMeta {
  color: string;
  bg: string;
  border: string;
  maxBorder: string;
  renderIcon: (className: string) => React.ReactNode;
}

export const UPGRADE_VISUALS: Record<UpgradeKey, UpgradeVisualMeta> = {
  fireballSize: {
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.14)',
    border: 'rgba(251, 146, 60, 0.38)',
    maxBorder: 'rgba(251, 146, 60, 0.85)',
    renderIcon: (className) => <Flame className={className} />,
  },
  fireballSpeed: {
    color: '#facc15',
    bg: 'rgba(250, 204, 21, 0.14)',
    border: 'rgba(250, 204, 21, 0.38)',
    maxBorder: 'rgba(250, 204, 21, 0.85)',
    renderIcon: (className) => <Zap className={className} />,
  },
  fireballCooldown: {
    color: '#e879f9',
    bg: 'rgba(232, 121, 249, 0.14)',
    border: 'rgba(232, 121, 249, 0.38)',
    maxBorder: 'rgba(232, 121, 249, 0.85)',
    renderIcon: (className) => <Hourglass className={className} />,
  },
  extraLife: {
    color: '#f87171',
    bg: 'rgba(248, 113, 113, 0.14)',
    border: 'rgba(248, 113, 113, 0.38)',
    maxBorder: 'rgba(248, 113, 113, 0.85)',
    renderIcon: (className) => <Heart className={className} />,
  },
  dashCooldown: {
    color: '#34d399',
    bg: 'rgba(52, 211, 153, 0.14)',
    border: 'rgba(52, 211, 153, 0.38)',
    maxBorder: 'rgba(52, 211, 153, 0.85)',
    renderIcon: (className) => <Wind className={className} />,
  },
  shieldCooldown: {
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.38)',
    maxBorder: 'rgba(56, 189, 248, 0.85)',
    renderIcon: (className) => <Shield className={className} />,
  },
};

interface UpgradeIconBadgeProps {
  upgradeKey: UpgradeKey;
  level?: number;
  size?: 'sm' | 'md';
}

export const UpgradeIconBadge: React.FC<UpgradeIconBadgeProps> = ({
  upgradeKey,
  level = 0,
  size = 'md',
}) => {
  const vis = UPGRADE_VISUALS[upgradeKey];
  const isMax = level >= 3;
  const boxClass = size === 'sm' ? 'w-6 h-6' : 'w-8 h-8';
  const iconClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <span
      className={`${boxClass} rounded shrink-0 inline-flex items-center justify-center border`}
      style={{
        color: vis.color,
        backgroundColor: vis.bg,
        borderColor: isMax ? vis.maxBorder : vis.border,
      }}
    >
      {vis.renderIcon(iconClass)}
    </span>
  );
};

interface PlayerUpgradesStripProps {
  upgrades: UpgradeLevels;
  compact?: boolean;
  showEmptyDash?: boolean;
}

export const PlayerUpgradesStrip: React.FC<PlayerUpgradesStripProps> = ({
  upgrades,
  compact = false,
  showEmptyDash = false,
}) => {
  const owned = UPGRADE_DEFS.filter((u) => (upgrades[u.key] ?? 0) > 0);
  if (owned.length === 0) {
    if (!showEmptyDash) return null;
    return <span className="text-[10px] font-mono-num text-[#6f635c]">—</span>;
  }

  return (
    <div className={`flex flex-wrap items-center ${compact ? 'gap-1' : 'gap-1.5'}`}>
      {owned.map((def) => {
        const lvl = upgrades[def.key] ?? 0;
        const vis = UPGRADE_VISUALS[def.key];
        const isMax = lvl >= 3;
        return (
          <span
            key={def.key}
            title={`${def.name} Lv ${lvl}/3`}
            className={`inline-flex items-center font-mono-num rounded-[3px] border leading-none ${
              compact ? 'gap-0.5 px-1 py-[2px] text-[10px]' : 'gap-1 px-1.5 py-0.5 text-[11px]'
            }`}
            style={{
              backgroundColor: isMax ? vis.bg : 'rgba(20, 15, 24, 0.85)',
              borderColor: isMax ? vis.maxBorder : vis.border,
              color: vis.color,
            }}
          >
            {vis.renderIcon(compact ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0')}
            <span className={isMax ? 'font-extrabold text-amber-200' : 'font-bold text-[#f5efe6]'}>
              {lvl}
            </span>
          </span>
        );
      })}
    </div>
  );
};
