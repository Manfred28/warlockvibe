const PLAYER_NAME_STORAGE_KEY = 'warlock-caldera-player-name-v1';
export const DEFAULT_PLAYER_NAME = 'Archmage';
export const MAX_PLAYER_NAME_LENGTH = 16;

export function sanitizePlayerName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYER_NAME_LENGTH);
}

export function loadSavedPlayerName(): string {
  try {
    const saved = window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
    if (saved) {
      const clean = sanitizePlayerName(saved);
      if (clean.length > 0) return clean;
    }
  } catch {
    // Ignore storage errors (private mode, restricted iframes)
  }
  return DEFAULT_PLAYER_NAME;
}

export function savePlayerName(name: string): void {
  try {
    const clean = sanitizePlayerName(name);
    if (clean.length > 0) {
      window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(PLAYER_NAME_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export interface LobbyInviteParams {
  lobbyName: string;
  password: string;
}

export function buildLobbyInviteUrl(lobbyName: string, password: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set('lobby', lobbyName.trim());
  if (password.trim()) {
    params.set('pw', password.trim());
  }
  return `${base}#${params.toString()}`;
}

export function parseLobbyInviteFromUrl(): LobbyInviteParams | null {
  try {
    const hashRaw = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const hashParams = new URLSearchParams(hashRaw);
    const searchParams = new URLSearchParams(window.location.search);

    const lobby = (hashParams.get('lobby') ?? searchParams.get('lobby') ?? '').trim().slice(0, 28);
    if (!lobby) return null;
    const password = (hashParams.get('pw') ?? searchParams.get('pw') ?? '').trim().slice(0, 32);
    return { lobbyName: lobby, password };
  } catch {
    return null;
  }
}

export function clearLobbyInviteFromUrl(): void {
  try {
    if (window.location.hash.includes('lobby=') || window.location.search.includes('lobby=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('lobby');
      url.searchParams.delete('pw');
      url.hash = '';
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  } catch {
    // Ignore history API restrictions
  }
}
