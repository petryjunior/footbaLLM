import React, { createContext, useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Club, GameState, Language, Player, StaffMember, StaffRole, YouthProspect } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { getManagerPersonality, getPlayerPersonality } from '../data/personalities';
import { getClubMetadata } from '../data/clubMetadata';
import { computeClubRatings, getClubRank } from '../engine/simulation';
import { formatMatchweekDate } from '../utils/dates';
import { translateArchetype } from '../i18n';
import {
  Award,
  Briefcase,
  Building2,
  Calendar,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  Shield,
  TrendingUp,
  Trophy,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';

export type InspectedPerson =
  | { kind: 'player'; player: Player; club?: Club }
  | { kind: 'manager'; name: string; club?: Club }
  | { kind: 'staff'; staff: StaffMember }
  | { kind: 'club'; club: Club };

interface EntityLookupEntry {
  kind: 'player' | 'manager';
  player?: Player;
  club?: Club;
  managerName?: string;
}

interface ClubMatcher {
  regex: RegExp | null;
  byExactName: Map<string, Club>;
}

interface PersonProfileContextValue {
  openPlayerProfile: (player: Player, club?: Club) => void;
  openYouthProfile: (prospect: YouthProspect, club?: Club) => void;
  openManagerProfile: (name: string, club?: Club) => void;
  openStaffProfile: (staff: StaffMember) => void;
  openPlayerByName: (name: string) => void;
  openClubProfile: (club: Club) => void;
  openClubById: (clubId: string) => void;
  openClubByName: (name: string) => void;
  lookupEntity?: (normalizedFullName: string) => EntityLookupEntry | undefined;
  clubMatcher?: ClubMatcher;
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
    openClubProfile: () => {},
    openClubById: () => {},
    openClubByName: () => {},
  })) as React.Context<PersonProfileContextValue>);

export const usePersonProfile = () => useContext(PersonProfileContext);

const normalizeEntityName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Renders prose (chat messages, bid notes, inbox text) with every mentioned
 * player, manager, or club name automatically turned into a clickable profile link.
 */
