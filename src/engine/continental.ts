import {
  Club,
  ContinentalCompId,
  ContinentalCompetition,
  ContinentalGroupStanding,
  ContinentalMatch,
  LeagueInfo,
  MatchModifier,
  NewsItem,
} from '../types/game';
import { computeClubRatings } from './simulation';

const GROUP_WEEKS = [3, 6, 9, 12, 15, 18];
const QF_WEEK = 20;
const SF_WEEK = 21;
const FINAL_WEEK = 22;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function samplePoisson(lambda: number): number {
  const safe = clamp(lambda, 0.2, 4.5);
  const L = Math.exp(-safe);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L && k < 8);
  return k - 1;
}

function createGroupMatches(
  compId: ContinentalCompId,
  groupName: string,
  teamIds: string[]
): ContinentalMatch[] {
  // 4 teams: 6 matchdays (home & away)
  const [a, b, c, d] = teamIds;
  const rounds: [string, string][][] = [
    [
      [a, b],
      [c, d],
    ],
    [
      [d, a],
      [b, c],
    ],
    [
      [a, c],
      [b, d],
    ],
    [
      [c, a],
      [d, b],
    ],
    [
      [b, a],
      [d, c],
    ],
    [
      [a, d],
      [c, b],
    ],
  ];

  const matches: ContinentalMatch[] = [];
  rounds.forEach((pairs, rIdx) => {
    const week = GROUP_WEEKS[rIdx];
    pairs.forEach(([home, away], pIdx) => {
      matches.push({
        id: `${compId}_g${groupName}_r${rIdx + 1}_m${pIdx + 1}`,
        compId,
        stage: 'group',
        groupName,
        scheduledWeek: week,
        homeClubId: home,
        awayClubId: away,
        played: false,
      });
    });
  });
  return matches;
}

function buildCompetition(
  id: ContinentalCompId,
  name: string,
  shortName: string,
  continent: 'Europe' | 'South America',
  selectedClubIds: string[]
): ContinentalCompetition {
  // Shuffle into 4 pots/groups of 4
  const shuffled = [...selectedClubIds].slice(0, 16);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const groupNames = ['A', 'B', 'C', 'D'];
  const groups: Record<string, string[]> = {};
  const matches: ContinentalMatch[] = [];

  groupNames.forEach((gName, idx) => {
    const teamIds = shuffled.slice(idx * 4, idx * 4 + 4);
    groups[gName] = teamIds;
    matches.push(...createGroupMatches(id, gName, teamIds));
  });

  return {
    id,
    name,
    shortName,
    continent,
    groups,
    matches,
  };
}

export function createInitialContinentalCompetitions(
  clubs: Record<string, Club>,
  leagues: Record<string, LeagueInfo>,
  useSeasonStandings = false
): Record<ContinentalCompId, ContinentalCompetition> {
  const rankSort = (a: Club, b: Club) => {
    if (useSeasonStandings && (a.played > 0 || b.played > 0)) {
      if (b.points !== a.points) return b.points - a.points;
      const gdDiff = b.gf - b.ga - (a.gf - a.ga);
      if (gdDiff !== 0) return gdDiff;
    }
    return b.reputation - a.reputation;
  };

  // Pick 16 top European Tier 1 clubs with representation across all 7 European leagues
  const euroClubs = Object.values(clubs).filter(
    (c) => leagues[c.leagueId]?.continent === 'Europe' && leagues[c.leagueId]?.tier === 1
  );
  const euroPicks = new Set<string>();
  const quotas: Record<string, number> = {
    premier_league: 3,
    la_liga: 3,
    serie_a: 3,
    bundesliga: 3,
    ligue_1: 2,
    primeira_liga: 1,
    eredivisie: 1,
  };
  for (const [lid, count] of Object.entries(quotas)) {
    euroClubs
      .filter((c) => c.leagueId === lid)
      .sort(rankSort)
      .slice(0, count)
      .forEach((c) => euroPicks.add(c.id));
  }

  // Pick 16 top South American Tier 1 clubs (9 Brazil + 7 Argentina)
  const saClubs = Object.values(clubs).filter(
    (c) => leagues[c.leagueId]?.continent === 'South America' && leagues[c.leagueId]?.tier === 1
  );
  const saPicks = new Set<string>();
  saClubs
    .filter((c) => c.leagueId === 'brasileirao')
    .sort(rankSort)
    .slice(0, 9)
    .forEach((c) => saPicks.add(c.id));
  saClubs
    .filter((c) => c.leagueId === 'liga_argentina')
    .sort(rankSort)
    .slice(0, 7)
    .forEach((c) => saPicks.add(c.id));

  return {
    ucl: buildCompetition(
      'ucl',
      'UEFA Champions League',
      'UCL',
      'Europe',
      Array.from(euroPicks)
    ),
    libertadores: buildCompetition(
      'libertadores',
      'Copa Libertadores',
      'LIB',
      'South America',
      Array.from(saPicks)
    ),
  };
}

