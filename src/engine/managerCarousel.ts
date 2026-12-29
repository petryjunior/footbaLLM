import {
  Club,
  ConversationThread,
  GameState,
  InboxMessage,
  JobOffer,
  Language,
  LeagueId,
  LeagueInfo,
  ManagerChangeRecord,
  NewsItem,
  UnemployedState,
} from '../types/game';
import { buildInitialManagerPool } from '../data/managers';
import {
  BOARD_PERSONALITY,
  SCOUT_PERSONALITY,
  getManagerPersonality,
} from '../data/personalities';
import { PSYCHOLOGIST_PERSONALITY } from '../data/staff';
import { getClubRank } from './simulation';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function getLeagueClubsSortedByRep(clubs: Record<string, Club>, leagueId: LeagueId): Club[] {
  return Object.values(clubs)
    .filter((c) => c.leagueId === leagueId)
    .sort((a, b) => b.reputation - a.reputation);
}

export function generateJobOffers(
  clubs: Record<string, Club>,
  leagues: Record<LeagueId, LeagueInfo>,
  excludeClubId: string,
  managerName: string,
  week: number,
  formerClubRep: number,
  language: Language
): JobOffer[] {
  const isPt = language === 'pt-BR';
  const candidates = Object.values(clubs).filter((c) => c.id !== excludeClubId);

  // Score clubs by how likely they are to want a new manager at the player's reputation level
  const scored = candidates.map((c) => {
    const rank = getClubRank(clubs, c.id);
    const leagueSize = Object.values(clubs).filter((x) => x.leagueId === c.leagueId).length;
    const byRep = getLeagueClubsSortedByRep(clubs, c.leagueId);
    const expectedRank = byRep.findIndex((x) => x.id === c.id) + 1;
    const underperforming = Math.max(0, rank - expectedRank);
    const repDiff = Math.abs(c.reputation - (formerClubRep - 4));
    const recentLosses = c.recentForm.slice(-5).filter((r) => r === 'L').length;

    // Prefer clubs within reasonable reputation range that need a boost
    const repPenalty = c.reputation > formerClubRep + 4 ? 35 : repDiff * 1.4;
    const desireScore =
      40 +
      underperforming * 5 +
      recentLosses * 6 +
      (rank >= leagueSize - 3 ? 12 : 0) -
      repPenalty +
      Math.random() * 25;

    return { club: c, rank, desireScore };
  });

  scored.sort((a, b) => b.desireScore - a.desireScore);

  // Pick 3-4 diverse clubs (max 2 from the same league)
  const picked: typeof scored = [];
  const leagueCounts: Record<string, number> = {};
  for (const item of scored) {
    if (picked.length >= 4) break;
    const lc = leagueCounts[item.club.leagueId] ?? 0;
    if (lc >= 2) continue;
    picked.push(item);
    leagueCounts[item.club.leagueId] = lc + 1;
  }

  return picked.map(({ club, rank }, idx) => {
    const league = leagues[club.leagueId];
    const message = isPt
      ? `${managerName}, a diretoria do ${club.name} (${rank}º na ${league?.name ?? club.leagueId}) acompanha seu trabalho e quer oferecer o comando técnico imediato com £${club.budgetM}M disponíveis para reforços.`
      : `${managerName}, the board at ${club.name} (#${rank} in ${league?.name ?? club.leagueId}) believe you can turn our season around. We can offer immediate control and a £${club.budgetM}M transfer budget.`;

    return {
      id: `job_${club.id}_${week}_${idx}_${Date.now()}`,
      clubId: club.id,
      clubName: club.name,
      leagueId: club.leagueId,
      week,
      budgetM: club.budgetM,
      reputation: club.reputation,
      currentRank: rank,
      message,
    };
  });
}

