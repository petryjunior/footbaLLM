import React, { useEffect, useMemo, useState } from 'react';
import { Formation, GameState, Language, MatchEvent, Mentality, Pressing, Tactics } from '../types/game';
import { LiveMatchSession } from '../engine/simulation';
import { LiveMatchPitch } from './LiveMatchPitch';
import { TacticsPitchBoard } from './TacticsPitchBoard';
import { ClubBadge } from './ClubBadge';
import { getClubMetadata } from '../data/clubMetadata';
import { getPressConferenceQuestion, t } from '../i18n';
import { effectBadgeClass } from '../utils/effectStyles';
import {
  Trophy,
  Zap,
  ArrowRight,
  Play,
  Pause,
  FastForward,
  RotateCcw,
  ArrowLeftRight,
  Star,
  Mic,
  Loader2,
  Sliders,
  MapPin,
  Users,
} from 'lucide-react';

const FORMATIONS: Formation[] = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2', '3-4-3'];
const MENTALITIES: Mentality[] = [
  'Ultra-Defensive',
  'Defensive',
  'Balanced',
  'Attacking',
  'All-Out Attack',
];
const PRESSING: Pressing[] = ['Low Block', 'Mid Block', 'High Press', 'Gegenpress'];

/** Fixtures the user has already watched to full time (so reopening the tab doesn't replay them). */
const watchedFixtures = new Set<string>();
export const markFixtureWatched = (id: string) => {
  watchedFixtures.add(id);
};

interface MatchdayViewProps {
  state: GameState;
  liveSession: LiveMatchSession | null;
  language: Language;
  isAnsweringPress: boolean;
  pressError: string | null;
  onContinue: () => void;
  onUpdateTactics: (tactics: Tactics) => void;
  onStepLiveMinute: () => void;
  onStartSecondHalf: () => void;
  onFinalizeLiveMatch: () => void;
  onSkipLiveToFT: () => void;
  onLiveSub: (outPlayerId: string, inPlayerId: string) => void;
  onMakeSub: (fixtureId: string, outPlayerId: string, inPlayerId: string, minute: number) => void;
  onAnswerPress: (fixtureId: string, question: string, answer: string) => Promise<void>;
}

