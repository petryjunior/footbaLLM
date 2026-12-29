import { createAllInitialClubs, LEAGUE_ORDER, LEAGUES } from '../data/leagues';
import {
  createInitialFreeAgents,
  fairWeeklyWageK,
  getFreeAgentCompetition,
  leagueToCountry,
} from '../data/freeAgents';
import {
  createInitialClubStaff,
  createInitialStaffMarket,
  PSYCHOLOGIST_PERSONALITY,
} from '../data/staff';
import {
  BOARD_PERSONALITY,
  SCOUT_PERSONALITY,
  getAgentPersonality,
  getManagerPersonality,
  getPlayerPersonality,
} from '../data/personalities';
import {
  createInitialContinentalCompetitions,
  simulateContinentalWeek,
} from './continental';
import {
  AIAdjudicationResult,
  AIChatResult,
  ActiveStoryline,
  Club,
  ContinentalCompId,
  ConversationThread,
  Fixture,
  GameState,
  InboxMessage,
  Language,
  LeagueId,
  MatchEvent,
  MatchModifier,
  NewsItem,
  Player,
  PlayerMatchGrade,
  Position,
  TransferBid,
  TransferOffer,
  TransferRecord,
  Tactics,
} from '../types/game';

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

/** Immediately removes any suspended or injured starters and promotes the best available bench replacement. */
export function replaceUnavailableStarters(club: Club): void {
  const unavailableStarters = club.players.filter(
    (p) => p.isStarter && (p.suspendedWeeks > 0 || p.injuredWeeks > 0)
  );
  for (const out of unavailableStarters) {
    out.isStarter = false;
    const replacement = [...club.players]
      .filter((p) => !p.isStarter && p.suspendedWeeks === 0 && p.injuredWeeks === 0)
      .sort((a, b) => {
        const aSame = a.position === out.position ? 1 : 0;
        const bSame = b.position === out.position ? 1 : 0;
        if (bSame !== aSame) return bSame - aSame;
        return b.rating - a.rating;
      })[0];
    if (replacement) replacement.isStarter = true;
  }
}

export function getLeagueTable(clubs: Record<string, Club>, leagueId: LeagueId): Club[] {
  return Object.values(clubs)
    .filter((c) => c.leagueId === leagueId)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const gdA = a.gf - a.ga;
      const gdB = b.gf - b.ga;
      if (gdB !== gdA) return gdB - gdA;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.name.localeCompare(b.name);
    });
}

export function getClubRank(clubs: Record<string, Club>, clubId: string): number {
  const club = clubs[clubId];
  if (!club) return 1;
  const table = getLeagueTable(clubs, club.leagueId);
  return table.findIndex((c) => c.id === clubId) + 1;
}

export function generateSeasonFixtures(clubIds: string[], leagueId: LeagueId): Fixture[] {
  // Shuffle teams slightly for varied seasons
  const teams = [...clubIds];
  for (let i = teams.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [teams[i], teams[j]] = [teams[j], teams[i]];
  }

  const n = teams.length; // 20 or 18
  const half = n / 2;
  const firstHalf: Fixture[] = [];

  const rotating = teams.slice(1);
  for (let round = 0; round < n - 1; round++) {
    const week = round + 1;
    const roundTeams = [teams[0], ...rotating];
    for (let i = 0; i < half; i++) {
      const t1 = roundTeams[i];
      const t2 = roundTeams[n - 1 - i];
      const flip = (round + i) % 2 === 1;
      firstHalf.push({
        id: `${leagueId}_w${week}_m${i + 1}`,
        leagueId,
        week,
        homeClubId: flip ? t2 : t1,
        awayClubId: flip ? t1 : t2,
        played: false,
      });
    }
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  // Second half: reverse home/away
  const secondHalf: Fixture[] = firstHalf.map((f, idx) => ({
    id: `${leagueId}_w${f.week + (n - 1)}_m${(idx % half) + 1}`,
    leagueId,
    week: f.week + (n - 1),
    homeClubId: f.awayClubId,
    awayClubId: f.homeClubId,
    played: false,
  }));

  return [...firstHalf, ...secondHalf];
}

export function getAvailableLineup(club: Club): Player[] {
  const available = club.players.filter((p) => p.injuredWeeks === 0 && p.suspendedWeeks === 0);
  const posOrder: Record<Position, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

  const rawStarters = available.filter((p) => p.isStarter);
  const starterById = new Map(rawStarters.map((p) => [p.id, p]));

  // Match TacticsPitchBoard's exact slot ordering: lineupOrder first, then posOrder / rating
  const ordered: Player[] = [];
  const placed = new Set<string>();
  for (const id of club.tactics.lineupOrder ?? []) {
    const p = starterById.get(id);
    if (p && !placed.has(p.id)) {
      ordered.push(p);
      placed.add(p.id);
    }
  }
  const unplacedStarters = rawStarters
    .filter((p) => !placed.has(p.id))
    .sort((a, b) => posOrder[a.position] - posOrder[b.position] || b.rating - a.rating);
  for (const p of unplacedStarters) {
    if (ordered.length >= 11) break;
    ordered.push(p);
    placed.add(p.id);
  }

  if (ordered.length >= 11) return ordered.slice(0, 11);

  const bench = available
    .filter((p) => !placed.has(p.id))
    .sort((a, b) => b.rating - a.rating);
  return [...ordered, ...bench].slice(0, 11);
}

export interface ClubMatchRatings {
  attack: number;
  midfield: number;
  defense: number;
  overall: number;
  activeModifierLabels: string[];
}

export function getPitchZonePosition(x: number): Position {
  if (x < 0.14) return 'GK';
  if (x < 0.36) return 'DEF';
  if (x < 0.64) return 'MID';
  return 'FWD';
}

export function getOutOfPositionMultiplier(natural: Position, assigned: Position): number {
  if (natural === assigned) return 1.0;
  if (natural === 'GK' || assigned === 'GK') return 0.55;
  const order: Record<Position, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
  const diff = Math.abs(order[natural] - order[assigned]);
  return diff === 1 ? 0.9 : 0.76;
}

export function computeClubRatings(club: Club, modifiers: MatchModifier[]): ClubMatchRatings {
  const rawLineup = getAvailableLineup(club);
  // Respect fixed slot order if present so customPositions map to the right players
  const byId = new Map(rawLineup.map((p) => [p.id, p]));
  const lineup: Player[] = [];
  const used = new Set<string>();
  for (const id of club.tactics.lineupOrder ?? []) {
    const p = byId.get(id);
    if (p && !used.has(p.id)) {
      lineup.push(p);
      used.add(p.id);
    }
  }
  for (const p of rawLineup) {
    if (!used.has(p.id)) lineup.push(p);
  }

  const customPos =
    club.tactics.customPositions && club.tactics.customPositions.length === 11
      ? club.tactics.customPositions
      : null;

  const entries = lineup.map((p, idx) => {
    const assignedPos: Position = customPos ? getPitchZonePosition(customPos[idx]?.[0] ?? 0.5) : p.position;
    const oopMult = getOutOfPositionMultiplier(p.position, assignedPos);
    const eff =
      p.rating * oopMult + p.form * 0.8 + (p.morale - 70) * 0.08 + (p.fitness - 85) * 0.06;
    return { player: p, assignedPos, eff };
  });

  const avg = (arr: typeof entries, fallback: number) =>
    arr.length > 0 ? arr.reduce((s, e) => s + e.eff, 0) / arr.length : fallback;

  const teamAvg = avg(entries, 75);
  const gkDef = entries.filter((e) => e.assignedPos === 'GK' || e.assignedPos === 'DEF');
  const mids = entries.filter((e) => e.assignedPos === 'MID');
  const fwds = entries.filter((e) => e.assignedPos === 'FWD');

  let attack = avg(fwds, teamAvg);
  let midfield = avg(mids, teamAvg);
  let defense = avg(gkDef, teamAvg);

  // Team morale effect
  const moraleShift = (club.morale - 70) * 0.08;
  attack += moraleShift;
  midfield += moraleShift;
  defense += moraleShift;

  // Tactics effect
  switch (club.tactics.mentality) {
    case 'Ultra-Defensive':
      attack -= 3.2;
      defense += 3.5;
      break;
    case 'Defensive':
      attack -= 1.8;
      defense += 2.2;
      break;
    case 'Attacking':
      attack += 2.2;
      defense -= 1.6;
      break;
    case 'All-Out Attack':
      attack += 3.8;
      defense -= 3.2;
      break;
    default:
      break;
  }

  switch (club.tactics.pressing) {
    case 'Low Block':
      defense += 1.2;
      midfield -= 1.0;
      break;
    case 'High Press':
      midfield += 1.2;
      attack += 0.8;
      defense -= 0.8;
      break;
    case 'Gegenpress':
      midfield += 1.8;
      attack += 1.3;
      defense -= 1.5;
      break;
    default:
      break;
  }

  // Apply AI-generated match modifiers
  const clubMods = modifiers.filter((m) => m.targetClubId === club.id && m.remainingWeeks > 0);
  const activeModifierLabels: string[] = [];
  for (const mod of clubMods) {
    const cleanLabel = (mod.label || '').trim();
    if (!cleanLabel || cleanLabel.toLowerCase() === 'undefined') continue;
    attack += mod.attackDelta + mod.moraleBoost * 0.1;
    midfield += mod.midfieldDelta + mod.moraleBoost * 0.1;
    defense += mod.defenseDelta + mod.moraleBoost * 0.1;
    const parts: string[] = [];
    if (mod.attackDelta) parts.push(`ATK ${mod.attackDelta > 0 ? '+' : ''}${mod.attackDelta}`);
    if (mod.midfieldDelta) parts.push(`MID ${mod.midfieldDelta > 0 ? '+' : ''}${mod.midfieldDelta}`);
    if (mod.defenseDelta) parts.push(`DEF ${mod.defenseDelta > 0 ? '+' : ''}${mod.defenseDelta}`);
    activeModifierLabels.push(`${cleanLabel}${parts.length ? ` (${parts.join(', ')})` : ''}`);
  }

  const overall = (attack + midfield + defense) / 3;
  return {
    attack: Number(attack.toFixed(1)),
    midfield: Number(midfield.toFixed(1)),
    defense: Number(defense.toFixed(1)),
    overall: Number(overall.toFixed(1)),
    activeModifierLabels,
  };
}

function samplePoisson(lambda: number): number {
  const safeLambda = clamp(lambda, 0.15, 4.8);
  const L = Math.exp(-safeLambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L && k < 9);
  return k - 1;
}

function pickWeightedPlayer(players: Player[], posWeights: Record<Position, number>): Player | undefined {
  if (players.length === 0) return undefined;
  const weights = players.map((p) => (posWeights[p.position] ?? 1) * Math.max(10, p.rating - 55));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < players.length; i++) {
    r -= weights[i];
    if (r <= 0) return players[i];
  }
  return players[0];
}

export function simulateMatch(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  modifiers: MatchModifier[],
  generateDetailedEvents: boolean
): {
  homeGoals: number;
  awayGoals: number;
  events: MatchEvent[];
  scorers: { clubId: string; playerId: string; assistId?: string }[];
  yellows: { clubId: string; playerId: string }[];
  reds: { clubId: string; playerId: string; games: number }[];
  injuries: { clubId: string; playerId: string; weeks: number; label: string }[];
  appliedModifiers: string[];
} {
  const homeR = computeClubRatings(homeClub, modifiers);
  const awayR = computeClubRatings(awayClub, modifiers);

  const homeAdvantage = 2.0;
  const homeDiff = (homeR.attack + homeR.midfield * 0.45 + homeAdvantage) - (awayR.defense + awayR.midfield * 0.45);
  const awayDiff = (awayR.attack + awayR.midfield * 0.45) - (homeR.defense + homeR.midfield * 0.45);

  const homeXG = clamp(1.38 + homeDiff * 0.085, 0.25, 3.8);
  const awayXG = clamp(1.12 + awayDiff * 0.085, 0.2, 3.5);

  const homeGoals = samplePoisson(homeXG);
  const awayGoals = samplePoisson(awayXG);

  const homeLineup = getAvailableLineup(homeClub);
  const awayLineup = getAvailableLineup(awayClub);

  const scorers: { clubId: string; playerId: string; assistId?: string }[] = [];
  const yellows: { clubId: string; playerId: string }[] = [];
  const reds: { clubId: string; playerId: string; games: number }[] = [];
  const injuries: { clubId: string; playerId: string; weeks: number; label: string }[] = [];
  const events: MatchEvent[] = [];

  const goalWeights: Record<Position, number> = { FWD: 5.5, MID: 2.6, DEF: 0.7, GK: 0.01 };
  const assistWeights: Record<Position, number> = { FWD: 3.0, MID: 4.5, DEF: 1.5, GK: 0.05 };

  const addGoals = (count: number, club: Club, lineup: Player[]) => {
    for (let i = 0; i < count; i++) {
      const scorer = pickWeightedPlayer(lineup, goalWeights);
      if (!scorer) continue;
      const others = lineup.filter((p) => p.id !== scorer.id);
      const assister = Math.random() < 0.72 ? pickWeightedPlayer(others, assistWeights) : undefined;
      scorers.push({ clubId: club.id, playerId: scorer.id, assistId: assister?.id });

      if (generateDetailedEvents) {
        const minute = Math.floor(Math.random() * 88) + 2;
        const flavors = [
          `clinical finish into the bottom corner!`,
          `thunderous strike from the edge of the box!`,
          `composed finish after breaking the offside trap.`,
          `towering header from a pinpoint delivery.`,
          `cool slot past the keeper at the near post.`,
        ];
        const flavor = flavors[Math.floor(Math.random() * flavors.length)];
        events.push({
          minute,
          type: 'goal',
          clubId: club.id,
          playerName: scorer.name,
          assistName: assister?.name,
          description: `${scorer.name} scores for ${club.shortName} — ${flavor}${
            assister ? ` (Assist: ${assister.name})` : ''
          }`,
        });
      }
    }
  };

  addGoals(homeGoals, homeClub, homeLineup);
  addGoals(awayGoals, awayClub, awayLineup);

  // Generate real yellow cards, occasional red cards, and fitness-weighted injuries for BOTH teams
  const processDisciplineAndInjuries = (club: Club, lineup: Player[]) => {
    const bookedIds = new Set<string>();
    const yellowCount = 1 + Math.floor(Math.random() * 3); // 1-3 yellows per side
    for (let i = 0; i < yellowCount; i++) {
      const p = lineup[Math.floor(Math.random() * lineup.length)];
      if (!p) continue;
      const minute = Math.floor(Math.random() * 86) + 4;
      if (bookedIds.has(p.id)) {
        // Second yellow -> RED CARD!
        reds.push({ clubId: club.id, playerId: p.id, games: 1 });
        if (generateDetailedEvents) {
          events.push({
            minute,
            type: 'red',
            clubId: club.id,
            playerName: p.name,
            description: `SECOND YELLOW & RED CARD! ${p.name} (${club.shortName}) is sent off after a reckless challenge!`,
          });
        }
      } else {
        bookedIds.add(p.id);
        yellows.push({ clubId: club.id, playerId: p.id });
        if (generateDetailedEvents) {
          events.push({
            minute,
            type: 'yellow',
            clubId: club.id,
            playerName: p.name,
            description: `Yellow card for ${p.name} (${club.shortName}) for a late tactical foul.`,
          });
        }
      }
    }

    // Straight red card chance (~6% per side)
    if (Math.random() < 0.06) {
      const p = lineup[Math.floor(Math.random() * lineup.length)];
      if (p && !reds.some((r) => r.playerId === p.id)) {
        const minute = Math.floor(Math.random() * 80) + 10;
        reds.push({ clubId: club.id, playerId: p.id, games: 2 });
        if (generateDetailedEvents) {
          events.push({
            minute,
            type: 'red',
            clubId: club.id,
            playerName: p.name,
            description: `STRAIGHT RED CARD! ${p.name} (${club.shortName}) sees red for a dangerous studs-up tackle!`,
          });
        }
      }
    }

    // Fitness-weighted injury chance (~12% base, higher if tired or Gegenpress)
    const pressMult = club.tactics.pressing === 'Gegenpress' ? 1.45 : 1.0;
    const tiredCandidate = lineup.find((p) => p.fitness < 74);
    const injuryProb = (tiredCandidate ? 0.19 : 0.11) * pressMult;
    if (Math.random() < injuryProb) {
      const victim = tiredCandidate ?? lineup[Math.floor(Math.random() * lineup.length)];
      if (victim) {
        const types = [
          { label: 'Hamstring strain', weeks: 2 },
          { label: 'Ankle sprain', weeks: 3 },
          { label: 'Thigh knock', weeks: 1 },
          { label: 'Calf tightness', weeks: 2 },
        ];
        const chosen = types[Math.floor(Math.random() * types.length)];
        const minute = Math.floor(Math.random() * 82) + 6;
        injuries.push({
          clubId: club.id,
          playerId: victim.id,
          weeks: chosen.weeks,
          label: chosen.label,
        });
        if (generateDetailedEvents) {
          events.push({
            minute,
            type: 'injury',
            clubId: club.id,
            playerName: victim.name,
            description: `INJURY CONCERN: ${victim.name} (${club.shortName}) pulls up with a ${chosen.label.toLowerCase()} (out ~${chosen.weeks}w).`,
          });
        }
      }
    }
  };

  processDisciplineAndInjuries(homeClub, homeLineup);
  processDisciplineAndInjuries(awayClub, awayLineup);

  if (generateDetailedEvents) {
    // Add lively atmospheric chances & tactical shifts
    const extraCount = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < extraCount; i++) {
      const isHome = Math.random() < 0.5;
      const club = isHome ? homeClub : awayClub;
      const lineup = isHome ? homeLineup : awayLineup;
      const player = lineup[Math.floor(Math.random() * lineup.length)];
      if (!player) continue;
      const minute = Math.floor(Math.random() * 89) + 1;
      if (Math.random() < 0.65) {
        events.push({
          minute,
          type: 'chance',
          clubId: club.id,
          playerName: player.name,
          description: `Big chance for ${club.shortName}! ${player.name} forces a sharp diving save.`,
        });
      } else {
        events.push({
          minute,
          type: 'tactical',
          clubId: club.id,
          description: `${club.name} shift into a ${club.tactics.pressing.toLowerCase()} to disrupt the tempo.`,
        });
      }
    }
    events.sort((a, b) => a.minute - b.minute);
  }

  const appliedModifiers = [
    ...homeR.activeModifierLabels.map((l) => `${homeClub.shortName}: ${l}`),
    ...awayR.activeModifierLabels.map((l) => `${awayClub.shortName}: ${l}`),
  ];

  return { homeGoals, awayGoals, events, scorers, yellows, reds, injuries, appliedModifiers };
}

