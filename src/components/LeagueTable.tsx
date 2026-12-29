import React, { useState } from 'react';
import { GameState, Language, LeagueId } from '../types/game';
import { LEAGUE_ORDER } from '../data/leagues';
import { computeClubRatings, getLeagueTable } from '../engine/simulation';
import { ClubBadge } from './ClubBadge';
import { usePersonProfile } from './PersonProfileModal';
import { Trophy, Award, XCircle, MessageSquare, Users, Wallet } from 'lucide-react';

interface LeagueTableProps {
  state: GameState;
  language?: Language;
  onMessageManager?: (clubId: string) => void;
  onNegotiateAgent?: (clubId: string, playerId: string) => void;
}

export const LeagueTable: React.FC<LeagueTableProps> = ({
  state,
  language = 'en',
  onMessageManager,
  onNegotiateAgent,
}) => {
  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId>(state.userLeagueId);
  const [inspectedClubId, setInspectedClubId] = useState<string | null>(null);
  const isPt = language === 'pt-BR';
  const { openPlayerProfile, openYouthProfile, openManagerProfile } = usePersonProfile();
  const [inspectTab, setInspectTab] = useState<'first_team' | 'youth'>('first_team');
  const league = state.leagues[selectedLeagueId];
  const table = getLeagueTable(state.clubs, selectedLeagueId);
  const inspectedClub = inspectedClubId ? state.clubs[inspectedClubId] : null;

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
                        onClick={() => setInspectedClubId(club.id)}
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
                    <div className="font-semibold text-slate-100">{p.name}</div>
                    <div className="text-[11px] text-slate-500">{p.clubShort}</div>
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

      {/* Club Roster & Finances Inspector Modal */}
      {inspectedClub && (() => {
        const ratings = computeClubRatings(inspectedClub, state.modifiers);
        const posOrder = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
        const roster = [...inspectedClub.players].sort((a, b) => {
          if (a.isStarter !== b.isStarter) return a.isStarter ? -1 : 1;
          if (posOrder[a.position] !== posOrder[b.position])
            return posOrder[a.position] - posOrder[b.position];
          return b.rating - a.rating;
        });
        const isOwnClub = inspectedClub.id === state.userClubId;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setInspectedClubId(null)}
          >
            <div
              className="bg-slate-900 border border-slate-700 rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-slate-950/70">
                <div className="flex items-center gap-3">
                  <ClubBadge club={inspectedClub} size="lg" />
                  <div>
                    <h3 className="font-bold text-lg text-slate-100">{inspectedClub.name}</h3>
                    <div className="text-xs text-slate-400">
                      {state.leagues[inspectedClub.leagueId]?.name} • {inspectedClub.stadium} •{' '}
                      {isPt ? 'Técnico' : 'Manager'}:{' '}
                      <button
                        onClick={() => openManagerProfile(inspectedClub.manager, inspectedClub)}
                        className="font-bold text-slate-200 hover:text-emerald-300 hover:underline cursor-pointer"
                      >
                        {inspectedClub.manager}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!isOwnClub && onMessageManager && (
                    <button
                      onClick={() => {
                        setInspectedClubId(null);
                        onMessageManager(inspectedClub.id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {isPt ? `Falar com ${inspectedClub.manager}` : `Message ${inspectedClub.manager}`}
                    </button>
                  )}
                  <button
                    onClick={() => setInspectedClubId(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Club Quick Stats Strip */}
              <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-900/90">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex items-center gap-1.5 font-mono">
                    <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-slate-400">{isPt ? 'Orçamento' : 'Budget'}:</span>
                    <strong className="text-emerald-400">£{inspectedClub.budgetM}M</strong>
                  </span>
                  <span className="font-mono">
                    <span className="text-slate-400">{isPt ? 'Moral' : 'Morale'}:</span>{' '}
                    <strong className="text-slate-100">{inspectedClub.morale}</strong>
                  </span>
                  <span className="font-mono">
                    <span className="text-slate-400">{isPt ? 'Tática' : 'Tactics'}:</span>{' '}
                    <strong className="text-slate-200">
                      {inspectedClub.tactics.formation} • {inspectedClub.tactics.mentality}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono">
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                    ATK <strong className="text-emerald-400">{ratings.attack}</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                    MID <strong className="text-sky-400">{ratings.midfield}</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                    DEF <strong className="text-amber-400">{ratings.defense}</strong>
                  </span>
                </div>
              </div>

              {/* First Team vs Youth Academy Switcher */}
              <div className="px-5 py-2.5 border-b border-slate-800 bg-slate-950/60 flex items-center gap-2">
                <button
                  onClick={() => setInspectTab('first_team')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    inspectTab === 'first_team'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {isPt ? `Elenco Principal (${roster.length})` : `First Team (${roster.length})`}
                </button>
                <button
                  onClick={() => setInspectTab('youth')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    inspectTab === 'youth'
                      ? 'bg-purple-500/20 text-purple-200 border-purple-500/40'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {isPt
                    ? `Categorias de Base (${inspectedClub.youthProspects?.length ?? 0})`
                    : `Youth Academy (${inspectedClub.youthProspects?.length ?? 0})`}
                </button>
              </div>

              {/* Full Squad OR Youth Academy Table */}
              <div className="flex-1 overflow-y-auto">
                {inspectTab === 'youth' ? (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950/90 text-[10px] uppercase tracking-wider text-slate-400 sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5">{isPt ? 'Promessa' : 'Prospect'}</th>
                        <th className="px-2.5 py-2.5 text-center">Pos</th>
                        <th className="px-2.5 py-2.5 text-center">{isPt ? 'Idade' : 'Age'}</th>
                        <th className="px-2.5 py-2.5 text-center">OVR</th>
                        <th className="px-2.5 py-2.5 text-center">{isPt ? 'Potencial' : 'Potential'}</th>
                        <th className="px-3 py-2.5">{isPt ? 'País' : 'Nation'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(inspectedClub.youthProspects ?? []).map((yp) => (
                        <tr key={yp.id} className="hover:bg-slate-800/40">
                          <td className="px-4 py-2.5">
                            <button
                              onClick={() => openYouthProfile(yp, inspectedClub)}
                              className="font-bold text-slate-100 hover:text-purple-300 hover:underline cursor-pointer text-left"
                            >
                              {yp.name}
                            </button>
                            <div className="text-[10px] text-purple-300/80">{yp.traits.join(' • ')}</div>
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono font-bold text-slate-300">{yp.position}</td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-slate-400">{yp.age}</td>
                          <td className="px-2.5 py-2.5 text-center font-mono font-bold text-sky-400">{yp.rating}</td>
                          <td className="px-2.5 py-2.5 text-center font-mono">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                yp.potential >= 84
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {yp.potential}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-slate-300">{yp.nationality}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/90 text-[10px] uppercase tracking-wider text-slate-400 sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5">{isPt ? 'Elenco' : 'Role'}</th>
                      <th className="px-3 py-2.5 flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {isPt ? `Jogador (${roster.length})` : `Player (${roster.length})`}
                      </th>
                      <th className="px-2 py-2.5 text-center">Pos</th>
                      <th className="px-2 py-2.5 text-center">{isPt ? 'Idade' : 'Age'}</th>
                      <th className="px-2 py-2.5 text-center">OVR</th>
                      <th className="px-2 py-2.5 text-center">{isPt ? 'Contrato' : 'Contract'}</th>
                      <th className="px-2 py-2.5 text-center">G / A</th>
                      <th className="px-3 py-2.5 text-right">{isPt ? 'Valor' : 'Value'}</th>
                      {!isOwnClub && onNegotiateAgent && (
                        <th className="px-4 py-2.5 text-right">{isPt ? 'Ação' : 'Action'}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {roster.map((p) => (
                      <tr
                        key={p.id}
                        className={`hover:bg-slate-800/40 ${p.isStarter ? 'bg-slate-900/50' : 'opacity-80'}`}
                      >
                        <td className="px-4 py-2">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              p.isStarter
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {p.isStarter ? 'XI' : 'SUB'}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-100">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => openPlayerProfile(p, inspectedClub)}
                              className="hover:text-emerald-300 hover:underline cursor-pointer text-left"
                            >
                              {p.name}
                            </button>
                            {p.injuredWeeks > 0 && (
                              <span className="text-[9px] px-1 rounded bg-orange-500/20 text-orange-300 font-bold">
                                INJ {p.injuredWeeks}w
                              </span>
                            )}
                            {p.suspendedWeeks > 0 && (
                              <span className="text-[9px] px-1 rounded bg-rose-500/20 text-rose-300 font-bold">
                                SUSP {p.suspendedWeeks}w
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-center font-mono text-slate-300">{p.position}</td>
                        <td className="px-2 py-2 text-center font-mono text-slate-400">{p.age}</td>
                        <td className="px-2 py-2 text-center font-mono font-bold text-emerald-400">
                          {p.rating}
                        </td>
                        <td className="px-2 py-2 text-center font-mono text-slate-400">
                          {p.contractYears ?? 2}y • £{p.wageK}k/w
                        </td>
                        <td className="px-2 py-2 text-center font-mono text-slate-300">
                          {p.goals} / {p.assists}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-200">
                          £{p.valueM}M
                        </td>
                        {!isOwnClub && onNegotiateAgent && (
                          <td className="px-4 py-2 text-right">
                            <button
                              onClick={() => {
                                setInspectedClubId(null);
                                onNegotiateAgent(inspectedClub.id, p.id);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 font-semibold cursor-pointer"
                            >
                              {isPt ? 'Agente' : 'Agent'}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