export const MatchdayView: React.FC<MatchdayViewProps> = ({
  state,
  liveSession,
  language,
  isAnsweringPress,
  pressError,
  onContinue,
  onUpdateTactics,
  onStepLiveMinute,
  onStartSecondHalf,
  onFinalizeLiveMatch,
  onSkipLiveToFT,
  onLiveSub,
  onMakeSub,
  onAnswerPress,
}) => {
  const lastFixture = state.fixtures.find((f) => f.id === state.lastMatchFixtureId);

  const [replayMinute, setReplayMinute] = useState<number>(90);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [halftimePaused, setHalftimePaused] = useState<boolean>(false);
  const [subsUsedLocal, setSubsUsedLocal] = useState<number>(0);
  const [subbedOutIdsLocal, setSubbedOutIdsLocal] = useState<string[]>([]);
  const [subbedInIdsLocal, setSubbedInIdsLocal] = useState<string[]>([]);
  const [showTacticsScreen, setShowTacticsScreen] = useState<boolean>(false);
  const [subNotice, setSubNotice] = useState<string | null>(null);
  const [redCardBanner, setRedCardBanner] = useState<string | null>(null);
  const [pausedRedCount, setPausedRedCount] = useState<number>(0);
  const [goalBanner, setGoalBanner] = useState<{
    clubId: string;
    playerName: string;
    assistName?: string;
    minuteLabel: string;
    homeGoals: number;
    awayGoals: number;
  } | null>(null);
  const [whistleBanner, setWhistleBanner] = useState<'ht' | 'ft' | null>(null);
  const [celebratedGoalCount, setCelebratedGoalCount] = useState<number>(0);
  const [pendingGoalAnim, setPendingGoalAnim] = useState<MatchEvent | null>(null);
  const [pressDraft, setPressDraft] = useState<string>('');
  const [pressModalDismissed, setPressModalDismissed] = useState<boolean>(false);

  const isLiveMode = !!liveSession;
  const minute = isLiveMode ? liveSession.minute : replayMinute;
  const activeHalf: 1 | 2 = isLiveMode ? (liveSession.half ?? (minute > 45 ? 2 : 1)) : minute > 45 ? 2 : 1;
  const addedMinute = isLiveMode ? (liveSession.addedMinute ?? 0) : 0;
  const subsUsed = isLiveMode ? liveSession.subsUsed : subsUsedLocal;
  const subbedOutIds = isLiveMode ? liveSession.homeSubbedOutIds : subbedOutIdsLocal;
  const subbedInIds = isLiveMode ? liveSession.homeSubbedInIds : subbedInIdsLocal;

  // Reset controls whenever a new live session starts
  useEffect(() => {
    if (liveSession && liveSession.minute === 0) {
      setIsPlaying(true);
      setHalftimePaused(false);
      setShowTacticsScreen(false);
      setSubNotice(null);
      setRedCardBanner(null);
      setPausedRedCount(0);
      setGoalBanner(null);
      setWhistleBanner(null);
      setPendingGoalAnim(null);
      setCelebratedGoalCount(0);
      setPressDraft('');
      setPressModalDismissed(false);
    }
  }, [liveSession?.fixtureId]);

  // Reset replay state when switching to a finalized fixture
  useEffect(() => {
    if (liveSession) return;
    const alreadyWatched = !!state.lastMatchFixtureId && watchedFixtures.has(state.lastMatchFixtureId);
    setReplayMinute(alreadyWatched ? 90 : 0);
    setIsPlaying(!alreadyWatched);
    setHalftimePaused(alreadyWatched);
    setSubsUsedLocal(0);
    setSubbedOutIdsLocal([]);
    setSubbedInIdsLocal([]);
    setShowTacticsScreen(false);
    setSubNotice(null);
    setGoalBanner(null);
    setWhistleBanner(null);
    setPendingGoalAnim(null);
    setCelebratedGoalCount(alreadyWatched ? 999 : 0);
    setPressDraft('');
    setPressModalDismissed(false);
  }, [state.lastMatchFixtureId, liveSession === null]);

  const resumeMatch = () => {
    if (isLiveMode && liveSession.whistle === 'ht') {
      setWhistleBanner(null);
      onStartSecondHalf();
    }
    setIsPlaying(true);
  };

  // Half-Time Whistle: pause & show whistle banner (timer lives in its own effect so halftimePaused never cancels it!)
  useEffect(() => {
    if (!isLiveMode || liveSession.whistle !== 'ht' || halftimePaused || pendingGoalAnim || goalBanner) {
      return;
    }
    setIsPlaying(false);
    setHalftimePaused(true);
    setWhistleBanner('ht');
  }, [isLiveMode, liveSession?.whistle, halftimePaused, pendingGoalAnim, goalBanner]);

  // Full-Time Whistle: pause & show whistle banner before finalizing
  useEffect(() => {
    if (!isLiveMode || liveSession.whistle !== 'ft' || pendingGoalAnim || goalBanner) {
      return;
    }
    setIsPlaying(false);
    setWhistleBanner('ft');
  }, [isLiveMode, liveSession?.whistle, pendingGoalAnim, goalBanner]);

  // Auto-dismiss whistle banners cleanly after ~2.2-2.4s without being cancelled by state updates
  useEffect(() => {
    if (!whistleBanner) return;
    if (whistleBanner === 'ht') {
      const tId = window.setTimeout(() => {
        setWhistleBanner((cur) => (cur === 'ht' ? null : cur));
      }, 2200);
      return () => window.clearTimeout(tId);
    }
    const tId = window.setTimeout(() => {
      setWhistleBanner(null);
      onFinalizeLiveMatch();
    }, 2400);
    return () => window.clearTimeout(tId);
  }, [whistleBanner]);

  // Pause automatically whenever a player is sent off so the manager can adjust tactics/subs!
  useEffect(() => {
    if (!isLiveMode) return;
    if (liveSession.reds.length > pausedRedCount) {
      setPausedRedCount(liveSession.reds.length);
      setIsPlaying(false);
      const latestRed = liveSession.reds[liveSession.reds.length - 1];
      const redClub = state.clubs[latestRed.clubId];
      const redPlayer = redClub?.players.find((p) => p.id === latestRed.playerId);
      const isUserRed = latestRed.clubId === state.userClubId;
      setRedCardBanner(
        language === 'pt-BR'
          ? isUserRed
            ? `CARTÃO VERMELHO (${liveSession.minute}')! ${redPlayer?.name ?? 'Jogador'} foi expulso — seu time está com ${11 - (liveSession.homeClubId === state.userClubId ? liveSession.homeSentOffIds.length : liveSession.awaySentOffIds.length)} em campo. Ajuste sua formação ou faça substituições!`
            : `CARTÃO VERMELHO (${liveSession.minute}')! ${redPlayer?.name ?? 'Jogador'} (${redClub?.shortName ?? ''}) foi expulso — aproveite a vantagem numérica!`
          : isUserRed
          ? `RED CARD (${liveSession.minute}')! ${redPlayer?.name ?? 'Player'} sent off — adjust your formation or make a substitution!`
          : `RED CARD (${liveSession.minute}')! ${redPlayer?.name ?? 'Player'} (${redClub?.shortName ?? ''}) sent off — adjust tactics to press your advantage!`
      );
    }
  }, [isLiveMode, liveSession?.reds.length, pausedRedCount, liveSession?.minute, state.clubs, state.userClubId, language]);

  // Pause briefly with a celebratory overlay whenever either team scores a goal!
  const visibleGoalEvents = useMemo(() => {
    const evts = isLiveMode ? liveSession.events : lastFixture?.events ?? [];
    return evts.filter((e) => e.type === 'goal' && e.minute <= minute);
  }, [isLiveMode, liveSession?.events, lastFixture?.events, minute]);

  const triggerGoalOverlay = (goalEv: MatchEvent) => {
    const homeId = isLiveMode ? liveSession.homeClubId : lastFixture?.homeClubId;
    const awayId = isLiveMode ? liveSession.awayClubId : lastFixture?.awayClubId;
    const evts = isLiveMode ? liveSession.events : lastFixture?.events ?? [];
    const goalIdx = evts.indexOf(goalEv);
    const scoredSoFar =
      goalIdx >= 0
        ? evts.slice(0, goalIdx + 1).filter((e) => e.type === 'goal')
        : evts.filter((e) => e.type === 'goal' && e.minute <= goalEv.minute);
    const hGoals = scoredSoFar.filter((e) => e.clubId === homeId).length;
    const aGoals = scoredSoFar.filter((e) => e.clubId === awayId).length;
    const minuteLabel = goalEv.addedMinute ? `${goalEv.minute}+${goalEv.addedMinute}` : `${goalEv.minute}`;
    setPendingGoalAnim(null);
    setGoalBanner({
      clubId: goalEv.clubId,
      playerName: goalEv.playerName ?? 'Goal!',
      assistName: goalEv.assistName,
      minuteLabel,
      homeGoals: hGoals,
      awayGoals: aGoals,
    });
  };

  const isMatchEnded = isLiveMode ? liveSession.whistle === 'ft' : minute >= 90;

  useEffect(() => {
    if (minute <= 0 || isMatchEnded) return;
    if (visibleGoalEvents.length > celebratedGoalCount) {
      const latest = visibleGoalEvents[visibleGoalEvents.length - 1];
      setCelebratedGoalCount(visibleGoalEvents.length);
      // Let LiveMatchPitch play out the natural open-play buildup & shot into the net FIRST!
      if (isPlaying) {
        setPendingGoalAnim(latest);
      } else {
        triggerGoalOverlay(latest);
      }
    }
  }, [visibleGoalEvents, celebratedGoalCount, minute, isMatchEnded, isPlaying]);

  // Safety fallback so pendingGoalAnim can never stall if canvas is hidden or throttled
  useEffect(() => {
    if (!pendingGoalAnim) return;
    const fallbackId = window.setTimeout(() => {
      triggerGoalOverlay(pendingGoalAnim);
    }, 9000);
    return () => window.clearTimeout(fallbackId);
  }, [pendingGoalAnim]);

  useEffect(() => {
    if (!goalBanner) return;
    const tId = window.setTimeout(() => {
      setGoalBanner(null);
    }, 2300);
    return () => window.clearTimeout(tId);
  }, [goalBanner]);

  // Real-time minute ticker (Live mode) OR Replay ticker (post-match replay)
  useEffect(() => {
    if (!isPlaying || goalBanner || pendingGoalAnim || whistleBanner) return;
    const intervalMs = speed === 1 ? 1150 : speed === 2 ? 550 : 200;

    if (isLiveMode) {
      if (liveSession.whistle === 'ht' || liveSession.whistle === 'ft') return;
      const timer = window.setTimeout(() => {
        onStepLiveMinute();
      }, intervalMs);
      return () => window.clearTimeout(timer);
    }

    if (!lastFixture || minute >= 90) return;
    const timer = window.setInterval(() => {
      setReplayMinute((prev) => {
        const next = Math.min(90, prev + 1);
        if (prev < 45 && next >= 45 && !halftimePaused) {
          setIsPlaying(false);
          setHalftimePaused(true);
          return 45;
        }
        if (next >= 90) {
          setIsPlaying(false);
          return 90;
        }
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [
    isLiveMode,
    liveSession?.whistle,
    lastFixture,
    isPlaying,
    speed,
    minute,
    halftimePaused,
    goalBanner,
    pendingGoalAnim,
    whistleBanner,
    onStepLiveMinute,
  ]);

  const events = useMemo(
    () => (isLiveMode ? liveSession.events : lastFixture?.events ?? []),
    [isLiveMode, liveSession?.events, lastFixture]
  );

  if (!isLiveMode && !lastFixture) {
    return (
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-8 text-center text-slate-400">
        No matches played yet. Head to the Command Desk and kick off Matchweek 1!
      </div>
    );
  }

  const activeFixtureId = isLiveMode ? liveSession.fixtureId : lastFixture!.id;
  const activeWeek = isLiveMode ? liveSession.week : lastFixture!.week;
  const activeHomeId = isLiveMode ? liveSession.homeClubId : lastFixture!.homeClubId;
  const activeAwayId = isLiveMode ? liveSession.awayClubId : lastFixture!.awayClubId;
  const activeAppliedMods = isLiveMode
    ? liveSession.appliedModifiers
    : lastFixture!.appliedModifiers ?? [];

  const homeBaseClub = state.clubs[activeHomeId];
  const awayBaseClub = state.clubs[activeAwayId];
  // During a live match, render match-only tactics so pre-match saved tactics are never overwritten!
  const home = isLiveMode
    ? { ...homeBaseClub, tactics: liveSession.liveHomeTactics }
    : homeBaseClub;
  const away = isLiveMode
    ? { ...awayBaseClub, tactics: liveSession.liveAwayTactics }
    : awayBaseClub;
  const isContinentalLive = activeFixtureId.startsWith('cont_live_');
  const contMatchId = isContinentalLive ? activeFixtureId.replace('cont_live_', '') : null;
  const contComp =
    isContinentalLive && state.continental
      ? Object.values(state.continental).find((c) =>
          c.matches.some((m) => m.id === contMatchId)
        )
      : undefined;

  const roundResults: Array<{
    id: string;
    homeClubId: string;
    awayClubId: string;
    homeGoals?: number;
    awayGoals?: number;
  }> = isContinentalLive && contComp
    ? contComp.matches
        .filter((m) => m.scheduledWeek === activeWeek && m.played)
        .map((m) => ({
          id: m.id,
          homeClubId: m.homeClubId,
          awayClubId: m.awayClubId,
          homeGoals: m.homeGoals,
          awayGoals: m.awayGoals,
        }))
    : state.fixtures.filter(
        (f) =>
          f.week === activeWeek &&
          f.leagueId === state.userLeagueId &&
          !f.id.startsWith('cont_live_') &&
          f.played
      );

  // Synchronously detect a brand-new goal on the very first render frame (before useEffect runs)
  // so the scoreboard & timeline NEVER flash the incremented score before the ball hits the net!
  const uncelebratedGoal =
    minute > 0 && !isMatchEnded && isPlaying && visibleGoalEvents.length > celebratedGoalCount
      ? visibleGoalEvents[visibleGoalEvents.length - 1]
      : null;
  const effectivePendingGoal = pendingGoalAnim ?? uncelebratedGoal;

  // Reveal score & events strictly up to the current match minute (holding back a pending goal until the ball hits the net!)
  const visibleEvents = (isLiveMode ? events : events.filter((e) => e.minute <= minute)).filter(
    (e) =>
      !(
        effectivePendingGoal &&
        e.type === 'goal' &&
        e.minute === effectivePendingGoal.minute &&
        (e.addedMinute ?? 0) === (effectivePendingGoal.addedMinute ?? 0) &&
        e.clubId === effectivePendingGoal.clubId
      )
  );
  const rawLiveHomeGoals = isLiveMode
    ? liveSession.homeGoals
    : minute >= 90
    ? lastFixture!.homeGoals ?? 0
    : visibleEvents.filter((e) => e.type === 'goal' && e.clubId === home.id).length;
  const rawLiveAwayGoals = isLiveMode
    ? liveSession.awayGoals
    : minute >= 90
    ? lastFixture!.awayGoals ?? 0
    : visibleEvents.filter((e) => e.type === 'goal' && e.clubId === away.id).length;
  const liveHomeGoals =
    isLiveMode && effectivePendingGoal && effectivePendingGoal.clubId === home.id
      ? Math.max(0, rawLiveHomeGoals - 1)
      : rawLiveHomeGoals;
  const liveAwayGoals =
    isLiveMode && effectivePendingGoal && effectivePendingGoal.clubId === away.id
      ? Math.max(0, rawLiveAwayGoals - 1)
      : rawLiveAwayGoals;

  const isFullTime = !isLiveMode && minute >= 90;
  const isHalfTime = isLiveMode
    ? liveSession.whistle === 'ht' && !isPlaying
    : minute === 45 && !isPlaying;
  const clockLabel = addedMinute > 0 ? `${minute}+${addedMinute}'` : `${minute}'`;
  const announcedAddedTime =
    isLiveMode && activeHalf === 1 && minute === 45 && (liveSession.htAddedTime ?? 0) > 0
      ? liveSession.htAddedTime
      : isLiveMode && activeHalf === 2 && minute === 90 && (liveSession.ftAddedTime ?? 0) > 0
      ? liveSession.ftAddedTime
      : 0;

  const userIsHome = activeHomeId === state.userClubId;
  const userGoals = userIsHome ? liveHomeGoals : liveAwayGoals;
  const oppGoals = userIsHome ? liveAwayGoals : liveHomeGoals;

  const outcomeLabel = !isFullTime
    ? liveSession?.whistle === 'ft'
      ? 'FULL TIME'
      : isHalfTime
      ? 'HALF TIME'
      : `LIVE ${clockLabel}`
    : userGoals > oppGoals
    ? 'VICTORY'
    : userGoals < oppGoals
    ? 'DEFEAT'
    : 'DRAW';

  const outcomeColor = !isFullTime
    ? 'text-sky-300 bg-sky-500/15 border-sky-500/30'
    : userGoals > oppGoals
    ? 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30'
    : userGoals < oppGoals
    ? 'text-rose-400 bg-rose-500/15 border-rose-500/30'
    : 'text-amber-400 bg-amber-500/15 border-amber-500/30';

  // Live possession estimate (uses real-time liveSession possession if active!)
  const homePossession = isLiveMode
    ? liveSession.homePossessionPct
    : Math.max(
        34,
        Math.min(66, Math.round(51 + (home.reputation - away.reputation) * 0.55))
      );
  const awayPossession = 100 - homePossession;

  const homeShots = Math.round(
    (minute / 90) * (7 + liveHomeGoals * 2 + (homePossession > 50 ? 3 : 1))
  );
  const awayShots = Math.round(
    (minute / 90) * (6 + liveAwayGoals * 2 + (awayPossession > 50 ? 3 : 1))
  );

  const userClubLive = isLiveMode
    ? userIsHome
      ? home
      : away
    : state.clubs[state.userClubId];
  const isPt = language === 'pt-BR';

  // Dedicated In-Match Tactics & Substitutions Screen (similar to Elenco & Táticas!)
  if (showTacticsScreen && !isFullTime && userClubLive) {
    const sentOffSet = new Set(
      isLiveMode
        ? userIsHome
          ? liveSession.homeSentOffIds
          : liveSession.awaySentOffIds
        : []
    );
    const onPitchIds = new Set(
      isLiveMode
        ? userIsHome
          ? liveSession.homeOnPitchIds
          : liveSession.awayOnPitchIds
        : userClubLive.players
            .filter(
              (p) =>
                ((p.isStarter && !subbedOutIds.includes(p.id)) || subbedInIds.includes(p.id)) &&
                p.injuredWeeks === 0 &&
                p.suspendedWeeks === 0
            )
            .map((p) => p.id)
    );

    const liveOrder = isLiveMode
      ? userIsHome
        ? liveSession.homeOnPitchIds
        : liveSession.awayOnPitchIds
      : userClubLive.tactics.lineupOrder;

    const liveClubView = {
      ...userClubLive,
      tactics: {
        ...userClubLive.tactics,
        lineupOrder: liveOrder,
      },
      players: userClubLive.players
        .filter(
          (p) =>
            !subbedOutIds.includes(p.id) &&
            !sentOffSet.has(p.id) &&
            (onPitchIds.has(p.id) || (p.injuredWeeks === 0 && p.suspendedWeeks === 0))
        )
        .map((p) => {
          const isOn = onPitchIds.has(p.id);
          const liveFit =
            isLiveMode && liveSession?.playerStamina?.[p.id] !== undefined
              ? Math.round(liveSession.playerStamina[p.id])
              : isOn
                ? Math.max(
                    25,
                    Math.round(
                      p.fitness -
                        minute * (p.position === 'GK' ? 0.14 : p.position === 'MID' ? 0.5 : 0.43)
                    )
                  )
                : p.fitness;
          return {
            ...p,
            fitness: liveFit,
            isStarter: isOn,
          };
        }),
    };

    const handleInMatchSwap = (playerAId: string, playerBId: string) => {
      const aOn = onPitchIds.has(playerAId);
      const bOn = onPitchIds.has(playerBId);
      if (aOn === bOn) return; // Both on pitch or both on bench
      if (subsUsed >= 5) {
        setSubNotice(
          isPt
            ? 'Limite de 5 substituições já atingido nesta partida.'
            : 'You have already used all 5 substitutions in this match.'
        );
        return;
      }
      const outId = aOn ? playerAId : playerBId;
      const inId = aOn ? playerBId : playerAId;
      const outP = userClubLive.players.find((p) => p.id === outId);
      const inP = userClubLive.players.find((p) => p.id === inId);
      if (isLiveMode) {
        onLiveSub(outId, inId);
      } else if (lastFixture) {
        onMakeSub(lastFixture.id, outId, inId, Math.max(1, minute));
        setSubsUsedLocal((c) => c + 1);
        setSubbedOutIdsLocal((arr) => [...arr, outId]);
        setSubbedInIdsLocal((arr) => [...arr, inId]);
      }
      setSubNotice(
        isPt
          ? `Substituição (${Math.max(1, minute)}'): ${inP?.name ?? ''} entrou no lugar de ${outP?.name ?? ''}.`
          : `Substitution (${Math.max(1, minute)}'): ${inP?.name ?? ''} replaced ${outP?.name ?? ''}.`
      );
    };

    return (
      <div className="space-y-5">
        {/* Top In-Match Tactics Bar */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-indigo-500/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              <Sliders className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-bold text-base text-slate-100">
                {isPt ? 'Táticas e Substituições em Campo' : 'In-Match Tactics & Substitutions'}
              </h2>
              <div className="text-xs text-slate-400 font-mono">
                {home.shortName} {liveHomeGoals} - {liveAwayGoals} {away.shortName} • {minute}&apos; •{' '}
                <span className="text-emerald-400 font-bold">
                  {subsUsed}/5 {isPt ? 'substituições' : 'subs used'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowTacticsScreen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs cursor-pointer"
            >
              {isPt ? 'Voltar (Pausado)' : 'Back (Paused)'}
            </button>
            <button
              onClick={() => {
                setShowTacticsScreen(false);
                resumeMatch();
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {isHalfTime
                ? isPt
                  ? 'Confirmar e Iniciar 2º Tempo'
                  : 'Apply & Start 2nd Half'
                : isPt
                ? 'Confirmar e Retomar Jogo'
                : 'Apply & Resume Match'}
            </button>
          </div>
        </div>

        {subNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 flex items-center gap-2">
            <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
            {subNotice}
          </div>
        )}

        {/* Formation / Mentality / Pressing Controls */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                {isPt ? 'Formação' : 'Formation'}
              </label>
              <select
                value={userClubLive.tactics.formation}
                onChange={(e) =>
                  onUpdateTactics({
                    ...userClubLive.tactics,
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
                {userClubLive.tactics.formation === 'Custom' && (
                  <option value="Custom">{isPt ? 'Personalizada (Custom)' : 'Custom'}</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                {isPt ? 'Mentalidade' : 'Mentality'}
              </label>
              <select
                value={userClubLive.tactics.mentality}
                onChange={(e) =>
                  onUpdateTactics({
                    ...userClubLive.tactics,
                    mentality: e.target.value as Mentality,
                  })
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
              <label className="block text-xs text-slate-400 mb-1.5">
                {isPt ? 'Pressão' : 'Pressing'}
              </label>
              <select
                value={userClubLive.tactics.pressing}
                onChange={(e) =>
                  onUpdateTactics({
                    ...userClubLive.tactics,
                    pressing: e.target.value as Pressing,
                  })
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
        </div>

        {/* Full Interactive Pitch Board + Live Bench for Substitutions */}
        <TacticsPitchBoard
          club={liveClubView}
          language={language}
          maxStarters={Math.max(7, 11 - sentOffSet.size)}
          onUpdateTactics={onUpdateTactics}
          onSwapPlayers={handleInMatchSwap}
          onToggleStarter={() => {}}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Live Scoreboard + Playback Controls */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
              {isPt ? `Rodada ${activeWeek}` : `Matchweek ${activeWeek}`}
            </span>
            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${outcomeColor}`}>
              {outcomeLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isFullTime ? (
              <>
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setShowTacticsScreen(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  {isPt ? `Táticas e Subs (${subsUsed}/5)` : `Tactics & Subs (${subsUsed}/5)`}
                </button>
                <button
                  disabled={!!whistleBanner}
                  onClick={() => {
                    if (isPlaying) {
                      setIsPlaying(false);
                    } else {
                      resumeMatch();
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> {isPt ? 'Pausar' : 'Pause'}
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />{' '}
                      {isHalfTime
                        ? isPt
                          ? 'Iniciar 2º Tempo'
                          : 'Start 2nd Half'
                        : isPt
                        ? 'Retomar'
                        : 'Resume'}
                    </>
                  )}
                </button>
                <div className="flex items-center bg-slate-950 rounded-lg border border-slate-800 p-0.5 text-xs font-mono">
                  {([1, 2, 4] as (1 | 2 | 4)[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => setSpeed(s)}
                      className={`px-2 py-1 rounded cursor-pointer ${
                        speed === s
                          ? 'bg-slate-800 text-emerald-400 font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    if (isLiveMode) {
                      onSkipLiveToFT();
                    } else {
                      setReplayMinute(90);
                    }
                    setIsPlaying(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Skip to FT
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setReplayMinute(0);
                    setHalftimePaused(false);
                    setIsPlaying(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Replay
                </button>
                <button
                  onClick={onContinue}
                  disabled={!lastFixture?.pressConferenceDone}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {!lastFixture?.pressConferenceDone
                    ? language === 'pt-BR'
                      ? 'Responda a Coletiva Primeiro'
                      : 'Answer Press Conference First'
                    : language === 'pt-BR'
                    ? `Avançar para Rodada ${Math.min(state.week, state.maxWeeks)}`
                    : `Continue to Matchweek ${Math.min(state.week, state.maxWeeks)}`}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Score Row */}
        <div className="grid grid-cols-3 items-center text-center gap-4 py-1">
          <div className="flex flex-col items-center gap-1.5">
            <ClubBadge club={home} size="lg" />
            <div className="font-bold text-sm sm:text-base">{home.name}</div>
          </div>

          <div>
            <div className="text-4xl sm:text-5xl font-black font-mono tracking-tight">
              {liveHomeGoals} <span className="text-slate-600">-</span> {liveAwayGoals}
            </div>
            {/* Minute Progress Bar */}
            <div className="mt-2.5 max-w-[180px] mx-auto">
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-100"
                  style={{ width: `${(minute / 90) * 100}%` }}
                />
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-1 flex items-center justify-center gap-1.5">
                <span>
                  {isFullTime || liveSession?.whistle === 'ft'
                    ? isPt
                      ? 'FIM DE JOGO'
                      : 'FULL TIME'
                    : isHalfTime
                    ? isPt
                      ? `INTERVALO (${clockLabel})`
                      : `HALF TIME (${clockLabel})`
                    : clockLabel}
                </span>
                {announcedAddedTime > 0 && liveSession?.whistle !== 'ft' && liveSession?.whistle !== 'ht' && (
                  <span
                    className="px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-[10px]"
                    title={isPt ? 'Acréscimos' : 'Added stoppage time'}
                  >
                    +{announcedAddedTime}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <ClubBadge club={away} size="lg" />
            <div className="font-bold text-sm sm:text-base">{away.name}</div>
          </div>
        </div>

        {/* Venue, City & Matchday Attendance Strip */}
        {(() => {
          const homeLeague = state.leagues[home.leagueId];
          const meta = getClubMetadata(home, homeLeague);
          const stadiumName = home.stadium;
          const cityName = meta.city;
          const capacity = home.stadiumCapacity ?? meta.capacity;

          // Deterministic attendance based on club support, ticket policy, rival/continental status & fixture seed
          const isDerby = home.rivals.includes(away.id) || away.rivals.includes(home.id);
          const isCont = Boolean(isLiveMode ? liveSession.isContinental : lastFixture?.id.startsWith('cont_'));
          const ticketMod =
            home.ticketPolicy === 'low' ? 0.08 : home.ticketPolicy === 'high' ? -0.07 : 0;
          const oppPull = away.reputation >= 82 ? 0.07 : away.reputation >= 74 ? 0.03 : 0;
          const seedStr = `${activeFixtureId}_${home.id}_${away.id}_${activeWeek}`;
          let h = 2166136261;
          for (let i = 0; i < seedStr.length; i++) {
            h ^= seedStr.charCodeAt(i);
            h = Math.imul(h, 16777619);
          }
          const jitter = (((h >>> 0) % 100) / 100 - 0.5) * 0.08;
          const rawFill =
            0.58 +
            ((home.fanSupport ?? 70) / 100) * 0.3 +
            ticketMod +
            oppPull +
            (isDerby ? 0.14 : 0) +
            (isCont ? 0.1 : 0) +
            jitter;
          const fillRate = Math.max(0.38, Math.min(1, rawFill));
          const attendance = Math.round(capacity * fillRate);
          const fillPct = Math.round((attendance / Math.max(1, capacity)) * 100);
          const locale = isPt ? 'pt-BR' : 'en-US';

          return (
            <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <strong className="text-slate-200">{stadiumName}</strong>
                <span>• {cityName}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>{isPt ? 'Público:' : 'Attendance:'}</span>
                <strong className="font-mono text-slate-200">
                  {attendance.toLocaleString(locale)}
                </strong>
                <span className="font-mono text-[11px] text-slate-500">
                  / {capacity.toLocaleString(locale)} ({fillPct}%)
                </span>
                {fillPct >= 98 && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                    {isPt ? 'LOTADO' : 'SOLD OUT'}
                  </span>
                )}
              </span>
            </div>
          );
        })()}

        {/* Live Stats Strip */}
        <div className="mt-4 pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-4 text-xs">
          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span className="font-mono text-slate-200">{homePossession}%</span>
              <span>Possession</span>
              <span className="font-mono text-slate-200">{awayPossession}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
              <div className="bg-emerald-500" style={{ width: `${homePossession}%` }} />
              <div className="bg-sky-500" style={{ width: `${awayPossession}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span className="font-mono text-slate-200">{homeShots}</span>
              <span>Shots</span>
              <span className="font-mono text-slate-200">{awayShots}</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
              <div
                className="bg-emerald-500"
                style={{
                  width: `${homeShots + awayShots > 0 ? (homeShots / (homeShots + awayShots)) * 100 : 50}%`,
                }}
              />
              <div className="bg-sky-500 flex-1" />
            </div>
          </div>
        </div>

        {activeAppliedMods.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-800/80">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              Active AI Directive Effects
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeAppliedMods.map((m, i) => (
                <span
                  key={i}
                  className="text-xs px-2.5 py-0.5 rounded-lg bg-slate-950 border border-emerald-500/30 text-emerald-300"
                >
                  {m}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Red Card Pause Alert Banner */}
      {redCardBanner && !isFullTime && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/50 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-semibold text-rose-100">{redCardBanner}</div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setRedCardBanner(null);
                setIsPlaying(false);
                setShowTacticsScreen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              {isPt ? 'Ajustar Táticas e Subs' : 'Adjust Tactics & Subs'}
            </button>
            <button
              onClick={() => {
                setRedCardBanner(null);
                resumeMatch();
              }}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs cursor-pointer"
            >
              {isPt ? 'Continuar Jogo' : 'Resume Match'}
            </button>
          </div>
        </div>
      )}

      {/* 2D Pitch + Live Commentary Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-4">
          <div className="relative">
            <LiveMatchPitch
              homeClub={home}
              awayClub={away}
              minute={minute}
              half={activeHalf}
              isMatchEnded={isMatchEnded}
              isPlaying={
                isPlaying &&
                !goalBanner &&
                !whistleBanner &&
                liveSession?.whistle !== 'ht' &&
                liveSession?.whistle !== 'ft'
              }
              speed={speed}
              events={events}
              homePossessionPct={homePossession}
              homeRedCount={isLiveMode ? liveSession.homeSentOffIds.length : 0}
              awayRedCount={isLiveMode ? liveSession.awaySentOffIds.length : 0}
              pendingGoal={effectivePendingGoal}
              onGoalBallInNet={triggerGoalOverlay}
            />

            {/* Clear Half-Time Ready Overlay (after 2.2s whistle settles) */}
            {isHalfTime && !whistleBanner && !goalBanner && (
              <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4">
                <div className="w-full max-w-sm rounded-2xl border border-emerald-500/40 bg-slate-900/95 p-5 text-center shadow-2xl space-y-3">
                  <div className="text-xs font-mono uppercase tracking-widest text-emerald-400 font-bold">
                    {isPt ? `INTERVALO • ${clockLabel}` : `HALF TIME • ${clockLabel}`}
                  </div>
                  <div className="inline-flex items-center gap-3 px-4 py-1.5 rounded-xl bg-slate-950 border border-slate-800 font-mono font-black text-lg text-white">
                    <span className="text-xs font-sans font-bold text-slate-300">{home.shortName}</span>
                    <span>
                      {liveHomeGoals} - {liveAwayGoals}
                    </span>
                    <span className="text-xs font-sans font-bold text-slate-300">{away.shortName}</span>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowTacticsScreen(true)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      {isPt ? 'Táticas e Subs' : 'Tactics & Subs'}
                    </button>
                    <button
                      type="button"
                      onClick={resumeMatch}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {isPt ? 'Iniciar 2º Tempo' : 'Start 2nd Half'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Half-Time / Full-Time Whistle Overlay (2+ second breather before transition) */}
            {whistleBanner && (
              <div
                onClick={() => {
                  const kind = whistleBanner;
                  setWhistleBanner(null);
                  if (kind === 'ft') onFinalizeLiveMatch();
                }}
                className="absolute inset-0 z-20 rounded-2xl bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer animate-fade-in"
              >
                <div className="w-full max-w-sm rounded-2xl border-2 border-slate-600/80 bg-gradient-to-b from-slate-900/95 to-slate-950/95 p-6 text-center shadow-2xl space-y-3">
                  <div className="text-xs font-mono uppercase tracking-widest text-emerald-400 font-bold">
                    {clockLabel}
                  </div>
                  <div className="text-2xl sm:text-3xl font-black tracking-wider uppercase text-white">
                    {whistleBanner === 'ht'
                      ? isPt
                        ? 'FIM DO 1º TEMPO'
                        : 'HALF-TIME WHISTLE'
                      : isPt
                      ? 'FIM DE JOGO'
                      : 'FULL-TIME WHISTLE'}
                  </div>
                  <div className="inline-flex items-center gap-3 px-4 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700 font-mono font-black text-lg text-white">
                    <span className="text-xs font-sans font-bold text-slate-300">{home.shortName}</span>
                    <span>
                      {liveHomeGoals} - {liveAwayGoals}
                    </span>
                    <span className="text-xs font-sans font-bold text-slate-300">{away.shortName}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 pt-0.5">
                    {whistleBanner === 'ht'
                      ? isPt
                        ? 'Jogadores descendo para o vestiário…'
                        : 'Players heading down the tunnel…'
                      : isPt
                      ? 'Preparando relatório pós-jogo…'
                      : 'Preparing post-match report…'}
                  </div>
                </div>
              </div>
            )}

            {/* Goal Celebration Overlay (pauses match smoothly before kickoff resumes) */}
            {goalBanner && (() => {
              const scoringClub = state.clubs[goalBanner.clubId];
              const isUserGoal = goalBanner.clubId === state.userClubId;
              return (
                <div
                  onClick={() => setGoalBanner(null)}
                  className="absolute inset-0 z-20 rounded-2xl bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer animate-fade-in"
                >
                  <div
                    className={`w-full max-w-md rounded-2xl border-2 p-6 text-center shadow-2xl space-y-3 ${
                      isUserGoal
                        ? 'bg-gradient-to-b from-emerald-950/95 to-slate-950/95 border-emerald-400 shadow-emerald-500/25'
                        : 'bg-gradient-to-b from-rose-950/95 to-slate-950/95 border-rose-400 shadow-rose-500/25'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-3">
                      {scoringClub && <ClubBadge club={scoringClub} size="md" />}
                      <div
                        className={`text-3xl sm:text-4xl font-black tracking-widest uppercase ${
                          isUserGoal ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {isPt ? 'GOOOOL!' : 'GOAL!'}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-lg font-extrabold text-white">
                        ⚽ {goalBanner.playerName}{' '}
                        <span className="font-mono text-sm text-slate-300">({goalBanner.minuteLabel}&apos;)</span>
                      </div>
                      {goalBanner.assistName && (
                        <div className="text-xs text-slate-300">
                          {isPt ? 'Assistência' : 'Assist'}:{' '}
                          <span className="font-semibold text-slate-100">{goalBanner.assistName}</span>
                        </div>
                      )}
                      {scoringClub && (
                        <div className="text-xs font-semibold text-slate-400">{scoringClub.name}</div>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-3 px-4 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700 font-mono font-black text-lg text-white">
                      <span className="text-xs font-sans font-bold text-slate-300">{home.shortName}</span>
                      <span>
                        {goalBanner.homeGoals} - {goalBanner.awayGoals}
                      </span>
                      <span className="text-xs font-sans font-bold text-slate-300">{away.shortName}</span>
                    </div>

                    <div className="text-[10px] text-slate-400 pt-1">
                      {isPt ? 'Reiniciando partida em instantes… (clique para continuar)' : 'Resuming kickoff shortly… (click to continue)'}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Touchline Quick Tactics & Subs Shortcut */}
          {!isFullTime && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                <strong className="text-slate-100">
                  {userClubLive?.tactics.formation}
                </strong>{' '}
                • {userClubLive?.tactics.mentality} • {userClubLive?.tactics.pressing}
                <span className="ml-2 text-emerald-400 font-mono">
                  ({subsUsed}/5 {isPt ? 'subs' : 'subs'})
                </span>
              </div>
              <button
                onClick={() => {
                  setIsPlaying(false);
                  setShowTacticsScreen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                {isPt ? 'Abrir Quadro Tático e Substituições' : 'Open Tactics Board & Substitutions'}
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col max-h-[430px]">
          <h3 className="font-bold text-sm mb-3 flex items-center justify-between">
            <span>Live Commentary</span>
            <span className="text-[11px] font-mono text-slate-500">
              {visibleEvents.length} events
            </span>
          </h3>
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {visibleEvents.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Kickoff! Both sides are feeling each other out...
              </p>
            ) : (
              [...visibleEvents].reverse().map((ev, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs ${
                    ev.type === 'goal'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-slate-100'
                      : ev.type === 'red'
                      ? 'bg-rose-500/20 border-rose-500/50 text-rose-100 font-semibold'
                      : ev.type === 'injury'
                      ? 'bg-orange-500/15 border-orange-500/40 text-orange-200'
                      : ev.type === 'yellow'
                      ? 'bg-amber-500/10 border-amber-500/25 text-slate-200'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300'
                  }`}
                >
                  <span className="font-mono font-bold text-slate-400 w-10 shrink-0">
                    {ev.addedMinute ? `${ev.minute}+${ev.addedMinute}'` : `${ev.minute}'`}
                  </span>
                  <div className="flex-1 leading-relaxed">
                    {ev.type === 'goal' && (
                      <span className="font-black uppercase tracking-wider text-emerald-400 mr-1.5">
                        GOAL!
                      </span>
                    )}
                    {ev.description}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Mandatory Post-Match Press Conference Modal (pops up at Full Time!) */}
      {isFullTime && lastFixture && (!lastFixture.pressConferenceDone || !pressModalDismissed) && (() => {
        const userClub = state.clubs[state.userClubId];
        const oppClub = userIsHome ? away : home;
        const motm = lastFixture.playerRatings?.find((p) => p.isMotm);
        const hadRedCard = (lastFixture.events ?? []).some((e) => e.type === 'red');
        const hadInjury = (lastFixture.events ?? []).some((e) => e.type === 'injury');
        const isDerby = userClub.rivals.includes(oppClub.id);
        const question =
          lastFixture.pressConferenceReport?.question ??
          getPressConferenceQuestion(
            language,
            userClub.name,
            oppClub.name,
            userGoals,
            oppGoals,
            motm?.name,
            {
              seed: lastFixture.id,
              hadRedCard,
              hadInjury,
              isDerby,
              isHome: userIsHome,
            }
          );
        const outlet = state.leagues[state.userLeagueId]?.mediaOutlets[0] ?? 'Sky Sports';
        const isPt = language === 'pt-BR';

        const quickAnswers = isPt
          ? [
              {
                label: t(language, 'press_tone_praise'),
                text: `Estou muito orgulhoso do nosso elenco hoje. O grupo mostrou entrega, caráter e jogou pela torcida do início ao fim.`,
              },
              {
                label: t(language, 'press_tone_calm'),
                text: `É apenas uma rodada de uma temporada longa. Vamos analisar o jogo com calma no CT e focar 100% no próximo compromisso.`,
              },
              {
                label: t(language, 'press_tone_fiery'),
                text: `Quem duvidava do ${userClub.name} precisa rever seus conceitos. Ninguém segura este vestiário quando jogamos assim!`,
              },
            ]
          : [
              {
                label: t(language, 'press_tone_praise'),
                text: `I'm hugely proud of the lads today. The dressing room showed real character and fought for every ball.`,
              },
              {
                label: t(language, 'press_tone_calm'),
                text: `It's one match in a long season. We'll stay grounded, review the tape, and prepare calmly for next week.`,
              },
              {
                label: t(language, 'press_tone_fiery'),
                text: `Anyone doubting ${userClub.name} should think again—our rivals better be ready for what's coming next.`,
              },
            ];

        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-indigo-500/50 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    <Mic className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="font-bold text-base text-slate-100">
                      {t(language, 'press_conf_title')}
                    </h3>
                    <div className="text-[11px] text-slate-400">
                      {home.shortName} {liveHomeGoals} - {liveAwayGoals} {away.shortName}
                      {motm ? ` • MOTM: ${motm.name} (${motm.rating.toFixed(1)})` : ''}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-950 text-sky-400 border border-slate-800">
                  {outlet}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 text-sm text-slate-100 italic leading-relaxed">
                &ldquo;{question}&rdquo;
              </div>

              {lastFixture.pressConferenceDone && lastFixture.pressConferenceReport ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-slate-200">
                    <strong className="text-emerald-300">{state.managerName}:</strong> &ldquo;
                    {lastFixture.pressConferenceReport.answer}&rdquo;
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {lastFixture.pressConferenceReport.reaction}
                  </p>
                  {lastFixture.pressConferenceReport.effectsSummary.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {lastFixture.pressConferenceReport.effectsSummary.map((eff, i) => (
                        <span
                          key={i}
                          className={`text-xs px-2.5 py-0.5 rounded-lg border ${effectBadgeClass(
                            eff
                          )}`}
                        >
                          {eff}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      onClick={() => setPressModalDismissed(true)}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs cursor-pointer"
                    >
                      {isPt ? 'Ver Notas e Resumo' : 'View Grades & Summary'}
                    </button>
                    <button
                      onClick={() => {
                        setPressModalDismissed(true);
                        onContinue();
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      {isPt
                        ? `Avançar para Rodada ${Math.min(state.week, state.maxWeeks)}`
                        : `Continue to Matchweek ${Math.min(state.week, state.maxWeeks)}`}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-[11px] font-semibold text-amber-300/90 uppercase tracking-wider">
                    {isPt
                      ? 'Resposta obrigatória antes de prosseguir'
                      : 'Mandatory response before continuing'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {quickAnswers.map((qa, i) => (
                      <button
                        key={i}
                        onClick={() => setPressDraft(qa.text)}
                        className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
                      >
                        {qa.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={3}
                    value={pressDraft}
                    disabled={isAnsweringPress}
                    onChange={(e) => setPressDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && pressDraft.trim() && !isAnsweringPress) {
                        e.preventDefault();
                        onAnswerPress(lastFixture.id, question, pressDraft.trim());
                      }
                    }}
                    placeholder={t(language, 'press_conf_placeholder')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 resize-none"
                  />
                  {pressError && (
                    <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                      {pressError}
                    </div>
                  )}
                  <div className="flex justify-end">
                    <button
                      disabled={!pressDraft.trim() || isAnsweringPress}
                      onClick={() => onAnswerPress(lastFixture.id, question, pressDraft.trim())}
                      className="px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      {isAnsweringPress ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {t(language, 'press_conf_answering')}
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" />
                          {t(language, 'press_conf_submit')}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Post-Match Player Grades (revealed at Full Time) */}
      {isFullTime && lastFixture?.playerRatings && lastFixture.playerRatings.length > 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            {language === 'pt-BR'
              ? `Notas dos Jogadores (${state.clubs[state.userClubId]?.name})`
              : `Post-Match Player Grades (${state.clubs[state.userClubId]?.name})`}
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {lastFixture.playerRatings.map((pr) => {
              const gradeColor =
                pr.rating >= 7.8
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : pr.rating >= 6.8
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                  : pr.rating >= 6.0
                  ? 'bg-slate-800 text-slate-200 border-slate-700'
                  : 'bg-rose-500/20 text-rose-300 border-rose-500/40';
              return (
                <div
                  key={pr.playerId}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                    pr.isMotm
                      ? 'bg-amber-500/10 border-amber-400/40'
                      : 'bg-slate-950/70 border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100 truncate flex items-center gap-1">
                      {pr.isMotm && (
                        <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                      )}
                      {pr.name}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {pr.position}
                      {pr.goals > 0 ? ` • ${pr.goals}G` : ''}
                      {pr.assists > 0 ? ` • ${pr.assists}A` : ''}
                      {pr.isMotm ? ' • MOTM' : ''}
                    </div>
                  </div>
                  <span
                    className={`font-mono font-black text-xs px-2 py-1 rounded-lg border shrink-0 ${gradeColor}`}
                  >
                    {pr.rating.toFixed(1)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Around the League / Continental Round Results (revealed at Full Time) */}
      {isFullTime && roundResults.length > 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-emerald-400" />
            {language === 'pt-BR'
              ? `Resultados da Rodada ${activeWeek} (${
                  contComp?.name ?? state.leagues[state.userLeagueId]?.name
                })`
              : `Matchweek ${activeWeek} Results (${
                  contComp?.name ?? state.leagues[state.userLeagueId]?.name
                })`}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {roundResults.map((f) => {
              const h = state.clubs[f.homeClubId];
              const a = state.clubs[f.awayClubId];
              if (!h || !a) return null;
              const isUser =
                f.homeClubId === state.userClubId || f.awayClubId === state.userClubId;
              return (
                <div
                  key={f.id}
                  className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg border ${
                    isUser
                      ? 'bg-emerald-500/10 border-emerald-500/30 font-semibold'
                      : 'bg-slate-950/60 border-slate-800/70 text-slate-300'
                  }`}
                >
                  <span className="w-24 text-right truncate">{h.name}</span>
                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-900">
                    {f.homeGoals} - {f.awayGoals}
                  </span>
                  <span className="w-24 text-left truncate">{a.name}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