export function simulateMatchweek(state: GameState, language: Language = 'en'): GameState {
  if (state.week > state.maxWeeks) return state;

  const nextClubs: Record<string, Club> = {};
  for (const [id, club] of Object.entries(state.clubs)) {
    nextClubs[id] = {
      ...club,
      recentForm: [...club.recentForm],
      players: club.players.map((p) => ({ ...p })),
    };
  }

  let userFixtureId: string | undefined;
  let userResultHeadline = '';
  let userResultBody = '';
  const matchAlerts: InboxMessage[] = [];

  const nextFixtures = state.fixtures.map((f) => {
    if (f.week !== state.week || f.played) return f;
    const home = nextClubs[f.homeClubId];
    const away = nextClubs[f.awayClubId];
    const isUserMatch = f.homeClubId === state.userClubId || f.awayClubId === state.userClubId;
    if (isUserMatch) userFixtureId = f.id;

    const homePlayedIds = new Set(getAvailableLineup(home).map((p) => p.id));
    const awayPlayedIds = new Set(getAvailableLineup(away).map((p) => p.id));

    const sim = simulateMatch(f, home, away, state.modifiers, isUserMatch);

    // Update table stats
    home.played += 1;
    away.played += 1;
    home.gf += sim.homeGoals;
    home.ga += sim.awayGoals;
    away.gf += sim.awayGoals;
    away.ga += sim.homeGoals;

    const homeOutcome: 'W' | 'D' | 'L' =
      sim.homeGoals > sim.awayGoals ? 'W' : sim.homeGoals < sim.awayGoals ? 'L' : 'D';
    const awayOutcome: 'W' | 'D' | 'L' =
      sim.awayGoals > sim.homeGoals ? 'W' : sim.awayGoals < sim.homeGoals ? 'L' : 'D';

    if (homeOutcome === 'W') {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
    } else if (homeOutcome === 'D') {
      home.drawn += 1;
      home.points += 1;
      away.drawn += 1;
      away.points += 1;
    } else {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
    }

    home.recentForm = [...home.recentForm, homeOutcome].slice(-5);
    away.recentForm = [...away.recentForm, awayOutcome].slice(-5);

    // Update morale & player stats
    const applyOutcomeToClub = (
      club: Club,
      outcome: 'W' | 'D' | 'L',
      oppId: string,
      playedIds: Set<string>
    ) => {
      const isRival = club.rivals.includes(oppId);
      const mult = isRival ? 1.6 : 1;
      const delta = outcome === 'W' ? Math.round(4 * mult) : outcome === 'L' ? Math.round(-4 * mult) : 0;
      club.morale = clamp(club.morale + delta, 10, 100);
      if (club.id === state.userClubId) {
        const losingStreak = club.recentForm.slice(-3).length === 3 && club.recentForm.slice(-3).every((r) => r === 'L');
        const bcDelta =
          outcome === 'W'
            ? isRival ? 5 : 3
            : outcome === 'L'
            ? (isRival ? -8 : -6) + (losingStreak ? -4 : 0)
            : 0;
        club.boardConfidence = clamp(club.boardConfidence + bcDelta, 5, 100);
        club.fanSupport = clamp(club.fanSupport + Math.round(delta * 1.1), 5, 100);
      }

      const pressDrain = club.tactics.pressing === 'Gegenpress' ? 8 : club.tactics.pressing === 'High Press' ? 6 : 4;
      for (const p of club.players) {
        const actuallyPlayed = playedIds.has(p.id);
        if (p.injuredWeeks > 0) p.injuredWeeks = Math.max(0, p.injuredWeeks - 1);
        if (p.suspendedWeeks > 0) p.suspendedWeeks = Math.max(0, p.suspendedWeeks - 1);

        if (actuallyPlayed) {
          p.fitness = clamp(p.fitness - pressDrain + 3, 55, 100);
          p.morale = clamp(p.morale + delta, 15, 100);
          p.form = clamp(p.form + (outcome === 'W' ? 0.5 : outcome === 'L' ? -0.5 : 0), -5, 5);
        } else {
          p.fitness = clamp(p.fitness + 8, 60, 100);
        }
      }
    };

    applyOutcomeToClub(home, homeOutcome, away.id, homePlayedIds);
    applyOutcomeToClub(away, awayOutcome, home.id, awayPlayedIds);

    // Credit goals & assists
    const goalsByPlayer: Record<string, number> = {};
    const assistsByPlayer: Record<string, number> = {};
    for (const s of sim.scorers) {
      const club = nextClubs[s.clubId];
      const scorer = club.players.find((p) => p.id === s.playerId);
      if (scorer) {
        scorer.goals += 1;
        goalsByPlayer[scorer.id] = (goalsByPlayer[scorer.id] ?? 0) + 1;
        scorer.form = clamp(scorer.form + 0.8, -5, 5);
        scorer.morale = clamp(scorer.morale + 3, 15, 100);
      }
      if (s.assistId) {
        const assister = club.players.find((p) => p.id === s.assistId);
        if (assister) {
          assister.assists += 1;
          assistsByPlayer[assister.id] = (assistsByPlayer[assister.id] ?? 0) + 1;
          assister.form = clamp(assister.form + 0.4, -5, 5);
        }
      }
    }

    // Apply yellow cards (auto 1-match ban every 5 yellows), red cards, and injuries!
    const isPt = language === 'pt-BR';
    for (const y of sim.yellows) {
      const c = nextClubs[y.clubId];
      const pl = c?.players.find((p) => p.id === y.playerId);
      if (!pl) continue;
      pl.yellowCards = (pl.yellowCards ?? 0) + 1;
      if (pl.yellowCards % 5 === 0) {
        pl.suspendedWeeks = Math.max(pl.suspendedWeeks, 1);
        if (c.id === state.userClubId) {
          matchAlerts.push({
            id: `msg_yc_ban_${pl.id}_${Date.now()}`,
            week: state.week,
            sender: isPt ? 'Tribunal Disciplinar' : 'League Discipline Committee',
            role: isPt ? 'Oficiais da Competição' : 'Competition Officials',
            subject: isPt
              ? `${pl.name} Suspenso (5 Cartões Amarelos)`
              : `${pl.name} Suspended (5 Yellow Cards)`,
            body: isPt
              ? `${pl.name} recebeu seu ${pl.yellowCards}º cartão amarelo na temporada e cumprirá suspensão automática de 1 partida.`
              : `${pl.name} picked up his ${pl.yellowCards}th yellow card of the season and will serve an automatic 1-match suspension.`,
            read: false,
            tone: 'warning',
          });
        }
      }
    }
    for (const r of sim.reds) {
      const c = nextClubs[r.clubId];
      const pl = c?.players.find((p) => p.id === r.playerId);
      if (!pl) continue;
      pl.redCards = (pl.redCards ?? 0) + 1;
      pl.suspendedWeeks = Math.max(pl.suspendedWeeks, r.games);
      if (c.id === state.userClubId) {
        matchAlerts.push({
          id: `msg_rc_ban_${pl.id}_${Date.now()}`,
          week: state.week,
          sender: isPt ? 'Tribunal Disciplinar' : 'League Discipline Committee',
          role: isPt ? 'Oficiais da Competição' : 'Competition Officials',
          subject: isPt
            ? `Suspensão por Cartão Vermelho: ${pl.name} (${r.games} ${r.games > 1 ? 'jogos' : 'jogo'})`
            : `Red Card Suspension: ${pl.name} (${r.games} match${r.games > 1 ? 'es' : ''})`,
          body: isPt
            ? `Após a expulsão na Rodada ${state.week}, ${pl.name} está suspenso por ${r.games} ${r.games > 1 ? 'partidas' : 'partida'}.`
            : `Following his sending off in Matchweek ${state.week}, ${pl.name} is suspended for ${r.games} match${r.games > 1 ? 'es' : ''}.`,
          read: false,
          tone: 'urgent',
        });
      }
    }
    for (const inj of sim.injuries) {
      const c = nextClubs[inj.clubId];
      const pl = c?.players.find((p) => p.id === inj.playerId);
      if (!pl) continue;
      pl.injuredWeeks = Math.max(pl.injuredWeeks, inj.weeks);
      pl.fitness = clamp(pl.fitness - 15, 40, 100);
      if (c.id === state.userClubId) {
        matchAlerts.push({
          id: `msg_inj_${pl.id}_${Date.now()}`,
          week: state.week,
          sender: isPt ? 'Departamento Médico' : 'Medical Department',
          role: isPt ? 'Fisioterapia do Clube' : 'Club Physio',
          subject: isPt
            ? `Boletim Médico: ${pl.name} (${inj.weeks} sem.)`
            : `Injury Report: ${pl.name} (${inj.weeks}w)`,
          body: isPt
            ? `${pl.name} sofreu uma lesão (${inj.label.toLowerCase()}) na Rodada ${state.week} e deve desfalcar o time por ${inj.weeks} ${inj.weeks > 1 ? 'semanas' : 'semana'}.`
            : `${pl.name} suffered a ${inj.label.toLowerCase()} during Matchweek ${state.week} and is expected to miss ${inj.weeks} week${inj.weeks > 1 ? 's' : ''}.`,
          read: false,
          tone: 'urgent',
        });
      }
    }

    replaceUnavailableStarters(home);
    replaceUnavailableStarters(away);

    // Compute realistic post-match player grades (1.0 - 10.0) ONLY for players who actually played!
    const gradeClubLineup = (
      club: Club,
      outcome: 'W' | 'D' | 'L',
      goalsConceded: number,
      playedIds: Set<string>
    ): PlayerMatchGrade[] => {
      const lineup = club.players.filter((p) => playedIds.has(p.id));
      const grades: PlayerMatchGrade[] = [];
      for (const p of lineup) {
        const g = goalsByPlayer[p.id] ?? 0;
        const a = assistsByPlayer[p.id] ?? 0;
        const hasYellow = sim.yellows.some((y) => y.playerId === p.id);
        const hasRed = sim.reds.some((r) => r.playerId === p.id);

        let grade = 6.55;
        grade += outcome === 'W' ? 0.45 : outcome === 'L' ? -0.4 : 0.05;
        grade += g * 1.05 + a * 0.65;
        if (hasYellow) grade -= 0.3;
        if (hasRed) grade -= 1.5;
        if (p.position === 'GK' || p.position === 'DEF') {
          if (goalsConceded === 0) grade += 0.55;
          else grade -= Math.min(1.2, goalsConceded * 0.25);
        }
        grade += p.form * 0.08 + (Math.random() - 0.5) * 0.7;
        const finalGrade = Number(clamp(grade, 4.2, 9.9).toFixed(1));

        p.appearances = (p.appearances ?? 0) + 1;
        p.ratingSum = Number(((p.ratingSum ?? 0) + finalGrade).toFixed(2));
        p.lastMatchRating = finalGrade;

        grades.push({
          playerId: p.id,
          name: p.name,
          position: p.position,
          rating: finalGrade,
          goals: g,
          assists: a,
        });
      }
      // Mark Man of the Match for this side
      if (grades.length > 0) {
        grades.sort((x, y) => y.rating - x.rating);
        grades[0].isMotm = true;
      }
      return grades;
    };

    const homeGrades = gradeClubLineup(home, homeOutcome, sim.awayGoals, homePlayedIds);
    const awayGrades = gradeClubLineup(away, awayOutcome, sim.homeGoals, awayPlayedIds);
    const userPlayerRatings = isUserMatch
      ? f.homeClubId === state.userClubId
        ? homeGrades
        : awayGrades
      : undefined;

    if (isUserMatch) {
      const userIsHome = f.homeClubId === state.userClubId;
      const userGoals = userIsHome ? sim.homeGoals : sim.awayGoals;
      const oppGoals = userIsHome ? sim.awayGoals : sim.homeGoals;
      const oppName = userIsHome ? away.name : home.name;
      const userClubName = nextClubs[state.userClubId].name;
      const leagueName = state.leagues[state.userLeagueId]?.name ?? 'League';
      const isPt = language === 'pt-BR';

      if (userGoals > oppGoals) {
        userResultHeadline = isPt
          ? `${userClubName} vence ${oppName} por ${sim.homeGoals}-${sim.awayGoals} na Rodada ${state.week}`
          : `${userClubName} defeat ${oppName} ${sim.homeGoals}-${sim.awayGoals} in Matchweek ${state.week}`;
        userResultBody = isPt
          ? `A equipe de ${state.managerName} garante os três pontos${
              sim.appliedModifiers.length ? ` com a preparação da semana fazendo a diferença (${sim.appliedModifiers.join('; ')})` : ''
            }.`
          : `${state.managerName}'s side take all three points${
              sim.appliedModifiers.length ? ` with pre-match preparation paying off (${sim.appliedModifiers.join('; ')})` : ''
            }.`;
      } else if (userGoals < oppGoals) {
        userResultHeadline = isPt
          ? `${oppName} supera ${userClubName} (${sim.homeGoals}-${sim.awayGoals}) na Rodada ${state.week}`
          : `${oppName} edge past ${userClubName} (${sim.homeGoals}-${sim.awayGoals})`;
        userResultBody = isPt
          ? `A derrota na Rodada ${state.week} aumenta a pressão sobre o trabalho de ${state.managerName}.`
          : `Questions are already being asked after a tough Matchweek ${state.week} defeat for ${state.managerName}.`;
      } else {
        userResultHeadline = isPt
          ? `Tudo igual: ${home.name} e ${away.name} empatam em ${sim.homeGoals}-${sim.awayGoals}`
          : `Honors even as ${home.name} and ${away.name} draw ${sim.homeGoals}-${sim.awayGoals}`;
        userResultBody = isPt
          ? `Um ponto disputado na Rodada ${state.week} mantém a tabela da ${leagueName} embolada.`
          : `A hard-fought point in Matchweek ${state.week} keeps the ${leagueName} table tight.`;
      }
    }

    return {
      ...f,
      played: true,
      homeGoals: sim.homeGoals,
      awayGoals: sim.awayGoals,
      events: sim.events,
      appliedModifiers: sim.appliedModifiers,
      playerRatings: userPlayerRatings,
    };
  });

  // Simulate continental competitions (Champions League & Copa Libertadores) for this week
  const contResult = state.continental
    ? simulateContinentalWeek(
        state.continental,
        state.week,
        nextClubs,
        state.modifiers,
        state.userClubId
      )
    : { continental: state.continental, news: [] };

  // Decay modifiers
  const nextModifiers = state.modifiers
    .map((m) => ({ ...m, remainingWeeks: m.remainingWeeks - 1 }))
    .filter((m) => m.remainingWeeks > 0);

  const userLeague = state.leagues[state.userLeagueId];
  const combinedNews = [
    ...contResult.news,
    ...(userResultHeadline
      ? [
          {
            id: `news_mw_${state.week}_${Date.now()}`,
            week: state.week,
            outlet: userLeague?.mediaOutlets[0] ?? 'Sky Sports',
            headline: userResultHeadline,
            body: userResultBody,
            category: 'match' as const,
          },
        ]
      : []),
    ...state.news,
  ].slice(0, 60);

  const resetThreads: Record<string, ConversationThread> = {};
  for (const [tid, th] of Object.entries(state.threads ?? {})) {
    resetThreads[tid] = { ...th, messagesThisWeek: 0 };
  }

  return {
    ...state,
    week: state.week + 1,
    clubs: nextClubs,
    fixtures: nextFixtures,
    continental: contResult.continental,
    modifiers: nextModifiers,
    news: combinedNews,
    inbox: [...matchAlerts, ...state.inbox].slice(0, 40),
    threads: resetThreads,
    actionsRemainingThisWeek: state.maxActionsPerWeek,
    weekActionsResolved: false,
    lastMatchFixtureId: userFixtureId,
  };
}

function syncInboxToThreads(
  threads: Record<string, ConversationThread>,
  clubs: Record<string, Club>,
  userClubId: string,
  week: number,
  inboxMessages: Array<{
    id: string;
    sender: string;
    role: string;
    subject: string;
    body: string;
  }>
): { threads: Record<string, ConversationThread>; threadIdsByMsgId: Record<string, string> } {
  const nextThreads: Record<string, ConversationThread> = { ...threads };
  const threadIdsByMsgId: Record<string, string> = {};
  const userClub = clubs[userClubId];

  for (const msg of inboxMessages) {
    const safeSender = String(msg.sender ?? '').trim() || 'Club Staff';
    const safeRole = String(msg.role ?? '').trim();
    const senderLower = safeSender.toLowerCase();
    const roleLower = safeRole.toLowerCase();

    let threadId = '';
    let baseThread: ConversationThread | null = null;

    // 1. Board / Chairman / Ownership
    if (
      senderLower.includes('board') ||
      senderLower.includes('chairman') ||
      roleLower.includes('ownership') ||
      roleLower.includes('board')
    ) {
      threadId = 'board_chair';
      baseThread = nextThreads[threadId] ?? {
        id: threadId,
        contactId: threadId,
        contactName: 'Club Chairman',
        role: `Board of Directors (${userClub.shortName})`,
        clubId: userClub.id,
        clubName: userClub.name,
        category: 'board',
        personality: BOARD_PERSONALITY,
        relationship: 40,
        mood: 'Expectant',
        messages: [],
        lastUpdatedWeek: week,
      };
    }

    // 2. Chief Scout
    if (!baseThread && (senderLower.includes('scout') || roleLower.includes('scout'))) {
      threadId = 'scout_chief';
      baseThread = nextThreads[threadId] ?? {
        id: threadId,
        contactId: threadId,
        contactName: 'Marco Bellini',
        role: `Chief Scout (${userClub.shortName})`,
        clubId: userClub.id,
        clubName: userClub.name,
        category: 'scout',
        personality: SCOUT_PERSONALITY,
        relationship: 55,
        mood: 'Helpful',
        messages: [],
        lastUpdatedWeek: week,
      };
    }

    // 3. Matching Rival Manager
    if (!baseThread) {
      const matchedClub = Object.values(clubs).find(
        (c) =>
          c.id !== userClubId &&
          (c.manager.toLowerCase() === senderLower ||
            senderLower.includes(c.manager.toLowerCase()))
      );
      if (matchedClub) {
        threadId = `mgr_${matchedClub.id}`;
        const isRival = userClub.rivals.includes(matchedClub.id);
        baseThread = nextThreads[threadId] ?? {
          id: threadId,
          contactId: threadId,
          contactName: matchedClub.manager,
          role: `Manager — ${matchedClub.name}`,
          clubId: matchedClub.id,
          clubName: matchedClub.name,
          category: 'manager',
          personality: getManagerPersonality(matchedClub.manager),
          relationship: isRival ? -35 : 0,
          mood: isRival ? 'Wary' : 'Neutral',
          messages: [],
          lastUpdatedWeek: week,
        };
      }
    }

    // 4. Matching Squad Player
    if (!baseThread) {
      const matchedPlayer = userClub.players.find(
        (p) =>
          p.name.toLowerCase() === senderLower ||
          senderLower.includes(p.name.toLowerCase()) ||
          (roleLower.includes('captain') && p.traits?.some((t) => t.toLowerCase().includes('captain')))
      );
      if (matchedPlayer) {
        threadId = `plr_${matchedPlayer.id}`;
        baseThread = nextThreads[threadId] ?? {
          id: threadId,
          contactId: threadId,
          contactName: matchedPlayer.name,
          role: `${matchedPlayer.position} (${matchedPlayer.rating} OVR) — ${userClub.shortName}`,
          clubId: userClub.id,
          clubName: userClub.name,
          category: 'player',
          personality: getPlayerPersonality(matchedPlayer),
          relationship: Math.round((matchedPlayer.morale - 50) * 1.2),
          mood: matchedPlayer.morale >= 70 ? 'Happy' : 'Unsettled',
          messages: [],
          lastUpdatedWeek: week,
        };
      }
    }

    // 5. Fallback: Agent, Assistant Manager, Sporting Director, etc.
    if (!baseThread) {
      const slug = safeSender.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'staff';
      const isAgent = senderLower.includes('agent') || roleLower.includes('agent');
      threadId = isAgent ? `agt_${slug}` : `staff_${slug}`;
      baseThread = nextThreads[threadId] ?? {
        id: threadId,
        contactId: threadId,
        contactName: safeSender,
        role: safeRole || `${userClub.shortName} Staff`,
        clubId: userClub.id,
        clubName: userClub.name,
        category: isAgent ? 'agent' : 'board',
        personality: isAgent ? getAgentPersonality(safeSender) : BOARD_PERSONALITY,
        relationship: isAgent ? 5 : 45,
        mood: 'Active',
        messages: [],
        lastUpdatedWeek: week,
      };
    }

    const formattedText = msg.subject ? `[${msg.subject}]\n${msg.body}` : msg.body;
    nextThreads[threadId] = {
      ...baseThread,
      lastUpdatedWeek: week,
      messages: [
        ...baseThread.messages,
        {
          id: `m_inbox_${msg.id}`,
          week,
          sender: 'contact',
          text: formattedText,
        },
      ],
    };
    threadIdsByMsgId[msg.id] = threadId;
  }

  return { threads: nextThreads, threadIdsByMsgId };
}

