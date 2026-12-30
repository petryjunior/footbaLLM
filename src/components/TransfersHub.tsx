import React, { useEffect, useMemo, useState } from 'react';
import { Club, GameState, Language, LeagueId, Player, Position, TransferBid } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { LinkedEntityText, usePersonProfile } from './PersonProfileModal';
import { WageBudgetGate } from './WageBudgetGate';
import { computeTransferPrestigeGap } from '../engine/simulation';
import { computeClubFinances } from '../engine/finances';
import { formatMatchweekDate } from '../utils/dates';
import { getPlayerPersonality } from '../data/personalities';
import { ALL_COUNTRIES, fairWeeklyWageK, getFreeAgentCompetition } from '../data/freeAgents';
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
  Compass,
} from 'lucide-react';

interface TransfersHubProps {
  state: GameState;
  language: Language;
  onSubmitBid: (
    fromClubId: string,
    playerId: string,
    feeM: number,
    installmentsM?: number,
    installmentYears?: number
  ) => void;
  onCompleteBid: (
    bidId: string,
    finalFeeM: number,
    years?: number,
    wageK?: number,
    boardOverride?: boolean
  ) => { accepted: boolean; message: string; demandedWageK?: number; boardBlocked?: boolean };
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
    bonusM: number,
    boardOverride?: boolean
  ) => {
    accepted: boolean;
    message: string;
    demandedWageK?: number;
    demandedBonusM?: number;
    boardBlocked?: boolean;
  };
  onAppealBoardWage: (
    playerName: string,
    wageK: number,
    pitch: string
  ) => { approved: boolean; chancePct: number; message: string };
  initialFreeAgentId?: string | null;
  onConsumeInitialFreeAgent?: () => void;
}

