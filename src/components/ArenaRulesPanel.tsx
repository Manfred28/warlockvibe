import React, { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import {
  ALL_POWERUP_KINDS,
  ALL_SKILL_KEYS,
  ALL_TOGGLEABLE_MODIFIERS,
  isEscalationMode,
  MODIFIER_META,
  POWERUP_META,
  SKILL_DEFS,
  supportsChaosMutators,
} from '../game/constants';
import {
  ALL_CHAOS_MUTATOR_IDS,
  ALL_ESCALATION_CARD_IDS,
  CHAOS_MUTATORS,
  ESCALATION_CARDS,
  ESCALATION_CATEGORY_META,
} from '../game/escalation';
import {
  cloneMatchOptions,
  createPresetRecord,
  loadModifierPresets,
  matchOptionsEqual,
  MAX_PRESET_NAME_LENGTH,
  ModifierPreset,
  sanitizePresetName,
  saveModifierPresets,
} from '../game/profile';
import {
  BotDifficulty,
  ChaosMutatorId,
  EscalationCardCategory,
  EscalationCardId,
  GameMode,
  MatchOptions,
  PowerupKind,
  SkillKey,
  ToggleableModifier,
} from '../game/types';

interface ArenaRulesPanelProps {
  gameMode?: GameMode;
  matchOptions: MatchOptions;
  onChangeMatchOptions: (next: MatchOptions) => void;
  readOnly?: boolean;
  compact?: boolean;
  idPrefix?: string;
}

const BOT_DIFFICULTY_OPTIONS: Array<{ value: BotDifficulty; label: string; hint: string }> = [
  { value: 'easy', label: 'Easy', hint: 'Moderate challenge for casual players · slower human reactions & forgiving aim' },
  { value: 'medium', label: 'Medium', hint: 'Balanced for average players · realistic human reflexes, tracking & parries' },
  { value: 'high', label: 'Hard', hint: 'Sharp reactions, stronger leading & tactical skill usage' },
];

export const ArenaRulesPanel: React.FC<ArenaRulesPanelProps> = ({
  gameMode = 'warlock',
  matchOptions,
  onChangeMatchOptions,
  readOnly = false,
  compact = false,
  idPrefix = 'rules',
}) => {
  const [presets, setPresets] = useState<ModifierPreset[]>(() => loadModifierPresets());
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [presetMode, setPresetMode] = useState<'idle' | 'creating' | 'renaming'>('idle');
  const [draftName, setDraftName] = useState('');
  const [escCategoryFilter, setEscCategoryFilter] = useState<'all' | EscalationCardCategory>('all');

  const isEscMode = isEscalationMode(gameMode);
  const isFelhoundMode = gameMode === 'felhound';
  const showChaosMutators = supportsChaosMutators(gameMode);

  // Auto-detect matching preset when options change externally (e.g. initial load)
  useEffect(() => {
    if (selectedPresetId) {
      const stillExists = presets.some((p) => p.id === selectedPresetId);
      if (!stillExists) {
        setSelectedPresetId('');
      }
    }
  }, [presets, selectedPresetId]);

  const selectedPreset = presets.find((p) => p.id === selectedPresetId) ?? null;
  const isPresetModified = Boolean(
    selectedPreset && !matchOptionsEqual(selectedPreset.options, matchOptions)
  );

  const persistPresets = (next: ModifierPreset[]) => {
    setPresets(next);
    saveModifierPresets(next);
  };

  const updateOptions = (patch: Partial<MatchOptions>) => {
    if (readOnly) return;
    onChangeMatchOptions(
      cloneMatchOptions({
        ...matchOptions,
        ...patch,
        enabledModifiers: patch.enabledModifiers
          ? { ...matchOptions.enabledModifiers, ...patch.enabledModifiers }
          : { ...matchOptions.enabledModifiers },
        enabledPowerups: patch.enabledPowerups
          ? { ...matchOptions.enabledPowerups, ...patch.enabledPowerups }
          : { ...matchOptions.enabledPowerups },
        enabledSkills: patch.enabledSkills
          ? { ...matchOptions.enabledSkills, ...patch.enabledSkills }
          : { ...matchOptions.enabledSkills },
        enabledChaosMutators: patch.enabledChaosMutators
          ? { ...matchOptions.enabledChaosMutators, ...patch.enabledChaosMutators }
          : { ...matchOptions.enabledChaosMutators },
        enabledEscalationCards: patch.enabledEscalationCards
          ? { ...matchOptions.enabledEscalationCards, ...patch.enabledEscalationCards }
          : { ...matchOptions.enabledEscalationCards },
      })
    );
  };

  const toggleModifierKey = (mod: ToggleableModifier) => {
    updateOptions({
      enabledModifiers: {
        ...matchOptions.enabledModifiers,
        [mod]: !matchOptions.enabledModifiers[mod],
      },
    });
  };

  const togglePowerupKey = (kind: PowerupKind) => {
    updateOptions({
      enabledPowerups: {
        ...matchOptions.enabledPowerups,
        [kind]: !matchOptions.enabledPowerups[kind],
      },
    });
  };

  const toggleSkillKey = (skill: SkillKey) => {
    updateOptions({
      enabledSkills: {
        ...matchOptions.enabledSkills,
        [skill]: !matchOptions.enabledSkills[skill],
      },
    });
  };

  const toggleChaosMutatorKey = (id: ChaosMutatorId) => {
    updateOptions({
      enabledChaosMutators: {
        ...matchOptions.enabledChaosMutators,
        [id]: !matchOptions.enabledChaosMutators[id],
      },
    });
  };

  const toggleEscalationCardKey = (id: EscalationCardId) => {
    const currentlyOn = matchOptions.enabledEscalationCards[id] !== false;
    const enabledCount = ALL_ESCALATION_CARD_IDS.filter(
      (cid) => matchOptions.enabledEscalationCards[cid] !== false
    ).length;
    if (currentlyOn && enabledCount <= 3) return;
    updateOptions({
      enabledEscalationCards: {
        ...matchOptions.enabledEscalationCards,
        [id]: !currentlyOn,
      },
    });
  };

  const enableAllEscalationCards = () => {
    const allOn = {} as Record<EscalationCardId, boolean>;
    for (const id of ALL_ESCALATION_CARD_IDS) {
      allOn[id] = true;
    }
    updateOptions({ enabledEscalationCards: allOn });
  };

  const handleSelectPreset = (id: string) => {
    setSelectedPresetId(id);
    setPresetMode('idle');
    const found = presets.find((p) => p.id === id);
    if (found) {
      onChangeMatchOptions(cloneMatchOptions(found.options));
    }
  };

  const handleStartCreate = () => {
    setDraftName('');
    setPresetMode('creating');
  };

  const handleStartRename = () => {
    if (!selectedPreset) return;
    setDraftName(selectedPreset.name);
    setPresetMode('renaming');
  };

  const handleConfirmDraft = () => {
    const clean = sanitizePresetName(draftName);
    if (!clean) return;
    if (presetMode === 'creating') {
      const created = createPresetRecord(clean, matchOptions);
      const next = [...presets, created];
      persistPresets(next);
      setSelectedPresetId(created.id);
    } else if (presetMode === 'renaming' && selectedPreset) {
      const next = presets.map((p) =>
        p.id === selectedPreset.id ? { ...p, name: clean, updatedAt: Date.now() } : p
      );
      persistPresets(next);
    }
    setDraftName('');
    setPresetMode('idle');
  };

  const handleUpdateSelectedPreset = () => {
    if (!selectedPreset) return;
    const next = presets.map((p) =>
      p.id === selectedPreset.id
        ? { ...p, options: cloneMatchOptions(matchOptions), updatedAt: Date.now() }
        : p
    );
    persistPresets(next);
  };

  const handleDeleteSelectedPreset = () => {
    if (!selectedPreset) return;
    const next = presets.filter((p) => p.id !== selectedPreset.id);
    persistPresets(next);
    setSelectedPresetId('');
    setPresetMode('idle');
  };

  const enabledModCount = ALL_TOGGLEABLE_MODIFIERS.filter(
    (m) => matchOptions.enabledModifiers[m]
  ).length;
  const enabledPowerupCount = ALL_POWERUP_KINDS.filter(
    (k) => matchOptions.enabledPowerups[k]
  ).length;
  const enabledSkillCount = ALL_SKILL_KEYS.filter(
    (s) => matchOptions.enabledSkills[s]
  ).length;
  const enabledChaosCount = ALL_CHAOS_MUTATOR_IDS.filter(
    (c) => matchOptions.enabledChaosMutators[c]
  ).length;
  const enabledEscCardCount = ALL_ESCALATION_CARD_IDS.filter(
    (c) => matchOptions.enabledEscalationCards[c] !== false
  ).length;

  const botDiffLabel =
    matchOptions.botDifficulty === 'easy'
      ? 'Easy'
      : matchOptions.botDifficulty === 'medium'
        ? 'Medium'
        : 'Hard';

  // Read-only Guest summary (unboxed inline typography, zero pills)
  if (readOnly) {
    const activeMods = ALL_TOGGLEABLE_MODIFIERS.filter((m) => matchOptions.enabledModifiers[m]);
    const activePups = ALL_POWERUP_KINDS.filter((k) => matchOptions.enabledPowerups[k]);
    const activeSkills = SKILL_DEFS.filter((s) => matchOptions.enabledSkills[s.key]);
    const activeChaos = CHAOS_MUTATORS.filter((c) => matchOptions.enabledChaosMutators[c.id]);

    if (isFelhoundMode) {
      return (
        <div className="text-xs font-mono-num text-[#b2a69c]">
          Bot Skill: <span className="text-amber-300">{botDiffLabel}</span>
        </div>
      );
    }

    if (isEscMode) {
      return (
        <div className="space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-num">
            <span className="text-amber-300">
              Card Pool: {enabledEscCardCount}/{ALL_ESCALATION_CARD_IDS.length}
            </span>
            <span className="text-[#564b46]">·</span>
            <span className={matchOptions.modifiersEnabled ? 'text-amber-300' : 'text-[#786d65]'}>
              Map Modifiers:{' '}
              {matchOptions.modifiersEnabled ? `ON (${matchOptions.modifierChance}%)` : 'OFF'}
            </span>
            <span className="text-[#564b46]">·</span>
            <span className="text-[#b2a69c]">Bots: {botDiffLabel}</span>
          </div>
          {matchOptions.modifiersEnabled && (
            <div className="text-[11px] text-[#b2a69c]">
              <span className="text-amber-300/80">Map Modifiers: </span>
              {activeMods.length > 0
                ? activeMods.map((m) => MODIFIER_META[m].name).join(' · ')
                : 'None enabled'}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-num">
          <span className="text-[#d6cabe]">Bots: {botDiffLabel}</span>
          <span className="text-[#564b46]">·</span>
          <span className={matchOptions.modifiersEnabled ? 'text-amber-300' : 'text-[#786d65]'}>
            Map Modifiers:{' '}
            {matchOptions.modifiersEnabled ? `ON (${matchOptions.modifierChance}%)` : 'OFF'}
          </span>
          <span className="text-[#564b46]">·</span>
          <span className={matchOptions.chaosMutatorsEnabled ? 'text-fuchsia-300' : 'text-[#786d65]'}>
            Chaos:{' '}
            {matchOptions.chaosMutatorsEnabled ? `ON (${matchOptions.chaosMutatorChance}%)` : 'OFF'}
          </span>
          <span className="text-[#564b46]">·</span>
          <span className={matchOptions.powerupsEnabled ? 'text-teal-300' : 'text-[#786d65]'}>
            Powerups: {matchOptions.powerupsEnabled ? 'ON' : 'OFF'}
          </span>
          <span className="text-[#564b46]">·</span>
          <span className={matchOptions.skillsEnabled ? 'text-purple-300' : 'text-[#786d65]'}>
            Skills: {matchOptions.skillsEnabled ? 'ON' : 'OFF'}
          </span>
          <span className="text-[#564b46]">·</span>
          <span className={matchOptions.underdogMode ? 'text-yellow-300' : 'text-[#786d65]'}>
            Underdog: {matchOptions.underdogMode ? 'ON' : 'OFF'}
          </span>
          <span className="text-[#564b46]">·</span>
          <span className={matchOptions.rebalance1v1 ? 'text-sky-300' : 'text-[#786d65]'}>
            1v1 Rebalance: {matchOptions.rebalance1v1 ? 'ON' : 'OFF'}
          </span>
        </div>

        {matchOptions.skillsEnabled && (
          <div className="text-[11px] text-[#b2a69c]">
            <span className="text-purple-300/80">Skills: </span>
            {activeSkills.length > 0
              ? activeSkills.map((s) => s.shortLabel).join(' · ')
              : 'None enabled'}
          </div>
        )}

        {matchOptions.powerupsEnabled && (
          <div className="text-[11px] text-[#b2a69c]">
            <span className="text-teal-300/80">Powerups: </span>
            {activePups.length > 0
              ? activePups.map((k) => POWERUP_META[k].name).join(' · ')
              : 'None enabled'}
          </div>
        )}

        {matchOptions.chaosMutatorsEnabled && (
          <div className="text-[11px] text-[#b2a69c]">
            <span className="text-fuchsia-300/80">Chaos Mutators: </span>
            {activeChaos.length > 0
              ? activeChaos.map((c) => c.name).join(' · ')
              : 'None enabled'}
          </div>
        )}

        {matchOptions.modifiersEnabled && (
          <div className="text-[11px] text-[#b2a69c]">
            <span className="text-amber-300/80">Map Modifiers: </span>
            {activeMods.length > 0
              ? activeMods.map((m) => MODIFIER_META[m].name).join(' · ')
              : 'None enabled'}
          </div>
        )}
      </div>
    );
  }

  const filteredEscCards =
    escCategoryFilter === 'all'
      ? ESCALATION_CARDS
      : ESCALATION_CARDS.filter((c) => c.category === escCategoryFilter);

  return (
    <div className="space-y-2.5">
      {/* Bot Difficulty Selector (available in ALL modes including Felhound & Escalation) */}
      <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md px-2.5 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#e6dbd0]">Bot Difficulty</div>
          <div className="text-[10px] text-[#8f8278]">
            {BOT_DIFFICULTY_OPTIONS.find((o) => o.value === matchOptions.botDifficulty)?.hint}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {BOT_DIFFICULTY_OPTIONS.map((opt) => {
            const active = matchOptions.botDifficulty === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                title={opt.hint}
                onClick={() => updateOptions({ botDifficulty: opt.value })}
                className={`px-2 py-1 text-[11px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-orange-600/25 border-orange-400/75 text-amber-200'
                    : 'bg-[#141017] border-[#2d2321] text-[#8f8278] hover:text-[#d6cabe]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {isFelhoundMode ? null : (
        <>
          {/* Saved Presets CRUD Bar */}
          <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md px-2.5 py-2 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="text-[11px] font-medium text-[#a5988d] whitespace-nowrap">
                  Rule Preset
                </span>
                <select
                  aria-label="Select saved rule preset"
                  value={selectedPresetId}
                  onChange={(e) => handleSelectPreset(e.target.value)}
                  className="flex-1 min-w-[120px] px-2 py-1 text-xs bg-[#161119] border border-[#342725] rounded text-[#f5efe6] focus:outline-none focus:border-orange-500 cursor-pointer"
                >
                  <option value="">
                    {presets.length > 0 ? 'Custom / Unsaved' : 'No saved presets'}
                  </option>
                  {presets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                      {preset.id === selectedPresetId && isPresetModified ? ' (Modified)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {selectedPreset && isPresetModified && (
                  <button
                    type="button"
                    onClick={handleUpdateSelectedPreset}
                    title="Save current changes to selected preset"
                    className="px-2 py-1 text-[11px] font-semibold rounded border border-amber-500/50 bg-amber-600/20 text-amber-200 hover:bg-amber-600/30 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3 h-3" />
                    <span>Update</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleStartCreate}
                  title="Save current arena rules as a new preset"
                  className="px-2 py-1 text-[11px] font-semibold rounded border border-[#3a2c29] bg-[#1a141c] text-[#e6dbd0] hover:text-amber-200 hover:border-orange-500/50 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>Save As</span>
                </button>
                {selectedPreset && (
                  <>
                    <button
                      type="button"
                      onClick={handleStartRename}
                      aria-label="Rename selected preset"
                      title="Rename selected preset"
                      className="p-1 text-[#a5988d] hover:text-amber-200 border border-[#2d2321] bg-[#141017] rounded cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteSelectedPreset}
                      aria-label="Delete selected preset"
                      title="Delete selected preset"
                      className="p-1 text-[#a5988d] hover:text-red-400 border border-[#2d2321] bg-[#141017] rounded cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {presetMode !== 'idle' && (
              <div className="flex items-center gap-1.5 pt-1 border-t border-[#241c1b]">
                <input
                  type="text"
                  maxLength={MAX_PRESET_NAME_LENGTH}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleConfirmDraft();
                    } else if (e.key === 'Escape') {
                      setPresetMode('idle');
                    }
                  }}
                  placeholder={presetMode === 'creating' ? 'Preset name...' : 'New preset name...'}
                  autoFocus
                  className="flex-1 min-w-0 px-2 py-1 text-xs bg-[#161119] border border-orange-500/60 rounded text-[#f5efe6] focus:outline-none select-text"
                />
                <button
                  type="button"
                  onClick={handleConfirmDraft}
                  disabled={!sanitizePresetName(draftName)}
                  className="px-2 py-1 text-[11px] font-semibold rounded bg-orange-600 hover:bg-orange-500 disabled:bg-[#2a2120] disabled:text-[#6f645d] text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3 h-3" />
                  <span>{presetMode === 'creating' ? 'Save' : 'Rename'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPresetMode('idle')}
                  aria-label="Cancel preset edit"
                  className="p-1 text-[#9c8f85] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {isEscMode ? (
            <>
              <div className="text-[11px] text-amber-200/85 bg-amber-500/10 border border-amber-500/25 rounded-md px-2.5 py-1.5">
                1v1 Escalation uses Card Draft + Map Modifiers. Shop, Powerups, Underdog, 1v1 Rebalance &amp; Chaos Mutators are disabled in this mode.
              </div>

              {/* Escalation Card Pool (All 23 cards individually toggleable) */}
              <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#e6dbd0]">
                      Escalation Card Pool ({enabledEscCardCount}/{ALL_ESCALATION_CARD_IDS.length})
                    </div>
                    <div className="text-[10px] text-[#8f8278]">
                      Toggle individual draft cards (min 3 enabled)
                    </div>
                  </div>
                  {enabledEscCardCount < ALL_ESCALATION_CARD_IDS.length && (
                    <button
                      type="button"
                      onClick={enableAllEscalationCards}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#3a2c29] bg-[#1a141c] text-amber-200 hover:border-orange-500/60 cursor-pointer"
                    >
                      Enable All
                    </button>
                  )}
                </div>

                {/* Category Filter */}
                <div className="flex flex-wrap gap-1">
                  {(['all', 'projectile', 'tempo', 'defense', 'skill'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setEscCategoryFilter(cat)}
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded border cursor-pointer transition-colors ${
                        escCategoryFilter === cat
                          ? 'bg-orange-600/25 border-orange-400/70 text-amber-200'
                          : 'bg-[#141017] border-[#261e1d] text-[#8f8278] hover:text-[#e6dbd0]'
                      }`}
                    >
                      {cat === 'all' ? 'All' : ESCALATION_CATEGORY_META[cat].label}
                    </button>
                  ))}
                </div>

                <div
                  className={`grid gap-1.5 max-h-44 overflow-y-auto pr-0.5 ${
                    compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {filteredEscCards.map((card) => {
                    const active = matchOptions.enabledEscalationCards[card.id] !== false;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        title={`${card.name} — ${card.tagline}`}
                        onClick={() => toggleEscalationCardKey(card.id)}
                        className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors flex items-center justify-between gap-1 cursor-pointer text-left ${
                          active
                            ? 'bg-[#1a141c] text-[#f5efe6]'
                            : 'bg-[#0b080d] border-[#241c1b] text-[#6d625a] hover:text-[#a5988d]'
                        }`}
                        style={{
                          borderColor: active ? `${card.accent}80` : undefined,
                        }}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: active ? card.accent : '#3f3632' }}
                          />
                          <span className="truncate">{card.shortLabel}</span>
                        </span>
                        <span className="font-mono-num text-[9px] shrink-0">
                          {active ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Gameplay Rules */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateOptions({ underdogMode: !matchOptions.underdogMode })}
                  title="Players 2+ kills behind the leader see private TOP-DOG markers on higher-kill opponents and earn +1g per bounty kill"
                  className={`px-2.5 py-2 text-xs font-semibold rounded-md border transition-colors flex items-center justify-between gap-1.5 cursor-pointer whitespace-nowrap ${
                    matchOptions.underdogMode
                      ? 'bg-yellow-500/20 border-yellow-400/70 text-yellow-200'
                      : 'bg-[#0d0a10] border-[#2d2321] text-[#8f8278] hover:text-[#d6cabe]'
                  }`}
                >
                  <span className="truncate">Underdog Mode</span>
                  <span className="font-mono-num text-[10px] shrink-0">
                    {matchOptions.underdogMode ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => updateOptions({ rebalance1v1: !matchOptions.rebalance1v1 })}
                  title="30% smaller initial & final arena, 30% lower base cooldowns (Fireball, Dash, Reflect), 20% shorter Reflect duration, 0g kill gold"
                  className={`px-2.5 py-2 text-xs font-semibold rounded-md border transition-colors flex items-center justify-between gap-1.5 cursor-pointer whitespace-nowrap ${
                    matchOptions.rebalance1v1
                      ? 'bg-sky-600/20 border-sky-400/70 text-sky-200'
                      : 'bg-[#0d0a10] border-[#2d2321] text-[#8f8278] hover:text-[#d6cabe]'
                  }`}
                >
                  <span className="truncate">1v1 Rebalance</span>
                  <span className="font-mono-num text-[10px] shrink-0">
                    {matchOptions.rebalance1v1 ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>

              {/* 1v1 Rebalance inline summary line */}
              {matchOptions.rebalance1v1 && (
                <div className="text-[11px] font-mono-num text-sky-300/90 px-0.5">
                  1v1 Active · -30% Map Size · -30% Base CDs · -20% Reflect Duration · 0g/Kill
                </div>
              )}

              {/* Separate Category: Warlock Skills */}
              <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#e6dbd0]">Warlock Skills</div>
            <div className="text-[10px] text-[#8f8278]">
              Pick 1 locked Q/R utility skill at match start (auto-locks if only 1 enabled)
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateOptions({ skillsEnabled: !matchOptions.skillsEnabled })}
            title="Enable selectable match-locked utility skills (Stealth, Ice Block, Root Orb, Blink)"
            className={`px-2.5 py-1 text-[11px] font-semibold font-mono-num rounded border transition-colors cursor-pointer shrink-0 ${
              matchOptions.skillsEnabled
                ? 'bg-purple-600/25 border-purple-400/70 text-purple-200'
                : 'bg-[#141017] border-[#2d2321] text-[#8f8278] hover:text-[#d6cabe]'
            }`}
          >
            {matchOptions.skillsEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {matchOptions.skillsEnabled && (
          <div className="pt-1.5 border-t border-[#241c1b] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-[#8f8278]">
              <span>
                Available Skills ({enabledSkillCount}/{ALL_SKILL_KEYS.length} enabled)
              </span>
              {enabledSkillCount === 0 && (
                <span className="text-amber-400">Enable at least 1 skill</span>
              )}
            </div>
            <div className={`grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
              {SKILL_DEFS.map((def) => {
                const active = matchOptions.enabledSkills[def.key];
                return (
                  <button
                    key={def.key}
                    type="button"
                    title={`${def.name} (${def.cooldown.toFixed(1)}s CD) — ${def.summary}`}
                    onClick={() => toggleSkillKey(def.key)}
                    className={`px-2 py-1.5 text-[11px] font-semibold rounded border transition-colors flex items-center justify-between gap-1 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1b1520] text-[#f5efe6]'
                        : 'bg-[#0b080d] border-[#241c1b] text-[#6d625a] hover:text-[#a5988d]'
                    }`}
                    style={{
                      borderColor: active ? `${def.accent}88` : undefined,
                    }}
                  >
                    <span className="truncate">{def.shortLabel}</span>
                    <span
                      className="font-mono-num text-[9px] shrink-0"
                      style={{ color: active ? def.accent : undefined }}
                    >
                      {active ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Separate Category: Powerups */}
      <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#e6dbd0]">Powerups</div>
            <div className="text-[10px] text-[#8f8278]">
              Arena pickups spawning away from players · 20s buffs
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateOptions({ powerupsEnabled: !matchOptions.powerupsEnabled })}
            title="Enable Heal, Gigantism, and Dwarfism pickups independently of map modifiers"
            className={`px-2.5 py-1 text-[11px] font-semibold font-mono-num rounded border transition-colors cursor-pointer shrink-0 ${
              matchOptions.powerupsEnabled
                ? 'bg-teal-600/25 border-teal-400/70 text-teal-200'
                : 'bg-[#141017] border-[#2d2321] text-[#8f8278] hover:text-[#d6cabe]'
            }`}
          >
            {matchOptions.powerupsEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {matchOptions.powerupsEnabled && (
          <div className="pt-1.5 border-t border-[#241c1b] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-[#8f8278]">
              <span>Active Pickups ({enabledPowerupCount}/3 enabled)</span>
              {enabledPowerupCount === 0 && (
                <span className="text-amber-400">Enable at least 1 powerup</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {ALL_POWERUP_KINDS.map((kind) => {
                const active = matchOptions.enabledPowerups[kind];
                const meta = POWERUP_META[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    title={meta.description}
                    onClick={() => togglePowerupKey(kind)}
                    className={`px-2 py-1.5 text-[11px] font-semibold rounded border transition-colors flex items-center justify-between gap-1 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1b1520] text-[#f5efe6]'
                        : 'bg-[#0b080d] border-[#241c1b] text-[#6d625a] hover:text-[#a5988d]'
                    }`}
                    style={{
                      borderColor: active ? `${meta.color}88` : undefined,
                    }}
                  >
                    <span className="truncate">{meta.name}</span>
                    <span
                      className="font-mono-num text-[9px] shrink-0"
                      style={{ color: active ? meta.color : undefined }}
                    >
                      {active ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Separate Category: Chaos Mutators (Warlock & LMS ONLY — applies to all players for a round) */}
      {showChaosMutators && (
        <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#e6dbd0]">Chaos Mutators</div>
              <div className="text-[10px] text-[#8f8278]">
                Global wacky round twist for everyone ({matchOptions.chaosMutatorChance}% chance)
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                updateOptions({ chaosMutatorsEnabled: !matchOptions.chaosMutatorsEnabled })
              }
              title="Enable global Chaos Mutators (Boomerang, Scattershot, Ricochet, Aegis Dash, etc.) each round"
              className={`px-2.5 py-1 text-[11px] font-semibold font-mono-num rounded border transition-colors cursor-pointer shrink-0 ${
                matchOptions.chaosMutatorsEnabled
                  ? 'bg-fuchsia-600/25 border-fuchsia-400/70 text-fuchsia-200'
                  : 'bg-[#141017] border-[#2d2321] text-[#8f8278] hover:text-[#d6cabe]'
              }`}
            >
              {matchOptions.chaosMutatorsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {matchOptions.chaosMutatorsEnabled && (
            <div className="pt-1.5 border-t border-[#241c1b] space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor={`${idPrefix}-chaos-chance`}
                  className="text-[11px] font-medium text-[#b2a69c] whitespace-nowrap"
                >
                  Trigger Chance
                </label>
                <input
                  id={`${idPrefix}-chaos-chance`}
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={matchOptions.chaosMutatorChance}
                  onChange={(e) =>
                    updateOptions({ chaosMutatorChance: Number(e.target.value) })
                  }
                  className="flex-1 accent-fuchsia-500 cursor-pointer h-1.5"
                />
                <span className="font-mono-num text-xs font-semibold text-fuchsia-300 w-9 text-right">
                  {matchOptions.chaosMutatorChance}%
                </span>
              </div>

              <div className="flex items-center justify-between text-[10px] text-[#8f8278]">
                <span>
                  Chaos Pool ({enabledChaosCount}/{ALL_CHAOS_MUTATOR_IDS.length} active)
                </span>
                {enabledChaosCount === 0 && (
                  <span className="text-amber-400">Enable at least 1</span>
                )}
              </div>

              <div
                className={`grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}
              >
                {CHAOS_MUTATORS.map((cm) => {
                  const active = matchOptions.enabledChaosMutators[cm.id];
                  return (
                    <button
                      key={cm.id}
                      type="button"
                      title={cm.description}
                      onClick={() => toggleChaosMutatorKey(cm.id)}
                      className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors flex items-center justify-between gap-1.5 cursor-pointer text-left ${
                        active
                          ? 'bg-[#1a141c] text-[#f5efe6]'
                          : 'bg-[#0b080d] border-[#241c1b] text-[#6d625a] hover:text-[#a5988d]'
                      }`}
                      style={{
                        borderColor: active ? `${cm.color}80` : undefined,
                      }}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: active ? cm.color : '#3f3632' }}
                        />
                        <span className="truncate">{cm.name}</span>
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
            </>
          )}

      {/* Separate Category: Map Modifiers */}
      <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#e6dbd0]">Map Modifiers</div>
            <div className="text-[10px] text-[#8f8278]">
              Random round hazards & terrain twists ({matchOptions.modifierChance}% chance)
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateOptions({ modifiersEnabled: !matchOptions.modifiersEnabled })}
            title="Enable random map modifiers each round"
            className={`px-2.5 py-1 text-[11px] font-semibold font-mono-num rounded border transition-colors cursor-pointer shrink-0 ${
              matchOptions.modifiersEnabled
                ? 'bg-orange-600/25 border-orange-500/70 text-amber-200'
                : 'bg-[#141017] border-[#2d2321] text-[#8f8278] hover:text-[#d6cabe]'
            }`}
          >
            {matchOptions.modifiersEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {matchOptions.modifiersEnabled && (
          <div className="pt-1.5 border-t border-[#241c1b] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor={`${idPrefix}-mod-chance`}
                className="text-[11px] font-medium text-[#b2a69c] whitespace-nowrap"
              >
                Trigger Chance
              </label>
              <input
                id={`${idPrefix}-mod-chance`}
                type="range"
                min={0}
                max={100}
                step={5}
                value={matchOptions.modifierChance}
                onChange={(e) => updateOptions({ modifierChance: Number(e.target.value) })}
                className="flex-1 accent-orange-500 cursor-pointer h-1.5"
              />
              <span className="font-mono-num text-xs font-semibold text-amber-300 w-9 text-right">
                {matchOptions.modifierChance}%
              </span>
            </div>

            <div className="flex items-center justify-between text-[10px] text-[#8f8278]">
              <span>
                Map Modifier Pool ({enabledModCount}/{ALL_TOGGLEABLE_MODIFIERS.length} active)
              </span>
              {enabledModCount === 0 && <span className="text-amber-400">Enable at least 1</span>}
            </div>

            <div className={`grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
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
                        ? 'bg-[#1a141c] text-[#f5efe6]'
                        : 'bg-[#0b080d] border-[#241c1b] text-[#6d625a] hover:text-[#a5988d]'
                    }`}
                    style={{
                      borderColor: active ? `${meta.color}80` : undefined,
                    }}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: active ? meta.color : '#3f3632' }}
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
        </>
      )}
    </div>
  );
};