export function applyAIAdjudication(
  state: GameState,
  directives: string[],
  result: AIAdjudicationResult,
  contextClubId?: string
): GameState {
  const nextClubs: Record<string, Club> = {};
  for (const [id, club] of Object.entries(state.clubs)) {
    nextClubs[id] = {
      ...club,
      players: club.players.map((p) => ({ ...p })),
    };
  }

  const userClub = nextClubs[state.userClubId];
  const effectsSummary: string[] = [];
  const eff = result.effects ?? {};

  if (eff.teamMoraleDelta) {
    const d = clamp(Math.round(eff.teamMoraleDelta), -25, 25);
    userClub.morale = clamp(userClub.morale + d, 5, 100);
    effectsSummary.push(`Team Morale ${d > 0 ? '+' : ''}${d}`);
  }
  if (eff.boardConfidenceDelta) {
    const d = clamp(Math.round(eff.boardConfidenceDelta), -25, 25);
    userClub.boardConfidence = clamp(userClub.boardConfidence + d, 5, 100);
    effectsSummary.push(`Board Confidence ${d > 0 ? '+' : ''}${d}`);
  }
  if (eff.fanSupportDelta) {
    const d = clamp(Math.round(eff.fanSupportDelta), -25, 25);
    userClub.fanSupport = clamp(userClub.fanSupport + d, 5, 100);
    effectsSummary.push(`Fan Support ${d > 0 ? '+' : ''}${d}`);
  }
  if (eff.budgetDeltaM) {
    const d = Number(eff.budgetDeltaM.toFixed(1));
    userClub.budgetM = Math.max(0, Number((userClub.budgetM + d).toFixed(1)));
    effectsSummary.push(`Budget ${d > 0 ? '+£' : '-£'}${Math.abs(d)}M`);
  }

  // Player updates (resilient to missing/renamed playerName field from AI)
  for (const rawPu of eff.playerUpdates ?? []) {
    if (!rawPu || typeof rawPu !== 'object') continue;
    const puObj = rawPu as unknown as Record<string, unknown>;
    const rawName = String(puObj.playerName ?? puObj.name ?? puObj.player ?? '').trim();
    if (!rawName) continue;
    const pu = rawPu;
    const needle = rawName.toLowerCase();
    const player = userClub.players.find(
      (p) => p.name.toLowerCase().includes(needle) || needle.includes(p.name.toLowerCase())
    );
    if (!player) continue;
    const changes: string[] = [];
    if (pu.moraleDelta) {
      player.morale = clamp(player.morale + Math.round(pu.moraleDelta), 10, 100);
      changes.push(`Morale ${pu.moraleDelta > 0 ? '+' : ''}${Math.round(pu.moraleDelta)}`);
    }
    if (pu.formDelta) {
      player.form = clamp(player.form + pu.formDelta, -5, 5);
      changes.push(`Form ${pu.formDelta > 0 ? '+' : ''}${pu.formDelta}`);
    }
    if (pu.fitnessDelta) {
      player.fitness = clamp(player.fitness + Math.round(pu.fitnessDelta), 30, 100);
      changes.push(`Fitness ${pu.fitnessDelta > 0 ? '+' : ''}${Math.round(pu.fitnessDelta)}`);
    }
    if (pu.ratingDelta) {
      const rd = clamp(Math.round(pu.ratingDelta), -3, 3);
      player.rating = clamp(player.rating + rd, 55, 97);
      changes.push(`OVR ${rd > 0 ? '+' : ''}${rd}`);
    }
    if (pu.injuredWeeksDelta && pu.injuredWeeksDelta > 0) {
      player.injuredWeeks += Math.round(pu.injuredWeeksDelta);
      changes.push(`Injured (${player.injuredWeeks}w)`);
    }
    if (pu.suspendedWeeksDelta && pu.suspendedWeeksDelta > 0) {
      player.suspendedWeeks += Math.round(pu.suspendedWeeksDelta);
      changes.push(`Suspended (${player.suspendedWeeks}w)`);
    }
    if (changes.length) {
      effectsSummary.push(`${player.name}: ${changes.join(', ')}`);
    }
  }
  replaceUnavailableStarters(userClub);

  // Transfers (resilient to AI field variations, arrives immediately, syncs Bids & Transfer Log!)
  let nextTransferBids = [...(state.transferBids ?? [])];
  let nextTransferHistory = [...(state.transferHistory ?? [])];
  let nextIncomingOffers = [...(state.incomingOffers ?? [])];
  const autoTransferNews: NewsItem[] = [];

  for (const rawTr of eff.transfers ?? []) {
    const tr = rawTr as unknown as Record<string, unknown>;
    const rawType = String(tr.type ?? tr.action ?? 'sign').toLowerCase();
    const pName = String(tr.playerName ?? tr.player ?? tr.name ?? '').trim();
    if (!pName) continue;

    const needle = pName.toLowerCase();
    // If the player is ALREADY on the user's squad, any transfer involving them MUST be a SALE, never a signing!
    const ownIdx = userClub.players.findIndex(
      (p) =>
        p.name.toLowerCase() === needle ||
        (needle.length >= 4 && p.name.toLowerCase().includes(needle)) ||
        (p.name.length >= 4 && needle.includes(p.name.toLowerCase()))
    );
    const isSell = rawType === 'sell' || rawType === 'out' || ownIdx !== -1;
    const isSign =
      !isSell &&
      (rawType === 'sign' || rawType === 'buy' || rawType === 'in' || rawType === 'transfer');

    let rawFee = Number(tr.feeM ?? tr.fee ?? tr.amount ?? 0) || 0;
    // Normalize if AI mistakenly wrote raw pounds (e.g. 15000000 -> 15) or thousands (15000 -> 15)
    if (rawFee >= 100000) rawFee = rawFee / 1_000_000;
    else if (rawFee >= 1000) rawFee = rawFee / 1000;
    const fee = Math.max(0, Number(rawFee.toFixed(1)));

    if (isSign) {
      if (fee > userClub.budgetM + 15) continue; // Safety guard against impossible overspend
      const actualFee = Math.min(fee, userClub.budgetM);
      userClub.budgetM = Math.max(0, Number((userClub.budgetM - actualFee).toFixed(1)));

      let movedPlayer: Player | undefined;
      let sellerClub: Club | undefined;
      let sellerName = String(tr.otherClubName ?? 'Club');
      // First pass: exact name match across clubs; second pass: substring match
      for (const exactOnly of [true, false]) {
        if (movedPlayer) break;
        for (const c of Object.values(nextClubs)) {
          if (c.id === userClub.id) continue;
          const idx = c.players.findIndex((p) =>
            exactOnly
              ? p.name.toLowerCase() === needle
              : p.name.toLowerCase().includes(needle) || needle.includes(p.name.toLowerCase())
          );
          if (idx !== -1) {
            movedPlayer = {
              ...c.players[idx],
              isStarter: false,
              morale: 86,
              traits: Array.from(new Set([...(c.players[idx].traits ?? []), 'New Signing'])),
            };
            sellerClub = c;
            sellerName = c.name;
            c.players.splice(idx, 1);
            c.budgetM = Number((c.budgetM + fee).toFixed(1));
            break;
          }
        }
      }

      if (!movedPlayer) {
        movedPlayer = {
          id: `signed_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          name: pName,
          position: (tr.position as Position) ?? 'MID',
          age: Number(tr.age) || 23,
          rating: clamp(Number(tr.rating) || 80, 65, 93),
          morale: 86,
          fitness: 95,
          form: 1,
          valueM: Math.max(fee, 10),
          wageK: Math.round(Math.max(40, fee * 2.2)),
          goals: 0,
          assists: 0,
          yellowCards: 0,
          redCards: 0,
          appearances: 0,
          ratingSum: 0,
          lastMatchRating: undefined,
          injuredWeeks: 0,
          suspendedWeeks: 0,
          isStarter: false,
          traits: ['New Signing'],
        };
      }

      if (!userClub.players.some((p) => p.name.toLowerCase() === movedPlayer!.name.toLowerCase())) {
        userClub.players.push(movedPlayer);
      }

      nextTransferBids = nextTransferBids.map((b) =>
        b.playerName.toLowerCase().includes(needle) || needle.includes(b.playerName.toLowerCase())
          ? {
              ...b,
              status: 'completed' as const,
              offeredFeeM: fee,
              sellerMessage: `Deal completed via negotiation for £${fee}M! ${movedPlayer!.name} has joined your squad.`,
            }
          : b
      );

      nextTransferHistory.unshift({
        id: `tr_ai_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        season: state.season,
        week: state.week,
        type: 'in',
        playerName: movedPlayer.name,
        position: movedPlayer.position,
        age: movedPlayer.age,
        rating: movedPlayer.rating,
        otherClubName: sellerName,
        fromClubId: sellerClub?.id,
        fromClubName: sellerName,
        fromLeagueId: sellerClub?.leagueId,
        toClubId: userClub.id,
        toClubName: userClub.name,
        toLeagueId: userClub.leagueId,
        feeM: fee,
      });

      autoTransferNews.push({
        id: `news_ai_tr_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        week: state.week,
        outlet: 'Fabrizio Romano',
        headline: `HERE WE GO! ${userClub.name} sign ${movedPlayer.name} from ${sellerName} for £${fee}M`,
        body: `Negotiations succeeded! ${movedPlayer.name} (${movedPlayer.rating} OVR) has arrived immediately at ${userClub.stadium}.`,
        category: 'transfer',
      });

      effectsSummary.push(`SIGNED ${movedPlayer.name} (${movedPlayer.rating} OVR) for £${fee}M`);
    } else if (isSell) {
      const idx = ownIdx;
      // Players can only leave if listed for sale or a club has a live offer on the table
      const candidate = idx !== -1 ? userClub.players[idx] : undefined;
      const liveOffer = candidate
        ? nextIncomingOffers.find((o) => o.playerId === candidate.id && o.status === 'pending')
        : undefined;
      if (candidate && (candidate.listedForSale || liveOffer) && userClub.players.length > 16) {
        const [sold] = userClub.players.splice(idx, 1);
        if (sold.isStarter) {
          const replacement = [...userClub.players]
            .filter((p) => !p.isStarter && p.suspendedWeeks === 0 && p.injuredWeeks === 0)
            .sort((a, b) => (b.position === sold.position ? 1 : 0) - (a.position === sold.position ? 1 : 0) || b.rating - a.rating)[0];
          if (replacement) replacement.isStarter = true;
        }
        const sellFee = liveOffer ? Math.min(fee || liveOffer.offerM, liveOffer.ceilingM) : fee;
        const otherNeedle = String(tr.otherClubName ?? '').trim().toLowerCase();
        const buyerClub =
          (contextClubId && contextClubId !== userClub.id && nextClubs[contextClubId]) ||
          (liveOffer && nextClubs[liveOffer.fromClubId]) ||
          (otherNeedle
            ? Object.values(nextClubs).find(
                (c) =>
                  c.id !== userClub.id &&
                  (c.name.toLowerCase() === otherNeedle ||
                    c.name.toLowerCase().includes(otherNeedle) ||
                    otherNeedle.includes(c.name.toLowerCase()))
              )
            : undefined);
        if (buyerClub) {
          buyerClub.players.push({ ...sold, isStarter: false, listedForSale: false, askingPriceM: undefined });
          buyerClub.budgetM = Math.max(0, Number((buyerClub.budgetM - sellFee).toFixed(1)));
        }
        userClub.budgetM = Number((userClub.budgetM + sellFee).toFixed(1));
        nextIncomingOffers = nextIncomingOffers.map((o) =>
          o.playerId === sold.id && o.status === 'pending'
            ? { ...o, status: o === liveOffer ? ('completed' as const) : ('expired' as const), offerM: o === liveOffer ? sellFee : o.offerM }
            : o
        );
        nextTransferHistory.unshift({
          id: `tr_ai_out_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          season: state.season,
          week: state.week,
          type: 'out',
          playerName: sold.name,
          position: sold.position,
          age: sold.age,
          rating: sold.rating,
          otherClubName: buyerClub?.name ?? String(tr.otherClubName ?? 'Club'),
          fromClubId: userClub.id,
          fromClubName: userClub.name,
          fromLeagueId: userClub.leagueId,
          toClubId: buyerClub?.id,
          toClubName: buyerClub?.name ?? String(tr.otherClubName ?? 'Club'),
          toLeagueId: buyerClub?.leagueId,
          feeM: sellFee,
        });
        effectsSummary.push(`SOLD ${sold.name} to ${buyerClub?.name ?? 'Club'} for £${sellFee}M`);
      }
    }
  }

  // Match Modifiers
  const nextFixture = state.fixtures.find(
    (f) =>
      f.week === state.week &&
      !f.played &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
  );
  const nextOpponentId = nextFixture
    ? nextFixture.homeClubId === state.userClubId
      ? nextFixture.awayClubId
      : nextFixture.homeClubId
    : undefined;

  const newModifiers: MatchModifier[] = [];
  for (const rawMod of eff.matchModifiers ?? []) {
    const mod = rawMod as unknown as Record<string, unknown>;
    const rawLabel =
      (typeof mod.label === 'string' && mod.label.trim()) ||
      (typeof mod.name === 'string' && mod.name.trim()) ||
      (typeof mod.description === 'string' && mod.description.trim()) ||
      '';

    const atk = clamp(Number(mod.attackDelta ?? 0) || 0, -6, 6);
    const mid = clamp(Number(mod.midfieldDelta ?? 0) || 0, -6, 6);
    const def = clamp(Number(mod.defenseDelta ?? 0) || 0, -6, 6);
    const mBoost = clamp(Number(mod.moraleBoost ?? 0) || 0, -15, 15);
    const duration = clamp(Math.round(Number(mod.durationWeeks ?? 1) || 1), 1, 5);

    // Skip empty/malformed modifiers
    if (!rawLabel && atk === 0 && mid === 0 && def === 0 && mBoost === 0) continue;
    const label = rawLabel || (atk + mid + def + mBoost >= 0 ? 'Tactical & Morale Boost' : 'Pre-Match Disruption');

    let targetClubId = state.userClubId;
    if (mod.target === 'next_opponent' && nextOpponentId) {
      targetClubId = nextOpponentId;
    } else if (mod.target === 'club' && typeof mod.clubName === 'string' && mod.clubName) {
      const found = Object.values(nextClubs).find((c) =>
        c.name.toLowerCase().includes((mod.clubName as string).toLowerCase())
      );
      if (found) targetClubId = found.id;
    }

    newModifiers.push({
      id: `mod_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      targetClubId,
      label,
      sourceAction: directives.join(' | '),
      attackDelta: atk,
      midfieldDelta: mid,
      defenseDelta: def,
      moraleBoost: mBoost,
      remainingWeeks: duration,
    });

    const targetName = nextClubs[targetClubId]?.shortName ?? targetClubId;
    effectsSummary.push(
      `Match Effect [${targetName}]: ${label} (ATK ${atk >= 0 ? '+' : ''}${atk}, MID ${mid >= 0 ? '+' : ''}${mid}, DEF ${def >= 0 ? '+' : ''}${def}, ${duration}w)`
    );
  }

  // Storylines (resilient to AI variations & filters out empty/malformed items)
  let nextStorylines: ActiveStoryline[] = [...state.storylines].filter(
    (s) => Boolean(s.title?.trim() || s.summary?.trim())
  );
  if (eff.resolvedStorylineTitles?.length) {
    const resolvedLower = eff.resolvedStorylineTitles
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .map((t) => t.toLowerCase());
    nextStorylines = nextStorylines.filter(
      (s) => !resolvedLower.some((r) => (s.title ?? '').toLowerCase().includes(r))
    );
  }
  for (const rawNsItem of eff.newStorylines ?? []) {
    const rawNs = rawNsItem as unknown;
    let title = '';
    let summary = '';
    let severity: 'low' | 'medium' | 'high' = 'medium';
    if (typeof rawNs === 'string') {
      title = rawNs.trim();
    } else if (rawNs && typeof rawNs === 'object') {
      const obj = rawNs as unknown as Record<string, unknown>;
      title = String(obj.title ?? obj.name ?? obj.headline ?? '').trim();
      summary = String(obj.summary ?? obj.description ?? obj.body ?? '').trim();
      const sev = String(obj.severity ?? 'medium').toLowerCase();
      if (sev === 'low' || sev === 'medium' || sev === 'high') severity = sev;
    }
    if (!title && !summary) continue;
    nextStorylines.unshift({
      id: `story_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      title: title || summary.slice(0, 60),
      summary: summary || title,
      severity,
      createdWeek: state.week,
    });
  }
  nextStorylines = nextStorylines.slice(0, 8);

  // News & Inbox (resilient to AI variations & filters out empty/malformed items)
  const addedNews: NewsItem[] = [];
  for (let i = 0; i < (result.headlines ?? []).length; i++) {
    const rawH = result.headlines[i] as unknown;
    let outlet = state.leagues[state.userLeagueId]?.mediaOutlets[0] ?? 'The Athletic';
    let headline = '';
    let body = '';
    let category: NewsItem['category'] = 'media';

    if (typeof rawH === 'string') {
      headline = rawH.trim();
    } else if (rawH && typeof rawH === 'object') {
      const obj = rawH as Record<string, unknown>;
      if (typeof obj.outlet === 'string' && obj.outlet.trim()) outlet = obj.outlet.trim();
      headline = String(obj.headline ?? obj.title ?? '').trim();
      body = String(obj.body ?? obj.text ?? obj.summary ?? '').trim();
      const cat = String(obj.category ?? 'media').toLowerCase();
      if (
        cat === 'transfer' ||
        cat === 'drama' ||
        cat === 'match' ||
        cat === 'board' ||
        cat === 'media'
      ) {
        category = cat;
      }
    }
    if (!headline && !body) continue;
    addedNews.push({
      id: `news_${Date.now()}_${i}`,
      week: state.week,
      outlet,
      headline: headline || body.slice(0, 90),
      body,
      category,
    });
  }

  const rawAddedInbox = (result.inboxMessages ?? []).map((m, i) => ({
    id: `msg_${Date.now()}_${i}`,
    week: state.week,
    sender: m.sender,
    role: m.role,
    subject: m.subject,
    body: m.body,
    read: false,
    tone: m.tone || 'neutral',
  }));

  const synced = syncInboxToThreads(
    state.threads ?? {},
    nextClubs,
    state.userClubId,
    state.week,
    rawAddedInbox
  );

  // Apply public relationship changes & memories (e.g. trashing a rival manager in press/directives)
  const finalThreads: Record<string, ConversationThread> = { ...synced.threads };
  for (const rc of eff.relationshipChanges ?? []) {
    const needle = (rc.name || '').trim().toLowerCase();
    const delta = clamp(Math.round(Number(rc.delta) || 0), -40, 25);
    if (!needle || delta === 0) continue;

    let tid = '';
    let base: ConversationThread | null = null;

    if (rc.targetType === 'manager') {
      const matchedClub = Object.values(nextClubs).find(
        (c) =>
          c.id !== state.userClubId &&
          (c.manager.toLowerCase().includes(needle) ||
            needle.includes(c.manager.toLowerCase()) ||
            c.name.toLowerCase().includes(needle))
      );
      if (matchedClub) {
        tid = `mgr_${matchedClub.id}`;
        const isRival = userClub.rivals.includes(matchedClub.id);
        base = finalThreads[tid] ?? {
          id: tid,
          contactId: tid,
          contactName: matchedClub.manager,
          role: `Manager — ${matchedClub.name}`,
          clubId: matchedClub.id,
          clubName: matchedClub.name,
          category: 'manager',
          personality: getManagerPersonality(matchedClub.manager),
          relationship: isRival ? -35 : 0,
          mood: isRival ? 'Wary' : 'Neutral',
          messages: [],
          lastUpdatedWeek: state.week,
        };
      }
    } else if (rc.targetType === 'player') {
      const matchedPlayer = userClub.players.find(
        (p) => p.name.toLowerCase().includes(needle) || needle.includes(p.name.toLowerCase())
      );
      if (matchedPlayer) {
        tid = `plr_${matchedPlayer.id}`;
        base = finalThreads[tid] ?? {
          id: tid,
          contactId: tid,
          contactName: matchedPlayer.name,
          role: `${matchedPlayer.position} (${matchedPlayer.rating} OVR) — ${userClub.shortName}`,
          clubId: userClub.id,
          clubName: userClub.name,
          category: 'player',
          personality: getPlayerPersonality(matchedPlayer),
          relationship: Math.round((matchedPlayer.morale - 50) * 1.2),
          mood: 'Neutral',
          messages: [],
          lastUpdatedWeek: state.week,
        };
      }
    } else if (rc.targetType === 'board') {
      tid = 'board_chair';
      base = finalThreads[tid] ?? null;
    }

    if (base && tid) {
      const memNote = `W${state.week}: ${rc.reason || (delta < 0 ? 'Public criticism' : 'Public praise')}`;
      finalThreads[tid] = {
        ...base,
        relationship: clamp(base.relationship + delta, -100, 100),
        mood: delta <= -12 ? 'Furious' : delta < 0 ? 'Annoyed' : delta >= 10 ? 'Pleased' : base.mood,
        memories: [memNote, ...(base.memories ?? [])].slice(0, 6),
      };
      effectsSummary.push(
        `Relationship [${base.contactName}]: ${delta > 0 ? '+' : ''}${delta}${rc.reason ? ` (${rc.reason})` : ''}`
      );
    }
  }

  const addedInbox = rawAddedInbox.map((m) => ({
    ...m,
    threadId: synced.threadIdsByMsgId[m.id],
  }));

  const actionRecord = {
    id: `act_${Date.now()}`,
    week: state.week,
    directives,
    narrative: result.narrative,
    effectsSummary,
    tokensUsed: result.tokensUsed,
  };

  return {
    ...state,
    clubs: nextClubs,
    modifiers: [...newModifiers, ...state.modifiers],
    storylines: nextStorylines,
    news: [...autoTransferNews, ...addedNews, ...state.news].slice(0, 60),
    inbox: [...addedInbox, ...state.inbox].slice(0, 40),
    threads: finalThreads,
    transferBids: nextTransferBids.slice(0, 30),
    incomingOffers: nextIncomingOffers,
    transferHistory: nextTransferHistory.slice(0, 400),
    actionLog: [actionRecord, ...state.actionLog].slice(0, 50),
    actionsRemainingThisWeek: Math.max(0, state.actionsRemainingThisWeek - directives.length),
    weekActionsResolved: true,
    totalTokensUsed: {
      input: state.totalTokensUsed.input + (result.tokensUsed?.input ?? 0),
      output: state.totalTokensUsed.output + (result.tokensUsed?.output ?? 0),
    },
  };
}

