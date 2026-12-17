// Pure: must not import phaser.
import { defaultStorage, type StorageLike } from './localBest';

/** violet = the original dragon (always owned); the other five come from the gacha (2026-12-16-dragon-skins) */
export const SKIN_IDS = ['violet', 'jade', 'ice', 'ember', 'pearl', 'obsidian'] as const;
export type SkinId = (typeof SKIN_IDS)[number];
export const NEW_SKINS = ['jade', 'ice', 'ember', 'pearl', 'obsidian'] as const;
export type NewSkinId = (typeof NEW_SKINS)[number];
export const DEFAULT_SKIN: SkinId = 'violet';
export const SKINS_KEY = 'skyadventure.skins';

export interface SkinState {
  equipped: SkinId;
  /** times each skin came out of the gacha (> 0 = owned; duplicates feed the future star ranks) */
  pulls: Record<NewSkinId, number>;
}

const isSkinId = (v: unknown): v is SkinId => typeof v === 'string' && (SKIN_IDS as readonly string[]).includes(v);
const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0);
const emptyPulls = (): Record<NewSkinId, number> => ({ jade: 0, ice: 0, ember: 0, pearl: 0, obsidian: 0 });

export function isSkinOwned(state: SkinState, id: SkinId): boolean {
  return id === 'violet' || state.pulls[id] > 0;
}

/** Saved skins; anything broken reads as violet with nothing pulled. An equipped skin that is not owned falls back to violet. */
export function loadSkins(storage: StorageLike | null = defaultStorage()): SkinState {
  try {
    const raw = storage?.getItem(SKINS_KEY);
    if (!raw) return { equipped: DEFAULT_SKIN, pulls: emptyPulls() };
    const v = JSON.parse(raw) as { equipped?: unknown; pulls?: Record<string, unknown> } | null;
    const pulls = emptyPulls();
    for (const id of NEW_SKINS) pulls[id] = count(v?.pulls?.[id]);
    const state: SkinState = { equipped: isSkinId(v?.equipped) ? v.equipped : DEFAULT_SKIN, pulls };
    if (!isSkinOwned(state, state.equipped)) state.equipped = DEFAULT_SKIN;
    return state;
  } catch {
    return { equipped: DEFAULT_SKIN, pulls: emptyPulls() };
  }
}

function saveSkins(state: SkinState, storage: StorageLike | null): boolean {
  try {
    storage?.setItem(SKINS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** One more copy of `id` from the gacha (the first one makes it owned). Returns the new state. */
export function addSkinPull(id: NewSkinId, storage: StorageLike | null = defaultStorage()): SkinState {
  const state = loadSkins(storage);
  const next: SkinState = { ...state, pulls: { ...state.pulls, [id]: state.pulls[id] + 1 } };
  saveSkins(next, storage);
  return next;
}

/** Equips an owned skin (takes effect from the next run). False when not owned or not saved. */
export function equipSkin(id: SkinId, storage: StorageLike | null = defaultStorage()): boolean {
  const state = loadSkins(storage);
  if (!isSkinOwned(state, id)) return false;
  return saveSkins({ ...state, equipped: id }, storage);
}
