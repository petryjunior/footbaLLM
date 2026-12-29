import { LeagueId, Player, Position } from '../types/game';
import { claimUniquePlayerName, hashSeed } from './squadFiller';

export const ALL_COUNTRIES = [
  'England',
  'Spain',
  'Italy',
  'Germany',
  'France',
  'Portugal',
  'Netherlands',
  'Brazil',
  'Argentina',
] as const;

export type CountryName = (typeof ALL_COUNTRIES)[number];

export function leagueToCountry(leagueId: LeagueId): CountryName {
  switch (leagueId) {
    case 'premier_league':
    case 'championship':
      return 'England';
    case 'la_liga':
    case 'la_liga_2':
      return 'Spain';
    case 'serie_a':
    case 'serie_b':
      return 'Italy';
    case 'bundesliga':
    case 'bundesliga_2':
      return 'Germany';
    case 'ligue_1':
    case 'ligue_2':
      return 'France';
    case 'primeira_liga':
    case 'liga_portugal_2':
      return 'Portugal';
    case 'eredivisie':
    case 'eerste_divisie':
      return 'Netherlands';
    case 'brasileirao':
    case 'brasileirao_b':
      return 'Brazil';
    case 'liga_argentina':
    case 'primera_nacional':
      return 'Argentina';
  }
}

export function fairWeeklyWageK(rating: number, age: number): number {
  let base: number;
  if (rating >= 90) base = 280 + (rating - 90) * 35;
  else if (rating >= 85) base = 160 + (rating - 85) * 24;
  else if (rating >= 80) base = 88 + (rating - 80) * 14;
  else if (rating >= 75) base = 42 + (rating - 75) * 9;
  else if (rating >= 70) base = 18 + (rating - 70) * 4.5;
  else base = Math.max(5, 6 + (rating - 60) * 1.2);

  if (age <= 20) base *= 0.82;
  else if (age >= 35) base *= 0.85;

  return Math.max(5, Math.round(base));
}

export function getFreeAgentCompetition(player: Player): {
  level: 'high' | 'medium' | 'low';
  suitors: number;
  minRep: number;
} {
  const h = hashSeed(player.id + player.name);
  const score = player.rating - Math.max(0, player.age - 31) * 0.6;
  if (score >= 76.5) {
    return { level: 'high', suitors: 3 + (h % 4), minRep: Math.max(72, player.rating - 5) };
  }
  if (score >= 72.5) {
    return { level: 'medium', suitors: 1 + (h % 3), minRep: Math.max(66, player.rating - 8) };
  }
  return { level: 'low', suitors: h % 2, minRep: 58 };
}

export function defaultContractYears(seedKey: string, age: number, rating: number): number {
  const h = hashSeed(seedKey);
  // Veterans (33+) typically hold 1-2 year deals; youngsters/stars lean 3-5 years; mix of 1-5 across squads
  if (age >= 34) return 1 + (h % 2); // 1-2 yrs
  if (age >= 31) return 1 + (h % 3); // 1-3 yrs
  if (age <= 22 && rating >= 76) return 3 + (h % 3); // 3-5 yrs
  return 1 + (h % 5); // 1-5 yrs
}

type FreeAgentBlueprint = {
  country: CountryName;
  leagueId: LeagueId;
  featured: Array<[name: string, pos: Position, age: number, rating: number, wageK: number, traits: string[]]>;
};

