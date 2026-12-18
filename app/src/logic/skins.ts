// Pure: must not import phaser.
import { defaultStorage, type StorageLike } from './localBest';

/** violet = the original dragon (one copy owned from the start); all six come from the gacha (2026-12-18-dragon-shop) */
export const SKIN_IDS = ['violet', 'jade', 'ice', 'ember', 'pearl', 'obsidian'] as const;
export type SkinId = (typeof SKIN_IDS)[number];
/** the five that start locked */
export const NEW_SKINS = ['jade', 'ice', 'ember', 'pearl', 'obsidian'] as const;
export type NewSkinId = (typeof NEW_SKINS)[number];
export const DEFAULT_SKIN: SkinId = 'violet';
export const SKINS_KEY = 'skyadventure.skins';

export type DragonStage = 1 | 2 | 3;
export const DRAGON_STAGES: readonly DragonStage[] = [1, 2, 3];
/** copies of one dragon that open each stage (D04): 3 -> stage II, 8 -> stage III */
export const STAGE_COPIES: Record<DragonStage, number> = { 1: 1, 2: 3, 3: 8 };

export interface SkinState {
  equipped: SkinId;
  /** times each dragon came out of the gacha (violet's free copy is not in here) */
  pulls: Record<SkinId, number>;
  /** the stage each dragon is shown at: chosen in the shop, never above what its copies open */
  stage: Record<SkinId, DragonStage>;
}

/** what the player flies: the skin and its chosen stage */
export interface SkinLook {
  skin: SkinId;
  stage: DragonStage;
}

const isSkinId = (v: unknown): v is SkinId => typeof v === 'string' && (SKIN_IDS as readonly string[]).includes(v);
const isStage = (v: unknown): v is DragonStage => v === 1 || v === 2 || v === 3;
const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0);
const perSkin = <T>(value: T): Record<SkinId, T> => ({ violet: value, jade: value, ice: value, ember: value, pearl: value, obsidian: value });
const emptyState = (): SkinState => ({ equipped: DEFAULT_SKIN, pulls: perSkin(0), stage: perSkin<DragonStage>(1) });

/** copies held: violet counts its free one */
export function skinCopies(state: SkinState, id: SkinId): number {
  return (id === 'violet' ? 1 : 0) + state.pulls[id];
}

/** highest stage `copies` opens (0 = not owned) */
export function stageForCopies(copies: number): DragonStage | 0 {
  if (copies >= STAGE_COPIES[3]) return 3;
  if (copies >= STAGE_COPIES[2]) return 2;
  return copies >= STAGE_COPIES[1] ? 1 : 0;
}

export function maxStage(state: SkinState, id: SkinId): DragonStage | 0 {
  return stageForCopies(skinCopies(state, id));
}

export function isSkinOwned(state: SkinState, id: SkinId): boolean {
  return skinCopies(state, id) > 0;
}

/** the next stage to open and the total copies it needs; null at stage III */
export function nextStage(state: SkinState, id: SkinId): { stage: DragonStage; copies: number } | null {
  const max = maxStage(state, id);
  if (max >= 3) return null;
  const stage = (max + 1) as DragonStage;
  return { stage, copies: STAGE_COPIES[stage] };
}

export function equippedLook(state: SkinState): SkinLook {
  return { skin: state.equipped, stage: state.stage[state.equipped] };
}

/** Saved skins; anything broken reads as violet stage I with nothing pulled. Unowned equips fall back to violet, stages above what the copies open fall back to the highest open one. */
export function loadSkins(storage: StorageLike | null = defaultStorage()): SkinState {
  try {
    const raw = storage?.getItem(SKINS_KEY);
    if (!raw) return emptyState();
    const v = JSON.parse(raw) as { equipped?: unknown; pulls?: Record<string, unknown>; stage?: Record<string, unknown> } | null;
    const state = emptyState();
    for (const id of SKIN_IDS) state.pulls[id] = count(v?.pulls?.[id]);
    for (const id of SKIN_IDS) {
      const max = maxStage(state, id);
      const want = v?.stage?.[id];
      state.stage[id] = isStage(want) ? (Math.min(want, Math.max(max, 1)) as DragonStage) : 1;
    }
    state.equipped = isSkinId(v?.equipped) && isSkinOwned(state, v.equipped) ? v.equipped : DEFAULT_SKIN;
    return state;
  } catch {
    return emptyState();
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

/** One more copy of `id` from the gacha (the first one makes a locked dragon owned). The chosen stage is kept. Returns the new state. */
export function addSkinPull(id: SkinId, storage: StorageLike | null = defaultStorage()): SkinState {
  const state = loadSkins(storage);
  const next: SkinState = { ...state, pulls: { ...state.pulls, [id]: state.pulls[id] + 1 } };
  saveSkins(next, storage);
  return next;
}

/** Equips an owned dragon at `look.stage` (default: its saved stage); takes effect from the next run. False when not owned, the stage is not open yet, or it could not be saved. */
export function equipSkin(look: { skin: SkinId; stage?: DragonStage }, storage: StorageLike | null = defaultStorage()): boolean {
  const state = loadSkins(storage);
  if (!isSkinOwned(state, look.skin)) return false;
  const stage = look.stage ?? state.stage[look.skin];
  if (stage > maxStage(state, look.skin)) return false;
  return saveSkins({ ...state, equipped: look.skin, stage: { ...state.stage, [look.skin]: stage } }, storage);
}