export function runManagerCarousel(
  state: GameState,
  nextClubs: Record<string, Club>,
  nextThreads: Record<string, ConversationThread>,
  nextInbox: InboxMessage[],
  nextNews: NewsItem[],
  language: Language
): {
  managerPool: string[];
  managerChanges: ManagerChangeRecord[];
  unemployed: UnemployedState | null;
} {
  const isPt = language === 'pt-BR';
  let nextPool =
    state.managerPool && state.managerPool.length > 0
      ? [...state.managerPool]
      : buildInitialManagerPool(nextClubs);
  const nextChanges = [...(state.managerChanges ?? [])];

  const pickReplacementManager = (excludeName: string): string => {
    const employed = new Set(Object.values(nextClubs).map((c) => c.manager.toLowerCase()));
    const available = nextPool.filter(
      (n) => n.toLowerCase() !== excludeName.toLowerCase() && !employed.has(n.toLowerCase())
    );
    if (available.length > 0) {
      const idx = Math.floor(Math.random() * available.length);
      const chosen = available[idx];
      nextPool = nextPool.filter((n) => n !== chosen);
      return chosen;
    }
    // Fallback generated coach name if pool ever empties
    const fallbackFirst = ['Marco', 'Carlos', 'Thomas', 'Luca', 'David', 'Paulo', 'Stefan', 'Hugo'];
    const fallbackLast = ['Silva', 'Moretti', 'Weber', 'Navarro', 'Laurent', 'Keller', 'Vargas', 'Costa'];
    return `${fallbackFirst[Math.floor(Math.random() * fallbackFirst.length)]} ${fallbackLast[Math.floor(Math.random() * fallbackLast.length)]}`;
  };

  // =========================================================================
  // 1. AI MANAGER SACKINGS & HIRINGS (from Matchweek 4 onward)
  // =========================================================================
  if (state.week >= 4) {
    const aiClubs = Object.values(nextClubs).filter(
      (c) => c.id !== state.userClubId && c.played >= 4
    );

    const underPressure: { club: Club; rank: number; expectedRank: number; pressure: number }[] = [];

    for (const c of aiClubs) {
      const rank = getClubRank(nextClubs, c.id);
      const byRep = getLeagueClubsSortedByRep(nextClubs, c.leagueId);
      const leagueSize = byRep.length;
      const expectedRank = byRep.findIndex((x) => x.id === c.id) + 1;
      const gap = rank - expectedRank;
      const last5 = c.recentForm.slice(-5);
      const losses5 = last5.filter((r) => r === 'L').length;
      const wins5 = last5.filter((r) => r === 'W').length;
      const fourStraightLosses =
        c.recentForm.length >= 4 && c.recentForm.slice(-4).every((r) => r === 'L');

      const inRelegation = rank >= leagueSize - 2 && expectedRank <= leagueSize - 4;
      const pressure =
        gap * 3 +
        losses5 * 4 -
        wins5 * 5 +
        (fourStraightLosses ? 14 : 0) +
        (inRelegation ? 10 : 0);

      if (pressure >= 18) {
        underPressure.push({ club: c, rank, expectedRank, pressure });
      }
    }

    underPressure.sort((a, b) => b.pressure - a.pressure);

    // Sack up to 1 club in user's league (35% chance if eligible) + 1 club in other leagues (65% chance)
    const toSack: typeof underPressure = [];
    const userLeagueTarget = underPressure.find((u) => u.club.leagueId === state.userLeagueId);
    if (userLeagueTarget && Math.random() < 0.35) {
      toSack.push(userLeagueTarget);
    }
    const otherLeagueTarget = underPressure.find(
      (u) => u.club.leagueId !== state.userLeagueId && !toSack.some((s) => s.club.id === u.club.id)
    );
    if (otherLeagueTarget && Math.random() < 0.65) {
      toSack.push(otherLeagueTarget);
    }

    for (const { club, rank } of toSack) {
      const oldManager = club.manager;
      const newManager = pickReplacementManager(oldManager);

      // Put sacked manager back into the free-agent pool
      if (oldManager && !nextPool.includes(oldManager)) {
        nextPool.push(oldManager);
      }

      club.manager = newManager;
      club.managerPersonality = getManagerPersonality(newManager);
      club.morale = clamp(club.morale + 6, 35, 85); // New manager bounce
      club.boardConfidence = 65;

      // Archive any existing chat thread with the sacked manager so future chats talk to the new manager
      const oldThreadKey = `mgr_${club.id}`;
      if (nextThreads[oldThreadKey]) {
        const archivedKey = `mgr_former_${club.id}_${Date.now()}`;
        nextThreads[archivedKey] = {
          ...nextThreads[oldThreadKey],
          id: archivedKey,
          role: isPt ? `Ex-Técnico — ${club.name}` : `Former Manager — ${club.name}`,
        };
        delete nextThreads[oldThreadKey];
      }

      const league = state.leagues[club.leagueId];
      const reason = isPt
        ? `Má campanha (${rank}º na ${league?.shortName ?? club.leagueId})`
        : `Poor form (#${rank} in ${league?.shortName ?? club.leagueId})`;

      nextChanges.unshift({
        id: `mc_${club.id}_${state.week}_${Date.now()}`,
        week: state.week,
        clubId: club.id,
        clubName: club.name,
        leagueId: club.leagueId,
        oldManager,
        newManager,
        reason,
      });

      if (club.leagueId === state.userLeagueId || club.reputation >= 76) {
        nextNews.unshift({
          id: `news_sack_${club.id}_${Date.now()}`,
          week: state.week,
          outlet: league?.mediaOutlets[0] ?? 'Sky Sports',
          headline: isPt
            ? `DANÇA DAS CADEIRAS: ${club.name} demite ${oldManager} e contrata ${newManager}!`
            : `MANAGERIAL CHANGE: ${club.name} sack ${oldManager} and appoint ${newManager}!`,
          body: isPt
            ? `Após cair para a ${rank}ª posição na ${league?.name ?? ''}, a diretoria do ${club.name} agiu rápido e acertou com ${newManager} para tentar recuperar a temporada.`
            : `Sitting #${rank} in ${league?.name ?? 'the table'}, the ${club.name} board have dismissed ${oldManager} and turned to ${newManager} to spark a turnaround.`,
          category: 'board',
        });
      }
    }
  }

  // =========================================================================
  // 2. HUMAN MANAGER JOB SECURITY, ULTIMATUM & SACKING
  // =========================================================================
  let nextUnemployed: UnemployedState | null = state.unemployed ?? null;

  if (!nextUnemployed) {
    const userClub = nextClubs[state.userClubId];
    if (userClub && userClub.played >= 5) {
      const userRank = getClubRank(nextClubs, userClub.id);
      const leagueSize = Object.values(nextClubs).filter(
        (c) => c.leagueId === userClub.leagueId
      ).length;
      const fourStraightLosses =
        userClub.recentForm.length >= 4 &&
        userClub.recentForm.slice(-4).every((r) => r === 'L');

      const shouldSack =
        userClub.played >= 6 &&
        (userClub.boardConfidence <= 18 ||
          (userClub.boardConfidence <= 26 && fourStraightLosses && userRank >= leagueSize - 3));

      if (shouldSack) {
        const replacement = pickReplacementManager(state.managerName);
        const league = state.leagues[userClub.leagueId];
        const reason = isPt
          ? `Confiança da diretoria em ${userClub.boardConfidence}/100 e ${userRank}º lugar na ${league?.name ?? ''}.`
          : `Board confidence dropped to ${userClub.boardConfidence}/100 with the club sitting #${userRank} in ${league?.name ?? 'the league'}.`;

        // Old club replaces you immediately
        userClub.manager = replacement;
        userClub.managerPersonality = getManagerPersonality(replacement);
        userClub.boardConfidence = 62;
        userClub.morale = clamp(userClub.morale + 4, 30, 80);

        nextChanges.unshift({
          id: `mc_user_sack_${state.week}_${Date.now()}`,
          week: state.week,
          clubId: userClub.id,
          clubName: userClub.name,
          leagueId: userClub.leagueId,
          oldManager: state.managerName,
          newManager: replacement,
          reason,
        });

        nextNews.unshift({
          id: `news_user_sack_${Date.now()}`,
          week: state.week,
          outlet: league?.mediaOutlets[0] ?? 'Sky Sports',
          headline: isPt
            ? `URGENTE: ${userClub.name} demite ${state.managerName} e anuncia ${replacement}!`
            : `BREAKING: ${userClub.name} sack ${state.managerName} and appoint ${replacement}!`,
          body: isPt
            ? `Sem respaldo da diretoria após a sequência negativa (${userRank}º na tabela), ${state.managerName} deixa o comando do ${userClub.name}. Clubes já monitoram o treinador no mercado.`
            : `After a dismal run left ${userClub.name} #${userRank} in the table, the board have relieved ${state.managerName} of duties. Several clubs are already weighing up an approach.`,
          category: 'board',
        });

        const offers = generateJobOffers(
          nextClubs,
          state.leagues,
          userClub.id,
          state.managerName,
          state.week,
          userClub.reputation,
          language
        );

        nextUnemployed = {
          sackedFromClubId: userClub.id,
          sackedFromClubName: userClub.name,
          sackedWeek: state.week,
          reason,
          jobOffers: offers,
        };
      } else if (userClub.boardConfidence <= 30) {
        // Send urgent ultimatum warning before sacking
        const warnText = isPt
          ? `${state.managerName}, a paciência da diretoria do ${userClub.name} chegou ao limite (Confiança: ${userClub.boardConfidence}/100, ${userRank}º lugar). Precisamos de resultados imediatos ou seremos forçados a trocar o comando técnico.`
          : `${state.managerName}, the ${userClub.name} board's patience is wearing dangerously thin (Board Confidence: ${userClub.boardConfidence}/100, #${userRank}). Turn results around immediately or we will be forced to make a change.`;

        const existingBoard = nextThreads['board_chairman'];
        if (existingBoard) {
          nextThreads['board_chairman'] = {
            ...existingBoard,
            mood: 'Furious',
            lastUpdatedWeek: state.week,
            hasUnread: true,
            messages: [
              ...existingBoard.messages,
              {
                id: `m_ult_${Date.now()}`,
                week: state.week,
                sender: 'contact',
                text: warnText,
              },
            ],
          };
        }
        nextInbox.unshift({
          id: `msg_ult_${Date.now()}`,
          week: state.week,
          sender: 'Club Chairman',
          role: `Board of Directors (${userClub.shortName})`,
          subject: isPt ? 'ULTIMATO DA DIRETORIA: Cargo em risco!' : 'BOARD ULTIMATUM: Your job is on the line!',
          body: warnText,
          read: false,
          tone: 'urgent',
          threadId: 'board_chairman',
        });
      }
    }
  } else {
    // Already unemployed: refresh job offers each week as the carousel turns!
    const formerClub = nextClubs[nextUnemployed.sackedFromClubId];
    const freshOffers = generateJobOffers(
      nextClubs,
      state.leagues,
      nextUnemployed.sackedFromClubId,
      state.managerName,
      state.week,
      formerClub?.reputation ?? 75,
      language
    );
    nextUnemployed = {
      ...nextUnemployed,
      jobOffers: freshOffers,
    };
  }

  return {
    managerPool: nextPool.slice(0, 80),
    managerChanges: nextChanges.slice(0, 80),
    unemployed: nextUnemployed,
  };
}

