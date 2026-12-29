import { Club, GameState, InboxMessage, Language, LeagueInfo, NewsItem, StaffMember } from '../types/game';
import { getClubMetadata } from '../data/clubMetadata';

export interface SponsorDeal {
  id: string;
  slot: 'shirt' | 'kit' | 'sleeve';
  brand: string;
  weeklyK: number;
  annualM: number;
  yearsRemaining: number;
}

export interface ClubFinanceSummary {
  // Income (weekly £k)
  matchdayIncomeK: number;
  sponsorshipIncomeK: number;
  tvIncomeK: number;
  merchIncomeK: number;
  continentalIncomeK: number;
  weeklyIncomeK: number;

  // Expenses (weekly £k)
  playerWagesK: number;
  staffWagesK: number;
  stadiumOpsK: number;
  academyScoutingK: number;
  totalWagesK: number;
  weeklyExpensesK: number;

  // Cashflow & Budgets
  netWeeklyK: number;
  netWeeklyM: number;
  wageBudgetK: number;
  overWageBudget: boolean;
  projectedEndBalanceM: number;
  remainingWeeks: number;
  healthStatus: 'rich' | 'healthy' | 'stable' | 'tight' | 'danger';

  // Attendance & Stadium
  stadiumCapacity: number;
  avgAttendance: number;
  attendancePct: number;
  avgTicketPrice: number;

  // Sponsorships
  sponsorships: SponsorDeal[];

  // Season Transfer Cashflow
  transferSpentM: number;
  transferReceivedM: number;
  transferNetM: number;

  // Multi-Year Transfer Installment Obligations
  annualInstallmentDebtM: number;
  totalInstallmentDebtM: number;
  maxNewInstallmentsM: number;
}

const SHIRT_SPONSORS_EU = [
  'Fly Emirates',
  'Etihad Airways',
  'Qatar Airways',
  'Rakuten',
  'Standard Chartered',
  'Spotify',
  'Allianz',
  'Deutsche Telekom',
  'Three Telecom',
  'Betway',
  'Bwin',
  'Vodafone',
  'Heineken',
  'AIG Global',
  'AIA Group',
  'TeamViewer',
  'Visit Rwanda',
  'ING Bank',
  'EDP Energy',
  'Santander',
];

const SHIRT_SPONSORS_SA = [
  'Banrisul',
  'Crefisa',
  'Pixbet',
  'Superbet',
  'Betano',
  'Sportingbet',
  'Banco Inter',
  'Mercado Livre',
  'Bradesco',
  'Itaú Unibanco',
  'Petrobras',
  'BBVA',
  'YPF Energía',
  'Codere',
  'DirecTV',
  'Claro',
];

const KIT_BRANDS = ['Adidas', 'Nike', 'Puma', 'New Balance', 'Umbro', 'Kappa', 'Macron', 'Hummel', 'Castore'];

const SLEEVE_PARTNERS = [
  'Nexen Tire',
  'Expedia',
  'OKX',
  'Crypto.com',
  'HP Enterprise',
  'Hyundai',
  'Audi',
  'DHL Express',
  'Samsung',
  'Bosch',
  'Mastercard',
  'Visa',
  'Ambev',
  'Nubank',
  'Gatorade',
  'Red Bull Media',
];

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Computes a club's full weekly finances: income streams (attendance, sponsorships, TV, merch,
 * continental), expenses (player wages, staff wages, stadium ops, academy/scouting),
 * net weekly cashflow, health rating, and season transfer net spend.
 */
