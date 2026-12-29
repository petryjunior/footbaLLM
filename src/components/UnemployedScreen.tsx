import React from 'react';
import { GameState, Language } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { AlertTriangle, Briefcase, FastForward, Globe, ShieldAlert, TrendingUp } from 'lucide-react';

interface UnemployedScreenProps {
  state: GameState;
  language: Language;
  onAcceptJob: (clubId: string) => void;
  onAdvanceWeek: () => void;
}

export const UnemployedScreen: React.FC<UnemployedScreenProps> = ({
  state,
  language,
  onAcceptJob,
  onAdvanceWeek,
}) => {
  const isPt = language === 'pt-BR';
  const unemp = state.unemployed;
  if (!unemp) return null;

  const recentChanges = (state.managerChanges ?? []).slice(0, 8);

  return (
    <div className="max-w-5xl mx-auto space-y-6 py-4">
      {/* Sacking Banner */}
      <div className="bg-rose-950/40 border border-rose-500/40 rounded-2xl p-6 space-y-3 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-rose-400">
                {isPt ? 'COMUNICADO OFICIAL • SEM CLUBE' : 'OFFICIAL STATEMENT • UNEMPLOYED'}
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                {isPt
                  ? `Demitido do ${unemp.sackedFromClubName}`
                  : `Sacked by ${unemp.sackedFromClubName}`}
              </h2>
            </div>
          </div>

          <button
            onClick={onAdvanceWeek}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-100 flex items-center gap-2 transition cursor-pointer"
          >
            <FastForward className="w-4 h-4 text-amber-400" />
            {isPt
              ? `Avançar 1 Semana (Aguardar Novas Propostas • R${state.week})`
              : `Advance 1 Week (Wait for New Offers • W${state.week})`}
          </button>
        </div>

        <p className="text-sm text-rose-200/90 leading-relaxed flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{unemp.reason}</span>
        </p>
      </div>

      {/* Job Offers */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-emerald-400" />
            {isPt
              ? `Propostas de Trabalho Disponíveis (${unemp.jobOffers.length})`
              : `Available Managerial Job Offers (${unemp.jobOffers.length})`}
          </h3>
          <span className="text-xs text-slate-400 font-mono">
            {state.season} • {isPt ? `Rodada ${state.week}/${state.maxWeeks}` : `Matchweek ${state.week}/${state.maxWeeks}`}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {unemp.jobOffers.map((offer) => {
            const club = state.clubs[offer.clubId];
            if (!club) return null;
            const league = state.leagues[offer.leagueId];
            const avgOvr =
              club.players.length > 0
                ? Math.round(
                    club.players.reduce((acc, p) => acc + p.rating, 0) / club.players.length
                  )
                : 70;

            return (
              <div
                key={offer.id}
                className="bg-slate-900/90 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-5 flex flex-col justify-between gap-4 transition shadow-lg"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubBadge club={club} size="md" />
                      <div className="min-w-0">
                        <h4 className="font-bold text-base text-slate-100 truncate">
                          {club.name}
                        </h4>
                        <p className="text-xs text-slate-400">
                          {league?.country} • {league?.name}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono font-bold text-amber-300 shrink-0">
                      #{offer.currentRank}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/70 border border-slate-800/80 rounded-xl p-3">
                    “{offer.message}”
                  </p>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl py-2 px-1.5">
                      <div className="text-[10px] text-slate-500 uppercase">
                        {isPt ? 'Orçamento' : 'Budget'}
                      </div>
                      <div className="font-mono font-bold text-emerald-400">£{club.budgetM}M</div>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl py-2 px-1.5">
                      <div className="text-[10px] text-slate-500 uppercase">
                        {isPt ? 'Elenco OVR' : 'Squad OVR'}
                      </div>
                      <div className="font-mono font-bold text-sky-400">{avgOvr}</div>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl py-2 px-1.5">
                      <div className="text-[10px] text-slate-500 uppercase">
                        {isPt ? 'Prestígio' : 'Reputation'}
                      </div>
                      <div className="font-mono font-bold text-indigo-300">{club.reputation}</div>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => onAcceptJob(club.id)}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <TrendingUp className="w-4 h-4" />
                  {isPt ? `Assumir o ${club.name}` : `Accept ${club.name} Job`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Managerial Carousel Feed */}
      {recentChanges.length > 0 && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-sky-400" />
            {isPt ? 'Dança das Cadeiras Recente' : 'Recent Managerial Carousel'}
          </h4>
          <div className="divide-y divide-slate-800/70">
            {recentChanges.map((mc) => (
              <div key={mc.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-slate-200">{mc.clubName}</span>{' '}
                  <span className="text-slate-500">({state.leagues[mc.leagueId]?.shortName})</span>:{' '}
                  <span className="text-rose-300 line-through">{mc.oldManager}</span> →{' '}
                  <span className="text-emerald-300 font-semibold">{mc.newManager}</span>
                </div>
                <span className="text-[10px] font-mono text-slate-500">
                  {isPt ? `R${mc.week}` : `W${mc.week}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
