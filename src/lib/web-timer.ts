export function elapsedTimerMs(startedAt: string, pausedAt: number | null, pausedMs: number, now: number) {
  return Math.max(0, (pausedAt ?? now) - Date.parse(startedAt) - pausedMs);
}
