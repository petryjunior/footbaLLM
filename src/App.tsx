import React, { useEffect, useState } from 'react';
import { AISettings, ConversationThread, GameState, Tactics } from './types/game';
import {
  advanceToNextSeason,
  applyAIAdjudication,
  applyContactReply,
  applyInMatchSubstitution,
  applyLiveSessionSub,
  applyPressConferenceResult,
  completeNegotiatedTransfer,
  completeTransferBid,
  createNewGame,
  evaluateTransferBid,
  finalizeLiveMatch,
  fireStaffMember,
  getAvailableLineup,
  getClubRank,
  hireStaffMember,
  LiveMatchSession,
  playUserContinentalRound,
  renewPlayerContract,
  replaceUnavailableStarters,
  respondToOffer,
  signFreeAgent,
  simulateMatchweek,
  startLiveMatchSession,
  stepLiveMatchMinute,
  toggleListPlayer,
} from './engine/simulation';
import { createInitialFreeAgents, defaultContractYears, fairWeeklyWageK, leagueToCountry } from './data/freeAgents';
import { createInitialClubStaff, createInitialStaffMarket, PSYCHOLOGIST_PERSONALITY } from './data/staff';
import { getAgentPersonality, getManagerPersonality, getPlayerPersonality } from './data/personalities';
import { runWeeklyWorldPulse } from './engine/worldEvents';
import { acceptJobOffer } from './engine/managerCarousel';
import {
  adjudicateDirectives,
  adjudicatePressConference,
  sendContactMessage,
} from './engine/aiEngine';
import { t } from './i18n';
import { ClubSelect } from './components/ClubSelect';
import { CommandDesk } from './components/CommandDesk';
import { ContactsHub } from './components/ContactsHub';
import { SquadTactics } from './components/SquadTactics';
import { TransfersHub } from './components/TransfersHub';
import { MatchdayView, markFixtureWatched } from './components/MatchdayView';
import { LeagueTable } from './components/LeagueTable';
import { ContinentalView } from './components/ContinentalView';
import { ClubBadge } from './components/ClubBadge';
import { InboxNews } from './components/InboxNews';
import { SettingsModal } from './components/SettingsModal';
import { UnemployedScreen } from './components/UnemployedScreen';
import {
  Sparkles,
  MessageSquare,
  Users,
  ArrowLeftRight,
  Trophy,
  Globe,
  Mail,
  Tv,
  Settings,
  Wallet,
  Heart,
  Briefcase,
} from 'lucide-react';

type Tab =
  | 'command'
  | 'contacts'
  | 'squad'
  | 'transfers'
  | 'matchday'
  | 'table'
  | 'continental'
  | 'inbox';

const SAVE_KEY = 'pax_football_save_v6';
const SETTINGS_KEY = 'pax_football_ai_settings_v1';

const DEFAULT_SETTINGS: AISettings = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-3.5-flash-lite',
  language: 'en',
};

