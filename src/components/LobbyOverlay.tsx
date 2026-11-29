import React from 'react';
import { Bot, Play, Plus, Trash2, ArrowLeft } from 'lucide-react';
import { MAX_PLAYERS } from '../game/constants';
import { GameMode, LobbyMember } from '../game/types';

interface LobbyOverlayProps {
  lobbyName: string;
  isHost: boolean;
  statusText: string;
  members: LobbyMember[];
  gameMode: GameMode;
  targetKills: number;
  onChangeGameMode: (mode: GameMode) => void;
  onChangeTargetKills: (kills: number) => void;
  onAddBot: () => void;
  onRemoveBot: (id: string) => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  lobbyName,
  isHost,
  statusText,
  members,
  gameMode,
  targetKills,
  onChangeGameMode,
  onChangeTargetKills,
  onAddBot,
  onRemoveBot,
  onStartMatch,
  onLeave,
}) => {
  const canStart = isHost && members.length >= 2;
  const isFelhound = gameMode === 'felhound';
  const presets = isFelhound ? [2, 3, 5, 7] : [5, 10, 15, 20];

  return (
    <div className="w-full h-full bg-[#0e0b0f] flex items-center justify-center p-6 select-none">
      <div className="w-full max-w-[700px] bg-[#161119] border border-[#3a2a24] rounded-lg p-7">
        <div className="flex items-start justify-between gap-4 border-b border-[#2c2120] pb-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#f5efe6] tracking-wide">
              Lobby: {lobbyName}
            </h1>
            <p className="mt-1 text-xs text-[#a89b90]">
              {statusText} · {isFelhound ? 'Hungry Hungry Felhound' : 'Warlock Arena'} ·{' '}
              {members.length}/{MAX_PLAYERS} Players · First to {targetKills}{' '}
              {isFelhound ? 'wins' : 'kills'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLeave}
            className="px-3 py-1.5 text-xs font-medium text-[#c4b8ac] hover:text-white border border-[#362825] rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Leave</span>
          </button>
        </div>

        {/* Game Mode Selector */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#2c2120]">
          <span className="text-xs text-[#a89b90]">Game Mode</span>
          {isHost ? (
            <div className="flex items-center gap-1 p-1 bg-[#100d13] border border-[#2d2321] rounded-md">
              <button
                type="button"
                onClick={() => onChangeGameMode('warlock')}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  !isFelhound
                    ? 'bg-orange-600/30 text-amber-200'
                    : 'text-[#9c8f85] hover:text-[#f5efe6]'
                }`}
              >
                Warlock Arena
              </button>
              <button
                type="button"
                onClick={() => onChangeGameMode('felhound')}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  isFelhound
                    ? 'bg-purple-600/30 text-purple-200'
                    : 'text-[#9c8f85] hover:text-[#f5efe6]'
                }`}
              >
                Hungry Hungry Felhound
              </button>
            </div>
          ) : (
            <span className="text-sm font-semibold text-amber-200">
              {isFelhound ? 'Hungry Hungry Felhound' : 'Warlock Arena'}
            </span>
          )}
        </div>

        {/* Connected Roster */}
        <div className="mt-4 space-y-2.5">
          {Array.from({ length: MAX_PLAYERS }).map((_, idx) => {
            const member = members[idx];
            if (!member) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="flex items-center justify-between px-4 py-3 bg-[#100d13] border border-dashed border-[#2c2224] rounded-md text-xs text-[#786d65]"
                >
                  <span>Slot {idx + 1} · Open for peer</span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={onAddBot}
                      className="text-amber-300/90 hover:text-amber-200 flex items-center gap-1 font-medium cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Bot</span>
                    </button>
                  )}
                </div>
              );
            }

            return (
              <div
                key={member.id}
                className="flex items-center justify-between px-4 py-3 bg-[#1c1620] border border-[#342725] rounded-md"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: member.color }}
                  />
                  <span className="text-sm font-semibold text-[#f5efe6] truncate">
                    {member.name}
                  </span>
                  <span className="text-xs text-[#9c8f85] whitespace-nowrap">
                    {member.isHost ? 'Host' : member.isBot ? 'AI Bot' : 'Peer'}
                  </span>
                </div>
                {isHost && member.isBot && (
                  <button
                    type="button"
                    onClick={() => onRemoveBot(member.id)}
                    aria-label={`Remove ${member.name}`}
                    className="p-1 text-[#9c8f85] hover:text-red-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Host Match Settings */}
        <div className="mt-6 pt-5 border-t border-[#2c2120] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#a89b90]">
              {isFelhound ? 'Rounds to Win' : 'Target Kills'}
            </span>
            {isHost ? (
              <div className="flex items-center gap-1.5">
                {presets.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeTargetKills(val)}
                    className={`px-2.5 py-1 text-xs font-mono-num font-semibold rounded border cursor-pointer ${
                      targetKills === val
                        ? isFelhound
                          ? 'bg-purple-600/25 border-purple-400 text-purple-200'
                          : 'bg-orange-600/25 border-orange-500 text-amber-200'
                        : 'bg-[#100d13] border-[#2d2321] text-[#9c8f85] hover:text-white'
                    }`}
                  >
                    {val}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={targetKills}
                  onChange={(e) =>
                    onChangeTargetKills(
                      Math.max(1, Math.min(50, Number(e.target.value) || (isFelhound ? 3 : 10)))
                    )
                  }
                  aria-label={isFelhound ? 'Custom rounds to win' : 'Custom target kills'}
                  className="w-14 px-2 py-1 text-xs font-mono-num bg-[#100d13] border border-[#342725] rounded text-[#f5efe6] text-center focus:outline-none focus:border-orange-500"
                />
              </div>
            ) : (
              <span className="text-sm font-mono-num font-bold text-amber-300">
                {targetKills} {isFelhound ? 'Wins' : 'Kills'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {isHost && members.length < MAX_PLAYERS && (
              <button
                type="button"
                onClick={onAddBot}
                className="px-3.5 py-2 text-xs font-semibold text-[#e6dbd0] bg-[#221a20] hover:bg-[#2d2229] border border-[#3e2f2c] rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Fill Bot</span>
              </button>
            )}

            {isHost ? (
              <button
                type="button"
                disabled={!canStart}
                onClick={onStartMatch}
                className={`px-5 py-2.5 text-sm font-semibold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap ${
                  canStart
                    ? isFelhound
                      ? 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer'
                      : 'bg-orange-600 hover:bg-orange-500 text-white cursor-pointer'
                    : 'bg-[#261f22] text-[#786d65] cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4" />
                <span>Start Match</span>
              </button>
            ) : (
              <span className="text-xs text-amber-200/90">Waiting for host to start match...</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
