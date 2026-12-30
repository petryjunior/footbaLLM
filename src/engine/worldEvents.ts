import {
  ActiveStoryline,
  Club,
  ConversationThread,
  GameState,
  InboxMessage,
  Language,
  MatchModifier,
  NewsItem,
  TransferOffer,
} from '../types/game';
import {
  BOARD_PERSONALITY,
  SCOUT_PERSONALITY,
  getAgentPersonality,
  getManagerPersonality,
  getPlayerPersonality,
} from '../data/personalities';
import { evaluateSeasonRetirements, getClubRank } from './simulation';
import { fairWeeklyWageK, getFreeAgentCompetition } from '../data/freeAgents';
import { runManagerCarousel } from './managerCarousel';
import { computeClubFinances, tickStadiumProject } from './finances';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function countryPt(country: string): { name: string; inCountry: string } {
  const map: Record<string, { name: string; inCountry: string }> = {
    Brazil: { name: 'Brasil', inCountry: 'no Brasil' },
    England: { name: 'Inglaterra', inCountry: 'na Inglaterra' },
    Spain: { name: 'Espanha', inCountry: 'na Espanha' },
    Italy: { name: 'Itália', inCountry: 'na Itália' },
    Germany: { name: 'Alemanha', inCountry: 'na Alemanha' },
    France: { name: 'França', inCountry: 'na França' },
    Netherlands: { name: 'Holanda', inCountry: 'na Holanda' },
    Portugal: { name: 'Portugal', inCountry: 'em Portugal' },
    Argentina: { name: 'Argentina', inCountry: 'na Argentina' },
  };
  return map[country] ?? { name: country, inCountry: `em ${country}` };
}

function pushIncomingChat(
  threads: Record<string, ConversationThread>,
  inbox: InboxMessage[],
  opts: {
    threadId: string;
    contactName: string;
    role: string;
    clubId?: string;
    clubName?: string;
    category: ConversationThread['category'];
    personality: ConversationThread['personality'];
    defaultRelationship: number;
    mood: string;
    subject: string;
    text: string;
    tone: InboxMessage['tone'];
    week: number;
  }
) {
  const existing = threads[opts.threadId];
  const now = Date.now() + Math.floor(Math.random() * 1000);
  const base: ConversationThread = existing ?? {
    id: opts.threadId,
    contactId: opts.threadId,
    contactName: opts.contactName,
    role: opts.role,
    clubId: opts.clubId,
    clubName: opts.clubName,
    category: opts.category,
    personality: opts.personality,
    relationship: opts.defaultRelationship,
    mood: opts.mood,
    messages: [],
    lastUpdatedWeek: opts.week,
  };

  threads[opts.threadId] = {
    ...base,
    mood: opts.mood,
    lastUpdatedWeek: opts.week,
    hasUnread: true,
    messages: [
      ...base.messages,
      {
        id: `m_npc_${now}`,
        week: opts.week,
        sender: 'contact',
        text: opts.text,
      },
    ],
  };

  inbox.unshift({
    id: `msg_npc_${now}`,
    week: opts.week,
    sender: opts.contactName,
    role: opts.role,
    subject: opts.subject,
    body: opts.text,
    read: false,
    tone: opts.tone,
    threadId: opts.threadId,
  });
}

