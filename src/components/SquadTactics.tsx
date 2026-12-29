import React, { useState } from 'react';
import { Club, Formation, Language, MatchModifier, Mentality, Player, Position, Pressing, SavedTacticsPreset, StaffMember, StaffRole, Tactics, YouthProspect } from '../types/game';
import { buildStaffMemberFromRetiringPlayer, computeClubRatings } from '../engine/simulation';
import { getPlayerPersonality } from '../data/personalities';
import { fairWeeklyWageK } from '../data/freeAgents';
import { TacticsPitchBoard } from './TacticsPitchBoard';
import { usePersonProfile } from './PersonProfileModal';
import { t, translateArchetype } from '../i18n';
import { Sliders, Users, MessageSquare, FileSignature, XCircle, Briefcase, UserPlus, UserMinus, Save, Trash2, Sparkles } from 'lucide-react';

interface SquadTacticsProps {
  club: Club;
  language: Language;
  modifiers: MatchModifier[];
  clubStaff: StaffMember[];
  staffMarket: StaffMember[];
  savedFormations: SavedTacticsPreset[];
  activeSubView?: 'squad' | 'staff' | 'youth';
  onChangeSubView?: (v: 'squad' | 'staff' | 'youth') => void;
  onToggleStarter: (playerId: string) => void;
  onSwapPlayers: (playerAId: string, playerBId: string) => void;
  onUpdateTactics: (tactics: Tactics) => void;
  onSaveFormationPreset: (name: string, overwriteId?: string) => void;
  onLoadFormationPreset: (presetId: string) => void;
  onDeleteFormationPreset: (presetId: string) => void;
  onTalkToPlayer: (playerId: string) => void;
  onOpenStaffChat: (threadId: string) => void;
  onHireStaff: (candidateId: string) => { ok: boolean; message: string };
  onFireStaff: (staffId: string) => { ok: boolean; message: string };
  onPromoteYouth: (
    prospectId: string,
    years: number,
    wageK: number
  ) => { promoted: boolean; message: string };
  onRenewContract: (
    playerId: string,
    years: number,
    wageK: number
  ) => { accepted: boolean; message: string; demandedWageK?: number };
  onOfferStaffRole?: (
    playerId: string,
    role: StaffRole
  ) => { accepted: boolean; message: string };
}

const FORMATIONS: Formation[] = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2', '3-4-3'];
const MENTALITIES: Mentality[] = [
  'Ultra-Defensive',
  'Defensive',
  'Balanced',
  'Attacking',
  'All-Out Attack',
];
const PRESSING: Pressing[] = ['Low Block', 'Mid Block', 'High Press', 'Gegenpress'];

