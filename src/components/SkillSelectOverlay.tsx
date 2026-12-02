import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CircleDot,
  EyeOff,
  Flame,
  Lock,
  Orbit,
  Snowflake,
  Zap,
} from 'lucide-react';
import { SKILL_DEFS } from '../game/constants';
import { PlayerState, SkillKey } from '../game/types';

interface SkillSelectOverlayProps {
  skillSelectTimer: number;
  players: PlayerState[];
  localPlayerId: string;
  enabledSkills: Record<SkillKey, boolean>;
  onSelectSkill: (skill: SkillKey) => void;
}

const SKILL_ICON: Record<SkillKey, React.ReactNode> = {
  stealth: <EyeOff className="w-5 h-5" />,
  ice_block: <Snowflake className="w-5 h-5" />,
  root_orb: <CircleDot className="w-5 h-5" />,
  blink: <Zap className="w-5 h-5" />,
  detonate: <Flame className="w-5 h-5" />,
  swap: <ArrowLeftRight className="w-5 h-5" />,
  meteor: <Orbit className="w-5 h-5" />,
};

export const SkillSelectOverlay: React.FC<SkillSelectOverlayProps> = ({
  skillSelectTimer,
  players,
  localPlayerId,
  enabledSkills,
  onSelectSkill,
}) => {
  const availableDefs = SKILL_DEFS.filter((s) => enabledSkills[s.key] ?? true);
  const displayDefs = availableDefs.length > 0 ? availableDefs : SKILL_DEFS;
  const defaultKey: SkillKey =
    displayDefs.find((s) => s.key === 'blink')?.key ?? displayDefs[0].key;

  const local = players.find((p) => p.id === localPlayerId);
  const [hoveredOrChosen, setHoveredOrChosen] = useState<SkillKey>(defaultKey);

  const isLocked = Boolean(local?.skillLocked && local?.skill);
  const chosenStillAvailable = displayDefs.some((s) => s.key === hoveredOrChosen);
  const activeKey: SkillKey =
    isLocked && local?.skill
      ? local.skill
      : chosenStillAvailable
        ? hoveredOrChosen
        : defaultKey;
  const activeDef = displayDefs.find((s) => s.key === activeKey) ?? displayDefs[0];

  const handleConfirm = () => {
    if (isLocked) return;
    onSelectSkill(activeKey);
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#0c0910]/86 overflow-y-auto flex items-center justify-center p-5 select-none">
      <div className="w-full max-w-[940px] bg-[#141018] border border-[#3a2a25] rounded-lg p-6 sm:p-7 my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#2c2120]">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#f5efe6] tracking-wide">
              Choose Your Warlock Skill
            </h1>
            <p className="mt-1 text-xs text-[#b2a69c]">
              Activated with <span className="font-mono-num text-amber-200 font-semibold">Q</span>{' '}
              or <span className="font-mono-num text-amber-200 font-semibold">R</span> · Locked for
              the entire match · Cannot be upgraded
            </p>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#9e9186]">Round 1 Starts In</div>
            <div className="font-mono-num text-xl font-bold text-amber-300">
              {Math.max(0, Math.ceil(skillSelectTimer))}s
            </div>
          </div>
        </div>

        {/* Enabled Skill Cards */}
        <div
          className={`mt-5 grid grid-cols-1 gap-3 ${
            displayDefs.length > 4 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'
          }`}
        >
          {displayDefs.map((def) => {
            const isSelected = activeKey === def.key;
            const lockedThis = isLocked && local?.skill === def.key;
            return (
              <button
                key={def.key}
                type="button"
                disabled={isLocked}
                onClick={() => {
                  if (!isLocked) setHoveredOrChosen(def.key);
                }}
                onDoubleClick={() => {
                  if (!isLocked) onSelectSkill(def.key);
                }}
                className={`text-left p-4 rounded-md border transition-colors flex flex-col justify-between ${
                  isLocked && !lockedThis
                    ? 'bg-[#100d13] border-[#261d1e] opacity-45 cursor-default'
                    : isSelected
                      ? 'bg-[#1e1724] cursor-pointer'
                      : 'bg-[#100d14] border-[#2e2324] hover:border-[#4c3834] cursor-pointer'
                }`}
                style={{
                  borderColor: isSelected ? def.accent : undefined,
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span style={{ color: def.accent }}>{SKILL_ICON[def.key]}</span>
                      <span className="font-display text-base font-bold text-[#f5efe6] tracking-wide">
                        {def.name}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-amber-200">
                      {def.cooldown.toFixed(1)}s CD
                    </span>
                  </div>
                  <p className="mt-2.5 text-xs text-[#c4b8ac] leading-relaxed">{def.summary}</p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#261e22] flex items-center justify-between text-[11px]">
                  <span className="text-[#9e9186]">{def.shortLabel}</span>
                  {lockedThis ? (
                    <span className="flex items-center gap-1 font-semibold text-emerald-300">
                      <Lock className="w-3 h-3" />
                      <span>Locked In</span>
                    </span>
                  ) : isSelected ? (
                    <span className="font-semibold" style={{ color: def.accent }}>
                      Selected
                    </span>
                  ) : (
                    <span className="text-[#786b63]">Click to select</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer: Player Lock Status + Confirm Button */}
        <div className="mt-5 pt-4 border-t border-[#2c2120] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {players.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-[#100d13] border border-[#2d2324] rounded"
              >
                <span
                  className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                <span className="text-[#ebe2d8] font-medium max-w-[100px] truncate">{p.name}</span>
                {p.skillLocked ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <span className="text-[#9e9186] text-[10px]">picking</span>
                )}
              </div>
            ))}
          </div>

          {isLocked ? (
            <div className="px-4 py-2.5 bg-[#1b1621] border border-emerald-500/40 rounded-md text-xs font-semibold text-emerald-300 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5" />
              <span>Locked: {activeDef.name} · Waiting for players...</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleConfirm}
              className="px-5 py-2.5 bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white text-sm font-semibold rounded-md transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-4 h-4" />
              <span>Lock In {activeDef.name}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