export function applyContactReply(
  state: GameState,
  thread: ConversationThread,
  userMessage: string,
  result: AIChatResult
): GameState {
  // Compute how many times the user has already chatted with THIS contact this week
  const prevCountThisWeek =
    thread.lastUpdatedWeek === state.week ? thread.messagesThisWeek ?? 0 : 0;

  // Negotiations (any Agent thread, or active transfer/deal talk with a Manager/Board) are exempt from weekly fatigue!
  const isNegotiationText =
    /£|\d+\s*m\b|bid|offer|transfer|sign|sell|buy|swap|loan|wage|clause|fee|price|deal|proposta|negocia|comprar|vender|contratar|troca|empr[eé]stimo|valor|sal[aá]rio|multa/i.test(
      userMessage
    );
  const hasActiveClubBid =
    !!thread.clubId &&
    (state.transferBids ?? []).some(
      (b) =>
        b.fromClubId === thread.clubId &&
        (b.status === 'accepted' || b.status === 'countered')
    );
  const isNegotiation =
    thread.category === 'agent' ||
    ((thread.category === 'manager' || thread.category === 'board') &&
      (isNegotiationText || hasActiveClubBid));

  const nextCountThisWeek = isNegotiation ? prevCountThisWeek : prevCountThisWeek + 1;

  // Enforce strict anti-spam caps, diminishing returns (2nd chat), and fatigue backfire (3rd+ chat)
  // Applies ONLY within a single matchweek (resets every week) and never blocks active negotiations or scouting
  const exemptFromFatigue = thread.category === 'scout' || isNegotiation;
  const rawEff = result.effects ?? {};
  const isSpamming = !exemptFromFatigue && nextCountThisWeek >= 3;
  const isDiminished = !exemptFromFatigue && nextCountThisWeek === 2;

  const capPos = (val: number | undefined, maxFirst: number, minNeg: number) => {
    if (!val) return 0;
    if (val < 0) return clamp(val, minNeg, 0);
    if (isSpamming) return 0; // 3rd+ chat this week gives ZERO positive boost
    if (isDiminished) return Math.min(Math.floor(maxFirst / 2), Math.floor(val / 2));
    return Math.min(maxFirst, val);
  };

  // Fallback safety net: if negotiating with an Agent (or foreign Player) and the AI confirms
  // the deal is done in prose but forgot to populate effects.transfers, trigger the signing automatically!
  let resolvedTransfers = [...(rawEff.transfers ?? [])];
  if (
    resolvedTransfers.length === 0 &&
    thread.clubId &&
    thread.clubId !== state.userClubId &&
    (thread.category === 'agent' || thread.category === 'player')
  ) {
    const replyLower = (result.reply ?? '').toLowerCase();
    const confirmsDeal =
      /\b(deal is done|deal done|we have a deal|it'?s a deal|agreed to|accept(?:s|ed)? (?:the |your )?(?:offer|bid|deal|terms)|welcome to|he'?s yours|signing is complete|done deal|neg[oó]cio fechado|acordo fechado|est[aá] fechado|fechado!|fechamos|contrato assinado|aceitamos (?:a |sua )?proposta|ele [eé] seu|bem-vindo|tudo certo para a transfer[eê]ncia|vamos fechar|fechar o neg[oó]cio)\b/i.test(
        replyLower
      );
    const rejectsDeal =
      /\b(not (?:a )?deal|no deal|cannot accept|can't accept|won't accept|reject|refuse|too low|not enough|counter-?offer|n[aã]o (?:est[aá] )?fechado|n[aã]o aceit|recus|insuficiente|muito baixo|contraproposta|precisamos de mais|ainda n[aã]o)\b/i.test(
        replyLower
      );

    if (confirmsDeal && !rejectsDeal) {
      const sellerClub = state.clubs[thread.clubId];
      const userClubCurr = state.clubs[state.userClubId];
      const targetName = thread.contactName.replace(/\s*\(Agent\)$/i, '').trim().toLowerCase();
      const targetPlayer = sellerClub?.players.find(
        (p) =>
          p.name.toLowerCase() === targetName ||
          p.name.toLowerCase().includes(targetName) ||
          targetName.includes(p.name.toLowerCase())
      );

      if (
        sellerClub &&
        targetPlayer &&
        !userClubCurr.players.some((p) => p.id === targetPlayer.id)
      ) {
        // Extract fee from reply or userMessage (e.g. "£18M", "18 milhões", "15.5m")
        const combinedText = `${result.reply} ${userMessage}`;
        const feeMatch = combinedText.match(
          /(?:£|€|\$|r\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:m\b|milh[oõ]es|million)/i
        );
        const existingBid = (state.transferBids ?? []).find(
          (b) =>
            b.playerId === targetPlayer.id ||
            b.playerName.toLowerCase() === targetPlayer.name.toLowerCase()
        );
        let inferredFee = feeMatch
          ? Number(feeMatch[1].replace(',', '.'))
          : existingBid?.offeredFeeM ?? targetPlayer.valueM;
        if (!Number.isFinite(inferredFee) || inferredFee < 0) {
          inferredFee = targetPlayer.valueM;
        }
        inferredFee = Number(Math.min(inferredFee, userClubCurr.budgetM).toFixed(1));

        resolvedTransfers.push({
          type: 'sign',
          playerName: targetPlayer.name,
          position: targetPlayer.position,
          age: targetPlayer.age,
          rating: targetPlayer.rating,
          feeM: inferredFee,
          otherClubName: sellerClub.name,
        });
      }
    }
  }

  const sanitizedEffects: AIAdjudicationResult['effects'] = {
    teamMoraleDelta: capPos(rawEff.teamMoraleDelta, 4, -8),
    boardConfidenceDelta: capPos(rawEff.boardConfidenceDelta, 4, -10),
    fanSupportDelta: capPos(rawEff.fanSupportDelta, 4, -8),
    budgetDeltaM: isSpamming
      ? Math.min(0, rawEff.budgetDeltaM ?? 0)
      : rawEff.budgetDeltaM,
    transfers: resolvedTransfers, // Negotiations can always close a deal!
    newStorylines: rawEff.newStorylines,
    resolvedStorylineTitles: rawEff.resolvedStorylineTitles,
    // Match modifiers from direct chat: allowed only on 1st chat of the week, capped to [-2, +2]
    matchModifiers:
      nextCountThisWeek === 1
        ? (rawEff.matchModifiers ?? []).slice(0, 1).map((m) => ({
            ...m,
            attackDelta: clamp(Number(m.attackDelta ?? 0) || 0, -2, 2),
            midfieldDelta: clamp(Number(m.midfieldDelta ?? 0) || 0, -2, 2),
            defenseDelta: clamp(Number(m.defenseDelta ?? 0) || 0, -2, 2),
            moraleBoost: clamp(Number(m.moraleBoost ?? 0) || 0, -5, 5),
            durationWeeks: 1,
          }))
        : [],
    playerUpdates: (rawEff.playerUpdates ?? []).map((pu) => ({
      ...pu,
      moraleDelta: capPos(pu.moraleDelta, 5, -12),
      formDelta:
        (pu.formDelta ?? 0) > 0
          ? isSpamming || isDiminished
            ? 0
            : Math.min(0.4, pu.formDelta ?? 0)
          : Math.max(-0.8, pu.formDelta ?? 0),
      fitnessDelta: capPos(pu.fitnessDelta, 3, -8),
      ratingDelta: 0, // Conversations cannot magically inflate OVR
    })),
  };

  let relDelta = capPos(result.relationshipDelta ?? 0, 8, -15);
  const fatigueNotes: string[] = [];

  // Over-talking / micromanagement backfire on 3rd+ chat in the same week!
  if (isSpamming) {
    relDelta = Math.min(relDelta, -5);
    fatigueNotes.push('Over-talking fatigue (Relationship -5)');
    if (thread.category === 'player') {
      const existingUpdate = sanitizedEffects.playerUpdates?.find((p) =>
        (p.playerName ?? '').toLowerCase().includes(thread.contactName.toLowerCase())
      );
      if (existingUpdate) {
        existingUpdate.moraleDelta = Math.min(existingUpdate.moraleDelta ?? 0, -3);
      } else {
        sanitizedEffects.playerUpdates = [
          ...(sanitizedEffects.playerUpdates ?? []),
          { playerName: thread.contactName, moraleDelta: -3 },
        ];
      }
    }
  } else if (isDiminished) {
    fatigueNotes.push('Diminishing returns (2nd talk this week)');
  }

  // Reuse applyAIAdjudication for all mechanical mutations without consuming actionLog / weekly directive cap
  const tempResult: AIAdjudicationResult = {
    narrative: result.reply,
    headlines: result.headlines ?? [],
    inboxMessages: [],
    effects: sanitizedEffects,
    tokensUsed: result.tokensUsed,
  };
  const mutated = applyAIAdjudication(
    state,
    [`Chat with ${thread.contactName}: ${userMessage}`],
    tempResult,
    thread.clubId
  );
  const latestSummary = [...(mutated.actionLog[0]?.effectsSummary ?? []), ...fatigueNotes];

  const now = Date.now();
  const updatedThread: ConversationThread = {
    ...thread,
    relationship: clamp(thread.relationship + Math.round(relDelta), -100, 100),
    mood: isSpamming ? 'Annoyed' : result.mood || thread.mood,
    lastUpdatedWeek: state.week,
    messagesThisWeek: nextCountThisWeek,
    messages: [
      ...thread.messages,
      {
        id: `m_u_${now}`,
        week: state.week,
        sender: 'user',
        text: userMessage,
      },
      {
        id: `m_c_${now + 1}`,
        week: state.week,
        sender: 'contact',
        text: result.reply,
        effectsSummary: latestSummary.length > 0 ? latestSummary : undefined,
      },
    ],
  };

  return {
    ...mutated,
    // Keep actionLog and actionsRemainingThisWeek unchanged for direct chats
    actionLog: state.actionLog,
    actionsRemainingThisWeek: state.actionsRemainingThisWeek,
    weekActionsResolved: state.weekActionsResolved,
    threads: {
      ...(state.threads ?? {}),
      [thread.id]: updatedThread,
    },
  };
}

export function createNewGame(
  userClubId: string,
  managerName: string,
  language: Language = 'en'
): GameState {
  const isPt = language === 'pt-BR';
  const clubs = createAllInitialClubs();
  const userClub = clubs[userClubId];
  if (!userClub) {
    throw new Error(`Unknown club: ${userClubId}`);
  }
  userClub.manager = managerName;

  const userLeague = LEAGUES[userClub.leagueId];
  const fixtures: Fixture[] = [];
  for (const leagueId of LEAGUE_ORDER) {
    const leagueClubIds = Object.values(clubs)
      .filter((c) => c.leagueId === leagueId)
      .map((c) => c.id);
    fixtures.push(...generateSeasonFixtures(leagueClubIds, leagueId));
  }

  const firstFixture = fixtures.find(
    (f) => f.week === 1 && (f.homeClubId === userClubId || f.awayClubId === userClubId)
  );
  const firstOppId = firstFixture
    ? firstFixture.homeClubId === userClubId
      ? firstFixture.awayClubId
      : firstFixture.homeClubId
    : '';
  const firstOppName = clubs[firstOppId]?.name ?? (isPt ? 'seu primeiro adversário' : 'your opening opponent');

  const continental = createInitialContinentalCompetitions(clubs, LEAGUES);

  return {
    season: '2025/26',
    week: 1,
    maxWeeks: userLeague.maxWeeks,
    userLeagueId: userClub.leagueId,
    userClubId,
    managerName,
    leagues: LEAGUES,
    clubs,
    fixtures,
    continental,
    modifiers: [],
    storylines: [
      {
        id: 'story_new_era',
        title: isPt ? `Nova Era sob ${managerName}` : `New Era Under ${managerName}`,
        summary: isPt
          ? `A diretoria entregou as chaves do ${userClub.stadium} a ${managerName}. Meta: ${userClub.boardExpectation}.`
          : `The board has handed the keys of ${userClub.stadium} to ${managerName}. Expectation: ${userClub.boardExpectation}.`,
        severity: 'medium',
        createdWeek: 1,
      },
    ],
    news: [
      {
        id: 'news_init_1',
        week: 1,
        outlet: userLeague.mediaOutlets[0] ?? 'Sky Sports',
        headline: isPt
          ? `URGENTE: ${userClub.name} anuncia ${managerName} para a temporada da ${userLeague.name}`
          : `BREAKING: ${userClub.name} appoint ${managerName} ahead of new ${userLeague.name} campaign`,
        body: isPt
          ? `A torcida já movimenta os arredores do ${userClub.stadium} enquanto ${managerName} prepara o time para a estreia contra ${firstOppName}.`
          : `Supporters are buzzing outside ${userClub.stadium} as ${managerName} prepares for an opening-day clash against ${firstOppName}.`,
        category: 'board',
      },
    ],
    inbox: [
      {
        id: 'msg_init_board',
        week: 1,
        sender: isPt ? 'Diretoria' : 'Board of Directors',
        role: isPt ? 'Presidência do Clube' : 'Club Ownership',
        subject: isPt ? `Bem-vindo ao ${userClub.name}` : `Welcome to ${userClub.name}`,
        body: isPt
          ? `Bem-vindo, ${managerName}. Liberamos £${userClub.budgetM}M para transferências. Nossa meta na ${userLeague.name} é clara: ${userClub.boardExpectation}. Você tem autonomia total no futebol, na mídia e no vestiário. Use suas diretrizes semanais com sabedoria antes da estreia contra ${firstOppName}.`
          : `Welcome aboard, ${managerName}. We have allocated £${userClub.budgetM}M in transfer funds. Our ${userLeague.name} target is clear: ${userClub.boardExpectation}. You have full authority over football operations, media strategy, and the dressing room. Use your weekly directives wisely ahead of ${firstOppName}.`,
        read: false,
        tone: 'positive',
        threadId: 'board_chair',
      },
    ],
    actionLog: [],
    freeAgents: createInitialFreeAgents(),
    clubStaff: createInitialClubStaff(userClub.reputation),
    staffMarket: createInitialStaffMarket(),
    threads: {
      psych_chief: {
        id: 'psych_chief',
        contactId: 'psych_chief',
        contactName: 'Dr. Helena Vasconcelos',
        role: isPt ? `Psicóloga Esportiva (${userClub.shortName})` : `Sports Psychologist (${userClub.shortName})`,
        clubId: userClub.id,
        clubName: userClub.name,
        category: 'psychologist',
        personality: PSYCHOLOGIST_PERSONALITY,
        relationship: 55,
        mood: 'Helpful',
        lastUpdatedWeek: 1,
        messages: [
          {
            id: 'm_init_psych',
            week: 1,
            sender: 'contact',
            text: isPt
              ? `Olá ${managerName}! Sou a Dra. Helena Vasconcelos, psicóloga esportiva do ${userClub.name}. Estou aqui para ajudar a blindar o vestiário contra pressão, recuperar atletas em má fase e preparar o grupo mentalmente para jogos grandes.`
              : `Hello ${managerName}! I'm Dr. Helena Vasconcelos, Sports Psychologist at ${userClub.name}. Reach out anytime to manage dressing room stress, rebuild a player's confidence, or prep the squad mentally for big matches.`,
          },
        ],
      },
      scout_chief: {
        id: 'scout_chief',
        contactId: 'scout_chief',
        contactName: 'Marco Bellini',
        role: `Chief Scout (${userClub.shortName})`,
        clubId: userClub.id,
        clubName: userClub.name,
        category: 'scout',
        personality: SCOUT_PERSONALITY,
        relationship: 55,
        mood: 'Eager',
        lastUpdatedWeek: 1,
        messages: [
          {
            id: 'm_init_scout',
            week: 1,
            sender: 'contact',
            text: isPt
              ? `Chefe, bem-vindo ao ${userClub.name}! Minha rede de olheiros cobre 300 clubes na Europa e América do Sul. Me diga qual perfil você precisa — uma joia barata, um atacante titular ou um dossiê tático sobre ${firstOppName} — que eu trago os números.`
              : `Boss, welcome to ${userClub.name}! My scouting network covers 300 clubs across Europe and South America. Tell me what profile you need—a bargain wonderkid, a starting striker, or a tactical dossier on ${firstOppName}—and I'll pull the numbers.`,
          },
        ],
      },
      board_chair: {
        id: 'board_chair',
        contactId: 'board_chair',
        contactName: isPt ? 'Presidente do Clube' : 'Club Chairman',
        role: `Board of Directors (${userClub.shortName})`,
        clubId: userClub.id,
        clubName: userClub.name,
        category: 'board',
        personality: BOARD_PERSONALITY,
        relationship: 40,
        mood: 'Expectant',
        lastUpdatedWeek: 1,
        messages: [
          {
            id: 'm_init_board_chat',
            week: 1,
            sender: 'contact',
            text: isPt
              ? `Ótimo tê-lo no ${userClub.stadium}, ${managerName}. Você tem £${userClub.budgetM}M disponíveis. Nossa meta é clara: ${userClub.boardExpectation}. Minha porta está sempre aberta para conversar sobre finanças, ambições ou estratégia do clube.`
              : `Good to have you at ${userClub.stadium}, ${managerName}. You have £${userClub.budgetM}M to work with. Our target is clear: ${userClub.boardExpectation}. My door is open whenever you need to discuss finances, ambitions, or club strategy.`,
          },
        ],
      },
    },
    actionsRemainingThisWeek: 3,
    maxActionsPerWeek: 3,
    weekActionsResolved: false,
    totalTokensUsed: { input: 0, output: 0 },
  };
}

function nextSeasonLabel(current: string): string {
  const match = current.match(/^(\d{4})\/(\d{2})$/);
  if (!match) return `${current}+1`;
  const start = parseInt(match[1], 10) + 1;
  const end = (parseInt(match[2], 10) + 1) % 100;
  return `${start}/${String(end).padStart(2, '0')}`;
}

export function advanceToNextSeason(state: GameState): GameState {
  // Clone clubs, age players, tick down contract years, and release expired contracts to Free Agents
  const nextClubs: Record<string, Club> = {};
  const newlyReleased: Player[] = [];
  const departedUserNames: string[] = [];

  for (const [id, club] of Object.entries(state.clubs)) {
    const isUser = id === state.userClubId;
    const country = leagueToCountry(club.leagueId);
    const kept: Player[] = [];

    for (const p of club.players) {
      const nextAge = p.age + 1;
      let nextRating = p.rating;
      if (nextAge <= 22 && Math.random() < 0.7) nextRating = clamp(p.rating + 1, 55, 95);
      else if (nextAge >= 34 && Math.random() < 0.65) nextRating = clamp(p.rating - 1, 55, 95);

      const prevYears = p.contractYears ?? 2;
      let nextYears = prevYears - 1;

      // AI clubs automatically renew most of their core starters/stars, releasing ~30% of expiring players
      if (!isUser && nextYears <= 0) {
        const aiRenews = club.players.length <= 20 || (p.isStarter && Math.random() < 0.75) || Math.random() < 0.5;
        if (aiRenews) {
          nextYears = nextAge >= 33 ? 1 + (Math.random() < 0.4 ? 1 : 0) : 2 + Math.floor(Math.random() * 3);
        }
      }

      const agedPlayer: Player = {
        ...p,
        age: nextAge,
        rating: nextRating,
        contractYears: nextYears,
        nationality: p.nationality ?? country,
        fitness: 95,
        form: 0,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        appearances: 0,
        ratingSum: 0,
        lastMatchRating: undefined,
        injuredWeeks: 0,
        suspendedWeeks: 0,
      };

      if (nextYears <= 0 && (!isUser || kept.length + (club.players.length - kept.length - 1) >= 16)) {
        // Release to free agent pool (unless retired at 40+)
        if (nextAge <= 39) {
          newlyReleased.push({
            ...agedPlayer,
            valueM: 0,
            contractYears: 0,
            isStarter: false,
            listedForSale: false,
            askingPriceM: undefined,
          });
        }
        if (isUser) departedUserNames.push(p.name);
      } else {
        kept.push({ ...agedPlayer, contractYears: Math.max(1, nextYears) });
      }
    }

    // Ensure at least 11 starters remain if a starter left on a free
    let starterCount = kept.filter((p) => p.isStarter).length;
    if (starterCount < 11) {
      const subs = [...kept].filter((p) => !p.isStarter).sort((a, b) => b.rating - a.rating);
      for (const s of subs) {
        if (starterCount >= 11) break;
        s.isStarter = true;
        starterCount++;
      }
    }

    nextClubs[id] = {
      ...club,
      recentForm: [],
      players: kept,
    };
  }

  const nextFreeAgents: Player[] = [
    ...newlyReleased,
    ...(state.freeAgents ?? createInitialFreeAgents()).map((fa) => ({
      ...fa,
      age: fa.age + 1,
      rating: fa.age >= 34 ? clamp(fa.rating - 1, 60, 92) : fa.rating,
    })).filter((fa) => fa.age <= 39),
  ].slice(0, 120);

  const userPrevLeague = state.leagues[state.userLeagueId];
  const userPrevRank = getClubRank(state.clubs, state.userClubId);
  let userOutcomeMsg = `Finished #${userPrevRank} in ${userPrevLeague.name}.`;
  let userMovedNote = '';

  // Run Promotion & Relegation across all 9 Tier 1 <-> Tier 2 pairs
  const promoSummary: string[] = [];
  for (const lid of LEAGUE_ORDER) {
    const t1 = state.leagues[lid];
    if (t1.tier !== 1 || !t1.relegatesTo) continue;
    const t2 = state.leagues[t1.relegatesTo];
    if (!t2) continue;

    const t1Table = getLeagueTable(state.clubs, t1.id);
    const t2Table = getLeagueTable(state.clubs, t2.id);
    const spots = Math.min(t1.relegationSpots, t2.promotionSpots ?? 2, t1Table.length, t2Table.length);

    const relegated = t1Table.slice(-spots);
    const promoted = t2Table.slice(0, spots);

    for (const c of relegated) {
      nextClubs[c.id].leagueId = t2.id;
      nextClubs[c.id].boardExpectation = `Bounce straight back to ${t1.name}`;
      if (c.id === state.userClubId) {
        userMovedNote = `RELEGATED to ${t2.name}`;
        nextClubs[c.id].boardConfidence = clamp(nextClubs[c.id].boardConfidence - 18, 25, 100);
      }
    }
    for (const c of promoted) {
      nextClubs[c.id].leagueId = t1.id;
      nextClubs[c.id].budgetM = Number((nextClubs[c.id].budgetM + 18).toFixed(1));
      nextClubs[c.id].boardExpectation = `Survive in ${t1.name}`;
      if (c.id === state.userClubId) {
        userMovedNote = `PROMOTED to ${t1.name} (+£18M TV windfall!)`;
        nextClubs[c.id].boardConfidence = clamp(nextClubs[c.id].boardConfidence + 20, 50, 100);
        nextClubs[c.id].morale = clamp(nextClubs[c.id].morale + 15, 50, 100);
      }
    }

    if (t1.id === state.userLeagueId || t2.id === state.userLeagueId) {
      promoSummary.push(
        `Promoted to ${t1.name}: ${promoted.map((c) => c.shortName).join(', ')} | Relegated to ${t2.name}: ${relegated.map((c) => c.shortName).join(', ')}`
      );
    }
  }

  // Qualify top finishers for next season's Champions League & Copa Libertadores before zeroing tables
  const continental = createInitialContinentalCompetitions(state.clubs, state.leagues, true);
  // Make sure continental uses clubs that are still in Tier 1 (or fallback)
  // Reset all season table stats & add prize money
  for (const club of Object.values(nextClubs)) {
    const rank = getClubRank(state.clubs, club.id);
    const lg = state.leagues[club.leagueId];
    const prize = lg.tier === 1 ? Math.max(8, 30 - rank) : Math.max(4, 14 - rank);
    club.budgetM = Number((club.budgetM + prize).toFixed(1));
    club.played = 0;
    club.won = 0;
    club.drawn = 0;
    club.lost = 0;
    club.gf = 0;
    club.ga = 0;
    club.points = 0;
    club.recentForm = [];
  }

  const nextUserLeagueId = nextClubs[state.userClubId].leagueId;
  const nextUserLeague = state.leagues[nextUserLeagueId];
  const nextSeason = nextSeasonLabel(state.season);

  // Generate fresh fixtures for all 18 divisions
  const fixtures: Fixture[] = [];
  for (const lid of LEAGUE_ORDER) {
    const ids = Object.values(nextClubs)
      .filter((c) => c.leagueId === lid)
      .map((c) => c.id);
    if (ids.length >= 2) {
      fixtures.push(...generateSeasonFixtures(ids, lid));
    }
  }

  if (userPrevRank === 1) {
    userOutcomeMsg = `CHAMPIONS of ${userPrevLeague.name}!`;
  }

  const headline = userMovedNote
    ? `${nextClubs[state.userClubId].name} ${userMovedNote} ahead of ${nextSeason}!`
    : `${nextSeason} season kicks off as ${nextClubs[state.userClubId].name} prepare for ${nextUserLeague.name}`;

  const contractDepartureInbox: InboxMessage[] =
    departedUserNames.length > 0
      ? [
          {
            id: `msg_exp_${Date.now()}`,
            week: 1,
            sender: 'Sporting Director',
            role: 'Club Management',
            subject: `Contracts Expired (${departedUserNames.length})`,
            body: `The following player(s) left on free transfers after their contracts expired: ${departedUserNames.join(', ')}. They are now available in the Free Agents pool.`,
            read: false,
            tone: 'warning',
          },
        ]
      : [];

  return {
    ...state,
    season: nextSeason,
    week: 1,
    maxWeeks: nextUserLeague.maxWeeks,
    userLeagueId: nextUserLeagueId,
    clubs: nextClubs,
    freeAgents: nextFreeAgents,
    fixtures,
    continental,
    modifiers: [],
    news: [
      {
        id: `news_newseason_${Date.now()}`,
        week: 1,
        outlet: nextUserLeague.mediaOutlets[0] ?? 'Sky Sports',
        headline,
        body: `${userOutcomeMsg} ${promoSummary.join(' • ')}`,
        category: 'board' as const,
      },
      ...state.news,
    ].slice(0, 60),
    inbox: [
      ...contractDepartureInbox,
      {
        id: `msg_newseason_${Date.now()}`,
        week: 1,
        sender: 'Board of Directors',
        role: 'Club Ownership',
        subject: `Season ${nextSeason} — ${userMovedNote || nextUserLeague.name}`,
        body: `${userOutcomeMsg} ${userMovedNote ? `${userMovedNote}. ` : ''}Your updated transfer budget is £${nextClubs[state.userClubId].budgetM}M. New target: ${nextClubs[state.userClubId].boardExpectation}.`,
        read: false,
        tone: (userMovedNote.includes('RELEGATED') ? 'warning' : 'positive') as
          | 'warning'
          | 'positive',
        threadId: 'board_chair',
      },
      ...state.inbox,
    ].slice(0, 40),
    actionsRemainingThisWeek: state.maxActionsPerWeek,
    weekActionsResolved: false,
    lastMatchFixtureId: undefined,
  };
}


