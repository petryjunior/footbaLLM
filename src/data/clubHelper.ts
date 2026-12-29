import { Club, LeagueId, Player, Position, Tactics } from '../types/game';
import { defaultContractYears, leagueToCountry } from './freeAgents';
import { getRealPlayerNationality } from './realPlayerNationalities';
import { fillFullSquad } from './squadFiller';

export type RawPlayer = [
  name: string,
  pos: Position,
  age: number,
  rating: number,
  valueM: number,
  wageK: number,
  traits?: string[],
  nationality?: string
];

export interface RawClub {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  stadium: string;
  manager: string;
  rivals: string[];
  budgetM: number;
  boardExpectation: string;
  reputation: number;
  tactics: Tactics;
  players: RawPlayer[];
}

export function hydrateClub(raw: RawClub, leagueId: LeagueId): Club {
  const defaultCountry = leagueToCountry(leagueId);
  const players: Player[] = raw.players.map((p, idx) => ({
    id: `${raw.id}_p${idx + 1}`,
    name: p[0],
    position: p[1],
    age: p[2],
    rating: p[3],
    morale: 72,
    fitness: 95,
    form: 0,
    valueM: p[4],
    wageK: p[5],
    contractYears: defaultContractYears(`${raw.id}_${p[0]}`, p[2], p[3]),
    nationality: p[7] ?? getRealPlayerNationality(p[0], defaultCountry),
    goals: 0,
    assists: 0,
    injuredWeeks: 0,
    suspendedWeeks: 0,
    isStarter: idx < 11,
    traits: p[6] ?? [],
  }));

  const fullSquad = fillFullSquad(raw.id, leagueId, raw.reputation, players, 24);

  return {
    id: raw.id,
    leagueId,
    name: raw.name,
    shortName: raw.shortName,
    primaryColor: raw.primaryColor,
    secondaryColor: raw.secondaryColor,
    stadium: raw.stadium,
    manager: raw.manager,
    rivals: raw.rivals,
    budgetM: raw.budgetM,
    boardExpectation: raw.boardExpectation,
    reputation: raw.reputation,
    morale: 72,
    boardConfidence: 70,
    fanSupport: 72,
    tactics: { ...raw.tactics },
    players: fullSquad,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    recentForm: [],
  };
}
