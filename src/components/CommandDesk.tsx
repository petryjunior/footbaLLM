import React, { useState } from 'react';
import { AISettings, GameState } from '../types/game';
import { computeClubRatings, getClubRank } from '../engine/simulation';
import { ClubBadge } from './ClubBadge';
import { usePersonProfile } from './PersonProfileModal';
import { formatMatchweekDate } from '../utils/dates';
import { t } from '../i18n';
import { effectBadgeClass } from '../utils/effectStyles';
import {
  Sparkles,
  Plus,
  Trash2,
  Play,
  Loader2,
  AlertTriangle,
  Flame,
  Zap,
  ShieldAlert,
  MessageSquare,
  RotateCw,
  Calendar,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface CommandDeskProps {
  state: GameState;
  aiSettings: AISettings;
  isAdjudicating: boolean;
  errorMsg: string | null;
  onSubmitDirectives: (directives: string[]) => Promise<void>;
  onPlayMatchweek: () => void;
  onPlayContinental: () => void;
  onAdvanceSeason: () => void;
  onMessageManager: (clubId: string) => void;
}

const PROMPT_IDEAS = [
  'Leak to Sky Sports that our next opponent\'s defense looks shaky under pressure to rattle their manager.',
  'Run an intense set-piece and finishing bootcamp all week to boost our attack for matchday.',
  'Hold a closed-door dressing room meeting to rally the squad and fire up our key stars.',
  'Approach the board for an extra £15M in transfer funds by pledging a strong league finish.',
  'Submit a realistic transfer bid for a Premier League midfielder to strengthen our bench.',
];

const PROMPT_IDEAS_PT = [
  'Vazar para a imprensa que a defesa do próximo adversário está insegura para desestabilizar o técnico rival.',
  'Fazer um intensivão de bola parada e finalizações a semana toda para turbinar nosso ataque.',
  'Realizar uma reunião fechada no vestiário para unir o elenco e cobrar foco total dos titulares.',
  'Pedir à diretoria um reforço extra de £15M no orçamento prometendo brigar no topo da tabela.',
  'Enviar uma proposta realista por um meio-campista jovem para qualificar o banco de reservas.',
];

export const CommandDesk: React.FC<CommandDeskProps> = ({
  state,
  aiSettings,
  isAdjudicating,
  errorMsg,
  onSubmitDirectives,
  onPlayMatchweek,
  onPlayContinental,
  onAdvanceSeason,
  onMessageManager,
}) => {
  const [draft, setDraft] = useState('');
  const [queue, setQueue] = useState<string[]>([]);
  const [failedDirectives, setFailedDirectives] = useState<string[] | null>(null);
  const [showSchedule, setShowSchedule] = useState(false);
  const { openClubProfile, openManagerProfile } = usePersonProfile();
  const lang = aiSettings.language ?? 'en';
  const promptIdeas = lang === 'pt-BR' ? PROMPT_IDEAS_PT : PROMPT_IDEAS;

  const userClub = state.clubs[state.userClubId];
  const seasonOver = state.week > state.maxWeeks;

  const nextFixture = state.fixtures.find(
    (f) =>
      f.week === state.week &&
      !f.played &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
  );

  const isHome = nextFixture?.homeClubId === state.userClubId;
  const oppClub = nextFixture
    ? state.clubs[isHome ? nextFixture.awayClubId : nextFixture.homeClubId]
    : undefined;

  const userRatings = computeClubRatings(userClub, state.modifiers);
  const oppRatings = oppClub ? computeClubRatings(oppClub, state.modifiers) : null;
  const userRank = getClubRank(state.clubs, userClub.id);
  const oppRank = oppClub ? getClubRank(state.clubs, oppClub.id) : null;
  const formatPos = (rank: number) => {
    if (lang === 'pt-BR') return `${rank}º`;
    const mod100 = rank % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
    const mod10 = rank % 10;
    if (mod10 === 1) return `${rank}st`;
    if (mod10 === 2) return `${rank}nd`;
    if (mod10 === 3) return `${rank}rd`;
    return `${rank}th`;
  };

  const addDirective = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (queue.length >= state.actionsRemainingThisWeek) return;
    setQueue([...queue, trimmed]);
    setDraft('');
  };

  const handleExecute = async (overrideDirectives?: string[]) => {
    const toSend =
      overrideDirectives ??
      (draft.trim() && queue.length < state.actionsRemainingThisWeek
        ? [...queue, draft.trim()]
        : queue);
    if (toSend.length === 0) return;
    if (!overrideDirectives) {
      setDraft('');
      setQueue([]);
    }
    setFailedDirectives(toSend);
    await onSubmitDirectives(toSend);
  };

  const latestAction = state.actionLog[0];

  // Check if user has a Continental match scheduled this week
  const continentalMatch = state.continental
    ? Object.values(state.continental)
        .flatMap((c) => c.matches.map((m) => ({ comp: c, match: m })))
        .find(
          ({ match }) =>
            match.scheduledWeek === state.week &&
            !match.played &&
            (match.homeClubId === state.userClubId || match.awayClubId === state.userClubId)
        )
    : undefined;

  return (
    <div className="space-y-6">
      {continentalMatch && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-500/15 via-indigo-500/10 to-slate-900 border border-amber-400/40 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-400/20 text-amber-300 border border-amber-400/40">
              {continentalMatch.comp.shortName} NIGHT
            </span>
            <div className="text-xs sm:text-sm text-slate-100">
              <strong>{continentalMatch.comp.name}</strong> (
              {continentalMatch.match.stage === 'group'
                ? `Group ${continentalMatch.match.groupName}`
                : continentalMatch.match.stage.toUpperCase()}
              ):{' '}
              <span className="text-amber-200 font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    const c = state.clubs[continentalMatch.match.homeClubId];
                    if (c) openClubProfile(c);
                  }}
                  className="hover:underline cursor-pointer"
                >
                  {state.clubs[continentalMatch.match.homeClubId]?.name}
                </button>{' '}
                ({formatPos(getClubRank(state.clubs, continentalMatch.match.homeClubId))}) vs{' '}
                <button
                  type="button"
                  onClick={() => {
                    const c = state.clubs[continentalMatch.match.awayClubId];
                    if (c) openClubProfile(c);
                  }}
                  className="hover:underline cursor-pointer"
                >
                  {state.clubs[continentalMatch.match.awayClubId]?.name}
                </button>{' '}
                ({formatPos(getClubRank(state.clubs, continentalMatch.match.awayClubId))})
              </span>{' '}
              plays this week!
            </div>
          </div>
          {(() => {
            const contOppId =
              continentalMatch.match.homeClubId === state.userClubId
                ? continentalMatch.match.awayClubId
                : continentalMatch.match.homeClubId;
            const contOpp = state.clubs[contOppId];
            return (
              <div className="flex items-center gap-2">
                {contOpp && (
                  <button
                    onClick={() => onMessageManager(contOpp.id)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-amber-400/30 text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {t(lang, 'message_manager')} {contOpp.manager}
                  </button>
                )}
                <button
                  onClick={onPlayContinental}
                  disabled={isAdjudicating}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {lang === 'pt-BR'
                    ? `Jogar ${continentalMatch.comp.shortName} Agora`
                    : `Play ${continentalMatch.comp.shortName} Match`}
                </button>
              </div>
            );
          })()}
        </div>
      )}
      {/* Upcoming Matchday Preview */}
      {!seasonOver && nextFixture && oppClub && oppRatings ? (
        <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                {t(lang, 'matchweek')} {state.week}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-slate-800/90 text-slate-200 border border-slate-700 inline-flex items-center gap-1">
                <Calendar className="w-3 h-3 text-emerald-400" />
                {formatMatchweekDate(state.season, state.week, lang, state.maxWeeks)}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  isHome
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                }`}
              >
                {isHome
                  ? lang === 'pt-BR'
                    ? `EM CASA • ${userClub.stadium}`
                    : `HOME • ${userClub.stadium}`
                  : lang === 'pt-BR'
                  ? `FORA DE CASA • ${oppClub.stadium}`
                  : `AWAY • ${oppClub.stadium}`}
              </span>
              {userClub.rivals.includes(oppClub.id) && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center gap-1">
                  <Flame className="w-3 h-3" /> RIVALRY DERBY
                </span>
              )}
            </div>

            <button
              onClick={onPlayMatchweek}
              disabled={isAdjudicating}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm flex items-center gap-2 transition shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {t(lang, 'kick_off')} {state.week}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            {/* User Side */}
            <div className="bg-slate-950/70 rounded-xl p-4 border border-slate-800/80">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClubBadge club={userClub} size="md" />
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openClubProfile(userClub)}
                        className="truncate hover:text-emerald-300 hover:underline cursor-pointer"
                      >
                        {userClub.name}
                      </button>
                      <span className="shrink-0 text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {formatPos(userRank)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {userClub.points} pts ({userClub.won}W-{userClub.drawn}D-{userClub.lost}L) • {userClub.tactics.formation}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                  {isHome
                    ? lang === 'pt-BR'
                      ? 'MANDANTE'
                      : 'HOME'
                    : lang === 'pt-BR'
                    ? 'VISITANTE'
                    : 'AWAY'}
                </span>
              </div>
              {userClub.recentForm.length > 0 && (
                <div className="flex items-center gap-1 mt-2">
                  <span className="text-[10px] uppercase text-slate-500 mr-1">
                    {lang === 'pt-BR' ? 'Forma:' : 'Form:'}
                  </span>
                  {userClub.recentForm.slice(-5).map((r, i) => (
                    <span
                      key={i}
                      className={`w-4 h-4 rounded text-[10px] font-bold flex items-center justify-center ${
                        r === 'W'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : r === 'D'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {r}
                    </span>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 text-center mt-3">
                <div className="bg-slate-900 rounded-lg py-1.5">
                  <div className="text-[10px] text-slate-400">ATK</div>
                  <div className="font-mono font-bold text-sm text-emerald-400">{userRatings.attack}</div>
                </div>
                <div className="bg-slate-900 rounded-lg py-1.5">
                  <div className="text-[10px] text-slate-400">MID</div>
                  <div className="font-mono font-bold text-sm text-sky-400">{userRatings.midfield}</div>
                </div>
                <div className="bg-slate-900 rounded-lg py-1.5">
                  <div className="text-[10px] text-slate-400">DEF</div>
                  <div className="font-mono font-bold text-sm text-amber-400">{userRatings.defense}</div>
                </div>
              </div>
              {userRatings.activeModifierLabels.length > 0 && (
                <div className="mt-3 space-y-1">
                  {userRatings.activeModifierLabels.map((lbl, i) => (
                    <div
                      key={i}
                      className="text-[11px] px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 flex items-center gap-1.5"
                    >
                      <Zap className="w-3 h-3 shrink-0" />
                      <span>{lbl}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="text-center hidden md:block">
              <div className="text-2xl font-black text-slate-600 tracking-widest">VS</div>
              <div className="text-xs text-slate-500 mt-1">
                {lang === 'pt-BR'
                  ? 'Diretrizes alteram diretamente as chances na rodada'
                  : 'Directives directly shift matchday odds'}
              </div>
            </div>

            {/* Opponent Side */}
            <div className="bg-slate-950/70 rounded-xl p-4 border border-slate-800/80">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClubBadge club={oppClub} size="md" />
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openClubProfile(oppClub)}
                        className="truncate hover:text-sky-300 hover:underline cursor-pointer"
                      >
                        {oppClub.name}
                      </button>
                      {oppRank !== null && (
                        <span className="shrink-0 text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                          {formatPos(oppRank)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400">
                      {oppClub.points} pts ({oppClub.won}W-{oppClub.drawn}D-{oppClub.lost}L) •{' '}
                      <button
                        type="button"
                        onClick={() => openManagerProfile(oppClub.manager, oppClub)}
                        className="hover:text-emerald-300 hover:underline cursor-pointer"
                      >
                        {oppClub.manager}
                      </button>
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                  {isHome
                    ? lang === 'pt-BR'
                      ? 'VISITANTE'
                      : 'AWAY'
                    : lang === 'pt-BR'
                    ? 'MANDANTE'
                    : 'HOME'}
                </span>
              </div>
              {oppClub.recentForm.length > 0 && (
                <div className="flex items-center gap-1 mt-2">
                  <span className="text-[10px] uppercase text-slate-500 mr-1">
                    {lang === 'pt-BR' ? 'Forma:' : 'Form:'}
                  </span>
                  {oppClub.recentForm.slice(-5).map((r, i) => (
                    <span
                      key={i}
                      className={`w-4 h-4 rounded text-[10px] font-bold flex items-center justify-center ${
                        r === 'W'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : r === 'D'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {r}
                    </span>
                  ))}
                </div>
              )}
              <button
                onClick={() => onMessageManager(oppClub.id)}
                className="mt-2 w-full py-1.5 px-3 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-emerald-300 flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                {t(lang, 'message_manager')} {oppClub.manager}
              </button>
              <div className="grid grid-cols-3 gap-2 text-center mt-3">
                <div className="bg-slate-900 rounded-lg py-1.5">
                  <div className="text-[10px] text-slate-400">ATK</div>
                  <div className="font-mono font-bold text-sm text-slate-200">{oppRatings.attack}</div>
                </div>
                <div className="bg-slate-900 rounded-lg py-1.5">
                  <div className="text-[10px] text-slate-400">MID</div>
                  <div className="font-mono font-bold text-sm text-slate-200">{oppRatings.midfield}</div>
                </div>
                <div className="bg-slate-900 rounded-lg py-1.5">
                  <div className="text-[10px] text-slate-400">DEF</div>
                  <div className="font-mono font-bold text-sm text-slate-200">{oppRatings.defense}</div>
                </div>
              </div>
              {oppRatings.activeModifierLabels.length > 0 && (
                <div className="mt-3 space-y-1">
                  {oppRatings.activeModifierLabels.map((lbl, i) => (
                    <div
                      key={i}
                      className="text-[11px] px-2 py-1 rounded bg-rose-500/10 border border-rose-500/25 text-rose-300 flex items-center gap-1.5"
                    >
                      <Zap className="w-3 h-3 shrink-0" />
                      <span>{lbl}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Upcoming Schedule (League + Continental) */}
          {(() => {
            const upcomingLeague = state.fixtures
              .filter(
                (f) =>
                  !f.played &&
                  !f.id.startsWith('cont_live_') &&
                  f.week >= state.week &&
                  (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
              )
              .map((f) => ({
                id: f.id,
                week: f.week,
                comp: state.leagues[state.userLeagueId]?.shortName ?? 'LGA',
                isCont: false,
                isHome: f.homeClubId === state.userClubId,
                oppId: f.homeClubId === state.userClubId ? f.awayClubId : f.homeClubId,
              }));

            const upcomingCont = state.continental
              ? Object.values(state.continental).flatMap((c) =>
                  c.matches
                    .filter(
                      (m) =>
                        !m.played &&
                        m.scheduledWeek >= state.week &&
                        (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId)
                    )
                    .map((m) => ({
                      id: m.id,
                      week: m.scheduledWeek,
                      comp: c.shortName,
                      isCont: true,
                      isHome: m.homeClubId === state.userClubId,
                      oppId: m.homeClubId === state.userClubId ? m.awayClubId : m.homeClubId,
                    }))
                )
              : [];

            const allUpcoming = [...upcomingCont, ...upcomingLeague].sort(
              (a, b) =>
                a.week - b.week ||
                (a.isCont === b.isCont ? a.id.localeCompare(b.id) : a.isCont ? -1 : 1)
            );

            return (
              <div className="mt-4 pt-3 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setShowSchedule((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-emerald-300 transition cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                    {lang === 'pt-BR'
                      ? `Próximos Jogos (${allUpcoming.length} partidas restantes)`
                      : `Upcoming Schedule (${allUpcoming.length} matches remaining)`}
                  </span>
                  {showSchedule ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {showSchedule && (
                  <div className="mt-3 max-h-60 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pr-1">
                    {allUpcoming.map((item) => {
                      const opp = state.clubs[item.oppId];
                      if (!opp) return null;
                      const oppPos = getClubRank(state.clubs, opp.id);
                      return (
                        <div
                          key={item.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                            item.isCont
                              ? 'bg-amber-500/10 border-amber-500/30'
                              : 'bg-slate-950/70 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[10px] text-slate-400 shrink-0">
                              {lang === 'pt-BR' ? `R${item.week}` : `W${item.week}`}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 shrink-0">
                              {formatMatchweekDate(state.season, item.week, lang, state.maxWeeks)}
                            </span>
                            <span
                              className={`text-[9px] font-black px-1.5 py-0.5 rounded shrink-0 ${
                                item.isCont
                                  ? 'bg-amber-400/20 text-amber-300'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {item.comp}
                            </span>
                            <ClubBadge club={opp} size="xs" />
                            <button
                              type="button"
                              onClick={() => openClubProfile(opp)}
                              className="truncate font-medium text-slate-200 hover:text-sky-300 hover:underline cursor-pointer text-left"
                            >
                              {opp.name}
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-mono text-slate-400">
                              {formatPos(oppPos)}
                            </span>
                            <span
                              className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                item.isHome
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-sky-500/15 text-sky-300'
                              }`}
                            >
                              {item.isHome
                                ? lang === 'pt-BR'
                                  ? 'CASA'
                                  : 'H'
                                : lang === 'pt-BR'
                                ? 'FORA'
                                : 'A'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      ) : (
        <div className="rounded-2xl bg-gradient-to-br from-emerald-950/40 via-slate-900 to-slate-950 border border-emerald-500/40 p-7 text-center space-y-4">
          <h2 className="text-2xl font-black text-emerald-400">
            Season {state.season} Complete!
          </h2>
          <p className="text-slate-200 text-sm">
            {userClub.name} finished <strong>#{getClubRank(state.clubs, userClub.id)}</strong> in{' '}
            <strong>{state.leagues[state.userLeagueId]?.name}</strong> with{' '}
            <strong>{userClub.points} points</strong>.
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Ready to trigger promotion &amp; relegation across all 18 divisions, award prize money, develop youngsters, and launch the next season?
          </p>
          <button
            onClick={onAdvanceSeason}
            className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center gap-2 transition shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Run Promotion/Relegation &amp; Start Next Season
          </button>
        </div>
      )}

      {/* Freeform Pax Historia Command Desk */}
      {!seasonOver && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-bold text-base flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  {t(lang, 'command_desk_title')}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(lang, 'command_desk_sub')}
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs font-mono text-emerald-400">
                  {state.actionsRemainingThisWeek}/{state.maxActionsPerWeek} {t(lang, 'directives_left')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {aiSettings.provider === 'demo' || !aiSettings.apiKey
                    ? 'Demo Mode (Add Gemini key in Settings)'
                    : `${aiSettings.provider.toUpperCase()} • ${aiSettings.model}`}
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words">{errorMsg}</span>
                </div>
                {failedDirectives && failedDirectives.length > 0 && (
                  <button
                    onClick={() => handleExecute(failedDirectives)}
                    disabled={isAdjudicating}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${isAdjudicating ? 'animate-spin' : ''}`} />
                    Retry
                  </button>
                )}
              </div>
            )}

            {/* Queued directives */}
            {queue.length > 0 && (
              <div className="space-y-2">
                {queue.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                  >
                    <div className="flex items-start gap-2">
                      <span className="text-xs font-mono text-emerald-400 mt-0.5">#{idx + 1}</span>
                      <span className="text-slate-200">{item}</span>
                    </div>
                    <button
                      onClick={() => setQueue(queue.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Input */}
            <div className="space-y-2">
              <textarea
                rows={3}
                value={draft}
                disabled={isAdjudicating || state.actionsRemainingThisWeek === 0}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    handleExecute();
                  }
                }}
                placeholder={
                  state.actionsRemainingThisWeek === 0
                    ? 'All weekly directives used — kick off Matchweek ' + state.week + ' above!'
                    : 'e.g. "Hold a press conference questioning Pep Guardiola\'s nerve, and submit a £35M bid to Brighton for Carlos Baleba..."'
                }
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-50 resize-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  onClick={addDirective}
                  disabled={
                    !draft.trim() ||
                    isAdjudicating ||
                    queue.length >= state.actionsRemainingThisWeek
                  }
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t(lang, 'queue_another')}
                </button>

                <button
                  onClick={() => handleExecute()}
                  disabled={
                    isAdjudicating ||
                    state.actionsRemainingThisWeek === 0 ||
                    (queue.length === 0 && !draft.trim())
                  }
                  className="px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-semibold text-sm flex items-center gap-2 transition cursor-pointer"
                >
                  {isAdjudicating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t(lang, 'ai_adjudicating')}
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      {t(lang, 'execute_directives')}
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Inspiration chips */}
            {state.actionsRemainingThisWeek > 0 && (
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1.5">
                  {t(lang, 'quick_ideas')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {promptIdeas.map((idea, idx) => (
                    <div key={idx} className="relative group">
                      <button
                        title={idea}
                        onClick={() => setDraft(idea)}
                        className="text-left text-xs px-2.5 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 text-slate-300 transition cursor-pointer"
                      >
                        {idea.slice(0, 56)}…
                      </button>
                      <div className="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-0 mb-2 z-40 w-80 max-w-[85vw] p-3 rounded-xl bg-slate-900 border border-emerald-500/40 shadow-2xl text-xs text-slate-100 leading-relaxed">
                        {idea}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Active Storylines Sidebar */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col gap-3">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              {lang === 'pt-BR' ? 'Histórias Ativas' : 'Active Storylines'}
            </h3>
            {(() => {
              const visibleStories = state.storylines.filter(
                (s) => Boolean(s.title?.trim() || s.summary?.trim())
              );
              if (visibleStories.length === 0) {
                return (
                  <p className="text-xs text-slate-500">
                    {lang === 'pt-BR'
                      ? 'Nenhuma história ou crise ativa no momento.'
                      : 'No active drama or plotlines yet.'}
                  </p>
                );
              }
              return (
                <div className="space-y-2.5">
                  {visibleStories.map((s) => {
                    const sevLabel =
                      lang === 'pt-BR'
                        ? s.severity === 'high'
                          ? 'ALTA'
                          : s.severity === 'medium'
                          ? 'MÉDIA'
                          : 'BAIXA'
                        : s.severity;
                    return (
                      <div
                        key={s.id}
                        className="p-3 rounded-xl bg-slate-950/80 border border-slate-800"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-xs text-slate-100">{s.title}</span>
                          <span
                            className={`text-[10px] uppercase px-1.5 py-0.5 rounded font-bold shrink-0 ${
                              s.severity === 'high'
                                ? 'bg-rose-500/20 text-rose-400'
                                : s.severity === 'medium'
                                ? 'bg-amber-500/20 text-amber-400'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {sevLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">{s.summary}</p>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Latest AI Outcome Feed */}
      {latestAction && (
        <div className="bg-slate-900/80 border border-indigo-500/30 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-xs font-mono bg-indigo-500/20 text-indigo-300">
                {lang === 'pt-BR'
                  ? `RELATÓRIO RODADA ${latestAction.week}`
                  : `WEEK ${latestAction.week} REPORT`}
              </span>
              <span className="text-xs text-slate-400">
                {lang === 'pt-BR' ? 'Diretrizes:' : 'Directives:'}{' '}
                {latestAction.directives.join(' • ')}
              </span>
            </div>
            {latestAction.tokensUsed && latestAction.tokensUsed.input > 0 && (
              <span className="text-[11px] font-mono text-slate-500">
                {latestAction.tokensUsed.input} in / {latestAction.tokensUsed.output} out tokens
              </span>
            )}
          </div>

          <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
            {latestAction.narrative}
          </div>

          {latestAction.effectsSummary.length > 0 && (
            <div className="pt-3 border-t border-slate-800">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 mb-2">
                Mechanical Impact Applied
              </div>
              <div className="flex flex-wrap gap-2">
                {latestAction.effectsSummary.map((eff, i) => (
                  <span
                    key={i}
                    className={`text-xs px-2.5 py-1 rounded-lg border font-medium ${effectBadgeClass(
                      eff
                    )}`}
                  >
                    {eff}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