export function evaluateTransferBid(
  state: GameState,
  fromClubId: string,
  playerId: string,
  offeredFeeM: number
): GameState {
  const userClub = state.clubs[state.userClubId];
  const seller = state.clubs[fromClubId];
  const player = seller?.players.find((p) => p.id === playerId);
  if (!userClub || !seller || !player) return state;

  const isRival = seller.rivals.includes(userClub.id);
  const youthTax = player.age <= 21 ? 1.18 : 1.0;
  const rivalTax = isRival ? 1.25 : 1.0;
  const askingPrice = Number(Math.max(1, player.valueM * youthTax * rivalTax).toFixed(1));

  let status: TransferBid['status'] = 'rejected';
  let counterFeeM: number | undefined;
  let sellerMessage = '';

  if (offeredFeeM >= askingPrice * 0.96) {
    status = 'accepted';
    sellerMessage = `${seller.name} have accepted your £${offeredFeeM}M bid for ${player.name}. You can finalize the signing now.`;
  } else if (offeredFeeM >= askingPrice * 0.72) {
    status = 'countered';
    counterFeeM = Number(((askingPrice + offeredFeeM) / 2 + askingPrice * 0.08).toFixed(1));
    sellerMessage = `${seller.manager} (${seller.name}) rejected £${offeredFeeM}M, but is willing to sell ${player.name} for £${counterFeeM}M.`;
  } else {
    status = 'rejected';
    sellerMessage = `${seller.name} rejected your £${offeredFeeM}M offer for ${player.name}. They value him closer to £${askingPrice}M${isRival ? ' (especially to a rival)' : ''}.`;
  }

  const bid: TransferBid = {
    id: `bid_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    week: state.week,
    playerId: player.id,
    playerName: player.name,
    position: player.position,
    age: player.age,
    rating: player.rating,
    fromClubId: seller.id,
    fromClubName: seller.name,
    offeredFeeM,
    counterFeeM,
    status,
    sellerMessage,
  };

  return {
    ...state,
    transferBids: [bid, ...(state.transferBids ?? [])].slice(0, 30),
  };
}

export function completeTransferBid(
  state: GameState,
  bidId: string,
  finalFeeM: number
): GameState {
  const bid = (state.transferBids ?? []).find((b) => b.id === bidId);
  if (!bid) return state;

  const userClub = state.clubs[state.userClubId];
  const seller = state.clubs[bid.fromClubId];
  if (!userClub || !seller || finalFeeM > userClub.budgetM) return state;

  const pIdx = seller.players.findIndex((p) => p.id === bid.playerId);
  if (pIdx === -1) return state;

  const nextClubs = { ...state.clubs };
  const nextSellerPlayers = [...seller.players];
  const [moved] = nextSellerPlayers.splice(pIdx, 1);

  const signedPlayer: Player = {
    ...moved,
    isStarter: false,
    morale: 86,
    traits: Array.from(new Set([...(moved.traits ?? []), 'New Signing'])),
  };

  nextClubs[seller.id] = {
    ...seller,
    budgetM: Number((seller.budgetM + finalFeeM).toFixed(1)),
    players: nextSellerPlayers,
  };
  nextClubs[userClub.id] = {
    ...userClub,
    budgetM: Number((userClub.budgetM - finalFeeM).toFixed(1)),
    fanSupport: clamp(userClub.fanSupport + (signedPlayer.rating >= 82 ? 5 : 2), 5, 100),
    players: [...userClub.players, signedPlayer],
  };

  const record: TransferRecord = {
    id: `tr_${Date.now()}`,
    season: state.season,
    week: state.week,
    type: 'in',
    playerName: signedPlayer.name,
    position: signedPlayer.position,
    age: signedPlayer.age,
    rating: signedPlayer.rating,
    otherClubName: seller.name,
    fromClubId: seller.id,
    fromClubName: seller.name,
    fromLeagueId: seller.leagueId,
    toClubId: userClub.id,
    toClubName: userClub.name,
    toLeagueId: userClub.leagueId,
    feeM: finalFeeM,
  };

  return {
    ...state,
    clubs: nextClubs,
    transferBids: (state.transferBids ?? []).map((b) =>
      b.id === bidId ? { ...b, status: 'completed' as const, offeredFeeM: finalFeeM } : b
    ),
    transferHistory: [record, ...(state.transferHistory ?? [])].slice(0, 400),
    news: [
      {
        id: `news_tr_${Date.now()}`,
        week: state.week,
        outlet: 'Fabrizio Romano',
        headline: `HERE WE GO! ${userClub.name} sign ${signedPlayer.name} from ${seller.name} for £${finalFeeM}M`,
        body: `Deal sealed and signed. ${signedPlayer.name} (${signedPlayer.rating} OVR) joins ${state.managerName}'s squad immediately.`,
        category: 'transfer' as const,
      },
      ...state.news,
    ].slice(0, 60),
  };
}

export function sellSquadPlayer(state: GameState, playerId: string): GameState {
  const userClub = state.clubs[state.userClubId];
  if (!userClub || userClub.players.length <= 16) return state;

  const pIdx = userClub.players.findIndex((p) => p.id === playerId);
  if (pIdx === -1) return state;

  const player = userClub.players[pIdx];
  const buyers = Object.values(state.clubs)
    .filter((c) => c.id !== userClub.id && c.budgetM >= player.valueM * 0.6)
    .sort((a, b) => Math.abs(b.reputation - player.rating) - Math.abs(a.reputation - player.rating));
  const buyer =
    buyers[Math.floor(Math.random() * Math.min(6, buyers.length))] ??
    Object.values(state.clubs).find((c) => c.id !== userClub.id)!;

  const saleFee = Number(Math.max(1, player.valueM * (0.9 + Math.random() * 0.2)).toFixed(1));
  const nextUserPlayers = userClub.players.filter((p) => p.id !== playerId);

  const nextClubs = {
    ...state.clubs,
    [userClub.id]: {
      ...userClub,
      budgetM: Number((userClub.budgetM + saleFee).toFixed(1)),
      players: nextUserPlayers,
    },
    [buyer.id]: {
      ...buyer,
      budgetM: Math.max(0, Number((buyer.budgetM - saleFee).toFixed(1))),
      players: [...buyer.players, { ...player, isStarter: false }],
    },
  };

  const record: TransferRecord = {
    id: `tr_out_${Date.now()}`,
    season: state.season,
    week: state.week,
    type: 'out',
    playerName: player.name,
    position: player.position,
    age: player.age,
    rating: player.rating,
    otherClubName: buyer.name,
    fromClubId: userClub.id,
    fromClubName: userClub.name,
    fromLeagueId: userClub.leagueId,
    toClubId: buyer.id,
    toClubName: buyer.name,
    toLeagueId: buyer.leagueId,
    feeM: saleFee,
  };

  return {
    ...state,
    clubs: nextClubs,
    transferHistory: [record, ...(state.transferHistory ?? [])].slice(0, 400),
    news: [
      {
        id: `news_sell_${Date.now()}`,
        week: state.week,
        outlet: 'Sky Sports',
        headline: `DONE DEAL: ${userClub.name} sell ${player.name} to ${buyer.name} for £${saleFee}M`,
        body: `${state.managerName} raises £${saleFee}M in transfer funds as ${player.name} departs for ${buyer.name}.`,
        category: 'transfer' as const,
      },
      ...state.news,
    ].slice(0, 60),
  };
}


export function applyInMatchSubstitution(
  state: GameState,
  fixtureId: string,
  outPlayerId: string,
  inPlayerId: string,
  minute: number
): GameState {
  const fIdx = state.fixtures.findIndex((f) => f.id === fixtureId);
  if (fIdx === -1) return state;
  const fixture = state.fixtures[fIdx];
  const userClub = state.clubs[state.userClubId];
  if (!userClub) return state;

  const outP = userClub.players.find((p) => p.id === outPlayerId);
  const inP = userClub.players.find((p) => p.id === inPlayerId);
  if (!outP || !inP) return state;

  const isUserHome = fixture.homeClubId === state.userClubId;
  const oppClubId = isUserHome ? fixture.awayClubId : fixture.homeClubId;
  const oppClub = state.clubs[oppClubId];
  if (!oppClub) return state;

  const nextEvents: MatchEvent[] = [
    ...(fixture.events ?? []),
    {
      minute: Math.max(1, Math.min(89, minute)),
      type: 'tactical',
      clubId: userClub.id,
      playerName: inP.name,
      description: `SUBSTITUTION (${userClub.shortName}): ${inP.name} comes on for ${outP.name}.`,
    },
  ];

  // Fresh sub impact: slight fitness recovery for subbed-off player, morale boost for subbed-on player
  let nextHomeGoals = fixture.homeGoals ?? 0;
  let nextAwayGoals = fixture.awayGoals ?? 0;
  let subScored = false;

  // Realistic super-sub spark if attacking/midfield sub comes on before 82'
  if (minute < 82 && (inP.position === 'FWD' || inP.position === 'MID')) {
    const sparkRoll = Math.random();
    const goalChance = inP.rating >= 82 ? 0.16 : 0.1;
    const eventMin = Math.min(89, minute + 3 + Math.floor(Math.random() * Math.max(2, 87 - minute)));
    if (sparkRoll < goalChance) {
      subScored = true;
      if (isUserHome) nextHomeGoals += 1;
      else nextAwayGoals += 1;
      nextEvents.push({
        minute: eventMin,
        type: 'goal',
        clubId: userClub.id,
        playerName: inP.name,
        description: `SUPER SUB! ${inP.name} makes an instant impact off the bench and buries it for ${userClub.shortName}!`,
      });
    } else if (sparkRoll < 0.45) {
      nextEvents.push({
        minute: eventMin,
        type: 'chance',
        clubId: userClub.id,
        playerName: inP.name,
        description: `Fresh legs! ${inP.name} bursts past tired defenders and forces a fingertip save.`,
      });
    }
  }

  nextEvents.sort((a, b) => a.minute - b.minute);

  const nextClubs = { ...state.clubs };
  const updatedUserPlayers = userClub.players.map((p) => {
    if (p.id === outPlayerId) return { ...p, fitness: clamp(p.fitness + 6, 55, 100) };
    if (p.id === inPlayerId) {
      return {
        ...p,
        morale: clamp(p.morale + 3, 15, 100),
        goals: subScored ? p.goals + 1 : p.goals,
        form: subScored ? clamp(p.form + 0.8, -5, 5) : p.form,
      };
    }
    return p;
  });

  // If the super-sub scored, keep League Table points/GD/W-D-L 100% consistent!
  let nextHomeClub = {
    ...(isUserHome ? { ...userClub, players: updatedUserPlayers } : oppClub),
  };
  let nextAwayClub = {
    ...(isUserHome ? oppClub : { ...userClub, players: updatedUserPlayers }),
  };

  if (subScored) {
    const oldHG = fixture.homeGoals ?? 0;
    const oldAG = fixture.awayGoals ?? 0;

    // Revert old outcome
    nextHomeClub.gf -= oldHG;
    nextHomeClub.ga -= oldAG;
    nextAwayClub.gf -= oldAG;
    nextAwayClub.ga -= oldHG;
    if (oldHG > oldAG) {
      nextHomeClub.won -= 1;
      nextHomeClub.points -= 3;
      nextAwayClub.lost -= 1;
    } else if (oldHG < oldAG) {
      nextAwayClub.won -= 1;
      nextAwayClub.points -= 3;
      nextHomeClub.lost -= 1;
    } else {
      nextHomeClub.drawn -= 1;
      nextHomeClub.points -= 1;
      nextAwayClub.drawn -= 1;
      nextAwayClub.points -= 1;
    }

    // Apply new outcome
    nextHomeClub.gf += nextHomeGoals;
    nextHomeClub.ga += nextAwayGoals;
    nextAwayClub.gf += nextAwayGoals;
    nextAwayClub.ga += nextHomeGoals;
    if (nextHomeGoals > nextAwayGoals) {
      nextHomeClub.won += 1;
      nextHomeClub.points += 3;
      nextAwayClub.lost += 1;
    } else if (nextHomeGoals < nextAwayGoals) {
      nextAwayClub.won += 1;
      nextAwayClub.points += 3;
      nextHomeClub.lost += 1;
    } else {
      nextHomeClub.drawn += 1;
      nextHomeClub.points += 1;
      nextAwayClub.drawn += 1;
      nextAwayClub.points += 1;
    }
  }

  nextClubs[nextHomeClub.id] = nextHomeClub;
  nextClubs[nextAwayClub.id] = nextAwayClub;

  const nextFixtures = [...state.fixtures];
  nextFixtures[fIdx] = {
    ...fixture,
    homeGoals: nextHomeGoals,
    awayGoals: nextAwayGoals,
    events: nextEvents,
  };

  return {
    ...state,
    clubs: nextClubs,
    fixtures: nextFixtures,
  };
}


export function applyPressConferenceResult(
  state: GameState,
  fixtureId: string,
  question: string,
  answer: string,
  result: AIAdjudicationResult
): GameState {
  const eff = result.effects ?? {};
  const capped: AIAdjudicationResult = {
    ...result,
    effects: {
      teamMoraleDelta: clamp(Math.round(eff.teamMoraleDelta ?? 0), -6, 5),
      boardConfidenceDelta: clamp(Math.round(eff.boardConfidenceDelta ?? 0), -6, 4),
      fanSupportDelta: clamp(Math.round(eff.fanSupportDelta ?? 0), -8, 6),
      relationshipChanges: eff.relationshipChanges,
      matchModifiers: (eff.matchModifiers ?? []).slice(0, 1).map((m) => ({
        ...m,
        attackDelta: clamp(Number(m.attackDelta ?? 0) || 0, -2, 2),
        midfieldDelta: clamp(Number(m.midfieldDelta ?? 0) || 0, -2, 2),
        defenseDelta: clamp(Number(m.defenseDelta ?? 0) || 0, -2, 2),
        moraleBoost: clamp(Number(m.moraleBoost ?? 0) || 0, -5, 5),
        durationWeeks: 1,
      })),
    },
  };

  const mutated = applyAIAdjudication(state, [`Press Conference: ${answer}`], capped);
  const effectsSummary = mutated.actionLog[0]?.effectsSummary ?? [];

  const nextFixtures = mutated.fixtures.map((f) =>
    f.id === fixtureId
      ? {
          ...f,
          pressConferenceDone: true,
          pressConferenceReport: {
            question,
            answer,
            reaction: result.narrative,
            effectsSummary,
          },
        }
      : f
  );

  return {
    ...mutated,
    fixtures: nextFixtures,
    // Do not consume weekly directives
    actionLog: state.actionLog,
    actionsRemainingThisWeek: state.actionsRemainingThisWeek,
    weekActionsResolved: state.weekActionsResolved,
  };
}


export function playUserContinentalRound(state: GameState, language: Language = 'en'): GameState {
  if (!state.continental) return state;

  // Find which continental competition has an unplayed match for the user this week
  let userCompId: 'ucl' | 'libertadores' | null = null;
  let userMatchId: string | null = null;
  for (const comp of Object.values(state.continental)) {
    const found = comp.matches.find(
      (m) =>
        m.scheduledWeek === state.week &&
        !m.played &&
        (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId)
    );
    if (found) {
      userCompId = comp.id;
      userMatchId = found.id;
      break;
    }
  }
  if (!userCompId || !userMatchId) return state;

  const nextClubs: Record<string, Club> = {};
  for (const [id, club] of Object.entries(state.clubs)) {
    nextClubs[id] = {
      ...club,
      recentForm: [...club.recentForm],
      players: club.players.map((p) => ({ ...p })),
    };
  }

  const nextContinental = {
    ucl: { ...state.continental.ucl, matches: state.continental.ucl.matches.map((m) => ({ ...m })) },
    libertadores: {
      ...state.continental.libertadores,
      matches: state.continental.libertadores.matches.map((m) => ({ ...m })),
    },
  };

  const comp = nextContinental[userCompId];
  const targetMatch = comp.matches.find((m) => m.id === userMatchId)!;
  const home = nextClubs[targetMatch.homeClubId];
  const away = nextClubs[targetMatch.awayClubId];

  // Simulate user's continental match with FULL minute-by-minute events for the 2D Pitch!
  const sim = simulateMatch(
    {
      id: targetMatch.id,
      leagueId: home.leagueId,
      week: state.week,
      homeClubId: home.id,
      awayClubId: away.id,
      played: false,
    },
    home,
    away,
    state.modifiers,
    true
  );

  targetMatch.played = true;
  targetMatch.homeGoals = sim.homeGoals;
  targetMatch.awayGoals = sim.awayGoals;

  if (targetMatch.stage !== 'group') {
    if (sim.homeGoals > sim.awayGoals) targetMatch.winnerClubId = home.id;
    else if (sim.awayGoals > sim.homeGoals) targetMatch.winnerClubId = away.id;
    else {
      const homeWins = Math.random() < 0.5;
      targetMatch.winnerClubId = homeWins ? home.id : away.id;
      targetMatch.penaltiesNote = `${homeWins ? home.shortName : away.shortName} win on pens`;
      sim.events.push({
        minute: 90,
        type: 'tactical',
        clubId: targetMatch.winnerClubId,
        description: `PENALTY SHOOTOUT: ${homeWins ? home.name : away.name} hold their nerve to win on penalties!`,
      });
    }
    if (targetMatch.stage === 'final' && targetMatch.winnerClubId) {
      comp.championClubId = targetMatch.winnerClubId;
    }
  }

  // Credit goals, assists, and compute post-match player grades for the user's squad
  const goalsByPlayer: Record<string, number> = {};
  const assistsByPlayer: Record<string, number> = {};
  for (const s of sim.scorers) {
    const c = nextClubs[s.clubId];
    const sc = c?.players.find((p) => p.id === s.playerId);
    if (sc) {
      sc.goals += 1;
      goalsByPlayer[sc.id] = (goalsByPlayer[sc.id] ?? 0) + 1;
    }
    if (s.assistId) {
      const asst = c?.players.find((p) => p.id === s.assistId);
      if (asst) {
        asst.assists += 1;
        assistsByPlayer[asst.id] = (assistsByPlayer[asst.id] ?? 0) + 1;
      }
    }
  }

  const userIsHome = home.id === state.userClubId;
  const userClub = nextClubs[state.userClubId];
  const userGoals = userIsHome ? sim.homeGoals : sim.awayGoals;
  const oppGoals = userIsHome ? sim.awayGoals : sim.homeGoals;
  const outcome: 'W' | 'D' | 'L' = userGoals > oppGoals ? 'W' : userGoals < oppGoals ? 'L' : 'D';

  const lineup = getAvailableLineup(userClub);
  const userGrades: PlayerMatchGrade[] = lineup.map((p) => {
    const g = goalsByPlayer[p.id] ?? 0;
    const a = assistsByPlayer[p.id] ?? 0;
    let grade = 6.6 + (outcome === 'W' ? 0.5 : outcome === 'L' ? -0.4 : 0.1) + g * 1.05 + a * 0.65;
    if (p.position === 'GK' || p.position === 'DEF') {
      grade += oppGoals === 0 ? 0.55 : -Math.min(1.1, oppGoals * 0.25);
    }
    grade += (Math.random() - 0.5) * 0.6;
    const finalGrade = Number(clamp(grade, 4.3, 9.9).toFixed(1));
    p.appearances = (p.appearances ?? 0) + 1;
    p.ratingSum = Number(((p.ratingSum ?? 0) + finalGrade).toFixed(2));
    p.lastMatchRating = finalGrade;
    return {
      playerId: p.id,
      name: p.name,
      position: p.position,
      rating: finalGrade,
      goals: g,
      assists: a,
    };
  });
  if (userGrades.length > 0) {
    userGrades.sort((x, y) => y.rating - x.rating);
    userGrades[0].isMotm = true;
  }

  // Simulate the remaining continental matches of this week
  const restSim = simulateContinentalWeek(
    nextContinental,
    state.week,
    nextClubs,
    state.modifiers,
    state.userClubId
  );

  // Add a playable Fixture record so MatchdayView plays it live on the 2D pitch!
  const contFixtureId = `cont_live_${targetMatch.id}`;
  const contFixture: Fixture = {
    id: contFixtureId,
    leagueId: state.userLeagueId,
    week: state.week,
    homeClubId: home.id,
    awayClubId: away.id,
    played: true,
    homeGoals: sim.homeGoals,
    awayGoals: sim.awayGoals,
    events: sim.events,
    appliedModifiers: [
      `${comp.name} (${targetMatch.stage === 'group' ? `Group ${targetMatch.groupName}` : targetMatch.stage.toUpperCase()})`,
      ...sim.appliedModifiers,
    ],
    playerRatings: userGrades,
  };

  const isPt = language === 'pt-BR';
  const headlineNews = {
    id: `news_cont_live_${Date.now()}`,
    week: state.week,
    outlet: comp.id === 'ucl' ? 'UEFA.com' : 'CONMEBOL',
    headline: `${comp.shortName}: ${home.name} ${sim.homeGoals}-${sim.awayGoals} ${away.name}${
      targetMatch.penaltiesNote ? ` (${targetMatch.penaltiesNote})` : ''
    }`,
    body: isPt
      ? `Noite de ${comp.name} na Rodada ${state.week} entrega fortes emoções sob os refletores.`
      : `${comp.name} action on Matchweek ${state.week} delivers drama under the floodlights.`,
    category: 'match' as const,
  };

  return {
    ...state,
    clubs: nextClubs,
    continental: restSim.continental,
    fixtures: [...state.fixtures, contFixture],
    lastMatchFixtureId: contFixtureId,
    news: [headlineNews, ...restSim.news, ...state.news].slice(0, 60),
  };
}

