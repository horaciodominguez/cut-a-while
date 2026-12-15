/** Inclusive holiday window: Dec 15 → Jan 6 (local calendar). */
export function isSeasonalWindow(now = new Date()): boolean {
  const month = now.getMonth(); // 0-based
  const day = now.getDate();
  if (month === 11 && day >= 15) return true; // Dec 15–31
  if (month === 0 && day <= 6) return true; // Jan 1–6
  return false;
}

/** One-line seasonal note for the idle panel footer. */
export function seasonalFooterLine(now = new Date()): string {
  if (now.getMonth() === 0) return 'New year, same focus';
  return "Season's focus";
}
