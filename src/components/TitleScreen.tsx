import React, { useState } from 'react';
import { Flame, Shield, Swords, Users, Volume2, VolumeX, Zap } from 'lucide-react';
import {
  ALL_TOGGLEABLE_MODIFIERS,
  createDefaultMatchOptions,
  getDefaultScoreGoalForMode,
  getScorePresetsForMode,
  isWarlockCombatMode,
  MODIFIER_META,
  PLAYER_COUNT_OPTIONS,
  PLAYER_PALETTES,
} from '../game/constants';
import { GameMode, MatchOptions, PlayerCountOption, ToggleableModifier } from '../game/types';
import { AvatarPicker } from './AvatarPicker';

const KEYART_SRC = `${import.meta.env.BASE_URL}src/assets/images/warlock_arena_keyart_1795950260634.jpg`;

interface TitleScreenProps {
  muted: boolean;
  playerName: string;
  onChangePlayerName: (nextName: string) => void;
  avatarUrl: string | null;
  onChangeAvatar: (nextUrl: string | null) => void;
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

  const toggleModifierKey = (mod: ToggleableModifier) => {
    setMatchOptions((prev) => ({
      ...prev,
      enabledModifiers: {
        ...prev.enabledModifiers,
        [mod]: !prev.enabledModifiers[mod],
      },
    }));
  };

  const cloneMatchOptions = (): MatchOptions => ({
    ...matchOptions,
    enabledModifiers: { ...matchOptions.enabledModifiers },
  });

  const isCombatMode = isWarlockCombatMode(gameMode);
  const scorePresets = getScorePresetsForMode(gameMode);
  const scoreUnitLabel =
    gameMode === 'warlock' ? 'Kills to Win' : gameMode === 'lms' ? 'Round Wins to Win' : 'Rounds to Win';
  const modeDisplayName =
    gameMode === 'warlock'
      ? 'Warlock Arena'
      : gameMode === 'lms'
        ? 'Last Man Standing'
        : 'Hungry Hungry Felhound';
  const enabledModCount = ALL_TOGGLEABLE_MODIFIERS.filter(
    (m) => matchOptions.enabledModifiers[m]
  ).length;
  const botCount = maxPlayers - 1;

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
        cloneMatchOptions(),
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
          </div>

