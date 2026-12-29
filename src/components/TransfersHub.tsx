import React, { useMemo, useState } from 'react';
import { Club, GameState, Language, LeagueId, Player, Position } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { getPlayerPersonality } from '../data/personalities';
import { ALL_COUNTRIES, fairWeeklyWageK, getFreeAgentCompetition } from '../data/freeAgents';
import { computeClubFinances } from '../engine/finances';
import { t, translateArchetype } from '../i18n';
import {
  Search,
  ArrowLeftRight,
  ArrowRight,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Handshake,
  DollarSign,
  UserPlus,
  Globe,
} from 'lucide-react';

interface TransfersHubProps {
  state: GameState;
  language: Language;
  onSubmitBid: (fromClubId: string, playerId: string, feeM: number) => void;
  onCompleteBid: (bidId: string, finalFeeM: number) => void;
  onToggleListing: (playerId: string, askingPriceM: number) => void;
  onRespondOffer: (
    offerId: string,
    action: 'accept' | 'decline' | 'counter',
    counterM?: number
  ) => string;
  onOpenManagerChat: (clubId: string) => void;
  onNegotiateAgent: (clubId: string, playerId: string) => void;
  onSignFreeAgent: (
    playerId: string,
    years: number,
    wageK: number,
    bonusM: number
  ) => { accepted: boolean; message: string; demandedWageK?: number; demandedBonusM?: number };
}

type TransferSubTab = 'market' | 'free_agents' | 'bids' | 'sell' | 'offers' | 'history';