export const SquadTactics: React.FC<SquadTacticsProps> = ({
  club,
  language,
  modifiers,
  clubStaff,
  staffMarket,
  savedFormations,
  activeSubView,
  onChangeSubView,
  onToggleStarter,
  onSwapPlayers,
  onUpdateTactics,
  onSaveFormationPreset,
  onLoadFormationPreset,
  onDeleteFormationPreset,
  onTalkToPlayer,
  onOpenStaffChat,
  onHireStaff,
  onFireStaff,
  onPromoteYouth,
  onRenewContract,
  onOfferStaffRole,
}) => {
  const [localSubView, setLocalSubView] = useState<'squad' | 'staff' | 'youth'>('squad');
  const subView = activeSubView ?? localSubView;
  const setSubView = (v: 'squad' | 'staff' | 'youth') => {
    setLocalSubView(v);
    onChangeSubView?.(v);
  };
  const [youthTarget, setYouthTarget] = useState<YouthProspect | null>(null);
  const [youthYears, setYouthYears] = useState<number>(3);
  const [youthWageK, setYouthWageK] = useState<number>(6);
  const [youthFeedback, setYouthFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const youthProspects = club.youthProspects ?? [];
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [presetName, setPresetName] = useState('');
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [staffRoleFilter, setStaffRoleFilter] = useState<'ALL' | StaffRole>('ALL');
  const [staffFeedback, setStaffFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [renewTarget, setRenewTarget] = useState<Player | null>(null);
  const [renewYears, setRenewYears] = useState<number>(3);
  const [renewWageK, setRenewWageK] = useState<number>(40);
  const [renewFeedback, setRenewFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [staffOfferTarget, setStaffOfferTarget] = useState<Player | null>(null);
  const [staffOfferRole, setStaffOfferRole] = useState<StaffRole>('assistant');
  const [staffOfferFeedback, setStaffOfferFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const isPt = language === 'pt-BR';
  const { openPlayerProfile, openYouthProfile, openStaffProfile } = usePersonProfile();

  const openRenewModal = (p: Player) => {
    setRenewTarget(p);
    setRenewYears(p.age >= 33 ? 2 : 3);
    setRenewWageK(Math.max(p.wageK, fairWeeklyWageK(p.rating, p.age)));
    setRenewFeedback(null);
  };

  const handleSubmitRenewal = () => {
    if (!renewTarget) return;
    const res = onRenewContract(renewTarget.id, renewYears, renewWageK);
    setRenewFeedback({ ok: res.accepted, text: res.message });
    if (res.demandedWageK) setRenewWageK(res.demandedWageK);
    if (res.accepted) {
      setTimeout(() => {
        setRenewTarget(null);
        setRenewFeedback(null);
      }, 950);
    }
  };
  const ratings = computeClubRatings(club, modifiers);
  const starterCount = club.players.filter((p) => p.isStarter).length;

  const posOrder = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
  const sortedPlayers = [...club.players]
    .filter((p) => posFilter === 'ALL' || p.position === posFilter)
    .sort((a, b) => {
      if (a.isStarter !== b.isStarter) return a.isStarter ? -1 : 1;
      if (posOrder[a.position] !== posOrder[b.position])
        return posOrder[a.position] - posOrder[b.position];
      return b.rating - a.rating;
    });

  const posBadge = (pos: string) => {
    switch (pos) {
      case 'GK':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
      case 'DEF':
        return 'bg-sky-500/20 text-sky-300 border-sky-500/30';
      case 'MID':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
      default:
        return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
    }
  };

  const staffRoleLabel = (role: StaffRole) => {
    if (isPt) {
      return {
        assistant: 'Auxiliar Técnico',
        scout: 'Olheiro-Chefe',
        physio: 'Chefe Médico / Fisio',
        psychologist: 'Psicólogo(a) Esportivo(a)',
        youth_coach: 'Técnico da Base',
      }[role];
    }
    return {
      assistant: 'Assistant Manager',
      scout: 'Chief Scout',
      physio: 'Head Physio',
      psychologist: 'Sports Psychologist',
      youth_coach: 'Youth Coach',
    }[role];
  };

  return (
    <div className="space-y-6">
      {/* Sub-view Switcher: Squad & Tactics vs Backroom Staff */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setSubView('squad')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition ${
            subView === 'squad'
              ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          {isPt ? 'Elenco e Táticas' : 'Squad & Tactics'}
        </button>
        <button
          onClick={() => setSubView('staff')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition ${
            subView === 'staff'
              ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          {isPt ? `Comissão Técnica (${clubStaff.length}/5)` : `Backroom Staff (${clubStaff.length}/5)`}
        </button>
        <button
          onClick={() => setSubView('youth')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition ${
            subView === 'youth'
              ? 'bg-purple-500/20 border-purple-500 text-purple-200'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          {isPt ? `Categorias de Base (${youthProspects.length})` : `Youth Academy (${youthProspects.length})`}
        </button>
      </div>

      {subView === 'youth' ? (
        <div className="space-y-5">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-base text-slate-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                {isPt ? 'Categorias de Base (Sub-19)' : 'Youth Academy Prospects (U19)'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isPt
                  ? 'Promova jovens promessas de 16 a 19 anos com contrato profissional. Novas fornadas chegam toda temporada conforme o investimento na base em Finanças.'
                  : 'Promote 16–19 year old prospects onto professional contracts. Annual youth intakes scale with your Academy Investment level in Finances.'}
              </p>
            </div>
            <div className="text-xs font-mono px-3 py-1.5 rounded-xl bg-slate-950 border border-purple-500/35 text-purple-200">
              {isPt ? 'Investimento Atual' : 'Academy Tier'}:{' '}
              <strong className="uppercase">
                {club.academyLevel === 'elite'
                  ? 'ELITE'
                  : club.academyLevel === 'minimal'
                  ? isPt
                    ? 'AUSTERIDADE'
                    : 'MINIMAL'
                  : isPt
                  ? 'PADRÃO'
                  : 'STANDARD'}
              </strong>
            </div>
          </div>

          {youthFeedback && (
            <div
              className={`px-4 py-2.5 rounded-xl border text-xs ${
                youthFeedback.ok
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
              }`}
            >
              {youthFeedback.text}
            </div>
          )}

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
            {youthProspects.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {isPt
                  ? 'Todos os jovens desta fornada foram promovidos! Uma nova geração chegará na próxima temporada.'
                  : 'All prospects from this intake have been promoted! A fresh youth intake arrives next season.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/90 text-[10px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">{isPt ? 'Promessa' : 'Prospect'}</th>
                      <th className="px-3 py-3 text-center">Pos</th>
                      <th className="px-3 py-3 text-center">{isPt ? 'Idade' : 'Age'}</th>
                      <th className="px-3 py-3 text-center">{isPt ? 'OVR Atual' : 'Current OVR'}</th>
                      <th className="px-3 py-3 text-center">{isPt ? 'Potencial' : 'Potential'}</th>
                      <th className="px-3 py-3">{isPt ? 'País' : 'Nation'}</th>
                      <th className="px-3 py-3 text-right">{isPt ? 'Pedida Prof.' : 'Pro Demand'}</th>
                      <th className="px-4 py-3 text-right">{isPt ? 'Ação' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {youthProspects.map((yp) => (
                      <tr key={yp.id} className="hover:bg-slate-800/35">
                        <td className="px-4 py-3">
                          <button
                            onClick={() => openYouthProfile(yp, club)}
                            className="font-bold text-slate-100 hover:text-purple-300 hover:underline cursor-pointer text-left"
                          >
                            {yp.name}
                          </button>
                          <div className="text-[10px] text-purple-300/80">{yp.traits.join(' • ')}</div>
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-slate-300">{yp.position}</td>
                        <td className="px-3 py-3 text-center font-mono text-slate-300">{yp.age}</td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-sky-400">{yp.rating}</td>
                        <td className="px-3 py-3 text-center font-mono">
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
                        <td className="px-3 py-3 text-slate-300">{yp.nationality}</td>
                        <td className="px-3 py-3 text-right font-mono text-slate-200">£{yp.wageDemandK}k/w</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => {
                              setYouthTarget(yp);
                              setYouthYears(4);
                              setYouthWageK(yp.wageDemandK);
                              setYouthFeedback(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-200 font-bold text-xs cursor-pointer"
                          >
                            {isPt ? 'Promover ao Profissional' : 'Promote to First Team'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Promote Youth Pro Contract Modal */}
          {youthTarget && (
            <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-base text-slate-100">
                      {isPt ? `Contrato Profissional — ${youthTarget.name}` : `Pro Contract — ${youthTarget.name}`}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {youthTarget.position} • {youthTarget.age}y • {youthTarget.rating} OVR ({isPt ? 'Potencial' : 'Pot'} {youthTarget.potential})
                    </p>
                  </div>
                  <button
                    onClick={() => setYouthTarget(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">
                      {isPt ? 'Duração (1–5 anos)' : 'Contract Length (1–5 years)'}
                    </label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((y) => (
                        <button
                          key={y}
                          onClick={() => setYouthYears(y)}
                          className={`py-2 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                            youthYears === y
                              ? 'bg-purple-500/20 text-purple-200 border-purple-500/50'
                              : 'bg-slate-950 text-slate-400 border-slate-800'
                          }`}
                        >
                          {y}y
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-400">{isPt ? 'Salário Semanal (£k/sem)' : 'Weekly Wage (£k/w)'}</span>
                      <span className="font-mono font-bold text-emerald-400">£{youthWageK}k/w</span>
                    </div>
                    <input
                      type="number"
                      min={2}
                      max={150}
                      step={1}
                      value={youthWageK}
                      onChange={(e) => setYouthWageK(Math.max(2, Number(e.target.value)))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm font-mono focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    onClick={() => setYouthTarget(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    {isPt ? 'Cancelar' : 'Cancel'}
                  </button>
                  <button
                    onClick={() => {
                      const res = onPromoteYouth(youthTarget.id, youthYears, youthWageK);
                      setYouthFeedback({ ok: res.promoted, text: res.message });
                      if (res.promoted) setYouthTarget(null);
                    }}
                    className="px-5 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-white font-bold text-xs cursor-pointer"
                  >
                    {isPt ? 'Assinar e Promover' : 'Sign & Promote'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : subView === 'staff' ? (
        <div className="space-y-6">
          {staffFeedback && (
            <div
              className={`px-4 py-2.5 rounded-xl border text-xs ${
                staffFeedback.ok
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              }`}
            >
              {staffFeedback.text}
            </div>
          )}

          {/* Current Backroom Staff */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-emerald-400" />
                {isPt ? 'Sua Comissão Técnica Atual' : 'Your Current Backroom Staff'}
              </h2>
              <span className="text-xs font-mono text-slate-400">
                {isPt ? 'Orçamento' : 'Budget'}:{' '}
                <strong className="text-emerald-400">£{club.budgetM}M</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(['assistant', 'scout', 'physio', 'psychologist', 'youth_coach'] as StaffRole[]).map((role) => {
                const member = clubStaff.find((s) => s.role === role);
                const chatThreadId =
                  role === 'scout' ? 'scout_chief' : role === 'psychologist' ? 'psych_chief' : null;
                return (
                  <div
                    key={role}
                    className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-indigo-300">
                        {staffRoleLabel(role)}
                      </div>
                      {member ? (
                        <>
                          <div className="font-bold text-sm text-slate-100 mt-0.5 flex items-center gap-2">
                            <button
                              onClick={() => openStaffProfile(member)}
                              className="hover:text-emerald-300 hover:underline cursor-pointer text-left"
                            >
                              {member.name}
                            </button>
                            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              {member.rating}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {isPt ? member.specialtyPt : member.specialty} • £{member.wageK}k/w
                          </div>
                        </>
                      ) : (
                        <div className="text-xs text-amber-400/90 mt-1">
                          {isPt
                            ? 'Cargo vago — contrate alguém abaixo!'
                            : 'Vacant role — hire a replacement below!'}
                        </div>
                      )}
                    </div>
                    {member && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {chatThreadId && (
                          <button
                            onClick={() => onOpenStaffChat(chatThreadId)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Chat
                          </button>
                        )}
                        <button
                          onClick={() => {
                            if (
                              window.confirm(
                                isPt
                                  ? `Demitir ${member.name}? (Rescisão: £0.3M)`
                                  : `Fire ${member.name}? (£0.3M severance)`
                              )
                            ) {
                              const res = onFireStaff(member.id);
                              setStaffFeedback({ ok: res.ok, text: res.message });
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                          {isPt ? 'Demitir' : 'Fire'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Staff Hiring Market */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-bold text-base flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-sky-400" />
                {isPt ? 'Contratar Profissionais' : 'Hire Backroom Staff'}
              </h2>
              <div className="flex flex-wrap items-center gap-1">
                {(['ALL', 'youth_coach', 'psychologist', 'assistant', 'scout', 'physio'] as ('ALL' | StaffRole)[]).map(
                  (r) => (
                    <button
                      key={r}
                      onClick={() => setStaffRoleFilter(r)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        staffRoleFilter === r
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-950 text-slate-400 border border-slate-800'
                      }`}
                    >
                      {r === 'ALL' ? (isPt ? 'Todos' : 'All') : staffRoleLabel(r)}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {staffMarket
                .filter((s) => staffRoleFilter === 'ALL' || s.role === staffRoleFilter)
                .sort((a, b) => b.rating - a.rating)
                .map((cand) => (
                  <div
                    key={cand.id}
                    className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-sky-400">
                        {staffRoleLabel(cand.role)} • {cand.nationality}
                      </div>
                      <div className="font-bold text-sm text-slate-100 mt-0.5 flex items-center gap-2">
                        <span>{cand.name}</span>
                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          {cand.rating}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {isPt ? cand.specialtyPt : cand.specialty} • £{cand.wageK}k/w
                      </div>
                    </div>
                    <button
                      disabled={cand.signingFeeM > club.budgetM}
                      onClick={() => {
                        const res = onHireStaff(cand.id);
                        setStaffFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      {isPt ? `Contratar (£${cand.signingFeeM}M)` : `Hire (£${cand.signingFeeM}M)`}
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      ) : (
        <>
      {/* Tactics Card */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-400" />
            {t(language, 'tactical_setup')}
          </h2>
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
              ATK <strong className="text-emerald-400">{ratings.attack}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
              MID <strong className="text-sky-400">{ratings.midfield}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
              DEF <strong className="text-amber-400">{ratings.defense}</strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Formation</label>
            <select
              value={club.tactics.formation}
              onChange={(e) =>
                onUpdateTactics({
                  ...club.tactics,
                  formation: e.target.value as Formation,
                  customPositions: undefined,
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
            >
              {FORMATIONS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
              {club.tactics.formation === 'Custom' && (
                <option value="Custom">{isPt ? 'Personalizada (Custom)' : 'Custom'}</option>
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Mentality</label>
            <select
              value={club.tactics.mentality}
              onChange={(e) =>
                onUpdateTactics({ ...club.tactics, mentality: e.target.value as Mentality })
              }
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
            >
              {MENTALITIES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Pressing Intensity</label>
            <select
              value={club.tactics.pressing}
              onChange={(e) =>
                onUpdateTactics({ ...club.tactics, pressing: e.target.value as Pressing })
              }
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
            >
              {PRESSING.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Saved Formation & Lineup Presets */}
        {(() => {
          const activePreset = savedFormations.find((p) => p.id === activePresetId) ?? null;
          return (
            <div className="mt-4 pt-4 border-t border-slate-800/80 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Save className="w-3.5 h-3.5 text-emerald-400" />
                  {isPt ? 'Formações e Escalações Salvas' : 'Saved Formations & Lineups'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {activePreset && (
                    <button
                      onClick={() => {
                        const updatedName = presetName.trim() || activePreset.name;
                        onSaveFormationPreset(updatedName, activePreset.id);
                        setPresetNotice(
                          isPt
                            ? `Formação "${updatedName}" atualizada!`
                            : `Updated "${updatedName}"!`
                        );
                        setTimeout(() => setPresetNotice(null), 2500);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {isPt
                        ? `Sobrescrever "${activePreset.name}"`
                        : `Overwrite "${activePreset.name}"`}
                    </button>
                  )}
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder={
                      isPt ? 'Nome da nova formação...' : 'New formation name...'
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs w-48 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    onClick={() => {
                      const name =
                        presetName.trim() ||
                        `${club.tactics.formation} (${savedFormations.length + 1})`;
                      onSaveFormationPreset(name);
                      setPresetName('');
                      setPresetNotice(
                        isPt
                          ? `Nova formação "${name}" salva com os 11 titulares!`
                          : `Saved new preset "${name}" with current starting XI!`
                      );
                      setTimeout(() => setPresetNotice(null), 2500);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isPt ? 'Salvar Nova' : 'Save as New'}
                  </button>
                </div>
              </div>

              {presetNotice && (
                <div className="text-xs text-emerald-300">{presetNotice}</div>
              )}

              {savedFormations.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {savedFormations.map((pr) => {
                    const isSelectedPreset = pr.id === activePresetId;
                    return (
                      <div
                        key={pr.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs transition ${
                          isSelectedPreset
                            ? 'bg-emerald-500/15 border-emerald-500/50'
                            : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        <button
                          onClick={() => {
                            onLoadFormationPreset(pr.id);
                            setActivePresetId(pr.id);
                            setPresetName(pr.name);
                            setPresetNotice(
                              isPt
                                ? `Formação "${pr.name}" carregada!`
                                : `Loaded "${pr.name}"!`
                            );
                            setTimeout(() => setPresetNotice(null), 2500);
                          }}
                          className="font-semibold text-slate-200 hover:text-emerald-300 cursor-pointer flex items-center gap-1.5"
                        >
                          <span>{pr.name}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400">
                            {pr.formation}
                          </span>
                        </button>
                        <button
                          onClick={() => {
                            onDeleteFormationPreset(pr.id);
                            if (activePresetId === pr.id) setActivePresetId(null);
                          }}
                          className="text-slate-500 hover:text-rose-400 cursor-pointer ml-1"
                          title={isPt ? 'Excluir' : 'Delete'}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Interactive FM Formation Board */}
      <TacticsPitchBoard
        club={club}
        language={language}
        onUpdateTactics={onUpdateTactics}
        onSwapPlayers={onSwapPlayers}
        onToggleStarter={onToggleStarter}
      />

      {/* Squad Table */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" />
              {t(language, 'full_squad')} ({club.players.length})
            </h2>
            <div className="flex items-center gap-1">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as ('ALL' | Position)[]).map((pos) => (
                <button
                  key={pos}
                  onClick={() => setPosFilter(pos)}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                    posFilter === pos
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>
          <span
            className={`text-xs font-mono px-2.5 py-1 rounded-lg ${
              starterCount === 11
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-amber-500/15 text-amber-400'
            }`}
          >
            Starting XI: {starterCount}/11
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">{isPt ? 'Jogador' : 'Player'}</th>
                <th className="px-3 py-3">{isPt ? 'País' : 'Nation'}</th>
                <th className="px-4 py-3">Pos</th>
                <th className="px-4 py-3 text-center">Age</th>
                <th className="px-4 py-3 text-center">OVR</th>
                <th className="px-4 py-3 text-center">Form</th>
                <th className="px-4 py-3 text-center">Morale</th>
                <th className="px-4 py-3 text-center">Fit</th>
                <th className="px-4 py-3 text-center">Apps</th>
                <th className="px-4 py-3 text-center">Last / Avg</th>
                <th className="px-4 py-3 text-center">G / A</th>
                <th className="px-4 py-3 text-center">YC / RC</th>
                <th className="px-4 py-3 text-center">{isPt ? 'Contrato' : 'Contract'}</th>
                <th className="px-4 py-3 text-right">Value</th>
                <th className="px-4 py-3 text-right">{isPt ? 'Ações' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {sortedPlayers.map((p) => {
                const unavailable = p.injuredWeeks > 0 || p.suspendedWeeks > 0;
                return (
                  <tr
                    key={p.id}
                    className={`hover:bg-slate-800/40 transition ${
                      p.isStarter ? 'bg-slate-900/40' : 'opacity-80'
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => onToggleStarter(p.id)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer transition ${
                          p.isStarter
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        {p.isStarter ? 'XI' : 'SUB'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-100 flex items-center gap-2">
                        <button
                          onClick={() => openPlayerProfile(p, club)}
                          className="hover:text-emerald-300 hover:underline cursor-pointer text-left"
                        >
                          {p.name}
                        </button>
                        {p.injuredWeeks > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold">
                            INJ {p.injuredWeeks}w
                          </span>
                        )}
                        {p.suspendedWeeks > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 font-bold">
                            SUSP {p.suspendedWeeks}w
                          </span>
                        )}
                        {p.retiringAtSeasonEnd && (
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 font-bold"
                            title={
                              isPt
                                ? 'Decidiu se aposentar ao fim da temporada'
                                : 'Retiring at the end of the season'
                            }
                          >
                            {isPt ? 'APOSENTA' : 'RETIRING'}
                          </span>
                        )}
                        {p.promisedStaffRole && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                            → {staffRoleLabel(p.promisedStaffRole)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                        <span className="text-indigo-300/90 font-medium">
                          {translateArchetype((p.personality ?? getPlayerPersonality(p)).archetype, language)}
                        </span>
                        {p.traits && p.traits.length > 0 && (
                          <span>• {p.traits.join(' • ')}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-300 whitespace-nowrap">
                      {p.nationality ?? '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${posBadge(
                          p.position
                        )}`}
                      >
                        {p.position}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-slate-400">{p.age}</td>
                    <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-100">
                      {p.rating}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-center font-mono text-xs ${
                        p.form > 0.3
                          ? 'text-emerald-400'
                          : p.form < -0.3
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {p.form >= 0 ? `+${p.form.toFixed(1)}` : p.form.toFixed(1)}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-xs text-slate-300">
                      {p.morale}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-center font-mono text-xs ${
                        unavailable
                          ? 'text-rose-400'
                          : p.fitness < 75
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {p.fitness}%
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-xs text-slate-400">
                      {p.appearances ?? 0}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-xs">
                      {(() => {
                        const apps = p.appearances ?? 0;
                        const avg = apps > 0 ? (p.ratingSum ?? 0) / apps : null;
                        const avgColor =
                          avg === null
                            ? 'text-slate-500'
                            : avg >= 7.3
                            ? 'text-emerald-400 font-bold'
                            : avg >= 6.5
                            ? 'text-sky-300'
                            : 'text-rose-400';
                        return (
                          <span>
                            <span className="text-slate-400">
                              {p.lastMatchRating !== undefined ? p.lastMatchRating.toFixed(1) : '—'}
                            </span>
                            <span className="text-slate-600"> / </span>
                            <span className={avgColor}>{avg !== null ? avg.toFixed(2) : '—'}</span>
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-xs text-slate-300">
                      {p.goals} / {p.assists}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-xs">
                      <span
                        className={
                          (p.yellowCards ?? 0) % 5 === 4
                            ? 'text-amber-300 font-bold'
                            : 'text-amber-400/80'
                        }
                        title={
                          (p.yellowCards ?? 0) % 5 === 4
                            ? '1 yellow away from suspension!'
                            : 'Yellow cards'
                        }
                      >
                        {p.yellowCards ?? 0}
                      </span>
                      <span className="text-slate-600"> / </span>
                      <span className={(p.redCards ?? 0) > 0 ? 'text-rose-400 font-bold' : 'text-slate-500'}>
                        {p.redCards ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-xs">
                      {(() => {
                        const yrs = p.contractYears ?? 2;
                        const cColor =
                          yrs <= 1
                            ? 'text-rose-400 font-bold'
                            : yrs === 2
                            ? 'text-amber-300'
                            : 'text-slate-300';
                        return (
                          <div className="leading-tight">
                            <div className={cColor}>
                              {yrs}
                              {isPt ? (yrs === 1 ? ' ano' : ' anos') : 'y'}
                            </div>
                            <div className="text-[10px] text-slate-500">£{p.wageK}k/w</div>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-300">
                      £{p.valueM}M
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {p.retiringAtSeasonEnd && onOfferStaffRole ? (
                          <button
                            onClick={() => {
                              setStaffOfferTarget(p);
                              setStaffOfferRole(p.promisedStaffRole ?? 'assistant');
                              setStaffOfferFeedback(null);
                            }}
                            className={`px-2 py-1 rounded-lg text-xs inline-flex items-center gap-1 cursor-pointer border ${
                              p.promisedStaffRole
                                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40 font-semibold'
                                : 'bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border-purple-500/40 font-semibold'
                            }`}
                            title={
                              isPt
                                ? `Oferecer cargo na comissão técnica para ${p.name}`
                                : `Offer coaching staff role to ${p.name}`
                            }
                          >
                            <Briefcase className="w-3 h-3" />
                            {p.promisedStaffRole
                              ? isPt
                                ? 'Cargo Aceito'
                                : 'Staff Agreed'
                              : isPt
                                ? 'Cargo Técnico'
                                : 'Offer Staff'}
                          </button>
                        ) : (
                          <button
                            onClick={() => openRenewModal(p)}
                            className={`px-2 py-1 rounded-lg text-xs inline-flex items-center gap-1 cursor-pointer border ${
                              (p.contractYears ?? 2) <= 1
                                ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border-rose-500/40 font-semibold'
                                : 'bg-slate-800 hover:bg-slate-700 text-sky-300 border-slate-700'
                            }`}
                            title={isPt ? `Renovar contrato de ${p.name}` : `Renew ${p.name}'s contract`}
                          >
                            <FileSignature className="w-3 h-3" />
                            {isPt ? 'Renovar' : 'Renew'}
                          </button>
                        )}
                        <button
                          onClick={() => onTalkToPlayer(p.id)}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs inline-flex items-center gap-1 cursor-pointer"
                          title={`Talk to ${p.name}`}
                        >
                          <MessageSquare className="w-3 h-3" />
                          Chat
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Contract Renewal Modal */}
      {renewTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-100 flex items-center gap-2">
                  <FileSignature className="w-4 h-4 text-sky-400" />
                  {isPt ? 'Renovação de Contrato' : 'Contract Renewal'}
                </h3>
                <p className="text-xs text-slate-400">
                  {renewTarget.name} • {renewTarget.position} • {renewTarget.rating} OVR • {renewTarget.age}y
                </p>
              </div>
              <button
                onClick={() => setRenewTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex justify-between">
              <span className="text-slate-400">
                {isPt ? 'Contrato atual' : 'Current deal'}
              </span>
              <span className="font-mono text-slate-200">
                {renewTarget.contractYears ?? 2}y • £{renewTarget.wageK}k/w
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  {isPt ? 'Duração (1 a 5 anos)' : 'Contract Length (1–5 years)'}
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((y) => (
                    <button
                      key={y}
                      onClick={() => setRenewYears(y)}
                      className={`py-2 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                        renewYears === y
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
                  <span className="font-mono font-bold text-emerald-400">£{renewWageK}k/w</span>
                </div>
                <input
                  type="number"
                  min={5}
                  max={600}
                  step={2}
                  value={renewWageK}
                  onChange={(e) => setRenewWageK(Math.max(5, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {renewFeedback && (
              <div
                className={`p-3 rounded-xl text-xs border ${
                  renewFeedback.ok
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                }`}
              >
                {renewFeedback.text}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setRenewTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
              >
                {isPt ? 'Cancelar' : 'Cancel'}
              </button>
              <button
                onClick={handleSubmitRenewal}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                {isPt ? 'Propor Renovação' : 'Offer Contract'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offer Coaching Staff Role Modal for Retiring Players */}
      {staffOfferTarget && onOfferStaffRole && (() => {
        const preview = buildStaffMemberFromRetiringPlayer(staffOfferTarget, staffOfferRole);
        const currentHolder = clubStaff.find((s) => s.role === staffOfferRole);
        const roles: StaffRole[] = ['assistant', 'scout', 'physio', 'psychologist', 'youth_coach'];
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setStaffOfferTarget(null)}
          >
            <div
              className="w-full max-w-md bg-slate-900 border border-purple-500/40 rounded-2xl p-5 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider font-bold text-purple-300">
                    {isPt ? 'Convite para Comissão Técnica' : 'Offer Coaching Staff Role'}
                  </div>
                  <h3 className="text-base font-bold text-slate-100 mt-0.5">
                    {staffOfferTarget.name}{' '}
                    <span className="text-xs font-mono text-slate-400">
                      ({staffOfferTarget.age}y • {staffOfferTarget.position} • {staffOfferTarget.rating} OVR)
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {isPt
                      ? 'Ele se aposenta ao fim da temporada e assumirá automaticamente o cargo escolhido na próxima temporada.'
                      : 'He retires at the end of this season and will automatically join your backroom staff next season.'}
                  </p>
                </div>
                <button
                  onClick={() => setStaffOfferTarget(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  {isPt ? 'Escolha o Cargo' : 'Select Role'}
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {roles.map((r) => {
                    const pvw = buildStaffMemberFromRetiringPlayer(staffOfferTarget, r);
                    const active = staffOfferRole === r;
                    return (
                      <button
                        key={r}
                        onClick={() => {
                          setStaffOfferRole(r);
                          setStaffOfferFeedback(null);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                          active
                            ? 'bg-purple-500/20 border-purple-400/60 text-slate-100'
                            : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold">{staffRoleLabel(r)}</div>
                          <div className="text-[11px] text-slate-400">
                            {isPt ? pvw.specialtyPt : pvw.specialty}
                          </div>
                        </div>
                        <div className="text-right font-mono text-xs shrink-0">
                          <div className="font-bold text-emerald-400">{pvw.rating} OVR</div>
                          <div className="text-[10px] text-slate-400">£{pvw.wageK}k/w</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">
                    {isPt ? 'Cargo atual ocupado por:' : 'Current role holder:'}
                  </span>
                  <span className="font-semibold text-slate-200">
                    {currentHolder
                      ? `${currentHolder.name} (${currentHolder.rating} OVR)`
                      : isPt
                        ? 'Vago'
                        : 'Vacant'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">
                    {isPt ? 'Custo de contratação:' : 'Signing fee:'}
                  </span>
                  <span className="font-mono font-bold text-emerald-400">
                    £0M ({isPt ? 'Promoção interna' : 'Internal transition'})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">
                    {isPt ? 'Salário projetado:' : 'Projected staff wage:'}
                  </span>
                  <span className="font-mono text-slate-200">£{preview.wageK}k/w</span>
                </div>
              </div>

              {staffOfferFeedback && (
                <div
                  className={`p-2.5 rounded-xl text-xs border ${
                    staffOfferFeedback.ok
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {staffOfferFeedback.text}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setStaffOfferTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {isPt ? 'Fechar' : 'Close'}
                </button>
                <button
                  onClick={() => {
                    const res = onOfferStaffRole(staffOfferTarget.id, staffOfferRole);
                    setStaffOfferFeedback({ ok: res.accepted, text: res.message });
                  }}
                  className="px-5 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  {isPt ? 'Oferecer Cargo' : 'Offer Staff Role'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
        </>
      )}
    </div>
  );
};