export function runWeeklyWorldPulse(state: GameState, language: Language = 'en'): GameState {
  if (state.week > state.maxWeeks) return state;

  const isPt = language === 'pt-BR';
  const nextClubs: Record<string, Club> = {};
  for (const [id, c] of Object.entries(state.clubs)) {
    nextClubs[id] = { ...c, players: c.players.map((p) => ({ ...p })) };
  }
  const nextThreads: Record<string, ConversationThread> = { ...(state.threads ?? {}) };
  const nextInbox: InboxMessage[] = [...state.inbox];
  const nextNews: NewsItem[] = [...state.news];
  const nextModifiers: MatchModifier[] = [...state.modifiers];
  const nextStorylines: ActiveStoryline[] = [...state.storylines];

  const userClub = nextClubs[state.userClubId];
  const userLeague = state.leagues[state.userLeagueId];
  const outlet = userLeague?.mediaOutlets[0] ?? 'Sky Sports';

  // Weekly club finances: apply net cashflow, ticket policy effects, academy development & stadium construction
  if (!state.unemployed && userClub) {
    const fin = computeClubFinances(userClub, state.clubStaff ?? [], userLeague, state);
    userClub.budgetM = Math.max(0, Number((userClub.budgetM + fin.netWeeklyM).toFixed(2)));
    if (fin.overWageBudget && userClub.budgetM <= 0.5) {
      userClub.boardConfidence = clamp(userClub.boardConfidence - 2, 5, 100);
    }
    // Ticket pricing policy impact on fan support
    if (userClub.ticketPolicy === 'low') {
      userClub.fanSupport = clamp(userClub.fanSupport + 1, 5, 100);
    } else if (userClub.ticketPolicy === 'high' && userClub.recentForm.slice(-1)[0] === 'L') {
      userClub.fanSupport = clamp(userClub.fanSupport - 2, 5, 100);
    }
    // Youth Coach & Academy Investment actively develop U19 prospects every week
    const youthCoach = (state.clubStaff ?? []).find((s) => s.role === 'youth_coach');
    const coachChance = youthCoach
      ? Math.max(0.08, (youthCoach.rating - 62) * 0.01)
      : 0.04;
    const acadBonus = userClub.academyLevel === 'elite' ? 0.14 : userClub.academyLevel === 'minimal' ? -0.04 : 0.03;
    if (
      userClub.youthProspects &&
      userClub.youthProspects.length > 0 &&
      Math.random() < coachChance + acadBonus
    ) {
      const growable = userClub.youthProspects.filter((yp) => yp.rating < yp.potential);
      if (growable.length > 0) {
        const picked = growable[Math.floor(Math.random() * growable.length)];
        picked.rating = clamp(picked.rating + 1, 52, picked.potential);
      }
    }
    if (userClub.academyLevel === 'elite' && Math.random() < 0.22) {
      const prospect = userClub.players.find((p) => p.age <= 21 && p.rating < 88);
      if (prospect) {
        prospect.rating = clamp(prospect.rating + 1, 60, 95);
        nextNews.unshift({
          id: `news_acad_${Date.now()}`,
          week: state.week,
          outlet,
          headline: isPt
            ? `BASE EM ALTA: Investimento na academia impulsiona o jovem ${prospect.name}`
            : `ACADEMY PAYOFF: Elite youth investment accelerates ${prospect.name}'s development`,
          body: isPt
            ? `O trabalho de excelência nas categorias de base do ${userClub.name} já rende frutos no elenco principal.`
            : `Heavy investment in ${userClub.name}'s youth setup is paying off on the training pitch.`,
          category: 'media',
        });
      }
    }
    tickStadiumProject(userClub, state.week, userLeague, nextNews, nextInbox, language);
  }
  const userRank = getClubRank(nextClubs, userClub.id);
  const mgrFirst = state.managerName.split(' ')[0] || state.managerName;

  const getRelCtx = (threadId: string, defaultRel: number) => {
    const existing = nextThreads[threadId];
    const score = existing ? existing.relationship : defaultRel;
    const hasHistory = (existing?.messages?.length ?? 0) > 0;
    const tier: 'ally' | 'friendly' | 'neutral' | 'cold' | 'hostile' =
      score >= 55 ? 'ally' : score >= 20 ? 'friendly' : score > -20 ? 'neutral' : score > -60 ? 'cold' : 'hostile';
    const lastMemory = existing?.memories?.[0];
    return { score, hasHistory, tier, lastMemory };
  };

  // =========================================================================
  // PART 1: PROACTIVE NPC OUTREACH (People reaching out to YOU!)
  // =========================================================================
  const nextFixture = state.fixtures.find(
    (f) =>
      f.week === state.week &&
      !f.played &&
      (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  );
  const nextOpp = nextFixture
    ? nextClubs[
        nextFixture.homeClubId === userClub.id ? nextFixture.awayClubId : nextFixture.homeClubId
      ]
    : undefined;

  let outreachCount = 0;

  // 1A. Rival manager or top-of-table opponent reaches out before the clash
  if (nextOpp && (userClub.rivals.includes(nextOpp.id) || Math.random() < 0.35)) {
    const isRival = userClub.rivals.includes(nextOpp.id);
    const mgrPers = getManagerPersonality(nextOpp.manager);
    const fiery = mgrPers.archetype === 'Fiery Mind-Gamer';
    const rel = getRelCtx(`mgr_${nextOpp.id}`, isRival ? -35 : 0);

    let text: string;
    let mood = fiery ? 'Combative' : 'Focused';
    let tone: InboxMessage['tone'] = fiery ? 'warning' : 'neutral';

    if (rel.tier === 'ally' || rel.tier === 'friendly') {
      mood = 'Warm';
      tone = 'positive';
      text = isPt
        ? rel.tier === 'ally'
          ? `E aí, ${mgrFirst}! Sempre bom cruzar com um amigo na beira do campo. Vou tentar arrancar pontos do ${userClub.name}, claro — mas depois do apito final o café fica por minha conta!`
          : `Fala, ${mgrFirst}! Tudo certo por aí no ${userClub.name}? Vai ser um grande duelo contra o ${nextOpp.name} — boa sorte na rodada, meu caro.`
        : rel.tier === 'ally'
        ? `Hey ${mgrFirst}! Always good catching up with a friend on the touchline. No favors during the 90 minutes against ${nextOpp.name}, of course—but drinks are on me after full time!`
        : `Hi ${mgrFirst}, hope all is well at ${userClub.name}. Looking forward to facing you this weekend—may the best side take the points.`;
    } else if (rel.tier === 'hostile' || rel.tier === 'cold' || fiery) {
      mood = rel.tier === 'hostile' ? 'Furious' : 'Combative';
      tone = 'warning';
      const memNote = rel.lastMemory ? (isPt ? ` Ainda não esqueci o que você andou falando.` : ` I haven't forgotten what you said either.`) : '';
      text = isPt
        ? rel.tier === 'hostile'
          ? `${state.managerName}, dispense a falsidade antes desse jogo.${memNote} Meu ${nextOpp.name} vai dar a resposta dentro de campo e calar o ${userClub.name}.`
          : `${state.managerName}, já ouvi conversa demais vindo do ${userClub.name}.${memNote} Quero ver sustentar isso contra o ${nextOpp.name} nesta rodada.`
        : rel.tier === 'hostile'
        ? `${state.managerName}, spare me the pleasantries before kickoff.${memNote} My ${nextOpp.name} side will do our talking on the pitch and shut ${userClub.name} down.`
        : `${state.managerName}, plenty of noise coming out of ${userClub.name} lately.${memNote} Let's see if your players back it up against ${nextOpp.name}.`;
    } else {
      text = isPt
        ? rel.hasHistory
          ? `Olá novamente, ${state.managerName}. Voltamos a nos encontrar nesta rodada — o ${nextOpp.name} está pronto para um grande teste tático contra o ${userClub.name}.`
          : `Prezado ${state.managerName}, aqui é ${nextOpp.manager}, do ${nextOpp.name}. ${isRival ? 'Clássico sempre tem um peso especial.' : 'Será um ótimo teste tático nesta rodada.'} Que vença o melhor em campo.`
        : rel.hasHistory
        ? `Good to speak again, ${state.managerName}. ${nextOpp.name} are ready for another sharp tactical test against ${userClub.name} this week.`
        : `Hello ${state.managerName}, ${nextOpp.manager} from ${nextOpp.name} here. ${isRival ? 'Derbies always carry extra edge.' : 'Looking forward to a sharp tactical battle this weekend.'} May the best side win.`;
    }

    pushIncomingChat(nextThreads, nextInbox, {
      threadId: `mgr_${nextOpp.id}`,
      contactName: nextOpp.manager,
      role: `Manager — ${nextOpp.name}`,
      clubId: nextOpp.id,
      clubName: nextOpp.name,
      category: 'manager',
      personality: mgrPers,
      defaultRelationship: isRival ? -35 : 0,
      mood,
      subject: isPt
        ? `Recado de ${nextOpp.manager} antes da Rodada ${state.week}`
        : `Message from ${nextOpp.manager} ahead of Matchweek ${state.week}`,
      text,
      tone,
      week: state.week,
    });
    outreachCount++;
  }

  // 1B. Unhappy bench player asks for more playing time (respects relationship & formality!)
  if (outreachCount < 2 && Math.random() < 0.45) {
    const benchedStar = userClub.players
      .filter((p) => !p.isStarter && p.rating >= 77 && p.injuredWeeks === 0)
      .sort((a, b) => b.rating - a.rating)[0];
    if (benchedStar) {
      const pRel = getRelCtx(`plr_${benchedStar.id}`, Math.round((benchedStar.morale - 50) * 1.2));
      const text = isPt
        ? pRel.tier === 'ally' || pRel.tier === 'friendly'
          ? `Fala, ${mgrFirst}! Você sabe o respeito que tenho por você e pelo projeto, mas estou voando nos treinos e morrendo de vontade de ajudar em campo. Dá pra me dar uns minutos na próxima rodada?`
          : pRel.tier === 'hostile' || pRel.tier === 'cold'
          ? `${state.managerName}, já cansei de esquentar banco no ${userClub.name}. Se eu não estou nos seus planos, seja direto comigo para eu conversar com o meu empresário.`
          : `Professor, preciso ser sincero: estou treinando forte, tenho nível para jogar e ficar no banco do ${userClub.name} está me incomodando. Posso contar com minutos na próxima rodada?`
        : pRel.tier === 'ally' || pRel.tier === 'friendly'
        ? `Hey ${mgrFirst}, you know how much I respect you and what we're building here—I'm feeling sharp in training and itching to help the lads out there. Any chance of a run-out this week?`
        : pRel.tier === 'hostile' || pRel.tier === 'cold'
        ? `${state.managerName}, I've had enough of sitting on the bench at ${userClub.name}. If I'm not in your plans, just tell me straight so my agent can look at options.`
        : `Boss, I need to be honest—I'm training hard and I'm too good to sit on the bench every week. Am I going to get a fair shot in the XI soon?`;
      pushIncomingChat(nextThreads, nextInbox, {
        threadId: `plr_${benchedStar.id}`,
        contactName: benchedStar.name,
        role: `${benchedStar.position} (${benchedStar.rating} OVR) — ${userClub.shortName}`,
        clubId: userClub.id,
        clubName: userClub.name,
        category: 'player',
        personality: getPlayerPersonality(benchedStar),
        defaultRelationship: Math.round((benchedStar.morale - 50) * 1.2),
        mood: pRel.tier === 'hostile' || pRel.tier === 'cold' ? 'Frustrated' : 'Unsettled',
        subject: isPt
          ? `${benchedStar.name} quer conversar sobre tempo de jogo`
          : `${benchedStar.name} wants to discuss playing time`,
        text,
        tone: pRel.tier === 'hostile' ? 'urgent' : 'warning',
        week: state.week,
      });
      outreachCount++;
    }
  }

  // Initialize incoming offers early so unsolicited manager approaches (1C) also register live offers!
  let nextOffers: TransferOffer[] = (state.incomingOffers ?? []).map((o) =>
    o.status === 'pending' && (o.season !== state.season || o.expiresWeek < state.week)
      ? { ...o, status: 'expired' as const }
      : o
  );

  // 1C. Unsolicited transfer approach from a wealthy club's manager for one of your stars!
  if (outreachCount < 2 && state.week >= 2 && Math.random() < 0.35) {
    const star = [...userClub.players]
      .filter((p) => p.isStarter)
      .sort((a, b) => b.rating - a.rating)[Math.floor(Math.random() * 4)];
    const richBuyer = Object.values(nextClubs)
      .filter((c) => c.id !== userClub.id && c.budgetM >= (star?.valueM ?? 999))
      .sort((a, b) => b.reputation - a.reputation)[Math.floor(Math.random() * 8)];
    if (star && richBuyer) {
      const bidEst = Number((star.valueM * 1.1).toFixed(1));
      const ceilingM = Number(
        Math.min(richBuyer.budgetM, Math.max(bidEst, star.valueM * 1.32)).toFixed(1)
      );
      const bRel = getRelCtx(`mgr_${richBuyer.id}`, 0);
      const text = isPt
        ? bRel.tier === 'ally' || bRel.tier === 'friendly'
          ? `Fala, ${mgrFirst}! Tudo bem? Estou te chamando direto pela nossa boa relação: estamos de olho no ${star.name} aqui no ${richBuyer.name} e podemos chegar perto de £${bidEst}M. Vale uma conversa?`
          : bRel.tier === 'hostile' || bRel.tier === 'cold'
          ? `${state.managerName}, direto ao ponto, sem rodeios: o ${richBuyer.name} quer o ${star.name} e tem £${bidEst}M na mesa. Vende ou vamos perder tempo?`
          : `Olá ${state.managerName}. Represento o interesse do ${richBuyer.name}: estamos monitorando o ${star.name} e podemos colocar cerca de £${bidEst}M na mesa. Vocês topam abrir negociação?`
        : bRel.tier === 'ally' || bRel.tier === 'friendly'
        ? `Hey ${mgrFirst}, hope you're well! Reaching out directly since we have a good rapport—we're keen on ${star.name} at ${richBuyer.name} and could put around £${bidEst}M on the table. Worth a chat?`
        : bRel.tier === 'hostile' || bRel.tier === 'cold'
        ? `${state.managerName}, straight to business: ${richBuyer.name} want ${star.name} and we're prepared to offer £${bidEst}M. Are we talking or not?`
        : `Hi ${state.managerName}. ${richBuyer.name} are monitoring ${star.name} closely and are prepared to put roughly £${bidEst}M on the table. Would you entertain talks?`;

      // Register as a real pending TransferOffer so it appears in Transfers & can be accepted/countered/closed!
      const hasLive = nextOffers.some(
        (o) => o.playerId === star.id && o.fromClubId === richBuyer.id && o.status === 'pending'
      );
      if (!hasLive) {
        nextOffers.unshift({
          id: `offer_uns_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
          season: state.season,
          week: state.week,
          expiresWeek: state.week + 2,
          playerId: star.id,
          playerName: star.name,
          position: star.position,
          rating: star.rating,
          age: star.age,
          fromClubId: richBuyer.id,
          fromClubName: richBuyer.name,
          offerM: bidEst,
          ceilingM,
          status: 'pending',
          clubMessage: text,
        });
      }

      pushIncomingChat(nextThreads, nextInbox, {
        threadId: `mgr_${richBuyer.id}`,
        contactName: richBuyer.manager,
        role: `Manager — ${richBuyer.name}`,
        clubId: richBuyer.id,
        clubName: richBuyer.name,
        category: 'manager',
        personality: getManagerPersonality(richBuyer.manager),
        defaultRelationship: 0,
        mood: 'Interested',
        subject: isPt
          ? `Sondagem do ${richBuyer.name} por ${star.name}`
          : `Transfer inquiry from ${richBuyer.name} for ${star.name}`,
        text,
        tone: 'neutral',
        week: state.week,
      });
      outreachCount++;
    }
  }

  // 1D. Board check-in on hot streak or slump (respects your relationship with the Chairman!)
  const recent3 = userClub.recentForm.slice(-3);
  const recentLosses = recent3.filter((r) => r === 'L').length;
  const recentWins = recent3.filter((r) => r === 'W').length;
  if (outreachCount < 2 && recent3.length === 3 && (recentLosses >= 2 || recentWins === 3)) {
    const isSlump = recentLosses >= 2;
    const chairRel = getRelCtx('board_chair', 40);
    const text = isPt
      ? isSlump
        ? chairRel.tier === 'ally' || chairRel.tier === 'friendly'
          ? `${mgrFirst}, sei da sua capacidade e confio no nosso projeto, mas essa sequência (${recent3.join('-')}) acendeu um alerta no conselho. O que você precisa de nós para virar a chave?`
          : `${state.managerName}, a diretoria perdeu a paciência com essa sequência (${recent3.join('-')}). Exigimos uma resposta imediata em campo ou teremos que reavaliar o comando.`
        : chairRel.tier === 'ally' || chairRel.tier === 'friendly'
        ? `Que fase espetacular, ${mgrFirst}! Três vitórias seguidas e #${userRank} na tabela — é um prazer trabalhar com você no ${userClub.name}. Continue assim!`
        : `Bons resultados recentes, ${state.managerName}. Três vitórias seguidas colocam o ${userClub.name} em #${userRank}. A diretoria espera que esse nível seja mantido.`
      : isSlump
      ? chairRel.tier === 'ally' || chairRel.tier === 'friendly'
        ? `${mgrFirst}, you know I back you and our long-term project, but this run (${recent3.join('-')}) has the board nervous. What do you need from us to turn it around?`
        : `${state.managerName}, the board's patience is wearing thin after this run (${recent3.join('-')}). We expect an immediate turnaround on the pitch.`
      : chairRel.tier === 'ally' || chairRel.tier === 'friendly'
      ? `What a run, ${mgrFirst}! Three wins on the bounce and #${userRank} in the table—it's a pleasure backing your vision at ${userClub.name}!`
      : `Good work lately, ${state.managerName}. Three consecutive wins have ${userClub.name} sitting #${userRank}—the board expects this standard to continue.`;

    pushIncomingChat(nextThreads, nextInbox, {
      threadId: 'board_chair',
      contactName: isPt ? 'Presidente do Clube' : 'Club Chairman',
      role: `Board of Directors (${userClub.shortName})`,
      clubId: userClub.id,
      clubName: userClub.name,
      category: 'board',
      personality: BOARD_PERSONALITY,
      defaultRelationship: 40,
      mood: isSlump ? 'Wary' : 'Delighted',
      subject: isPt
        ? isSlump
          ? 'Reunião urgente da Diretoria'
          : 'Elogios da Diretoria'
        : isSlump
        ? 'Board Concern Over Recent Form'
        : 'Board Delighted With Winning Run',
      text,
      tone: isSlump ? 'urgent' : 'positive',
      week: state.week,
    });
    outreachCount++;
  }

  // =========================================================================
  // PART 2: DYNAMIC REAL-WORLD & MACRO EVENTS (~60% chance per week)
  // Covers geopolitics, economy, climate, pop culture, tech, travel & football
  // =========================================================================
  if (Math.random() < 0.6) {
    const leaguePeers = Object.values(nextClubs).filter(
      (c) => c.leagueId === state.userLeagueId && c.id !== userClub.id
    );
    const randomRival =
      leaguePeers[Math.floor(Math.random() * leaguePeers.length)] ??
      Object.values(nextClubs).find((c) => c.id !== userClub.id)!;

    const roll = Math.random();

    const ptCountry = countryPt(userLeague.country);

    if (roll < 0.14) {
      // MACRO EVENT 1: Currency / Inflation Shock hits national economy
      const cut = userLeague.tier === 1 ? 5 : 2;
      for (const c of Object.values(nextClubs)) {
        if (c.leagueId === state.userLeagueId) {
          c.budgetM = Math.max(1, Number((c.budgetM - cut).toFixed(1)));
        }
      }
      nextStorylines.unshift({
        id: `story_econ_${Date.now()}`,
        title: isPt
          ? `Crise Cambial ${ptCountry.inCountry}`
          : `Economic & Currency Squeeze in ${userLeague.country}`,
        summary: isPt
          ? `Alta da inflação e queda da moeda local reduziram o poder de compra dos clubes (${userLeague.name}).`
          : `Inflation and currency volatility have tightened budgets across ${userLeague.name}.`,
        severity: 'high',
        createdWeek: state.week,
      });
      nextNews.unshift({
        id: `news_ev_econ_${Date.now()}`,
        week: state.week,
        outlet: isPt ? 'Reuters Brasil' : 'Financial Times',
        headline: isPt
          ? `ECONOMIA: Crise cambial ${ptCountry.inCountry} enxuga £${cut}M dos orçamentos (${userLeague.name})`
          : `WORLD ECONOMY: Currency slide in ${userLeague.country} wipes £${cut}M from ${userLeague.name} transfer budgets`,
        body: isPt
          ? `Diretorias adotam cautela financeira e clubes estrangeiros já monitoram oportunidades de mercado mais baratas.`
          : `Clubs across the division face tighter cashflow while foreign buyers circle for cut-price talent.`,
        category: 'board',
      });
    } else if (roll < 0.27) {
      // MACRO EVENT 2: Historic Heatwave / Extreme Storm disrupts match conditions
      for (const p of userClub.players) {
        p.fitness = clamp(p.fitness - 5, 50, 100);
      }
      nextModifiers.unshift({
        id: `ev_weather_${Date.now()}`,
        targetClubId: userClub.id,
        label: isPt ? 'Onda de calor extrema (desgaste físico)' : 'Extreme heatwave (heavy legs)',
        sourceAction: 'World Event',
        attackDelta: -1,
        midfieldDelta: -1,
        defenseDelta: 0,
        moraleBoost: 0,
        remainingWeeks: 1,
      });
      nextNews.unshift({
        id: `news_ev_weather_${Date.now()}`,
        week: state.week,
        outlet: isPt ? 'G1 / Clima' : 'BBC World News',
        headline: isPt
          ? `CLIMA EXTREMO: Onda de calor recorde castiga ${ptCountry.name} e preocupa preparadores físicos`
          : `EXTREME WEATHER: Record heatwave grips ${userLeague.country}, forcing hydration breaks and draining squads`,
        body: isPt
          ? `Com temperaturas acima dos 40°C, a intensidade nos treinos caiu e o desgaste físico promete pesar na próxima rodada.`
          : `Scorching temperatures have forced shorter training sessions and sapped stamina across the division.`,
        category: 'media',
      });
    } else if (roll < 0.40) {
      // MACRO EVENT 3: Global Pop-Culture / Music Star wears your club's retro shirt on world tour!
      const boostM = userLeague.tier === 1 ? 6 : 3;
      userClub.budgetM = Number((userClub.budgetM + boostM).toFixed(1));
      userClub.fanSupport = clamp(userClub.fanSupport + 8, 5, 100);
      userClub.morale = clamp(userClub.morale + 3, 5, 100);
      nextNews.unshift({
        id: `news_ev_pop_${Date.now()}`,
        week: state.week,
        outlet: isPt ? 'Rolling Stone / Cultura' : 'Variety',
        headline: isPt
          ? `CULTURA POP: Astro da música viraliza usando camisa retrô do ${userClub.name} em turnê mundial (+£${boostM}M)`
          : `POP CULTURE: Global music superstar wears vintage ${userClub.name} shirt on stadium tour (+£${boostM}M)`,
        body: isPt
          ? `As vendas internacionais de camisas explodiram nas últimas 48 horas, rendendo receita extra imediata e euforia na torcida.`
          : `International merch sales exploded overnight, handing the club a surprise £${boostM}M commercial windfall.`,
        category: 'media',
      });
    } else if (roll < 0.53 && randomRival) {
      // MACRO EVENT 4: Tech Billionaire / Sovereign Fund buys a rival club!
      randomRival.budgetM = Number((randomRival.budgetM + 45).toFixed(1));
      randomRival.morale = clamp(randomRival.morale + 10, 10, 100);
      nextStorylines.unshift({
        id: `story_takeover_${Date.now()}`,
        title: isPt
          ? `Bilionário da Tecnologia compra o ${randomRival.name}`
          : `Tech Billionaire Takeover at ${randomRival.name}`,
        summary: isPt
          ? `Novo fundo injetou £45M no ${randomRival.name} prometendo revolucionar o futebol em ${userLeague.country}.`
          : `A Silicon Valley consortium injected £45M into ${randomRival.name}, vowing to disrupt ${userLeague.name}.`,
        severity: 'high',
        createdWeek: state.week,
      });
      nextNews.unshift({
        id: `news_ev_tech_${Date.now()}`,
        week: state.week,
        outlet: isPt ? 'Bloomberg / Negócios' : 'Bloomberg',
        headline: isPt
          ? `NEGÓCIOS: Consórcio de IA e tecnologia compra o ${randomRival.name} e injeta £45M imediatos`
          : `BUSINESS: AI & Tech consortium completes takeover of ${randomRival.name} with £45M war chest`,
        body: isPt
          ? `O mercado da ${userLeague.name} promete esquentar com o novo poder financeiro do rival.`
          : `Rival boards are on high alert as ${randomRival.name} signals massive transfer ambitions.`,
        category: 'board',
      });
    } else if (roll < 0.65) {
      // MACRO EVENT 5: Global Streaming Documentary picks YOUR club!
      const docFee = userLeague.tier === 1 ? 8 : 4;
      userClub.budgetM = Number((userClub.budgetM + docFee).toFixed(1));
      userClub.fanSupport = clamp(userClub.fanSupport + 6, 5, 100);
      nextModifiers.unshift({
        id: `ev_doc_${Date.now()}`,
        targetClubId: userClub.id,
        label: isPt ? 'Câmeras do documentário no vestiário' : 'Streaming documentary spotlight',
        sourceAction: 'World Event',
        attackDelta: 1,
        midfieldDelta: 0,
        defenseDelta: -1,
        moraleBoost: 2,
        remainingWeeks: 2,
      });
      nextNews.unshift({
        id: `news_ev_doc_${Date.now()}`,
        week: state.week,
        outlet: isPt ? 'Omelete / Mídia' : 'The Hollywood Reporter',
        headline: isPt
          ? `STREAMING: Gigante global fecha série documental nos bastidores do ${userClub.name} (+£${docFee}M)`
          : `MEDIA: Global streaming giant signs behind-the-scenes documentary with ${userClub.name} (+£${docFee}M)`,
        body: isPt
          ? `As câmeras já circulam pelo CT. A visibilidade e o dinheiro animaram a diretoria, mas aumentam a pressão sobre ${state.managerName}.`
          : `Cameras are now inside the training ground—bringing £${docFee}M and global hype, plus extra scrutiny on ${state.managerName}.`,
        category: 'media',
      });
    } else if (roll < 0.77) {
      // MACRO EVENT 6: National Airline / Transit Strike disrupts travel!
      nextNews.unshift({
        id: `news_ev_strike_${Date.now()}`,
        week: state.week,
        outlet: isPt ? 'Agência Nacional' : 'Reuters',
        headline: isPt
          ? `SOCIEDADE: Greve geral nos aeroportos de ${userLeague.country} complica logística de viagens dos clubes`
          : `WORLD NEWS: Nationwide aviation & rail strike in ${userLeague.country} disrupts club travel logistics`,
        body: isPt
          ? `Delegações precisaram encarar longas viagens de ônibus antes da rodada, elevando o cansaço dos visitantes.`
          : `Away teams faced grueling coach journeys ahead of the weekend fixtures, testing squad depth.`,
        category: 'media',
      });
      if (nextOpp && nextFixture && nextFixture.awayClubId === userClub.id) {
        userClub.morale = clamp(userClub.morale - 3, 5, 100);
      } else if (nextOpp && nextFixture && nextFixture.awayClubId === nextOpp.id) {
        nextModifiers.unshift({
          id: `ev_strike_${Date.now()}`,
          targetClubId: nextOpp.id,
          label: isPt ? 'Viagem desgastante (greve aérea)' : 'Grueling bus travel (airline strike)',
          sourceAction: 'World Event',
          attackDelta: -1,
          midfieldDelta: -1,
          defenseDelta: 0,
          moraleBoost: -3,
          remainingWeeks: 1,
        });
      }
    } else if (roll < 0.89) {
      // MACRO EVENT 7: New Sports-Betting / Tax Regulation Debate OR Sports-Science Medical Breakthrough
      for (const p of userClub.players) {
        if (p.injuredWeeks > 0) p.injuredWeeks = Math.max(0, p.injuredWeeks - 1);
        p.fitness = clamp(p.fitness + 5, 50, 100);
      }
      nextNews.unshift({
        id: `news_ev_sci_${Date.now()}`,
        week: state.week,
        outlet: isPt ? 'Tech & Ciência' : 'MIT Technology Review',
        headline: isPt
          ? `CIÊNCIA: Nova tecnologia de recuperação muscular acelera retorno de lesionados no ${userClub.name}`
          : `SCIENCE: Breakthrough biometric recovery tech boosts fitness and speeds up injury healing at ${userClub.name}`,
        body: isPt
          ? `O departamento médico adotou o novo protocolo e reduziu em 1 semana o tempo de recuperação do elenco.`
          : `Club physios adopted the new protocol, shaving a week off active injuries and lifting squad sharpness.`,
        category: 'media',
      });
    } else {
      // MACRO EVENT 8: Youth Academy Breakthrough at YOUR club!
      const youth = userClub.players
        .filter((p) => p.age <= 21)
        .sort((a, b) => a.age - b.age)[0];
      if (youth) {
        youth.rating = clamp(youth.rating + 2, 60, 95);
        youth.morale = clamp(youth.morale + 10, 15, 100);
        youth.form = clamp(youth.form + 1.2, -5, 5);
        nextNews.unshift({
          id: `news_ev_youth_${Date.now()}`,
          week: state.week,
          outlet,
          headline: isPt
            ? `JOIA DA BASE: ${youth.name} brilha nos treinos do ${userClub.name}`
            : `ACADEMY BREAKTHROUGH: ${userClub.name} teenager ${youth.name} turns heads in training`,
          body: isPt
            ? `A torcida já pede chances para o jovem de ${youth.age} anos no time titular de ${state.managerName}.`
            : `Supporters are buzzing about the ${youth.age}-year-old prospect pushing for first-team minutes under ${state.managerName}.`,
          category: 'media',
        });
        pushIncomingChat(nextThreads, nextInbox, {
          threadId: 'scout_chief',
          contactName: 'Marco Bellini',
          role: `Chief Scout (${userClub.shortName})`,
          clubId: userClub.id,
          clubName: userClub.name,
          category: 'scout',
          personality: SCOUT_PERSONALITY,
          defaultRelationship: 55,
          mood: 'Excited',
          subject: isPt ? `Evolução absurda de ${youth.name}!` : `Breakout week for ${youth.name}!`,
          text: isPt
            ? `Chefe, o ${youth.name} voou nos treinos esta semana (+2 OVR, agora ${youth.rating}). Vale muito a pena dar minutos a ele!`
            : `Boss, ${youth.name} was electric in training this week (+2 OVR, now ${youth.rating}). Definitely worth giving him minutes!`,
          tone: 'positive',
          week: state.week,
        });
      }
    }
  }

  // =========================================================================
  // PART 3: TRANSFER MARKET - clubs reach out about players you've listed
  // =========================================================================
  const listedPlayers = userClub.players.filter((p) => p.listedForSale);
  if (userClub.players.length > 16) {
    for (const lp of listedPlayers) {
      const alreadyPending = nextOffers.some((o) => o.playerId === lp.id && o.status === 'pending');
      if (alreadyPending) continue;

      const ask = lp.askingPriceM ?? lp.valueM;
      const ratio = ask / Math.max(0.5, lp.valueM);
      // Overpriced players attract fewer suitors
      const chance = ratio > 1.5 ? 0.12 : ratio > 1.25 ? 0.3 : ratio > 1.05 ? 0.5 : 0.65;
      if (Math.random() > chance) continue;

      const buyers = Object.values(nextClubs)
        .filter(
          (c) =>
            c.id !== userClub.id &&
            c.budgetM >= Math.max(1, lp.valueM * 0.55) &&
            // Club must be a plausible destination for the player's level
            Math.abs(c.reputation - lp.rating) <= 14 &&
            c.players.length < 30
        )
        .sort(() => Math.random() - 0.5);
      const buyer = buyers[0];
      if (!buyer) continue;

      const offerM = Number(
        Math.min(buyer.budgetM, Math.max(0.5, lp.valueM * (0.7 + Math.random() * 0.35))).toFixed(1)
      );
      const ceilingM = Number(
        Math.min(buyer.budgetM, Math.max(offerM, lp.valueM * (1.05 + Math.random() * 0.3))).toFixed(1)
      );
      const mgrPers = getManagerPersonality(buyer.manager);
      const buyRel = getRelCtx(`mgr_${buyer.id}`, 0);
      const text = isPt
        ? buyRel.tier === 'ally' || buyRel.tier === 'friendly'
          ? `Fala, ${mgrFirst}! Tudo certo? Vi que você liberou o ${lp.name} para negócio — aqui no ${buyer.name} podemos oferecer £${offerM}M por ele. O que você acha?`
          : buyRel.tier === 'hostile' || buyRel.tier === 'cold'
          ? `${state.managerName}, negócio é negócio: o ${buyer.name} oferece £${offerM}M pelo ${lp.name}. Aceita ou seguimos em frente?`
          : buyRel.hasHistory
          ? `Olá novamente, ${state.managerName}. Vimos que ${lp.name} está disponível e queremos levá-lo para o ${buyer.name}. Nossa proposta é de £${offerM}M. Podemos conversar?`
          : `${state.managerName}, aqui é ${buyer.manager}, do ${buyer.name}. Vimos que ${lp.name} está disponível e queremos levá-lo. Nossa proposta é de £${offerM}M. Podemos conversar?`
        : buyRel.tier === 'ally' || buyRel.tier === 'friendly'
        ? `Hey ${mgrFirst}! Saw you've made ${lp.name} available—we'd love to bring him to ${buyer.name} for £${offerM}M. What do you think?`
        : buyRel.tier === 'hostile' || buyRel.tier === 'cold'
        ? `${state.managerName}, strictly business: ${buyer.name} are offering £${offerM}M for ${lp.name}. Take it or leave it.`
        : buyRel.hasHistory
        ? `Good to speak again, ${state.managerName}. We see ${lp.name} is available and ${buyer.name} would like to offer £${offerM}M. Shall we talk?`
        : `${state.managerName}, ${buyer.manager} from ${buyer.name} here. We see ${lp.name} is available and we'd like to take him. Our offer is £${offerM}M. Shall we talk?`;

      nextOffers.unshift({
        id: `offer_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        season: state.season,
        week: state.week,
        expiresWeek: state.week + 2,
        playerId: lp.id,
        playerName: lp.name,
        position: lp.position,
        age: lp.age,
        rating: lp.rating,
        fromClubId: buyer.id,
        fromClubName: buyer.name,
        offerM,
        ceilingM,
        status: 'pending',
        clubMessage: text,
      });

      pushIncomingChat(nextThreads, nextInbox, {
        threadId: `mgr_${buyer.id}`,
        contactName: buyer.manager,
        role: `Manager — ${buyer.name}`,
        clubId: buyer.id,
        clubName: buyer.name,
        category: 'manager',
        personality: mgrPers,
        defaultRelationship: 0,
        mood: 'Interested',
        subject: isPt
          ? `Proposta por ${lp.name}: £${offerM}M (${buyer.shortName})`
          : `Offer for ${lp.name}: £${offerM}M (${buyer.shortName})`,
        text,
        tone: 'positive',
        week: state.week,
      });
    }
  }
  nextOffers = nextOffers.slice(0, 40);

  // =========================================================================
  // PART 4: ACTIVE AI TRANSFER MARKET (AI-to-AI transfers & AI Free Agent signings)
  // Makes the football world feel alive every week, not just user transactions!
  // =========================================================================
  let nextFreeAgents = [...(state.freeAgents ?? [])];
  const nextTransferHistory = [...(state.transferHistory ?? [])];
  const aiClubs = Object.values(nextClubs).filter((c) => c.id !== userClub.id);

  // 4A. 3-4 AI-to-AI club transfers per week (at least 1 involving user's league + 2-3 across other leagues)
  const executeAiTransfer = (preferUserLeague: boolean, tIdx: number) => {
    const eligibleBuyers = aiClubs.filter((c) => c.budgetM >= 4 && c.players.length < 28);
    if (eligibleBuyers.length === 0) return;

    const leagueBuyers = preferUserLeague
      ? eligibleBuyers.filter((c) => c.leagueId === state.userLeagueId)
      : eligibleBuyers.filter((c) => c.leagueId !== state.userLeagueId);
    const buyerPool = leagueBuyers.length > 0 ? leagueBuyers : eligibleBuyers;
    const buyer = buyerPool[Math.floor(Math.random() * buyerPool.length)];

    const sellers = aiClubs.filter(
      (c) => c.id !== buyer.id && c.players.length > 19 && Math.abs(c.reputation - buyer.reputation) <= 12
    );
    if (sellers.length === 0) return;
    const seller = sellers[Math.floor(Math.random() * sellers.length)];

    const targetPool = seller.players.filter(
      (p) =>
        p.valueM >= 1 &&
        p.valueM <= buyer.budgetM * 0.8 &&
        p.rating >= buyer.reputation - 8 &&
        p.rating <= buyer.reputation + 5
    );
    if (targetPool.length === 0) return;
    const target = targetPool[Math.floor(Math.random() * targetPool.length)];
    const fee = Number(
      Math.min(buyer.budgetM, Math.max(0.5, target.valueM * (0.9 + Math.random() * 0.25))).toFixed(1)
    );

    seller.players = seller.players.filter((p) => p.id !== target.id);
    // Keep seller at 11 starters if a starter was sold
    if (target.isStarter) {
      const sub =
        seller.players.find((p) => !p.isStarter && p.position === target.position) ??
        seller.players.find((p) => !p.isStarter);
      if (sub) sub.isStarter = true;
    }
    seller.budgetM = Number((seller.budgetM + fee).toFixed(1));

    buyer.budgetM = Math.max(0, Number((buyer.budgetM - fee).toFixed(1)));
    buyer.players.push({
      ...target,
      isStarter: false,
      contractYears: target.age >= 33 ? 2 : 3 + Math.floor(Math.random() * 3),
      wageK: fairWeeklyWageK(target.rating, target.age),
      morale: 82,
    });

    nextTransferHistory.unshift({
      id: `tr_ai_world_${Date.now()}_${tIdx}_${Math.floor(Math.random() * 10000)}`,
      season: state.season,
      week: state.week,
      type: 'world',
      playerName: target.name,
      position: target.position,
      age: target.age,
      rating: target.rating,
      otherClubName: buyer.name,
      fromClubId: seller.id,
      fromClubName: seller.name,
      fromLeagueId: seller.leagueId,
      toClubId: buyer.id,
      toClubName: buyer.name,
      toLeagueId: buyer.leagueId,
      feeM: fee,
    });

    // Report notable transfers (user's league or £12M+ headline deals) in the press
    if (
      buyer.leagueId === state.userLeagueId ||
      seller.leagueId === state.userLeagueId ||
      fee >= 12
    ) {
      nextNews.unshift({
        id: `news_ai_mkt_${Date.now()}_${tIdx}_${Math.floor(Math.random() * 1000)}`,
        week: state.week,
        outlet: 'Fabrizio Romano',
        headline: isPt
          ? `MERCADO: ${buyer.name} contrata ${target.name} do ${seller.name} por £${fee}M`
          : `TRANSFER DONE: ${buyer.name} sign ${target.name} from ${seller.name} for £${fee}M`,
        body: isPt
          ? `O mercado segue agitado na Rodada ${state.week}: ${target.name} assina contrato e reforça o elenco de ${buyer.manager}.`
          : `Active market in Matchweek ${state.week} as ${buyer.manager} adds ${target.name} to strengthen ${buyer.name}.`,
        category: 'transfer',
      });
    }
  };

  // 1 transfer prioritizing user's league + 2-3 across other leagues
  executeAiTransfer(true, 0);
  const otherLeagueCount = Math.random() < 0.55 ? 3 : 2;
  for (let tIdx = 1; tIdx <= otherLeagueCount; tIdx++) {
    executeAiTransfer(false, tIdx);
  }

  // 4B. AI clubs actively compete for & sign Free Agents (~60% chance per week)
  if (nextFreeAgents.length > 0 && Math.random() < 0.6) {
    // High-competition free agents get snapped up faster!
    const sortedFA = [...nextFreeAgents].sort((a, b) => b.rating - a.rating);
    const pickIdx = Math.floor(Math.random() * Math.min(8, sortedFA.length));
    const fa = sortedFA[pickIdx];
    const comp = getFreeAgentCompetition(fa);
    const matchingBuyers = aiClubs.filter(
      (c) => c.players.length < 28 && c.reputation >= comp.minRep - 3
    );
    if (matchingBuyers.length > 0) {
      const buyer = matchingBuyers[Math.floor(Math.random() * matchingBuyers.length)];
      nextFreeAgents = nextFreeAgents.filter((p) => p.id !== fa.id);
      buyer.players.push({
        ...fa,
        isStarter: false,
        contractYears: fa.age >= 34 ? 1 + (Math.random() < 0.4 ? 1 : 0) : 2 + Math.floor(Math.random() * 3),
        valueM: Math.max(1, Number(((fa.rating - 64) * 0.85).toFixed(1))),
        wageK: fairWeeklyWageK(fa.rating, fa.age),
      });
      nextTransferHistory.unshift({
        id: `tr_ai_fa_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        season: state.season,
        week: state.week,
        type: 'world',
        playerName: fa.name,
        position: fa.position,
        age: fa.age,
        rating: fa.rating,
        otherClubName: buyer.name,
        fromClubName: isPt ? 'Agente Livre' : 'Free Agent',
        toClubId: buyer.id,
        toClubName: buyer.name,
        toLeagueId: buyer.leagueId,
        feeM: 0,
        isFreeAgent: true,
      });
      nextNews.unshift({
        id: `news_ai_fa_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        week: state.week,
        outlet: 'Fabrizio Romano',
        headline: isPt
          ? `AGENTE LIVRE: ${buyer.name} vence concorrência e fecha com ${fa.name}`
          : `FREE AGENT SIGNED: ${buyer.name} win the race for ${fa.name}`,
        body: isPt
          ? `Sem custos de transferência, ${fa.name} reforça o ${buyer.name} imediatamente.`
          : `Out of contract ${fa.name} has agreed terms with ${buyer.name} on a free transfer.`,
        category: 'transfer',
      });
    }
  }

  // =========================================================================
  // PART 5: MANAGERIAL CAROUSEL (AI Sackings/Hirings + Human Job Security)
  // =========================================================================
  const carousel = runManagerCarousel(
    state,
    nextClubs,
    nextThreads,
    nextInbox,
    nextNews,
    language
  );

  // Keep reference to getAgentPersonality used cleanly if needed
  void getAgentPersonality;

  // =========================================================================
  // PART 4B: FINAL-STRETCH RUN-IN DRAMA (Title, Promotion, Relegation pressure!)
  // =========================================================================
  const weeksLeft = state.maxWeeks - state.week;
  if (weeksLeft >= 1 && weeksLeft <= 5) {
    const uLeague = state.leagues[userClub.leagueId];
    const table = Object.values(nextClubs)
      .filter((c) => c.leagueId === userClub.leagueId)
      .sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
    const uIdx = table.findIndex((c) => c.id === userClub.id);
    const uRank = uIdx + 1;
    const leaderPts = table[0]?.points ?? 0;
    const promoSpots = uLeague?.tier === 2 ? uLeague.promotionSpots ?? 2 : 0;
    const promoCutoffPts = promoSpots > 0 ? table[promoSpots - 1]?.points ?? 0 : 0;
    const chaseCutoffPts = promoSpots > 0 ? table[promoSpots]?.points ?? 0 : 0;
    const relStartIdx = Math.max(0, table.length - (uLeague?.relegationSpots ?? 0));
    const safePts = uLeague?.relegationSpots ? table[Math.max(0, relStartIdx - 1)]?.points ?? 0 : 0;
    const outlet = uLeague?.mediaOutlets?.[0] ?? (isPt ? 'Globo Esporte' : 'Sky Sports');

    let runInHeadline = '';
    let runInBody = '';
    let runInInboxSubj = '';
    let runInInboxBody = '';

    if (promoSpots > 0 && (uRank <= promoSpots || promoCutoffPts - userClub.points <= 6)) {
      const gap = uRank <= promoSpots ? userClub.points - chaseCutoffPts : promoCutoffPts - userClub.points;
      runInHeadline = isPt
        ? `RETA FINAL PELO ACESSO: Faltam ${weeksLeft} ${weeksLeft === 1 ? 'rodada' : 'rodadas'} para o ${userClub.name} na ${uLeague.name}!`
        : `PROMOTION RUN-IN: ${weeksLeft} ${weeksLeft === 1 ? 'game' : 'games'} left as ${userClub.name} chase top-flight football!`;
      runInBody = isPt
        ? uRank <= promoSpots
          ? `Em #${uRank} (${userClub.points} pts, ${gap >= 0 ? `+${gap}` : gap} pts sobre a zona fora do acesso), o ${userClub.name} sente a pressão máxima da torcida na reta final!`
          : `Em #${uRank} (${userClub.points} pts), apenas ${gap} ponto(s) separam o ${userClub.name} da zona de acesso com ${weeksLeft} jogos restantes.`
        : uRank <= promoSpots
          ? `Sitting #${uRank} (${userClub.points} pts, ${gap} pts clear of the chasing pack), ${userClub.name} face huge pressure to seal promotion in the final ${weeksLeft} matches!`
          : `Sitting #${uRank} (${userClub.points} pts), ${userClub.name} are just ${gap} point(s) off the promotion spots with ${weeksLeft} games to go.`;
      if (weeksLeft <= 3) {
        runInInboxSubj = isPt
          ? `Pressão na Reta Final: ${weeksLeft} jogos pelo acesso!`
          : `Promotion Run-In: ${weeksLeft} decisive games left!`;
        runInInboxBody = isPt
          ? `${state.managerName}, a cidade inteira está mobilizada! Faltam apenas ${weeksLeft} jogos e o acesso à 1ª divisão está em jogo. Mantenha o vestiário focado — cada ponto agora vale milhões e muda o patamar do clube.`
          : `${state.managerName}, the whole city is on edge! Only ${weeksLeft} matches remain and top-flight promotion is on the line. Keep the dressing room locked in — every single point now defines the club's future.`;
      }
    } else if (uRank <= 2 && leaderPts - userClub.points <= 6) {
      runInHeadline = isPt
        ? `BRIGA PELO TÍTULO: ${userClub.name} entra nos últimos ${weeksLeft} jogos da ${uLeague.name}!`
        : `TITLE RACE HEATS UP: ${userClub.name} enter final ${weeksLeft} games of ${uLeague.name}!`;
      runInBody = isPt
        ? `Com ${userClub.points} pontos (#${uRank}), cada tropeço pode custar a taça na reta decisiva.`
        : `On ${userClub.points} points (#${uRank}), there is zero margin for error in the title decider.`;
    } else if (uLeague?.relegationSpots > 0 && (uIdx >= relStartIdx || userClub.points - safePts <= 4)) {
      runInHeadline = isPt
        ? `DRAMA CONTRA O REBAIXAMENTO: ${weeksLeft} finais para o ${userClub.name}!`
        : `RELEGATION SIX-POINTERS: ${weeksLeft} cup finals left for ${userClub.name}!`;
      runInBody = isPt
        ? `Em #${uRank} (${userClub.points} pts), o ${userClub.name} precisa reagir imediatamente para escapar da queda.`
        : `Sitting #${uRank} (${userClub.points} pts), ${userClub.name} face massive pressure to stay up.`;
    }

    if (runInHeadline) {
      nextNews.unshift({
        id: `news_runin_${state.season}_${state.week}`,
        week: state.week,
        outlet,
        headline: runInHeadline,
        body: runInBody,
        category: 'match',
      });
    }
    if (runInInboxSubj) {
      nextInbox.unshift({
        id: `msg_runin_${state.season}_${state.week}`,
        week: state.week,
        sender: isPt ? 'Diretoria do Clube' : 'Board of Directors',
        role: isPt ? 'Presidência' : 'Club Ownership',
        subject: runInInboxSubj,
        body: runInInboxBody,
        read: false,
        tone: 'warning',
        threadId: 'board_chair',
      });
    }
  }

  return evaluateSeasonRetirements(
    {
      ...state,
      clubs: nextClubs,
      freeAgents: nextFreeAgents,
      incomingOffers: nextOffers,
      transferHistory: nextTransferHistory.slice(0, 400),
      managerPool: carousel.managerPool,
      managerChanges: carousel.managerChanges,
      unemployed: carousel.unemployed,
      threads: nextThreads,
      inbox: nextInbox.slice(0, 40),
      news: nextNews.slice(0, 60),
      modifiers: nextModifiers,
      storylines: nextStorylines.slice(0, 8),
    },
    language
  );
}