export function completeNegotiatedTransfer(
  state: GameState,
  fromClubId: string,
  playerId: string,
  feeM: number,
  threadId?: string,
  language: Language = 'en'
): GameState {
  const sellerOrig = state.clubs[fromClubId];
  const userOrig = state.clubs[state.userClubId];
  if (!sellerOrig || !userOrig || fromClubId === state.userClubId) return state;

  const targetOrig = sellerOrig.players.find((p) => p.id === playerId);
  if (!targetOrig) return state;

  const cleanFee = Math.max(0, Number(feeM.toFixed(1)));
  if (cleanFee > userOrig.budgetM) return state;

  const nextClubs: Record<string, Club> = {
    ...state.clubs,
    [fromClubId]: {
      ...sellerOrig,
      budgetM: Number((sellerOrig.budgetM + cleanFee).toFixed(1)),
      players: sellerOrig.players.filter((p) => p.id !== playerId),
    },
    [state.userClubId]: {
      ...userOrig,
      budgetM: Math.max(0, Number((userOrig.budgetM - cleanFee).toFixed(1))),
      players: [
        ...userOrig.players,
        {
          ...targetOrig,
          isStarter: false,
          morale: 88,
          traits: Array.from(new Set([...(targetOrig.traits ?? []), 'New Signing'])),
        },
      ],
    },
  };

  const needle = targetOrig.name.toLowerCase();
  const existingBids = state.transferBids ?? [];
  const hasMatchingBid = existingBids.some(
    (b) =>
      b.playerId === targetOrig.id ||
      b.playerName.toLowerCase().includes(needle) ||
      needle.includes(b.playerName.toLowerCase())
  );

  const nextTransferBids = hasMatchingBid
    ? existingBids.map((b) =>
        b.playerId === targetOrig.id ||
        b.playerName.toLowerCase().includes(needle) ||
        needle.includes(b.playerName.toLowerCase())
          ? {
              ...b,
              status: 'completed' as const,
              offeredFeeM: cleanFee,
              sellerMessage: `Deal completed via negotiation for £${cleanFee}M! ${targetOrig.name} has joined your squad.`,
            }
          : b
      )
    : [
        {
          id: `bid_neg_${Date.now()}`,
          week: state.week,
          playerId: targetOrig.id,
          playerName: targetOrig.name,
          fromClubId,
          fromClubName: sellerOrig.name,
          position: targetOrig.position,
          rating: targetOrig.rating,
          age: targetOrig.age,
          valueM: targetOrig.valueM,
          offeredFeeM: cleanFee,
          status: 'completed' as const,
          sellerMessage: `Deal completed via negotiation for £${cleanFee}M! ${targetOrig.name} has joined your squad.`,
        },
        ...existingBids,
      ];

  const nextHistory: TransferRecord[] = [
    {
      id: `tr_neg_${Date.now()}`,
      season: state.season,
      week: state.week,
      type: 'in',
      playerName: targetOrig.name,
      position: targetOrig.position,
      age: targetOrig.age,
      rating: targetOrig.rating,
      otherClubName: sellerOrig.name,
      fromClubId: sellerOrig.id,
      fromClubName: sellerOrig.name,
      fromLeagueId: sellerOrig.leagueId,
      toClubId: userOrig.id,
      toClubName: userOrig.name,
      toLeagueId: userOrig.leagueId,
      feeM: cleanFee,
    },
    ...(state.transferHistory ?? []),
  ];

  const isPt = language === 'pt-BR';
  const transferNews: NewsItem = {
    id: `news_neg_tr_${Date.now()}`,
    week: state.week,
    outlet: 'Fabrizio Romano',
    headline: isPt
      ? `FECHADO! ${userOrig.name} contrata ${targetOrig.name} do ${sellerOrig.name} por £${cleanFee}M`
      : `HERE WE GO! ${userOrig.name} sign ${targetOrig.name} from ${sellerOrig.name} for £${cleanFee}M`,
    body: isPt
      ? `Contrato assinado e registrado! ${targetOrig.name} (${targetOrig.rating} OVR) já chegou ao ${userOrig.stadium} e está disponível em Elenco & Táticas.`
      : `Paperwork signed and sealed! ${targetOrig.name} (${targetOrig.rating} OVR) has arrived immediately at ${userOrig.stadium} and is available in Squad & Tactics.`,
    category: 'transfer',
  };

  let nextThreads = state.threads ?? {};
  if (threadId && nextThreads[threadId]) {
    const th = nextThreads[threadId];
    nextThreads = {
      ...nextThreads,
      [threadId]: {
        ...th,
        mood: 'Delighted',
        lastUpdatedWeek: state.week,
        messages: [
          ...th.messages,
          {
            id: `m_signed_${Date.now()}`,
            week: state.week,
            sender: 'contact',
            text: isPt
              ? `Contrato assinado e registrado! ${targetOrig.name} já faz parte do elenco do ${userOrig.name} por £${cleanFee}M.`
              : `Contract signed and registered! ${targetOrig.name} has officially joined ${userOrig.name} for £${cleanFee}M and is ready in your Squad & Tactics.`,
            effectsSummary: [
              isPt
                ? `CONTRATADO: ${targetOrig.name} (${targetOrig.rating} OVR) por £${cleanFee}M`
                : `SIGNED ${targetOrig.name} (${targetOrig.rating} OVR) for £${cleanFee}M`,
            ],
          },
        ],
      },
    };
  }

  return {
    ...state,
    clubs: nextClubs,
    transferBids: nextTransferBids.slice(0, 30),
    transferHistory: nextHistory.slice(0, 400),
    news: [transferNews, ...state.news].slice(0, 60),
    threads: nextThreads,
  };
}

// ---------------------------------------------------------------------------
// SELLING: list players as available, then clubs reach out with offers
// ---------------------------------------------------------------------------

export function toggleListPlayer(
  state: GameState,
  playerId: string,
  askingPriceM?: number
): GameState {
  const userClub = state.clubs[state.userClubId];
  const player = userClub?.players.find((p) => p.id === playerId);
  if (!userClub || !player) return state;

  const nextlyListed = !player.listedForSale;
  const asking = Math.max(0.5, Number((askingPriceM ?? player.valueM).toFixed(1)));
  const nextPlayers = userClub.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          listedForSale: nextlyListed,
          askingPriceM: nextlyListed ? asking : undefined,
          // A player put on the market is slightly unsettled
          morale: nextlyListed ? clamp(p.morale - 3, 10, 100) : p.morale,
        }
      : p
  );

  // Withdrawing a player cancels pending offers for him
  const nextOffers = (state.incomingOffers ?? []).map((o) =>
    !nextlyListed && o.playerId === playerId && o.status === 'pending'
      ? { ...o, status: 'expired' as const }
      : o
  );

  return {
    ...state,
    clubs: { ...state.clubs, [userClub.id]: { ...userClub, players: nextPlayers } },
    incomingOffers: nextOffers,
  };
}

function completeSale(
  state: GameState,
  offer: TransferOffer,
  feeM: number,
  language: Language
): GameState {
  const userClub = state.clubs[state.userClubId];
  const buyer = state.clubs[offer.fromClubId];
  const player = userClub?.players.find((p) => p.id === offer.playerId);
  if (!userClub || !buyer || !player) return state;
  if (userClub.players.length <= 16) return state;

  const fee = Number(Math.max(0, feeM).toFixed(1));
  const isPt = language === 'pt-BR';

  const remainingPlayers = userClub.players.filter((p) => p.id !== player.id);
  if (player.isStarter) {
    const replacement = [...remainingPlayers]
      .filter((p) => !p.isStarter)
      .sort((a, b) => {
        const aSame = a.position === player.position ? 1 : 0;
        const bSame = b.position === player.position ? 1 : 0;
        if (bSame !== aSame) return bSame - aSame;
        return b.rating - a.rating;
      })[0];
    if (replacement) replacement.isStarter = true;
  }

  const nextClubs = {
    ...state.clubs,
    [userClub.id]: {
      ...userClub,
      budgetM: Number((userClub.budgetM + fee).toFixed(1)),
      players: remainingPlayers,
    },
    [buyer.id]: {
      ...buyer,
      budgetM: Math.max(0, Number((buyer.budgetM - fee).toFixed(1))),
      players: [
        ...buyer.players,
        { ...player, isStarter: false, listedForSale: false, askingPriceM: undefined },
      ],
    },
  };

  const nextOffers = (state.incomingOffers ?? []).map((o) =>
    o.id === offer.id
      ? { ...o, status: 'completed' as const, offerM: fee }
      : o.playerId === player.id && o.status === 'pending'
      ? { ...o, status: 'expired' as const }
      : o
  );

  const record: TransferRecord = {
    id: `tr_out_${Date.now()}`,
    season: state.season,
    week: state.week,
    type: 'out',
    playerName: player.name,
    position: player.position,
    age: player.age,
    rating: player.rating,
    otherClubName: buyer.name,
    fromClubId: userClub.id,
    fromClubName: userClub.name,
    fromLeagueId: userClub.leagueId,
    toClubId: buyer.id,
    toClubName: buyer.name,
    toLeagueId: buyer.leagueId,
    feeM: fee,
  };

  return {
    ...state,
    clubs: nextClubs,
    incomingOffers: nextOffers,
    transferHistory: [record, ...(state.transferHistory ?? [])].slice(0, 400),
    news: [
      {
        id: `news_sell_${Date.now()}`,
        week: state.week,
        outlet: 'Fabrizio Romano',
        headline: isPt
          ? `FECHADO: ${buyer.name} contrata ${player.name} do ${userClub.name} por £${fee}M`
          : `DONE DEAL: ${buyer.name} sign ${player.name} from ${userClub.name} for £${fee}M`,
        body: isPt
          ? `${state.managerName} arrecada £${fee}M para reinvestir no elenco após a saída de ${player.name}.`
          : `${state.managerName} raises £${fee}M in transfer funds as ${player.name} departs for ${buyer.name}.`,
        category: 'transfer' as const,
      },
      ...state.news,
    ].slice(0, 60),
  };
}

export function respondToOffer(
  state: GameState,
  offerId: string,
  action: 'accept' | 'decline' | 'counter',
  counterM: number | undefined,
  language: Language
): { state: GameState; message: string } {
  const isPt = language === 'pt-BR';
  const offer = (state.incomingOffers ?? []).find((o) => o.id === offerId);
  if (!offer || offer.status !== 'pending') {
    return { state, message: isPt ? 'Esta proposta não está mais disponível.' : 'This offer is no longer available.' };
  }
  const userClub = state.clubs[state.userClubId];
  if (action !== 'decline' && userClub.players.length <= 16) {
    return {
      state,
      message: isPt
        ? 'Elenco mínimo de 16 jogadores: contrate reforços antes de vender.'
        : 'Minimum squad size is 16 players: sign cover before selling.',
    };
  }

  if (action === 'accept') {
    return {
      state: completeSale(state, offer, offer.offerM, language),
      message: isPt ? `${offer.playerName} vendido por £${offer.offerM}M.` : `${offer.playerName} sold for £${offer.offerM}M.`,
    };
  }

  const setOffer = (patch: Partial<TransferOffer>): GameState => ({
    ...state,
    incomingOffers: (state.incomingOffers ?? []).map((o) => (o.id === offer.id ? { ...o, ...patch } : o)),
  });

  if (action === 'decline') {
    return {
      state: setOffer({
        status: 'declined',
        clubMessage: isPt ? 'Você recusou a proposta.' : 'You turned the offer down.',
      }),
      message: isPt ? 'Proposta recusada.' : 'Offer declined.',
    };
  }

  // Counter-offer
  const ask = Math.max(offer.offerM, Number(counterM ?? offer.offerM));
  if (ask <= offer.ceilingM) {
    // Club agrees to the counter
    return {
      state: completeSale(state, offer, ask, language),
      message: isPt
        ? `${offer.fromClubName} aceitou a contraproposta! ${offer.playerName} vendido por £${ask}M.`
        : `${offer.fromClubName} accepted your counter! ${offer.playerName} sold for £${ask}M.`,
    };
  }
  if (ask <= offer.ceilingM * 1.12) {
    // Close: they raise to their ceiling and make it a final offer
    const finalOffer = Number(offer.ceilingM.toFixed(1));
    return {
      state: setOffer({
        offerM: finalOffer,
        expiresWeek: state.week + 1,
        clubMessage: isPt
          ? `Não chegamos a £${ask}M, mas nossa última oferta é £${finalOffer}M.`
          : `We can't reach £${ask}M, but our final offer is £${finalOffer}M.`,
      }),
      message: isPt
        ? `${offer.fromClubName} melhorou para £${finalOffer}M (oferta final).`
        : `${offer.fromClubName} improved to £${finalOffer}M (final offer).`,
    };
  }
  return {
    state: setOffer({
      status: 'declined',
      clubMessage: isPt
        ? `Pedida irreal de £${ask}M. ${offer.fromClubName} saiu da negociação.`
        : `£${ask}M is unrealistic. ${offer.fromClubName} walked away.`,
    }),
    message: isPt
      ? `${offer.fromClubName} desistiu: a pedida de £${ask}M foi alta demais.`
      : `${offer.fromClubName} walked away: £${ask}M was too high.`,
  };
}

// ---------------------------------------------------------------------------
// CONTRACT RENEWALS & FREE AGENT SIGNINGS
// ---------------------------------------------------------------------------

export function renewPlayerContract(
  state: GameState,
  playerId: string,
  offeredYears: number,
  offeredWageK: number,
  language: Language = 'en'
): { state: GameState; accepted: boolean; message: string; demandedWageK?: number } {
  const isPt = language === 'pt-BR';
  const userClub = state.clubs[state.userClubId];
  const player = userClub?.players.find((p) => p.id === playerId);
  if (!userClub || !player) {
    return { state, accepted: false, message: isPt ? 'Jogador não encontrado.' : 'Player not found.' };
  }

  const years = clamp(Math.round(offeredYears), 1, 5);
  const fair = fairWeeklyWageK(player.rating, player.age);
  const pers = getPlayerPersonality(player);

  let mult = 1.0;
  if (pers.archetype === 'Star Ego') mult += 0.14;
  else if (pers.archetype === 'Loyal Professional') mult -= 0.08;
  else if (pers.archetype === 'Young Prospect') mult -= 0.05;
  if (player.morale < 50) mult += 0.15;
  else if (player.morale >= 82) mult -= 0.06;

  // Veterans prefer shorter deals (1-2y), prime players prefer 3-5y
  if (player.age >= 34 && years >= 4) mult += 0.08;
  if (player.age <= 27 && years === 1) mult += 0.15;

  const demandedWageK = Math.max(5, Math.round(Math.max(player.wageK * 0.92, fair) * mult));

  if (offeredWageK < demandedWageK * 0.92) {
    return {
      state,
      accepted: false,
      demandedWageK,
      message: isPt
        ? `${player.name} recusou £${offeredWageK}k/sem. O estafe pede pelo menos £${demandedWageK}k/sem por um contrato de ${years} ${years === 1 ? 'ano' : 'anos'}.`
        : `${player.name} rejected £${offeredWageK}k/w. His camp wants at least £${demandedWageK}k/w for a ${years}-year deal.`,
    };
  }

  const nextPlayers = userClub.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          contractYears: years,
          wageK: Math.round(offeredWageK),
          morale: clamp(p.morale + 7, 10, 100),
        }
      : p
  );

  const renewalNews: NewsItem = {
    id: `news_renew_${Date.now()}`,
    week: state.week,
    outlet: state.leagues[state.userLeagueId]?.mediaOutlets[0] ?? 'Sky Sports',
    headline: isPt
      ? `RENOVAÇÃO: ${player.name} assina novo contrato de ${years} ${years === 1 ? 'ano' : 'anos'} com o ${userClub.name}`
      : `NEW DEAL: ${player.name} signs ${years}-year contract extension with ${userClub.name}`,
    body: isPt
      ? `O ${userClub.name} garantiu a permanência de ${player.name} (${player.rating} OVR) por £${Math.round(offeredWageK)}k/sem.`
      : `${userClub.name} have tied down ${player.name} (${player.rating} OVR) on £${Math.round(offeredWageK)}k/w.`,
    category: 'transfer',
  };

  return {
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [userClub.id]: { ...userClub, players: nextPlayers },
      },
      news: [renewalNews, ...state.news].slice(0, 60),
    },
    accepted: true,
    message: isPt
      ? `${player.name} renovou por ${years} ${years === 1 ? 'ano' : 'anos'} (£${Math.round(offeredWageK)}k/sem)!`
      : `${player.name} signed a ${years}-year renewal (£${Math.round(offeredWageK)}k/w)!`,
  };
}

export function signFreeAgent(
  state: GameState,
  playerId: string,
  offeredYears: number,
  offeredWageK: number,
  signingBonusM: number,
  language: Language = 'en'
): { state: GameState; accepted: boolean; message: string; demandedWageK?: number; demandedBonusM?: number } {
  const isPt = language === 'pt-BR';
  const userClub = state.clubs[state.userClubId];
  const pool = state.freeAgents ?? [];
  const fa = pool.find((p) => p.id === playerId);
  if (!userClub || !fa) {
    return { state, accepted: false, message: isPt ? 'Agente livre não encontrado.' : 'Free agent not found.' };
  }

  const years = clamp(Math.round(offeredYears), 1, 5);
  const bonus = Math.max(0, Number(signingBonusM.toFixed(1)));
  if (bonus > userClub.budgetM) {
    return {
      state,
      accepted: false,
      message: isPt ? 'Luvas acima do orçamento disponível.' : 'Signing bonus exceeds available budget.',
    };
  }

  const comp = getFreeAgentCompetition(fa);
  const fair = Math.max(fa.wageK, fairWeeklyWageK(fa.rating, fa.age));

  // Competition & reputation gap make top free agents genuinely harder to sign
  const repGap = Math.max(0, comp.minRep - userClub.reputation);
  const compMult = comp.level === 'high' ? 1.18 : comp.level === 'medium' ? 1.05 : 0.92;
  const repMult = 1 + repGap * 0.035;
  const demandedWageK = Math.max(6, Math.round(fair * compMult * repMult));
  const demandedBonusM =
    comp.level === 'high'
      ? Number(Math.max(1.0, (fa.rating - 74) * 0.45 + repGap * 0.15).toFixed(1))
      : comp.level === 'medium'
      ? Number(Math.max(0, (fa.rating - 73) * 0.25).toFixed(1))
      : 0;

  // Hard reputation block if huge gap & no massive financial compensation
  if (repGap >= 12 && offeredWageK < demandedWageK * 1.15) {
    return {
      state,
      accepted: false,
      demandedWageK,
      demandedBonusM,
      message: isPt
        ? `${fa.name} tem ${comp.suitors} clubes maiores interessados e prefere uma liga/clube de maior prestígio. Só aceitaria por cerca de £${demandedWageK}k/sem + £${demandedBonusM}M de luvas.`
        : `${fa.name} has ${comp.suitors} bigger clubs chasing him and prefers higher prestige. You'd need ~£${demandedWageK}k/w + £${demandedBonusM}M signing bonus to convince him.`,
    };
  }

  const wageOk = offeredWageK >= demandedWageK * 0.94;
  const bonusOk = bonus >= demandedBonusM * 0.85 || offeredWageK >= demandedWageK * 1.15;

  if (!wageOk || !bonusOk) {
    return {
      state,
      accepted: false,
      demandedWageK,
      demandedBonusM,
      message: isPt
        ? `${fa.name} (${comp.suitors} clubes na disputa) recusou a oferta. Ele pede ~£${demandedWageK}k/sem${demandedBonusM > 0 ? ` e £${demandedBonusM}M de luvas` : ''}.`
        : `${fa.name} (${comp.suitors} rival suitors) declined your offer. His camp wants ~£${demandedWageK}k/w${demandedBonusM > 0 ? ` plus a £${demandedBonusM}M signing bonus` : ''}.`,
    };
  }

  const signedPlayer: Player = {
    ...fa,
    id: `fa_signed_${fa.id}_${Date.now()}`,
    wageK: Math.round(offeredWageK),
    contractYears: years,
    valueM: Math.max(1, Number(((fa.rating - 64) * 0.85).toFixed(1))),
    morale: 86,
    fitness: 92,
    isStarter: false,
    traits: Array.from(new Set([...(fa.traits ?? []).filter((t) => t !== 'Free Agent'), 'Free Signing'])),
  };

  const nextClubs = {
    ...state.clubs,
    [userClub.id]: {
      ...userClub,
      budgetM: Math.max(0, Number((userClub.budgetM - bonus).toFixed(1))),
      players: [...userClub.players, signedPlayer],
    },
  };

  const record: TransferRecord = {
    id: `tr_fa_${Date.now()}`,
    season: state.season,
    week: state.week,
    type: 'in',
    playerName: signedPlayer.name,
    position: signedPlayer.position,
    age: signedPlayer.age,
    rating: signedPlayer.rating,
    otherClubName: isPt ? 'Agente Livre' : 'Free Agent',
    fromClubName: isPt ? 'Agente Livre' : 'Free Agent',
    toClubId: userClub.id,
    toClubName: userClub.name,
    toLeagueId: userClub.leagueId,
    feeM: bonus,
    isFreeAgent: true,
  };

  const faNews: NewsItem = {
    id: `news_fa_${Date.now()}`,
    week: state.week,
    outlet: 'Fabrizio Romano',
    headline: isPt
      ? `FECHADO! ${userClub.name} contrata o agente livre ${signedPlayer.name} (${years} ${years === 1 ? 'ano' : 'anos'})`
      : `HERE WE GO! ${userClub.name} beat ${comp.suitors} rivals to sign free agent ${signedPlayer.name}`,
    body: isPt
      ? `${signedPlayer.name} (${signedPlayer.rating} OVR, ${signedPlayer.nationality ?? ''}) assinou por £${signedPlayer.wageK}k/sem${bonus > 0 ? ` com £${bonus}M de luvas` : ' sem custo de transferência'}.`
      : `${signedPlayer.name} (${signedPlayer.rating} OVR, ${signedPlayer.nationality ?? ''}) joins on a ${years}-year deal at £${signedPlayer.wageK}k/w${bonus > 0 ? ` (£${bonus}M signing bonus)` : ' on a free transfer'}.`,
    category: 'transfer',
  };

  return {
    state: {
      ...state,
      clubs: nextClubs,
      freeAgents: pool.filter((p) => p.id !== playerId),
      transferHistory: [record, ...(state.transferHistory ?? [])].slice(0, 400),
      news: [faNews, ...state.news].slice(0, 60),
    },
    accepted: true,
    message: isPt
      ? `${signedPlayer.name} contratado por ${years} ${years === 1 ? 'ano' : 'anos'} (£${signedPlayer.wageK}k/sem)!`
      : `${signedPlayer.name} signed on a ${years}-year contract (£${signedPlayer.wageK}k/w)!`,
  };
}