export function computeClubFinances(
  club: Club,
  staff: StaffMember[],
  league?: LeagueInfo,
  state?: GameState
): ClubFinanceSummary {
  const h = hashStr(club.id + club.name);
  const tier = league?.tier ?? 1;
  const isSA = league?.continent === 'South America';
  const tierMult = tier === 1 ? 1.18 : 0.72;

  // --- 1. Stadium & Attendance ---
  const meta = getClubMetadata(club, league);
  const stadiumCapacity = club.stadiumCapacity ?? meta.capacity;

  const recentWins = club.recentForm.slice(-5).filter((r) => r === 'W').length;
  const recentLosses = club.recentForm.slice(-5).filter((r) => r === 'L').length;
  const ticketPolicy = club.ticketPolicy ?? 'standard';
  const fillMod = ticketPolicy === 'low' ? 0.08 : ticketPolicy === 'high' ? -0.07 : 0;
  const priceMult = ticketPolicy === 'low' ? 0.8 : ticketPolicy === 'high' ? 1.25 : 1.0;

  const rawFill = 0.56 + (club.fanSupport / 100) * 0.36 + (recentWins - recentLosses) * 0.02 + fillMod;
  const attendancePct = Math.max(35, Math.min(99, Math.round(rawFill * 100)));
  const avgAttendance = Math.round((stadiumCapacity * attendancePct) / 100);
  const baseTicketPrice = Math.max(
    14,
    Math.round((isSA ? 16 : 26) + Math.max(0, club.reputation - 62) * (isSA ? 0.65 : 1.45) * (tier === 1 ? 1 : 0.72))
  );
  const avgTicketPrice = Math.max(10, Math.round(baseTicketPrice * priceMult));
  // Amortized weekly matchday income (home game every 2 weeks)
  const matchdayIncomeK = Math.max(18, Math.round((avgAttendance * avgTicketPrice) / 2000));

  // --- 2. Sponsorships (3 active deals, reflecting any successful renegotiations) ---
  const repScale = Math.pow(Math.max(1, club.reputation - 52), 1.85) * 0.42 * tierMult;
  const shirtPool = isSA ? SHIRT_SPONSORS_SA : SHIRT_SPONSORS_EU;
  const shirtBoost = club.sponsorBoosts?.shirt?.multiplier ?? 1;
  const kitBoost = club.sponsorBoosts?.kit?.multiplier ?? 1;
  const sleeveBoost = club.sponsorBoosts?.sleeve?.multiplier ?? 1;

  const shirtWeeklyK = Math.max(
    14,
    Math.round((16 + repScale * 1.05) * (0.9 + (club.fanSupport / 100) * 0.2) * shirtBoost)
  );
  const kitWeeklyK = Math.max(8, Math.round(shirtWeeklyK * 0.58 * (kitBoost / shirtBoost)));
  const sleeveWeeklyK = Math.max(5, Math.round(shirtWeeklyK * 0.32 * (sleeveBoost / shirtBoost)));

  const sponsorships: SponsorDeal[] = [
    {
      id: `sp_shirt_${club.id}`,
      slot: 'shirt',
      brand: shirtPool[h % shirtPool.length],
      weeklyK: shirtWeeklyK,
      annualM: Number(((shirtWeeklyK * 52) / 1000).toFixed(2)),
      yearsRemaining: 1 + (h % 4) + (club.sponsorBoosts?.shirt?.extraYears ?? 0),
    },
    {
      id: `sp_kit_${club.id}`,
      slot: 'kit',
      brand: KIT_BRANDS[(h >> 3) % KIT_BRANDS.length],
      weeklyK: kitWeeklyK,
      annualM: Number(((kitWeeklyK * 52) / 1000).toFixed(2)),
      yearsRemaining: 2 + ((h >> 5) % 4) + (club.sponsorBoosts?.kit?.extraYears ?? 0),
    },
    {
      id: `sp_sleeve_${club.id}`,
      slot: 'sleeve',
      brand: SLEEVE_PARTNERS[(h >> 7) % SLEEVE_PARTNERS.length],
      weeklyK: sleeveWeeklyK,
      annualM: Number(((sleeveWeeklyK * 52) / 1000).toFixed(2)),
      yearsRemaining: 1 + ((h >> 9) % 3) + (club.sponsorBoosts?.sleeve?.extraYears ?? 0),
    },
  ];
  const sponsorshipIncomeK = shirtWeeklyK + kitWeeklyK + sleeveWeeklyK;

  // --- 3. TV & Broadcast Rights ---
  const tvIncomeK = Math.max(20, Math.round((25 + repScale * 1.15) * (tier === 1 ? 1.1 : 0.65)));

  // --- 4. Merchandising & Commercial ---
  const topStarRating = club.players.reduce((mx, p) => Math.max(mx, p.rating), 65);
  const starBoost = Math.max(0, topStarRating - 76) * 4.5;
  const merchIncomeK = Math.max(
    8,
    Math.round((10 + repScale * 0.35 + starBoost) * (0.75 + (club.fanSupport / 100) * 0.45))
  );

  // --- 5. Continental Cup Revenue ---
  const inContinental = state?.continental
    ? Object.values(state.continental).some((comp) =>
        Object.values(comp.groups).some((grp) => grp.includes(club.id))
      )
    : false;
  const continentalIncomeK = inContinental ? Math.round((isSA ? 55 : 135) + repScale * 0.3) : 0;

  const weeklyIncomeK =
    matchdayIncomeK + sponsorshipIncomeK + tvIncomeK + merchIncomeK + continentalIncomeK;

  // --- 6. Expenses ---
  const playerWagesK = club.players.reduce((sum, p) => sum + (p.wageK ?? 10), 0);
  const staffWagesK = staff.reduce((sum, s) => sum + (s.wageK ?? 10), 0);
  const totalWagesK = playerWagesK + staffWagesK;
  const stadiumOpsK = Math.max(10, Math.round((stadiumCapacity / 1000) * (tier === 1 ? 1.45 : 0.95)));
  const academyMult =
    club.academyLevel === 'elite' ? 1.5 : club.academyLevel === 'minimal' ? 0.65 : 1.0;
  const academyScoutingK = Math.max(
    6,
    Math.round((10 + Math.max(0, club.reputation - 58) * 1.25) * academyMult)
  );
  const weeklyExpensesK = totalWagesK + stadiumOpsK + academyScoutingK;

  // --- 7. Cashflow & Financial Health ---
  const netWeeklyK = weeklyIncomeK - weeklyExpensesK;
  const netWeeklyM = Number((netWeeklyK / 1000).toFixed(2));
  const wageBudgetK = Math.max(60, Math.round((weeklyIncomeK - stadiumOpsK - academyScoutingK) * 0.98));
  const overWageBudget = totalWagesK > wageBudgetK;

  const remainingWeeks = state ? Math.max(0, state.maxWeeks - state.week + 1) : 20;
  const projectedEndBalanceM = Number((club.budgetM + netWeeklyM * remainingWeeks).toFixed(1));

  let healthStatus: ClubFinanceSummary['healthStatus'] = 'stable';
  if (club.budgetM >= 50 && netWeeklyK >= 0) healthStatus = 'rich';
  else if (club.budgetM >= 15 && netWeeklyK >= -25) healthStatus = 'healthy';
  else if (club.budgetM <= 2 && netWeeklyK < 0) healthStatus = 'danger';
  else if (overWageBudget || club.budgetM < 6) healthStatus = 'tight';

  // --- 8. Season Transfer Cashflow ---
  let transferSpentM = 0;
  let transferReceivedM = 0;
  if (state?.transferHistory) {
    for (const tr of state.transferHistory) {
      if (tr.season && tr.season !== state.season) continue;
      if (tr.type === 'in' || tr.toClubId === club.id) {
        transferSpentM += tr.feeM;
      } else if (tr.type === 'out' || tr.fromClubId === club.id) {
        transferReceivedM += tr.feeM;
      }
    }
  }
  transferSpentM = Number(transferSpentM.toFixed(1));
  transferReceivedM = Number(transferReceivedM.toFixed(1));
  const transferNetM = Number((transferReceivedM - transferSpentM).toFixed(1));

  // --- 9. Multi-Year Transfer Installment Obligations ---
  const activeInstallments = club.transferInstallments ?? [];
  const annualInstallmentDebtM = Number(
    activeInstallments.reduce((sum, i) => sum + i.annualPaymentM, 0).toFixed(2)
  );
  const totalInstallmentDebtM = Number(
    activeInstallments.reduce((sum, i) => sum + i.annualPaymentM * i.yearsRemaining, 0).toFixed(1)
  );
  // Board debt cap: total installment debt cannot exceed ~90% of annual revenue (min £8M)
  const annualRevM = (weeklyIncomeK * 52) / 1000;
  const maxTotalDebtM = Math.max(8, Number((annualRevM * 0.9).toFixed(1)));
  const maxNewInstallmentsM = Number(Math.max(0, maxTotalDebtM - totalInstallmentDebtM).toFixed(1));

  if (annualInstallmentDebtM > annualRevM * 0.35 && healthStatus !== 'danger') {
    healthStatus = 'tight';
  }

  return {
    matchdayIncomeK,
    sponsorshipIncomeK,
    tvIncomeK,
    merchIncomeK,
    continentalIncomeK,
    weeklyIncomeK,
    playerWagesK,
    staffWagesK,
    stadiumOpsK,
    academyScoutingK,
    totalWagesK,
    weeklyExpensesK,
    netWeeklyK,
    netWeeklyM,
    wageBudgetK,
    overWageBudget,
    projectedEndBalanceM,
    remainingWeeks,
    healthStatus,
    stadiumCapacity,
    avgAttendance,
    attendancePct,
    avgTicketPrice,
    sponsorships,
    transferSpentM,
    transferReceivedM,
    transferNetM,
    annualInstallmentDebtM,
    totalInstallmentDebtM,
    maxNewInstallmentsM,
  };
}

