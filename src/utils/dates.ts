import { Language } from '../types/game';

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/**
 * Converts a season label (e.g. "2025/26") + matchweek (1..maxWeeks) into a
 * realistic in-game calendar date spanning mid-August to mid-May.
 */
export function formatMatchweekDate(
  season: string | undefined,
  week: number,
  language: Language = 'en',
  maxWeeks: number = 38
): string {
  const match = (season ?? '2025/26').match(/(\d{4})/);
  const startYear = match ? Number(match[1]) : 2025;
  const clampedWeek = Math.max(1, Math.min(maxWeeks, week || 1));
  // Season runs Aug 16 (startYear) -> May 16 (startYear + 1) (~273 days)
  const dayOffset = Math.round(((clampedWeek - 1) / Math.max(1, maxWeeks - 1)) * 273);
  const d = new Date(Date.UTC(startYear, 7, 16 + dayOffset)); // month 7 = August
  const day = d.getUTCDate();
  const monthIdx = d.getUTCMonth();
  const year = d.getUTCFullYear();

  if (language === 'pt-BR') {
    return `${day} ${MONTHS_PT[monthIdx]} ${year}`;
  }
  return `${MONTHS_EN[monthIdx]} ${day}, ${year}`;
}
