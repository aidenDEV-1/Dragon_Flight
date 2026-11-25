// Pure helpers: must not import phaser.

/**
 * mm:ss or mm:ss.d — always floors, never rounds, so the displayed seconds
 * match the server score formula floor(survivalMs / 1000).
 */
export function formatClock(ms: number, withTenths = false): string {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const totalSec = Math.floor(safe / 1000);
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  const base = `${mm}:${ss}`;
  return withTenths ? `${base}.${Math.floor((safe % 1000) / 100)}` : base;
}