export const TransfersHub: React.FC<TransfersHubProps> = ({
  state,
  language,
  onSubmitBid,
  onCompleteBid,
  onToggleListing,
  onRespondOffer,
  onOpenManagerChat,
  onNegotiateAgent,
  onSignFreeAgent,
}) => {
  const [askInputs, setAskInputs] = useState<Record<string, number>>({});
  const [counterInputs, setCounterInputs] = useState<Record<string, number>>({});
  const [offerFeedback, setOfferFeedback] = useState<string | null>(null);
  const [faCountry, setFaCountry] = useState<string>('ALL');
  const [faPos, setFaPos] = useState<'ALL' | Position>('ALL');
  const [faSearch, setFaSearch] = useState('');
  const [faTarget, setFaTarget] = useState<Player | null>(null);
  const [faYears, setFaYears] = useState<number>(2);
  const [faWageK, setFaWageK] = useState<number>(35);
  const [faBonusM, setFaBonusM] = useState<number>(0);
  const [faFeedback, setFaFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const isPt = language === 'pt-BR';
  const [subTab, setSubTab] = useState<TransferSubTab>('market');
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [ageFilter, setAgeFilter] = useState<'ALL' | 'U21' | 'PRIME' | 'VET'>('ALL');
  const [affordableOnly, setAffordableOnly] = useState(true);
  const [sortBy, setSortBy] = useState<'rating' | 'value' | 'age'>('rating');

  // World Transfers / History filters
  const [histScope, setHistScope] = useState<'all' | 'my_league' | 'my_club' | 'other_leagues'>('all');
  const [histLeague, setHistLeague] = useState<'ALL' | LeagueId>('ALL');
  const [histPos, setHistPos] = useState<'ALL' | Position>('ALL');
  const [histDealType, setHistDealType] = useState<'all' | 'paid' | 'free' | 'managers'>('all');
  const [histSearch, setHistSearch] = useState('');
  const [histSort, setHistSort] = useState<'recent' | 'fee' | 'rating'>('recent');

  // Active bid modal target
  const [bidTarget, setBidTarget] = useState<{ club: Club; player: Player } | null>(null);
  const [bidAmount, setBidAmount] = useState<number>(10);

  const userClub = state.clubs[state.userClubId];
  const bids = state.transferBids ?? [];
  const history = state.transferHistory ?? [];
  const managerChanges = state.managerChanges ?? [];
  const openBidsCount = bids.filter((b) => b.status === 'accepted' || b.status === 'countered').length;
  const offers = state.incomingOffers ?? [];
  const pendingOffers = offers.filter((o) => o.status === 'pending');
  const freeAgents = state.freeAgents ?? [];

  // Normalize all player transfer records + managerial firings/hirings into one unified feed
  const normalizedFeed = useMemo(() => {
    const clubByName = new Map<string, Club>();
    for (const c of Object.values(state.clubs)) {
      clubByName.set(c.name.toLowerCase(), c);
    }

    const playerItems = history.map((tr) => {
      const matchedOther = clubByName.get((tr.otherClubName ?? '').toLowerCase());
      const fromClubId =
        tr.fromClubId ?? (tr.type === 'out' ? userClub.id : tr.type === 'in' ? matchedOther?.id : undefined);
      const toClubId =
        tr.toClubId ?? (tr.type === 'in' ? userClub.id : tr.type === 'out' ? matchedOther?.id : undefined);
      const fromClub = fromClubId ? state.clubs[fromClubId] : undefined;
      const toClub = toClubId ? state.clubs[toClubId] : undefined;

      const fromClubName =
        tr.fromClubName ??
        fromClub?.name ??
        (tr.type === 'out' ? userClub.name : tr.otherClubName || (isPt ? 'Agente Livre' : 'Free Agent'));
      const toClubName =
        tr.toClubName ?? toClub?.name ?? (tr.type === 'in' ? userClub.name : tr.otherClubName || 'Club');
      const fromLeagueId = tr.fromLeagueId ?? fromClub?.leagueId;
      const toLeagueId = tr.toLeagueId ?? toClub?.leagueId;
      const isFree =
        tr.isFreeAgent ??
        (tr.feeM === 0 &&
          (fromClubName.toLowerCase().includes('free') || fromClubName.toLowerCase().includes('agente livre')));
      const involvesUserClub =
        fromClubId === userClub.id || toClubId === userClub.id || tr.type === 'in' || tr.type === 'out';
      const involvesUserLeague =
        fromLeagueId === state.userLeagueId || toLeagueId === state.userLeagueId || involvesUserClub;

      return {
        kind: 'player' as const,
        ...tr,
        fromClub,
        toClub,
        fromClubId,
        toClubId,
        fromClubName,
        toClubName,
        fromLeagueId,
        toLeagueId,
        isFree,
        involvesUserClub,
        involvesUserLeague,
      };
    });

    const managerItems = managerChanges.map((mc) => {
      const club = state.clubs[mc.clubId];
      const involvesUserClub =
        mc.clubId === userClub.id ||
        mc.oldManager === state.managerName ||
        mc.newManager === state.managerName;
      const involvesUserLeague = mc.leagueId === state.userLeagueId || involvesUserClub;
      return {
        kind: 'manager' as const,
        id: mc.id,
        week: mc.week,
        clubId: mc.clubId,
        club,
        clubName: mc.clubName,
        leagueId: mc.leagueId,
        oldManager: mc.oldManager,
        newManager: mc.newManager,
        reason: mc.reason,
        feeM: 0,
        rating: 0,
        involvesUserClub,
        involvesUserLeague,
      };
    });

    return [...playerItems, ...managerItems].sort((a, b) => b.week - a.week);
  }, [history, managerChanges, state.clubs, state.userLeagueId, state.managerName, userClub.id, userClub.name, isPt]);

  const filteredHistory = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    const list = normalizedFeed.filter((item) => {
      if (histScope === 'my_league' && !item.involvesUserLeague) return false;
      if (histScope === 'my_club' && !item.involvesUserClub) return false;
      if (histScope === 'other_leagues' && item.involvesUserLeague) return false;

      if (item.kind === 'manager') {
        if (histDealType === 'paid' || histDealType === 'free') return false;
        if (histPos !== 'ALL') return false;
        if (histLeague !== 'ALL' && item.leagueId !== histLeague) return false;
        if (q) {
          const leagueName = state.leagues[item.leagueId]?.name.toLowerCase() ?? '';
          const matches =
            item.clubName.toLowerCase().includes(q) ||
            item.oldManager.toLowerCase().includes(q) ||
            item.newManager.toLowerCase().includes(q) ||
            item.reason.toLowerCase().includes(q) ||
            leagueName.includes(q);
          if (!matches) return false;
        }
        return true;
      }

      if (histDealType === 'managers') return false;
      if (histLeague !== 'ALL' && item.fromLeagueId !== histLeague && item.toLeagueId !== histLeague) return false;
      if (histPos !== 'ALL' && item.position !== histPos) return false;
      if (histDealType === 'paid' && (item.isFree || item.feeM <= 0)) return false;
      if (histDealType === 'free' && !item.isFree && item.feeM > 0) return false;
      if (q) {
        const fromLeagueName = item.fromLeagueId ? state.leagues[item.fromLeagueId]?.name.toLowerCase() ?? '' : '';
        const toLeagueName = item.toLeagueId ? state.leagues[item.toLeagueId]?.name.toLowerCase() ?? '' : '';
        const matches =
          item.playerName.toLowerCase().includes(q) ||
          item.fromClubName.toLowerCase().includes(q) ||
          item.toClubName.toLowerCase().includes(q) ||
          fromLeagueName.includes(q) ||
          toLeagueName.includes(q);
        if (!matches) return false;
      }
      return true;
    });

    if (histSort === 'fee') {
      return [...list].sort((a, b) => b.feeM - a.feeM || b.rating - a.rating || b.week - a.week);
    }
    if (histSort === 'rating') {
      return [...list].sort((a, b) => b.rating - a.rating || b.feeM - a.feeM || b.week - a.week);
    }
    return list;
  }, [normalizedFeed, histScope, histLeague, histPos, histDealType, histSearch, histSort, state.leagues]);

  const sortedLeaguesList = useMemo(() => {
    return Object.values(state.leagues).sort((a, b) => {
      if (a.id === state.userLeagueId) return -1;
      if (b.id === state.userLeagueId) return 1;
      return a.country.localeCompare(b.country) || a.tier - b.tier;
    });
  }, [state.leagues, state.userLeagueId]);

  const filteredFreeAgents = useMemo(() => {
    const q = faSearch.trim().toLowerCase();
    return freeAgents
      .filter((p) => {
        if (faCountry !== 'ALL' && p.nationality !== faCountry) return false;
        if (faPos !== 'ALL' && p.position !== faPos) return false;
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !(p.nationality ?? '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.rating - a.rating || a.age - b.age);
  }, [freeAgents, faCountry, faPos, faSearch]);

  const openFaModal = (p: Player) => {
    const comp = getFreeAgentCompetition(p);
    setFaTarget(p);
    setFaYears(p.age >= 34 ? 1 : 3);
    setFaWageK(Math.max(p.wageK, fairWeeklyWageK(p.rating, p.age)));
    setFaBonusM(comp.level === 'high' ? 1.5 : comp.level === 'medium' ? 0.5 : 0);
    setFaFeedback(null);
  };

  const handleSubmitFa = () => {
    if (!faTarget) return;
    const res = onSignFreeAgent(faTarget.id, faYears, faWageK, faBonusM);
    setFaFeedback({ ok: res.accepted, text: res.message });
    if (res.demandedWageK) setFaWageK(res.demandedWageK);
    if (res.demandedBonusM !== undefined) setFaBonusM(Math.min(userClub.budgetM, res.demandedBonusM));
    if (res.accepted) {
      setTimeout(() => {
        setFaTarget(null);
        setFaFeedback(null);
      }, 1000);
    }
  };

  const marketPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: { club: Club; player: Player }[] = [];

    for (const club of Object.values(state.clubs)) {
      if (club.id === state.userClubId) continue;
      for (const player of club.players) {
        if (posFilter !== 'ALL' && player.position !== posFilter) continue;
        if (affordableOnly && player.valueM > userClub.budgetM) continue;
        if (ageFilter === 'U21' && player.age > 21) continue;
        if (ageFilter === 'PRIME' && (player.age < 22 || player.age > 28)) continue;
        if (ageFilter === 'VET' && player.age < 29) continue;
        if (
          q &&
          !player.name.toLowerCase().includes(q) &&
          !club.name.toLowerCase().includes(q) &&
          !state.leagues[club.leagueId]?.name.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({ club, player });
      }
    }

    list.sort((a, b) => {
      if (sortBy === 'rating') return b.player.rating - a.player.rating || a.player.valueM - b.player.valueM;
      if (sortBy === 'value') return a.player.valueM - b.player.valueM;
      return a.player.age - b.player.age || b.player.rating - a.player.rating;
    });

    return list.slice(0, 60);
  }, [state.clubs, state.userClubId, state.leagues, search, posFilter, ageFilter, affordableOnly, sortBy, userClub.budgetM]);

  const openBidModal = (club: Club, player: Player) => {
    setBidTarget({ club, player });
    setBidAmount(Number(Math.min(userClub.budgetM, Math.max(1, player.valueM)).toFixed(1)));
  };

  const handleConfirmBid = () => {
    if (!bidTarget) return;
    onSubmitBid(bidTarget.club.id, bidTarget.player.id, bidAmount);
    setBidTarget(null);
    setSubTab('bids');
  };

  return (
    <div className="space-y-5">
      {/* Header & Sub-Tabs */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['market', t(language, 'tr_market'), <Search className="w-3.5 h-3.5" key="m" />],
              [
                'free_agents',
                `${isPt ? 'Agentes Livres' : 'Free Agents'} (${freeAgents.length})`,
                <UserPlus className="w-3.5 h-3.5" key="fa" />,
              ],
              [
                'bids',
                `${t(language, 'tr_bids')}${openBidsCount > 0 ? ` (${openBidsCount})` : ''}`,
                <Handshake className="w-3.5 h-3.5" key="b" />,
              ],
              ['sell', t(language, 'tr_sell'), <DollarSign className="w-3.5 h-3.5" key="s" />],
              [
                'offers',
                `${isPt ? 'Propostas Recebidas' : 'Incoming Offers'}${pendingOffers.length > 0 ? ` (${pendingOffers.length})` : ''}`,
                <MessageSquare className="w-3.5 h-3.5" key="o" />,
              ],
              [
                'history',
                `${isPt ? 'Lista de Transferências' : 'World Transfers'} (${history.length + managerChanges.length})`,
                <Globe className="w-3.5 h-3.5" key="h" />,
              ],
            ] as [TransferSubTab, string, React.ReactNode][]
          ).map(([id, label, icon]) => (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${
                subTab === id
                  ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        <div className="text-xs font-mono bg-slate-950 px-3.5 py-2 rounded-xl border border-slate-800">
          {t(language, 'tr_avail_budget')}:{' '}
          <strong className="text-emerald-400">£{userClub.budgetM}M</strong>
        </div>
      </div>

      {/* Club Finances & Weekly Wage / Staff Budget Breakdown */}
      {(() => {
        const fin = computeClubFinances(
          userClub,
          state.clubStaff ?? [],
          state.leagues[state.userLeagueId]
        );
        return (
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <span className="text-slate-400">{isPt ? 'Folha Elenco' : 'Player Wages'}: </span>
                <strong className="font-mono text-slate-100">£{fin.playerWagesK}k/w</strong>
              </div>
              <div>
                <span className="text-slate-400">{isPt ? 'Comissão Técnica' : 'Staff Wages'}: </span>
                <strong className="font-mono text-slate-100">£{fin.staffWagesK}k/w</strong>
              </div>
              <div>
                <span className="text-slate-400">{isPt ? 'Teto Salarial' : 'Wage Budget'}: </span>
                <strong
                  className={`font-mono ${fin.overWageBudget ? 'text-rose-400' : 'text-sky-300'}`}
                >
                  £{fin.totalWagesK}k / £{fin.wageBudgetK}k
                </strong>
              </div>
              <div>
                <span className="text-slate-400">{isPt ? 'Receita Semanal' : 'Weekly Revenue'}: </span>
                <strong className="font-mono text-emerald-300">£{fin.weeklyIncomeK}k/w</strong>
              </div>
            </div>

            <div className="flex items-center gap-2 font-mono">
              <span className="text-slate-400 font-sans">
                {isPt ? 'Fluxo Semanal' : 'Net Weekly'}:
              </span>
              <span
                className={`px-2 py-0.5 rounded-lg font-bold border ${
                  fin.netWeeklyK >= 0
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                }`}
              >
                {fin.netWeeklyK >= 0 ? '+' : ''}£{fin.netWeeklyK}k/w ({fin.netWeeklyM >= 0 ? '+' : ''}£{fin.netWeeklyM}M)
              </span>
            </div>
          </div>
        );
      })()}

      {/* SUB-TAB 1: SCOUT & TRANSFER MARKET */}
      {subTab === 'market' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[210px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search 7,200+ players by name, club, or league..."
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as ('ALL' | Position)[]).map((pos) => (
                <button
                  key={pos}
                  onClick={() => setPosFilter(pos)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    posFilter === pos
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>

            <select
              value={ageFilter}
              onChange={(e) => setAgeFilter(e.target.value as 'ALL' | 'U21' | 'PRIME' | 'VET')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
            >
              <option value="ALL">All Ages</option>
              <option value="U21">Wonderkids (≤21)</option>
              <option value="PRIME">Prime (22–28)</option>
              <option value="VET">Veterans (29+)</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'rating' | 'value' | 'age')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
            >
              <option value="rating">Sort: Highest OVR</option>
              <option value="value">Sort: Lowest Price</option>
              <option value="age">Sort: Youngest</option>
            </select>

            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={affordableOnly}
                onChange={(e) => setAffordableOnly(e.target.checked)}
                className="accent-emerald-500"
              />
              Within Budget
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-3 py-3">Club</th>
                  <th className="px-2.5 py-3 text-center">Pos</th>
                  <th className="px-2.5 py-3 text-center">Age</th>
                  <th className="px-2.5 py-3 text-center">OVR</th>
                  <th className="px-2.5 py-3 text-center">{isPt ? 'Contrato' : 'Contract'}</th>
                  <th className="px-3 py-3 text-right">Est. Value</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {marketPlayers.map(({ club, player }) => (
                  <tr key={player.id} className="hover:bg-slate-800/40 transition">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-100">{player.name}</div>
                      <div className="text-[10px] text-indigo-300/80">
                        {translateArchetype(getPlayerPersonality(player).archetype, language)}
                        {player.traits && player.traits.length > 0 ? ` • ${player.traits[0]}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <ClubBadge club={club} size="xs" />
                        <span className="text-slate-300 truncate max-w-[140px]">{club.name}</span>
                        <span className="text-[10px] text-slate-500">
                          {state.leagues[club.leagueId]?.shortName}
                        </span>
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono font-bold text-slate-300">
                      {player.position}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono text-slate-400">
                      {player.age}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono font-bold text-emerald-400">
                      {player.rating}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono text-xs">
                      <div className={(player.contractYears ?? 2) <= 1 ? 'text-rose-400 font-bold' : 'text-slate-300'}>
                        {player.contractYears ?? 2}y
                      </div>
                      <div className="text-[10px] text-slate-500">£{player.wageK}k/w</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                      £{player.valueM}M
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openBidModal(club, player)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer"
                        >
                          {t(language, 'tr_make_bid')}
                        </button>
                        <button
                          onClick={() => onNegotiateAgent(club.id, player.id)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" />
                          {language === 'pt-BR' ? 'Agente' : 'Agent'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 1B: FREE AGENTS POOL (all 9 countries represented) */}
      {subTab === 'free_agents' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={faSearch}
                onChange={(e) => setFaSearch(e.target.value)}
                placeholder={
                  isPt
                    ? 'Buscar agentes livres por nome ou país...'
                    : 'Search free agents by name or country...'
                }
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <select
              value={faCountry}
              onChange={(e) => setFaCountry(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
            >
              <option value="ALL">{isPt ? 'Todos os Países (9)' : 'All Countries (9)'}</option>
              {ALL_COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as ('ALL' | Position)[]).map((pos) => (
                <button
                  key={pos}
                  onClick={() => setFaPos(pos)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    faPos === pos
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">{isPt ? 'Jogador' : 'Player'}</th>
                  <th className="px-3 py-3">{isPt ? 'País' : 'Country'}</th>
                  <th className="px-2.5 py-3 text-center">Pos</th>
                  <th className="px-2.5 py-3 text-center">{isPt ? 'Idade' : 'Age'}</th>
                  <th className="px-2.5 py-3 text-center">OVR</th>
                  <th className="px-3 py-3 text-center">{isPt ? 'Concorrência' : 'Competition'}</th>
                  <th className="px-3 py-3 text-right">{isPt ? 'Salário Est.' : 'Est. Wage'}</th>
                  <th className="px-4 py-3 text-right">{isPt ? 'Ação' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredFreeAgents.map((p) => {
                  const comp = getFreeAgentCompetition(p);
                  const compClass =
                    comp.level === 'high'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      : comp.level === 'medium'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
                  const compLabel = isPt
                    ? comp.level === 'high'
                      ? `Alta (${comp.suitors} clubes)`
                      : comp.level === 'medium'
                      ? `Média (${comp.suitors} clubes)`
                      : 'Baixa'
                    : comp.level === 'high'
                    ? `High (${comp.suitors} clubs)`
                    : comp.level === 'medium'
                    ? `Medium (${comp.suitors} clubs)`
                    : 'Low';
                  return (
                    <tr key={p.id} className="hover:bg-slate-800/40 transition">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-100">{p.name}</div>
                        <div className="text-[10px] text-indigo-300/80">
                          {translateArchetype(getPlayerPersonality(p).archetype, language)}
                          {p.traits && p.traits.length > 0 ? ` • ${p.traits[0]}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">{p.nationality ?? '—'}</td>
                      <td className="px-2.5 py-2.5 text-center font-mono font-bold text-slate-300">
                        {p.position}
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono text-slate-400">
                        {p.age}
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono font-bold text-emerald-400">
                        {p.rating}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${compClass}`}
                        >
                          {compLabel}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                        £{p.wageK}k/w
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          onClick={() => openFaModal(p)}
                          className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer"
                        >
                          {isPt ? 'Propor Contrato' : 'Offer Contract'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: ACTIVE BIDS & NEGOTIATIONS */}
      {subTab === 'bids' && (
        <div className="space-y-3">
          {bids.length === 0 ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              No transfer bids yet. Browse the Scout &amp; Market tab to submit an official bid!
            </div>
          ) : (
            bids.map((b) => {
              const seller = state.clubs[b.fromClubId];
              return (
                <div
                  key={b.id}
                  className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2 flex-wrap">
                      {seller && <ClubBadge club={seller} size="xs" />}
                      <span className="font-bold text-sm text-slate-100">{b.playerName}</span>
                      <span className="text-xs font-mono text-emerald-400">
                        {b.position} • {b.rating} OVR • {b.age}y
                      </span>
                      <span
                        className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                          b.status === 'accepted' || b.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : b.status === 'countered'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {b.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{b.sellerMessage}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {b.status === 'accepted' && (
                      <button
                        disabled={userClub.budgetM < b.offeredFeeM}
                        onClick={() => onCompleteBid(b.id, b.offeredFeeM)}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Sign for £{b.offeredFeeM}M
                      </button>
                    )}
                    {b.status === 'countered' && b.counterFeeM !== undefined && (
                      <>
                        <button
                          disabled={userClub.budgetM < b.counterFeeM}
                          onClick={() => onCompleteBid(b.id, b.counterFeeM!)}
                          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Accept Counter (£{b.counterFeeM}M)
                        </button>
                        <button
                          onClick={() => onNegotiateAgent(b.fromClubId, b.playerId)}
                          className="px-3 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Haggle (AI)
                        </button>
                      </>
                    )}
                    {b.status === 'rejected' && (
                      <button
                        onClick={() => onNegotiateAgent(b.fromClubId, b.playerId)}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Talk to Agent
                      </button>
                    )}
                    {b.status === 'completed' && (
                      <span className="text-xs font-mono text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> Signed (£{b.offeredFeeM}M)
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB 3: SELL PLAYERS */}
      {subTab === 'sell' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 text-xs text-slate-400">
            {isPt
              ? 'Coloque jogadores na lista de transferências. Clubes interessados entram em contato com propostas nas próximas semanas — preço pedido muito alto afasta compradores. (Elenco mínimo: 16 jogadores)'
              : 'List players as available. Interested clubs will reach out with offers over the coming weeks — an inflated asking price scares buyers off. (Minimum squad size: 16 players)'}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-3 py-3 text-center">Pos</th>
                  <th className="px-3 py-3 text-center">Age</th>
                  <th className="px-3 py-3 text-center">OVR</th>
                  <th className="px-3 py-3 text-right">Est. Value</th>
                  <th className="px-4 py-3 text-right">{isPt ? 'Lista de Transferência' : 'Transfer List'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {userClub.players.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-semibold text-slate-100">
                      {p.name}{' '}
                      {p.isStarter && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 ml-1">
                          XI
                        </span>
                      )}
                      {p.listedForSale && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 ml-1">
                          {isPt ? 'À VENDA' : 'LISTED'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono">{p.position}</td>
                    <td className="px-3 py-2.5 text-center font-mono text-slate-400">{p.age}</td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold">{p.rating}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-emerald-400">
                      £{p.valueM}M
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {p.listedForSale ? (
                        <div className="inline-flex items-center gap-2">
                          <span className="font-mono text-amber-300">
                            {isPt ? 'Pedida' : 'Asking'} £{p.askingPriceM ?? p.valueM}M
                          </span>
                          <button
                            onClick={() => onToggleListing(p.id, p.askingPriceM ?? p.valueM)}
                            className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold cursor-pointer"
                          >
                            {isPt ? 'Retirar da lista' : 'Remove from list'}
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="number"
                            min={0.5}
                            step={0.5}
                            value={askInputs[p.id] ?? p.valueM}
                            onChange={(e) =>
                              setAskInputs((prev) => ({
                                ...prev,
                                [p.id]: Math.max(0.5, Number(e.target.value)),
                              }))
                            }
                            className="w-20 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                          />
                          <button
                            disabled={userClub.players.length <= 16}
                            onClick={() => onToggleListing(p.id, askInputs[p.id] ?? p.valueM)}
                            className="px-3 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 text-amber-300 border border-amber-500/30 font-semibold cursor-pointer"
                          >
                            {isPt ? 'Listar para venda' : 'List for sale'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB: INCOMING OFFERS */}
      {subTab === 'offers' && (
        <div className="space-y-3">
          {offerFeedback && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200">
              {offerFeedback}
            </div>
          )}
          {offers.length === 0 ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              {isPt
                ? 'Nenhuma proposta ainda. Liste jogadores na aba Vender Jogadores e aguarde os clubes entrarem em contato.'
                : 'No offers yet. List players in the Sell tab and wait for clubs to get in touch.'}
            </div>
          ) : (
            offers.map((o) => {
              const buyer = state.clubs[o.fromClubId];
              const live = o.status === 'pending';
              const counter = counterInputs[o.id] ?? Number((o.offerM * 1.15).toFixed(1));
              return (
                <div
                  key={o.id}
                  className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex items-center gap-2 flex-wrap">
                        {buyer && <ClubBadge club={buyer} size="xs" />}
                        <span className="font-bold text-sm text-slate-100">{o.fromClubName}</span>
                        <span className="text-xs text-slate-500">→</span>
                        <span className="font-bold text-sm text-slate-100">{o.playerName}</span>
                        <span className="text-xs font-mono text-emerald-400">
                          {o.position} • {o.rating} OVR • {o.age}y
                        </span>
                        <span
                          className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                            o.status === 'pending'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : o.status === 'completed'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {isPt
                            ? { pending: 'pendente', completed: 'vendido', declined: 'recusada', expired: 'expirada' }[o.status]
                            : o.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{o.clubMessage}</p>
                      {live && (
                        <p className="text-[11px] text-slate-500">
                          {isPt
                            ? `Válida até a rodada ${o.expiresWeek}`
                            : `Valid until matchweek ${o.expiresWeek}`}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase text-slate-500">
                        {isPt ? 'Oferta' : 'Offer'}
                      </div>
                      <div className="font-mono font-black text-xl text-emerald-400">£{o.offerM}M</div>
                    </div>
                  </div>

                  {live && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
                      <button
                        onClick={() => setOfferFeedback(onRespondOffer(o.id, 'accept'))}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {isPt ? `Aceitar £${o.offerM}M` : `Accept £${o.offerM}M`}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={o.offerM}
                          step={0.5}
                          value={counter}
                          onChange={(e) =>
                            setCounterInputs((prev) => ({ ...prev, [o.id]: Number(e.target.value) }))
                          }
                          className="w-20 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-amber-300 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          onClick={() => setOfferFeedback(onRespondOffer(o.id, 'counter', counter))}
                          className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 font-semibold text-xs cursor-pointer"
                        >
                          {isPt ? 'Contrapropor' : 'Counter'}
                        </button>
                      </div>
                      <button
                        onClick={() => onOpenManagerChat(o.fromClubId)}
                        className="px-3 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {isPt ? 'Negociar com o técnico' : 'Negotiate with manager'}
                      </button>
                      <button
                        onClick={() => setOfferFeedback(onRespondOffer(o.id, 'decline'))}
                        className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold text-xs cursor-pointer"
                      >
                        {isPt ? 'Recusar' : 'Decline'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB 4: WORLD & LEAGUE TRANSFERS LIST (WITH FILTERS) */}
      {subTab === 'history' && (() => {
        const playerDeals = filteredHistory.filter((i) => i.kind === 'player');
        const totalSpend = playerDeals.reduce((acc, tr) => acc + tr.feeM, 0);
        const topDeal = playerDeals.reduce<(typeof playerDeals)[number] | null>(
          (best, tr) => (!best || tr.feeM > best.feeM ? tr : best),
          null
        );
        const myLeagueName = state.leagues[state.userLeagueId]?.name ?? (isPt ? 'Minha Liga' : 'My League');

        return (
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
            {/* Scope Quick-Filter Pills + Summary */}
            <div className="p-4 border-b border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', isPt ? 'Todas as Ligas' : 'All Leagues'],
                      ['my_league', `${isPt ? 'Minha Liga' : 'My League'} (${state.leagues[state.userLeagueId]?.shortName ?? ''})`],
                      ['my_club', isPt ? 'Meu Clube' : 'My Club'],
                      ['other_leagues', isPt ? 'Outras Ligas' : 'Other Leagues'],
                    ] as const
                  ).map(([scopeId, label]) => (
                    <button
                      key={scopeId}
                      onClick={() => {
                        setHistScope(scopeId);
                        if (scopeId === 'my_league') setHistLeague('ALL');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        histScope === scopeId
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                  <span>
                    {isPt ? 'Negócios' : 'Deals'}:{' '}
                    <strong className="text-slate-100">{filteredHistory.length}</strong>
                  </span>
                  <span>
                    {isPt ? 'Volume' : 'Volume'}:{' '}
                    <strong className="text-emerald-400">£{totalSpend.toFixed(1)}M</strong>
                  </span>
                  {topDeal && topDeal.feeM > 0 && (
                    <span>
                      {isPt ? 'Maior' : 'Top'}:{' '}
                      <strong className="text-amber-300">
                        {topDeal.playerName} (£{topDeal.feeM}M)
                      </strong>
                    </span>
                  )}
                </div>
              </div>

              {/* Detailed Filters Row */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={histSearch}
                    onChange={(e) => setHistSearch(e.target.value)}
                    placeholder={
                      isPt
                        ? 'Buscar por jogador, clube ou liga...'
                        : 'Search by player, club, or league...'
                    }
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <select
                  value={histLeague}
                  onChange={(e) => setHistLeague(e.target.value as 'ALL' | LeagueId)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs max-w-[230px]"
                >
                  <option value="ALL">
                    {isPt ? 'Todas as 18 Ligas' : 'All 18 Leagues'}
                  </option>
                  {sortedLeaguesList.map((lg) => (
                    <option key={lg.id} value={lg.id}>
                      {lg.id === state.userLeagueId ? '★ ' : ''}
                      {lg.country} — {lg.name}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1">
                  {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as ('ALL' | Position)[]).map((pos) => (
                    <button
                      key={pos}
                      onClick={() => setHistPos(pos)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        histPos === pos
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-950 text-slate-400 border border-slate-800'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>

                <select
                  value={histDealType}
                  onChange={(e) => setHistDealType(e.target.value as 'all' | 'paid' | 'free' | 'managers')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                >
                  <option value="all">{isPt ? 'Todos os Tipos' : 'All Deal Types'}</option>
                  <option value="paid">{isPt ? 'Com Taxa (£)' : 'Paid Transfers'}</option>
                  <option value="free">{isPt ? 'Agentes Livres' : 'Free Transfers'}</option>
                  <option value="managers">{isPt ? 'Trocas de Técnico' : 'Manager Changes'}</option>
                </select>

                <select
                  value={histSort}
                  onChange={(e) => setHistSort(e.target.value as 'recent' | 'fee' | 'rating')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs"
                >
                  <option value="recent">{isPt ? 'Mais Recentes' : 'Most Recent'}</option>
                  <option value="fee">{isPt ? 'Maior Valor' : 'Highest Fee'}</option>
                  <option value="rating">{isPt ? 'Maior OVR' : 'Highest OVR'}</option>
                </select>
              </div>
            </div>

            {/* Transfer List Body */}
            <div className="divide-y divide-slate-800/70 max-h-[620px] overflow-y-auto">
              {filteredHistory.length === 0 ? (
                <div className="py-12 text-center space-y-1.5">
                  <Globe className="w-7 h-7 text-slate-600 mx-auto" />
                  <p className="text-xs text-slate-400">
                    {history.length === 0 && managerChanges.length === 0
                      ? isPt
                        ? 'Nenhuma transferência registrada ainda. Avance a semana ou feche negócios para ver o mercado global se movimentar.'
                        : 'No completed transfers yet. Advance a week or complete deals to watch the global transfer market unfold.'
                      : isPt
                      ? `Nenhuma transferência encontrada para os filtros atuais${histScope === 'my_league' ? ` (${myLeagueName})` : ''}.`
                      : `No transfers match the current filters${histScope === 'my_league' ? ` (${myLeagueName})` : ''}.`}
                  </p>
                </div>
              ) : (
                filteredHistory.map((item) => {
                  if (item.kind === 'manager') {
                    const mcLeague = state.leagues[item.leagueId];
                    return (
                      <div
                        key={item.id}
                        className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs transition hover:bg-slate-800/35 ${
                          item.involvesUserClub ? 'bg-amber-500/[0.06]' : 'bg-amber-500/[0.02]'
                        }`}
                      >
                        {/* Left: Badge + Club */}
                        <div className="flex items-center gap-3 min-w-[230px]">
                          <div className="flex flex-col items-center gap-0.5 w-16 shrink-0">
                            <span className="w-full text-center px-1.5 py-0.5 rounded border font-bold uppercase text-[9px] tracking-wide bg-amber-500/20 text-amber-300 border-amber-500/40">
                              {isPt ? 'TÉCNICO' : 'MANAGER'}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {isPt ? `R${item.week}` : `W${item.week}`}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 min-w-0">
                            {item.club && <ClubBadge club={item.club} size="xs" />}
                            <div className="min-w-0">
                              <div className="font-bold text-slate-100 flex items-center gap-1.5">
                                <span className="truncate max-w-[160px]">{item.clubName}</span>
                                {mcLeague && (
                                  <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-400 shrink-0">
                                    {mcLeague.shortName}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate max-w-[240px]">
                                {item.reason}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Center: Sacked -> Hired */}
                        <div className="flex items-center gap-2 flex-1 min-w-[260px] justify-start md:justify-center">
                          <span className="px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/25 text-rose-300 line-through truncate max-w-[150px]">
                            {item.oldManager}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold truncate max-w-[150px]">
                            {item.newManager}
                          </span>
                        </div>

                        {/* Right: Label */}
                        <div className="text-right min-w-[85px] shrink-0">
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono font-bold text-[10px] uppercase">
                            {isPt ? 'TROCA' : 'HIRED'}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  const tr = item;
                  const fromLeague = tr.fromLeagueId ? state.leagues[tr.fromLeagueId] : undefined;
                  const toLeague = tr.toLeagueId ? state.leagues[tr.toLeagueId] : undefined;
                  const badge =
                    tr.type === 'in'
                      ? {
                          label: isPt ? 'CONTRATADO' : 'SIGNED',
                          cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
                        }
                      : tr.type === 'out'
                      ? {
                          label: isPt ? 'VENDIDO' : 'SOLD',
                          cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
                        }
                      : tr.involvesUserLeague
                      ? {
                          label: state.leagues[state.userLeagueId]?.shortName ?? (isPt ? 'LIGA' : 'LEAGUE'),
                          cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
                        }
                      : {
                          label: isPt ? 'MUNDO' : 'WORLD',
                          cls: 'bg-slate-800 text-slate-300 border-slate-700',
                        };

                  return (
                    <div
                      key={tr.id}
                      className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs transition hover:bg-slate-800/35 ${
                        tr.involvesUserClub ? 'bg-emerald-500/[0.04]' : ''
                      }`}
                    >
                      {/* Left: Badge + Player */}
                      <div className="flex items-center gap-3 min-w-[230px]">
                        <div className="flex flex-col items-center gap-0.5 w-16 shrink-0">
                          <span
                            className={`w-full text-center px-1.5 py-0.5 rounded border font-bold uppercase text-[9px] tracking-wide ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {isPt ? `R${tr.week}` : `W${tr.week}`}
                          </span>
                        </div>

                        <div>
                          <div className="font-bold text-slate-100 flex items-center gap-1.5">
                            <span>{tr.playerName}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                              {tr.position}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-emerald-400">
                              {tr.rating} OVR
                            </span>
                            {tr.age && (
                              <span className="text-[10px] font-mono text-slate-500">{tr.age}y</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Center: From Club -> To Club */}
                      <div className="flex items-center gap-2 flex-1 min-w-[260px] justify-start md:justify-center">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {tr.fromClub ? (
                            <ClubBadge club={tr.fromClub} size="xs" />
                          ) : (
                            <span className="w-5 h-5 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[9px] font-bold text-slate-400 shrink-0">
                              FA
                            </span>
                          )}
                          <span
                            className={`truncate max-w-[140px] ${
                              tr.fromClubId === userClub.id
                                ? 'text-rose-300 font-bold'
                                : 'text-slate-300'
                            }`}
                          >
                            {tr.fromClubName}
                          </span>
                          {fromLeague && (
                            <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-500 shrink-0">
                              {fromLeague.shortName}
                            </span>
                          )}
                        </div>

                        <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />

                        <div className="flex items-center gap-1.5 min-w-0">
                          {tr.toClub && <ClubBadge club={tr.toClub} size="xs" />}
                          <span
                            className={`truncate max-w-[140px] ${
                              tr.toClubId === userClub.id
                                ? 'text-emerald-300 font-bold'
                                : 'text-slate-100 font-semibold'
                            }`}
                          >
                            {tr.toClubName}
                          </span>
                          {toLeague && (
                            <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-500 shrink-0">
                              {toLeague.shortName}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Fee */}
                      <div className="text-right min-w-[85px] shrink-0">
                        {tr.isFree && tr.feeM === 0 ? (
                          <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 font-mono font-bold text-[11px]">
                            {isPt ? 'LIVRE' : 'FREE'}
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-emerald-400 text-sm">
                            £{tr.feeM}M
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {/* Make Bid Modal */}
      {bidTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ClubBadge club={bidTarget.club} size="md" />
                <div>
                  <h3 className="font-bold text-base text-slate-100">{bidTarget.player.name}</h3>
                  <p className="text-xs text-slate-400">
                    {bidTarget.club.name} • {bidTarget.player.position} • {bidTarget.player.rating} OVR • {bidTarget.player.age}y
                  </p>
                </div>
              </div>
              <button
                onClick={() => setBidTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex justify-between">
              <span className="text-slate-400">Estimated Market Value</span>
              <span className="font-mono font-bold text-slate-100">£{bidTarget.player.valueM}M</span>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">Your Transfer Offer</span>
                <span className="font-mono font-bold text-emerald-400">
                  £{bidAmount}M <span className="text-slate-500">(Budget: £{userClub.budgetM}M)</span>
                </span>
              </div>
              <input
                type="number"
                min={0.5}
                max={Math.max(1, userClub.budgetM)}
                step={0.5}
                value={bidAmount}
                onChange={(e) => setBidAmount(Math.max(0.5, Number(e.target.value)))}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setBidTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={bidAmount > userClub.budgetM || bidAmount <= 0}
                onClick={handleConfirmBid}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Submit Official Bid
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Free Agent Contract Negotiation Modal */}
      {faTarget && (() => {
        const comp = getFreeAgentCompetition(faTarget);
        return (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-slate-100 flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-emerald-400" />
                    {faTarget.name}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {faTarget.nationality} • {faTarget.position} • {faTarget.rating} OVR • {faTarget.age}y •{' '}
                    {isPt ? 'Passe Livre (£0M)' : 'Free Transfer (£0M)'}
                  </p>
                </div>
                <button
                  onClick={() => setFaTarget(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex justify-between">
                <span className="text-slate-400">
                  {isPt ? 'Concorrência no mercado' : 'Market competition'}
                </span>
                <span
                  className={`font-bold ${
                    comp.level === 'high'
                      ? 'text-rose-400'
                      : comp.level === 'medium'
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                  }`}
                >
                  {comp.level.toUpperCase()} ({comp.suitors}{' '}
                  {isPt ? 'clubes interessados' : 'interested clubs'})
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    {isPt ? 'Duração do Contrato (1–5 anos)' : 'Contract Length (1–5 years)'}
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((y) => (
                      <button
                        key={y}
                        onClick={() => setFaYears(y)}
                        className={`py-2 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                          faYears === y
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {y}y
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">
                      {isPt ? 'Salário Semanal (£k/sem)' : 'Weekly Wage (£k/w)'}
                    </span>
                    <span className="font-mono font-bold text-emerald-400">£{faWageK}k/w</span>
                  </div>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    step={2}
                    value={faWageK}
                    onChange={(e) => setFaWageK(Math.max(5, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">
                      {isPt ? 'Luvas de Assinatura (£M)' : 'Signing Bonus (£M)'}
                    </span>
                    <span className="font-mono font-bold text-sky-400">
                      £{faBonusM}M{' '}
                      <span className="text-slate-500">
                        ({isPt ? 'Caixa' : 'Budget'}: £{userClub.budgetM}M)
                      </span>
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, userClub.budgetM)}
                    step={0.5}
                    value={faBonusM}
                    onChange={(e) => setFaBonusM(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {faFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    faFeedback.ok
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                  }`}
                >
                  {faFeedback.text}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setFaTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {isPt ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  disabled={faBonusM > userClub.budgetM}
                  onClick={handleSubmitFa}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  {isPt ? 'Enviar Proposta' : 'Submit Contract Offer'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
