import React, { useState } from 'react';
import { ContinentalCompId, ContinentalMatch, GameState, Language } from '../types/game';
import { computeGroupStandings } from '../engine/continental';
import { ClubBadge } from './ClubBadge';
import { usePersonProfile } from './PersonProfileModal';
import { formatMatchweekDate } from '../utils/dates';
import { Trophy, Globe, MessageSquare, Crown } from 'lucide-react';

interface ContinentalViewProps {
  state: GameState;
  language?: Language;
  onMessageManager: (clubId: string) => void;
}

export const ContinentalView: React.FC<ContinentalViewProps> = ({
  state,
  language = 'en',
  onMessageManager,
}) => {
  const { openClubProfile } = usePersonProfile();
  const userContinent = state.leagues[state.userLeagueId]?.continent;
  const [selectedComp, setSelectedComp] = useState<ContinentalCompId>(
    userContinent === 'South America' ? 'libertadores' : 'ucl'
  );

  const comp = state.continental?.[selectedComp];
  if (!comp) {
    return (
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-8 text-center text-slate-400">
        Start a new career from Settings to generate Continental Competitions.
      </div>
    );
  }

  const qfMatches = comp.matches.filter((m) => m.stage === 'qf');
  const sfMatches = comp.matches.filter((m) => m.stage === 'sf');
  const finalMatch = comp.matches.find((m) => m.stage === 'final');
  const champion = comp.championClubId ? state.clubs[comp.championClubId] : null;

  const userMatches = comp.matches
    .filter((m) => m.homeClubId === state.userClubId || m.awayClubId === state.userClubId)
    .sort((a, b) => a.scheduledWeek - b.scheduledWeek);

  const renderKnockoutCard = (m: ContinentalMatch) => {
    const h = state.clubs[m.homeClubId];
    const a = state.clubs[m.awayClubId];
    if (!h || !a) return null;
    const isUser = m.homeClubId === state.userClubId || m.awayClubId === state.userClubId;
    return (
      <div
        key={m.id}
        className={`p-3 rounded-xl border text-xs space-y-1.5 ${
          isUser
            ? 'bg-emerald-500/10 border-emerald-500/40'
            : 'bg-slate-950/80 border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
          <span>
            Week {m.scheduledWeek} • {formatMatchweekDate(state.season, m.scheduledWeek, language, state.maxWeeks)}
          </span>
          {m.penaltiesNote && <span className="text-amber-400">{m.penaltiesNote}</span>}
        </div>
        <div
          className={`flex items-center justify-between ${
            m.winnerClubId === h.id ? 'text-emerald-300 font-bold' : 'text-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={() => openClubProfile(h)}
            className="truncate hover:text-sky-300 hover:underline cursor-pointer text-left"
          >
            {h.name}
          </button>
          <span className="font-mono font-bold">{m.played ? m.homeGoals : '-'}</span>
        </div>
        <div
          className={`flex items-center justify-between ${
            m.winnerClubId === a.id ? 'text-emerald-300 font-bold' : 'text-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={() => openClubProfile(a)}
            className="truncate hover:text-sky-300 hover:underline cursor-pointer text-left"
          >
            {a.name}
          </button>
          <span className="font-mono font-bold">{m.played ? m.awayGoals : '-'}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Competition Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              ['ucl', 'UEFA Champions League', 'Europe'],
              ['libertadores', 'Copa Libertadores', 'South America'],
            ] as [ContinentalCompId, string, string][]
          ).map(([id, name, region]) => {
            const active = selectedComp === id;
            return (
              <button
                key={id}
                onClick={() => setSelectedComp(id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-amber-500/15 border-amber-400 text-amber-300'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                {name}
                <span className="text-[10px] font-normal text-slate-500">{region}</span>
              </button>
            );
          })}
        </div>

        <div className="text-xs text-slate-400 font-mono">
          Groups: W3, W6, W9, W12, W15, W18 • QF: W20 • SF: W21 • Final: W22
        </div>
      </div>

      {/* Champion Banner */}
      {champion && (
        <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-slate-900 border border-amber-400/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Crown className="w-8 h-8 text-amber-400" />
            <div>
              <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">
                {comp.name} Champions
              </div>
              <button
                type="button"
                onClick={() => openClubProfile(champion)}
                className="text-xl font-black text-white hover:text-amber-200 hover:underline cursor-pointer text-left"
              >
                {champion.name}
              </button>
            </div>
          </div>
          {finalMatch && (
            <div className="text-sm font-mono text-amber-200">
              Final: {state.clubs[finalMatch.homeClubId]?.shortName} {finalMatch.homeGoals}-
              {finalMatch.awayGoals} {state.clubs[finalMatch.awayClubId]?.shortName}
            </div>
          )}
        </div>
      )}

      {/* User's Continental Schedule */}
      {userMatches.length > 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            Your {comp.name} Fixtures
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {userMatches.map((m) => {
              const isHome = m.homeClubId === state.userClubId;
              const opp = state.clubs[isHome ? m.awayClubId : m.homeClubId];
              if (!opp) return null;
              return (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono text-slate-500 uppercase">
                      Week {m.scheduledWeek} ({formatMatchweekDate(state.season, m.scheduledWeek, language, state.maxWeeks)}) •{' '}
                      {m.stage === 'group' ? `Grp ${m.groupName}` : m.stage} • {isHome ? 'HOME' : 'AWAY'}
                    </div>
                    <div className="font-semibold text-slate-100 truncate">
                      vs{' '}
                      <button
                        type="button"
                        onClick={() => openClubProfile(opp)}
                        className="hover:text-sky-300 hover:underline cursor-pointer"
                      >
                        {opp.name}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {m.played ? (
                      <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-emerald-300">
                        {m.homeGoals}-{m.awayGoals}
                      </span>
                    ) : (
                      <button
                        onClick={() => onMessageManager(opp.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 cursor-pointer"
                        title={`Message ${opp.manager}`}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Knockout Bracket */}
      {qfMatches.length > 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            Knockout Stage
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Quarter-Finals (W20)
              </div>
              {qfMatches.map(renderKnockoutCard)}
            </div>
            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Semi-Finals (W21)
              </div>
              {sfMatches.length > 0 ? (
                sfMatches.map(renderKnockoutCard)
              ) : (
                <div className="p-4 rounded-xl bg-slate-950/50 border border-slate-800/60 text-xs text-slate-500">
                  Awaiting Quarter-Final winners...
                </div>
              )}
            </div>
            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Final (W22)
              </div>
              {finalMatch ? (
                renderKnockoutCard(finalMatch)
              ) : (
                <div className="p-4 rounded-xl bg-slate-950/50 border border-slate-800/60 text-xs text-slate-500">
                  Awaiting Semi-Final winners...
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Group Stage Tables */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {['A', 'B', 'C', 'D'].map((gName) => {
          const standings = computeGroupStandings(comp, gName);
          return (
            <div
              key={gName}
              className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <span className="font-bold text-sm">Group {gName}</span>
                <span className="text-[11px] text-emerald-400">Top 2 advance to QF</span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/70 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Club</th>
                    <th className="px-2 py-2 text-center">P</th>
                    <th className="px-2 py-2 text-center">W</th>
                    <th className="px-2 py-2 text-center">D</th>
                    <th className="px-2 py-2 text-center">L</th>
                    <th className="px-2 py-2 text-center">GD</th>
                    <th className="px-3 py-2 text-center">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {standings.map((row, idx) => {
                    const c = state.clubs[row.clubId];
                    if (!c) return null;
                    const isUser = c.id === state.userClubId;
                    const gd = row.gf - row.ga;
                    return (
                      <tr
                        key={c.id}
                        className={`${
                          idx < 2 ? 'border-l-2 border-l-emerald-400' : 'border-l-2 border-l-transparent'
                        } ${isUser ? 'bg-emerald-500/10 font-bold' : ''}`}
                      >
                        <td className="px-3 py-2 font-mono text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => openClubProfile(c)}
                            className="flex items-center gap-2 text-left group cursor-pointer"
                          >
                            <ClubBadge club={c} size="xs" />
                            <span className="truncate group-hover:text-sky-300 group-hover:underline">{c.name}</span>
                            <span className="text-[10px] text-slate-500">
                              {state.leagues[c.leagueId]?.shortName}
                            </span>
                          </button>
                        </td>
                        <td className="px-2 py-2 text-center font-mono">{row.played}</td>
                        <td className="px-2 py-2 text-center font-mono">{row.won}</td>
                        <td className="px-2 py-2 text-center font-mono">{row.drawn}</td>
                        <td className="px-2 py-2 text-center font-mono">{row.lost}</td>
                        <td className="px-2 py-2 text-center font-mono">
                          {gd > 0 ? `+${gd}` : gd}
                        </td>
                        <td className="px-3 py-2 text-center font-mono font-bold text-slate-100">
                          {row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
    </div>
  );
};