export interface StadiumProposalSpec {
  type: 'renovate' | 'new_stadium';
  addedCapacity: number;
  targetCapacity: number;
  costM: number;
  weeks: number;
  minConfidence: number;
  minAttendancePct: number;
}

export function getStadiumProposalSpecs(
  club: Club,
  league?: LeagueInfo
): { renovate: StadiumProposalSpec; newStadium: StadiumProposalSpec } {
  const meta = getClubMetadata(club, league);
  const currentCap = club.stadiumCapacity ?? meta.capacity;
  const tier = league?.tier ?? 1;

  const renovateAdd = Math.min(Math.max(2500, Math.round((currentCap * 0.2) / 500) * 500), 10000);
  const renovateTarget = Math.min(95000, currentCap + renovateAdd);
  const renovateCostM = Number(Math.max(3, Math.round((renovateAdd / 1000) * (tier === 1 ? 2.4 : 1.4))).toFixed(1));

  const newAdd = Math.min(Math.max(7000, Math.round((currentCap * 0.5) / 1000) * 1000), 25000);
  const newTarget = Math.min(100000, currentCap + newAdd);
  const newCostM = Number(Math.max(10, Math.round((newTarget / 1000) * (tier === 1 ? 1.15 : 0.72))).toFixed(1));

  return {
    renovate: {
      type: 'renovate',
      addedCapacity: Math.max(0, renovateTarget - currentCap),
      targetCapacity: renovateTarget,
      costM: renovateCostM,
      weeks: 8,
      minConfidence: 58,
      minAttendancePct: 70,
    },
    newStadium: {
      type: 'new_stadium',
      addedCapacity: Math.max(0, newTarget - currentCap),
      targetCapacity: newTarget,
      costM: newCostM,
      weeks: 16,
      minConfidence: 70,
      minAttendancePct: 76,
    },
  };
}

