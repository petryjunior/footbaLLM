import React, { createContext, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { Club, GameState, Language, Player, StaffMember, StaffRole, YouthProspect } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { getManagerPersonality, getPlayerPersonality } from '../data/personalities';
import { getClubRank } from '../engine/simulation';
import { translateArchetype } from '../i18n';
import {
  Award,
  Briefcase,
  Calendar,
  Flag,
  Heart,
  MessageSquare,
  Shield,
  TrendingUp,
  User,
  X,
} from 'lucide-react';

export type InspectedPerson =
  | { kind: 'player'; player: Player; club?: Club }
  | { kind: 'manager'; name: string; club?: Club }
  | { kind: 'staff'; staff: StaffMember };

interface PersonProfileContextValue {
  openPlayerProfile: (player: Player, club?: Club) => void;
  openYouthProfile: (prospect: YouthProspect, club?: Club) => void;
  openManagerProfile: (name: string, club?: Club) => void;
  openStaffProfile: (staff: StaffMember) => void;
  openPlayerByName: (name: string) => void;
}

// Persist Context singleton across Vite HMR reloads so usePersonProfile() never detaches from Provider!
const GLOBAL_CTX_KEY = '__paxFootballPersonProfileCtx';
const PersonProfileContext: React.Context<PersonProfileContextValue> =
  ((globalThis as Record<string, unknown>)[GLOBAL_CTX_KEY] as React.Context<PersonProfileContextValue>) ||
  (((globalThis as Record<string, unknown>)[GLOBAL_CTX_KEY] = createContext<PersonProfileContextValue>({
    openPlayerProfile: () => {},
    openYouthProfile: () => {},
    openManagerProfile: () => {},
    openStaffProfile: () => {},
    openPlayerByName: () => {},
  })) as React.Context<PersonProfileContextValue>);

export const usePersonProfile = () => useContext(PersonProfileContext);

interface PersonProfileProviderProps {
  state: GameState;
  language: Language;
  onTalkToPlayer: (playerId: string) => void;
  onNegotiateAgent: (clubId: string, playerId: string) => void;
  onMessageManager: (clubId: string) => void;
  onOpenThread?: (threadId: string) => void;
  onOfferStaffRole?: (
    playerId: string,
    role: StaffRole
  ) => { accepted: boolean; message: string };
  children: React.ReactNode;
}

export const PersonProfileProvider: React.FC<PersonProfileProviderProps> = ({
  state,
  language,
  onTalkToPlayer,
  onNegotiateAgent,
  onMessageManager,
  onOpenThread,
  onOfferStaffRole,
  children,
}) => {
  const [inspected, setInspected] = useState<InspectedPerson | null>(null);
  const [staffOfferMsg, setStaffOfferMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isPt = language === 'pt-BR';

  const openPlayerProfile = (player: Player, club?: Club) => {
    setInspected({ kind: 'player', player, club });
  };

  const openYouthProfile = (prospect: YouthProspect, club?: Club) => {
    const asPlayer: Player = {
      id: prospect.id,
      name: prospect.name,
      position: prospect.position,
      age: prospect.age,
      rating: prospect.rating,
      morale: 85,
      fitness: 95,
      form: 0.5,
      valueM: Number(Math.max(0.4, (prospect.rating - 55) * 0.4 + (prospect.potential - 75) * 0.3).toFixed(1)),
      wageK: prospect.wageDemandK,
      contractYears: 0,
      nationality: prospect.nationality,
      goals: 0,
      assists: 0,
      appearances: 0,
      ratingSum: 0,
      injuredWeeks: 0,
      suspendedWeeks: 0,
      isStarter: false,
      traits: [`U19 Academy (Pot ${prospect.potential})`, ...prospect.traits],
    };
    setInspected({ kind: 'player', player: asPlayer, club });
  };

  const openManagerProfile = (name: string, club?: Club) => {
    const resolvedClub =
      club ??
      Object.values(state.clubs).find((c) => c.manager.toLowerCase() === name.toLowerCase());
    setInspected({ kind: 'manager', name, club: resolvedClub });
  };

  const openStaffProfile = (staff: StaffMember) => {
    setInspected({ kind: 'staff', staff });
  };

  const openPlayerByName = (name: string) => {
    const needle = name.trim().toLowerCase();
    for (const c of Object.values(state.clubs)) {
      const found = c.players.find((p) => p.name.toLowerCase() === needle);
      if (found) {
        setInspected({ kind: 'player', player: found, club: c });
        return;
      }
    }
    const fa = (state.freeAgents ?? []).find((p) => p.name.toLowerCase() === needle);
    if (fa) {
      setInspected({ kind: 'player', player: fa });
    }
  };

  const close = () => setInspected(null);

  return (
    <PersonProfileContext.Provider
      value={{ openPlayerProfile, openYouthProfile, openManagerProfile, openStaffProfile, openPlayerByName }}
    >
      {children}

      {inspected &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={close}
          >
          <div
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* PLAYER PROFILE */}
            {inspected.kind === 'player' && (() => {
              const { player, club } = inspected;
              const isOwn = club?.id === state.userClubId;
              const pers = getPlayerPersonality(player);
              const avgRating =
                (player.appearances ?? 0) > 0
                  ? ((player.ratingSum ?? 0) / (player.appearances ?? 1)).toFixed(2)
                  : '—';
              const annualM = Number((((player.wageK ?? 0) * 52) / 1000).toFixed(2));
              const league = club ? state.leagues[club.leagueId] : undefined;

              return (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      {club ? (
                        <ClubBadge club={club} size="md" />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-400">
                          <User className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-black text-lg text-white">{player.name}</h3>
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-xs font-mono font-bold text-slate-200">
                            {player.position}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-xs font-mono font-black text-emerald-300">
                            {player.rating} OVR
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {club ? `${club.name} (${league?.shortName ?? ''})` : isPt ? 'Agente Livre' : 'Free Agent'}
                          {player.nationality ? ` • ${player.nationality}` : ''} • {player.age}{' '}
                          {isPt ? 'anos' : 'yrs'}
                        </p>
                      </div>
                    </div>
                    <button onClick={close} className="text-slate-400 hover:text-white cursor-pointer">
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Status Pills */}
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="px-2.5 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 font-semibold">
                      {translateArchetype(pers.archetype, language)}
                    </span>
                    {pers.traits.map((tr) => (
                      <span
                        key={tr}
                        className="px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300"
                      >
                        {tr}
                      </span>
                    ))}
                    {player.injuredWeeks > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold">
                        INJ {player.injuredWeeks}w
                      </span>
                    )}
                    {player.suspendedWeeks > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold">
                        SUSP {player.suspendedWeeks}w
                      </span>
                    )}
                    {player.listedForSale && (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold">
                        {isPt ? `À venda (£${player.askingPriceM ?? player.valueM}M)` : `Transfer Listed (£${player.askingPriceM ?? player.valueM}M)`}
                      </span>
                    )}
                  </div>

                  {/* Contract & Market Value */}
                  <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                      <div className="text-[10px] uppercase text-slate-500">
                        {isPt ? 'Valor de Mercado' : 'Market Value'}
                      </div>
                      <div className="font-mono font-bold text-sm text-emerald-400 mt-0.5">
                        £{player.valueM}M
                      </div>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                      <div className="text-[10px] uppercase text-slate-500">
                        {isPt ? 'Salário' : 'Weekly Wage'}
                      </div>
                      <div className="font-mono font-bold text-sm text-slate-100 mt-0.5">
                        £{player.wageK}k/w
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">£{annualM}M/{isPt ? 'ano' : 'yr'}</div>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                      <div className="text-[10px] uppercase text-slate-500">
                        {isPt ? 'Contrato' : 'Contract'}
                      </div>
                      <div
                        className={`font-mono font-bold text-sm mt-0.5 ${
                          (player.contractYears ?? 0) <= 1 ? 'text-rose-400' : 'text-sky-300'
                        }`}
                      >
                        {club ? `${player.contractYears ?? 2} ${isPt ? 'anos' : 'yrs'}` : isPt ? 'Livre' : 'Free'}
                      </div>
                    </div>
                  </div>

                  {/* Condition Bars */}
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Heart className="w-3 h-3 text-rose-400" />
                          {isPt ? 'Moral' : 'Morale'}
                        </span>
                        <span className="font-mono text-slate-200">{player.morale}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: `${player.morale}%` }} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">{isPt ? 'Físico' : 'Fitness'}</span>
                        <span className="font-mono text-slate-200">{player.fitness}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                        <div className="h-full bg-sky-500" style={{ width: `${player.fitness}%` }} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400 flex items-center gap-1">
                          <TrendingUp className="w-3 h-3 text-amber-400" />
                          {isPt ? 'Fase' : 'Form'}
                        </span>
                        <span className="font-mono text-slate-200">
                          {player.form >= 0 ? `+${player.form.toFixed(1)}` : player.form.toFixed(1)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${Math.max(5, Math.min(100, ((player.form + 5) / 10) * 100))}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Season Stats */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-2">
                      {isPt ? `Estatísticas na Temporada (${state.season})` : `Season Stats (${state.season})`}
                    </div>
                    <div className="grid grid-cols-6 gap-2 text-center font-mono text-xs">
                      <div>
                        <div className="text-[10px] text-slate-500">{isPt ? 'Jogos' : 'Apps'}</div>
                        <div className="font-bold text-slate-200">{player.appearances ?? 0}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">{isPt ? 'Gols' : 'Goals'}</div>
                        <div className="font-bold text-emerald-400">{player.goals}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">{isPt ? 'Assist.' : 'Ast'}</div>
                        <div className="font-bold text-sky-400">{player.assists}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">YC</div>
                        <div className="font-bold text-amber-300">{player.yellowCards ?? 0}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">RC</div>
                        <div className="font-bold text-rose-400">{player.redCards ?? 0}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">{isPt ? 'Nota' : 'Avg'}</div>
                        <div className="font-bold text-indigo-300">{avgRating}</div>
                      </div>
                    </div>
                  </div>

                  {/* Retirement Notice & Coaching Staff Offer */}
                  {player.retiringAtSeasonEnd && (
                    <div className="p-3.5 rounded-xl bg-purple-500/15 border border-purple-500/40 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-purple-200">
                          {isPt
                            ? `Aposentadoria anunciada ao fim da temporada ${state.season}`
                            : `Retiring at the end of the ${state.season} season`}
                        </span>
                        {player.promisedStaffRole && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                            {isPt ? 'Cargo Técnico Aceito' : 'Staff Role Agreed'}
                          </span>
                        )}
                      </div>
                      {isOwn && onOfferStaffRole && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] text-slate-300">
                            {isPt
                              ? 'Oferecer cargo na comissão técnica para a próxima temporada:'
                              : 'Offer a coaching staff role for next season:'}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(
                              [
                                ['assistant', isPt ? 'Auxiliar' : 'Assistant'],
                                ['scout', isPt ? 'Olheiro' : 'Scout'],
                                ['physio', isPt ? 'Fisioterapeuta' : 'Physio'],
                                ['psychologist', isPt ? 'Psicólogo' : 'Psychologist'],
                                ['youth_coach', isPt ? 'Téc. Base' : 'Youth Coach'],
                              ] as [StaffRole, string][]
                            ).map(([roleKey, roleName]) => (
                              <button
                                key={roleKey}
                                onClick={() => {
                                  const res = onOfferStaffRole(player.id, roleKey);
                                  setStaffOfferMsg({ ok: res.accepted, text: res.message });
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                  player.promisedStaffRole === roleKey
                                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                                    : 'bg-slate-900 hover:bg-purple-500/25 border-purple-500/40 text-purple-200'
                                }`}
                              >
                                {roleName}
                              </button>
                            ))}
                          </div>
                          {staffOfferMsg && (
                            <div
                              className={`text-[11px] ${
                                staffOfferMsg.ok ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {staffOfferMsg.text}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {isOwn && (
                      <button
                        onClick={() => {
                          close();
                          onTalkToPlayer(player.id);
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {isPt ? 'Conversar com Jogador' : 'Talk to Player'}
                      </button>
                    )}
                    {!isOwn && club && (
                      <>
                        <button
                          onClick={() => {
                            close();
                            onNegotiateAgent(club.id, player.id);
                          }}
                          className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          {isPt ? 'Falar com Agente' : 'Talk to Agent'}
                        </button>
                        <button
                          onClick={() => {
                            close();
                            onMessageManager(club.id);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs cursor-pointer"
                        >
                          {isPt ? 'Falar com Técnico' : 'Message Manager'}
                        </button>
                      </>
                    )}
                    <button
                      onClick={close}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      {isPt ? 'Fechar' : 'Close'}
                    </button>
                  </div>
                </>
              );
            })()}

            {/* MANAGER PROFILE */}
            {inspected.kind === 'manager' && (() => {
              const { name, club } = inspected;
              const isHuman = name.toLowerCase() === state.managerName.toLowerCase();
              const pers = club?.managerPersonality ?? getManagerPersonality(name);
              const league = club ? state.leagues[club.leagueId] : undefined;
              const rank = club ? getClubRank(state.clubs, club.id) : null;
              const thread = club ? state.threads?.[`mgr_${club.id}`] : undefined;

              return (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      {club ? (
                        <ClubBadge club={club} size="md" />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-amber-400">
                          <Briefcase className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-black text-lg text-white">{name}</h3>
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-[10px] font-bold uppercase text-amber-300">
                            {isPt ? 'Técnico' : 'Manager'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {club
                            ? `${club.name} • ${league?.name ?? ''}`
                            : isPt
                            ? 'Livre no Mercado'
                            : 'Available Free Agent'}
                        </p>
                      </div>
                    </div>
                    <button onClick={close} className="text-slate-400 hover:text-white cursor-pointer">
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {!isHuman && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span className="px-2.5 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 font-semibold">
                          {translateArchetype(pers.archetype, language)}
                        </span>
                        {pers.traits.map((tr) => (
                          <span
                            key={tr}
                            className="px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300"
                          >
                            {tr}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {club && (
                    <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                        <div className="text-[10px] uppercase text-slate-500">
                          {isPt ? 'Posição' : 'League Rank'}
                        </div>
                        <div className="font-mono font-bold text-base text-emerald-400">#{rank}</div>
                      </div>
                      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                        <div className="text-[10px] uppercase text-slate-500">
                          {isPt ? 'Campanha' : 'Record'}
                        </div>
                        <div className="font-mono font-bold text-sm text-slate-100 mt-0.5">
                          {club.won}V-{club.drawn}E-{club.lost}D
                        </div>
                      </div>
                      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                        <div className="text-[10px] uppercase text-slate-500">
                          {isPt ? 'Esquema' : 'Tactics'}
                        </div>
                        <div className="font-mono font-bold text-sm text-sky-300 mt-0.5">
                          {club.tactics.formation}
                        </div>
                      </div>
                    </div>
                  )}

                  {thread && (
                    <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-sky-400" />
                          {isPt ? 'Relação com Você' : 'Relationship with You'}
                        </span>
                        <span
                          className={`font-mono font-bold ${
                            thread.relationship >= 20
                              ? 'text-emerald-400'
                              : thread.relationship <= -20
                              ? 'text-rose-400'
                              : 'text-slate-200'
                          }`}
                        >
                          {thread.relationship > 0 ? `+${thread.relationship}` : thread.relationship} ({thread.mood})
                        </span>
                      </div>
                      {thread.memories && thread.memories.length > 0 && (
                        <div className="text-[11px] text-slate-400 pt-1">
                          {isPt ? 'Último histórico' : 'Recent history'}: {thread.memories[thread.memories.length - 1]}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    {club && club.id !== state.userClubId && (
                      <button
                        onClick={() => {
                          close();
                          onMessageManager(club.id);
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {isPt ? 'Enviar Mensagem' : 'Message Manager'}
                      </button>
                    )}
                    <button
                      onClick={close}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      {isPt ? 'Fechar' : 'Close'}
                    </button>
                  </div>
                </>
              );
            })()}

            {/* STAFF PROFILE */}
            {inspected.kind === 'staff' && (() => {
              const { staff } = inspected;
              const annualM = Number(((staff.wageK * 52) / 1000).toFixed(2));
              const chatThreadId =
                staff.role === 'scout'
                  ? 'scout_chief'
                  : staff.role === 'psychologist'
                  ? 'psych_chief'
                  : null;

              return (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
                        <Award className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-black text-lg text-white">{staff.name}</h3>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-xs font-mono font-bold text-emerald-300">
                            {staff.rating} OVR
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <Flag className="w-3 h-3" />
                          {staff.nationality} • {isPt ? staff.specialtyPt : staff.specialty}
                        </p>
                      </div>
                    </div>
                    <button onClick={close} className="text-slate-400 hover:text-white cursor-pointer">
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-center text-xs">
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                      <div className="text-[10px] uppercase text-slate-500">
                        {isPt ? 'Salário Semanal' : 'Weekly Wage'}
                      </div>
                      <div className="font-mono font-bold text-sm text-slate-100 mt-0.5">
                        £{staff.wageK}k/w
                      </div>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                      <div className="text-[10px] uppercase text-slate-500 flex items-center justify-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {isPt ? 'Custo Anual' : 'Annual Cost'}
                      </div>
                      <div className="font-mono font-bold text-sm text-slate-100 mt-0.5">£{annualM}M</div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    {chatThreadId && onOpenThread && (
                      <button
                        onClick={() => {
                          close();
                          onOpenThread(chatThreadId);
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {isPt ? 'Abrir Conversa' : 'Open Chat'}
                      </button>
                    )}
                    <button
                      onClick={close}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      {isPt ? 'Fechar' : 'Close'}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
          </div>,
          document.body
        )}
    </PersonProfileContext.Provider>
  );
};
