import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud, HudState } from './components/GameHud';
import { LobbyOverlay } from './components/LobbyOverlay';
import { MatchOverModal, PauseModal } from './components/MatchOverModal';
import { ShopOverlay } from './components/ShopOverlay';
import { SkillSelectOverlay } from './components/SkillSelectOverlay';
import { TitleScreen } from './components/TitleScreen';
import { loadSavedAvatar, saveCustomAvatar } from './game/avatar';
import {
  BOT_NAMES,
  createDefaultMatchOptions,
  FIXED_DT,
  PLAYER_PALETTES,
} from './game/constants';
import { WarlockEngine } from './game/engine';
import { LobbySyncPayload, P2PNetworkManager } from './game/network';
import {
  buildLobbyInviteUrl,
  clearLobbyInviteFromUrl,
  loadSavedPlayerName,
  parseLobbyInviteFromUrl,
  sanitizePlayerName,
  savePlayerName,
} from './game/profile';
import { WarlockRenderer } from './game/renderer';
import { sound } from './game/sound';
import {
  GameMode,
  GamePhase,
  LobbyMember,
  MatchOptions,
  PlayerCountOption,
  PlayerInput,
  SkillKey,
  UpgradeKey,
} from './game/types';

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);

  // Lobby state
  const [lobbyName, setLobbyName] = useState('');
  const [lobbyPassword, setLobbyPassword] = useState('');
  const [isHost, setIsHost] = useState(true);
  const [isSoloMode, setIsSoloMode] = useState(true);
  const [lobbyStatus, setLobbyStatus] = useState('');
  const [lobbyMembers, setLobbyMembers] = useState<LobbyMember[]>([]);
  const [gameMode, setGameMode] = useState<GameMode>('warlock');
  const [maxPlayers, setMaxPlayers] = useState<PlayerCountOption>(4);
  const [targetKills, setTargetKills] = useState(10);
  const [matchOptions, setMatchOptions] = useState<MatchOptions>(() => createDefaultMatchOptions());
  const [playerName, setPlayerName] = useState<string>(() => loadSavedPlayerName());
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => loadSavedAvatar());

  // Throttled HUD & Shop snapshot for React overlays
  const [hud, setHud] = useState<HudState | null>(null);
  const [shopTick, setShopTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WarlockEngine>(new WarlockEngine());
  const rendererRef = useRef<WarlockRenderer>(new WarlockRenderer());
  const netRef = useRef<P2PNetworkManager | null>(null);
  const localPlayerIdRef = useRef<string>('solo-player');
  const playerNameRef = useRef<string>(playerName);
  const avatarUrlRef = useRef<string | null>(avatarUrl);
  const isSoloRef = useRef<boolean>(true);
  const isHostRef = useRef<boolean>(true);
  const phaseRef = useRef<GamePhase>('TITLE');
  const lastSoloMembersRef = useRef<LobbyMember[]>([]);
  const lastTargetKillsRef = useRef<number>(10);
  const lastGameModeRef = useRef<GameMode>('warlock');
  const lastMaxPlayersRef = useRef<PlayerCountOption>(4);
  const lastMatchOptionsRef = useRef<MatchOptions>(createDefaultMatchOptions());

  // Input refs
  const heldKeysRef = useRef<Set<string>>(new Set());
  const mouseScreenRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const mouseLeftHeldRef = useRef<boolean>(false);
  const actionBufferRef = useRef<{ fire: number; dash: number; shield: number; skill: number }>({
    fire: 0,
    dash: 0,
    shield: 0,
    skill: 0,
  });

  const syncPhase = useCallback((next: GamePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const handleChangePlayerName = useCallback((nextName: string) => {
    const capped = nextName.slice(0, 16);
    playerNameRef.current = capped;
    setPlayerName(capped);
    savePlayerName(capped);
    netRef.current?.setLocalName(capped);
  }, []);

  const handleChangeAvatar = useCallback((nextUrl: string | null) => {
    avatarUrlRef.current = nextUrl;
    setAvatarUrl(nextUrl);
    saveCustomAvatar(nextUrl);
    netRef.current?.setLocalAvatar(nextUrl);
    engineRef.current.setPlayerAvatar(localPlayerIdRef.current, nextUrl);
  }, []);

  const refreshHudFromEngine = useCallback(() => {
    const engine = engineRef.current;
    const pct = Math.max(
      0,
      Math.min(100, Math.round((engine.arenaRadius / Math.max(1, engine.arenaMaxRadius)) * 100))
    );
    const holderId = engine.ball?.holderId ?? null;
    const holder = holderId ? engine.players.find((p) => p.id === holderId) : null;
    setHud({
      gameMode: engine.gameMode,
      phase: engine.phase,
      roundNumber: engine.roundNumber,
      targetKills: engine.targetKills,
      activeModifiers: [...engine.activeModifiers],
      mayhemTriggered: engine.mayhemTriggered,
      isTiebreakerRound: engine.isTiebreakerRound,
      skillsEnabled: engine.skillsEnabled,
      arenaPercent: pct,
      felhoundSpeed: engine.felhound ? Math.round(engine.felhound.speed) : 0,
      felhoundBaseSpeed: engine.felhound ? Math.round(engine.felhound.baseSpeed) : 0,
      ballHolderId: holderId,
      ballHolderName: holder?.name ?? null,
      bannerText: engine.bannerText,
      bannerSubtext: engine.bannerSubtext,
      players: engine.players.map((p) => ({ ...p, upgrades: { ...p.upgrades } })),
      localPlayerId: localPlayerIdRef.current,
      killFeed: [...engine.killFeed],
    });
    if (engine.phase !== phaseRef.current && phaseRef.current !== 'TITLE' && phaseRef.current !== 'LOBBY') {
      syncPhase(engine.phase);
    }
    if (engine.phase === 'SHOP' || engine.phase === 'SKILL_SELECT') {
      setShopTick((t) => t + 1);
    }
  }, [syncPhase]);

  // Initialize P2P Network Manager once
  useEffect(() => {
    const net = new P2PNetworkManager({
      onLobbyUpdate: (payload: LobbySyncPayload) => {
        setLobbyMembers(payload.members);
        setGameMode(payload.gameMode ?? 'warlock');
        setMaxPlayers(payload.maxPlayers ?? 4);
        setTargetKills(payload.targetKills);
        setMatchOptions(payload.matchOptions ?? createDefaultMatchOptions());
      },
      onMatchStart: (payload: LobbySyncPayload) => {
        const engine = engineRef.current;
        const mode = payload.gameMode ?? 'warlock';
        const cap: PlayerCountOption = payload.maxPlayers ?? 4;
        const options: MatchOptions = payload.matchOptions ?? createDefaultMatchOptions();
        isSoloRef.current = false;
        setIsSoloMode(false);
        setPaused(false);
        setGameMode(mode);
        setMaxPlayers(cap);
        setMatchOptions(options);
        lastSoloMembersRef.current = payload.members;
        lastTargetKillsRef.current = payload.targetKills;
        lastGameModeRef.current = mode;
        lastMaxPlayersRef.current = cap;
        lastMatchOptionsRef.current = options;

        if (net.isHost) {
          engine.isRemoteClient = false;
          engine.initMatch(payload.members, payload.targetKills, 2, mode, options, cap);
        } else {
          engine.isRemoteClient = true;
          engine.initMatch(payload.members, payload.targetKills, 0, mode, options, cap);
        }
        // Apply any cached custom peer avatars (transferred over the chunked avatar channel)
        for (const m of payload.members) {
          const cached = net.getAvatar(m.id);
          if (cached) {
            engine.setPlayerAvatar(m.id, cached);
          }
        }
        if (avatarUrlRef.current) {
          engine.setPlayerAvatar(localPlayerIdRef.current, avatarUrlRef.current);
        }
        syncPhase(engine.phase);
        refreshHudFromEngine();
      },
      onSnapshot: (snap) => {
        const engine = engineRef.current;
        if (!engine.isRemoteClient) return;
        const cues = engine.applySnapshot(snap);
        for (const cue of cues) {
          sound.play(cue);
        }
        if (snap.phase !== phaseRef.current) {
          syncPhase(snap.phase);
        }
      },
      onRemoteInput: (peerId, input) => {
        engineRef.current.setRemoteInput(peerId, input);
      },
      onShopBuy: (peerId, key) => {
        engineRef.current.purchaseUpgrade(peerId, key);
      },
      onShopReady: (peerId, ready) => {
        engineRef.current.setShopReady(peerId, ready);
      },
      onSkillSelect: (peerId, skill) => {
        engineRef.current.selectSkill(peerId, skill);
      },
      onAvatarUpdate: (playerId, url) => {
        engineRef.current.setPlayerAvatar(playerId, url);
      },
      onStatusChange: (status) => {
        setLobbyStatus(status);
      },
      onRoleChange: (nextIsHost) => {
        isHostRef.current = nextIsHost;
        setIsHost(nextIsHost);
      },
    });

    netRef.current = net;

    const tryAutoJoinFromUrl = () => {
      const invite = parseLobbyInviteFromUrl();
      if (!invite) return;
      if (
        phaseRef.current === 'LOBBY' &&
        net.lobbyName.trim().toLowerCase() === invite.lobbyName.trim().toLowerCase() &&
        net.lobbyPassword === invite.password.trim()
      ) {
        return;
      }
      isSoloRef.current = false;
      isHostRef.current = false;
      setIsSoloMode(false);
      setIsHost(false);
      setLobbyName(invite.lobbyName);
      setLobbyPassword(invite.password);
      localPlayerIdRef.current = net.localId;

      net.connect({
        mode: 'join',
        playerName: sanitizePlayerName(playerNameRef.current) || 'Warlock',
        lobbyName: invite.lobbyName,
        password: invite.password,
        gameMode: 'warlock',
        targetKills: 10,
        avatarUrl: avatarUrlRef.current,
      });
      syncPhase('LOBBY');
    };

    tryAutoJoinFromUrl();
    window.addEventListener('hashchange', tryAutoJoinFromUrl);

    return () => {
      window.removeEventListener('hashchange', tryAutoJoinFromUrl);
      net.disconnect();
    };
  }, [refreshHudFromEngine, syncPhase]);

  // Quick Solo vs Bots (supports 4P, 6P, and 8P in Warlock Arena, Last Man Standing, and Felhound!)
  const handleQuickBotMatch = useCallback(
    (
      nextPlayerName: string,
      mode: GameMode,
      scoreGoal: number,
      options: MatchOptions,
      capacity: PlayerCountOption
    ) => {
      sound.unlock();
      netRef.current?.disconnect();
      isSoloRef.current = true;
      isHostRef.current = true;
      setIsSoloMode(true);
      setIsHost(true);
      setPaused(false);
      setGameMode(mode);
      setMaxPlayers(capacity);
      setTargetKills(scoreGoal);
      setMatchOptions(options);
      localPlayerIdRef.current = 'solo-human';

      const botCount = Math.max(1, capacity - 1);
      const members: LobbyMember[] = [
        {
          id: 'solo-human',
          name: nextPlayerName,
          isHost: true,
          isBot: false,
          color: PLAYER_PALETTES[0].color,
          slotIndex: 0,
          connected: true,
          avatarUrl: avatarUrlRef.current ?? undefined,
        },
        ...Array.from({ length: botCount }).map((_, i) => ({
          id: `bot-${i + 1}`,
          name: `${BOT_NAMES[i % BOT_NAMES.length]} (Bot)`,
          isHost: false,
          isBot: true,
          color: PLAYER_PALETTES[(i + 1) % PLAYER_PALETTES.length].color,
          slotIndex: i + 1,
          connected: true,
        })),
      ];

      lastSoloMembersRef.current = members;
      lastTargetKillsRef.current = scoreGoal;
      lastGameModeRef.current = mode;
      lastMaxPlayersRef.current = capacity;
      lastMatchOptionsRef.current = options;

      const engine = engineRef.current;
      engine.isRemoteClient = false;
      engine.initMatch(members, scoreGoal, 0, mode, options, capacity);
      syncPhase(engine.phase);
      refreshHudFromEngine();
    },
    [refreshHudFromEngine, syncPhase]
  );

  const handleCreateLobby = useCallback(
    (
      nextPlayerName: string,
      name: string,
      password: string,
      mode: GameMode,
      scoreGoal: number,
      options: MatchOptions,
      capacity: PlayerCountOption
    ) => {
      sound.unlock();
      const net = netRef.current;
      if (!net) return;
      const cleanName = sanitizePlayerName(nextPlayerName) || 'Host Warlock';
      savePlayerName(cleanName);
      isSoloRef.current = false;
      isHostRef.current = true;
      setIsSoloMode(false);
      setIsHost(true);
      setLobbyName(name);
      setLobbyPassword(password);
      setGameMode(mode);
      setMaxPlayers(capacity);
      setTargetKills(scoreGoal);
      setMatchOptions(options);
      localPlayerIdRef.current = net.localId;

      try {
        const inviteHash = new URL(buildLobbyInviteUrl(name, password)).hash;
        window.history.replaceState(null, '', window.location.pathname + window.location.search + inviteHash);
      } catch {
        // Ignore history restrictions
      }

      net.connect({
        mode: 'create',
        playerName: cleanName,
        lobbyName: name,
        password,
        gameMode: mode,
        maxPlayers: capacity,
        targetKills: scoreGoal,
        matchOptions: options,
        avatarUrl: avatarUrlRef.current,
      });
      syncPhase('LOBBY');
    },
    [syncPhase]
  );

  const handleJoinLobby = useCallback(
    (nextPlayerName: string, name: string, password: string) => {
      sound.unlock();
      const net = netRef.current;
      if (!net) return;
      const cleanName = sanitizePlayerName(nextPlayerName) || 'Guest Warlock';
      savePlayerName(cleanName);
      isSoloRef.current = false;
      isHostRef.current = false;
      setIsSoloMode(false);
      setIsHost(false);
      setLobbyName(name);
      setLobbyPassword(password);
      localPlayerIdRef.current = net.localId;

      try {
        const inviteHash = new URL(buildLobbyInviteUrl(name, password)).hash;
        window.history.replaceState(null, '', window.location.pathname + window.location.search + inviteHash);
      } catch {
        // Ignore history restrictions
      }

      net.connect({
        mode: 'join',
        playerName: cleanName,
        lobbyName: name,
        password,
        gameMode: 'warlock',
        targetKills: 10,
        avatarUrl: avatarUrlRef.current,
      });
      syncPhase('LOBBY');
    },
    [syncPhase]
  );

  const handleReturnToTitle = useCallback(() => {
    netRef.current?.disconnect();
    clearLobbyInviteFromUrl();
    engineRef.current.isPaused = false;
    setPaused(false);
    syncPhase('TITLE');
  }, [syncPhase]);

  const handlePlayAgain = useCallback(() => {
    sound.unlock();
    const members = lastSoloMembersRef.current.map((m) =>
      m.id === 'solo-human' ? { ...m, avatarUrl: avatarUrlRef.current ?? undefined } : m
    );
    const scoreGoal = lastTargetKillsRef.current;
    const mode = lastGameModeRef.current;
    const capacity = lastMaxPlayersRef.current;
    const options = lastMatchOptionsRef.current;
    if (isSoloRef.current) {
      const engine = engineRef.current;
      engine.isRemoteClient = false;
      engine.initMatch(members, scoreGoal, 0, mode, options, capacity);
      syncPhase(engine.phase);
      refreshHudFromEngine();
    } else if (netRef.current?.isHost) {
      netRef.current.startMatch();
    }
  }, [refreshHudFromEngine, syncPhase]);

  const handleSelectSkill = useCallback(
    (skill: SkillKey) => {
      sound.unlock();
      const engine = engineRef.current;
      if (!engine.isRemoteClient) {
        if (engine.selectSkill(localPlayerIdRef.current, skill)) {
          sound.play('buy');
          refreshHudFromEngine();
        }
      } else {
        netRef.current?.sendSkillSelect(skill);
        sound.play('buy');
      }
    },
    [refreshHudFromEngine]
  );

  const handleBuyUpgrade = useCallback(
    (key: UpgradeKey) => {
      sound.unlock();
      const engine = engineRef.current;
      if (!engine.isRemoteClient) {
        if (engine.purchaseUpgrade(localPlayerIdRef.current, key)) {
          sound.play('buy');
          refreshHudFromEngine();
        }
      } else {
        netRef.current?.sendShopBuy(key);
        sound.play('buy');
      }
    },
    [refreshHudFromEngine]
  );

  const handleToggleShopReady = useCallback(() => {
    sound.unlock();
    const engine = engineRef.current;
    const local = engine.players.find((p) => p.id === localPlayerIdRef.current);
    const nextReady = !(local?.shopReady ?? false);
    if (!engine.isRemoteClient) {
      engine.setShopReady(localPlayerIdRef.current, nextReady);
      refreshHudFromEngine();
    } else {
      netRef.current?.sendShopReady(nextReady);
    }
  }, [refreshHudFromEngine]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sound.setMuted(next);
      return next;
    });
  }, []);

  const handleOpenPause = useCallback(() => {
    if (phaseRef.current !== 'PLAYING' && phaseRef.current !== 'FELHOUND') return;
    setPaused((prev) => {
      const next = !prev;
      if (isSoloRef.current) {
        engineRef.current.isPaused = next;
      }
      return next;
    });
  }, []);

  const handleTriggerFelhoundTest = useCallback(() => {
    if (!isSoloRef.current) return;
    engineRef.current.isPaused = false;
    setPaused(false);
    engineRef.current.startFelhoundTiebreaker();
    syncPhase('FELHOUND');
    refreshHudFromEngine();
  }, [refreshHudFromEngine, syncPhase]);

  // Global keyboard & pointer listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      const code = e.code;
      if (code === 'Escape') {
        if (phaseRef.current === 'PLAYING' || phaseRef.current === 'FELHOUND') {
          e.preventDefault();
          handleOpenPause();
        }
        return;
      }

      if (phaseRef.current !== 'PLAYING' && phaseRef.current !== 'FELHOUND') {
        return;
      }

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }

      const alreadyHeld = heldKeysRef.current.has(code);
      heldKeysRef.current.add(code);

      if (!alreadyHeld) {
        const now = performance.now();
        if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          actionBufferRef.current.dash = now + 110;
        } else if (code === 'KeyE') {
          actionBufferRef.current.shield = now + 110;
        } else if (code === 'KeyQ' || code === 'KeyR' || code === 'KeyF') {
          actionBufferRef.current.skill = now + 110;
        } else if (code === 'KeyJ') {
          actionBufferRef.current.fire = now + 110;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current.delete(e.code);
    };

    const onBlur = () => {
      heldKeysRef.current.clear();
      mouseLeftHeldRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleOpenPause]);

  // Isolated 60Hz fixed-timestep simulation + requestAnimationFrame render loop
  useEffect(() => {
    const isCanvasActive =
      phase === 'SKILL_SELECT' ||
      phase === 'PLAYING' ||
      phase === 'FELHOUND' ||
      phase === 'SHOP' ||
      phase === 'MATCH_OVER';
    if (!isCanvasActive) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cssW = window.innerWidth;
    let cssH = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cssW = window.innerWidth;
      cssH = window.innerHeight;
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseScreenRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onMouseDown = (e: MouseEvent) => {
      if (phaseRef.current !== 'PLAYING' && phaseRef.current !== 'FELHOUND') return;
      sound.unlock();
      const now = performance.now();
      if (e.button === 0) {
        mouseLeftHeldRef.current = true;
        actionBufferRef.current.fire = now + 110;
      } else if (e.button === 2) {
        actionBufferRef.current.shield = now + 110;
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) mouseLeftHeldRef.current = false;
    };
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('contextmenu', onContextMenu);

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let hudTimer = 0;
    let snapTickCounter = 0;

    const buildLocalInput = (): PlayerInput => {
      const keys = heldKeysRef.current;
      let moveX = 0;
      let moveY = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;

      const worldAim = rendererRef.current.screenToWorld(
        mouseScreenRef.current.x || cssW * 0.5,
        mouseScreenRef.current.y || cssH * 0.5,
        cssW,
        cssH,
        engineRef.current.arenaMaxRadius
      );

      const now = performance.now();
      const fire = mouseLeftHeldRef.current || now <= actionBufferRef.current.fire;
      const dash = now <= actionBufferRef.current.dash;
      const shield = now <= actionBufferRef.current.shield;
      const skill = now <= actionBufferRef.current.skill;

      if (dash) actionBufferRef.current.dash = 0;
      if (shield) actionBufferRef.current.shield = 0;
      if (skill) actionBufferRef.current.skill = 0;
      if (!mouseLeftHeldRef.current && fire) actionBufferRef.current.fire = 0;

      return {
        moveX,
        moveY,
        aimX: worldAim.x,
        aimY: worldAim.y,
        fire,
        dash,
        shield,
        skill,
      };
    };

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const clampedDt = Math.min(Math.max(rawDt, 0), 0.05);
      accumulator += clampedDt;

      const engine = engineRef.current;
      const net = netRef.current;

      while (accumulator >= FIXED_DT) {
        const input = buildLocalInput();
        engine.step(localPlayerIdRef.current, input);

        const cues = engine.drainSoundCues();
        for (const cue of cues) {
          sound.play(cue);
        }

        if (!isSoloRef.current && net) {
          if (isHostRef.current) {
            snapTickCounter++;
            const snapInterval = engine.players.length > 4 ? 3 : 2;
            if (snapTickCounter % snapInterval === 0 || cues.length > 0) {
              net.sendSnapshot(engine.createSnapshot(cues));
            }
          } else {
            net.sendInput(input);
          }
        }

        accumulator -= FIXED_DT;
      }

      rendererRef.current.render(ctx, engine, cssW, cssH, localPlayerIdRef.current, now / 1000);

      hudTimer += clampedDt;
      if (hudTimer >= 0.055) {
        hudTimer = 0;
        refreshHudFromEngine();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
    };
  }, [phase, refreshHudFromEngine]);

  if (phase === 'TITLE') {
    return (
      <TitleScreen
        muted={muted}
        playerName={playerName}
        onChangePlayerName={handleChangePlayerName}
        avatarUrl={avatarUrl}
        onChangeAvatar={handleChangeAvatar}
        onToggleMute={handleToggleMute}
        onQuickBotMatch={handleQuickBotMatch}
        onCreateLobby={handleCreateLobby}
        onJoinLobby={handleJoinLobby}
      />
    );
  }

  if (phase === 'LOBBY') {
    return (
      <LobbyOverlay
        lobbyName={lobbyName}
        inviteUrl={buildLobbyInviteUrl(lobbyName, lobbyPassword)}
        isHost={isHost}
        statusText={lobbyStatus}
        members={lobbyMembers}
        maxPlayers={maxPlayers}
        localPlayerId={localPlayerIdRef.current}
        playerName={playerName}
        onChangePlayerName={handleChangePlayerName}
        gameMode={gameMode}
        targetKills={targetKills}
        matchOptions={matchOptions}
        avatarUrl={avatarUrl}
        onChangeAvatar={handleChangeAvatar}
        onChangeGameMode={(m) => netRef.current?.setGameMode(m)}
        onChangeMaxPlayers={(c) => netRef.current?.setMaxPlayers(c)}
        onChangeTargetKills={(kills) => netRef.current?.setTargetKills(kills)}
        onChangeMatchOptions={(opts) => netRef.current?.setMatchOptions(opts)}
        onAddBot={() => netRef.current?.addBot()}
        onFillAllBots={() => netRef.current?.fillAllBots()}
        onRemoveBot={(id) => netRef.current?.removeBot(id)}
        onStartMatch={() => netRef.current?.startMatch()}
        onLeave={handleReturnToTitle}
      />
    );
  }

  const engine = engineRef.current;
  void shopTick;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e0b0f]">
      <canvas ref={canvasRef} className="block w-full h-full cursor-crosshair" />

      {phase === 'SKILL_SELECT' && (
        <SkillSelectOverlay
          skillSelectTimer={engine.skillSelectTimer}
          players={engine.players}
          localPlayerId={localPlayerIdRef.current}
          onSelectSkill={handleSelectSkill}
        />
      )}

      {hud && (phase === 'PLAYING' || phase === 'FELHOUND') && (
        <GameHud
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenPause={handleOpenPause}
        />
      )}

      {phase === 'SHOP' && (
        <ShopOverlay
          gameMode={engine.gameMode}
          roundSummary={engine.roundSummary}
          shopTimer={engine.shopTimer}
          players={engine.players}
          localPlayerId={localPlayerIdRef.current}
          targetKills={engine.targetKills}
          onBuyUpgrade={handleBuyUpgrade}
          onToggleReady={handleToggleShopReady}
        />
      )}

      {paused && (phase === 'PLAYING' || phase === 'FELHOUND') && (
        <PauseModal
          isSoloMode={isSoloMode}
          gameMode={engine.gameMode}
          onResume={handleOpenPause}
          onTriggerFelhoundTest={handleTriggerFelhoundTest}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {phase === 'MATCH_OVER' && (
        <MatchOverModal
          gameMode={engine.gameMode}
          players={engine.players}
          winnerId={engine.matchWinnerId}
          targetKills={engine.targetKills}
          summary={engine.roundSummary}
          isHostOrSolo={isSoloMode || isHost}
          onPlayAgain={handlePlayAgain}
          onReturnToTitle={handleReturnToTitle}
        />
      )}
    </div>
  );
}
