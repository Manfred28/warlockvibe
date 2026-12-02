import React, { useState } from 'react';
import { Flame, Shield, Swords, Users, Volume2, VolumeX, X, Zap } from 'lucide-react';
import {
  createDefaultMatchOptions,
  getDefaultScoreGoalForMode,
  getScorePresetsForMode,
  isEscalationMode,
  PLAYER_COUNT_OPTIONS,
  PLAYER_PALETTES,
} from '../game/constants';
import { cloneMatchOptions } from '../game/profile';
import { GameMode, MatchOptions, PlayerCountOption, PlayerSacrifices } from '../game/types';
import { ArenaRulesPanel } from './ArenaRulesPanel';
import { AvatarPicker } from './AvatarPicker';
import { SacrificeSelector } from './SacrificeControls';

const KEYART_SRC = `${import.meta.env.BASE_URL}src/assets/images/warlock_arena_keyart_1795950260634.jpg`;

interface TitleScreenProps {
  muted: boolean;
  playerName: string;
  onChangePlayerName: (nextName: string) => void;
  avatarUrl: string | null;
  onChangeAvatar: (nextUrl: string | null) => void;
  sacrifices: PlayerSacrifices;
  onChangeSacrifices: (next: PlayerSacrifices) => void;
  kickNotice: string | null;
  onDismissKickNotice: () => void;
  onToggleMute: () => void;
  onQuickBotMatch: (
    playerName: string,
    gameMode: GameMode,
    targetScore: number,
    options: MatchOptions,
    maxPlayers: PlayerCountOption
  ) => void;
  onCreateLobby: (
    playerName: string,
    lobbyName: string,
    password: string,
    gameMode: GameMode,
    targetScore: number,
    options: MatchOptions,
    maxPlayers: PlayerCountOption
  ) => void;
  onJoinLobby: (playerName: string, lobbyName: string, password: string) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  muted,
  playerName,
  onChangePlayerName,
  avatarUrl,
  onChangeAvatar,
  sacrifices,
  onChangeSacrifices,
  kickNotice,
  onDismissKickNotice,
  onToggleMute,
  onQuickBotMatch,
  onCreateLobby,
  onJoinLobby,
}) => {
  const [lobbyAction, setLobbyAction] = useState<'create' | 'join'>('create');
  const [gameMode, setGameMode] = useState<GameMode>('warlock');
  const [maxPlayers, setMaxPlayers] = useState<PlayerCountOption>(4);
  const [lobbyName, setLobbyName] = useState('caldera-01');
  const [password, setPassword] = useState('');
  const [targetScore, setTargetScore] = useState(10);
  const [matchOptions, setMatchOptions] = useState<MatchOptions>(() => createDefaultMatchOptions());
  const [showGuide, setShowGuide] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSelectGameMode = (nextMode: GameMode) => {
    setGameMode(nextMode);
    setTargetScore(getDefaultScoreGoalForMode(nextMode));
  };

  const isEscMode = isEscalationMode(gameMode);
  const scorePresets = getScorePresetsForMode(gameMode);
  const scoreUnitLabel =
    gameMode === 'warlock'
      ? 'Kills to Win'
      : gameMode === 'lms'
        ? 'Round Wins to Win'
        : 'Rounds to Win';
  const modeDisplayName =
    gameMode === 'warlock'
      ? 'Warlock Arena'
      : gameMode === 'lms'
        ? 'Last Man Standing'
        : isEscMode
          ? '1v1 Escalation'
          : 'Hungry Hungry Felhound';
  const effectivePlayers = isEscMode ? 2 : maxPlayers;
  const botCount = effectivePlayers - 1;

  const handleLobbySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lobbyName.trim()) return;
    if (lobbyAction === 'create') {
      onCreateLobby(
        playerName.trim() || 'Host Warlock',
        lobbyName.trim(),
        password.trim(),
        gameMode,
        targetScore,
        cloneMatchOptions(matchOptions),
        maxPlayers
      );
    } else {
      onJoinLobby(playerName.trim() || 'Guest Warlock', lobbyName.trim(), password.trim());
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e0b0f] select-none">
      {/* Full-bleed atmospheric key-art backdrop */}
      {!imgFailed ? (
        <img
          src={KEYART_SRC}
          alt="Circular basalt warlock arena suspended above molten lava"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-70 scale-[1.01]"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 62%, #7c2d12 0%, #2a0c0a 45%, #0e0b0f 100%)',
          }}
        />
      )}

      {/* Measured contrast scrim */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0b080d]/90 via-[#0e0b0f]/55 to-[#0b080d]/95" />

      {/* Scrollable foreground layout */}
      <div className="relative z-10 w-full h-full overflow-y-auto flex flex-col justify-between">
        {/* Top utility corner */}
        <div className="flex items-center justify-between px-8 pt-5 shrink-0">
          <div className="text-xs text-[#b8aca0] tracking-wide">
            Serverless WebRTC Arena · 2–8 Players · Static Browser Build
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="text-xs font-medium text-[#d6cabe] hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              {showGuide ? 'Hide Rules' : 'Arena Rules'}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 text-[#d6cabe] hover:text-amber-300 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Main focal centerpiece */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-4">
          {/* Bespoke SVG Title Lockup */}
          <div className="mb-4 text-center flex flex-col items-center">
            <svg
              viewBox="0 0 640 108"
              className="w-full max-w-[500px] h-auto drop-shadow-[0_6px_28px_rgba(234,88,12,0.45)]"
              role="img"
              aria-label="Warlock Caldera"
            >
              <defs>
                <linearGradient id="moltenTitle" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fff7ed" />
                  <stop offset="48%" stopColor="#fdba74" />
                  <stop offset="100%" stopColor="#ea580c" />
                </linearGradient>
                <linearGradient id="runeLine" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="rgba(234,88,12,0)" />
                  <stop offset="50%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="rgba(234,88,12,0)" />
                </linearGradient>
              </defs>
              <path
                d="M320 4 L331 15 L320 26 L309 15 Z"
                fill="#f97316"
                stroke="#fef08a"
                strokeWidth="1.2"
              />
              <line x1="120" y1="15" x2="296" y2="15" stroke="url(#runeLine)" strokeWidth="1.2" />
              <line x1="344" y1="15" x2="520" y2="15" stroke="url(#runeLine)" strokeWidth="1.2" />
              <text
                x="320"
                y="74"
                textAnchor="middle"
                fill="url(#moltenTitle)"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="800"
                fontSize="54"
                letterSpacing="5"
              >
                WARLOCK
              </text>
              <text
                x="320"
                y="98"
                textAnchor="middle"
                fill="#d6cabe"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="600"
                fontSize="16"
                letterSpacing="11"
              >
                CALDERA
              </text>
            </svg>
          </div>

          {kickNotice && (
            <div className="mb-3 w-full max-w-[880px] bg-[#1e1215]/95 border border-red-500/45 rounded-md px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-red-200">
              <span>{kickNotice}</span>
              <button
                type="button"
                onClick={onDismissKickNotice}
                aria-label="Dismiss notice"
                className="p-0.5 text-red-300/80 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Mode Selector Strip (applies cleanly to both Solo vs Bots and Create Lobby) */}
          <div className="mb-4 flex flex-wrap items-center justify-center gap-1 p-1 bg-[#141017]/95 border border-[#3a2a24] rounded-md">
            <button
              type="button"
              onClick={() => handleSelectGameMode('warlock')}
              className={`px-3.5 py-2 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                gameMode === 'warlock'
                  ? 'bg-orange-600/30 text-amber-200 border border-orange-500/60'
                  : 'text-[#a5988d] hover:text-[#f5efe6] border border-transparent'
              }`}
            >
              Warlock Arena
            </button>
            <button
              type="button"
              onClick={() => handleSelectGameMode('lms')}
              className={`px-3.5 py-2 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                gameMode === 'lms'
                  ? 'bg-amber-600/30 text-amber-200 border border-amber-400/60'
                  : 'text-[#a5988d] hover:text-[#f5efe6] border border-transparent'
              }`}
            >
              Last Man Standing
            </button>
            <button
              type="button"
              onClick={() => handleSelectGameMode('felhound')}
              className={`px-3.5 py-2 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                gameMode === 'felhound'
                  ? 'bg-purple-600/30 text-purple-200 border border-purple-400/60'
                  : 'text-[#a5988d] hover:text-[#f5efe6] border border-transparent'
              }`}
            >
              Hungry Hungry Felhound
            </button>
            <button
              type="button"
              onClick={() => handleSelectGameMode('escalation')}
              className={`px-3.5 py-2 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                isEscMode
                  ? 'bg-fuchsia-600/30 text-fuchsia-200 border border-fuchsia-400/60'
                  : 'text-[#a5988d] hover:text-[#f5efe6] border border-transparent'
              }`}
            >
              1v1 Escalation
            </button>
          </div>

          {/* Two-column crisp obsidian panel */}
          <div className="w-full max-w-[880px] grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            {/* Dominant Primary Action: Solo vs Bots */}
            <div className="md:col-span-6 bg-[#141017]/95 border border-[#3a2a24] rounded-lg p-5 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#f5efe6] tracking-wide">
                  {isEscMode ? '1v1 Escalation vs Bot' : `Skirmish vs ${botCount} Bots`}
                </h2>
                <p className="mt-1 text-xs text-[#b2a69c] leading-relaxed">
                  {isEscMode
                    ? 'Strict 1v1 card-draft duel! Both duelists pick an opening upgrade; after each round the loser chooses 1 of 3 escalating perks.'
                    : gameMode === 'felhound'
                      ? `Standalone Hungry Hungry Felhound against ${botCount} AI bots. Kite the hound, pass the ball, no shield—last warlock standing wins each round.`
                      : gameMode === 'lms'
                        ? `${maxPlayers}-warlock Last Man Standing. Kills still grant +1g for upgrades, but only the last survivor scores a victory point.`
                        : `Classic ${maxPlayers}-warlock lava arena against ${botCount} AI bots with between-round upgrades.`}
                </p>

                <div className="mt-3.5 space-y-3">
                  <div>
                    <label className="block text-xs text-[#a5988d] mb-1" htmlFor="solo-name">
                      Warlock Name
                    </label>
                    <input
                      id="solo-name"
                      type="text"
                      maxLength={16}
                      value={playerName}
                      onChange={(e) => onChangePlayerName(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm bg-[#0d0a10] border border-[#332724] rounded-md text-[#f5efe6] focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <div>
                    <div className="text-xs text-[#a5988d] mb-1">Character Model Preview</div>
                    <AvatarPicker
                      avatarUrl={avatarUrl}
                      outlineColor={PLAYER_PALETTES[0].color}
                      accentColor={PLAYER_PALETTES[0].accent}
                      onChangeAvatar={onChangeAvatar}
                      compact
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#a5988d] mb-1">
                        Arena Size
                      </label>
                      {isEscMode ? (
                        <div className="py-1.5 px-2.5 text-xs font-mono-num font-semibold rounded-md border border-fuchsia-400/50 bg-fuchsia-600/20 text-fuchsia-200 text-center">
                          2P Duel (Locked)
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          {PLAYER_COUNT_OPTIONS.map((count) => (
                            <button
                              key={count}
                              type="button"
                              onClick={() => setMaxPlayers(count)}
                              className={`flex-1 py-1.5 text-xs font-mono-num font-semibold rounded-md border transition-colors cursor-pointer ${
                                maxPlayers === count
                                  ? gameMode === 'felhound'
                                    ? 'bg-purple-600/25 border-purple-400 text-purple-200'
                                    : 'bg-orange-600/25 border-orange-500 text-amber-200'
                                  : 'bg-[#0d0a10] border-[#2d2321] text-[#a5988d] hover:text-[#f5efe6]'
                              }`}
                            >
                              {count}P
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs text-[#a5988d] mb-1">
                        {scoreUnitLabel}
                      </label>
                      <div className="flex items-center gap-1.5">
                        {scorePresets.map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setTargetScore(val)}
                            className={`flex-1 py-1.5 text-xs font-mono-num font-semibold rounded-md border transition-colors cursor-pointer ${
                              targetScore === val
                                ? isEscMode
                                  ? 'bg-fuchsia-600/25 border-fuchsia-400 text-fuchsia-200'
                                  : gameMode === 'felhound'
                                    ? 'bg-purple-600/25 border-purple-400 text-purple-200'
                                    : 'bg-orange-600/25 border-orange-500 text-amber-200'
                                : 'bg-[#0d0a10] border-[#2d2321] text-[#a5988d] hover:text-[#f5efe6]'
                            }`}
                          >
                            {val}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-0.5">
                    <ArenaRulesPanel
                      gameMode={gameMode}
                      matchOptions={matchOptions}
                      onChangeMatchOptions={setMatchOptions}
                      compact
                      idPrefix="title"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onQuickBotMatch(
                    playerName.trim() || 'Archmage',
                    gameMode,
                    targetScore,
                    cloneMatchOptions(matchOptions),
                    maxPlayers
                  )
                }
                className={`mt-4 w-full py-3 px-4 text-white font-semibold text-sm rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                  isEscMode
                    ? 'bg-fuchsia-600 hover:bg-fuchsia-500 active:bg-fuchsia-700'
                    : gameMode === 'felhound'
                      ? 'bg-purple-600 hover:bg-purple-500 active:bg-purple-700'
                      : 'bg-orange-600 hover:bg-orange-500 active:bg-orange-700'
                }`}
              >
                <Swords className="w-4 h-4 shrink-0" />
                <span>
                  {isEscMode
                    ? 'Play 1v1 Escalation vs Bot'
                    : gameMode === 'felhound'
                      ? `Play Felhound vs ${botCount} Bots`
                      : gameMode === 'lms'
                        ? `Play Last Man Standing vs ${botCount} Bots`
                        : `Play Warlock vs ${botCount} Bots`}
                </span>
              </button>
            </div>

            {/* Peer-to-Peer Lobby Form (Name + Password, Zero Backend) */}
            <form
              onSubmit={handleLobbySubmit}
              className="md:col-span-6 bg-[#141017]/95 border border-[#3a2a24] rounded-lg p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display text-lg font-bold text-[#f5efe6] tracking-wide">
                    Private P2P Lobby
                  </h2>
                  <div className="flex items-center gap-1 p-1 bg-[#0d0a10] border border-[#2d2321] rounded-md">
                    <button
                      type="button"
                      onClick={() => setLobbyAction('create')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        lobbyAction === 'create'
                          ? 'bg-[#2a1f1c] text-amber-200'
                          : 'text-[#9e9186] hover:text-[#f5efe6]'
                      }`}
                    >
                      Create Lobby
                    </button>
                    <button
                      type="button"
                      onClick={() => setLobbyAction('join')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        lobbyAction === 'join'
                          ? 'bg-[#2a1f1c] text-amber-200'
                          : 'text-[#9e9186] hover:text-[#f5efe6]'
                      }`}
                    >
                      Join Lobby
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs text-[#a5988d] mb-1.5" htmlFor="lobby-name">
                      Lobby Name
                    </label>
                    <input
                      id="lobby-name"
                      type="text"
                      required
                      maxLength={28}
                      placeholder="e.g. obsidian-duel"
                      value={lobbyName}
                      onChange={(e) => setLobbyName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#0d0a10] border border-[#332724] rounded-md text-[#f5efe6] focus:outline-none focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#a5988d] mb-1.5" htmlFor="lobby-pass">
                      Lobby Password
                    </label>
                    <input
                      id="lobby-pass"
                      type="password"
                      maxLength={32}
                      placeholder="Optional secret key"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#0d0a10] border border-[#332724] rounded-md text-[#f5efe6] focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>

                <p className="mt-3.5 text-xs text-[#9e9186] leading-relaxed">
                  {lobbyAction === 'create'
                    ? `Creates a ${effectivePlayers}-player ${modeDisplayName} lobby (first to ${targetScore} ${gameMode === 'warlock' ? 'kills' : 'wins'}). You can adjust mode, player count, rules, presets, bots, or your custom avatar inside the lobby.`
                    : 'Enter the host lobby name and password to connect directly over WebRTC DataChannels — your custom avatar and sacrifices sync automatically to peers.'}
                </p>

                <div className="mt-4">
                  <SacrificeSelector
                    sacrifices={sacrifices}
                    onChange={onChangeSacrifices}
                    compact
                  />
                </div>
              </div>

              <button
                type="submit"
                className="mt-4 w-full py-3 px-4 bg-[#241b1a] hover:bg-[#322421] border border-orange-500/40 text-amber-100 font-semibold text-sm rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>
                  {lobbyAction === 'create'
                    ? `Create ${isEscMode ? '1v1 Escalation' : gameMode === 'felhound' ? 'Felhound' : gameMode === 'lms' ? 'LMS' : 'Warlock'} Lobby (${effectivePlayers}P)`
                    : 'Join Private Lobby'}
                </span>
              </button>
            </form>
          </div>

          {/* Optional concise rules drawer */}
          {showGuide && (
            <div className="mt-4 w-full max-w-[880px] bg-[#141017]/95 border border-[#3a2a24] rounded-lg px-5 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#c7bbb0]">
              <div className="flex items-start gap-2.5">
                <Flame className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[#f5efe6]">Clashing Fireballs &amp; Lava</div>
                  <p className="mt-0.5 leading-relaxed">
                    Knock foes into the shrinking lava with fireballs or dash-bashes. Colliding fireballs eat into each other&apos;s size; bigger or faster orbs overpower weaker ones.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[#f5efe6]">Dash-Boosted Reflect</div>
                  <p className="mt-0.5 leading-relaxed">
                    Your reflex Reflect Shield redirects fireballs toward your cursor in Warlock Arena &amp; Last Man Standing. Dashing while reflecting supercharges speed and clash dominance.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Zap className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[#f5efe6]">Rules, Powerups &amp; Sacrifices</div>
                  <p className="mt-0.5 leading-relaxed">
                    Toggle Warlock Skills, Underdog bounties (+1g &amp; private target markers when 2+ kills behind), 1v1 Rebalance (-30% arena &amp; base CDs, -20% reflect duration, 0g/kill), Powerups (Heal, Gigantism, Dwarfism for 20s), and optional self-imposed Sacrifices visible on scoreboards.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Single flat control-hint line */}
        <footer className="pb-4 pt-2 px-6 text-center text-xs text-[#a5988d] tracking-wide font-mono-num shrink-0">
          WASD Move · LMB Fireball / Pass · Space Dash · RMB / E Reflect · Q Skill · Esc Pause
        </footer>
      </div>
    </div>
  );
};
