import React, { useMemo, useState } from 'react';
import { GameState, Language } from '../types/game';
import { computeClubFinances } from '../engine/finances';
import { usePersonProfile } from './PersonProfileModal';
import {
  Landmark,
  TrendingUp,
  TrendingDown,
  Users,
  Ticket,
  Handshake,
  ArrowLeftRight,
  AlertTriangle,
  CheckCircle2,
  Briefcase,
  Sparkles,
  Building2,
  MessageSquare,
  DollarSign,
} from 'lucide-react';

interface FinancesViewProps {
  state: GameState;
  language: Language;
  onSetTicketPolicy: (policy: 'low' | 'standard' | 'high') => void;
  onSetAcademyLevel: (level: 'minimal' | 'standard' | 'elite') => void;
  onNegotiateSponsor: (slot: 'shirt' | 'kit' | 'sleeve', brand: string) => void;
  onGoToStaff: () => void;
  onGoToYouth: () => void;
  onGoToClub: () => void;
}

export const FinancesView: React.FC<FinancesViewProps> = ({
  state,
  language,
  onSetTicketPolicy,
  onSetAcademyLevel,
  onNegotiateSponsor,
  onGoToStaff,
  onGoToYouth,
  onGoToClub,
}) => {
  const isPt = language === 'pt-BR';
  const [payrollSort, setPayrollSort] = useState<'wage' | 'contract' | 'rating'>('wage');
  const { openPlayerProfile, openStaffProfile } = usePersonProfile();

  const userClub = state.clubs[state.userClubId];
  const league = state.leagues[state.userLeagueId];
  const staff = state.clubStaff ?? [];

  const fin = useMemo(
    () => computeClubFinances(userClub, staff, league, state),
    [userClub, staff, league, state]
  );

  const sortedPlayers = useMemo(() => {
    const arr = [...userClub.players];
    if (payrollSort === 'wage') {
      arr.sort((a, b) => (b.wageK ?? 0) - (a.wageK ?? 0) || b.rating - a.rating);
    } else if (payrollSort === 'contract') {
      arr.sort((a, b) => (a.contractYears ?? 2) - (b.contractYears ?? 2) || (b.wageK ?? 0) - (a.wageK ?? 0));
    } else {
      arr.sort((a, b) => b.rating - a.rating || (b.wageK ?? 0) - (a.wageK ?? 0));
    }
    return arr;
  }, [userClub.players, payrollSort]);

  const healthMeta = {
    rich: {
      label: isPt ? 'Rico / Excelente' : 'Rich / Excellent',
      cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    },
    healthy: {
      label: isPt ? 'Saudável' : 'Healthy',
      cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    },
    stable: {
      label: isPt ? 'Estável' : 'Stable',
      cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    },
    tight: {
      label: isPt ? 'Apertado' : 'Tight',
      cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    },
    danger: {
      label: isPt ? 'Crítico' : 'In Danger',
      cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    },
  }[fin.healthStatus];

  const wagePct = Math.min(130, Math.round((fin.totalWagesK / Math.max(1, fin.wageBudgetK)) * 100));
  const ticketPolicy = userClub.ticketPolicy ?? 'standard';
  const academyLevel = userClub.academyLevel ?? 'standard';

  const incomeRows = [
    {
      label: isPt ? 'Bilheteria e Matchday' : 'Matchday & Tickets',
      val: fin.matchdayIncomeK,
      color: 'bg-emerald-500',
    },
    {
      label: isPt ? 'Patrocínios e Comerciais' : 'Sponsorship Deals',
      val: fin.sponsorshipIncomeK,
      color: 'bg-sky-500',
    },
    {
      label: isPt ? 'Direitos de TV' : 'TV & Broadcast Rights',
      val: fin.tvIncomeK,
      color: 'bg-indigo-500',
    },
    {
      label: isPt ? 'Camisas e Merchandising' : 'Merchandising & Retail',
      val: fin.merchIncomeK,
      color: 'bg-teal-500',
    },
    ...(fin.continentalIncomeK > 0
      ? [
          {
            label: isPt ? 'Cotas Continentais (UCL/LIB)' : 'Continental Cup Bonus',
            val: fin.continentalIncomeK,
            color: 'bg-amber-400',
          },
        ]
      : []),
  ];

  const expenseRows = [
    {
      label: isPt ? 'Salários do Elenco' : 'Player Payroll',
      val: fin.playerWagesK,
      color: 'bg-rose-500',
    },
    {
      label: isPt ? 'Comissão Técnica' : 'Backroom Staff',
      val: fin.staffWagesK,
      color: 'bg-orange-500',
    },
    {
      label: isPt ? 'Operação e Manutenção do Estádio' : 'Stadium Operations',
      val: fin.stadiumOpsK,
      color: 'bg-amber-500',
    },
    {
      label: isPt ? 'Base e Rede de Olheiros' : 'Youth Academy & Scouting',
      val: fin.academyScoutingK,
      color: 'bg-purple-500',
    },
  ];

  const slotLabel = (slot: 'shirt' | 'kit' | 'sleeve') => {
    if (slot === 'shirt') return isPt ? 'Patrocínio Master' : 'Main Shirt Sponsor';
    if (slot === 'kit') return isPt ? 'Material Esportivo' : 'Kit Manufacturer';
    return isPt ? 'Parceiro Comercial / Manga' : 'Sleeve & Stadium Partner';
  };

  const roleLabel = (role: string) => {
    if (!isPt) {
      return role === 'assistant'
        ? 'Assistant Manager'
        : role === 'scout'
        ? 'Chief Scout'
        : role === 'physio'
        ? 'Head Physio'
        : role === 'youth_coach'
        ? 'Youth Coach'
        : 'Sports Psychologist';
    }
    return role === 'assistant'
      ? 'Auxiliar Técnico'
      : role === 'scout'
      ? 'Chefe de Scout'
      : role === 'physio'
      ? 'Fisioterapeuta Chefe'
      : role === 'youth_coach'
      ? 'Técnico da Base'
      : 'Psicóloga Esportiva';
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{isPt ? 'Caixa / Orçamento' : 'Club Balance / Budget'}</span>
            <Landmark className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-mono font-black text-emerald-400">£{userClub.budgetM}M</div>
          <div className="flex items-center gap-1.5 pt-0.5">
            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${healthMeta.cls}`}>
              {healthMeta.label}
            </span>
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{isPt ? 'Fluxo Semanal Líquido' : 'Net Weekly Cashflow'}</span>
            {fin.netWeeklyK >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-400" />
            )}
          </div>
          <div
            className={`text-2xl font-mono font-black ${
              fin.netWeeklyK >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {fin.netWeeklyK >= 0 ? '+' : ''}£{fin.netWeeklyK}k/w
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {fin.netWeeklyM >= 0 ? '+' : ''}£{fin.netWeeklyM}M / {isPt ? 'semana' : 'week'}
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{isPt ? 'Projeção Fim de Temporada' : 'Projected Season-End'}</span>
            <Briefcase className="w-4 h-4 text-sky-400" />
          </div>
          <div
            className={`text-2xl font-mono font-black ${
              fin.projectedEndBalanceM >= 0 ? 'text-sky-300' : 'text-rose-400'
            }`}
          >
            £{fin.projectedEndBalanceM}M
          </div>
          <div className="text-[11px] text-slate-400">
            {fin.remainingWeeks} {isPt ? 'rodadas restantes' : 'weeks remaining'}
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{isPt ? 'Saldo de Transferências' : 'Season Transfer Net'}</span>
            <ArrowLeftRight className="w-4 h-4 text-indigo-400" />
          </div>
          <div
            className={`text-2xl font-mono font-black ${
              fin.transferNetM >= 0 ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {fin.transferNetM >= 0 ? '+' : ''}£{fin.transferNetM}M
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {isPt ? 'Gasto' : 'Spent'}: £{fin.transferSpentM}M • {isPt ? 'Vendas' : 'Sales'}: £{fin.transferReceivedM}M
          </div>
        </div>
      </div>

      {/* Wage Budget Utilization Bar */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-400" />
            <h3 className="font-bold text-sm text-slate-100">
              {isPt ? 'Orçamento Salarial (Elenco e Comissão)' : 'Weekly Wage Budget (Squad & Staff)'}
            </h3>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className={fin.overWageBudget ? 'text-rose-400 font-bold' : 'text-slate-100 font-bold'}>
              £{fin.totalWagesK}k/w
            </span>
            <span className="text-slate-500">/</span>
            <span className="text-slate-300">£{fin.wageBudgetK}k/w</span>
            {fin.overWageBudget ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 font-sans text-[10px] font-bold">
                <AlertTriangle className="w-3 h-3" />
                {isPt ? 'ACIMA DO TETO' : 'OVER BUDGET'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-sans text-[10px] font-bold">
                <CheckCircle2 className="w-3 h-3" />
                {wagePct}% {isPt ? 'em uso' : 'used'}
              </span>
            )}
          </div>
        </div>

        <div className="h-3 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all ${
              fin.overWageBudget ? 'bg-rose-500' : wagePct > 85 ? 'bg-amber-400' : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.min(100, wagePct)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-400">
          <span>
            {isPt ? 'Elenco' : 'Players'}: <strong className="font-mono text-slate-200">£{fin.playerWagesK}k/w</strong> •{' '}
            {isPt ? 'Comissão' : 'Staff'}: <strong className="font-mono text-slate-200">£{fin.staffWagesK}k/w</strong>
          </span>
          <span>
            {isPt ? 'Compromisso anual de salários' : 'Annual wage commitment'}:{' '}
            <strong className="font-mono text-slate-200">
              £{((fin.totalWagesK * 52) / 1000).toFixed(1)}M / {isPt ? 'ano' : 'yr'}
            </strong>
          </span>
        </div>
      </div>

      {/* Income vs Expenses Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Weekly Revenue */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-emerald-300 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              {isPt ? 'Receitas Semanais' : 'Weekly Income'}
            </h3>
            <span className="font-mono font-bold text-sm text-emerald-400">
              +£{fin.weeklyIncomeK}k/w
            </span>
          </div>
          <div className="space-y-3">
            {incomeRows.map((row) => {
              const pct = Math.round((row.val / Math.max(1, fin.weeklyIncomeK)) * 100);
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{row.label}</span>
                    <span className="font-mono text-slate-100">
                      £{row.val}k <span className="text-slate-500">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                    <div className={`h-full ${row.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Weekly Expenses + Interactive Academy/Scouting Budget Control */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-rose-300 flex items-center gap-2">
              <TrendingDown className="w-4 h-4" />
              {isPt ? 'Despesas Semanais' : 'Weekly Expenses'}
            </h3>
            <span className="font-mono font-bold text-sm text-rose-400">
              -£{fin.weeklyExpensesK}k/w
            </span>
          </div>
          <div className="space-y-3">
            {expenseRows.map((row) => {
              const pct = Math.round((row.val / Math.max(1, fin.weeklyExpensesK)) * 100);
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{row.label}</span>
                    <span className="font-mono text-slate-100">
                      £{row.val}k <span className="text-slate-500">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                    <div className={`h-full ${row.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Youth Academy & Scouting Investment Control */}
          <div className="pt-3 border-t border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                {isPt ? 'Investimento na Base e Scout' : 'Academy & Scouting Investment'}
              </span>
              <button
                onClick={onGoToYouth}
                className="text-[11px] px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-200 font-bold cursor-pointer"
              >
                {isPt
                  ? `Ver Base (${userClub.youthProspects?.length ?? 0})`
                  : `View Academy (${userClub.youthProspects?.length ?? 0})`}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['minimal', isPt ? 'Austeridade (-35%)' : 'Minimal (-35%)'],
                  ['standard', isPt ? 'Padrão' : 'Standard'],
                  ['elite', isPt ? 'Elite (+50%)' : 'Elite (+50%)'],
                ] as const
              ).map(([lvl, lbl]) => (
                <button
                  key={lvl}
                  onClick={() => onSetAcademyLevel(lvl)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    academyLevel === lvl
                      ? 'bg-purple-500/20 text-purple-200 border-purple-500/50'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Stadium Tickets + Active Sponsorships */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Stadium & Ticket Policy */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2">
              <Ticket className="w-4 h-4 text-amber-400" />
              {isPt ? 'Estádio e Ingressos (Matchday)' : 'Stadium & Ticket Pricing'}
            </h3>
            <button
              onClick={onGoToClub}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Building2 className="w-3 h-3" />
              {isPt ? 'Reformar / Ampliar' : 'Expand Stadium'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-500">
                {isPt ? 'Público Médio' : 'Avg Attendance'}
              </div>
              <div className="text-base font-mono font-bold text-slate-100 mt-0.5">
                {fin.avgAttendance.toLocaleString()}
              </div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-500">
                {isPt ? 'Capacidade' : 'Capacity'}
              </div>
              <div className="text-base font-mono font-bold text-slate-300 mt-0.5">
                {fin.stadiumCapacity.toLocaleString()}
              </div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-500">
                {isPt ? 'Ingresso Médio' : 'Avg Ticket'}
              </div>
              <div className="text-base font-mono font-bold text-emerald-400 mt-0.5">
                £{fin.avgTicketPrice}
              </div>
            </div>
          </div>

          {/* Interactive Ticket Pricing Selector */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300 font-semibold">
                {isPt ? 'Política de Preço de Ingressos' : 'Ticket Pricing Policy'}
              </span>
              <span className="font-mono font-bold text-emerald-300">{fin.attendancePct}% {isPt ? 'lotação' : 'fill'}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['low', isPt ? 'Popular (-20%)' : 'Fan-Friendly (-20%)'],
                  ['standard', isPt ? 'Padrão' : 'Standard'],
                  ['high', isPt ? 'Premium (+25%)' : 'Premium (+25%)'],
                ] as const
              ).map(([pol, lbl]) => (
                <button
                  key={pol}
                  onClick={() => onSetTicketPolicy(pol)}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    ticketPolicy === pol
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              {ticketPolicy === 'low'
                ? isPt
                  ? 'Ingressos populares aumentam a lotação (+8%) e elevam o apoio da torcida (+1/semana).'
                  : 'Lower prices boost stadium fill (+8%) and grow fan support (+1/week).'
                : ticketPolicy === 'high'
                ? isPt
                  ? 'Ingressos premium elevam a receita por torcedor, mas reduzem a lotação (-7%) e irritam a torcida em derrotas.'
                  : 'Premium prices maximize revenue per fan, but reduce attendance (-7%) and risk fan backlash after losses.'
                : isPt
                ? `Preço equilibrado. O apoio da torcida (${userClub.fanSupport}/100) e a fase em campo moldam a bilheteria.`
                : `Balanced pricing. Fan support (${userClub.fanSupport}/100) and form shape weekly matchday revenue.`}
            </p>
          </div>
        </div>

        {/* Interactive Sponsorship Deals */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2">
              <Handshake className="w-4 h-4 text-sky-400" />
              {isPt ? 'Contratos de Patrocínio Ativos' : 'Active Sponsorship Deals'}
            </h3>
            <span className="text-xs font-mono font-bold text-sky-300">
              £{fin.sponsorshipIncomeK}k/w
            </span>
          </div>

          <div className="space-y-2.5">
            {fin.sponsorships.map((sp) => {
              const negotiatedThisSeason =
                userClub.sponsorBoosts?.[sp.slot]?.negotiatedSeason === state.season;
              return (
                <div
                  key={sp.id}
                  className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-100 truncate">{sp.brand}</div>
                    <div className="text-[11px] text-slate-400">
                      {slotLabel(sp.slot)} •{' '}
                      <span className="text-slate-300">
                        {sp.yearsRemaining}{' '}
                        {isPt
                          ? sp.yearsRemaining === 1
                            ? 'ano restante'
                            : 'anos restantes'
                          : sp.yearsRemaining === 1
                          ? 'yr left'
                          : 'yrs left'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right font-mono">
                      <div className="font-bold text-emerald-400">£{sp.weeklyK}k/w</div>
                      <div className="text-[10px] text-slate-500">
                        £{sp.annualM}M/{isPt ? 'ano' : 'yr'}
                      </div>
                    </div>
                    <button
                      onClick={() => onNegotiateSponsor(sp.slot, sp.brand)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition cursor-pointer ${
                        negotiatedThisSeason
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                          : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-500/40 text-sky-200'
                      }`}
                    >
                      <MessageSquare className="w-3 h-3" />
                      {isPt ? 'Negociar' : 'Negotiate'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Multi-Year Transfer Installments (Future Budget Commitments) */}
      {(userClub.transferInstallments?.length ?? 0) > 0 && (
        <div className="bg-slate-900/80 border border-amber-500/35 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm text-amber-300 flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4" />
              {isPt
                ? 'Parcelas de Transferência Ativas (Orçamentos Futuros)'
                : 'Active Transfer Installments (Future Budget Commitments)'}
            </h3>
            <span className="text-xs font-mono font-bold text-amber-200">
              -£{fin.annualInstallmentDebtM}M/{isPt ? 'ano' : 'yr'} • {isPt ? 'Saldo Devedor' : 'Total Owed'}: £{fin.totalInstallmentDebtM}M
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(userClub.transferInstallments ?? []).map((inst) => (
              <div
                key={inst.id}
                className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-100">{inst.playerName}</div>
                  <div className="text-[11px] text-slate-400">
                    {isPt ? 'Para' : 'Owed to'} {inst.toClubName} •{' '}
                    <span className="text-amber-300 font-semibold">
                      {inst.yearsRemaining}{' '}
                      {isPt
                        ? inst.yearsRemaining === 1
                          ? 'parcela anual restante'
                          : 'parcelas anuais restantes'
                        : inst.yearsRemaining === 1
                        ? 'yearly installment left'
                        : 'yearly installments left'}
                    </span>
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div className="font-bold text-rose-300">-£{inst.annualPaymentM}M/{isPt ? 'ano' : 'yr'}</div>
                  <div className="text-[10px] text-slate-500">
                    {isPt ? 'Restante' : 'Left'}: £{Number((inst.annualPaymentM * inst.yearsRemaining).toFixed(1))}M
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Financial Movements / Cash Origin Ledger */}
      {(userClub.financeLedger?.length ?? 0) > 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-400" />
              {isPt
                ? 'Origem das Finanças e Movimentações Recentes'
                : 'Cash Origins & Recent Financial Movements'}
            </h3>
            <span className="text-[11px] text-slate-400">
              {userClub.financeLedger!.length}{' '}
              {isPt ? 'registros' : 'entries'}
            </span>
          </div>
          <div className="divide-y divide-slate-800/70 max-h-[260px] overflow-y-auto pr-1">
            {userClub.financeLedger!.map((entry) => (
              <div
                key={entry.id}
                className="py-2 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-200 truncate">{entry.label}</div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {entry.season} • {isPt ? `Rodada ${entry.week}` : `Week ${entry.week}`}
                  </div>
                </div>
                <span
                  className={`font-mono font-bold shrink-0 ${
                    entry.amountM >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {entry.amountM >= 0 ? '+' : ''}£{entry.amountM}M
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payroll Commitments: Squad + Staff */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Squad Payroll Table */}
        <div className="lg:col-span-8 bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold text-sm text-slate-100">
              {isPt
                ? `Compromissos Salariais do Elenco (${userClub.players.length})`
                : `Squad Wage Commitments (${userClub.players.length})`}
            </h3>
            <div className="flex items-center gap-1.5 text-xs">
              {(
                [
                  ['wage', isPt ? 'Maior Salário' : 'Highest Wage'],
                  ['contract', isPt ? 'Contrato Curto' : 'Expiring Soon'],
                  ['rating', 'OVR'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setPayrollSort(key)}
                  className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer ${
                    payrollSort === key
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/90 text-[10px] uppercase tracking-wider text-slate-400 sticky top-0">
                <tr>
                  <th className="px-4 py-2.5">{isPt ? 'Jogador' : 'Player'}</th>
                  <th className="px-2.5 py-2.5 text-center">Pos</th>
                  <th className="px-2.5 py-2.5 text-center">OVR</th>
                  <th className="px-2.5 py-2.5 text-center">{isPt ? 'Contrato' : 'Contract'}</th>
                  <th className="px-3 py-2.5 text-right">{isPt ? 'Semanal' : 'Weekly'}</th>
                  <th className="px-3 py-2.5 text-right">{isPt ? 'Anual' : 'Annual'}</th>
                  <th className="px-4 py-2.5 text-right">% {isPt ? 'Folha' : 'Share'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {sortedPlayers.map((p) => {
                  const annualM = Number((((p.wageK ?? 0) * 52) / 1000).toFixed(2));
                  const sharePct = Math.round(((p.wageK ?? 0) / Math.max(1, fin.playerWagesK)) * 100);
                  return (
                    <tr key={p.id} className="hover:bg-slate-800/35">
                      <td className="px-4 py-2 font-semibold">
                        <button
                          onClick={() => openPlayerProfile(p, userClub)}
                          className="text-slate-100 hover:text-emerald-300 hover:underline cursor-pointer text-left"
                        >
                          {p.name}
                        </button>
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono text-slate-400">{p.position}</td>
                      <td className="px-2.5 py-2 text-center font-mono font-bold text-emerald-400">{p.rating}</td>
                      <td className="px-2.5 py-2 text-center font-mono">
                        <span className={(p.contractYears ?? 2) <= 1 ? 'text-rose-400 font-bold' : 'text-slate-300'}>
                          {p.contractYears ?? 2}y
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-slate-100">
                        £{p.wageK}k
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-400">£{annualM}M</td>
                      <td className="px-4 py-2 text-right font-mono text-slate-400">{sharePct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Backroom Staff Payroll + Manage Staff Shortcut */}
        <div className="lg:col-span-4 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-slate-100">
                {isPt ? 'Comissão Técnica' : 'Backroom Staff'}
              </h3>
              <span className="font-mono font-bold text-[11px] text-orange-300">£{fin.staffWagesK}k/w</span>
            </div>
            <button
              onClick={onGoToStaff}
              className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-200 text-[11px] font-bold cursor-pointer"
            >
              {isPt ? 'Contratar / Demitir' : 'Hire / Fire'}
            </button>
          </div>

          {staff.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {isPt ? 'Nenhum membro contratado.' : 'No staff currently employed.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {staff.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <button
                      onClick={() => openStaffProfile(s)}
                      className="font-bold text-slate-100 hover:text-emerald-300 hover:underline truncate block text-left cursor-pointer"
                    >
                      {s.name}
                    </button>
                    <div className="text-[11px] text-slate-400">
                      {roleLabel(s.role)} • {s.rating} OVR
                    </div>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div className="font-bold text-slate-200">£{s.wageK}k/w</div>
                    <div className="text-[10px] text-slate-500">
                      £{((s.wageK * 52) / 1000).toFixed(2)}M/{isPt ? 'ano' : 'yr'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
