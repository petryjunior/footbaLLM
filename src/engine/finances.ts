import { Club, LeagueInfo, StaffMember } from '../types/game';

export interface ClubFinanceSummary {
  playerWagesK: number;
  staffWagesK: number;
  totalWagesK: number;
  weeklyIncomeK: number;
  netWeeklyK: number;
  netWeeklyM: number;
  wageBudgetK: number;
  overWageBudget: boolean;
}

/**
 * Computes a club's weekly player wages, staff wages, TV/matchday income, and net weekly cashflow.
 * Balanced so well-run clubs earn a modest weekly surplus while bloated wage bills drain transfer funds.
 */
export function computeClubFinances(
  club: Club,
  staff: StaffMember[],
  league?: LeagueInfo
): ClubFinanceSummary {
  const playerWagesK = club.players.reduce((sum, p) => sum + (p.wageK ?? 10), 0);
  const staffWagesK = staff.reduce((sum, s) => sum + (s.wageK ?? 10), 0);
  const totalWagesK = playerWagesK + staffWagesK;

  // TV + sponsorship + matchday revenue scaled by club reputation, league tier, and fan support
  const tierMult = league?.tier === 1 ? 1.15 : 0.72;
  const repBase = Math.pow(Math.max(1, club.reputation - 52), 1.95) * 0.95;
  const fanMult = 0.88 + (club.fanSupport / 100) * 0.24;
  const weeklyIncomeK = Math.max(80, Math.round((90 + repBase * tierMult) * fanMult));

  // Soft wage budget target (~95% of weekly income)
  const wageBudgetK = Math.round(weeklyIncomeK * 0.95);
  const netWeeklyK = weeklyIncomeK - totalWagesK;
  const netWeeklyM = Number((netWeeklyK / 1000).toFixed(2));

  return {
    playerWagesK,
    staffWagesK,
    totalWagesK,
    weeklyIncomeK,
    netWeeklyK,
    netWeeklyM,
    wageBudgetK,
    overWageBudget: totalWagesK > wageBudgetK,
  };
}