export function requestStadiumProject(
  state: GameState,
  type: 'renovate' | 'new_stadium',
  customStadiumName: string,
  language: Language = 'en'
): { state: GameState; approved: boolean; message: string } {
  const isPt = language === 'pt-BR';
  const userClub = state.clubs[state.userClubId];
  const league = state.leagues[state.userLeagueId];
  if (!userClub) {
    return { state, approved: false, message: isPt ? 'Clube não encontrado.' : 'Club not found.' };
  }
  if (userClub.stadiumProject) {
    return {
      state,
      approved: false,
      message: isPt
        ? `Já existe uma obra em andamento (${userClub.stadiumProject.weeksRemaining} semanas restantes).`
        : `A stadium project is already underway (${userClub.stadiumProject.weeksRemaining} weeks remaining).`,
    };
  }

  const specs = getStadiumProposalSpecs(userClub, league);
  const spec = type === 'renovate' ? specs.renovate : specs.newStadium;
  const fin = computeClubFinances(userClub, state.clubStaff ?? [], league, state);

  if (spec.addedCapacity <= 0) {
    return {
      state,
      approved: false,
      message: isPt
        ? 'Seu estádio já está na capacidade máxima suportada.'
        : 'Your stadium is already at maximum supported capacity.',
    };
  }

  // Board Approval Checks
  if (userClub.boardConfidence < spec.minConfidence) {
    return {
      state,
      approved: false,
      message: isPt
        ? `Diretoria RECUSOU: Confiança da diretoria está em ${userClub.boardConfidence}/100 (mínimo ${spec.minConfidence} para aprovar este projeto).`
        : `Board REJECTED: Board confidence is ${userClub.boardConfidence}/100 (requires at least ${spec.minConfidence} to approve this project).`,
    };
  }

  if (fin.attendancePct < spec.minAttendancePct) {
    return {
      state,
      approved: false,
      message: isPt
        ? `Diretoria RECUSOU: A ocupação média atual é de ${fin.attendancePct}% (mínimo ${spec.minAttendancePct}% para justificar a expansão). Aumente o apoio da torcida primeiro!`
        : `Board REJECTED: Current average attendance is only ${fin.attendancePct}% (needs ${spec.minAttendancePct}%+ fill rate to justify expansion). Grow fan support first!`,
    };
  }

  // Board may co-fund up to 25% if boardConfidence >= 82
  const boardSubsidyM = userClub.boardConfidence >= 82 ? Number((spec.costM * 0.25).toFixed(1)) : 0;
  const clubShareM = Number(Math.max(1, spec.costM - boardSubsidyM).toFixed(1));

  if (userClub.budgetM < clubShareM) {
    return {
      state,
      approved: false,
      message: isPt
        ? `Diretoria RECUSOU: Fundos insuficientes. O clube precisa de £${clubShareM}M em caixa (atual: £${userClub.budgetM}M).`
        : `Board REJECTED: Insufficient club funds. You need £${clubShareM}M available (current budget: £${userClub.budgetM}M).`,
    };
  }

  const targetName =
    type === 'new_stadium'
      ? customStadiumName.trim() || `${userClub.shortName} Arena`
      : userClub.stadium;

  const nextClub: Club = {
    ...userClub,
    budgetM: Math.max(0, Number((userClub.budgetM - clubShareM).toFixed(1))),
    fanSupport: Math.min(100, userClub.fanSupport + (type === 'new_stadium' ? 5 : 3)),
    stadiumProject: {
      type,
      targetName,
      addedCapacity: spec.addedCapacity,
      targetCapacity: spec.targetCapacity,
      costM: clubShareM,
      weeksRemaining: spec.weeks,
      totalWeeks: spec.weeks,
    },
  };

  const newsItem: NewsItem = {
    id: `news_stad_start_${Date.now()}`,
    week: state.week,
    outlet: league?.mediaOutlets[0] ?? 'Sky Sports',
    headline: isPt
      ? type === 'new_stadium'
        ? `NOVO ESTÁDIO APROVADO! Diretoria do ${userClub.name} autoriza construção da ${targetName} (${spec.targetCapacity.toLocaleString()} lugares)`
        : `REFORMA APROVADA! ${userClub.name} vai ampliar o ${userClub.stadium} para ${spec.targetCapacity.toLocaleString()} lugares`
      : type === 'new_stadium'
      ? `NEW STADIUM APPROVED! ${userClub.name} board greenlight ${targetName} (${spec.targetCapacity.toLocaleString()} seats)`
      : `EXPANSION APPROVED! ${userClub.name} to renovate ${userClub.stadium} to ${spec.targetCapacity.toLocaleString()} capacity`,
    body: isPt
      ? `Após pedido de ${state.managerName}, o projeto de £${clubShareM}M foi aprovado${boardSubsidyM > 0 ? ` (com £${boardSubsidyM}M de aporte extra da diretoria)` : ''} e ficará pronto em ${spec.weeks} rodadas.`
      : `Backed by ${state.managerName}, the £${clubShareM}M project has been approved${boardSubsidyM > 0 ? ` (with £${boardSubsidyM}M co-funded by the board)` : ''} and will complete in ${spec.weeks} matchweeks.`,
    category: 'board',
  };

  const inboxMsg: InboxMessage = {
    id: `msg_stad_start_${Date.now()}`,
    week: state.week,
    sender: isPt ? 'Presidente do Clube' : 'Club Chairman',
    role: `${isPt ? 'Diretoria' : 'Board of Directors'} (${userClub.shortName})`,
    subject: isPt
      ? type === 'new_stadium'
        ? `Aprovado: Construção da ${targetName}`
        : `Aprovado: Reforma do ${userClub.stadium}`
      : type === 'new_stadium'
      ? `Approved: Construction of ${targetName}`
      : `Approved: Renovation of ${userClub.stadium}`,
    body: isPt
      ? `Aprovamos seu pedido! As obras começaram hoje (£${clubShareM}M debitados do caixa). Em ${spec.weeks} rodadas teremos capacidade para ${spec.targetCapacity.toLocaleString()} torcedores.`
      : `We have approved your proposal! Construction begins immediately (£${clubShareM}M deducted). In ${spec.weeks} weeks we will expand to ${spec.targetCapacity.toLocaleString()} seats.`,
    read: false,
    tone: 'positive',
    threadId: 'board_chairman',
  };

  return {
    state: {
      ...state,
      clubs: { ...state.clubs, [userClub.id]: nextClub },
      news: [newsItem, ...state.news].slice(0, 60),
      inbox: [inboxMsg, ...state.inbox].slice(0, 40),
    },
    approved: true,
    message: isPt
      ? `Aprovado pela diretoria! Obras iniciadas (${spec.weeks} semanas, £${clubShareM}M).`
      : `Board approved! Construction underway (${spec.weeks} weeks, £${clubShareM}M).`,
  };
}