// ---------------------------------------------------------------------------
// REAL-TIME MINUTE-BY-MINUTE LIVE MATCH ENGINE
// Events, goals, red cards, and injuries happen in real time as the clock runs,
// so halftime tactics & substitutions genuinely affect the rest of the match!
// ---------------------------------------------------------------------------

export interface LiveMatchSession {
  fixtureId: string;
  isContinental: boolean;
  continentalCompId?: ContinentalCompId;
  continentalMatchId?: string;
  week: number;
  homeClubId: string;
  awayClubId: string;
  minute: number;
  homeGoals: number;
  awayGoals: number;
  events: MatchEvent[];
  homeOnPitchIds: string[];
  awayOnPitchIds: string[];
  homeSentOffIds: string[];
  awaySentOffIds: string[];
  homeSubbedOutIds: string[];
  homeSubbedInIds: string[];
  scorers: { clubId: string; playerId: string; assistId?: string }[];
  yellows: { clubId: string; playerId: string }[];
  reds: { clubId: string; playerId: string; games: number }[];
  injuries: { clubId: string; playerId: string; weeks: number; label: string }[];
  appliedModifiers: string[];
  homePossessionPct: number;
  subsUsed: number;
  /** Match-only tactics so in-match adjustments never overwrite your saved pre-match formation */
  liveHomeTactics: Tactics;
  liveAwayTactics: Tactics;
}

export function startLiveMatchSession(
  state: GameState,
  preferContinental = false
): LiveMatchSession | null {
  // Check for an unplayed Continental match scheduled this week
  if (state.continental) {
    for (const comp of Object.values(state.continental)) {
      const m = comp.matches.find(
        (cm) =>
          cm.scheduledWeek === state.week &&
          !cm.played &&
          (cm.homeClubId === state.userClubId || cm.awayClubId === state.userClubId)
      );
      if (m) {
        const home = state.clubs[m.homeClubId];
        const away = state.clubs[m.awayClubId];
        if (!home || !away) return null;
        const hRat = computeClubRatings(home, state.modifiers);
        const aRat = computeClubRatings(away, state.modifiers);
        return {
          fixtureId: `cont_live_${m.id}`,
          isContinental: true,
          continentalCompId: comp.id,
          continentalMatchId: m.id,
          week: state.week,
          homeClubId: home.id,
          awayClubId: away.id,
          minute: 0,
          homeGoals: 0,
          awayGoals: 0,
          events: [],
          homeOnPitchIds: getAvailableLineup(home).map((p) => p.id),
          awayOnPitchIds: getAvailableLineup(away).map((p) => p.id),
          homeSentOffIds: [],
          awaySentOffIds: [],
          homeSubbedOutIds: [],
          homeSubbedInIds: [],
          scorers: [],
          yellows: [],
          reds: [],
          injuries: [],
          appliedModifiers: [
            `${comp.name} (${m.stage === 'group' ? `Group ${m.groupName}` : m.stage.toUpperCase()})`,
            ...hRat.activeModifierLabels.map((l) => `${home.shortName}: ${l}`),
            ...aRat.activeModifierLabels.map((l) => `${away.shortName}: ${l}`),
          ],
          homePossessionPct: clamp(Math.round(51 + (hRat.midfield - aRat.midfield) * 0.9), 34, 66),
          subsUsed: 0,
          liveHomeTactics: {
            ...home.tactics,
            customPositions: home.tactics.customPositions?.map((p) => [...p] as [number, number]),
            lineupOrder: home.tactics.lineupOrder ? [...home.tactics.lineupOrder] : undefined,
          },
          liveAwayTactics: {
            ...away.tactics,
            customPositions: away.tactics.customPositions?.map((p) => [...p] as [number, number]),
            lineupOrder: away.tactics.lineupOrder ? [...away.tactics.lineupOrder] : undefined,
          },
        };
      }
    }
  }
  if (preferContinental) return null;

  const leagueFixture = state.fixtures.find(
    (f) =>
      f.week === state.week &&
      !f.played &&
      !f.id.startsWith('cont_live_') &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
  );
  if (!leagueFixture) return null;

  const home = state.clubs[leagueFixture.homeClubId];
  const away = state.clubs[leagueFixture.awayClubId];
  if (!home || !away) return null;

  const hRat = computeClubRatings(home, state.modifiers);
  const aRat = computeClubRatings(away, state.modifiers);

  return {
    fixtureId: leagueFixture.id,
    isContinental: false,
    week: state.week,
    homeClubId: home.id,
    awayClubId: away.id,
    minute: 0,
    homeGoals: 0,
    awayGoals: 0,
    events: [],
    homeOnPitchIds: getAvailableLineup(home).map((p) => p.id),
    awayOnPitchIds: getAvailableLineup(away).map((p) => p.id),
    homeSentOffIds: [],
    awaySentOffIds: [],
    homeSubbedOutIds: [],
    homeSubbedInIds: [],
    scorers: [],
    yellows: [],
    reds: [],
    injuries: [],
    appliedModifiers: [
      ...hRat.activeModifierLabels.map((l) => `${home.shortName}: ${l}`),
      ...aRat.activeModifierLabels.map((l) => `${away.shortName}: ${l}`),
    ],
    homePossessionPct: clamp(Math.round(51 + (hRat.midfield - aRat.midfield) * 0.9), 34, 66),
    subsUsed: 0,
    liveHomeTactics: {
      ...home.tactics,
      customPositions: home.tactics.customPositions?.map((p) => [...p] as [number, number]),
      lineupOrder: home.tactics.lineupOrder ? [...home.tactics.lineupOrder] : undefined,
    },
    liveAwayTactics: {
      ...away.tactics,
      customPositions: away.tactics.customPositions?.map((p) => [...p] as [number, number]),
      lineupOrder: away.tactics.lineupOrder ? [...away.tactics.lineupOrder] : undefined,
    },
  };
}

export function applyLiveSessionSub(
  session: LiveMatchSession,
  clubId: string,
  outPlayerId: string,
  inPlayerId: string,
  outName: string,
  inName: string
): LiveMatchSession {
  const isHome = session.homeClubId === clubId;
  const currentOnPitch = isHome ? session.homeOnPitchIds : session.awayOnPitchIds;
  if (!currentOnPitch.includes(outPlayerId) || currentOnPitch.includes(inPlayerId)) {
    return session;
  }
  const updatedOnPitch = currentOnPitch.map((id) => (id === outPlayerId ? inPlayerId : id));
  const subEvent: MatchEvent = {
    minute: Math.max(1, session.minute),
    type: 'tactical',
    clubId,
    description: `SUBSTITUTION: ${inName} comes on to replace ${outName}.`,
  };
  return {
    ...session,
    homeOnPitchIds: isHome ? updatedOnPitch : session.homeOnPitchIds,
    awayOnPitchIds: isHome ? session.awayOnPitchIds : updatedOnPitch,
    homeSubbedOutIds: [...session.homeSubbedOutIds, outPlayerId],
    homeSubbedInIds: [...session.homeSubbedInIds, inPlayerId],
    subsUsed: session.subsUsed + 1,
    events: [...session.events, subEvent],
  };
}

export function stepLiveMatchMinute(
  session: LiveMatchSession,
  state: GameState
): LiveMatchSession {
  if (session.minute >= 90) return session;
  const nextMin = session.minute + 1;
  const home = state.clubs[session.homeClubId];
  const away = state.clubs[session.awayClubId];
  if (!home || !away) return { ...session, minute: nextMin };

  // Compute LIVE strength from match-only live tactics AND current on-pitch players (including subs & red cards!)
  const liveStrength = (club: Club, liveTactics: Tactics, onPitchIds: string[], sentOffCount: number) => {
    const clubWithLiveTactics: Club = { ...club, tactics: liveTactics };
    const base = computeClubRatings(clubWithLiveTactics, state.modifiers);
    const onPitchPlayers = club.players.filter((p) => onPitchIds.includes(p.id));
    const avgOnPitch =
      onPitchPlayers.length > 0
        ? onPitchPlayers.reduce((s, p) => s + p.rating, 0) / onPitchPlayers.length
        : 74;
    const redPenalty = sentOffCount * 6.5;
    return {
      attack: Math.max(45, (base.attack * 0.6 + avgOnPitch * 0.4) - redPenalty),
      midfield: Math.max(45, (base.midfield * 0.6 + avgOnPitch * 0.4) - redPenalty),
      defense: Math.max(45, (base.defense * 0.6 + avgOnPitch * 0.4) - redPenalty),
      onPitchPlayers,
    };
  };

  const hLive = liveStrength(home, session.liveHomeTactics, session.homeOnPitchIds, session.homeSentOffIds.length);
  const aLive = liveStrength(away, session.liveAwayTactics, session.awayOnPitchIds, session.awaySentOffIds.length);

  // Per-minute goal probability (~1.35 expected goals per team over 90 mins, adjusted by live ratings)
  const homeExpected90 = clamp(1.38 + (hLive.attack - aLive.defense) * 0.042 + (hLive.midfield - aLive.midfield) * 0.018 + 0.14, 0.25, 3.8);
  const awayExpected90 = clamp(1.18 + (aLive.attack - hLive.defense) * 0.042 + (aLive.midfield - hLive.midfield) * 0.018, 0.2, 3.6);
  const homeGoalProb = homeExpected90 / 90;
  const awayGoalProb = awayExpected90 / 90;

  let homeGoals = session.homeGoals;
  let awayGoals = session.awayGoals;
  const events = [...session.events];
  const scorers = [...session.scorers];
  const yellows = [...session.yellows];
  const reds = [...session.reds];
  const injuries = [...session.injuries];
  let homeOnPitchIds = [...session.homeOnPitchIds];
  let awayOnPitchIds = [...session.awayOnPitchIds];
  const homeSentOffIds = [...session.homeSentOffIds];
  const awaySentOffIds = [...session.awaySentOffIds];

  const pickAttacker = (players: Player[]) => {
    const weighted: Player[] = [];
    for (const p of players) {
      const w = p.position === 'FWD' ? 6 : p.position === 'MID' ? 3 : p.position === 'DEF' ? 1 : 0;
      for (let i = 0; i < w; i++) weighted.push(p);
    }
    return weighted[Math.floor(Math.random() * weighted.length)] ?? players[0];
  };

  const pickAssister = (players: Player[], excludeId: string) => {
    const pool = players.filter((p) => p.id !== excludeId && p.position !== 'GK');
    return pool[Math.floor(Math.random() * pool.length)];
  };

  // 1. Check Goals (real-time!)
  const rollGoal = Math.random();
  if (rollGoal < homeGoalProb && hLive.onPitchPlayers.length > 0) {
    homeGoals += 1;
    const scorer = pickAttacker(hLive.onPitchPlayers);
    const assister = Math.random() < 0.72 ? pickAssister(hLive.onPitchPlayers, scorer.id) : undefined;
    scorers.push({ clubId: home.id, playerId: scorer.id, assistId: assister?.id });
    events.push({
      minute: nextMin,
      type: 'goal',
      clubId: home.id,
      playerName: scorer.name,
      description: assister
        ? `${scorer.name} finishes clinically after a sharp pass from ${assister.name}! (${home.shortName} ${homeGoals}-${awayGoals} ${away.shortName})`
        : `${scorer.name} fires home for ${home.name}! (${home.shortName} ${homeGoals}-${awayGoals} ${away.shortName})`,
    });
  } else if (rollGoal < homeGoalProb + awayGoalProb && aLive.onPitchPlayers.length > 0) {
    awayGoals += 1;
    const scorer = pickAttacker(aLive.onPitchPlayers);
    const assister = Math.random() < 0.72 ? pickAssister(aLive.onPitchPlayers, scorer.id) : undefined;
    scorers.push({ clubId: away.id, playerId: scorer.id, assistId: assister?.id });
    events.push({
      minute: nextMin,
      type: 'goal',
      clubId: away.id,
      playerName: scorer.name,
      description: assister
        ? `${scorer.name} silences the crowd, set up by ${assister.name}! (${home.shortName} ${homeGoals}-${awayGoals} ${away.shortName})`
        : `${scorer.name} strikes for ${away.name}! (${home.shortName} ${homeGoals}-${awayGoals} ${away.shortName})`,
    });
  } else if (Math.random() < 0.045) {
    // Near miss / save chance
    const isH = Math.random() < session.homePossessionPct / 100;
    const attClub = isH ? home : away;
    const defClub = isH ? away : home;
    const attPlayers = isH ? hLive.onPitchPlayers : aLive.onPitchPlayers;
    const defPlayers = isH ? aLive.onPitchPlayers : hLive.onPitchPlayers;
    const shooter = pickAttacker(attPlayers);
    const gk = defPlayers.find((p) => p.position === 'GK') ?? defPlayers[0];
    if (shooter && gk) {
      events.push({
        minute: nextMin,
        type: 'chance',
        clubId: attClub.id,
        description: `${shooter.name} (${attClub.shortName}) tests ${gk.name} with a fierce drive—superb fingertip save!`,
      });
    }
  }

  // 2. Check Yellow / Red Cards (real-time — red card removes player FROM THIS MINUTE!)
  const checkCard = (club: Club, onPitch: Player[], isHome: boolean) => {
    const pressMult = club.tactics.pressing === 'Gegenpress' ? 1.35 : club.tactics.pressing === 'High Press' ? 1.15 : 0.95;
    // ~1.6 yellows per team per 90m
    if (Math.random() < (0.017 * pressMult) && onPitch.length > 1) {
      const outfield = onPitch.filter((p) => p.position !== 'GK');
      const target = outfield[Math.floor(Math.random() * outfield.length)];
      if (!target) return;
      const alreadyYellow = yellows.some((y) => y.clubId === club.id && y.playerId === target.id);
      if (alreadyYellow) {
        // Second yellow -> Red card!
        reds.push({ clubId: club.id, playerId: target.id, games: 1 });
        if (isHome) {
          homeOnPitchIds = homeOnPitchIds.filter((id) => id !== target.id);
          homeSentOffIds.push(target.id);
        } else {
          awayOnPitchIds = awayOnPitchIds.filter((id) => id !== target.id);
          awaySentOffIds.push(target.id);
        }
        events.push({
          minute: nextMin,
          type: 'red',
          clubId: club.id,
          playerName: target.name,
          description: `SECOND YELLOW & RED CARD! ${target.name} (${club.shortName}) is sent off—${club.name} are down to ${isHome ? homeOnPitchIds.length : awayOnPitchIds.length} men!`,
        });
      } else {
        yellows.push({ clubId: club.id, playerId: target.id });
        events.push({
          minute: nextMin,
          type: 'yellow',
          clubId: club.id,
          playerName: target.name,
          description: `Yellow card for ${target.name} (${club.shortName}) after a late challenge.`,
        });
      }
    } else if (Math.random() < 0.0007 * pressMult && onPitch.length > 1) {
      // Rare straight red (~6% per team per match)
      const outfield = onPitch.filter((p) => p.position !== 'GK');
      const target = outfield[Math.floor(Math.random() * outfield.length)];
      if (!target) return;
      const games = Math.random() < 0.3 ? 2 : 1;
      reds.push({ clubId: club.id, playerId: target.id, games });
      if (isHome) {
        homeOnPitchIds = homeOnPitchIds.filter((id) => id !== target.id);
        homeSentOffIds.push(target.id);
      } else {
        awayOnPitchIds = awayOnPitchIds.filter((id) => id !== target.id);
        awaySentOffIds.push(target.id);
      }
      events.push({
        minute: nextMin,
        type: 'red',
        clubId: club.id,
        playerName: target.name,
        description: `STRAIGHT RED CARD! ${target.name} (${club.shortName}) is dismissed for a reckless lunge!`,
      });
    }
  };

  checkCard(home, hLive.onPitchPlayers, true);
  checkCard(away, aLive.onPitchPlayers, false);

  // 3. Rare live injury (~9% per match total)
  if (Math.random() < 0.0012 && injuries.length < 2) {
    const isH = Math.random() < 0.5;
    const club = isH ? home : away;
    const pool = (isH ? hLive.onPitchPlayers : aLive.onPitchPlayers).filter((p) => p.position !== 'GK');
    const victim = pool[Math.floor(Math.random() * pool.length)];
    if (victim && !injuries.some((i) => i.playerId === victim.id)) {
      const types = [
        { label: 'Hamstring strain', weeks: 2 },
        { label: 'Ankle sprain', weeks: 2 },
        { label: 'Groin pull', weeks: 1 },
        { label: 'Calf knock', weeks: 1 },
      ];
      const chosen = types[Math.floor(Math.random() * types.length)];
      injuries.push({ clubId: club.id, playerId: victim.id, weeks: chosen.weeks, label: chosen.label });
      events.push({
        minute: nextMin,
        type: 'injury',
        clubId: club.id,
        playerName: victim.name,
        description: `INJURY CONCERN: ${victim.name} (${club.shortName}) pulls up with a ${chosen.label.toLowerCase()} (est. ${chosen.weeks}w out).`,
      });
    }
  }

  return {
    ...session,
    minute: nextMin,
    homeGoals,
    awayGoals,
    events,
    scorers,
    yellows,
    reds,
    injuries,
    homeOnPitchIds,
    awayOnPitchIds,
    homeSentOffIds,
    awaySentOffIds,
    homePossessionPct: clamp(Math.round(51 + (hLive.midfield - aLive.midfield) * 0.9), 34, 66),
  };
}

