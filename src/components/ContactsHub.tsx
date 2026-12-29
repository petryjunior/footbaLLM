import React, { useMemo, useRef, useState, useEffect } from 'react';
import { AISettings, ContactCategory, ConversationThread, GameState } from '../types/game';
import {
  getAgentPersonality,
  getManagerPersonality,
  getPlayerPersonality,
} from '../data/personalities';
import { ClubBadge } from './ClubBadge';
import { t, translateArchetype, translateMood, translateRole, translateTraits } from '../i18n';
import { effectBadgeClass } from '../utils/effectStyles';
import {
  MessageSquare,
  Search,
  Send,
  Loader2,
  Users,
  Briefcase,
  Compass,
  UserCheck,
  Shield,
  Zap,
  AlertTriangle,
  RotateCw,
  CheckCircle2,
  Handshake,
} from 'lucide-react';

interface ContactsHubProps {
  state: GameState;
  aiSettings: AISettings;
  activeThreadId: string | null;
  onSelectThread: (thread: ConversationThread) => void;
  onSendMessage: (thread: ConversationThread, message: string) => Promise<void>;
  onCompleteNegotiatedTransfer: (
    fromClubId: string,
    playerId: string,
    feeM: number,
    threadId: string
  ) => void;
  isSending: boolean;
  errorMsg: string | null;
}

type DirectoryFilter = 'active' | 'managers' | 'squad' | 'targets' | 'staff';

