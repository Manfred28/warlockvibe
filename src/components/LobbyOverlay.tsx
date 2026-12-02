import React, { useState } from 'react';
import { ArrowLeft, Bot, Check, Copy, Link2, Play, Plus, Trash2, UserX } from 'lucide-react';
import {
  getDefaultScoreGoalForMode,
  getScorePresetsForMode,
  isEscalationMode,
  PLAYER_COUNT_OPTIONS,
  PLAYER_PALETTES,
} from '../game/constants';
import {
  GameMode,
  LobbyMember,
  MatchOptions,
  PlayerCountOption,
  PlayerSacrifices,
} from '../game/types';
import { ArenaRulesPanel } from './ArenaRulesPanel';
import { AvatarPicker } from './AvatarPicker';
import { SacrificeBadges, SacrificeSelector } from './SacrificeControls';

interface LobbyOverlayProps {
  lobbyName: string;
  inviteUrl: string;
  isHost: boolean;
  statusText: string;
  members: LobbyMember[];
  maxPlayers: PlayerCountOption;
  localPlayerId: string;
  playerName: string;
  onChangePlayerName: (nextName: string) => void;
  gameMode: GameMode;
  targetKills: number;
  matchOptions: MatchOptions;
  avatarUrl: string | null;
  onChangeAvatar: (nextUrl: string | null) => void;
  localSacrifices: PlayerSacrifices;
  onChangeSacrifices: (next: PlayerSacrifices) => void;
  onChangeGameMode: (mode: GameMode) => void;
  onChangeMaxPlayers: (count: PlayerCountOption) => void;
  onChangeTargetKills: (kills: number) => void;
  onChangeMatchOptions: (opts: Partial<MatchOptions>) => void;
  onAddBot: () => void;
  onFillAllBots: () => void;
  onRemoveBot: (id: string) => void;
  onKickPlayer: (id: string) => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  lobbyName,
  inviteUrl,
  isHost,
  statusText,
  members,
  maxPlayers,
  localPlayerId,
  playerName,
  onChangePlayerName,
  gameMode,
  targetKills,
  matchOptions,
  avatarUrl,
  onChangeAvatar,
  localSacrifices,
  onChangeSacrifices,
  onChangeGameMode,
  onChangeMaxPlayers,
  onChangeTargetKills,
  onChangeMatchOptions,
  onAddBot,
  onFillAllBots,
  onRemoveBot,
  onKickPlayer,
  onStartMatch,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const isFelhound = gameMode === 'felhound';
  const isLms = gameMode === 'lms';
  const isEscMode = isEscalationMode(gameMode);
  const effectiveMaxPlayers = isEscMode ? 2 : maxPlayers;
  const canStart = isHost && members.length >= 2 && members.length <= effectiveMaxPlayers;
  const presets = getScorePresetsForMode(gameMode);
  const humanCount = members.filter((m) => !m.isBot).length;
  const escalationDisabled = members.length > 2;
  const modeLabel = isEscMode
    ? '1v1 Escalation'
    : isFelhound
      ? 'Hungry Hungry Felhound'
      : isLms
        ? 'Last Man Standing'
        : 'Warlock Arena';

