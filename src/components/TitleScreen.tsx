import React, { useState } from 'react';
import { Flame, Shield, Swords, Users, Volume2, VolumeX, Zap } from 'lucide-react';
import { GameMode } from '../game/types';

const KEYART_SRC = `${import.meta.env.BASE_URL}src/assets/images/warlock_arena_keyart_1795950260634.jpg`;

interface TitleScreenProps {
  muted: boolean;
  onToggleMute: () => void;
  onQuickBotMatch: (playerName: string, gameMode: GameMode, targetScore: number) => void;
  onCreateLobby: (
    playerName: string,
    lobbyName: string,
    password: string,
    gameMode: GameMode,
    targetScore: number
  ) => void;
  onJoinLobby: (playerName: string, lobbyName: string, password: string) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  muted,
  onToggleMute,
  onQuickBotMatch,
  onCreateLobby,
  onJoinLobby,
}) => {
  const [lobbyAction, setLobbyAction] = useState<'create' | 'join'>('create');
  const [gameMode, setGameMode] = useState<GameMode>('warlock');
  const [playerName, setPlayerName] = useState('Archmage');
  const [lobbyName, setLobbyName] = useState('caldera-01');
  const [password, setPassword] = useState('');
  const [targetScore, setTargetScore] = useState(10);
  const [showGuide, setShowGuide] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSelectGameMode = (nextMode: GameMode) => {
    setGameMode(nextMode);
    setTargetScore(nextMode === 'felhound' ? 3 : 10);
  };

  const scorePresets = gameMode === 'felhound' ? [2, 3, 5, 7] : [5, 10, 15, 20];
  const scoreUnitLabel = gameMode === 'felhound' ? 'Rounds to Win' : 'Kills to Win';

  const handleLobbySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lobbyName.trim()) return;
    if (lobbyAction === 'create') {
      onCreateLobby(
        playerName.trim() || 'Host Warlock',
        lobbyName.trim(),
        password.trim(),
        gameMode,
        targetScore
      );
    } else {
      onJoinLobby(playerName.trim() || 'Guest Warlock', lobbyName.trim(), password.trim());
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e0b0f] select-none flex flex-col justify-between">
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

      {/* Top utility corner */}
      <div className="relative z-10 flex items-center justify-between px-8 pt-6">
        <div className="text-xs text-[#b8aca0] tracking-wide">
          Serverless WebRTC Arena · 2–4 Players · Static Browser Build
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
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-4">
        {/* Bespoke SVG Title Lockup */}
        <div className="mb-5 text-center flex flex-col items-center">
          <svg
            viewBox="0 0 640 108"
            className="w-full max-w-[540px] h-auto drop-shadow-[0_6px_28px_rgba(234,88,12,0.45)]"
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

        {/* Mode Selector Strip (applies cleanly to both Solo vs 3 Bots and Create Lobby) */}
        <div className="mb-4 flex items-center gap-1 p-1 bg-[#141017]/95 border border-[#3a2a24] rounded-md">
          <button
            type="button"
            onClick={() => handleSelectGameMode('warlock')}
            className={`px-4 py-2 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
              gameMode === 'warlock'
                ? 'bg-orange-600/30 text-amber-200 border border-orange-500/60'
                : 'text-[#a5988d] hover:text-[#f5efe6] border border-transparent'
            }`}
          >
            Warlock Arena
          </button>
          <button
            type="button"
            onClick={() => handleSelectGameMode('felhound')}
            className={`px-4 py-2 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
              gameMode === 'felhound'
                ? 'bg-purple-600/30 text-purple-200 border border-purple-400/60'
                : 'text-[#a5988d] hover:text-[#f5efe6] border border-transparent'
            }`}
          >
            Hungry Hungry Felhound
          </button>
        </div>

        {/* Two-column crisp obsidian panel */}
        <div className="w-full max-w-[820px] grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
          {/* Dominant Primary Action: Solo vs 3 Bots */}
          <div className="md:col-span-5 bg-[#141017]/95 border border-[#3a2a24] rounded-lg p-6 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#f5efe6] tracking-wide">
                Skirmish vs 3 Bots
              </h2>
              <p className="mt-1.5 text-xs text-[#b2a69c] leading-relaxed">
                {gameMode === 'felhound'
                  ? 'Standalone Hungry Hungry Felhound against 3 AI bots. Kite the hound, pass the ball, last warlock standing wins each round.'
                  : 'Classic 4-warlock lava arena against 3 moderately skilled AI bots with between-round upgrades.'}
              </p>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs text-[#a5988d] mb-1.5" htmlFor="solo-name">
                    Warlock Name
                  </label>
                  <input
                    id="solo-name"
                    type="text"
                    maxLength={16}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#0d0a10] border border-[#332724] rounded-md text-[#f5efe6] focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#a5988d] mb-1.5">
                    {scoreUnitLabel}
                  </label>
                  <div className="flex items-center gap-2">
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
            </div>

            <button
              type="button"
              onClick={() =>
                onQuickBotMatch(playerName.trim() || 'Archmage', gameMode, targetScore)
              }
              className={`mt-5 w-full py-3 px-4 text-white font-semibold text-sm rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                gameMode === 'felhound'
                  ? 'bg-purple-600 hover:bg-purple-500 active:bg-purple-700'
                  : 'bg-orange-600 hover:bg-orange-500 active:bg-orange-700'
              }`}
            >
              <Swords className="w-4 h-4 shrink-0" />
              <span>
                {gameMode === 'felhound' ? 'Play Felhound vs 3 Bots' : 'Play Warlock vs 3 Bots'}
              </span>
            </button>
          </div>

          {/* Peer-to-Peer Lobby Form (Name + Password, Zero Backend) */}
          <form
            onSubmit={handleLobbySubmit}
            className="md:col-span-7 bg-[#141017]/95 border border-[#3a2a24] rounded-lg p-6 flex flex-col justify-between"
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

              <p className="mt-3 text-xs text-[#9e9186] leading-relaxed">
                {lobbyAction === 'create'
                  ? `Creates a ${gameMode === 'felhound' ? 'Hungry Hungry Felhound' : 'Warlock Arena'} lobby (first to ${targetScore} ${gameMode === 'felhound' ? 'wins' : 'kills'}). You can also switch modes or add bots inside the lobby.`
                  : 'Enter the host lobby name and password to connect directly over WebRTC DataChannels — no backend server needed.'}
              </p>
            </div>

            <button
              type="submit"
              className="mt-5 w-full py-3 px-4 bg-[#241b1a] hover:bg-[#322421] border border-orange-500/40 text-amber-100 font-semibold text-sm rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>
                {lobbyAction === 'create'
                  ? `Create ${gameMode === 'felhound' ? 'Felhound' : 'Warlock'} Lobby`
                  : 'Join Private Lobby'}
              </span>
            </button>
          </form>
        </div>

        {/* Optional concise rules drawer */}
        {showGuide && (
          <div className="mt-4 w-full max-w-[820px] bg-[#141017]/95 border border-[#3a2a24] rounded-lg px-5 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#c7bbb0]">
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
                  Your reflex Reflect Shield redirects fireballs (or Felhound ball passes) toward your cursor. Dashing while reflecting supercharges speed and clash dominance.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Zap className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#f5efe6]">Hungry Hungry Felhound</div>
                <p className="mt-0.5 leading-relaxed">
                  Playable standalone (first to 3 round wins) or as a Warlock draw tiebreaker. Kite the accelerating hound in circles and pass the ball (LMB) to survive.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Single flat control-hint line */}
      <footer className="relative z-10 pb-5 px-6 text-center text-xs text-[#a5988d] tracking-wide font-mono-num">
        WASD Move · LMB Fireball / Pass Ball · Space Dash · RMB / E Reflect Shield · Esc Pause
      </footer>
    </div>
  );
};