export function finalizeLiveMatch(
  state: GameState,
  session: LiveMatchSession,
  language: Language = 'en'
): GameState {
  const isPt = language === 'pt-BR';
  const nextClubs: Record<string, Club> = {};
  for (const [id, club] of Object.entries(state.clubs)) {
    nextClubs[id] = {
      ...club,
      recentForm: [...club.recentForm],
      players: club.players.map((p) => ({ ...p })),
    };
  }

  const home = nextClubs[session.homeClubId];
  const away = nextClubs[session.awayClubId];
  const userIsHome = home.id === state.userClubId;
  const userClub = nextClubs[state.userClubId];
  const userGoals = userIsHome ? session.homeGoals : session.awayGoals;
  const oppGoals = userIsHome ? session.awayGoals : session.homeGoals;
  const userOutcome: 'W' | 'D' | 'L' = userGoals > oppGoals ? 'W' : userGoals < oppGoals ? 'L' : 'D';

  // Credit goals & assists from live session
  const goalsByPlayer: Record<string, number> = {};
  const assistsByPlayer: Record<string, number> = {};
  for (const s of session.scorers) {
    const c = nextClubs[s.clubId];
    const sc = c?.players.find((p) => p.id === s.playerId);
    if (sc) {
      sc.goals += 1;
      goalsByPlayer[sc.id] = (goalsByPlayer[sc.id] ?? 0) + 1;
    }
    if (s.assistId) {
      const asst = c?.players.find((p) => p.id === s.assistId);
      if (asst) {
        asst.assists += 1;
        assistsByPlayer[asst.id] = (assistsByPlayer[asst.id] ?? 0) + 1;
      }
    }
  }

  // Track everyone who participated for the user's club (starters + subs)
  const userParticipatedIds = new Set<string>([
    ...(userIsHome ? session.homeOnPitchIds : session.awayOnPitchIds),
    ...(userIsHome ? session.homeSentOffIds : session.awaySentOffIds),
    ...session.homeSubbedOutIds,
    ...session.homeSubbedInIds,
  ]);

  const userGrades: PlayerMatchGrade[] = userClub.players
    .filter((p) => userParticipatedIds.has(p.id))
    .map((p) => {
      const g = goalsByPlayer[p.id] ?? 0;
      const a = assistsByPlayer[p.id] ?? 0;
      const hasYellow = session.yellows.some((y) => y.playerId === p.id);
      const hasRed = session.reds.some((r) => r.playerId === p.id);
      let grade = 6.55 + (userOutcome === 'W' ? 0.45 : userOutcome === 'L' ? -0.4 : 0.05) + g * 1.05 + a * 0.65;
      if (hasYellow) grade -= 0.3;
      if (hasRed) grade -= 1.5;
      if (p.position === 'GK' || p.position === 'DEF') {
        grade += oppGoals === 0 ? 0.55 : -Math.min(1.2, oppGoals * 0.25);
      }
      grade += p.form * 0.08 + (Math.random() - 0.5) * 0.65;
      const finalGrade = Number(clamp(grade, 4.2, 9.9).toFixed(1));
      p.appearances = (p.appearances ?? 0) + 1;
      p.ratingSum = Number(((p.ratingSum ?? 0) + finalGrade).toFixed(2));
      p.lastMatchRating = finalGrade;
      return {
        playerId: p.id,
        name: p.name,
        position: p.position,
        rating: finalGrade,
        goals: g,
        assists: a,
      };
    });

  if (userGrades.length > 0) {
    userGrades.sort((x, y) => y.rating - x.rating);
    userGrades[0].isMotm = true;
  }

  const matchAlerts: InboxMessage[] = [];
  // Apply cards & injuries ONLY NOW at Full Time!
  for (const y of session.yellows) {
    const c = nextClubs[y.clubId];
    const pl = c?.players.find((p) => p.id === y.playerId);
    if (!pl) continue;
    pl.yellowCards = (pl.yellowCards ?? 0) + 1;
    if (pl.yellowCards % 5 === 0) {
      pl.suspendedWeeks = Math.max(pl.suspendedWeeks, 1);
      if (c.id === state.userClubId) {
        matchAlerts.push({
          id: `msg_yc_ban_${pl.id}_${Date.now()}`,
          week: state.week,
          sender: isPt ? 'Tribunal Disciplinar' : 'League Discipline Committee',
          role: isPt ? 'Oficiais da Competição' : 'Competition Officials',
          subject: isPt
            ? `${pl.name} Suspenso (5 Cartões Amarelos)`
            : `${pl.name} Suspended (5 Yellow Cards)`,
          body: isPt
            ? `${pl.name} recebeu seu ${pl.yellowCards}º cartão amarelo na temporada e cumprirá suspensão automática de 1 partida.`
            : `${pl.name} picked up his ${pl.yellowCards}th yellow card of the season and will serve an automatic 1-match suspension.`,
          read: false,
          tone: 'warning',
        });
      }
    }
  }
  for (const r of session.reds) {
    const c = nextClubs[r.clubId];
    const pl = c?.players.find((p) => p.id === r.playerId);
    if (!pl) continue;
    pl.redCards = (pl.redCards ?? 0) + 1;
    pl.suspendedWeeks = Math.max(pl.suspendedWeeks, r.games);
    if (c.id === state.userClubId) {
      matchAlerts.push({
        id: `msg_rc_ban_${pl.id}_${Date.now()}`,
        week: state.week,
        sender: isPt ? 'Tribunal Disciplinar' : 'League Discipline Committee',
        role: isPt ? 'Oficiais da Competição' : 'Competition Officials',
        subject: isPt
          ? `Suspensão por Cartão Vermelho: ${pl.name} (${r.games} ${r.games > 1 ? 'jogos' : 'jogo'})`
          : `Red Card Suspension: ${pl.name} (${r.games} match${r.games > 1 ? 'es' : ''})`,
        body: isPt
          ? `Após a expulsão na Rodada ${state.week}, ${pl.name} está suspenso por ${r.games} ${r.games > 1 ? 'partidas' : 'partida'}. Ele foi automaticamente retirado do time titular.`
          : `Following his sending off in Matchweek ${state.week}, ${pl.name} is suspended for ${r.games} match${r.games > 1 ? 'es' : ''} and has been replaced in your starting XI.`,
        read: false,
        tone: 'urgent',
      });
    }
  }
  for (const inj of session.injuries) {
    const c = nextClubs[inj.clubId];
    const pl = c?.players.find((p) => p.id === inj.playerId);
    if (!pl) continue;
    pl.injuredWeeks = Math.max(pl.injuredWeeks, inj.weeks);
    pl.fitness = clamp(pl.fitness - 15, 40, 100);
    if (c.id === state.userClubId) {
      matchAlerts.push({
        id: `msg_inj_${pl.id}_${Date.now()}`,
        week: state.week,
        sender: isPt ? 'Departamento Médico' : 'Medical Department',
        role: isPt ? 'Fisioterapia do Clube' : 'Club Physio',
        subject: isPt
          ? `Boletim Médico: ${pl.name} (${inj.weeks} sem.)`
          : `Injury Report: ${pl.name} (${inj.weeks}w)`,
        body: isPt
          ? `${pl.name} sofreu uma lesão (${inj.label.toLowerCase()}) na Rodada ${state.week} e deve desfalcar o time por ${inj.weeks} ${inj.weeks > 1 ? 'semanas' : 'semana'}.`
          : `${pl.name} suffered a ${inj.label.toLowerCase()} during Matchweek ${state.week} and is expected to miss ${inj.weeks} week${inj.weeks > 1 ? 's' : ''}.`,
        read: false,
        tone: 'urgent',
      });
    }
  }

  // === CONTINENTAL MATCH FINALIZATION ===
  if (session.isContinental && session.continentalCompId && session.continentalMatchId && state.continental) {
    const nextContinental = {
      ucl: { ...state.continental.ucl, matches: state.continental.ucl.matches.map((m) => ({ ...m })) },
      libertadores: {
        ...state.continental.libertadores,
        matches: state.continental.libertadores.matches.map((m) => ({ ...m })),
      },
    };
    const comp = nextContinental[session.continentalCompId];
    const targetMatch = comp.matches.find((m) => m.id === session.continentalMatchId)!;
    targetMatch.played = true;
    targetMatch.homeGoals = session.homeGoals;
    targetMatch.awayGoals = session.awayGoals;
    const finalEvents = [...session.events];

    if (targetMatch.stage !== 'group') {
      if (session.homeGoals > session.awayGoals) targetMatch.winnerClubId = home.id;
      else if (session.awayGoals > session.homeGoals) targetMatch.winnerClubId = away.id;
      else {
        const homeWins = Math.random() < 0.5;
        targetMatch.winnerClubId = homeWins ? home.id : away.id;
        targetMatch.penaltiesNote = `${homeWins ? home.shortName : away.shortName} win on pens`;
        finalEvents.push({
          minute: 90,
          type: 'tactical',
          clubId: targetMatch.winnerClubId,
          description: `PENALTY SHOOTOUT: ${homeWins ? home.name : away.name} hold their nerve to win on penalties!`,
        });
      }
      if (targetMatch.stage === 'final' && targetMatch.winnerClubId) {
        comp.championClubId = targetMatch.winnerClubId;
      }
    }

    replaceUnavailableStarters(home);
    replaceUnavailableStarters(away);

    const restSim = simulateContinentalWeek(
      nextContinental,
      state.week,
      nextClubs,
      state.modifiers,
      state.userClubId
    );

    const contFixture: Fixture = {
      id: session.fixtureId,
      leagueId: state.userLeagueId,
      week: state.week,
      homeClubId: home.id,
      awayClubId: away.id,
      played: true,
      homeGoals: session.homeGoals,
      awayGoals: session.awayGoals,
      events: finalEvents,
      appliedModifiers: session.appliedModifiers,
      playerRatings: userGrades,
    };

    const headlineNews: NewsItem = {
      id: `news_cont_live_${Date.now()}`,
      week: state.week,
      outlet: comp.id === 'ucl' ? 'UEFA.com' : 'CONMEBOL',
      headline: `${comp.shortName}: ${home.name} ${session.homeGoals}-${session.awayGoals} ${away.name}${
        targetMatch.penaltiesNote ? ` (${targetMatch.penaltiesNote})` : ''
      }`,
      body: isPt
        ? `Noite de ${comp.name} na Rodada ${state.week} entrega fortes emoções sob os refletores.`
        : `${comp.name} action on Matchweek ${state.week} delivers drama under the floodlights.`,
      category: 'match',
    };

    return {
      ...state,
      clubs: nextClubs,
      continental: restSim.continental,
      fixtures: [...state.fixtures, contFixture],
      lastMatchFixtureId: session.fixtureId,
      inbox: [...matchAlerts, ...state.inbox].slice(0, 40),
      news: [headlineNews, ...restSim.news, ...state.news].slice(0, 60),
    };
  }

  // === LEAGUE MATCHWEEK FINALIZATION ===
  // 1. Apply user's live match result to table, morale & fitness
  home.played += 1;
  away.played += 1;
  home.gf += session.homeGoals;
  home.ga += session.awayGoals;
  away.gf += session.awayGoals;
  away.ga += session.homeGoals;

  let homeOutcome: 'W' | 'D' | 'L' = 'D';
  let awayOutcome: 'W' | 'D' | 'L' = 'D';
  if (session.homeGoals > session.awayGoals) {
    home.won += 1;
    home.points += 3;
    away.lost += 1;
    homeOutcome = 'W';
    awayOutcome = 'L';
  } else if (session.awayGoals > session.homeGoals) {
    away.won += 1;
    away.points += 3;
    home.lost += 1;
    homeOutcome = 'L';
    awayOutcome = 'W';
  } else {
    home.drawn += 1;
    away.drawn += 1;
    home.points += 1;
    away.points += 1;
  }
  home.recentForm = [...home.recentForm, homeOutcome].slice(-5);
  away.recentForm = [...away.recentForm, awayOutcome].slice(-5);

  const applyPostMatchWear = (club: Club, outcome: 'W' | 'D' | 'L', oppId: string, participated: Set<string>) => {
    const isRival = club.rivals.includes(oppId);
    const mult = isRival ? 1.6 : 1;
    let delta = outcome === 'W' ? Math.round(4 * mult) : outcome === 'L' ? Math.round(-4 * mult) : 0;
    // Backroom staff bonuses for user's club: Sports Psychologist cushions morale & Head Physio speeds fitness recovery
    let physioBonus = 0;
    if (club.id === state.userClubId) {
      const psych = (state.clubStaff ?? []).find((s) => s.role === 'psychologist');
      const physio = (state.clubStaff ?? []).find((s) => s.role === 'physio');
      if (psych) {
        const cushion = psych.rating >= 88 ? 4 : psych.rating >= 80 ? 3 : 2;
        delta += outcome === 'L' ? cushion : Math.ceil(cushion / 2);
      }
      if (physio) {
        physioBonus = physio.rating >= 90 ? 5 : physio.rating >= 82 ? 3 : 2;
      }
    }
    club.morale = clamp(club.morale + delta, 10, 100);
    if (club.id === state.userClubId) {
      const losingStreak = club.recentForm.slice(-3).length === 3 && club.recentForm.slice(-3).every((r) => r === 'L');
      const goalDiff = Math.abs(session.homeGoals - session.awayGoals);
      const heavyLoss = outcome === 'L' && goalDiff >= 3;
      const bcDelta =
        outcome === 'W'
          ? isRival ? 5 : 3
          : outcome === 'L'
          ? (isRival ? -8 : -6) + (heavyLoss ? -3 : 0) + (losingStreak ? -4 : 0)
          : 0;
      club.boardConfidence = clamp(club.boardConfidence + bcDelta, 5, 100);
      club.fanSupport = clamp(club.fanSupport + Math.round(delta * 1.1), 5, 100);
    }
    const pressDrain = club.tactics.pressing === 'Gegenpress' ? 8 : club.tactics.pressing === 'High Press' ? 6 : 4;
    for (const p of club.players) {
      // Tick down pre-existing bans/injuries ONLY for players who did NOT just receive a new one this match
      const gotNewBan = session.reds.some((r) => r.playerId === p.id) || session.yellows.some((y) => y.playerId === p.id && (p.yellowCards ?? 0) % 5 === 0);
      const gotNewInj = session.injuries.some((i) => i.playerId === p.id);
      if (!gotNewInj && p.injuredWeeks > 0) p.injuredWeeks = Math.max(0, p.injuredWeeks - 1);
      if (!gotNewBan && p.suspendedWeeks > 0) p.suspendedWeeks = Math.max(0, p.suspendedWeeks - 1);

      if (participated.has(p.id)) {
        p.fitness = clamp(p.fitness - pressDrain + 3 + physioBonus, 55, 100);
        p.morale = clamp(p.morale + Math.round(delta * 0.8), 15, 100);
        p.form = clamp(Number((p.form * 0.7 + (outcome === 'W' ? 1.0 : outcome === 'L' ? -0.9 : 0.1)).toFixed(2)), -5, 5);
      } else {
        p.fitness = clamp(p.fitness + 8 + physioBonus, 55, 100);
      }
    }
    replaceUnavailableStarters(club);
  };

  applyPostMatchWear(home, homeOutcome, away.id, userIsHome ? userParticipatedIds : new Set(session.homeOnPitchIds));
  applyPostMatchWear(away, awayOutcome, home.id, userIsHome ? new Set(session.awayOnPitchIds) : userParticipatedIds);

  // 2. Simulate all OTHER matches across all leagues for this week
  const nextFixtures = state.fixtures.map((f) => {
    if (f.id === session.fixtureId) {
      return {
        ...f,
        played: true,
        homeGoals: session.homeGoals,
        awayGoals: session.awayGoals,
        events: session.events,
        appliedModifiers: session.appliedModifiers,
        playerRatings: userGrades,
      };
    }
    if (f.week !== state.week || f.played || f.id.startsWith('cont_live_')) return f;

    const h = nextClubs[f.homeClubId];
    const a = nextClubs[f.awayClubId];
    const sim = simulateMatch(f, h, a, state.modifiers, false);
    h.played += 1;
    a.played += 1;
    h.gf += sim.homeGoals;
    h.ga += sim.awayGoals;
    a.gf += sim.awayGoals;
    a.ga += sim.homeGoals;
    if (sim.homeGoals > sim.awayGoals) {
      h.won += 1;
      h.points += 3;
      a.lost += 1;
      h.recentForm = [...h.recentForm, 'W' as const].slice(-5);
      a.recentForm = [...a.recentForm, 'L' as const].slice(-5);
    } else if (sim.awayGoals > sim.homeGoals) {
      a.won += 1;
      a.points += 3;
      h.lost += 1;
      h.recentForm = [...h.recentForm, 'L' as const].slice(-5);
      a.recentForm = [...a.recentForm, 'W' as const].slice(-5);
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += 1;
      a.points += 1;
      h.recentForm = [...h.recentForm, 'D' as const].slice(-5);
      a.recentForm = [...a.recentForm, 'D' as const].slice(-5);
    }
    for (const s of sim.scorers) {
      const sc = nextClubs[s.clubId]?.players.find((p) => p.id === s.playerId);
      if (sc) sc.goals += 1;
      if (s.assistId) {
        const asst = nextClubs[s.clubId]?.players.find((p) => p.id === s.assistId);
        if (asst) asst.assists += 1;
      }
    }
    return {
      ...f,
      played: true,
      homeGoals: sim.homeGoals,
      awayGoals: sim.awayGoals,
      events: sim.events,
      appliedModifiers: sim.appliedModifiers,
    };
  });

  const contResult = state.continental
    ? simulateContinentalWeek(state.continental, state.week, nextClubs, state.modifiers, state.userClubId)
    : { continental: state.continental, news: [] };

  const nextModifiers = state.modifiers
    .map((m) => ({ ...m, remainingWeeks: m.remainingWeeks - 1 }))
    .filter((m) => m.remainingWeeks > 0);

  const userLeague = state.leagues[state.userLeagueId];
  const oppName = userIsHome ? away.name : home.name;
  const userResultHeadline =
    userGoals > oppGoals
      ? isPt
        ? `${userClub.name} vence ${oppName} por ${session.homeGoals}-${session.awayGoals} na Rodada ${state.week}`
        : `${userClub.name} defeat ${oppName} ${session.homeGoals}-${session.awayGoals} in Matchweek ${state.week}`
      : userGoals < oppGoals
      ? isPt
        ? `${oppName} supera ${userClub.name} (${session.homeGoals}-${session.awayGoals}) na Rodada ${state.week}`
        : `${oppName} edge past ${userClub.name} (${session.homeGoals}-${session.awayGoals})`
      : isPt
      ? `Tudo igual: ${home.name} e ${away.name} empatam em ${session.homeGoals}-${session.awayGoals}`
      : `Honors even as ${home.name} and ${away.name} draw ${session.homeGoals}-${session.awayGoals}`;

  const userResultBody =
    userGoals > oppGoals
      ? isPt
        ? `A equipe de ${state.managerName} garante os três pontos na ${userLeague?.name ?? ''}.`
        : `${state.managerName}'s side take all three points in ${userLeague?.name ?? ''}.`
      : userGoals < oppGoals
      ? isPt
        ? `A derrota na Rodada ${state.week} aumenta a pressão sobre o trabalho de ${state.managerName}.`
        : `Questions are being asked after a tough Matchweek ${state.week} defeat for ${state.managerName}.`
      : isPt
      ? `Um ponto disputado na Rodada ${state.week} mantém a tabela da ${userLeague?.name ?? ''} embolada.`
      : `A hard-fought point in Matchweek ${state.week} keeps the ${userLeague?.name ?? ''} table tight.`;

  const resetThreads: Record<string, ConversationThread> = {};
  for (const [tid, th] of Object.entries(state.threads ?? {})) {
    resetThreads[tid] = { ...th, messagesThisWeek: 0 };
  }

  return {
    ...state,
    week: state.week + 1,
    clubs: nextClubs,
    fixtures: nextFixtures,
    continental: contResult.continental,
    modifiers: nextModifiers,
    news: [
      ...contResult.news,
      {
        id: `news_mw_${state.week}_${Date.now()}`,
        week: state.week,
        outlet: userLeague?.mediaOutlets[0] ?? 'Sky Sports',
        headline: userResultHeadline,
        body: userResultBody,
        category: 'match' as const,
      },
      ...state.news,
    ].slice(0, 60),
    inbox: [...matchAlerts, ...state.inbox].slice(0, 40),
    threads: resetThreads,
    actionsRemainingThisWeek: state.maxActionsPerWeek,
    weekActionsResolved: false,
    lastMatchFixtureId: session.fixtureId,
  };
}

// ---------------------------------------------------------------------------
// BACKROOM STAFF: HIRE & FIRE (Assistant, Scout, Physio, Sports Psychologist)
// ---------------------------------------------------------------------------

export function hireStaffMember(
  state: GameState,
  candidateId: string,
  language: Language = 'en'
): { state: GameState; ok: boolean; message: string } {
  const isPt = language === 'pt-BR';
  const userClub = state.clubs[state.userClubId];
  const market = state.staffMarket ?? createInitialStaffMarket();
  const currentStaff = state.clubStaff ?? createInitialClubStaff(userClub.reputation);
  const candidate = market.find((s) => s.id === candidateId);

  if (!candidate || !userClub) {
    return { state, ok: false, message: isPt ? 'Profissional não encontrado.' : 'Candidate not found.' };
  }
  if (candidate.signingFeeM > userClub.budgetM) {
    return {
      state,
      ok: false,
      message: isPt
        ? `Orçamento insuficiente (£${candidate.signingFeeM}M necessários).`
        : `Insufficient budget (£${candidate.signingFeeM}M required).`,
    };
  }

  const replaced = currentStaff.find((s) => s.role === candidate.role);
  const nextStaff = [...currentStaff.filter((s) => s.role !== candidate.role), candidate];
  const nextMarket = [
    ...market.filter((s) => s.id !== candidate.id),
    ...(replaced ? [replaced] : []),
  ];

  const nextClubs = {
    ...state.clubs,
    [userClub.id]: {
      ...userClub,
      budgetM: Math.max(0, Number((userClub.budgetM - candidate.signingFeeM).toFixed(1))),
    },
  };

  // Sync Contacts threads if hiring a new Chief Scout or Sports Psychologist
  const nextThreads = { ...(state.threads ?? {}) };
  if (candidate.role === 'scout') {
    const prev = nextThreads.scout_chief;
    nextThreads.scout_chief = {
      ...(prev ?? {
        id: 'scout_chief',
        contactId: 'scout_chief',
        clubId: userClub.id,
        clubName: userClub.name,
        category: 'scout' as const,
        personality: SCOUT_PERSONALITY,
        relationship: 55,
        mood: 'Eager',
        messages: [],
        lastUpdatedWeek: state.week,
      }),
      contactName: candidate.name,
      role: `Chief Scout (${userClub.shortName})`,
      lastUpdatedWeek: state.week,
      messages: [
        ...(prev?.messages ?? []),
        {
          id: `m_hire_scout_${Date.now()}`,
          week: state.week,
          sender: 'contact',
          text: isPt
            ? `Chefe, aqui é ${candidate.name}! Honrado em assumir o departamento de scouting do ${userClub.name}. Já estou analisando alvos dentro do nosso orçamento.`
            : `Boss, ${candidate.name} here! Delighted to take over as Chief Scout at ${userClub.name}. Tell me what profile you want and I'll get straight to work.`,
        },
      ],
    };
  } else if (candidate.role === 'psychologist') {
    const prev = nextThreads.psych_chief;
    nextThreads.psych_chief = {
      ...(prev ?? {
        id: 'psych_chief',
        contactId: 'psych_chief',
        clubId: userClub.id,
        clubName: userClub.name,
        category: 'psychologist' as const,
        personality: PSYCHOLOGIST_PERSONALITY,
        relationship: 55,
        mood: 'Helpful',
        messages: [],
        lastUpdatedWeek: state.week,
      }),
      contactName: candidate.name,
      role: isPt ? `Psicóloga Esportiva (${userClub.shortName})` : `Sports Psychologist (${userClub.shortName})`,
      lastUpdatedWeek: state.week,
      messages: [
        ...(prev?.messages ?? []),
        {
          id: `m_hire_psych_${Date.now()}`,
          week: state.week,
          sender: 'contact',
          text: isPt
            ? `Olá ${state.managerName}, sou ${candidate.name}! Chego para fortalecer a mente do elenco do ${userClub.name} e ajudar na gestão do vestiário.`
            : `Hello ${state.managerName}, ${candidate.name} here! Excited to join ${userClub.name} and help build mental resilience across the dressing room.`,
        },
      ],
    };
  }

  return {
    state: {
      ...state,
      clubs: nextClubs,
      clubStaff: nextStaff,
      staffMarket: nextMarket,
      threads: nextThreads,
    },
    ok: true,
    message: isPt
      ? `${candidate.name} contratado(a) para a comissão técnica (£${candidate.signingFeeM}M)!`
      : `${candidate.name} hired to your backroom staff (£${candidate.signingFeeM}M)!`,
  };
}

export function fireStaffMember(
  state: GameState,
  staffId: string,
  language: Language = 'en'
): { state: GameState; ok: boolean; message: string } {
  const isPt = language === 'pt-BR';
  const userClub = state.clubs[state.userClubId];
  const currentStaff = state.clubStaff ?? [];
  const target = currentStaff.find((s) => s.id === staffId);
  if (!target || !userClub) {
    return { state, ok: false, message: isPt ? 'Membro não encontrado.' : 'Staff member not found.' };
  }

  const severanceM = 0.3;
  const nextClubs = {
    ...state.clubs,
    [userClub.id]: {
      ...userClub,
      budgetM: Math.max(0, Number((userClub.budgetM - severanceM).toFixed(1))),
    },
  };

  return {
    state: {
      ...state,
      clubs: nextClubs,
      clubStaff: currentStaff.filter((s) => s.id !== staffId),
      staffMarket: [target, ...(state.staffMarket ?? [])],
    },
    ok: true,
    message: isPt
      ? `${target.name} desligado(a) da comissão técnica (rescisão £${severanceM}M).`
      : `${target.name} dismissed from backroom staff (£${severanceM}M severance).`,
  };
}