type TransferSubTab = 'market' | 'scout_reports' | 'free_agents' | 'bids' | 'sell' | 'offers' | 'history';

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
  onAppealBoardWage,
  initialFreeAgentId,
  onConsumeInitialFreeAgent,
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
  const [faBoardBlocked, setFaBoardBlocked] = useState(false);
  const [faAppealTried, setFaAppealTried] = useState(false);
  const isPt = language === 'pt-BR';
  const { openPlayerProfile, openPlayerByName, openManagerProfile, openClubProfile, openClubByName } =
    usePersonProfile();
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
  const [bidInstallments, setBidInstallments] = useState<number>(0);
  const [bidInstYears, setBidInstYears] = useState<1 | 2 | 3>(3);

  // Review Counter-Offer & Player Contract Negotiation modal
  const [reviewBid, setReviewBid] = useState<TransferBid | null>(null);
  const [contractYears, setContractYears] = useState<number>(3);
  const [contractWageK, setContractWageK] = useState<number>(25);
  const [contractFeedback, setContractFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [bidBoardBlocked, setBidBoardBlocked] = useState(false);
  const [bidAppealTried, setBidAppealTried] = useState(false);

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
    setFaBoardBlocked(false);
    setFaAppealTried(false);
  };

  useEffect(() => {
    if (!initialFreeAgentId) return;
    const target = (state.freeAgents ?? []).find((fa) => fa.id === initialFreeAgentId);
    setSubTab('free_agents');
    if (target) {
      openFaModal(target);
    }
    onConsumeInitialFreeAgent?.();
  }, [initialFreeAgentId]);

  const handleSubmitFa = (boardOverride = false) => {
    if (!faTarget) return;
    const res = onSignFreeAgent(faTarget.id, faYears, faWageK, faBonusM, boardOverride);
    setFaFeedback({ ok: res.accepted, text: res.message });
    setFaBoardBlocked(Boolean(res.boardBlocked));
    if (res.demandedWageK) setFaWageK(res.demandedWageK);
    if (res.demandedBonusM !== undefined) setFaBonusM(Math.min(userClub.budgetM, res.demandedBonusM));
    if (res.accepted) {
      setTimeout(() => {
        setFaTarget(null);
        setFaFeedback(null);
        setFaBoardBlocked(false);
        setFaAppealTried(false);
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
    setBidAmount(Number(Math.min(userClub.budgetM, Math.max(0.5, player.valueM)).toFixed(1)));
    setBidInstallments(0);
    setBidInstYears(3);
  };

  const handleConfirmBid = () => {
    if (!bidTarget) return;
    const totalDeferredM = Number((bidInstallments * bidInstYears).toFixed(1));
    onSubmitBid(
      bidTarget.club.id,
      bidTarget.player.id,
      bidAmount,
      totalDeferredM,
      bidInstYears
    );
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
                'scout_reports',
                `${isPt ? 'Relatórios do Olheiro' : 'Scout Reports'}${(state.scoutReports?.length ?? 0) > 0 ? ` (${state.scoutReports!.length})` : ''}`,
                <Compass className="w-3.5 h-3.5" key="sr" />,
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

      {/* SUB-TAB: SCOUT REPORTS */}
      {subTab === 'scout_reports' && (
        <div className="space-y-4">
          {(!state.scoutReports || state.scoutReports.length === 0) ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <Compass className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-sm font-bold text-slate-200">
                {isPt ? 'Nenhum relatório de olheiro ainda' : 'No Scout Reports Yet'}
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {isPt
                  ? 'Converse com seu Chefe de Olheiros em Contatos e Comunicação para pedir indicações de jogadores — todos os nomes sugeridos aparecerão aqui prontos para clicar e negociar.'
                  : 'Chat with your Chief Scout in Contacts & Comms to request player recommendations — every suggested player will automatically appear here for one-click scouting and bidding.'}
              </p>
            </div>
          ) : (
            state.scoutReports.map((rep) => (
              <div
                key={rep.id}
                className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden"
              >
                <div className="px-4 py-3 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5" />
                      {isPt ? `Relatório • Rodada ${rep.week}` : `Scout Report • Week ${rep.week}`}{' '}
                      <span className="text-slate-500 font-normal">({rep.season})</span>
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5 italic">
                      &ldquo;{rep.query}&rdquo;
                    </div>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {Array.from(new Map(rep.players.map((p) => [p.playerName.toLowerCase(), p])).values()).length}{' '}
                    {isPt ? 'jogadores' : 'players'}
                  </span>
                </div>
                {rep.summary && (
                  <div className="px-4 py-2.5 text-xs text-slate-300 bg-slate-950/30 border-b border-slate-800/70 leading-relaxed whitespace-pre-line">
                    {rep.summary}
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-800/80">
                        <th className="px-4 py-2 text-left">{isPt ? 'Jogador' : 'Player'}</th>
                        <th className="px-3 py-2 text-left">{isPt ? 'Clube' : 'Club'}</th>
                        <th className="px-2.5 py-2 text-center">Pos</th>
                        <th className="px-2.5 py-2 text-center">{isPt ? 'Idade' : 'Age'}</th>
                        <th className="px-2.5 py-2 text-center">OVR</th>
                        <th className="px-3 py-2 text-right">{isPt ? 'Valor' : 'Value'}</th>
                        <th className="px-4 py-2 text-right">{isPt ? 'Ações' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {Array.from(
                        new Map(rep.players.map((p) => [p.playerName.toLowerCase(), p])).values()
                      ).map((sp) => {
                        const alreadyOwn = userClub.players.some((pl) => pl.id === sp.playerId);
                        let liveClub: Club | undefined = sp.clubId ? state.clubs[sp.clubId] : undefined;
                        let livePlayer: Player | undefined = liveClub?.players.find(
                          (pl) => pl.id === sp.playerId
                        );
                        if (!livePlayer && !alreadyOwn) {
                          for (const c of Object.values(state.clubs)) {
                            const found = c.players.find((pl) => pl.id === sp.playerId);
                            if (found) {
                              liveClub = c;
                              livePlayer = found;
                              break;
                            }
                          }
                        }
                        const liveFa = !livePlayer
                          ? (state.freeAgents ?? []).find((fa) => fa.id === sp.playerId)
                          : undefined;

                        return (
                          <tr key={sp.playerId} className="hover:bg-slate-800/40 transition">
                            <td className="px-4 py-2.5">
                              <button
                                onClick={() => {
                                  if (livePlayer && liveClub) openPlayerProfile(livePlayer, liveClub);
                                  else if (liveFa) openPlayerProfile(liveFa, undefined);
                                  else openPlayerByName(sp.playerName);
                                }}
                                className="font-semibold text-slate-100 hover:text-emerald-300 hover:underline cursor-pointer text-left"
                              >
                                {sp.playerName}
                              </button>
                              {sp.nationality && (
                                <div className="text-[10px] text-slate-500">{sp.nationality}</div>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              {liveClub ? (
                                <div className="flex items-center gap-2">
                                  <ClubBadge club={liveClub} size="xs" />
                                  <span className="text-slate-300 truncate max-w-[140px]">
                                    {liveClub.name}
                                  </span>
                                </div>
                              ) : liveFa ? (
                                <span className="text-emerald-400 font-semibold">
                                  {isPt ? 'Agente Livre' : 'Free Agent'}
                                </span>
                              ) : (
                                <span className="text-slate-400">{sp.clubName}</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono font-bold text-slate-300">
                              {sp.position}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono text-slate-400">
                              {livePlayer?.age ?? liveFa?.age ?? sp.age}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono font-bold text-emerald-400">
                              {livePlayer?.rating ?? liveFa?.rating ?? sp.rating}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                              {liveFa ? (
                                <span className="text-emerald-400 font-bold">FREE</span>
                              ) : (
                                <>
                                  £{livePlayer?.valueM ?? sp.valueM}M
                                  <div className="text-[10px] text-slate-500">
                                    £{livePlayer?.wageK ?? sp.wageK}k/w
                                  </div>
                                </>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {alreadyOwn ? (
                                <span className="text-[11px] font-bold text-emerald-400">
                                  {isPt ? 'No Elenco' : 'In Squad'}
                                </span>
                              ) : liveClub && livePlayer ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    onClick={() => openBidModal(liveClub!, livePlayer!)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer"
                                  >
                                    {t(language, 'tr_make_bid')}
                                  </button>
                                  <button
                                    onClick={() => onNegotiateAgent(liveClub!.id, livePlayer!.id)}
                                    className="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    {isPt ? 'Agente' : 'Agent'}
                                  </button>
                                </div>
                              ) : liveFa ? (
                                <button
                                  onClick={() => openFaModal(liveFa)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer"
                                >
                                  {isPt ? 'Propor Contrato' : 'Offer Contract'}
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-500">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}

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
                      <button
                        onClick={() => openPlayerProfile(player, club)}
                        className="font-semibold text-slate-100 hover:text-emerald-300 hover:underline cursor-pointer text-left"
                      >
                        {player.name}
                      </button>
                      <div className="text-[10px] text-indigo-300/80">
                        {translateArchetype(getPlayerPersonality(player).archetype, language)}
                        {player.traits && player.traits.length > 0 ? ` • ${player.traits[0]}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => openClubProfile(club)}
                        className="flex items-center gap-2 text-left group cursor-pointer"
                      >
                        <ClubBadge club={club} size="xs" />
                        <span className="text-slate-300 group-hover:text-sky-300 group-hover:underline truncate max-w-[140px]">
                          {club.name}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {state.leagues[club.leagueId]?.shortName}
                        </span>
                      </button>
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
                        <button
                          onClick={() => openPlayerProfile(p)}
                          className="font-semibold text-slate-100 hover:text-emerald-300 hover:underline cursor-pointer text-left"
                        >
                          {p.name}
                        </button>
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
        <div className="space-y-4">
          {/* Also surface live Incoming Offers from other clubs right here so nothing gets missed */}
          {pendingOffers.length > 0 && (
            <div className="bg-indigo-950/35 border border-indigo-500/35 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {isPt
                    ? `Propostas Recebidas de Outros Clubes (${pendingOffers.length})`
                    : `Incoming Offers From Other Clubs (${pendingOffers.length})`}
                </div>
                <button
                  onClick={() => setSubTab('offers')}
                  className="text-[11px] font-semibold text-indigo-300 hover:text-indigo-200 underline cursor-pointer"
                >
                  {isPt ? 'Gerenciar todas →' : 'Manage all →'}
                </button>
              </div>
              <div className="space-y-2">
                {pendingOffers.map((o) => {
                  const buyer = state.clubs[o.fromClubId];
                  return (
                    <div
                      key={o.id}
                      className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {buyer && <ClubBadge club={buyer} size="xs" />}
                        <div className="min-w-0">
                          <div className="font-bold text-slate-100">
                            <button
                              type="button"
                              onClick={() => (buyer ? openClubProfile(buyer) : openClubByName(o.fromClubName))}
                              className="text-slate-100 hover:text-sky-300 hover:underline cursor-pointer"
                            >
                              {o.fromClubName}
                            </button>{' '}
                            <span className="text-slate-400 font-normal">
                              {isPt ? 'ofereceu' : 'offered'}
                            </span>{' '}
                            <span className="font-mono text-emerald-400">£{o.offerM}M</span>{' '}
                            <span className="text-slate-400 font-normal">
                              {isPt ? 'por' : 'for'}
                            </span>{' '}
                            <button
                              type="button"
                              onClick={() => openPlayerByName(o.playerName)}
                              className="text-slate-100 hover:text-emerald-300 hover:underline cursor-pointer"
                            >
                              {o.playerName}
                            </button>{' '}
                            <span className="text-[11px] font-mono text-slate-400">
                              ({o.position}, {o.rating} OVR)
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => setOfferFeedback(onRespondOffer(o.id, 'accept'))}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                        >
                          {isPt ? `Aceitar (£${o.offerM}M)` : `Accept (£${o.offerM}M)`}
                        </button>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0.5}
                            step={0.5}
                            value={counterInputs[o.id] ?? Number((o.offerM * 1.15).toFixed(1))}
                            onChange={(e) =>
                              setCounterInputs((prev) => ({
                                ...prev,
                                [o.id]: Math.max(0.5, Number(e.target.value)),
                              }))
                            }
                            className="w-16 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-mono text-slate-100"
                          />
                          <button
                            onClick={() => {
                              const cVal =
                                counterInputs[o.id] ?? Number((o.offerM * 1.15).toFixed(1));
                              setOfferFeedback(onRespondOffer(o.id, 'counter', cVal));
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-semibold text-[11px] cursor-pointer"
                          >
                            {isPt ? 'Contraproposta' : 'Counter'}
                          </button>
                        </div>
                        <button
                          onClick={() => onOpenManagerChat(o.fromClubId)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-300 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" />
                          {isPt ? 'Negociar com Técnico' : 'Negotiate with manager'}
                        </button>
                        <button
                          onClick={() => setOfferFeedback(onRespondOffer(o.id, 'decline'))}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 text-[11px] cursor-pointer"
                        >
                          {isPt ? 'Recusar' : 'Decline'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {offerFeedback && (
                <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
                  {offerFeedback}
                </div>
              )}
            </div>
          )}

          {bids.length === 0 ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              {isPt
                ? 'Nenhuma proposta de compra ativa. Use a aba Mercado para enviar uma proposta oficial!'
                : 'No outgoing transfer bids yet. Browse the Scout & Market tab to submit an official bid!'}
            </div>
          ) : (
            bids.map((rawBid) => {
              const seller = state.clubs[rawBid.fromClubId];
              // Overlay any newer terms negotiated in this player's agent chat so Active Bids is always live!
              const agentThread =
                rawBid.status !== 'completed'
                  ? state.threads?.[`agt_${rawBid.playerId}`] ??
                    Object.values(state.threads ?? {}).find(
                      (th) =>
                        th.category === 'agent' &&
                        th.contactName.toLowerCase().includes(rawBid.playerName.toLowerCase())
                    )
                  : undefined;
              let b = rawBid;
              if (agentThread && agentThread.messages.length > 0 && rawBid.status !== 'completed') {
                let cUp: number | undefined;
                let cInst = 0;
                let cYrs = 1;
                let cWage: number | undefined;
                for (let i = agentThread.messages.length - 1; i >= 0; i--) {
                  const txt = agentThread.messages[i].text;
                  if (cWage === undefined) {
                    const wm = txt.match(
                      /(?:£|€|\$|r\$)\s*(\d+)\s*k\s*(?:a\s+week|per\s*[-]?\s*week|\/w\b|\/sem|semanais|por\s+semana)/i
                    );
                    if (wm) cWage = Number(wm[1]);
                  }
                  if (cUp === undefined) {
                    const sm = txt.match(
                      /(?:£|€|\$|r\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:m\b|milh[oõ]es|million)\s*(?:now|upfront|[àa]\s+vista|agora)[^.\n]{0,30}?(?:£|€|\$|r\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:m\b|milh[oõ]es|million)\s*(?:next\s+year|over\s+(?:(\d)|two|three|dois|tr[eê]s)\s+(?:years?|seasons?|anos?)|em\s+(?:(\d)|dois|tr[eê]s)\s+(?:anos?|parcelas?)|no\s+pr[oó]ximo\s+ano|later|deferred)/i
                    );
                    if (sm) {
                      cUp = Number(sm[1].replace(',', '.'));
                      cInst = Number(sm[2].replace(',', '.'));
                      const d = sm[3] || sm[4];
                      cYrs = d
                        ? Math.max(1, Math.min(3, Number(d)))
                        : /three|tr[eê]s/i.test(sm[0])
                          ? 3
                          : /two|dois/i.test(sm[0])
                            ? 2
                            : 1;
                    }
                  }
                }
                if (cUp !== undefined) {
                  const tot = Number((cUp + cInst).toFixed(2));
                  const sumTxt =
                    cInst > 0
                      ? `£${tot}M (£${cUp}M upfront + £${Number((cInst / cYrs).toFixed(2))}M/yr × ${cYrs}y)`
                      : `£${tot}M upfront`;
                  b = {
                    ...rawBid,
                    counterFeeM: tot,
                    counterUpfrontM: cUp,
                    counterInstallmentsM: cInst > 0 ? cInst : undefined,
                    counterInstallmentYears: cInst > 0 ? cYrs : undefined,
                    demandedWageK: cWage ?? rawBid.demandedWageK,
                    sellerMessage: isPt
                      ? `Atualizado via chat com o agente de ${rawBid.playerName}: ${sumTxt}${cWage ? `, £${cWage}k/sem` : ''}.`
                      : `Updated via chat with ${rawBid.playerName}'s agent: ${sumTxt}${cWage ? `, £${cWage}k/w` : ''}.`,
                  };
                }
              }
              return (
                <div
                  key={b.id}
                  className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2 flex-wrap">
                      {seller && <ClubBadge club={seller} size="xs" />}
                      <button
                        type="button"
                        onClick={() => {
                          const liveP = seller?.players.find((pl) => pl.id === b.playerId);
                          if (liveP && seller) openPlayerProfile(liveP, seller);
                          else openPlayerByName(b.playerName);
                        }}
                        className="font-bold text-sm text-slate-100 hover:text-emerald-300 hover:underline cursor-pointer text-left"
                      >
                        {b.playerName}
                      </button>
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
                    <p className="text-xs text-slate-300">
                      <LinkedEntityText text={b.sellerMessage} />
                    </p>
                    {(b.status === 'countered' || b.status === 'accepted') && (() => {
                      const isC = b.status === 'countered';
                      const up = isC ? b.counterUpfrontM ?? b.counterFeeM ?? 0 : b.offeredFeeM;
                      const inst = isC ? b.counterInstallmentsM ?? 0 : b.installmentsM ?? 0;
                      const yrs = isC ? b.counterInstallmentYears ?? 2 : b.installmentYears ?? 3;
                      const perYr = inst > 0 ? Number((inst / yrs).toFixed(2)) : 0;
                      return (
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono">
                          <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-emerald-300">
                            {isPt ? 'À vista' : 'Upfront'}: £{up}M
                          </span>
                          {inst > 0 && (
                            <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-sky-300">
                              {isPt ? 'Parcelas' : 'Installments'}: £{perYr}M/{isPt ? 'ano' : 'yr'} × {yrs} (£{inst}M)
                            </span>
                          )}
                          {b.demandedWageK && (
                            <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-300">
                              {isPt ? 'Salário est.' : 'Est. wage'}: ~£{b.demandedWageK}k/w
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {b.status === 'accepted' && (
                      <button
                        disabled={userClub.budgetM < b.offeredFeeM}
                        onClick={() => {
                          const sellerPlayer = seller?.players.find((pl) => pl.id === b.playerId);
                          setReviewBid(b);
                          setContractYears(b.age >= 33 ? 2 : 3);
                          setContractWageK(
                            b.demandedWageK ?? sellerPlayer?.wageK ?? fairWeeklyWageK(b.rating, b.age)
                          );
                          setContractFeedback(null);
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {isPt ? 'Negociar Salário e Assinar' : 'Negotiate Terms & Sign'}
                      </button>
                    )}
                    {b.status === 'countered' && b.counterFeeM !== undefined && (
                      <>
                        <button
                          onClick={() => {
                            const sellerPlayer = seller?.players.find((pl) => pl.id === b.playerId);
                            setReviewBid(b);
                            setContractYears(b.age >= 33 ? 2 : 3);
                            setContractWageK(
                              b.demandedWageK ?? sellerPlayer?.wageK ?? fairWeeklyWageK(b.rating, b.age)
                            );
                            setContractFeedback(null);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {isPt
                            ? `Ver Contraproposta (£${b.counterFeeM}M)`
                            : `Review Counter (£${b.counterFeeM}M)`}
                        </button>
                        <button
                          onClick={() => onNegotiateAgent(b.fromClubId, b.playerId)}
                          className="px-3 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          {isPt ? 'Negociar (IA)' : 'Haggle (AI)'}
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
                        <button
                          type="button"
                          onClick={() => (buyer ? openClubProfile(buyer) : openClubByName(o.fromClubName))}
                          className="font-bold text-sm text-slate-100 hover:text-sky-300 hover:underline cursor-pointer text-left"
                        >
                          {o.fromClubName}
                        </button>
                        <span className="text-xs text-slate-500">→</span>
                        <button
                          type="button"
                          onClick={() => openPlayerByName(o.playerName)}
                          className="font-bold text-sm text-slate-100 hover:text-emerald-300 hover:underline cursor-pointer text-left"
                        >
                          {o.playerName}
                        </button>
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
                                <button
                                  type="button"
                                  onClick={() => (item.club ? openClubProfile(item.club) : openClubByName(item.clubName))}
                                  className="truncate max-w-[160px] hover:text-sky-300 hover:underline cursor-pointer text-left"
                                >
                                  {item.clubName}
                                </button>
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
                          <button
                            onClick={() => openManagerProfile(item.oldManager)}
                            className="px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/25 text-rose-300 line-through truncate max-w-[150px] hover:underline cursor-pointer"
                          >
                            {item.oldManager}
                          </button>
                          <ArrowRight className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <button
                            onClick={() => openManagerProfile(item.newManager, item.club)}
                            className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold truncate max-w-[150px] hover:underline cursor-pointer"
                          >
                            {item.newManager}
                          </button>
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
                          <span className="text-[9px] font-mono text-slate-500 text-center leading-tight">
                            {tr.date ??
                              formatMatchweekDate(
                                tr.season ?? state.season,
                                tr.week,
                                language,
                                state.maxWeeks
                              )}
                          </span>
                        </div>

                        <div>
                          <div className="font-bold text-slate-100 flex items-center gap-1.5">
                            <button
                              onClick={() => openPlayerByName(tr.playerName)}
                              className="hover:text-emerald-300 hover:underline cursor-pointer text-left"
                            >
                              {tr.playerName}
                            </button>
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
                          {tr.fromClub ? (
                            <button
                              type="button"
                              onClick={() => openClubProfile(tr.fromClub!)}
                              className={`truncate max-w-[140px] hover:underline cursor-pointer text-left ${
                                tr.fromClubId === userClub.id
                                  ? 'text-rose-300 font-bold'
                                  : 'text-slate-300 hover:text-sky-300'
                              }`}
                            >
                              {tr.fromClubName}
                            </button>
                          ) : (
                            <span
                              className={`truncate max-w-[140px] ${
                                tr.fromClubId === userClub.id
                                  ? 'text-rose-300 font-bold'
                                  : 'text-slate-300'
                              }`}
                            >
                              {tr.fromClubName}
                            </span>
                          )}
                          {fromLeague && (
                            <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-500 shrink-0">
                              {fromLeague.shortName}
                            </span>
                          )}
                        </div>

                        <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />

                        <div className="flex items-center gap-1.5 min-w-0">
                          {tr.toClub && <ClubBadge club={tr.toClub} size="xs" />}
                          {tr.toClub ? (
                            <button
                              type="button"
                              onClick={() => openClubProfile(tr.toClub!)}
                              className={`truncate max-w-[140px] hover:underline cursor-pointer text-left ${
                                tr.toClubId === userClub.id
                                  ? 'text-emerald-300 font-bold'
                                  : 'text-slate-100 font-semibold hover:text-sky-300'
                              }`}
                            >
                              {tr.toClubName}
                            </button>
                          ) : (
                            <span
                              className={`truncate max-w-[140px] ${
                                tr.toClubId === userClub.id
                                  ? 'text-emerald-300 font-bold'
                                  : 'text-slate-100 font-semibold'
                              }`}
                            >
                              {tr.toClubName}
                            </span>
                          )}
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
              <span className="text-slate-400">
                {isPt ? 'Valor Estimado de Mercado' : 'Estimated Market Value'}
              </span>
              <span className="font-mono font-bold text-slate-100">£{bidTarget.player.valueM}M</span>
            </div>

            {(() => {
              const pr = computeTransferPrestigeGap(
                userClub,
                bidTarget.club,
                state.leagues[userClub.leagueId],
                state.leagues[bidTarget.club.leagueId],
                bidTarget.player.rating
              );
              if (pr.difficulty === 'very_hard' || pr.difficulty === 'hard') {
                return (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200 leading-relaxed">
                    {isPt
                      ? `⚠️ Negociação difícil: sair do ${bidTarget.club.name} (${state.leagues[bidTarget.club.leagueId]?.shortName}) para o ${userClub.name} (${state.leagues[userClub.leagueId]?.shortName}) será um passo atrás — converse com o agente para sondar o que seria necessário.`
                      : `⚠️ Tough sell: stepping down from ${bidTarget.club.name} (${state.leagues[bidTarget.club.leagueId]?.shortName}) to ${userClub.name} (${state.leagues[userClub.leagueId]?.shortName}) will be very hard to pull off — talk to his agent to gauge what it would take.`}
                  </div>
                );
              }
              if (pr.difficulty === 'step_up') {
                return (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-[11px] text-emerald-200">
                    {isPt
                      ? `✨ Salto na carreira: ${bidTarget.player.name} vê o ${userClub.name} como um grande passo à frente.`
                      : `✨ Step-up appeal: ${bidTarget.player.name} views ${userClub.name} as an exciting step up.`}
                  </div>
                );
              }
              return null;
            })()}

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">
                  {isPt ? 'Pagamento à Vista (£M)' : 'Upfront Cash Offer (£M)'}
                </span>
                <span className="font-mono font-bold text-emerald-400">
                  £{bidAmount}M <span className="text-slate-500">({isPt ? 'Caixa' : 'Budget'}: £{userClub.budgetM}M)</span>
                </span>
              </div>
              <input
                type="number"
                min={0}
                max={Math.max(0, userClub.budgetM)}
                step={0.5}
                value={bidAmount}
                onChange={(e) => setBidAmount(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            {(() => {
              const fin = computeClubFinances(
                userClub,
                state.clubStaff ?? [],
                state.leagues[state.userLeagueId],
                state
              );
              const maxTotalInst = fin.maxNewInstallmentsM;
              const maxPerYear = Number((maxTotalInst / bidInstYears).toFixed(1));
              const clampedPerYear = Math.min(bidInstallments, maxPerYear);
              const totalDeferred = Number((clampedPerYear * bidInstYears).toFixed(1));
              const totalPkg = Number((bidAmount + totalDeferred).toFixed(1));
              return (
                <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300 font-semibold">
                      {isPt ? 'Parcela Anual (£M/ano)' : 'Yearly Installment (£M/yr)'}
                    </span>
                    <span className="font-mono text-sky-300 font-bold">
                      +£{totalDeferred}M{' '}
                      <span className="text-slate-500">
                        (max £{maxPerYear}M/{isPt ? 'ano' : 'yr'})
                      </span>
                    </span>
                  </div>
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="number"
                      min={0}
                      max={maxPerYear}
                      step={0.5}
                      value={clampedPerYear}
                      onChange={(e) =>
                        setBidInstallments(Math.max(0, Math.min(maxPerYear, Number(e.target.value))))
                      }
                      className="col-span-6 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono focus:outline-none focus:border-sky-500"
                    />
                    <div className="col-span-6 grid grid-cols-3 gap-1">
                      {([1, 2, 3] as const).map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => {
                            setBidInstYears(yr);
                            const nextMax = Number((maxTotalInst / yr).toFixed(1));
                            if (bidInstallments > nextMax) setBidInstallments(nextMax);
                          }}
                          className={`py-1.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                            bidInstYears === yr
                              ? 'bg-sky-500/20 text-sky-200 border-sky-500/50'
                              : 'bg-slate-900 text-slate-400 border-slate-800'
                          }`}
                        >
                          {yr}{isPt ? 'a' : 'y'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                    <span>
                      {isPt ? 'Pacote Total' : 'Total Package'}:{' '}
                      <strong className="font-mono text-emerald-300">£{totalPkg}M</strong>
                    </span>
                    {clampedPerYear > 0 && (
                      <span className="font-mono text-amber-300">
                        -£{clampedPerYear}M/{isPt ? 'ano' : 'yr'} × {bidInstYears} = £{totalDeferred}M
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setBidTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
              >
                {isPt ? 'Cancelar' : 'Cancel'}
              </button>
              <button
                disabled={bidAmount > userClub.budgetM || bidAmount + bidInstallments <= 0}
                onClick={handleConfirmBid}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                {isPt ? 'Enviar Proposta Oficial' : 'Submit Official Bid'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Review Counter-Offer & Negotiate Player Contract Modal */}
      {reviewBid && (() => {
        const isCounter = reviewBid.status === 'countered';
        const upfrontM = isCounter
          ? reviewBid.counterUpfrontM ?? reviewBid.counterFeeM ?? 0
          : reviewBid.offeredFeeM;
        const instM = isCounter
          ? reviewBid.counterInstallmentsM ?? 0
          : reviewBid.installmentsM ?? 0;
        const instYrs = isCounter
          ? reviewBid.counterInstallmentYears ?? 2
          : reviewBid.installmentYears ?? 3;
        const perYrM = instM > 0 ? Number((instM / instYrs).toFixed(2)) : 0;
        const totalM = Number((upfrontM + instM).toFixed(1));
        const sellerClub = state.clubs[reviewBid.fromClubId];
        const targetPlayer = sellerClub?.players.find((pl) => pl.id === reviewBid.playerId);

        return (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {sellerClub && <ClubBadge club={sellerClub} size="md" />}
                  <div>
                    <h3 className="font-bold text-base text-slate-100">{reviewBid.playerName}</h3>
                    <p className="text-xs text-slate-400">
                      {reviewBid.fromClubName} • {reviewBid.position} • {reviewBid.rating} OVR • {reviewBid.age}y
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setReviewBid(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              {/* Full Club-to-Club Deal Breakdown */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                  {isCounter
                    ? isPt
                      ? 'Detalhes da Contraproposta do Clube'
                      : 'Full Club Counter-Offer Breakdown'
                    : isPt
                    ? 'Acordo entre Clubes'
                    : 'Agreed Club-to-Club Deal'}
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">{isPt ? 'Pagamento à Vista' : 'Upfront Cash'}</span>
                  <span
                    className={`font-mono font-bold ${
                      upfrontM > userClub.budgetM ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    £{upfrontM}M{' '}
                    <span className="text-slate-500 font-normal">
                      ({isPt ? 'Caixa' : 'Budget'}: £{userClub.budgetM}M)
                    </span>
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">{isPt ? 'Parcelas Anuais' : 'Yearly Installments'}</span>
                  <span className="font-mono font-bold text-sky-300">
                    {instM > 0
                      ? `£${perYrM}M/${isPt ? 'ano' : 'yr'} × ${instYrs} (£${instM}M)`
                      : isPt
                      ? 'Nenhuma'
                      : 'None'}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-800 font-bold">
                  <span className="text-slate-200">{isPt ? 'Pacote Total' : 'Total Transfer Package'}</span>
                  <span className="font-mono text-amber-300">£{totalM}M</span>
                </div>
              </div>

              {/* Player Personal Terms Negotiation */}
              <div className="space-y-3">
                <div className="text-[10px] uppercase tracking-wider font-bold text-indigo-300">
                  {isPt ? 'Termos Pessoais com o Jogador' : 'Personal Terms (Player Contract)'}
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    {isPt ? 'Duração do Contrato (1–5 anos)' : 'Contract Length (1–5 years)'}
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((y) => (
                      <button
                        key={y}
                        onClick={() => setContractYears(y)}
                        className={`py-2 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                          contractYears === y
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                            : 'bg-slate-950 text-slate-400 border-slate-800'
                        }`}
                      >
                        {y}{isPt ? 'a' : 'y'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">
                      {isPt ? 'Salário Semanal Oferecido (£k/sem)' : 'Offered Weekly Wage (£k/w)'}
                    </span>
                    <span className="font-mono text-slate-400">
                      {targetPlayer
                        ? `${isPt ? 'Atual' : 'Current'}: £${targetPlayer.wageK}k/w`
                        : ''}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    step={2}
                    value={contractWageK}
                    onChange={(e) => {
                      setContractWageK(Math.max(5, Number(e.target.value)));
                      setBidBoardBlocked(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Club Wage Budget & Board Appeal Gate */}
                <WageBudgetGate
                  state={state}
                  language={language}
                  offeredWageK={contractWageK}
                  boardBlocked={bidBoardBlocked}
                  appealAttempted={bidAppealTried}
                  onAppeal={(pitch) => {
                    setBidAppealTried(true);
                    const appeal = onAppealBoardWage(reviewBid.playerName, contractWageK, pitch);
                    if (appeal.approved) {
                      const res = onCompleteBid(reviewBid.id, totalM, contractYears, contractWageK, true);
                      setContractFeedback({ ok: res.accepted, text: `${appeal.message} ${res.message}` });
                      setBidBoardBlocked(false);
                      if (res.accepted) {
                        setTimeout(() => {
                          setReviewBid(null);
                          setContractFeedback(null);
                          setBidAppealTried(false);
                        }, 1100);
                      }
                    } else {
                      setContractFeedback({ ok: false, text: appeal.message });
                    }
                  }}
                />
              </div>

              {contractFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    contractFeedback.ok
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                  }`}
                >
                  {contractFeedback.text}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => {
                    setReviewBid(null);
                    setBidBoardBlocked(false);
                    setBidAppealTried(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {isPt ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  disabled={upfrontM > userClub.budgetM}
                  onClick={() => {
                    const res = onCompleteBid(reviewBid.id, totalM, contractYears, contractWageK, false);
                    setContractFeedback({ ok: res.accepted, text: res.message });
                    setBidBoardBlocked(Boolean(res.boardBlocked));
                    if (res.demandedWageK) setContractWageK(res.demandedWageK);
                    if (res.accepted) {
                      setTimeout(() => {
                        setReviewBid(null);
                        setContractFeedback(null);
                        setBidBoardBlocked(false);
                        setBidAppealTried(false);
                      }, 900);
                    }
                  }}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  {isPt ? 'Propor Contrato e Fechar' : 'Offer Contract & Sign'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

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

                <WageBudgetGate
                  state={state}
                  language={language}
                  offeredWageK={faWageK}
                  boardBlocked={faBoardBlocked}
                  appealAttempted={faAppealTried}
                  onAppeal={(pitch) => {
                    setFaAppealTried(true);
                    const appeal = onAppealBoardWage(faTarget.name, faWageK, pitch);
                    if (appeal.approved) {
                      handleSubmitFa(true);
                    } else {
                      setFaFeedback({ ok: false, text: appeal.message });
                    }
                  }}
                />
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
                  onClick={() => {
                    setFaTarget(null);
                    setFaBoardBlocked(false);
                    setFaAppealTried(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {isPt ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  disabled={faBonusM > userClub.budgetM}
                  onClick={() => handleSubmitFa(false)}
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