          {/* Two-column crisp obsidian panel */}
          <div className="w-full max-w-[880px] grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            {/* Dominant Primary Action: Solo vs Bots */}
            <div className="md:col-span-6 bg-[#141017]/95 border border-[#3a2a24] rounded-lg p-5 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#f5efe6] tracking-wide">
                  Skirmish vs {botCount} Bots
                </h2>
                <p className="mt-1 text-xs text-[#b2a69c] leading-relaxed">
                  {gameMode === 'felhound'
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
                                ? gameMode === 'felhound'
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

                  {isCombatMode && (
                    <div className="space-y-2.5 pt-0.5">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setMatchOptions((prev) => ({
                              ...prev,
                              modifiersEnabled: !prev.modifiersEnabled,
                            }))
                          }
                          className={`px-2.5 py-2 text-xs font-semibold rounded-md border transition-colors flex items-center justify-between cursor-pointer ${
                            matchOptions.modifiersEnabled
                              ? 'bg-orange-600/20 border-orange-500/70 text-amber-200'
                              : 'bg-[#0d0a10] border-[#2d2321] text-[#8f8278] hover:text-[#d6cabe]'
                          }`}
                        >
                          <span>Modifiers ({matchOptions.modifierChance}%)</span>
                          <span className="font-mono-num text-[10px]">
                            {matchOptions.modifiersEnabled ? 'ON' : 'OFF'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMatchOptions((prev) => ({
                              ...prev,
                              skillsEnabled: !prev.skillsEnabled,
                            }))
                          }
                          className={`px-2.5 py-2 text-xs font-semibold rounded-md border transition-colors flex items-center justify-between cursor-pointer ${
                            matchOptions.skillsEnabled
                              ? 'bg-purple-600/20 border-purple-400/70 text-purple-200'
                              : 'bg-[#0d0a10] border-[#2d2321] text-[#8f8278] hover:text-[#d6cabe]'
                          }`}
                        >
                          <span>Warlock Skills</span>
                          <span className="font-mono-num text-[10px]">
                            {matchOptions.skillsEnabled ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      </div>

                      {matchOptions.modifiersEnabled && (
                        <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <label
                              htmlFor="title-mod-chance"
                              className="text-[11px] font-medium text-[#b2a69c] whitespace-nowrap"
                            >
                              Trigger Chance
                            </label>
                            <input
                              id="title-mod-chance"
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={matchOptions.modifierChance}
                              onChange={(e) =>
                                setMatchOptions((prev) => ({
                                  ...prev,
                                  modifierChance: Number(e.target.value),
                                }))
                              }
                              className="flex-1 accent-orange-500 cursor-pointer h-1.5"
                            />
                            <span className="font-mono-num text-xs font-semibold text-amber-300 w-9 text-right">
                              {matchOptions.modifierChance}%
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-[10px] text-[#8f8278]">
                            <span>Modifier Pool ({enabledModCount}/6 active)</span>
                            {enabledModCount === 0 && (
                              <span className="text-amber-400">Enable at least 1</span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            {ALL_TOGGLEABLE_MODIFIERS.map((mod) => {
                              const active = matchOptions.enabledModifiers[mod];
                              const meta = MODIFIER_META[mod];
                              return (
                                <button
                                  key={mod}
                                  type="button"
                                  title={meta.description}
                                  onClick={() => toggleModifierKey(mod)}
                                  className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors flex items-center justify-between gap-1.5 cursor-pointer text-left ${
                                    active
                                      ? 'bg-[#1a141c] border-[#4b3830] text-[#f5efe6]'
                                      : 'bg-[#0b080d] border-[#241c1b] text-[#6d625a] hover:text-[#a5988d]'
                                  }`}
                                >
                                  <span className="flex items-center gap-1.5 truncate">
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{
                                        backgroundColor: active ? meta.color : '#3f3632',
                                      }}
                                    />
                                    <span className="truncate">{meta.name}</span>
                                  </span>
                                  <span className="font-mono-num text-[9px] shrink-0">
                                    {active ? 'ON' : 'OFF'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onQuickBotMatch(
                    playerName.trim() || 'Archmage',
                    gameMode,
                    targetScore,
                    cloneMatchOptions(),
                    maxPlayers
                  )
                }
                className={`mt-4 w-full py-3 px-4 text-white font-semibold text-sm rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                  gameMode === 'felhound'
                    ? 'bg-purple-600 hover:bg-purple-500 active:bg-purple-700'
                    : 'bg-orange-600 hover:bg-orange-500 active:bg-orange-700'
                }`}
              >
                <Swords className="w-4 h-4 shrink-0" />
                <span>
                  {gameMode === 'felhound'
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
                    ? `Creates a ${maxPlayers}-player ${modeDisplayName} lobby (first to ${targetScore} ${gameMode === 'warlock' ? 'kills' : 'wins'}). You can adjust mode, player count, modifiers, bots, or your custom avatar inside the lobby.`
                    : 'Enter the host lobby name and password to connect directly over WebRTC DataChannels — your custom avatar syncs automatically to peers.'}
                </p>
              </div>

              <button
                type="submit"
                className="mt-4 w-full py-3 px-4 bg-[#241b1a] hover:bg-[#322421] border border-orange-500/40 text-amber-100 font-semibold text-sm rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>
                  {lobbyAction === 'create'
                    ? `Create ${gameMode === 'felhound' ? 'Felhound' : gameMode === 'lms' ? 'LMS' : 'Warlock'} Lobby (${maxPlayers}P)`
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
                  <div className="font-semibold text-[#f5efe6]">Skills &amp; Custom Modifiers</div>
                  <p className="mt-0.5 leading-relaxed">
                    Optional Warlock Skills (Stealth, Ice Block, Root Orb, Blink) and customizable round modifiers: Meteor Shower, Sudden Death, Lava Balls, Felhound Hunt, Shadow Bushes, and Mayhem (2 at once). Self-deaths cost -1 point.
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