const FREE_AGENT_BLUEPRINTS: FreeAgentBlueprint[] = [
  {
    country: 'England',
    leagueId: 'premier_league',
    featured: [
      ['Dele Alli', 'MID', 29, 75, 42, ['Creative']],
      ['Josh Brownhill', 'MID', 30, 77, 50, ['Leader', 'Box-to-Box']],
      ['Nathaniel Clyne', 'DEF', 34, 74, 34, ['Experienced']],
    ],
  },
  {
    country: 'Spain',
    leagueId: 'la_liga',
    featured: [
      ['Sergio Ramos', 'DEF', 39, 79, 65, ['Captain', 'Aerial']],
      ['Juan Bernat', 'DEF', 33, 76, 48, ['Wing-Back']],
      ['Munir El Haddadi', 'FWD', 30, 75, 40, ['Clinical']],
    ],
  },
  {
    country: 'Italy',
    leagueId: 'serie_a',
    featured: [
      ['Mario Balotelli', 'FWD', 35, 75, 40, ['Wildcard', 'Shot Power']],
      ['Roberto Soriano', 'MID', 34, 74, 32, ['Playmaker']],
      ['Andrea Consigli', 'GK', 38, 76, 36, ['Shot Stopper']],
    ],
  },
  {
    country: 'Germany',
    leagueId: 'bundesliga',
    featured: [
      ['Mats Hummels', 'DEF', 37, 80, 68, ['Ball-Playing CB', 'Leader']],
      ['Christoph Kramer', 'MID', 35, 75, 38, ['Anchor']],
      ['Loris Karius', 'GK', 32, 74, 30, ['Reflexes']],
    ],
  },
  {
    country: 'France',
    leagueId: 'ligue_1',
    featured: [
      ['Wissam Ben Yedder', 'FWD', 35, 79, 62, ['Poacher']],
      ['Layvin Kurzawa', 'DEF', 33, 74, 36, ['Attacking FB']],
      ['Tiemoué Bakayoko', 'MID', 31, 76, 45, ['Ball Winner']],
    ],
  },
  {
    country: 'Portugal',
    leagueId: 'primeira_liga',
    featured: [
      ['Cédric Soares', 'DEF', 34, 74, 32, ['Experienced']],
      ['André Gomes', 'MID', 32, 76, 44, ['Composed']],
      ['Ivan Cavaleiro', 'FWD', 32, 75, 38, ['Dribbler']],
    ],
  },
  {
    country: 'Netherlands',
    leagueId: 'eredivisie',
    featured: [
      ['Davy Klaassen', 'MID', 33, 77, 48, ['Late Runs', 'Leader']],
      ['Rick Karsdorp', 'DEF', 31, 76, 44, ['Attacking FB']],
      ['Anwar El Ghazi', 'FWD', 30, 75, 40, ['Winger']],
    ],
  },
  {
    country: 'Brazil',
    leagueId: 'brasileirao',
    featured: [
      ['Marcelo Vieira', 'DEF', 37, 77, 52, ['Playmaker FB', 'Icon']],
      ['Willian Borges', 'FWD', 37, 77, 50, ['Dribbler', 'Set Pieces']],
      ['Diego Costa', 'FWD', 37, 75, 42, ['Target Man', 'Fighter']],
    ],
  },
  {
    country: 'Argentina',
    leagueId: 'liga_argentina',
    featured: [
      ['Ángel Correa', 'FWD', 31, 80, 70, ['Super Sub', 'Dribbler']],
      ['Éver Banega', 'MID', 37, 77, 46, ['Deep Playmaker']],
      ['Sergio Romero', 'GK', 39, 76, 38, ['Penalty Saver']],
    ],
  },
];

export function createInitialFreeAgents(): Player[] {
  const agents: Player[] = [];
  const localUsed = new Set<string>();

  for (const bp of FREE_AGENT_BLUEPRINTS) {
    // 1. Add featured real free agents (wages aligned with skill level)
    bp.featured.forEach(([name, pos, age, rating, , traits], idx) => {
      localUsed.add(name.toLowerCase());
      agents.push({
        id: `fa_${bp.country.toLowerCase()}_${idx + 1}`,
        name,
        position: pos,
        age,
        rating,
        morale: 70,
        fitness: 88,
        form: 0,
        valueM: 0,
        wageK: fairWeeklyWageK(rating, age),
        contractYears: 0,
        nationality: bp.country,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        appearances: 0,
        ratingSum: 0,
        injuredWeeks: 0,
        suspendedWeeks: 0,
        isStarter: false,
        traits: [...traits, 'Free Agent'],
      });
    });

    // 2. Add 3 additional country-authentic free agents (GK/DEF/MID/FWD mix, including affordable young/prime bargains)
    let seed = hashSeed(`fa_pool_${bp.country}`);
    const nextRand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed;
    };
    const extraPositions: Position[] = ['GK', 'DEF', 'MID', 'FWD'];
    for (let i = 0; i < 3; i++) {
      const pos = extraPositions[(i + (nextRand() % 4)) % 4];
      const name = claimUniquePlayerName(bp.leagueId, nextRand, localUsed, i + 10);
      const isYoung = i === 0;
      const age = isYoung ? 19 + (nextRand() % 4) : 24 + (nextRand() % 8);
      const rating = isYoung ? 68 + (nextRand() % 6) : 70 + (nextRand() % 7);
      const wageK = fairWeeklyWageK(rating, age);
      agents.push({
        id: `fa_${bp.country.toLowerCase()}_gen_${i + 1}`,
        name,
        position: pos,
        age,
        rating,
        morale: 72,
        fitness: 90,
        form: 0,
        valueM: 0,
        wageK,
        contractYears: 0,
        nationality: bp.country,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        appearances: 0,
        ratingSum: 0,
        injuredWeeks: 0,
        suspendedWeeks: 0,
        isStarter: false,
        traits: [isYoung ? 'Released Prospect' : 'Free Agent'],
      });
    }
  }

  return agents;
}
