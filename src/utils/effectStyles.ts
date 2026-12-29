export function isNegativeEffectText(text: string): boolean {
  const lower = text.toLowerCase();
  if (
    lower.includes('fatigue') ||
    lower.includes('fadiga') ||
    lower.includes('injured') ||
    lower.includes('suspended') ||
    lower.includes('sold ') ||
    lower.includes('disruption')
  ) {
    return true;
  }
  // Match negative numeric deltas like "-3", "-£10M", "ATK -2"
  if (/-\s*£?\d/.test(text)) {
    // If it's a debuff applied to an opponent (e.g. rattled opponent), keep it green only if explicitly not a personal stat loss
    if (lower.includes('rattled') || lower.includes('abalado')) return false;
    return true;
  }
  return false;
}

export function effectBadgeClass(text: string): string {
  return isNegativeEffectText(text)
    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300';
}
