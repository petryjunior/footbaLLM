import React, { useState } from 'react';
import { GameState, Language, LeagueId } from '../types/game';
import { LEAGUE_ORDER } from '../data/leagues';
import { getLeagueTable } from '../engine/simulation';
import { ClubBadge } from './ClubBadge';
import { usePersonProfile } from './PersonProfileModal';
import { Trophy, Award } from 'lucide-react';

interface LeagueTableProps {
  state: GameState;
  language?: Language;
  onMessageManager?: (clubId: string) => void;
  onNegotiateAgent?: (clubId: string, playerId: string) => void;
}

export const LeagueTable: React.FC<LeagueTableProps> = ({
  state,
  language = 'en',
}) => {
  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId>(state.userLeagueId);
  const isPt = language === 'pt-BR';
  const { openPlayerProfile, openClubProfile } = usePersonProfile();
  const league = state.leagues[selectedLeagueId];
  const table = getLeagueTable(state.clubs, selectedLeagueId);

  const topScorers = Object.values(state.clubs)
    .filter((c) => c.leagueId === selectedLeagueId)
    .flatMap((c) => c.players.map((p) => ({ ...p, clubShort: c.shortName, clubId: c.id })))
    .filter((p) => p.goals > 0)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
    .slice(0, 10);

  return (
    <div className="space-y-4">
      {/* League Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {LEAGUE_ORDER.map((lid) => {
          const lg = state.leagues[lid];
          const active = lid === selectedLeagueId;
          return (
            <button
              key={lid}
              onClick={() => setSelectedLeagueId(lid)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                active
                  ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                  : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {lg.name}
              {lid === state.userLeagueId && (
                <span className="ml-1.5 text-[10px] text-emerald-400">★</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Trophy className="w-4 h-4 text-emerald-400" />
              {league.name} Table — Season {state.season}
            </h2>
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            {league.tier === 2 ? (
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400" /> Promotion (Top {league.promotionSpots})
              </span>
            ) : (
              <>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" /> Continental
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-sky-400" /> Cont. Qual
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Relegation
                </span>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-3 text-center w-10">#</th>
                <th className="px-3 py-3">Club</th>
                <th className="px-2.5 py-3 text-center">P</th>
                <th className="px-2.5 py-3 text-center">W</th>
                <th className="px-2.5 py-3 text-center">D</th>
                <th className="px-2.5 py-3 text-center">L</th>
                <th className="px-2.5 py-3 text-center">GD</th>
                <th className="px-3 py-3 text-center">Pts</th>
                <th className="px-3 py-3 text-right">Form</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {table.map((club, idx) => {
                const pos = idx + 1;
                const isUser = club.id === state.userClubId;
                const gd = club.gf - club.ga;
                const zoneBorder =
                  league.tier === 2
                    ? pos <= (league.promotionSpots ?? 2)
                      ? 'border-l-2 border-l-emerald-400'
                      : 'border-l-2 border-l-transparent'
                    : pos <= league.uclSpots
                    ? 'border-l-2 border-l-emerald-400'
                    : pos <= league.uelSpots
                    ? 'border-l-2 border-l-sky-400'
                    : pos > table.length - league.relegationSpots
                    ? 'border-l-2 border-l-rose-500'
                    : 'border-l-2 border-l-transparent';

                return (
                  <tr
                    key={club.id}
                    className={`${zoneBorder} ${
                      isUser ? 'bg-emerald-500/10 font-semibold' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="px-3 py-2.5 text-center font-mono text-xs text-slate-400">
                      {pos}
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => openClubProfile(club)}
                        className="flex items-center gap-2.5 text-left group cursor-pointer"
                        title={
                          isPt
                            ? `Ver elenco e finanças de ${club.name}`
                            : `Inspect ${club.name} squad & budget`
                        }
                      >
                        <ClubBadge club={club} size="sm" />
                        <span
                          className={`group-hover:underline ${
                            isUser ? 'text-emerald-300' : 'text-slate-200 group-hover:text-emerald-300'
                          }`}
                        >
                          {club.name}
                        </span>
                      </button>
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono text-xs text-slate-300">
                      {club.played}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono text-xs text-slate-300">
                      {club.won}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono text-xs text-slate-300">
                      {club.drawn}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono text-xs text-slate-300">
                      {club.lost}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono text-xs text-slate-300">
                      {gd > 0 ? `+${gd}` : gd}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-100">
                      {club.points}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        {club.recentForm.length === 0 ? (
                          <span className="text-xs text-slate-600">—</span>
                        ) : (
                          club.recentForm.map((f, i) => (
                            <span
                              key={i}
                              className={`w-5 h-5 rounded text-[10px] font-bold flex items-center justify-center ${
                                f === 'W'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : f === 'D'
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : 'bg-rose-500/20 text-rose-400'
                              }`}
                            >
                              {f}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Golden Boot */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 h-fit">
        <h3 className="font-bold text-sm mb-4 flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-400" />
          {isPt ? 'Artilharia' : 'Golden Boot Race'}
        </h3>
        {topScorers.length === 0 ? (
          <p className="text-xs text-slate-500">Play Matchweek 1 to see top scorers.</p>
        ) : (
          <div className="space-y-2">
            {topScorers.map((p, idx) => (
              <div
                key={p.id}
                className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs ${
                  p.clubId === state.userClubId
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-slate-950/60 border-slate-800/80'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-slate-500 w-4">{idx + 1}.</span>
                  <div>
                    <button
                      type="button"
                      onClick={() => openPlayerProfile(p, state.clubs[p.clubId])}
                      className="font-semibold text-slate-100 hover:text-emerald-300 hover:underline cursor-pointer text-left block"
                    >
                      {p.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const c = state.clubs[p.clubId];
                        if (c) openClubProfile(c);
                      }}
                      className="text-[11px] text-slate-500 hover:text-sky-300 hover:underline cursor-pointer"
                    >
                      {p.clubShort}
                    </button>
                  </div>
                </div>
                <div className="font-mono font-bold text-emerald-400">
                  {p.goals}G <span className="text-slate-500 font-normal">/ {p.assists}A</span>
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