export default function App() {
  const [gameState, setGameState] = useState<GameState | null>(() => {
    try {
      const saved = localStorage.getItem(SAVE_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as GameState;
      // Clean up any legacy empty storylines/news items from earlier saves
      parsed.storylines = (parsed.storylines ?? []).filter(
        (s) => Boolean(s?.title?.trim() || s?.summary?.trim())
      );
      parsed.news = (parsed.news ?? []).filter(
        (n) => Boolean(n?.headline?.trim() || n?.body?.trim())
      );
      parsed.inbox = (parsed.inbox ?? []).filter(
        (m) => Boolean(m?.subject?.trim() || m?.body?.trim())
      );
      // Backfill contracts (1-5y), skill-compatible wages, and Free Agents pool for existing saves
      if (!parsed.freeAgents || parsed.freeAgents.length === 0) {
        parsed.freeAgents = createInitialFreeAgents();
      }
      for (const c of Object.values(parsed.clubs ?? {})) {
        const cCountry = leagueToCountry(c.leagueId);
        for (const p of c.players) {
          if (p.contractYears === undefined) {
            p.contractYears = defaultContractYears(`${c.id}_${p.name}`, p.age, p.rating);
          }
          if (!p.nationality) p.nationality = cCountry;
          if (!p.wageK || p.wageK < 5) {
            p.wageK = fairWeeklyWageK(p.rating, p.age);
          }
        }
      }
      if (parsed.clubs?.[parsed.userClubId]) {
        const uClub = parsed.clubs[parsed.userClubId];
        // One-time repair for the Timo Peters -> Arsenal sale that was mislogged as an incoming PSV signing
        const badTr = (parsed.transferHistory ?? []).find(
          (tr) =>
            tr.type === 'in' &&
            tr.playerName.toLowerCase() === 'timo peters' &&
            tr.otherClubName.toLowerCase().includes('psv')
        );
        if (badTr) {
          badTr.type = 'out';
          badTr.otherClubName = 'Arsenal FC';
          const tpIdx = uClub.players.findIndex((p) => p.name.toLowerCase() === 'timo peters');
          if (tpIdx !== -1) {
            const [soldTp] = uClub.players.splice(tpIdx, 1);
            const arsenal = parsed.clubs['arsenal'];
            if (arsenal && !arsenal.players.some((p) => p.id === soldTp.id)) {
              arsenal.players.push({ ...soldTp, isStarter: false, listedForSale: false, askingPriceM: undefined });
            }
            if (soldTp.isStarter) {
              const sub = uClub.players.find((p) => !p.isStarter && p.suspendedWeeks === 0 && p.injuredWeeks === 0);
              if (sub) sub.isStarter = true;
            }
          }
          parsed.incomingOffers = (parsed.incomingOffers ?? []).map((o) =>
            o.playerName.toLowerCase() === 'timo peters' && o.status === 'pending'
              ? { ...o, status: 'completed' as const }
              : o
          );
        }
        replaceUnavailableStarters(uClub);
        if (!parsed.clubStaff) {
          parsed.clubStaff = createInitialClubStaff(uClub.reputation);
        }
        if (!parsed.staffMarket) {
          parsed.staffMarket = createInitialStaffMarket();
        }
        if (!parsed.threads?.psych_chief) {
          parsed.threads = {
            ...(parsed.threads ?? {}),
            psych_chief: {
              id: 'psych_chief',
              contactId: 'psych_chief',
              contactName: 'Dr. Helena Vasconcelos',
              role: `Sports Psychologist (${uClub.shortName})`,
              clubId: uClub.id,
              clubName: uClub.name,
              category: 'psychologist',
              personality: PSYCHOLOGIST_PERSONALITY,
              relationship: 55,
              mood: 'Helpful',
              lastUpdatedWeek: parsed.week ?? 1,
              messages: [
                {
                  id: 'm_init_psych_bf',
                  week: parsed.week ?? 1,
                  sender: 'contact',
                  text: `Hello ${parsed.managerName}! I'm Dr. Helena Vasconcelos, Sports Psychologist at ${uClub.name}. Reach out anytime to manage dressing room stress, rebuild confidence, or prep the squad mentally.`,
                },
              ],
            },
          };
        }
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [aiSettings, setAiSettings] = useState<AISettings>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      if (!saved) return DEFAULT_SETTINGS;
      const parsed = JSON.parse(saved) as AISettings;
      if (
        parsed.provider === 'gemini' &&
        (parsed.model === 'gemini-2.5-flash' ||
          parsed.model === 'gemini-2.5-flash-lite' ||
          parsed.model === 'gemini-2.0-flash')
      ) {
        return { ...parsed, model: 'gemini-3.5-flash-lite' };
      }
      return parsed;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [activeTab, setActiveTab] = useState<Tab>('command');
  const [activeThreadId, setActiveThreadId] = useState<string | null>('scout_chief');
  const [showSettings, setShowSettings] = useState(false);
  const [isAdjudicating, setIsAdjudicating] = useState(false);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [isAnsweringPress, setIsAnsweringPress] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chatErrorMsg, setChatErrorMsg] = useState<string | null>(null);
  const [pressErrorMsg, setPressErrorMsg] = useState<string | null>(null);
  const [liveSession, setLiveSession] = useState<LiveMatchSession | null>(null);

  useEffect(() => {
    // Clean up legacy save keys so localStorage never fills up
    try {
      for (const oldKey of [
        'pax_football_save_v1',
        'pax_football_save_v2',
        'pax_football_save_v3',
        'pax_football_save_v4',
        'pax_football_save_v5',
      ]) {
        localStorage.removeItem(oldKey);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (gameState) {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(gameState));
      } catch (err) {
        console.warn('Could not persist save to localStorage (quota exceeded):', err);
      }
    }
  }, [gameState]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(aiSettings));
    } catch {
      // ignore
    }
  }, [aiSettings]);

  const handleStartCareer = (clubId: string, managerName: string) => {
    const fresh = createNewGame(clubId, managerName, aiSettings.language ?? 'en');
    setGameState(fresh);
    setActiveTab('command');
    setErrorMsg(null);
  };

  const handleResetCareer = () => {
    localStorage.removeItem(SAVE_KEY);
    setGameState(null);
    setShowSettings(false);
    setErrorMsg(null);
  };

  if (!gameState) {
    return (
      <ClubSelect
        aiSettings={aiSettings}
        onUpdateSettings={setAiSettings}
        onStartCareer={handleStartCareer}
      />
    );
  }

  const userClub = gameState.clubs[gameState.userClubId];
  const rank = getClubRank(gameState.clubs, userClub.id);
  const unreadCount = gameState.inbox.filter((m) => !m.read).length;

  const handleSubmitDirectives = async (directives: string[]) => {
    setErrorMsg(null);
    setIsAdjudicating(true);
    try {
      const result = await adjudicateDirectives(gameState, directives, aiSettings);
      const updated = applyAIAdjudication(gameState, directives, result);
      setGameState(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to adjudicate directives.');
    } finally {
      setIsAdjudicating(false);
    }
  };

  const commitFinishedLiveSession = (finished: LiveMatchSession) => {
    const currentLang = aiSettings.language ?? 'en';
    let updated = finalizeLiveMatch(gameState, finished, currentLang);
    if (!finished.isContinental) {
      updated = runWeeklyWorldPulse(updated, currentLang);
    }
    markFixtureWatched(finished.fixtureId);
    setLiveSession(null);
    setGameState(updated);
  };

  const handleStepLiveMinute = () => {
    if (!liveSession) return;
    const next = stepLiveMatchMinute(liveSession, gameState);
    if (next.minute >= 90) {
      commitFinishedLiveSession(next);
    } else {
      setLiveSession(next);
    }
  };

  const handleSkipLiveToFT = () => {
    if (!liveSession) return;
    let cur = liveSession;
    while (cur.minute < 90) {
      cur = stepLiveMatchMinute(cur, gameState);
    }
    commitFinishedLiveSession(cur);
  };

  const handleLiveSub = (outId: string, inId: string) => {
    if (!liveSession) return;
    const outP = userClub.players.find((p) => p.id === outId);
    const inP = userClub.players.find((p) => p.id === inId);
    if (!outP || !inP) return;
    setLiveSession((prev) =>
      prev ? applyLiveSessionSub(prev, userClub.id, outId, inId, outP.name, inP.name) : prev
    );
  };

  const handleUpdateLiveTactics = (tactics: Tactics) => {
    setLiveSession((prev) => {
      if (!prev) return prev;
      const isHome = prev.homeClubId === gameState.userClubId;
      return isHome
        ? { ...prev, liveHomeTactics: tactics }
        : { ...prev, liveAwayTactics: tactics };
    });
  };

  const handlePlayMatchweek = () => {
    if (liveSession) {
      setActiveTab('matchday');
      return;
    }
    // Enforce mandatory post-match press conference from the last played match before kicking off another
    const pendingPress = gameState.lastMatchFixtureId
      ? gameState.fixtures.find(
          (f) => f.id === gameState.lastMatchFixtureId && f.played && !f.pressConferenceDone
        )
      : undefined;
    if (pendingPress) {
      markFixtureWatched(pendingPress.id);
      setActiveTab('matchday');
      return;
    }

    // Block kickoff if the user has fewer than 11 starters selected
    const startersSelected = userClub.players.filter((p) => p.isStarter).length;
    if (startersSelected < 11) {
      setErrorMsg(
        lang === 'pt-BR'
          ? `Você só tem ${startersSelected}/11 titulares escalados! Complete o time titular em Elenco & Táticas antes de iniciar a partida.`
          : `You only have ${startersSelected}/11 starters selected! Fill your starting XI in Squad & Tactics before kicking off.`
      );
      setActiveTab('squad');
      return;
    }

    const session = startLiveMatchSession(gameState, false);
    if (session) {
      setLiveSession(session);
      setActiveTab('matchday');
      return;
    }

    const currentLang = aiSettings.language ?? 'en';
    const updated = runWeeklyWorldPulse(simulateMatchweek(gameState, currentLang), currentLang);
    setGameState(updated);
    setActiveTab('matchday');
  };

  const handlePlayContinental = () => {
    if (liveSession) {
      setActiveTab('matchday');
      return;
    }
    const startersSelected = userClub.players.filter((p) => p.isStarter).length;
    if (startersSelected < 11) {
      setErrorMsg(
        lang === 'pt-BR'
          ? `Você só tem ${startersSelected}/11 titulares escalados! Complete o time titular em Elenco & Táticas antes de iniciar a partida.`
          : `You only have ${startersSelected}/11 starters selected! Fill your starting XI in Squad & Tactics before kicking off.`
      );
      setActiveTab('squad');
      return;
    }
    const session = startLiveMatchSession(gameState, true);
    if (session) {
      setLiveSession(session);
      setActiveTab('matchday');
      return;
    }
    const updated = playUserContinentalRound(gameState, aiSettings.language ?? 'en');
    setGameState(updated);
    setActiveTab('matchday');
  };

  const handleAdvanceSeason = () => {
    const updated = advanceToNextSeason(gameState);
    setGameState(updated);
    setActiveTab('command');
  };

  const handleToggleStarter = (playerId: string) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const club = prev.clubs[prev.userClubId];
      const target = club.players.find((p) => p.id === playerId);
      if (!target) return prev;

      const currentStarters = club.players.filter((p) => p.isStarter).length;
      if (!target.isStarter && (currentStarters >= 11 || target.suspendedWeeks > 0 || target.injuredWeeks > 0)) {
        return prev; // Already 11 starters or player is suspended/injured
      }

      const nextPlayers = club.players.map((p) =>
        p.id === playerId ? { ...p, isStarter: !p.isStarter } : p
      );
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [club.id]: { ...club, players: nextPlayers },
        },
      };
    });
  };

  const handleSwapPlayers = (playerAId: string, playerBId: string) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const club = prev.clubs[prev.userClubId];
      const pA = club.players.find((p) => p.id === playerAId);
      const pB = club.players.find((p) => p.id === playerBId);
      if (!pA || !pB) return prev;

      const nextPlayers = club.players.map((p) => {
        if (p.id === playerAId) return { ...p, isStarter: pB.isStarter };
        if (p.id === playerBId) return { ...p, isStarter: pA.isStarter };
        return p;
      });
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [club.id]: { ...club, players: nextPlayers },
        },
      };
    });
  };

  const handleUpdateTactics = (tactics: Tactics) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const club = prev.clubs[prev.userClubId];
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [club.id]: { ...club, tactics },
        },
      };
    });
  };

  const handleMarkAllRead = () => {
    setGameState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        inbox: prev.inbox.map((m) => ({ ...m, read: true })),
      };
    });
  };

  const handleSelectThread = (thread: ConversationThread) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const existing = prev.threads?.[thread.id];
      return {
        ...prev,
        threads: {
          ...(prev.threads ?? {}),
          [thread.id]: existing ? { ...existing, hasUnread: false } : { ...thread, hasUnread: false },
        },
      };
    });
    setActiveThreadId(thread.id);
    setChatErrorMsg(null);
  };

  const handleSendContactMessage = async (thread: ConversationThread, message: string) => {
    setChatErrorMsg(null);
    setIsSendingChat(true);
    try {
      const result = await sendContactMessage(gameState, thread, message, aiSettings);
      const updated = applyContactReply(gameState, thread, message, result);
      setGameState(updated);
      setActiveThreadId(thread.id);
    } catch (err) {
      setChatErrorMsg(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleMessageManager = (clubId: string) => {
    const c = gameState.clubs[clubId];
    if (!c) return;
    const id = `mgr_${c.id}`;
    const existing = gameState.threads?.[id];
    const isRival = userClub.rivals.includes(c.id);
    const thread: ConversationThread = existing ?? {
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
      lastUpdatedWeek: gameState.week,
    };
    handleSelectThread(thread);
    setActiveTab('contacts');
  };

  const handleTalkToPlayer = (playerId: string) => {
    const p = userClub.players.find((pl) => pl.id === playerId);
    if (!p) return;
    const id = `plr_${p.id}`;
    const existing = gameState.threads?.[id];
    const thread: ConversationThread = existing ?? {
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
      lastUpdatedWeek: gameState.week,
    };
    handleSelectThread(thread);
    setActiveTab('contacts');
  };

  const handleNegotiateAgent = (clubId: string, playerId: string) => {
    const c = gameState.clubs[clubId];
    const p = c?.players.find((pl) => pl.id === playerId);
    if (!c || !p) return;
    const id = `agt_${p.id}`;
    const existing = gameState.threads?.[id];
    const thread: ConversationThread = existing ?? {
      id,
      contactId: id,
      contactName: `${p.name} (Agent)`,
      role: `Agent for ${p.name} (${c.shortName}, £${p.valueM}M)`,
      clubId: c.id,
      clubName: c.name,
      category: 'agent',
      personality: getAgentPersonality(p.name),
      relationship: 5,
      mood: 'Open to talk',
      messages: [],
      lastUpdatedWeek: gameState.week,
    };
    handleSelectThread(thread);
    setActiveTab('contacts');
  };

  const handleAnswerPress = async (fixtureId: string, question: string, answer: string) => {
    setPressErrorMsg(null);
    setIsAnsweringPress(true);
    try {
      const result = await adjudicatePressConference(
        gameState,
        fixtureId,
        question,
        answer,
        aiSettings
      );
      const updated = applyPressConferenceResult(gameState, fixtureId, question, answer, result);
      setGameState(updated);
    } catch (err) {
      setPressErrorMsg(err instanceof Error ? err.message : 'Failed to process press conference.');
    } finally {
      setIsAnsweringPress(false);
    }
  };

  const lang = aiSettings.language ?? 'en';
  const unreadChatsCount = Object.values(gameState.threads ?? {}).filter((th) => th.hasUnread).length;

  const navItems: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'command', label: t(lang, 'nav_command'), icon: <Sparkles className="w-4 h-4" /> },
    {
      id: 'contacts',
      label: t(lang, 'nav_contacts'),
      icon: <MessageSquare className="w-4 h-4" />,
      badge: unreadChatsCount > 0 ? unreadChatsCount : undefined,
    },
    { id: 'squad', label: t(lang, 'nav_squad'), icon: <Users className="w-4 h-4" /> },
    { id: 'transfers', label: t(lang, 'nav_transfers'), icon: <ArrowLeftRight className="w-4 h-4" /> },
    { id: 'matchday', label: t(lang, 'nav_matchday'), icon: <Tv className="w-4 h-4" /> },
    { id: 'table', label: t(lang, 'nav_table'), icon: <Trophy className="w-4 h-4" /> },
    { id: 'continental', label: t(lang, 'nav_continental'), icon: <Globe className="w-4 h-4" /> },
    {
      id: 'inbox',
      label: t(lang, 'nav_inbox'),
      icon: <Mail className="w-4 h-4" />,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Status Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-900/85 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ClubBadge club={userClub} size="md" />
            <div>
              <div className="font-bold text-sm flex items-center gap-2">
                {userClub.name}
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400">
                  #{rank} {gameState.leagues[gameState.userLeagueId]?.shortName ?? 'PL'}
                </span>
              </div>
              <div className="text-xs text-slate-400">
                {gameState.managerName} • {t(lang, 'week')} {Math.min(gameState.week, gameState.maxWeeks)}/{gameState.maxWeeks}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-slate-400">{t(lang, 'budget')}:</span>
              <span className="font-mono font-bold text-emerald-400">£{userClub.budgetM}M</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              <span className="text-slate-400">{t(lang, 'morale')}:</span>
              <span className="font-mono font-bold">{userClub.morale}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Briefcase
                className={`w-3.5 h-3.5 ${
                  userClub.boardConfidence <= 30 ? 'text-rose-400 animate-pulse' : 'text-sky-400'
                }`}
              />
              <span className="text-slate-400">{t(lang, 'board')}:</span>
              <span
                className={`font-mono font-bold ${
                  userClub.boardConfidence <= 30 ? 'text-rose-400' : ''
                }`}
              >
                {userClub.boardConfidence}
              </span>
            </div>

            <div className="flex items-center bg-slate-950 rounded-lg border border-slate-700 p-0.5 text-[11px] font-bold">
              <button
                onClick={() => setAiSettings((s) => ({ ...s, language: 'en' }))}
                className={`px-2 py-1 rounded cursor-pointer ${
                  lang === 'en' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => setAiSettings((s) => ({ ...s, language: 'pt-BR' }))}
                className={`px-2 py-1 rounded cursor-pointer ${
                  lang === 'pt-BR' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                PT-BR
              </button>
            </div>

            <button
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {aiSettings.provider === 'demo' || !aiSettings.apiKey
                  ? t(lang, 'demo_mode')
                  : aiSettings.provider.toUpperCase()}
              </span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto border-t border-slate-800/60">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-emerald-400 text-emerald-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.icon}
                {item.label}
                {item.badge !== undefined && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-500 text-slate-950">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1">
        {gameState.unemployed ? (
          <UnemployedScreen
            state={gameState}
            language={lang}
            onAcceptJob={(clubId) => {
              setGameState((prev) => (prev ? acceptJobOffer(prev, clubId, lang) : prev));
              setActiveTab('command');
            }}
            onAdvanceWeek={() => {
              setGameState((prev) => {
                if (!prev) return prev;
                if (prev.week > prev.maxWeeks) {
                  const nextSeason = advanceToNextSeason(prev);
                  return runWeeklyWorldPulse(nextSeason, lang);
                }
                const simmed = simulateMatchweek(prev);
                return runWeeklyWorldPulse(simmed, lang);
              });
            }}
          />
        ) : (
          <>
        {activeTab === 'command' && (
          <CommandDesk
            state={gameState}
            aiSettings={aiSettings}
            isAdjudicating={isAdjudicating}
            errorMsg={errorMsg}
            onSubmitDirectives={handleSubmitDirectives}
            onPlayMatchweek={handlePlayMatchweek}
            onPlayContinental={handlePlayContinental}
            onAdvanceSeason={handleAdvanceSeason}
            onMessageManager={handleMessageManager}
          />
        )}
        {activeTab === 'contacts' && (
          <ContactsHub
            state={gameState}
            aiSettings={aiSettings}
            activeThreadId={activeThreadId}
            onSelectThread={handleSelectThread}
            onSendMessage={handleSendContactMessage}
            onCompleteNegotiatedTransfer={(fromClubId, playerId, feeM, threadId) =>
              setGameState((prev) =>
                prev
                  ? completeNegotiatedTransfer(prev, fromClubId, playerId, feeM, threadId, lang)
                  : prev
              )
            }
            isSending={isSendingChat}
            errorMsg={chatErrorMsg}
          />
        )}
        {activeTab === 'squad' && (
          <SquadTactics
            club={userClub}
            language={lang}
            modifiers={gameState.modifiers}
            clubStaff={gameState.clubStaff ?? createInitialClubStaff(userClub.reputation)}
            staffMarket={gameState.staffMarket ?? createInitialStaffMarket()}
            savedFormations={gameState.savedFormations ?? []}
            onToggleStarter={handleToggleStarter}
            onSwapPlayers={handleSwapPlayers}
            onUpdateTactics={handleUpdateTactics}
            onSaveFormationPreset={(name, overwriteId) => {
              setGameState((prev) => {
                if (!prev) return prev;
                const c = prev.clubs[prev.userClubId];
                const orderedIds = getAvailableLineup(c).map((p) => p.id);
                const existing = prev.savedFormations ?? [];
                const preset = {
                  id: overwriteId ?? `preset_${Date.now()}`,
                  name,
                  formation: c.tactics.formation,
                  mentality: c.tactics.mentality,
                  pressing: c.tactics.pressing,
                  customPositions: c.tactics.customPositions?.map(
                    (pt) => [...pt] as [number, number]
                  ),
                  lineupOrder: orderedIds,
                };
                const nextSaved = overwriteId
                  ? existing.map((p) => (p.id === overwriteId ? preset : p))
                  : [preset, ...existing].slice(0, 12);
                return {
                  ...prev,
                  savedFormations: nextSaved,
                };
              });
            }}
            onLoadFormationPreset={(presetId) => {
              setGameState((prev) => {
                if (!prev) return prev;
                const preset = (prev.savedFormations ?? []).find((p) => p.id === presetId);
                if (!preset) return prev;
                const c = prev.clubs[prev.userClubId];
                const desiredSet = new Set(preset.lineupOrder);
                // Mark preset players as starters (skipping any suspended/injured), then fill up to 11
                const nextPlayers = c.players.map((p) => ({
                  ...p,
                  isStarter:
                    desiredSet.has(p.id) && p.suspendedWeeks === 0 && p.injuredWeeks === 0,
                }));
                let count = nextPlayers.filter((p) => p.isStarter).length;
                if (count < 11) {
                  const availSubs = nextPlayers
                    .filter((p) => !p.isStarter && p.suspendedWeeks === 0 && p.injuredWeeks === 0)
                    .sort((a, b) => b.rating - a.rating);
                  for (const s of availSubs) {
                    if (count >= 11) break;
                    s.isStarter = true;
                    count++;
                  }
                }
                const nextLineupOrder = preset.lineupOrder.map((id) => {
                  const found = nextPlayers.find((p) => p.id === id && p.isStarter);
                  return found ? found.id : '';
                });
                const usedIds = new Set(nextLineupOrder.filter(Boolean));
                const extras = nextPlayers.filter((p) => p.isStarter && !usedIds.has(p.id));
                let eIdx = 0;
                const finalOrder = nextLineupOrder.map((id) => id || extras[eIdx++]?.id || '').filter(Boolean);

                return {
                  ...prev,
                  clubs: {
                    ...prev.clubs,
                    [c.id]: {
                      ...c,
                      players: nextPlayers,
                      tactics: {
                        formation: preset.formation,
                        mentality: preset.mentality,
                        pressing: preset.pressing,
                        customPositions: preset.customPositions?.map(
                          (pt) => [...pt] as [number, number]
                        ),
                        lineupOrder: finalOrder,
                      },
                    },
                  },
                };
              });
            }}
            onDeleteFormationPreset={(presetId) => {
              setGameState((prev) =>
                prev
                  ? {
                      ...prev,
                      savedFormations: (prev.savedFormations ?? []).filter((p) => p.id !== presetId),
                    }
                  : prev
              );
            }}
            onTalkToPlayer={handleTalkToPlayer}
            onOpenStaffChat={(threadId) => {
              setActiveThreadId(threadId);
              setActiveTab('contacts');
            }}
            onHireStaff={(candidateId) => {
              const res = hireStaffMember(gameState, candidateId, lang);
              if (res.ok) setGameState(res.state);
              return res;
            }}
            onFireStaff={(staffId) => {
              const res = fireStaffMember(gameState, staffId, lang);
              if (res.ok) setGameState(res.state);
              return res;
            }}
            onRenewContract={(playerId, years, wageK) => {
              const res = renewPlayerContract(gameState, playerId, years, wageK, lang);
              if (res.accepted) setGameState(res.state);
              return res;
            }}
          />
        )}
        {activeTab === 'transfers' && (
          <TransfersHub
            state={gameState}
            language={lang}
            onSubmitBid={(fromClubId, playerId, feeM) =>
              setGameState((prev) =>
                prev ? evaluateTransferBid(prev, fromClubId, playerId, feeM) : prev
              )
            }
            onCompleteBid={(bidId, finalFeeM) =>
              setGameState((prev) =>
                prev ? completeTransferBid(prev, bidId, finalFeeM) : prev
              )
            }
            onToggleListing={(playerId, askingPriceM) =>
              setGameState((prev) => (prev ? toggleListPlayer(prev, playerId, askingPriceM) : prev))
            }
            onRespondOffer={(offerId, action, counterM) => {
              const res = respondToOffer(gameState, offerId, action, counterM, lang);
              setGameState(res.state);
              return res.message;
            }}
            onOpenManagerChat={handleMessageManager}
            onNegotiateAgent={handleNegotiateAgent}
            onSignFreeAgent={(playerId, years, wageK, bonusM) => {
              const res = signFreeAgent(gameState, playerId, years, wageK, bonusM, lang);
              if (res.accepted) setGameState(res.state);
              return res;
            }}
          />
        )}
        {activeTab === 'matchday' && (
          <MatchdayView
            state={gameState}
            liveSession={liveSession}
            language={lang}
            isAnsweringPress={isAnsweringPress}
            pressError={pressErrorMsg}
            onContinue={() => setActiveTab('command')}
            onUpdateTactics={handleUpdateLiveTactics}
            onStepLiveMinute={handleStepLiveMinute}
            onSkipLiveToFT={handleSkipLiveToFT}
            onLiveSub={handleLiveSub}
            onMakeSub={(fixtureId, outId, inId, min) =>
              setGameState((prev) =>
                prev ? applyInMatchSubstitution(prev, fixtureId, outId, inId, min) : prev
              )
            }
            onAnswerPress={handleAnswerPress}
          />
        )}
        {activeTab === 'table' && (
          <LeagueTable
            state={gameState}
            language={lang}
            onMessageManager={handleMessageManager}
            onNegotiateAgent={handleNegotiateAgent}
          />
        )}
        {activeTab === 'continental' && (
          <ContinentalView state={gameState} onMessageManager={handleMessageManager} />
        )}
        {activeTab === 'inbox' && (
          <InboxNews
            state={gameState}
            language={lang}
            onMarkAllRead={handleMarkAllRead}
            onOpenThread={(threadId) => {
              setActiveThreadId(threadId);
              setActiveTab('contacts');
            }}
          />
        )}
          </>
        )}
      </main>

      {showSettings && (
        <SettingsModal
          aiSettings={aiSettings}
          state={gameState}
          onUpdateSettings={setAiSettings}
          onResetCareer={handleResetCareer}
          onImportSave={(s) => {
            setGameState(s);
            setActiveTab('command');
            setShowSettings(false);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