export const LinkedEntityText: React.FC<{ text: string }> = ({ text }) => {
  const { lookupEntity, clubMatcher, openPlayerProfile, openManagerProfile, openClubProfile } =
    usePersonProfile();
  if ((!lookupEntity && !clubMatcher?.regex) || !text) return <>{text}</>;

  const linkClubsInSegment = (segment: string, segKey: string): React.ReactNode => {
    if (!clubMatcher?.regex || !segment) return segment;
    const re = new RegExp(clubMatcher.regex.source, 'gu');
    const out: React.ReactNode[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    let idx = 0;
    while ((m = re.exec(segment)) !== null) {
      const matched = m[0];
      const club = clubMatcher.byExactName.get(matched);
      if (club) {
        if (m.index > last) out.push(segment.slice(last, m.index));
        out.push(
          <button
            key={`club_${segKey}_${idx++}_${m.index}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openClubProfile(club);
            }}
            className="inline font-semibold text-sky-300 hover:text-sky-200 underline decoration-sky-400/50 underline-offset-2 cursor-pointer"
          >
            {matched}
          </button>
        );
        last = m.index + matched.length;
      }
    }
    if (last === 0) return segment;
    if (last < segment.length) out.push(segment.slice(last));
    return <React.Fragment key={segKey}>{out}</React.Fragment>;
  };

  if (!lookupEntity) return <>{linkClubsInSegment(text, 'root')}</>;

  // Match 2-to-3 word capitalized name candidates with full Unicode letter support (handles Koné, Mbappé, João, etc.)
  const nameRe =
    /(?<![\p{L}\p{N}])\p{Lu}[\p{L}'-]+(?:\s+(?:(?:de|da|do|dos|das|van|von|el|al|di|la|le)\s+)?\p{Lu}[\p{L}'-]+){1,2}(?![\p{L}\p{N}])/gu;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = nameRe.exec(text)) !== null) {
    const full = match[0];
    const start = match.index;
    const hit = lookupEntity(normalizeEntityName(full));
    if (hit) {
      if (start > lastIndex) {
        nodes.push(linkClubsInSegment(text.slice(lastIndex, start), `seg_${keyIdx}`));
      }
      nodes.push(
        <button
          key={`ent_${keyIdx++}_${start}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (hit.kind === 'player' && hit.player) {
              openPlayerProfile(hit.player, hit.club);
            } else if (hit.kind === 'manager' && hit.managerName) {
              openManagerProfile(hit.managerName, hit.club);
            }
          }}
          className="inline font-semibold text-emerald-300 hover:text-emerald-200 underline decoration-emerald-400/50 underline-offset-2 cursor-pointer"
        >
          {full}
        </button>
      );
      lastIndex = start + full.length;
    }
  }

  if (lastIndex === 0) return <>{linkClubsInSegment(text, 'all')}</>;
  if (lastIndex < text.length) nodes.push(linkClubsInSegment(text.slice(lastIndex), 'tail'));
  return <>{nodes}</>;
};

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
  const [clubTab, setClubTab] = useState<'first_team' | 'youth'>('first_team');
  const isPt = language === 'pt-BR';

  const openPlayerProfile = (player: Player, club?: Club) => {
    setInspected({ kind: 'player', player, club });
  };

  const openClubProfile = (club: Club) => {
    setClubTab('first_team');
    setInspected({ kind: 'club', club });
  };

  const openClubById = (clubId: string) => {
    const found = state.clubs[clubId];
    if (found) openClubProfile(found);
  };

  const openClubByName = (name: string) => {
    if (!name) return;
    const needle = normalizeEntityName(name);
    const found = Object.values(state.clubs).find(
      (c) => normalizeEntityName(c.name) === needle || normalizeEntityName(c.shortName) === needle
    );
    if (found) openClubProfile(found);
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
    const needle = normalizeEntityName(name);
    for (const c of Object.values(state.clubs)) {
      const found = c.players.find((p) => normalizeEntityName(p.name) === needle);
      if (found) {
        setInspected({ kind: 'player', player: found, club: c });
        return;
      }
    }
    const fa = (state.freeAgents ?? []).find((p) => normalizeEntityName(p.name) === needle);
    if (fa) {
      setInspected({ kind: 'player', player: fa });
    }
  };

  const entityMap = useMemo(() => {
    const map = new Map<string, EntityLookupEntry>();
    for (const c of Object.values(state.clubs)) {
      if (c.manager) {
        const mKey = normalizeEntityName(c.manager);
        if (mKey.includes(' ')) {
          map.set(mKey, { kind: 'manager', managerName: c.manager, club: c });
        }
      }
      for (const p of c.players) {
        const pKey = normalizeEntityName(p.name);
        if (pKey.includes(' ')) {
          map.set(pKey, { kind: 'player', player: p, club: c });
        }
      }
    }
    for (const fa of state.freeAgents ?? []) {
      const fKey = normalizeEntityName(fa.name);
      if (fKey.includes(' ') && !map.has(fKey)) {
        map.set(fKey, { kind: 'player', player: fa });
      }
    }
    return map;
  }, [state.clubs, state.freeAgents]);

  const clubMatcher = useMemo<ClubMatcher>(() => {
    const byExactName = new Map<string, Club>();
    const names: string[] = [];
    for (const c of Object.values(state.clubs)) {
      if (c.name && c.name.length >= 3) {
        byExactName.set(c.name, c);
        names.push(c.name);
      }
    }
    names.sort((a, b) => b.length - a.length);
    const regex =
      names.length > 0
        ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(escapeRegex).join('|')})(?![\\p{L}\\p{N}])`, 'gu')
        : null;
    return { regex, byExactName };
  }, [state.clubs]);

  const lookupEntity = (normalizedFullName: string) => entityMap.get(normalizedFullName);

  const close = () => setInspected(null);

  return (
    <PersonProfileContext.Provider
      value={{
        openPlayerProfile,
        openYouthProfile,
        openManagerProfile,
        openStaffProfile,
        openPlayerByName,
        openClubProfile,
        openClubById,
        openClubByName,
        lookupEntity,
        clubMatcher,
      }}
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
            className={`bg-slate-900 border border-slate-700 rounded-2xl w-full shadow-2xl max-h-[90vh] overflow-y-auto ${
              inspected.kind === 'club' ? 'max-w-4xl flex flex-col overflow-hidden p-0' : 'max-w-lg p-6 space-y-5'
            }`}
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
                          {club ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openClubProfile(club)}
                                className="font-semibold text-sky-300 hover:text-sky-200 hover:underline cursor-pointer"
                              >
                                {club.name}
                              </button>
                              {league?.shortName ? ` (${league.shortName})` : ''}
                            </>
                          ) : isPt ? (
                            'Agente Livre'
                          ) : (
                            'Free Agent'
                          )}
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

                  {/* Career History (Seasons & Clubs) + Transfer History */}
                  {(() => {
                    const pNorm = normalizeEntityName(player.name);
                    const pastSeasons = player.careerHistory ?? [];
                    const currentRow = club
                      ? {
                          season: state.season,
                          clubName: club.name,
                          leagueShortName: league?.shortName,
                          appearances: player.appearances ?? 0,
                          goals: player.goals,
                          assists: player.assists,
                          avgRating:
                            (player.appearances ?? 0) > 0
                              ? Number(((player.ratingSum ?? 0) / (player.appearances ?? 1)).toFixed(2))
                              : undefined,
                          isCurrent: true,
                        }
                      : null;
                    const allRows = [
                      ...(currentRow ? [currentRow] : []),
                      ...[...pastSeasons].reverse().map((r) => ({ ...r, isCurrent: false })),
                    ];
                    const playerTransfers = (state.transferHistory ?? []).filter(
                      (tr) => normalizeEntityName(tr.playerName) === pNorm
                    );

                    return (
                      <div className="space-y-3">
                        {allRows.length > 0 && (
                          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
                            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                              {isPt ? 'Histórico de Carreira' : 'Career History'}
                            </div>
                            <div className="overflow-x-auto max-h-36 overflow-y-auto">
                              <table className="w-full text-[11px]">
                                <thead>
                                  <tr className="text-[9px] uppercase text-slate-500 border-b border-slate-800">
                                    <th className="py-1 text-left">{isPt ? 'Temp.' : 'Season'}</th>
                                    <th className="py-1 text-left">{isPt ? 'Clube' : 'Club'}</th>
                                    <th className="py-1 text-center">{isPt ? 'J' : 'Apps'}</th>
                                    <th className="py-1 text-center">{isPt ? 'G' : 'G'}</th>
                                    <th className="py-1 text-center">{isPt ? 'A' : 'A'}</th>
                                    <th className="py-1 text-right">{isPt ? 'Nota' : 'Avg'}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/60 font-mono">
                                  {allRows.map((row, idx) => (
                                    <tr key={`${row.season}_${idx}`} className={row.isCurrent ? 'text-slate-100' : 'text-slate-400'}>
                                      <td className="py-1 pr-2 whitespace-nowrap">{row.season}</td>
                                      <td className="py-1 pr-2 font-sans truncate max-w-[145px]">
                                        <button
                                          type="button"
                                          onClick={() => openClubByName(row.clubName)}
                                          className="hover:text-sky-300 hover:underline cursor-pointer text-left truncate"
                                        >
                                          {row.clubName}
                                        </button>
                                        {row.leagueShortName ? (
                                          <span className="text-[9px] text-slate-500 ml-1">({row.leagueShortName})</span>
                                        ) : null}
                                      </td>
                                      <td className="py-1 text-center">{row.appearances}</td>
                                      <td className="py-1 text-center text-emerald-400">{row.goals}</td>
                                      <td className="py-1 text-center text-sky-400">{row.assists}</td>
                                      <td className="py-1 text-right text-indigo-300">
                                        {row.avgRating !== undefined ? row.avgRating.toFixed(2) : '—'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {playerTransfers.length > 0 && (
                          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
                            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                              {isPt ? 'Histórico de Transferências' : 'Transfer History'}
                            </div>
                            <div className="space-y-1.5 text-[11px] max-h-32 overflow-y-auto">
                              {playerTransfers.map((tr) => {
                                const dateStr =
                                  tr.date ??
                                  formatMatchweekDate(tr.season ?? state.season, tr.week, language, state.maxWeeks);
                                const fromLabel = tr.fromClubName ?? (tr.type === 'in' ? tr.otherClubName : '—');
                                const toLabel = tr.toClubName ?? (tr.type === 'out' ? tr.otherClubName : '—');
                                return (
                                  <div
                                    key={tr.id}
                                    className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-slate-800/60 last:border-0"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-slate-200 truncate">
                                        <button
                                          type="button"
                                          onClick={() => openClubByName(fromLabel)}
                                          className="hover:text-sky-300 hover:underline cursor-pointer"
                                        >
                                          {fromLabel}
                                        </button>{' '}
                                        <span className="text-slate-500">→</span>{' '}
                                        <button
                                          type="button"
                                          onClick={() => openClubByName(toLabel)}
                                          className="font-bold text-white hover:text-sky-300 hover:underline cursor-pointer"
                                        >
                                          {toLabel}
                                        </button>
                                      </div>
                                      <div className="text-[10px] font-mono text-slate-500">
                                        {dateStr} • {tr.season ?? state.season} ({isPt ? `R${tr.week}` : `W${tr.week}`})
                                      </div>
                                    </div>
                                    <span className="font-mono font-bold text-emerald-400 shrink-0">
                                      {tr.isFreeAgent || tr.feeM <= 0
                                        ? isPt
                                          ? 'LIVRE'
                                          : 'FREE'
                                        : `£${tr.feeM}M`}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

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
                          {club ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openClubProfile(club)}
                                className="font-semibold text-sky-300 hover:text-sky-200 hover:underline cursor-pointer"
                              >
                                {club.name}
                              </button>
                              {league?.name ? ` • ${league.name}` : ''}
                            </>
                          ) : isPt ? (
                            'Livre no Mercado'
                          ) : (
                            'Available Free Agent'
                          )}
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

            {/* CLUB PROFILE & ROSTER MODAL */}
            {inspected.kind === 'club' && (() => {
              const club = state.clubs[inspected.club.id] ?? inspected.club;
              const league = state.leagues[club.leagueId];
              const meta = getClubMetadata(club, league);
              const ratings = computeClubRatings(club, state.modifiers);
              const rank = getClubRank(state.clubs, club.id);
              const isOwnClub = club.id === state.userClubId;
              const posOrder = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
              const roster = [...club.players].sort((a, b) => {
                if (a.isStarter !== b.isStarter) return a.isStarter ? -1 : 1;
                if (posOrder[a.position] !== posOrder[b.position])
                  return posOrder[a.position] - posOrder[b.position];
                return b.rating - a.rating;
              });
              const inGameLeagueWins = (club.trophiesWon ?? []).filter((tr) => tr.type === 'league').length;
              const inGameContWins = (club.trophiesWon ?? []).filter((tr) => tr.type === 'continental').length;
              const totalLeagueTitles = meta.historicalHonours.leagueTitles + inGameLeagueWins;
              const totalContTitles = meta.historicalHonours.continentalTitles + inGameContWins;

              return (
                <>
                  {/* Modal Header */}
                  <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-slate-950/70">
                    <div className="flex items-center gap-3.5">
                      <ClubBadge club={club} size="lg" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-black text-lg text-slate-100">{club.name}</h3>
                          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            #{rank} {league?.shortName ?? ''}
                          </span>
                          <span className="text-xs font-mono text-slate-400">
                            {club.points} pts ({club.won}W-{club.drawn}D-{club.lost}L)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-emerald-400" />
                            {meta.city}, {meta.country}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-amber-400" />
                            {club.stadium} ({(club.stadiumCapacity ?? meta.capacity).toLocaleString()})
                          </span>
                          <span>
                            {isPt ? 'Técnico' : 'Manager'}:{' '}
                            <button
                              type="button"
                              onClick={() => openManagerProfile(club.manager, club)}
                              className="font-bold text-slate-200 hover:text-emerald-300 hover:underline cursor-pointer"
                            >
                              {club.manager}
                            </button>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {!isOwnClub && (
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            onMessageManager(club.id);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          {isPt ? `Falar com ${club.manager}` : `Message ${club.manager}`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={close}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Club Quick Stats Strip */}
                  <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-900/90">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="flex items-center gap-1.5 font-mono">
                        <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-slate-400">{isPt ? 'Orçamento' : 'Budget'}:</span>
                        <strong className="text-emerald-400">£{club.budgetM}M</strong>
                      </span>
                      <span className="font-mono">
                        <span className="text-slate-400">{isPt ? 'Moral' : 'Morale'}:</span>{' '}
                        <strong className="text-slate-100">{club.morale}</strong>
                      </span>
                      <span className="font-mono">
                        <span className="text-slate-400">{isPt ? 'Tática' : 'Tactics'}:</span>{' '}
                        <strong className="text-slate-200">
                          {club.tactics.formation} • {club.tactics.mentality}
                        </strong>
                      </span>
                      {(totalLeagueTitles > 0 || totalContTitles > 0) && (
                        <span className="inline-flex items-center gap-1 font-mono text-amber-300">
                          <Trophy className="w-3.5 h-3.5" />
                          {totalLeagueTitles} {isPt ? 'Ligas' : 'Lge'}
                          {totalContTitles > 0 ? ` • ${totalContTitles} Cont` : ''}
                        </span>
                      )}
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
                      type="button"
                      onClick={() => setClubTab('first_team')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        clubTab === 'first_team'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {isPt ? `Elenco Principal (${roster.length})` : `First Team (${roster.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setClubTab('youth')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        clubTab === 'youth'
                          ? 'bg-purple-500/20 text-purple-200 border-purple-500/40'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {isPt
                        ? `Categorias de Base (${club.youthProspects?.length ?? 0})`
                        : `Youth Academy (${club.youthProspects?.length ?? 0})`}
                    </button>
                  </div>

                  {/* Squad / Youth Table */}
                  <div className="flex-1 overflow-y-auto max-h-[54vh]">
                    {clubTab === 'youth' ? (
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
                          {(club.youthProspects ?? []).map((yp) => (
                            <tr key={yp.id} className="hover:bg-slate-800/40">
                              <td className="px-4 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => openYouthProfile(yp, club)}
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
                            {!isOwnClub && (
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
                                    type="button"
                                    onClick={() => openPlayerProfile(p, club)}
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
                              {!isOwnClub && (
                                <td className="px-4 py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onNegotiateAgent(club.id, p.id);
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
