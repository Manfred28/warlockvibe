import { normalizeMatchOptions } from './constants';
import { createDefaultSacrifices, normalizeSacrifices } from './rules';
import { MatchOptions, PlayerSacrifices } from './types';

const PLAYER_NAME_STORAGE_KEY = 'warlock-caldera-player-name-v1';
const MODIFIER_PRESETS_STORAGE_KEY = 'warlock-caldera-modifier-presets-v1';
const PLAYER_SACRIFICES_STORAGE_KEY = 'warlock-caldera-sacrifices-v1';
export const DEFAULT_PLAYER_NAME = 'Archmage';
export const MAX_PLAYER_NAME_LENGTH = 16;
export const MAX_PRESET_NAME_LENGTH = 24;

export interface ModifierPreset {
  id: string;
  name: string;
  options: MatchOptions;
  updatedAt: number;
}

export function sanitizePresetName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_PRESET_NAME_LENGTH);
}

export function cloneMatchOptions(options: MatchOptions): MatchOptions {
  return normalizeMatchOptions({
    ...options,
    enabledModifiers: { ...options.enabledModifiers },
    enabledChaosMutators: { ...options.enabledChaosMutators },
    enabledPowerups: { ...options.enabledPowerups },
    enabledSkills: { ...options.enabledSkills },
    enabledEscalationCards: { ...options.enabledEscalationCards },
  });
}

export function matchOptionsEqual(a: MatchOptions, b: MatchOptions): boolean {
  const na = normalizeMatchOptions(a);
  const nb = normalizeMatchOptions(b);
  if (
    na.modifiersEnabled !== nb.modifiersEnabled ||
    na.modifierChance !== nb.modifierChance ||
    na.chaosMutatorsEnabled !== nb.chaosMutatorsEnabled ||
    na.chaosMutatorChance !== nb.chaosMutatorChance ||
    na.powerupsEnabled !== nb.powerupsEnabled ||
    na.skillsEnabled !== nb.skillsEnabled ||
    na.underdogMode !== nb.underdogMode ||
    na.rebalance1v1 !== nb.rebalance1v1 ||
    na.botDifficulty !== nb.botDifficulty
  ) {
    return false;
  }
  for (const k of Object.keys(na.enabledModifiers) as Array<keyof typeof na.enabledModifiers>) {
    if (na.enabledModifiers[k] !== nb.enabledModifiers[k]) return false;
  }
  for (const k of Object.keys(na.enabledChaosMutators) as Array<keyof typeof na.enabledChaosMutators>) {
    if (na.enabledChaosMutators[k] !== nb.enabledChaosMutators[k]) return false;
  }
  for (const k of Object.keys(na.enabledPowerups) as Array<keyof typeof na.enabledPowerups>) {
    if (na.enabledPowerups[k] !== nb.enabledPowerups[k]) return false;
  }
  for (const k of Object.keys(na.enabledSkills) as Array<keyof typeof na.enabledSkills>) {
    if (na.enabledSkills[k] !== nb.enabledSkills[k]) return false;
  }
  for (const k of Object.keys(na.enabledEscalationCards) as Array<keyof typeof na.enabledEscalationCards>) {
    if (na.enabledEscalationCards[k] !== nb.enabledEscalationCards[k]) return false;
  }
  return true;
}

export function loadModifierPresets(): ModifierPreset[] {
  try {
    const raw = window.localStorage.getItem(MODIFIER_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: ModifierPreset[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const name = sanitizePresetName(String(item.name ?? ''));
      if (!name) continue;
      out.push({
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id
            : `preset-${Math.random().toString(36).slice(2, 9)}`,
        name,
        options: normalizeMatchOptions(item.options),
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveModifierPresets(presets: ModifierPreset[]): void {
  try {
    window.localStorage.setItem(MODIFIER_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage errors
  }
}

export function createPresetRecord(name: string, options: MatchOptions): ModifierPreset {
  return {
    id: `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: sanitizePresetName(name) || 'Custom Rules',
    options: cloneMatchOptions(options),
    updatedAt: Date.now(),
  };
}

export function loadSavedSacrifices(): PlayerSacrifices {
  try {
    const raw = window.localStorage.getItem(PLAYER_SACRIFICES_STORAGE_KEY);
    if (!raw) return createDefaultSacrifices();
    return normalizeSacrifices(JSON.parse(raw));
  } catch {
    return createDefaultSacrifices();
  }
}

export function savePlayerSacrifices(sacrifices: PlayerSacrifices): void {
  try {
    window.localStorage.setItem(
      PLAYER_SACRIFICES_STORAGE_KEY,
      JSON.stringify(normalizeSacrifices(sacrifices))
    );
  } catch {
    // Ignore storage errors
  }
}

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