  const localMember = members.find((m) => m.id === localPlayerId);
  const localColor = localMember?.color ?? PLAYER_PALETTES[0].color;
  const localAccent =
    PLAYER_PALETTES[(localMember?.slotIndex ?? 0) % PLAYER_PALETTES.length].accent;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      return;
    } catch {
      // Fallback for restricted clipboard contexts / iframes
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = inviteUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore if copy is completely blocked
    }
  };

  return (
    <div className="w-full h-full bg-[#0e0b0f] overflow-y-auto flex items-center justify-center p-6 select-none">
      <div className="w-full max-w-[740px] bg-[#161119] border border-[#3a2a24] rounded-lg p-6 my-auto">
        <div className="flex items-start justify-between gap-4 border-b border-[#2c2120] pb-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#f5efe6] tracking-wide">
              Lobby: {lobbyName}
            </h1>
            <p className="mt-1 text-xs text-[#a89b90]">
              {statusText} · {modeLabel} · {members.length}/{effectiveMaxPlayers} Players · First to{' '}
              {targetKills} {gameMode === 'warlock' ? 'kills' : 'wins'}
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

        {/* Copiable Direct Invite Link */}
        <div className="mt-3.5 flex flex-wrap sm:flex-nowrap items-center gap-2 bg-[#100d13] border border-[#2d2321] rounded-md px-3 py-2">
          <Link2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <input
            type="text"
            readOnly
            value={inviteUrl}
            aria-label="Lobby invite link"
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 bg-transparent text-xs font-mono-num text-[#d6cabe] focus:outline-none truncate select-all"
          />
          <button
            type="button"
            onClick={handleCopyInvite}
            className={`px-3 py-1 text-xs font-semibold rounded border transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              copied
                ? 'bg-emerald-600/25 border-emerald-400/70 text-emerald-200'
                : 'bg-[#1e1720] hover:bg-[#2a202c] border-[#3d2e2b] text-amber-200'
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied!' : 'Copy Link'}</span>
          </button>
        </div>

        {/* Game Mode & Arena Size Selector */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#2c2120]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-[#a89b90]">Mode</span>
            {isHost ? (
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#100d13] border border-[#2d2321] rounded-md">
                <button
                  type="button"
                  onClick={() => onChangeGameMode('warlock')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                    gameMode === 'warlock'
                      ? 'bg-orange-600/30 text-amber-200'
                      : 'text-[#9c8f85] hover:text-[#f5efe6]'
                  }`}
                >
                  Warlock Arena
                </button>
                <button
                  type="button"
                  onClick={() => onChangeGameMode('lms')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                    isLms
                      ? 'bg-amber-600/30 text-amber-200'
                      : 'text-[#9c8f85] hover:text-[#f5efe6]'
                  }`}
                >
                  Last Man Standing
                </button>
                <button
                  type="button"
                  onClick={() => onChangeGameMode('felhound')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                    isFelhound
                      ? 'bg-purple-600/30 text-purple-200'
                      : 'text-[#9c8f85] hover:text-[#f5efe6]'
                  }`}
                >
                  Felhound
                </button>
                <button
                  type="button"
                  disabled={escalationDisabled}
                  title={
                    escalationDisabled
                      ? 'Remove extra players/bots to 2 or fewer to select 1v1 Escalation'
                      : 'Strict 1v1 ROUNDS-style card-draft duel'
                  }
                  onClick={() => onChangeGameMode('escalation')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                    isEscMode
                      ? 'bg-fuchsia-600/30 text-fuchsia-200'
                      : escalationDisabled
                        ? 'text-[#524844] cursor-not-allowed'
                        : 'text-[#9c8f85] hover:text-[#f5efe6] cursor-pointer'
                  }`}
                >
                  1v1 Escalation{escalationDisabled ? ' (2P max)' : ''}
                </button>
              </div>
            ) : (
              <span className="text-sm font-semibold text-amber-200">{modeLabel}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#a89b90]">Size</span>
            {isEscMode ? (
              <span className="px-2.5 py-1 text-xs font-mono-num font-bold rounded border border-fuchsia-400/45 bg-fuchsia-600/20 text-fuchsia-200">
                2P Locked
              </span>
            ) : isHost ? (
              <div className="flex items-center gap-1 p-1 bg-[#100d13] border border-[#2d2321] rounded-md">
                {PLAYER_COUNT_OPTIONS.map((count) => {
                  const tooSmall = count < humanCount;
                  return (
                    <button
                      key={count}
                      type="button"
                      disabled={tooSmall}
                      onClick={() => onChangeMaxPlayers(count)}
                      className={`px-2.5 py-1 text-xs font-mono-num font-semibold rounded transition-colors whitespace-nowrap ${
                        maxPlayers === count
                          ? isFelhound
                            ? 'bg-purple-600/30 text-purple-200'
                            : 'bg-orange-600/30 text-amber-200'
                          : tooSmall
                            ? 'text-[#524844] cursor-not-allowed'
                            : 'text-[#9c8f85] hover:text-[#f5efe6] cursor-pointer'
                      }`}
                    >
                      {count}P
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-xs font-mono-num font-bold text-amber-300">
                {effectiveMaxPlayers} Players
              </span>
            )}
          </div>
        </div>

        {/* Modular Arena Rules (Bot Difficulty, Presets, Escalation Cards, Chaos Mutators, Modifiers, Powerups, Skills) */}
        <div className="mt-3.5 pb-3.5 border-b border-[#2c2120] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#a89b90]">
              {isFelhound ? 'Bot Settings' : 'Arena Rules'}
            </span>
            {!isHost && (
              <span className="text-[11px] text-[#786d65]">Controlled by Host</span>
            )}
          </div>
          <ArenaRulesPanel
            gameMode={gameMode}
            matchOptions={matchOptions}
            onChangeMatchOptions={(next) => onChangeMatchOptions(next)}
            readOnly={!isHost}
            idPrefix="lobby"
          />
        </div>

        {/* Local Player Identity: Rename (persisted across sessions) + Custom Avatar Preview */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
          <div className="sm:col-span-5 bg-[#0d0a10] border border-[#2d2321] rounded-md p-2.5 flex flex-col justify-center">
            <label htmlFor="lobby-player-name" className="text-[11px] font-medium text-[#a89b90] mb-1">
              Your Warlock Name
            </label>
            <input
              id="lobby-player-name"
              type="text"
              maxLength={16}
              value={playerName}
              onChange={(e) => onChangePlayerName(e.target.value)}
              placeholder="Enter name..."
              className="w-full px-2.5 py-1.5 text-sm bg-[#161119] border border-[#362825] rounded text-[#f5efe6] focus:outline-none focus:border-orange-500 select-text"
            />
          </div>
          <div className="sm:col-span-7">
            <AvatarPicker
              avatarUrl={avatarUrl}
              outlineColor={localColor}
              accentColor={localAccent}
              onChangeAvatar={onChangeAvatar}
              compact
            />
          </div>
        </div>

        {/* Personal Self-Imposed Handicaps ("Sacrifices") — configurable by both Host and Guests */}
        <div className="mt-3">
          <SacrificeSelector
            sacrifices={localSacrifices}
            onChange={onChangeSacrifices}
            compact
          />
        </div>

        {/* Connected Roster (displays each player's custom avatar with their mandatory color outline) */}
        <div
          className={`mt-3.5 ${
            effectiveMaxPlayers > 4 ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : 'space-y-2'
          }`}
        >
          {Array.from({ length: effectiveMaxPlayers }).map((_, idx) => {
            const member = members[idx];
            if (!member) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="flex items-center justify-between px-3.5 py-2 bg-[#100d13] border border-dashed border-[#2c2224] rounded-md text-xs text-[#786d65]"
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
                className="flex items-center justify-between px-4 py-2.5 bg-[#1c1620] border border-[#342725] rounded-md"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-7 h-7 rounded-full overflow-hidden shrink-0 flex items-center justify-center"
                    style={{
                      border: `2.5px solid ${member.color}`,
                      backgroundColor: member.avatarUrl ? '#120e16' : member.color,
                    }}
                  >
                    {member.avatarUrl ? (
                      <img
                        src={member.avatarUrl}
                        alt={member.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="w-3.5 h-3.5 rounded-full bg-[#151019]" />
                    )}
                  </div>
                  <span className="text-sm font-semibold text-[#f5efe6] truncate">
                    {member.name}
                  </span>
                  <span className="text-xs text-[#9c8f85] whitespace-nowrap">
                    {member.isHost ? 'Host' : member.isBot ? 'AI Bot' : 'Peer'}
                  </span>
                  <SacrificeBadges sacrifices={member.sacrifices} compact />
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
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
                  {isHost && !member.isBot && !member.isHost && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(member.id)}
                      title={`Kick ${member.name} from lobby (can rejoin)`}
                      aria-label={`Kick ${member.name}`}
                      className="px-2 py-1 text-[11px] font-medium text-red-300/90 hover:text-red-200 bg-[#251318] hover:bg-[#351a20] border border-red-500/35 rounded flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Kick</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Host Match Settings */}
        <div className="mt-5 pt-4 border-t border-[#2c2120] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#a89b90]">
              {gameMode === 'warlock' ? 'Target Kills' : 'Wins to Win'}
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
                      Math.max(
                        1,
                        Math.min(50, Number(e.target.value) || getDefaultScoreGoalForMode(gameMode))
                      )
                    )
                  }
                  aria-label={gameMode === 'warlock' ? 'Custom target kills' : 'Custom rounds to win'}
                  className="w-14 px-2 py-1 text-xs font-mono-num bg-[#100d13] border border-[#342725] rounded text-[#f5efe6] text-center focus:outline-none focus:border-orange-500"
                />
              </div>
            ) : (
              <span className="text-sm font-mono-num font-bold text-amber-300">
                {targetKills} {gameMode === 'warlock' ? 'Kills' : 'Wins'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {isHost && members.length < effectiveMaxPlayers && (
              <>
                <button
                  type="button"
                  onClick={onAddBot}
                  className="px-3 py-2 text-xs font-semibold text-[#e6dbd0] bg-[#221a20] hover:bg-[#2d2229] border border-[#3e2f2c] rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>+1 Bot</span>
                </button>
                {effectiveMaxPlayers - members.length > 1 && (
                  <button
                    type="button"
                    onClick={onFillAllBots}
                    className="px-3 py-2 text-xs font-semibold text-amber-200 bg-[#241a1d] hover:bg-[#312226] border border-orange-500/40 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Fill All
                  </button>
                )}
              </>
            )}

            {isHost ? (
              <button
                type="button"
                disabled={!canStart}
                onClick={onStartMatch}
                className={`px-5 py-2.5 text-sm font-semibold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap ${
                  canStart
                    ? isEscMode
                      ? 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white cursor-pointer'
                      : isFelhound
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
