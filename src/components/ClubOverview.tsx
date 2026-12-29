import React, { useMemo, useState } from 'react';
import { GameState, Language } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { getClubMetadata } from '../data/clubMetadata';
import { computeClubFinances, getStadiumProposalSpecs } from '../engine/finances';
import { getClubRank, getLeagueTable } from '../engine/simulation';
import { computeGroupStandings } from '../engine/continental';
import { usePersonProfile } from './PersonProfileModal';
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Globe,
  Hammer,
  MapPin,
  Shield,
  Star,
  Ticket,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';

interface ClubOverviewProps {
  state: GameState;
  language: Language;
  onRequestStadiumProject: (
    type: 'renovate' | 'new_stadium',
    customName: string
  ) => { approved: boolean; message: string };
}

export const ClubOverview: React.FC<ClubOverviewProps> = ({
  state,
  language,
  onRequestStadiumProject,
}) => {
  const isPt = language === 'pt-BR';
  const [newStadiumName, setNewStadiumName] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [projectFeedback, setProjectFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const { openPlayerProfile, openManagerProfile } = usePersonProfile();

  const userClub = state.clubs[state.userClubId];
  const league = state.leagues[state.userLeagueId];
  const staff = state.clubStaff ?? [];
  const meta = useMemo(() => getClubMetadata(userClub, league), [userClub, league]);
  const fin = useMemo(
    () => computeClubFinances(userClub, staff, league, state),
    [userClub, staff, league, state]
  );
  const specs = useMemo(() => getStadiumProposalSpecs(userClub, league), [userClub, league]);

  // League standings summary
  const leagueTable = useMemo(
    () => getLeagueTable(state.clubs, userClub.leagueId),
    [state.clubs, userClub.leagueId]
  );
  const leagueRank = getClubRank(state.clubs, userClub.id);
  const leagueTotal = leagueTable.length;
  const gd = userClub.gf - userClub.ga;

  const zoneStatus = (() => {
    if (leagueRank === 1) {
      return {
        label: isPt ? 'Líder do Campeonato' : 'League Leaders',
        cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      };
    }
    if (league.tier === 2 && leagueRank <= (league.promotionSpots ?? 2)) {
      return {
        label: isPt ? 'Zona de Acesso' : 'Promotion Zone',
        cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      };
    }
    if (league.tier === 1 && leagueRank <= league.uclSpots) {
      return {
        label:
          league.continent === 'South America'
            ? isPt
              ? 'Zona de Libertadores'
              : 'Libertadores Zone'
            : isPt
            ? 'Zona de Champions'
            : 'Champions League Zone',
        cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
      };
    }
    if (league.relegationSpots > 0 && leagueRank > leagueTotal - league.relegationSpots) {
      return {
        label: isPt ? 'Zona de Rebaixamento' : 'Relegation Zone',
        cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      };
    }
    return {
      label: isPt ? 'Meio de Tabela' : 'Mid-Table',
      cls: 'bg-slate-800 text-slate-300 border-slate-700',
    };
  })();

  // Continental cup progress
  const continentalStatus = useMemo(() => {
    if (!state.continental) return null;
    for (const comp of Object.values(state.continental)) {
      let groupName: string | null = null;
      for (const [gName, ids] of Object.entries(comp.groups)) {
        if (ids.includes(userClub.id)) {
          groupName = gName;
          break;
        }
      }
      if (!groupName) continue;

      const standings = computeGroupStandings(comp, groupName);
      const groupPos = standings.findIndex((s) => s.clubId === userClub.id) + 1;
      const myStanding = standings.find((s) => s.clubId === userClub.id);
      const koMatches = comp.matches.filter(
        (m) => m.stage !== 'group' && (m.homeClubId === userClub.id || m.awayClubId === userClub.id)
      );
      const latestStage =
        comp.championClubId === userClub.id
          ? 'champion'
          : koMatches.some((m) => m.stage === 'final')
          ? 'final'
          : koMatches.some((m) => m.stage === 'sf')
          ? 'sf'
          : koMatches.some((m) => m.stage === 'qf')
          ? 'qf'
          : 'group';

      return {
        comp,
        groupName,
        groupPos,
        standing: myStanding,
        latestStage,
      };
    }
    return null;
  }, [state.continental, userClub.id]);

  // Squad leaders
  const topScorer = [...userClub.players].sort((a, b) => b.goals - a.goals || b.rating - a.rating)[0];
  const topAssister = [...userClub.players].sort((a, b) => b.assists - a.assists || b.rating - a.rating)[0];
  const bestRated = [...userClub.players]
    .filter((p) => (p.appearances ?? 0) > 0)
    .sort((a, b) => (b.ratingSum ?? 0) / (b.appearances ?? 1) - (a.ratingSum ?? 0) / (a.appearances ?? 1))[0];

  // Combine historical honours + in-game trophies
  const inGameLeagueWins = (userClub.trophiesWon ?? []).filter((tr) => tr.type === 'league').length;
  const inGameContWins = (userClub.trophiesWon ?? []).filter((tr) => tr.type === 'continental').length;
  const totalLeagueTitles = meta.historicalHonours.leagueTitles + inGameLeagueWins;
  const totalDomesticCups = meta.historicalHonours.domesticCups;
  const totalContTitles = meta.historicalHonours.continentalTitles + inGameContWins;
  const totalHonours = totalLeagueTitles + totalDomesticCups + totalContTitles;

  const handleRenovate = () => {
    const res = onRequestStadiumProject('renovate', userClub.stadium);
    setProjectFeedback({ ok: res.approved, text: res.message });
  };

  const handleBuildNew = () => {
    const res = onRequestStadiumProject('new_stadium', newStadiumName);
    setProjectFeedback({ ok: res.approved, text: res.message });
    if (res.approved) {
      setShowNewModal(false);
      setNewStadiumName('');
    }
  };

  const proj = userClub.stadiumProject;

  return (
    <div className="space-y-6">
      {/* Club Identity Header Card */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <ClubBadge club={userClub} size="lg" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-black text-white">{userClub.name}</h2>
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-bold">
                  {state.season}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  {meta.city}, {meta.country}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-sky-400" />
                  {isPt ? `Fundado em ${meta.founded}` : `Founded ${meta.founded}`}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-amber-400" />
                  {userClub.stadium} ({fin.stadiumCapacity.toLocaleString()})
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl px-3.5 py-2">
              <div className="text-[10px] uppercase text-slate-500">{isPt ? 'Prestígio' : 'Reputation'}</div>
              <div className="font-mono font-bold text-base text-indigo-300">{userClub.reputation}</div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl px-3.5 py-2">
              <div className="text-[10px] uppercase text-slate-500">{isPt ? 'Torcida' : 'Fan Support'}</div>
              <div className="font-mono font-bold text-base text-emerald-400">{userClub.fanSupport}/100</div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl px-3.5 py-2">
              <div className="text-[10px] uppercase text-slate-500">{isPt ? 'Diretoria' : 'Board'}</div>
              <div
                className={`font-mono font-bold text-base ${
                  userClub.boardConfidence <= 30 ? 'text-rose-400' : 'text-sky-400'
                }`}
              >
                {userClub.boardConfidence}/100
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            {isPt ? 'Treinador' : 'Manager'}:{' '}
            <button
              onClick={() => openManagerProfile(state.managerName, userClub)}
              className="font-bold text-slate-100 hover:text-emerald-300 hover:underline cursor-pointer"
            >
              {state.managerName}
            </button>
          </span>
          <span>
            {isPt ? 'Meta da Diretoria' : 'Board Expectation'}:{' '}
            <strong className="text-amber-300">{userClub.boardExpectation}</strong>
          </span>
        </div>
      </div>

      {/* Competitions Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Domestic League Card */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {isPt ? 'Competição Nacional' : 'Domestic League'}
              </span>
              <h3 className="font-bold text-base text-slate-100 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-emerald-400" />
                {league.name}
              </h3>
            </div>
            <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${zoneStatus.cls}`}>
              {zoneStatus.label}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2.5 text-center">
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
              <div className="text-[10px] uppercase text-slate-500">{isPt ? 'Posição' : 'Rank'}</div>
              <div className="font-mono font-black text-lg text-emerald-400">
                #{leagueRank}
                <span className="text-xs font-normal text-slate-500">/{leagueTotal}</span>
              </div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
              <div className="text-[10px] uppercase text-slate-500">{isPt ? 'Pontos' : 'Points'}</div>
              <div className="font-mono font-black text-lg text-slate-100">{userClub.points}</div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
              <div className="text-[10px] uppercase text-slate-500">{isPt ? 'V-E-D' : 'W-D-L'}</div>
              <div className="font-mono font-bold text-sm text-slate-200 mt-1">
                {userClub.won}-{userClub.drawn}-{userClub.lost}
              </div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
              <div className="text-[10px] uppercase text-slate-500">{isPt ? 'Saldo' : 'GD'}</div>
              <div
                className={`font-mono font-bold text-base mt-0.5 ${
                  gd > 0 ? 'text-emerald-400' : gd < 0 ? 'text-rose-400' : 'text-slate-300'
                }`}
              >
                {gd > 0 ? `+${gd}` : gd}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-1">
            <span className="text-slate-400">{isPt ? 'Forma Recente' : 'Recent Form'}</span>
            <div className="flex items-center gap-1">
              {userClub.recentForm.length === 0 ? (
                <span className="text-slate-500">—</span>
              ) : (
                userClub.recentForm.slice(-5).map((r, i) => (
                  <span
                    key={i}
                    className={`w-6 h-6 rounded-md font-mono font-bold text-[11px] flex items-center justify-center ${
                      r === 'W'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : r === 'D'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    }`}
                  >
                    {r}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Continental Competition Card */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {isPt ? 'Competição Continental' : 'Continental Competition'}
              </span>
              <h3 className="font-bold text-base text-slate-100 flex items-center gap-2">
                <Globe className="w-4 h-4 text-sky-400" />
                {continentalStatus
                  ? continentalStatus.comp.name
                  : league.continent === 'South America'
                  ? 'Copa Libertadores'
                  : 'UEFA Champions League'}
              </h3>
            </div>
            {continentalStatus ? (
              <span className="px-2.5 py-1 rounded-lg border text-[11px] font-bold bg-sky-500/20 text-sky-300 border-sky-500/40 uppercase">
                {continentalStatus.latestStage === 'champion'
                  ? isPt
                    ? 'CAMPEÃO!'
                    : 'CHAMPION!'
                  : continentalStatus.latestStage === 'final'
                  ? 'FINAL'
                  : continentalStatus.latestStage === 'sf'
                  ? isPt
                    ? 'SEMIFINAL'
                    : 'SEMI-FINAL'
                  : continentalStatus.latestStage === 'qf'
                  ? isPt
                    ? 'QUARTAS'
                    : 'QUARTER-FINAL'
                  : `${isPt ? 'Grupo' : 'Group'} ${continentalStatus.groupName}`}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg border text-[11px] font-bold bg-slate-800 text-slate-400 border-slate-700">
                {isPt ? 'Não Classificado' : 'Not Qualified'}
              </span>
            )}
          </div>

          {continentalStatus && continentalStatus.standing ? (
            <div className="grid grid-cols-4 gap-2.5 text-center">
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[10px] uppercase text-slate-500">
                  {isPt ? 'Pos. Grupo' : 'Group Pos'}
                </div>
                <div className="font-mono font-black text-lg text-sky-400">
                  #{continentalStatus.groupPos}
                  <span className="text-xs font-normal text-slate-500">/4</span>
                </div>
              </div>
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[10px] uppercase text-slate-500">{isPt ? 'Pontos' : 'Points'}</div>
                <div className="font-mono font-black text-lg text-slate-100">
                  {continentalStatus.standing.points}
                </div>
              </div>
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[10px] uppercase text-slate-500">{isPt ? 'V-E-D' : 'W-D-L'}</div>
                <div className="font-mono font-bold text-sm text-slate-200 mt-1">
                  {continentalStatus.standing.won}-{continentalStatus.standing.drawn}-
                  {continentalStatus.standing.lost}
                </div>
              </div>
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[10px] uppercase text-slate-500">{isPt ? 'Saldo' : 'GD'}</div>
                <div className="font-mono font-bold text-base text-slate-200 mt-0.5">
                  {continentalStatus.standing.gf - continentalStatus.standing.ga >= 0
                    ? `+${continentalStatus.standing.gf - continentalStatus.standing.ga}`
                    : continentalStatus.standing.gf - continentalStatus.standing.ga}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 bg-slate-950/70 border border-slate-800 rounded-xl p-4">
              {league.tier === 2
                ? isPt
                  ? `Suba para a primeira divisão e termine no G-${league.uclSpots || 4} para disputar a competição continental.`
                  : `Win promotion to the top flight and finish in the top qualification spots to enter continental competition.`
                : isPt
                ? `Termine entre os ${league.uclSpots} primeiros da ${league.name} para se classificar na próxima temporada.`
                : `Finish in the top ${league.uclSpots} of ${league.name} to qualify for next season's tournament.`}
            </p>
          )}
        </div>
      </div>

      {/* Trophy Cabinet + Squad Leaders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Trophy Cabinet */}
        <div className="lg:col-span-7 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              {isPt ? 'Sala de Troféus (Histórico + Carreira)' : 'Trophy Cabinet (All-Time Honours)'}
            </h3>
            <span className="text-xs font-mono text-amber-300 font-bold">
              {totalHonours} {isPt ? 'títulos' : 'honours'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-slate-950/80 border border-amber-500/25 rounded-xl p-3.5">
              <div className="text-2xl font-mono font-black text-amber-300">{totalLeagueTitles}</div>
              <div className="text-[11px] text-slate-400 mt-1">
                {isPt ? 'Títulos Nacionais' : 'League Titles'}
              </div>
            </div>
            <div className="bg-slate-950/80 border border-sky-500/25 rounded-xl p-3.5">
              <div className="text-2xl font-mono font-black text-sky-300">{totalDomesticCups}</div>
              <div className="text-[11px] text-slate-400 mt-1">
                {isPt ? 'Copas Nacionais' : 'Domestic Cups'}
              </div>
            </div>
            <div className="bg-slate-950/80 border border-emerald-500/25 rounded-xl p-3.5">
              <div className="text-2xl font-mono font-black text-emerald-300">{totalContTitles}</div>
              <div className="text-[11px] text-slate-400 mt-1">
                {league.continent === 'South America'
                  ? 'Libertadores'
                  : isPt
                  ? 'Champions League'
                  : 'Continental Cups'}
              </div>
            </div>
          </div>

          {(userClub.trophiesWon ?? []).length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                {isPt ? 'Conquistas sob seu comando' : 'Won During This Career'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(userClub.trophiesWon ?? []).map((tr, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200 text-xs font-semibold"
                  >
                    🏆 {tr.season} — {tr.competition}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Season Squad Leaders */}
        <div className="lg:col-span-5 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2">
            <Star className="w-4 h-4 text-emerald-400" />
            {isPt ? `Destaques da Temporada (${state.season})` : `Season Leaders (${state.season})`}
          </h3>
          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
              <span className="text-slate-400">{isPt ? 'Artilheiro' : 'Top Scorer'}</span>
              <span className="font-bold text-slate-100">
                {topScorer ? (
                  <button
                    onClick={() => openPlayerProfile(topScorer, userClub)}
                    className="hover:text-emerald-300 hover:underline cursor-pointer"
                  >
                    {topScorer.name}
                  </button>
                ) : (
                  '—'
                )}{' '}
                <strong className="font-mono text-emerald-400">({topScorer?.goals ?? 0}G)</strong>
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
              <span className="text-slate-400">{isPt ? 'Líder de Assistências' : 'Top Assists'}</span>
              <span className="font-bold text-slate-100">
                {topAssister ? (
                  <button
                    onClick={() => openPlayerProfile(topAssister, userClub)}
                    className="hover:text-emerald-300 hover:underline cursor-pointer"
                  >
                    {topAssister.name}
                  </button>
                ) : (
                  '—'
                )}{' '}
                <strong className="font-mono text-sky-400">({topAssister?.assists ?? 0}A)</strong>
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
              <span className="text-slate-400">{isPt ? 'Melhor Nota Média' : 'Highest Avg Rating'}</span>
              <span className="font-bold text-slate-100">
                {bestRated ? (
                  <>
                    <button
                      onClick={() => openPlayerProfile(bestRated, userClub)}
                      className="hover:text-emerald-300 hover:underline cursor-pointer"
                    >
                      {bestRated.name}
                    </button>{' '}
                    <span className="font-mono text-indigo-300">
                      ({((bestRated.ratingSum ?? 0) / (bestRated.appearances ?? 1)).toFixed(2)})
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Stadium Infrastructure & Board Proposals */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-base text-slate-100 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-amber-400" />
              {isPt ? 'Estádio e Infraestrutura' : 'Stadium & Infrastructure'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {userClub.stadium} • {meta.city} •{' '}
              <strong className="text-slate-200">{fin.stadiumCapacity.toLocaleString()}</strong>{' '}
              {isPt ? 'lugares' : 'seats'} •{' '}
              <span className="text-emerald-400 font-mono">
                {fin.attendancePct}% {isPt ? 'ocupação média' : 'avg fill'}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="inline-flex items-center gap-1 text-slate-300">
              <Users className="w-3.5 h-3.5 text-sky-400" />
              {fin.avgAttendance.toLocaleString()} / {fin.stadiumCapacity.toLocaleString()}
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <Ticket className="w-3.5 h-3.5" />£{fin.matchdayIncomeK}k/w
            </span>
          </div>
        </div>

        {/* Active Construction Progress */}
        {proj && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-300 flex items-center gap-1.5">
                <Hammer className="w-4 h-4" />
                {proj.type === 'new_stadium'
                  ? isPt
                    ? `Construção em andamento: ${proj.targetName}`
                    : `Construction in progress: ${proj.targetName}`
                  : isPt
                  ? `Reforma em andamento: ${proj.targetName}`
                  : `Renovation in progress: ${proj.targetName}`}
              </span>
              <span className="font-mono text-amber-200">
                {proj.weeksRemaining} / {proj.totalWeeks} {isPt ? 'rodadas restantes' : 'weeks left'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all"
                style={{
                  width: `${Math.round(((proj.totalWeeks - proj.weeksRemaining) / Math.max(1, proj.totalWeeks)) * 100)}%`,
                }}
              />
            </div>
            <div className="text-[11px] text-slate-300">
              {isPt
                ? `Nova capacidade ao concluir: ${proj.targetCapacity.toLocaleString()} lugares (+${proj.addedCapacity.toLocaleString()}).`
                : `Target capacity on completion: ${proj.targetCapacity.toLocaleString()} seats (+${proj.addedCapacity.toLocaleString()}).`}
            </div>
          </div>
        )}

        {projectFeedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
              projectFeedback.ok
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
            }`}
          >
            {projectFeedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
            )}
            <span>{projectFeedback.text}</span>
          </div>
        )}

        {/* Board Proposal Cards */}
        {!proj && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Renovate Current Stadium */}
            <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-slate-100">
                    {isPt ? 'Reformar / Ampliar Estádio Atual' : 'Renovate & Expand Current Stadium'}
                  </h4>
                  <span className="font-mono font-bold text-xs text-emerald-400">
                    £{specs.renovate.costM}M
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {isPt
                    ? `Adiciona +${specs.renovate.addedCapacity.toLocaleString()} lugares ao ${userClub.stadium} (total: ${specs.renovate.targetCapacity.toLocaleString()}) em ${specs.renovate.weeks} rodadas.`
                    : `Adds +${specs.renovate.addedCapacity.toLocaleString()} seats to ${userClub.stadium} (new capacity: ${specs.renovate.targetCapacity.toLocaleString()}) in ${specs.renovate.weeks} weeks.`}
                </p>
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-1">
                  <Shield className="w-3.5 h-3.5 text-sky-400" />
                  {isPt
                    ? `Requisitos da Diretoria: Confiança ≥ ${specs.renovate.minConfidence}, Ocupação ≥ ${specs.renovate.minAttendancePct}%`
                    : `Board Requirements: Confidence ≥ ${specs.renovate.minConfidence}, Fill Rate ≥ ${specs.renovate.minAttendancePct}%`}
                </div>
              </div>
              <button
                onClick={handleRenovate}
                className="w-full py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 font-bold text-xs cursor-pointer transition"
              >
                {isPt ? 'Solicitar Reforma à Diretoria' : 'Request Renovation from Board'}
              </button>
            </div>

            {/* Build New Stadium */}
            <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-slate-100">
                    {isPt ? 'Construir Novo Estádio' : 'Build Brand-New Stadium'}
                  </h4>
                  <span className="font-mono font-bold text-xs text-amber-300">
                    £{specs.newStadium.costM}M
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {isPt
                    ? `Constrói uma nova arena moderna de ${specs.newStadium.targetCapacity.toLocaleString()} lugares (+${specs.newStadium.addedCapacity.toLocaleString()}) em ${specs.newStadium.weeks} rodadas.`
                    : `Constructs a modern ${specs.newStadium.targetCapacity.toLocaleString()}-seat arena (+${specs.newStadium.addedCapacity.toLocaleString()}) in ${specs.newStadium.weeks} weeks.`}
                </p>
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-1">
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                  {isPt
                    ? `Requisitos da Diretoria: Confiança ≥ ${specs.newStadium.minConfidence}, Ocupação ≥ ${specs.newStadium.minAttendancePct}%`
                    : `Board Requirements: Confidence ≥ ${specs.newStadium.minConfidence}, Fill Rate ≥ ${specs.newStadium.minAttendancePct}%`}
                </div>
              </div>
              <button
                onClick={() => {
                  setNewStadiumName(`${userClub.shortName} Arena`);
                  setShowNewModal(true);
                }}
                className="w-full py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold text-xs cursor-pointer transition"
              >
                {isPt ? 'Propor Novo Estádio à Diretoria' : 'Propose New Stadium to Board'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* New Stadium Name Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-100">
              {isPt ? 'Propor Construção de Novo Estádio' : 'Propose Brand-New Stadium'}
            </h3>
            <p className="text-xs text-slate-400">
              {isPt
                ? `Capacidade projetada: ${specs.newStadium.targetCapacity.toLocaleString()} lugares • Custo: £${specs.newStadium.costM}M • Prazo: ${specs.newStadium.weeks} rodadas.`
                : `Projected capacity: ${specs.newStadium.targetCapacity.toLocaleString()} seats • Cost: £${specs.newStadium.costM}M • Timeline: ${specs.newStadium.weeks} weeks.`}
            </p>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                {isPt ? 'Nome do Novo Estádio' : 'New Stadium Name'}
              </label>
              <input
                type="text"
                value={newStadiumName}
                onChange={(e) => setNewStadiumName(e.target.value)}
                placeholder={`${userClub.shortName} Arena`}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
              >
                {isPt ? 'Cancelar' : 'Cancel'}
              </button>
              <button
                onClick={handleBuildNew}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                {isPt ? 'Submeter à Diretoria' : 'Submit to Board'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