export function tickStadiumProject(
  club: Club,
  week: number,
  league: LeagueInfo | undefined,
  nextNews: NewsItem[],
  nextInbox: InboxMessage[],
  language: Language
): void {
  if (!club.stadiumProject) return;
  const proj = club.stadiumProject;
  const nextRem = proj.weeksRemaining - 1;
  if (nextRem > 0) {
    club.stadiumProject = { ...proj, weeksRemaining: nextRem };
    return;
  }

  // Construction complete!
  const isPt = language === 'pt-BR';
  club.stadium = proj.targetName;
  club.stadiumCapacity = proj.targetCapacity;
  club.stadiumProject = null;
  club.fanSupport = Math.min(100, club.fanSupport + (proj.type === 'new_stadium' ? 10 : 6));
  club.morale = Math.min(100, club.morale + 5);

  nextNews.unshift({
    id: `news_stad_done_${Date.now()}`,
    week,
    outlet: league?.mediaOutlets[0] ?? 'Sky Sports',
    headline: isPt
      ? proj.type === 'new_stadium'
        ? `INAUGURAÇÃO! ${club.name} estreia o novo estádio ${proj.targetName} (${proj.targetCapacity.toLocaleString()} lugares)!`
        : `OBRA CONCLUÍDA! ${proj.targetName} reabre ampliado para ${proj.targetCapacity.toLocaleString()} torcedores!`
      : proj.type === 'new_stadium'
      ? `GRAND OPENING! ${club.name} unveil brand-new ${proj.targetName} (${proj.targetCapacity.toLocaleString()} capacity)!`
      : `RENOVATION COMPLETE! ${proj.targetName} expands to ${proj.targetCapacity.toLocaleString()} seats!`,
    body: isPt
      ? `A torcida lota as arquibancadas e a receita semanal de bilheteria do ${club.name} sobe imediatamente.`
      : `Supporters celebrate the upgraded home of ${club.name}, boosting weekly matchday revenue immediately.`,
    category: 'board',
  });

  nextInbox.unshift({
    id: `msg_stad_done_${Date.now()}`,
    week,
    sender: isPt ? 'Presidente do Clube' : 'Club Chairman',
    role: `${isPt ? 'Diretoria' : 'Board of Directors'} (${club.shortName})`,
    subject: isPt ? `Obra concluída: ${proj.targetName}!` : `Stadium complete: ${proj.targetName}!`,
    body: isPt
      ? `As obras foram concluídas com sucesso! Nossa nova capacidade é de ${proj.targetCapacity.toLocaleString()} lugares.`
      : `Construction is officially finished! Our new stadium capacity is ${proj.targetCapacity.toLocaleString()} seats.`,
    read: false,
    tone: 'positive',
    threadId: 'board_chairman',
  });
}