function relationshipMeta(score: number, lang?: 'en' | 'pt-BR') {
  if (score >= 60) return { label: t(lang, 'rel_ally'), color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' };
  if (score >= 20) return { label: t(lang, 'rel_friendly'), color: 'text-sky-400 bg-sky-500/15 border-sky-500/30' };
  if (score > -20) return { label: t(lang, 'rel_neutral'), color: 'text-slate-300 bg-slate-800 border-slate-700' };
  if (score > -60) return { label: t(lang, 'rel_cold'), color: 'text-amber-400 bg-amber-500/15 border-amber-500/30' };
  return { label: t(lang, 'rel_hostile'), color: 'text-rose-400 bg-rose-500/15 border-rose-500/30' };
}

function quickPromptsFor(
  category: ContactCategory,
  contactName: string,
  oppName: string | undefined,
  lang: 'en' | 'pt-BR'
): string[] {
  if (lang === 'pt-BR') {
    switch (category) {
      case 'manager':
        return [
          `Vamos fazer negócios—você aceitaria negociar algum jogador do seu elenco conosco?`,
          `Seu esquema tático anda previsível. Boa sorte tentando nos parar quando nos enfrentarmos.`,
          `Há alguma chance de discutirmos uma troca de jogadores ou empréstimo nesta janela?`,
        ];
      case 'player':
        return [
          `Estou contando com você para fazer a diferença nesta rodada. Como você está se sentindo?`,
          `Suas últimas atuações não foram suficientes—preciso de muito mais intensidade sua.`,
          `Quero montar nosso sistema tático explorando seus pontos fortes.`,
        ];
      case 'agent':
        return [
          `Qual valor de transferência e salário seriam necessários para trazer seu cliente agora?`,
          `Seu cliente está feliz no clube atual ou aberto a ouvir o nosso projeto?`,
          `Estamos prontos para enviar uma proposta oficial—qual é a pedida realista?`,
        ];
      case 'scout':
        return [
          `Encontre 3 joias acessíveis (até 22 anos) na Europa ou América do Sul dentro do nosso orçamento.`,
          `Prepare um dossiê tático sobre o ${oppName ?? 'nosso próximo adversário'} para explorarmos as fraquezas deles.`,
          `Quem é o melhor atacante ou meio-campista que podemos contratar realisticamente agora?`,
        ];
      case 'board':
        return [
          `Preciso de mais £15M no orçamento de transferências para levarmos o clube ao próximo nível.`,
          `Como a diretoria está avaliando nossa campanha até aqui nesta temporada?`,
          `Quero conduzir uma reformulação apostando na base—posso contar com respaldo de longo prazo?`,
        ];
      case 'psychologist':
        return [
          `Como está o clima psicológico do vestiário antes do próximo jogo?`,
          `Quero fazer uma sessão mental para blindar o elenco contra a pressão da torcida e da mídia.`,
          `Algum jogador está com a confiança baixa e precisa de atenção individual esta semana?`,
        ];
      default:
        return [`Olá ${contactName}, vamos conversar.`];
    }
  }

  switch (category) {
    case 'manager':
      return [
        `Let's talk business—would you consider selling one of your squad players to us?`,
        `Your tactics look predictable lately. Good luck trying to stop us when we meet.`,
        `Any chance we could discuss a swap deal or loan arrangement this window?`,
      ];
    case 'player':
      return [
        `I'm backing you to be a difference-maker this week. How are you feeling?`,
        `Your recent form hasn't been good enough—I need more intensity from you.`,
        `I want to build our tactical system around your strengths.`,
      ];
    case 'agent':
      return [
        `What fee and wages would it take to bring your client to our club right now?`,
        `Is your client happy where they are, or open to a move to our project?`,
        `We're ready to submit a formal bid—name your realistic asking price.`,
      ];
    case 'scout':
      return [
        `Find me 3 affordable wonderkids (under 22) across Europe who fit our budget.`,
        `Give me a tactical scouting dossier on ${oppName ?? 'our next opponent'} so we can exploit their weaknesses.`,
        `Who is the best striker or midfielder we can realistically sign right now?`,
      ];
    case 'board':
      return [
        `I need an extra £15M in transfer funds to push us to the next level.`,
        `How is the board feeling about our progress so far this season?`,
        `We're planning a bold youth-focused rebuild—will you back me long-term?`,
      ];
    default:
      return [`Hey ${contactName}, let's talk.`];
  }
}

export const ContactsHub: React.FC<ContactsHubProps> = ({
  state,
  aiSettings,
  activeThreadId,
  onSelectThread,
  onSendMessage,
  onCompleteNegotiatedTransfer,
  isSending,
  errorMsg,
}) => {
  const [filter, setFilter] = useState<DirectoryFilter>('active');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [dealFeeInput, setDealFeeInput] = useState<number>(10);
  const [failedMsg, setFailedMsg] = useState<{ threadId: string; text: string } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const lang = aiSettings.language ?? 'en';
  const userClub = state.clubs[state.userClubId];
  const threads = state.threads ?? {};

  const nextFixture = state.fixtures.find(
    (f) =>
      f.week === state.week &&
      !f.played &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
  );
  const nextOpp = nextFixture
    ? state.clubs[
        nextFixture.homeClubId === state.userClubId
          ? nextFixture.awayClubId
          : nextFixture.homeClubId
      ]
    : undefined;

  const activeThread: ConversationThread | null =
    (activeThreadId && threads[activeThreadId]) ||
    Object.values(threads).sort((a, b) => b.lastUpdatedWeek - a.lastUpdatedWeek)[0] ||
    null;

  // Detect if this chat is with an Agent or foreign Player for a transfer negotiation
  const negotiationInfo = useMemo(() => {
    if (!activeThread) return null;
    const isForeignTarget =
      activeThread.category === 'agent' ||
      (activeThread.category === 'player' &&
        activeThread.clubId &&
        activeThread.clubId !== userClub.id);
    if (!isForeignTarget) return null;

    const targetName = activeThread.contactName.replace(/\s*\(Agent\)$/i, '').trim().toLowerCase();
    const alreadySigned = userClub.players.find(
      (p) =>
        p.name.toLowerCase() === targetName ||
        p.name.toLowerCase().includes(targetName) ||
        targetName.includes(p.name.toLowerCase())
    );
    if (alreadySigned) {
      return { signed: true as const, player: alreadySigned };
    }

    const sellerClub = activeThread.clubId ? state.clubs[activeThread.clubId] : undefined;
    const targetPlayer = sellerClub?.players.find(
      (p) =>
        p.name.toLowerCase() === targetName ||
        p.name.toLowerCase().includes(targetName) ||
        targetName.includes(p.name.toLowerCase())
    );
    if (!sellerClub || !targetPlayer) return null;

    // Infer suggested fee from recent messages, or latest bid, or player market value
    let suggestedFee = targetPlayer.valueM;
    const latestBid = (state.transferBids ?? []).find(
      (b) =>
        b.playerId === targetPlayer.id ||
        b.playerName.toLowerCase() === targetPlayer.name.toLowerCase()
    );
    if (latestBid) {
      suggestedFee = latestBid.counterFeeM ?? latestBid.offeredFeeM;
    }
    for (let i = activeThread.messages.length - 1; i >= 0; i--) {
      const m = activeThread.messages[i].text.match(
        /(?:£|€|\$|r\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:m\b|milh[oõ]es|million)/i
      );
      if (m) {
        const parsed = Number(m[1].replace(',', '.'));
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 300) {
          suggestedFee = parsed;
          break;
        }
      }
    }

    return {
      signed: false as const,
      sellerClub,
      player: targetPlayer,
      suggestedFee: Number(Math.min(suggestedFee, userClub.budgetM).toFixed(1)),
      hasConversation: activeThread.messages.length > 0,
    };
  }, [activeThread, state.clubs, state.transferBids, userClub.id, userClub.players, userClub.budgetM]);

  useEffect(() => {
    if (negotiationInfo && !negotiationInfo.signed) {
      setDealFeeInput(negotiationInfo.suggestedFee);
    }
  }, [activeThread?.id, activeThread?.messages.length]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, activeThread?.id]);

  // Helper to get or instantiate a thread for any contact
  const openManagerThread = (clubId: string) => {
    const c = state.clubs[clubId];
    if (!c) return;
    const id = `mgr_${c.id}`;
    const existing = threads[id];
    if (existing) {
      onSelectThread(existing);
      return;
    }
    const isRival = userClub.rivals.includes(c.id);
    onSelectThread({
      id,
      contactId: id,
      contactName: c.manager,
      role: `Manager — ${c.name}`,
      clubId: c.id,
      clubName: c.name,
      category: 'manager',
      personality: c.managerPersonality ?? getManagerPersonality(c.manager),
      relationship: isRival ? -35 : 0,
      mood: isRival ? 'Wary' : 'Neutral',
      messages: [],
      lastUpdatedWeek: state.week,
    });
  };

  const openOwnPlayerThread = (playerId: string) => {
    const p = userClub.players.find((pl) => pl.id === playerId);
    if (!p) return;
    const id = `plr_${p.id}`;
    const existing = threads[id];
    if (existing) {
      onSelectThread(existing);
      return;
    }
    onSelectThread({
      id,
      contactId: id,
      contactName: p.name,
      role: `${p.position} (${p.rating} OVR) — ${userClub.shortName}`,
      clubId: userClub.id,
      clubName: userClub.name,
      category: 'player',
      personality: p.personality ?? getPlayerPersonality(p),
      relationship: Math.round((p.morale - 50) * 1.2),
      mood: p.morale >= 70 ? 'Happy' : 'Unsettled',
      messages: [],
      lastUpdatedWeek: state.week,
    });
  };

  const openAgentOrTargetThread = (clubId: string, playerId: string, asAgent: boolean) => {
    const c = state.clubs[clubId];
    const p = c?.players.find((pl) => pl.id === playerId);
    if (!c || !p) return;
    const id = asAgent ? `agt_${p.id}` : `tgt_${p.id}`;
    const existing = threads[id];
    if (existing) {
      onSelectThread(existing);
      return;
    }
    onSelectThread({
      id,
      contactId: id,
      contactName: asAgent ? `${p.name} (Agent)` : p.name,
      role: asAgent
        ? `Agent for ${p.name} (${c.shortName}, £${p.valueM}M)`
        : `${p.position} (${p.rating} OVR) — ${c.name}`,
      clubId: c.id,
      clubName: c.name,
      category: asAgent ? 'agent' : 'player',
      personality: asAgent
        ? getAgentPersonality(p.name)
        : p.personality ?? getPlayerPersonality(p),
      relationship: 5,
      mood: 'Open to talk',
      messages: [],
      lastUpdatedWeek: state.week,
    });
  };

  const q = search.trim().toLowerCase();

  const managerList = useMemo(() => {
    return Object.values(state.clubs)
      .filter((c) => c.id !== state.userClubId)
      .filter(
        (c) =>
          !q ||
          c.manager.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          state.leagues[c.leagueId].name.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (nextOpp && a.id === nextOpp.id) return -1;
        if (nextOpp && b.id === nextOpp.id) return 1;
        if (a.leagueId === state.userLeagueId && b.leagueId !== state.userLeagueId) return -1;
        if (b.leagueId === state.userLeagueId && a.leagueId !== state.userLeagueId) return 1;
        return b.reputation - a.reputation;
      });
  }, [state.clubs, state.userClubId, state.userLeagueId, state.leagues, nextOpp, q]);

  const targetPlayers = useMemo(() => {
    const all = Object.values(state.clubs)
      .filter((c) => c.id !== state.userClubId)
      .flatMap((c) =>
        c.players.map((p) => ({
          player: p,
          club: c,
        }))
      );
    const filtered = q
      ? all.filter(
          (x) =>
            x.player.name.toLowerCase().includes(q) ||
            x.club.name.toLowerCase().includes(q) ||
            x.player.position.toLowerCase() === q
        )
      : all;
    return filtered.sort((a, b) => b.player.rating - a.player.rating).slice(0, 40);
  }, [state.clubs, state.userClubId, q]);

  const activeThreadsList = useMemo(() => {
    return Object.values(threads)
      .filter(
        (t) =>
          !q ||
          t.contactName.toLowerCase().includes(q) ||
          (t.clubName ?? '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.lastUpdatedWeek - a.lastUpdatedWeek);
  }, [threads, q]);

  const handleSend = async (overrideText?: string) => {
    const msg = (overrideText ?? draft).trim();
    if (!activeThread || !msg || isSending) return;
    if (!overrideText) setDraft('');
    setFailedMsg({ threadId: activeThread.id, text: msg });
    await onSendMessage(activeThread, msg);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[640px]">
      {/* Left Directory Sidebar */}
      <div className="lg:col-span-4 bg-slate-900/80 border border-slate-800 rounded-2xl flex flex-col overflow-hidden max-h-[720px]">
        <div className="p-4 border-b border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-400" />
              {t(lang, 'contacts_title')}
            </h2>
            {nextOpp && (
              <button
                onClick={() => openManagerThread(nextOpp.id)}
                className="text-[11px] px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-medium cursor-pointer"
              >
                {lang === 'pt-BR' ? 'Próx. Adv.:' : 'Next Opp:'}{' '}
                {nextOpp.manager.split(' ').slice(-1)[0]}
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'search_contacts')}
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ['active', t(lang, 'tab_chats')],
                ['managers', t(lang, 'tab_managers')],
                ['squad', t(lang, 'tab_squad')],
                ['targets', t(lang, 'tab_targets')],
                ['staff', t(lang, 'tab_staff')],
              ] as [DirectoryFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  filter === id
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Directory List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
          {filter === 'active' &&
            (activeThreadsList.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 text-center">
                No conversations yet. Pick a Manager, Player, Agent, or Scout above!
              </div>
            ) : (
              activeThreadsList.map((t) => {
                const rel = relationshipMeta(t.relationship, lang);
                const selected = activeThread?.id === t.id;
                const lastMsg = t.messages[t.messages.length - 1];
                return (
                  <button
                    key={t.id}
                    onClick={() => onSelectThread(t)}
                    className={`w-full text-left p-3.5 transition cursor-pointer ${
                      selected ? 'bg-slate-800/80' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-slate-100 truncate flex items-center gap-1.5">
                        {t.hasUnread && (
                          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                        )}
                        {t.contactName}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded border ${rel.color}`}>
                        {rel.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {translateRole(t.role, lang)}
                    </div>
                    {lastMsg && (
                      <div className="text-[11px] text-slate-500 truncate mt-1">
                        {lastMsg.sender === 'user' ? 'You: ' : ''}
                        {lastMsg.text}
                      </div>
                    )}
                  </button>
                );
              })
            ))}

          {filter === 'managers' &&
            managerList.map((c) => (
              <button
                key={c.id}
                onClick={() => openManagerThread(c.id)}
                className="w-full text-left p-3 hover:bg-slate-800/50 transition flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClubBadge club={c} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100 truncate">{c.manager}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {c.name} • {state.leagues[c.leagueId].shortName}
                    </div>
                  </div>
                </div>
                {nextOpp?.id === c.id && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold shrink-0">
                    NEXT
                  </span>
                )}
              </button>
            ))}

          {filter === 'squad' &&
            userClub.players
              .filter((p) => !q || p.name.toLowerCase().includes(q))
              .map((p) => (
                <button
                  key={p.id}
                  onClick={() => openOwnPlayerThread(p.id)}
                  className="w-full text-left p-3 hover:bg-slate-800/50 transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{p.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.position} • OVR {p.rating} • Morale {p.morale}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {p.isStarter ? 'XI' : 'SUB'}
                  </span>
                </button>
              ))}

          {filter === 'targets' &&
            targetPlayers.map(({ player, club }) => (
              <div
                key={player.id}
                className="p-3 hover:bg-slate-800/40 transition flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {player.name}{' '}
                    <span className="text-emerald-400 font-mono">{player.rating}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {club.name} • {player.position} • {player.age}y • £{player.valueM}M
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openAgentOrTargetThread(club.id, player.id, true)}
                      className="px-2 py-1 rounded bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 text-[10px] font-semibold cursor-pointer"
                    >
                      {lang === 'pt-BR' ? 'Agente' : 'Agent'}
                    </button>
                    <button
                      onClick={() => openAgentOrTargetThread(club.id, player.id, false)}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold cursor-pointer"
                    >
                      {lang === 'pt-BR' ? 'Jogador' : 'Player'}
                    </button>
                </div>
              </div>
            ))}

          {filter === 'staff' && (
            <div className="divide-y divide-slate-800/60">
              {['scout_chief', 'board_chair'].map((id) => {
                const t = threads[id];
                if (!t) return null;
                return (
                  <button
                    key={id}
                    onClick={() => onSelectThread(t)}
                    className="w-full text-left p-4 hover:bg-slate-800/50 transition flex items-center gap-3 cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                      {id === 'scout_chief' ? (
                        <Compass className="w-4 h-4" />
                      ) : (
                        <Briefcase className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-100">{t.contactName}</div>
                      <div className="text-[11px] text-slate-400">{t.role}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Live Chat Window */}
      <div className="lg:col-span-8 bg-slate-900/80 border border-slate-800 rounded-2xl flex flex-col overflow-hidden max-h-[720px]">
        {!activeThread ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 gap-2">
            <Users className="w-8 h-8 text-slate-600" />
            <div className="font-semibold text-slate-200">Select someone to talk to</div>
            <p className="text-xs max-w-sm">
              Message rival managers for mind games or deals, negotiate with agents, hold 1-on-1 talks with your squad, or ask your Chief Scout for hidden gems.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-emerald-400">
                  {activeThread.category === 'scout' ? (
                    <Compass className="w-5 h-5" />
                  ) : activeThread.category === 'board' ? (
                    <Briefcase className="w-5 h-5" />
                  ) : activeThread.category === 'manager' ? (
                    <Shield className="w-5 h-5" />
                  ) : (
                    <UserCheck className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-100 flex flex-wrap items-center gap-2">
                    {activeThread.contactName}
                    {activeThread.personality && (
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/35"
                        title={translateTraits(activeThread.personality.traits, lang).join(' • ')}
                      >
                        {translateArchetype(activeThread.personality.archetype, lang)}
                      </span>
                    )}
                    {activeThread.mood && (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        {translateMood(activeThread.mood, lang)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400">
                    {translateRole(activeThread.role, lang)}
                    {activeThread.personality && (
                      <span className="text-slate-500">
                        {' '}
                        • {translateTraits(activeThread.personality.traits, lang).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">{t(lang, 'relationship')}:</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-semibold border text-[11px] ${
                    relationshipMeta(activeThread.relationship, lang).color
                  }`}
                >
                  {relationshipMeta(activeThread.relationship, lang).label} ({activeThread.relationship > 0 ? '+' : ''}
                  {activeThread.relationship})
                </span>
              </div>
            </div>

            {/* Transfer Negotiation Action Bar */}
            {negotiationInfo && (
              <div className="px-5 py-2.5 border-b border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
                {negotiationInfo.signed ? (
                  <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'pt-BR'
                        ? `${negotiationInfo.player.name} (${negotiationInfo.player.rating} OVR) já foi contratado e está no seu elenco!`
                        : `${negotiationInfo.player.name} (${negotiationInfo.player.rating} OVR) is signed and on your roster!`}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <Handshake className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        <strong className="text-slate-100">{negotiationInfo.player.name}</strong>{' '}
                        ({negotiationInfo.player.position}, {negotiationInfo.player.rating} OVR •{' '}
                        {negotiationInfo.sellerClub.shortName} • Est. £{negotiationInfo.player.valueM}M)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-slate-400 flex items-center gap-1">
                        {lang === 'pt-BR' ? 'Valor (£M):' : 'Fee (£M):'}
                        <input
                          type="number"
                          min={0}
                          max={userClub.budgetM}
                          step={0.5}
                          value={dealFeeInput}
                          onChange={(e) => setDealFeeInput(Math.max(0, Number(e.target.value)))}
                          className="w-20 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                        />
                      </label>
                      <button
                        disabled={dealFeeInput > userClub.budgetM}
                        onClick={() =>
                          onCompleteNegotiatedTransfer(
                            negotiationInfo.sellerClub.id,
                            negotiationInfo.player.id,
                            dealFeeInput,
                            activeThread.id
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {lang === 'pt-BR' ? 'Fechar Contratação' : 'Finalize Signing'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {activeThread.messages.length === 0 && (
                <div className="text-center py-6 space-y-3">
                  <p className="text-xs text-slate-400">
                    {lang === 'pt-BR' ? (
                      <>
                        Inicie uma conversa direta com <strong>{activeThread.contactName}</strong>.
                        Tudo o que for dito aqui pode afetar relações, moral, transferências e as chances na rodada.
                      </>
                    ) : (
                      <>
                        Start a direct conversation with <strong>{activeThread.contactName}</strong>.
                        Everything said here can shift relationships, morale, transfers, and matchday odds.
                      </>
                    )}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 max-w-xl mx-auto">
                    {quickPromptsFor(
                      activeThread.category,
                      activeThread.contactName,
                      nextOpp?.name,
                      lang
                    ).map((prompt, i) => (
                      <button
                        key={i}
                        onClick={() => setDraft(prompt)}
                        className="text-left text-xs px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 transition cursor-pointer"
                      >
                        &ldquo;{prompt}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeThread.messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                      m.sender === 'user'
                        ? 'bg-emerald-600/25 border border-emerald-500/35 text-slate-100 rounded-br-sm'
                        : 'bg-slate-950 border border-slate-800 text-slate-200 rounded-bl-sm'
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.effectsSummary && m.effectsSummary.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5 max-w-[82%]">
                      {m.effectsSummary.map((eff, idx) => (
                        <span
                          key={idx}
                          className={`text-[11px] px-2 py-0.5 rounded-md border flex items-center gap-1 ${effectBadgeClass(
                            eff
                          )}`}
                        >
                          <Zap className="w-3 h-3 shrink-0" />
                          {eff}
                        </span>
                      ))}
                    </div>
                  )}
                  <span className="text-[10px] text-slate-600 mt-1 px-1">
                    {m.sender === 'user' ? state.managerName : activeThread.contactName} • W{m.week}
                  </span>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            {errorMsg && (
              <div className="mx-5 mb-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words">{errorMsg}</span>
                </div>
                {failedMsg && failedMsg.threadId === activeThread.id && (
                  <button
                    onClick={() => handleSend(failedMsg.text)}
                    disabled={isSending}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${isSending ? 'animate-spin' : ''}`} />
                    Retry
                  </button>
                )}
              </div>
            )}

            {/* Chat Input */}
            <div className="p-4 border-t border-slate-800 bg-slate-950/60">
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={draft}
                  disabled={isSending}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={`${t(lang, 'msg_placeholder')} ${activeThread.contactName}... (${t(lang, 'enter_to_send')})`}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                />
                <button
                  onClick={() => handleSend()}
                  disabled={!draft.trim() || isSending}
                  className="px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-sm flex items-center gap-1.5 transition cursor-pointer"
                >
                  {isSending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </div>
              <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-500">
                <span>
                  {(() => {
                    if (activeThread.category === 'scout') {
                      return t(lang, 'talk_scout');
                    }
                    if (activeThread.category === 'agent') {
                      return lang === 'pt-BR'
                        ? 'Canal de negociação: sem limite semanal ou fadiga.'
                        : 'Transfer negotiation channel: no weekly fatigue or diminishing returns.';
                    }
                    const count =
                      activeThread.lastUpdatedWeek === state.week
                        ? activeThread.messagesThisWeek ?? 0
                        : 0;
                    if (count === 0) return t(lang, 'talk_1st');
                    if (count === 1) return t(lang, 'talk_2nd');
                    return t(lang, 'talk_fatigue');
                  })()}
                </span>
                <span>
                  {aiSettings.provider === 'demo' || !aiSettings.apiKey
                    ? 'Demo Mode'
                    : `${aiSettings.provider.toUpperCase()} • ${aiSettings.model}`}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