/**
 * Accepts a job offer from a new club while unemployed, transitioning the user's career cleanly.
 */
export function acceptJobOffer(
  state: GameState,
  clubId: string,
  language: Language = 'en'
): GameState {
  const isPt = language === 'pt-BR';
  const newClubOrig = state.clubs[clubId];
  if (!newClubOrig) return state;

  const oldManager = newClubOrig.manager;
  const nextPool = [...(state.managerPool ?? buildInitialManagerPool(state.clubs))];
  if (oldManager && oldManager !== state.managerName && !nextPool.includes(oldManager)) {
    nextPool.push(oldManager);
  }

  // Ensure the new club has 11 valid starters
  const players = newClubOrig.players.map((p) => ({ ...p }));
  let starters = players.filter((p) => p.isStarter && p.injuredWeeks === 0 && p.suspendedWeeks === 0);
  if (starters.length < 11) {
    const avail = players
      .filter((p) => !p.isStarter && p.injuredWeeks === 0 && p.suspendedWeeks === 0)
      .sort((a, b) => b.rating - a.rating);
    for (const p of avail) {
      if (starters.length >= 11) break;
      p.isStarter = true;
      starters.push(p);
    }
  }

  const newClub: Club = {
    ...newClubOrig,
    manager: state.managerName,
    managerPersonality: undefined,
    boardConfidence: 68,
    morale: clamp(newClubOrig.morale + 6, 45, 90),
    players,
    tactics: {
      ...newClubOrig.tactics,
      lineupOrder: undefined, // Reset so TacticsPitchBoard cleanly derives the new club's XI
    },
  };

  const nextClubs = {
    ...state.clubs,
    [newClub.id]: newClub,
  };

  const league = state.leagues[newClub.leagueId];
  const nextThreads: Record<string, ConversationThread> = { ...(state.threads ?? {}) };
  // Remove old manager thread for the club we just took over
  delete nextThreads[`mgr_${newClub.id}`];

  // Update internal club staff threads to the new club
  nextThreads['board_chairman'] = {
    id: 'board_chairman',
    contactId: 'board_chairman',
    contactName: isPt ? 'Presidente do Clube' : 'Club Chairman',
    role: `${isPt ? 'Diretoria' : 'Board of Directors'} (${newClub.shortName})`,
    clubId: newClub.id,
    clubName: newClub.name,
    category: 'board',
    personality: BOARD_PERSONALITY,
    relationship: 30,
    mood: 'Optimistic',
    lastUpdatedWeek: state.week,
    hasUnread: true,
    messages: [
      {
        id: `m_newjob_board_${Date.now()}`,
        week: state.week,
        sender: 'contact',
        text: isPt
          ? `Bem-vindo ao ${newClub.name}, ${state.managerName}! Temos £${newClub.budgetM}M em caixa e confiamos em você para recolocar o clube nos trilhos.`
          : `Welcome to ${newClub.name}, ${state.managerName}! You have £${newClub.budgetM}M in the transfer kitty and our full backing to turn things around.`,
      },
    ],
  };

  nextThreads['scout_chief'] = {
    id: 'scout_chief',
    contactId: 'scout_chief',
    contactName: 'Marco Bellini',
    role: `${isPt ? 'Chefe de Scout' : 'Chief Scout'} (${newClub.shortName})`,
    clubId: newClub.id,
    clubName: newClub.name,
    category: 'scout',
    personality: SCOUT_PERSONALITY,
    relationship: 45,
    mood: 'Ready',
    lastUpdatedWeek: state.week,
    messages: [
      {
        id: `m_newjob_scout_${Date.now()}`,
        week: state.week,
        sender: 'contact',
        text: isPt
          ? `Prazer trabalhar com você no ${newClub.name}, chefe! Já mapeei alvos compatíveis com nosso orçamento de £${newClub.budgetM}M.`
          : `Great to work with you at ${newClub.name}, boss! I've updated our scouting shortlist for our £${newClub.budgetM}M budget.`,
      },
    ],
  };

  nextThreads['psych_chief'] = {
    id: 'psych_chief',
    contactId: 'psych_chief',
    contactName: 'Dr. Helena Vasconcelos',
    role: `${isPt ? 'Psicóloga Esportiva' : 'Sports Psychologist'} (${newClub.shortName})`,
    clubId: newClub.id,
    clubName: newClub.name,
    category: 'psychologist',
    personality: PSYCHOLOGIST_PERSONALITY,
    relationship: 45,
    mood: 'Supportive',
    lastUpdatedWeek: state.week,
    messages: [
      {
        id: `m_newjob_psych_${Date.now()}`,
        week: state.week,
        sender: 'contact',
        text: isPt
          ? `Bem-vindo ao ${newClub.name}, ${state.managerName}! Vamos trabalhar a confiança do vestiário nesta nova fase.`
          : `Welcome to ${newClub.name}, ${state.managerName}! Let's rebuild dressing room confidence together in this new chapter.`,
      },
    ],
  };

  const welcomeInbox: InboxMessage = {
    id: `msg_hire_${Date.now()}`,
    week: state.week,
    sender: isPt ? 'Presidente do Clube' : 'Club Chairman',
    role: `${isPt ? 'Diretoria' : 'Board of Directors'} (${newClub.shortName})`,
    subject: isPt ? `Bem-vindo ao ${newClub.name}!` : `Welcome to ${newClub.name}!`,
    body: isPt
      ? `Contrato assinado! Você é o novo técnico do ${newClub.name} na ${league?.name ?? ''}. Boa sorte na estreia!`
      : `Contract signed! You are officially the new head coach of ${newClub.name} in ${league?.name ?? ''}. Best of luck!`,
    read: false,
    tone: 'positive',
    threadId: 'board_chairman',
  };

  const hireNews: NewsItem = {
    id: `news_hire_${Date.now()}`,
    week: state.week,
    outlet: league?.mediaOutlets[0] ?? 'Fabrizio Romano',
    headline: isPt
      ? `OFICIAL: ${newClub.name} anuncia ${state.managerName} como novo treinador!`
      : `OFFICIAL: ${newClub.name} appoint ${state.managerName} as new head coach!`,
    body: isPt
      ? `De volta à ativa! ${state.managerName} assume o comando do ${newClub.name} no lugar de ${oldManager} com missão imediata na ${league?.name ?? ''}.`
      : `Back in the dugout! ${state.managerName} takes charge at ${newClub.name}, replacing ${oldManager} with immediate effect.`,
    category: 'board',
  };

  const changeRecord: ManagerChangeRecord = {
    id: `mc_user_hire_${state.week}_${Date.now()}`,
    week: state.week,
    clubId: newClub.id,
    clubName: newClub.name,
    leagueId: newClub.leagueId,
    oldManager,
    newManager: state.managerName,
    reason: isPt ? 'Nova contratação após demissão' : 'Appointed as new head coach',
  };

  return {
    ...state,
    userClubId: newClub.id,
    userLeagueId: newClub.leagueId,
    clubs: nextClubs,
    threads: nextThreads,
    inbox: [welcomeInbox, ...state.inbox].slice(0, 40),
    news: [hireNews, ...state.news].slice(0, 60),
    managerPool: nextPool,
    managerChanges: [changeRecord, ...(state.managerChanges ?? [])].slice(0, 80),
    unemployed: null,
    transferBids: [],
    incomingOffers: [],
    savedFormations: [],
    actionsRemainingThisWeek: state.maxActionsPerWeek,
    weekActionsResolved: false,
    lastMatchFixtureId: undefined,
  };
}