export function computeGroupStandings(
  comp: ContinentalCompetition,
  groupName: string
): ContinentalGroupStanding[] {
  const clubIds = comp.groups[groupName] ?? [];
  const map: Record<string, ContinentalGroupStanding> = {};
  for (const cid of clubIds) {
    map[cid] = {
      clubId: cid,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      points: 0,
    };
  }

  for (const m of comp.matches) {
    if (m.stage !== 'group' || m.groupName !== groupName || !m.played) continue;
    const h = map[m.homeClubId];
    const a = map[m.awayClubId];
    if (!h || !a) continue;
    const hg = m.homeGoals ?? 0;
    const ag = m.awayGoals ?? 0;
    h.played += 1;
    a.played += 1;
    h.gf += hg;
    h.ga += ag;
    a.gf += ag;
    a.ga += hg;
    if (hg > ag) {
      h.won += 1;
      h.points += 3;
      a.lost += 1;
    } else if (ag > hg) {
      a.won += 1;
      a.points += 3;
      h.lost += 1;
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += 1;
      a.points += 1;
    }
  }

  return Object.values(map).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    return b.gf - a.gf;
  });
}

export function simulateContinentalWeek(
  continental: Record<ContinentalCompId, ContinentalCompetition>,
  week: number,
  clubs: Record<string, Club>,
  modifiers: MatchModifier[],
  userClubId: string
): {
  continental: Record<ContinentalCompId, ContinentalCompetition>;
  news: NewsItem[];
} {
  const nextContinental: Record<ContinentalCompId, ContinentalCompetition> = {
    ucl: { ...continental.ucl, matches: continental.ucl.matches.map((m) => ({ ...m })) },
    libertadores: {
      ...continental.libertadores,
      matches: continental.libertadores.matches.map((m) => ({ ...m })),
    },
  };
  const news: NewsItem[] = [];

  for (const compId of ['ucl', 'libertadores'] as ContinentalCompId[]) {
    const comp = nextContinental[compId];
    const scheduled = comp.matches.filter((m) => m.scheduledWeek === week && !m.played);

    for (const m of scheduled) {
      const home = clubs[m.homeClubId];
      const away = clubs[m.awayClubId];
      if (!home || !away) continue;

      const hr = computeClubRatings(home, modifiers);
      const ar = computeClubRatings(away, modifiers);
      const homeAdv = m.stage === 'final' ? 0 : 1.8;
      const hDiff = hr.attack + hr.midfield * 0.45 + homeAdv - (ar.defense + ar.midfield * 0.45);
      const aDiff = ar.attack + ar.midfield * 0.45 - (hr.defense + hr.midfield * 0.45);

      const hg = samplePoisson(clamp(1.35 + hDiff * 0.085, 0.25, 3.6));
      const ag = samplePoisson(clamp(1.15 + aDiff * 0.085, 0.2, 3.4));
      m.played = true;
      m.homeGoals = hg;
      m.awayGoals = ag;

      if (m.stage !== 'group') {
        if (hg > ag) {
          m.winnerClubId = home.id;
        } else if (ag > hg) {
          m.winnerClubId = away.id;
        } else {
          const homeWinsPens = Math.random() < 0.5;
          m.winnerClubId = homeWinsPens ? home.id : away.id;
          const penWinner = homeWinsPens ? home.shortName : away.shortName;
          m.penaltiesNote = `${penWinner} win on pens`;
        }
      }

      if (m.homeClubId === userClubId || m.awayClubId === userClubId) {
        news.push({
          id: `cont_news_${m.id}_${Date.now()}`,
          week,
          outlet: comp.id === 'ucl' ? 'UEFA.com' : 'CONMEBOL',
          headline: `${comp.shortName}: ${home.name} ${hg}-${ag} ${away.name}${
            m.penaltiesNote ? ` (${m.penaltiesNote})` : ''
          }`,
          body: `Continental action in ${comp.name} (${m.stage.toUpperCase()}) delivers high drama on Matchweek ${week}.`,
          category: 'match',
        });
      }

      if (m.stage === 'final' && m.winnerClubId) {
        comp.championClubId = m.winnerClubId;
        const champ = clubs[m.winnerClubId];
        news.push({
          id: `cont_champ_${comp.id}_${Date.now()}`,
          week,
          outlet: comp.id === 'ucl' ? 'UEFA.com' : 'CONMEBOL',
          headline: `CHAMPIONS! ${champ?.name ?? m.winnerClubId} lift the ${comp.name} trophy!`,
          body: `${home.name} ${hg}-${ag} ${away.name}${
            m.penaltiesNote ? ` (${m.penaltiesNote})` : ''
          } in an unforgettable continental final.`,
          category: 'match',
        });
      }
    }

    // Seed Quarter-Finals after Week 18 group stage finishes
    if (week === 18 && !comp.matches.some((m) => m.stage === 'qf')) {
      const a = computeGroupStandings(comp, 'A');
      const b = computeGroupStandings(comp, 'B');
      const c = computeGroupStandings(comp, 'C');
      const d = computeGroupStandings(comp, 'D');
      const qfPairs: [string, string][] = [
        [a[0].clubId, b[1].clubId],
        [b[0].clubId, a[1].clubId],
        [c[0].clubId, d[1].clubId],
        [d[0].clubId, c[1].clubId],
      ];
      qfPairs.forEach(([h, aw], i) => {
        comp.matches.push({
          id: `${compId}_qf_${i + 1}`,
          compId,
          stage: 'qf',
          scheduledWeek: QF_WEEK,
          homeClubId: h,
          awayClubId: aw,
          played: false,
        });
      });
    }

    // Seed Semi-Finals after Week 20 QFs
    if (week === QF_WEEK && !comp.matches.some((m) => m.stage === 'sf')) {
      const qfs = comp.matches.filter((m) => m.stage === 'qf' && m.winnerClubId);
      if (qfs.length === 4) {
        comp.matches.push(
          {
            id: `${compId}_sf_1`,
            compId,
            stage: 'sf',
            scheduledWeek: SF_WEEK,
            homeClubId: qfs[0].winnerClubId!,
            awayClubId: qfs[2].winnerClubId!,
            played: false,
          },
          {
            id: `${compId}_sf_2`,
            compId,
            stage: 'sf',
            scheduledWeek: SF_WEEK,
            homeClubId: qfs[1].winnerClubId!,
            awayClubId: qfs[3].winnerClubId!,
            played: false,
          }
        );
      }
    }

    // Seed Final after Week 21 SFs
    if (week === SF_WEEK && !comp.matches.some((m) => m.stage === 'final')) {
      const sfs = comp.matches.filter((m) => m.stage === 'sf' && m.winnerClubId);
      if (sfs.length === 2) {
        comp.matches.push({
          id: `${compId}_final`,
          compId,
          stage: 'final',
          scheduledWeek: FINAL_WEEK,
          homeClubId: sfs[0].winnerClubId!,
          awayClubId: sfs[1].winnerClubId!,
          played: false,
        });
      }
    }
  }

  return { continental: nextContinental, news };
}