export function setClubTicketPolicy(
  state: GameState,
  policy: 'low' | 'standard' | 'high'
): GameState {
  const club = state.clubs[state.userClubId];
  if (!club) return state;
  return {
    ...state,
    clubs: {
      ...state.clubs,
      [club.id]: { ...club, ticketPolicy: policy },
    },
  };
}

export function setClubAcademyLevel(
  state: GameState,
  level: 'minimal' | 'standard' | 'elite'
): GameState {
  const club = state.clubs[state.userClubId];
  if (!club) return state;
  return {
    ...state,
    clubs: {
      ...state.clubs,
      [club.id]: { ...club, academyLevel: level },
    },
  };
}

export function renegotiateSponsorDeal(
  state: GameState,
  slot: 'shirt' | 'kit' | 'sleeve',
  language: Language = 'en'
): { state: GameState; improved: boolean; message: string } {
  const isPt = language === 'pt-BR';
  const club = state.clubs[state.userClubId];
  const league = state.leagues[state.userLeagueId];
  if (!club) return { state, improved: false, message: isPt ? 'Clube não encontrado.' : 'Club not found.' };

  const existing = club.sponsorBoosts?.[slot];
  if (existing && existing.negotiatedSeason === state.season) {
    return {
      state,
      improved: false,
      message: isPt
        ? 'Você já renegociou este patrocínio nesta temporada. Tente novamente na próxima.'
        : 'You have already renegotiated this sponsor this season. Try again next season.',
    };
  }

  // Leverage based on fan support, recent wins, and board confidence
  const recentWins = club.recentForm.slice(-5).filter((r) => r === 'W').length;
  const leverage = club.fanSupport * 0.5 + club.boardConfidence * 0.25 + recentWins * 6 + Math.random() * 20;
  const currentMult = existing?.multiplier ?? 1;

  if (leverage >= 62) {
    const gain = 0.15 + Math.random() * 0.18; // +15% to +33%
    const nextMult = Number(Math.min(1.8, currentMult + gain).toFixed(2));
    const pctGain = Math.round(gain * 100);
    const nextClub: Club = {
      ...club,
      sponsorBoosts: {
        ...(club.sponsorBoosts ?? {}),
        [slot]: {
          multiplier: nextMult,
          negotiatedSeason: state.season,
          extraYears: (existing?.extraYears ?? 0) + 1,
        },
      },
    };
    const newsItem: NewsItem = {
      id: `news_sp_ren_${slot}_${Date.now()}`,
      week: state.week,
      outlet: league?.mediaOutlets[0] ?? 'Sky Sports',
      headline: isPt
        ? `MERCADO COMERCIAL: ${club.name} renegocia patrocínio com aumento de +${pctGain}%!`
        : `COMMERCIAL BOOST: ${club.name} renegotiate sponsorship deal for +${pctGain}% more revenue!`,
      body: isPt
        ? `Com a torcida em alta, o departamento comercial do ${club.name} fechou um contrato aprimorado e ampliou a parceria por mais 1 ano.`
        : `Backed by strong supporter momentum, ${club.name} secured an upgraded commercial payout and a 1-year extension.`,
      category: 'board',
    };
    return {
      state: {
        ...state,
        clubs: { ...state.clubs, [club.id]: nextClub },
        news: [newsItem, ...state.news].slice(0, 60),
      },
      improved: true,
      message: isPt
        ? `Sucesso! O patrocinador aceitou reajustar o contrato em +${pctGain}% e estender por +1 ano.`
        : `Success! The sponsor agreed to a +${pctGain}% payout increase and a 1-year extension.`,
    };
  }

  // Rejected — lock for this season
  const nextClub: Club = {
    ...club,
    sponsorBoosts: {
      ...(club.sponsorBoosts ?? {}),
      [slot]: {
        multiplier: currentMult,
        negotiatedSeason: state.season,
        extraYears: existing?.extraYears ?? 0,
      },
    },
  };
  return {
    state: {
      ...state,
      clubs: { ...state.clubs, [club.id]: nextClub },
    },
    improved: false,
    message: isPt
      ? 'O patrocinador recusou o aumento por enquanto — melhore o apoio da torcida e os resultados em campo para ganhar poder de barganha.'
      : 'The sponsor declined an increase for now — build stronger fan support and matchday form to improve your leverage.',
  };
}
