import { LeagueId, Player, Position } from '../types/game';
import { getPlayerPersonality } from './personalities';

type NamePool = { first: string[]; last: string[] };

const POOLS: Record<string, NamePool> = {
  england: {
    first: ['Jack', 'Callum', 'Harry', 'Ben', 'Oliver', 'Luke', 'Sam', 'Charlie', 'George', 'Alfie', 'Max', 'Ethan', 'Josh', 'Liam', 'Ryan', 'Lewis', 'Tom', 'Will', 'Jamie', 'Owen', 'Harvey', 'Dylan', 'Toby', 'Connor', 'Nathan', 'Aaron', 'Kieran', 'Jordan', 'Bradley', 'Tyler', 'Mason', 'Archie', 'Finley', 'Jake', 'Matthew', 'Dan', 'Adam', 'Scott', 'Reece', 'Elliot'],
    last: ['Walker', 'Clarke', 'Taylor', 'Bennett', 'Harrison', 'Wright', 'Davies', 'Edwards', 'Turner', 'Mitchell', 'Parker', 'Carter', 'Phillips', 'Campbell', 'Roberts', 'Morgan', 'Foster', 'Brooks', 'Hayes', 'Grant', 'Wood', 'Hughes', 'Ward', 'Watson', 'Price', 'Bailey', 'Cooper', 'Richardson', 'Cox', 'Howard', 'Bell', 'Kelly', 'Gray', 'James', 'Murray', 'Palmer', 'Holmes', 'Mills', 'Barnes', 'Knight'],
  },
  spain: {
    first: ['Alejandro', 'Carlos', 'Hugo', 'Pablo', 'Adrián', 'Javier', 'Álvaro', 'Diego', 'Sergio', 'Mario', 'Iván', 'Rubén', 'Marcos', 'Raúl', 'David', 'Iker', 'Unai', 'Dani', 'Miguel', 'Jorge', 'Óscar', 'Víctor', 'Álex', 'Aitor', 'Asier', 'Gorka', 'Mateo', 'Martín', 'Lucas', 'Gonzalo', 'Guillermo', 'Jaime', 'Rodrigo', 'Alberto', 'Fernando', 'Nicolás', 'Enrique', 'Andrés', 'César', 'Héctor'],
    last: ['Navarro', 'Serrano', 'Molina', 'Castro', 'Ortega', 'Delgado', 'Morales', 'Vázquez', 'Ramos', 'Gil', 'Romero', 'Rubio', 'Medina', 'Vega', 'Mendoza', 'Cano', 'Prieto', 'Reyes', 'Herrera', 'Domínguez', 'Iglesias', 'Garrido', 'Cortés', 'Castillo', 'Santos', 'Lozano', 'Guerrero', 'Calvo', 'Vidal', 'Pascual', 'Cabrera', 'Campos', 'Fuentes', 'Carrasco', 'Díez', 'Nieto', 'Aguilar', 'Peña', 'León', 'Márquez'],
  },
  italy: {
    first: ['Lorenzo', 'Matteo', 'Alessandro', 'Andrea', 'Marco', 'Federico', 'Davide', 'Simone', 'Luca', 'Giacomo', 'Niccolò', 'Filippo', 'Tommaso', 'Riccardo', 'Edoardo', 'Pietro', 'Gabriele', 'Samuele', 'Francesco', 'Mattia', 'Stefano', 'Daniele', 'Alessio', 'Christian', 'Emanuele', 'Michele', 'Fabio', 'Alberto', 'Paolo', 'Nicola', 'Giorgio', 'Antonio', 'Claudio', 'Enrico', 'Gianluca', 'Leonardo', 'Raffaele', 'Salvatore', 'Valerio', 'Vincenzo'],
    last: ['Conti', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Ferrari', 'Esposito', 'Romano', 'Colombo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Pellegrini', 'Galli', 'Martini', 'Leone', 'Longo', 'Gentile', 'Martinelli', 'Vitale', 'Lombardo', 'Serra', 'Coppola', 'De Santis', 'D\'Angelo', 'Marchetti', 'Parisi', 'Villa', 'Conte', 'Ferraro', 'Ferri', 'Fabbri', 'Bianco'],
  },
  germany: {
    first: ['Lukas', 'Jonas', 'Felix', 'Leon', 'Tim', 'Julian', 'Niklas', 'Maximilian', 'Jan', 'Paul', 'Moritz', 'Philipp', 'Fabian', 'Tobias', 'Florian', 'Marvin', 'Robin', 'Timo', 'Noah', 'Finn', 'Ben', 'Luca', 'Elias', 'Luis', 'David', 'Simon', 'Sebastian', 'Kevin', 'Dennis', 'Marcel', 'Patrick', 'Dominik', 'Daniel', 'Christian', 'Stefan', 'Markus', 'Tobias', 'Lennart', 'Jannis', 'Yannik'],
    last: ['Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hofmann', 'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Schmitz', 'Krause', 'Meier', 'Lehmann', 'Schmid', 'Schulze', 'Maier', 'Köhler', 'Herrmann', 'König', 'Walter', 'Mayer', 'Huber', 'Kaiser', 'Fuchs', 'Peters', 'Lang'],
  },
  france: {
    first: ['Lucas', 'Théo', 'Nathan', 'Enzo', 'Hugo', 'Mathis', 'Léo', 'Raphaël', 'Louis', 'Jules', 'Arthur', 'Clément', 'Maxime', 'Romain', 'Baptiste', 'Yanis', 'Moussa', 'Ibrahima', 'Sacha', 'Kylian', 'Antoine', 'Valentin', 'Julien', 'Nicolas', 'Alexandre', 'Quentin', 'Adrien', 'Florian', 'Damien', 'Guillaume', 'Mamadou', 'Ismaël', 'Sofiane', 'Mehdi', 'Karim', 'Nolan', 'Gabriel', 'Paul', 'Tom', 'Noah'],
    last: ['Moreau', 'Laurent', 'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David', 'Bertrand', 'Morel', 'Fournier', 'Girard', 'Bonnet', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Vincent', 'Mercier', 'Diallo', 'Blanc', 'Guerin', 'Boyer', 'Garnier', 'Chevalier', 'François', 'Legrand', 'Gauthier', 'Garcia', 'Perrin', 'Robin', 'Clement', 'Morin', 'Nicolas', 'Henry', 'Roussel', 'Mathieu', 'Gautier', 'Masson', 'Marchand'],
  },
  portugal: {
    first: ['João', 'Diogo', 'Tiago', 'Pedro', 'Gonçalo', 'Rafael', 'Miguel', 'André', 'Francisco', 'Duarte', 'Rodrigo', 'Bernardo', 'Martim', 'Afonso', 'Henrique', 'Bruno', 'Rui', 'Nuno', 'Tomás', 'Vasco', 'Filipe', 'Ricardo', 'Sérgio', 'Hugo', 'Daniel', 'David', 'Fábio', 'Luís', 'Carlos', 'Marco', 'Paulo', 'Jorge', 'Mário', 'António', 'Manuel', 'José', 'Eduardo', 'Lourenço', 'Salvador', 'Simão'],
    last: ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Jesus', 'Sousa', 'Fernandes', 'Gonçalves', 'Gomes', 'Lopes', 'Marques', 'Alves', 'Almeida', 'Ribeiro', 'Pinto', 'Carvalho', 'Teixeira', 'Moreira', 'Correia', 'Mendes', 'Nunes', 'Soares', 'Vieira', 'Monteiro', 'Cardoso', 'Rocha', 'Neves', 'Coelho', 'Cruz', 'Cunha', 'Pires', 'Ramos', 'Reis', 'Simões', 'Antunes', 'Matos'],
  },
  netherlands: {
    first: ['Daan', 'Sem', 'Milan', 'Luuk', 'Bram', 'Finn', 'Jesse', 'Stijn', 'Thijs', 'Lars', 'Sven', 'Ruben', 'Timo', 'Koen', 'Joris', 'Wouter', 'Niels', 'Rick', 'Bas', 'Jasper', 'Sander', 'Thomas', 'Tim', 'Nick', 'Kevin', 'Dennis', 'Mark', 'Jeroen', 'Bart', 'Joost', 'Mees', 'Gijs', 'Sam', 'Max', 'Julian', 'Noah', 'Lucas', 'Levi', 'Ties', 'Guus'],
    last: ['de Jong', 'Jansen', 'de Vries', 'van den Berg', 'van Dijk', 'Bakker', 'Janssen', 'Visser', 'Smit', 'Meijer', 'de Boer', 'Mulder', 'de Groot', 'Bos', 'Vos', 'Peters', 'Hendriks', 'van Leeuwen', 'Dekker', 'Brouwer', 'de Wit', 'Dijkstra', 'Smits', 'de Graaf', 'van der Meer', 'van der Linden', 'Kok', 'Jacobs', 'de Haan', 'Vermeer', 'van den Heuvel', 'van der Veen', 'van den Broek', 'de Bruijn', 'de Bruin', 'van der Heijden', 'Schouten', 'van Beek', 'Willems', 'van Vliet'],
  },
  brazil: {
    first: ['Gabriel', 'Lucas', 'Matheus', 'Pedro', 'Rafael', 'Bruno', 'Felipe', 'Vinícius', 'Caio', 'Igor', 'Thiago', 'Leonardo', 'Guilherme', 'Gustavo', 'Eduardo', 'Henrique', 'Danilo', 'Rodrigo', 'Kauã', 'Breno', 'Vitor', 'Diego', 'Renan', 'Murilo', 'Luan', 'Yuri', 'Ruan', 'Erick', 'Kauan', 'Arthur', 'Davi', 'Heitor', 'Bernardo', 'Samuel', 'Enzo', 'João', 'Paulo', 'Marcos', 'Marcelo', 'André'],
    last: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes', 'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Soares', 'Fernandes', 'Vieira', 'Barbosa', 'Rocha', 'Dias', 'Nascimento', 'Andrade', 'Moreira', 'Nunes', 'Marques', 'Machado', 'Mendes', 'Freitas', 'Cardoso', 'Ramos', 'Gonçalves', 'Santana', 'Teixeira', 'Moura', 'Cavalcante', 'Araújo', 'Monteiro', 'Borges'],
  },
  argentina: {
    first: ['Mateo', 'Bautista', 'Santiago', 'Valentín', 'Tomás', 'Nicolás', 'Agustín', 'Facundo', 'Lucas', 'Franco', 'Lautaro', 'Julián', 'Ignacio', 'Joaquín', 'Ramiro', 'Gonzalo', 'Federico', 'Ezequiel', 'Nahuel', 'Thiago', 'Benjamín', 'Santino', 'Lorenzo', 'Felipe', 'Juan', 'Martín', 'Matías', 'Sebastián', 'Alejandro', 'Diego', 'Emiliano', 'Leandro', 'Luciano', 'Maximiliano', 'Rodrigo', 'Bruno', 'Gastón', 'Hernán', 'Iván', 'Mauro'],
    last: ['González', 'Rodríguez', 'Gómez', 'Fernández', 'López', 'Díaz', 'Martínez', 'Pérez', 'Romero', 'Sánchez', 'Álvarez', 'Torres', 'Ruiz', 'Ramírez', 'Flores', 'Benítez', 'Acosta', 'Medina', 'Herrera', 'Suárez', 'Aguirre', 'Giménez', 'Gutiérrez', 'Pereyra', 'Rojas', 'Molina', 'Castro', 'Ortiz', 'Silva', 'Núñez', 'Luna', 'Juárez', 'Cabrera', 'Ríos', 'Ferreyra', 'Godoy', 'Domínguez', 'Moreno', 'Peralta', 'Vega'],
  },
};

const globalUsedNames = new Set<string>();

export function resetGlobalNameRegistry(): void {
  globalUsedNames.clear();
}

export function claimUniquePlayerName(
  leagueId: LeagueId,
  nextRand: () => number,
  localUsed: Set<string>,
  fallbackIdx: number
): string {
  const pool = getPoolForLeague(leagueId);
  for (let tries = 0; tries < 80; tries++) {
    const f = pool.first[nextRand() % pool.first.length];
    const l = pool.last[nextRand() % pool.last.length];
    const candidate = `${f} ${l}`;
    const key = candidate.toLowerCase();
    if (!localUsed.has(key) && !globalUsedNames.has(key)) {
      localUsed.add(key);
      globalUsedNames.add(key);
      return candidate;
    }
  }
  // Guaranteed unique fallback across the entire 7,200-player world
  for (let i = 0; i < pool.first.length; i++) {
    for (let j = 0; j < pool.last.length; j++) {
      const f = pool.first[(fallbackIdx + i) % pool.first.length];
      const l = pool.last[(fallbackIdx * 7 + j) % pool.last.length];
      const candidate = `${f} ${l}`;
      const key = candidate.toLowerCase();
      if (!localUsed.has(key) && !globalUsedNames.has(key)) {
        localUsed.add(key);
        globalUsedNames.add(key);
        return candidate;
      }
    }
  }
  const fallback = `${pool.first[fallbackIdx % pool.first.length]} ${pool.last[(fallbackIdx * 3) % pool.last.length]} Jr.`;
  localUsed.add(fallback.toLowerCase());
  globalUsedNames.add(fallback.toLowerCase());
  return fallback;
}

export function getPoolForLeague(leagueId: LeagueId): NamePool {
  switch (leagueId) {
    case 'premier_league':
    case 'championship':
      return POOLS.england;
    case 'la_liga':
    case 'la_liga_2':
      return POOLS.spain;
    case 'serie_a':
    case 'serie_b':
      return POOLS.italy;
    case 'bundesliga':
    case 'bundesliga_2':
      return POOLS.germany;
    case 'ligue_1':
    case 'ligue_2':
      return POOLS.france;
    case 'primeira_liga':
    case 'liga_portugal_2':
      return POOLS.portugal;
    case 'eredivisie':
    case 'eerste_divisie':
      return POOLS.netherlands;
    case 'brasileirao':
    case 'brasileirao_b':
      return POOLS.brazil;
    case 'liga_argentina':
    case 'primera_nacional':
      return POOLS.argentina;
  }
}

export function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function fillFullSquad(
  clubId: string,
  leagueId: LeagueId,
  reputation: number,
  existingPlayers: Player[],
  targetSize = 24
): Player[] {
  const players = [...existingPlayers];
  if (players.length >= targetSize) return players;

  const usedNames = new Set(players.map((p) => p.name.toLowerCase()));
  for (const p of players) globalUsedNames.add(p.name.toLowerCase());

  const avgStarterOvr =
    players.length > 0
      ? Math.round(
          players.slice(0, Math.min(11, players.length)).reduce((s, p) => s + p.rating, 0) /
            Math.min(11, players.length)
        )
      : Math.max(66, Math.round(reputation - 2));

  const targetCounts: Record<Position, number> = {
    GK: 3,
    DEF: 8,
    MID: 7,
    FWD: 6,
  };

  const currentCounts: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const p of players) currentCounts[p.position] += 1;

  const positionsToAdd: Position[] = [];
  (['GK', 'DEF', 'MID', 'FWD'] as Position[]).forEach((pos) => {
    const deficit = Math.max(0, targetCounts[pos] - currentCounts[pos]);
    for (let i = 0; i < deficit; i++) positionsToAdd.push(pos);
  });

  // Pad any remaining slots to reach targetSize
  const fallbackCycle: Position[] = ['DEF', 'MID', 'FWD', 'MID', 'DEF'];
  let fIdx = 0;
  while (players.length + positionsToAdd.length < targetSize) {
    positionsToAdd.push(fallbackCycle[fIdx % fallbackCycle.length]);
    fIdx++;
  }

  let seed = hashSeed(`${clubId}_${leagueId}`);
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  };

  positionsToAdd.slice(0, targetSize - players.length).forEach((pos, idx) => {
    const name = claimUniquePlayerName(leagueId, nextRand, usedNames, idx);

    // Mix of squad rotation players (ages 22-30) and academy prospects (ages 18-20)
    const isYouth = idx % 3 === 2;
    const isVeteran = !isYouth && idx % 5 === 0;
    const age = isYouth
      ? 18 + (nextRand() % 3)
      : isVeteran
      ? 31 + (nextRand() % 4)
      : 22 + (nextRand() % 7);

    const ovrDrop = isYouth
      ? 6 + (nextRand() % 5)
      : pos === 'GK'
      ? 4 + (nextRand() % 5)
      : 3 + (nextRand() % 5);

    const rating = Math.max(62, Math.min(avgStarterOvr - 2, avgStarterOvr - ovrDrop));
    const valueM = Math.max(
      1,
      Number(
        (
          Math.pow(Math.max(1, rating - 60), 1.45) *
          (isYouth ? 0.28 : isVeteran ? 0.08 : 0.16)
        ).toFixed(1)
      )
    );
    // Skill-based weekly wage (£k/w) compatible with OVR & age
    let baseWage =
      rating >= 85
        ? 160 + (rating - 85) * 24
        : rating >= 80
        ? 88 + (rating - 80) * 14
        : rating >= 75
        ? 42 + (rating - 75) * 9
        : rating >= 70
        ? 18 + (rating - 70) * 4.5
        : Math.max(5, 6 + (rating - 60) * 1.2);
    if (isYouth) baseWage *= 0.82;
    else if (isVeteran) baseWage *= 0.88;
    const wageK = Math.max(5, Math.round(baseWage));

    const traits: string[] = [];
    if (pos === 'GK') traits.push(isYouth ? 'Academy GK' : 'Backup GK');
    else if (isYouth) traits.push(rating >= avgStarterOvr - 7 ? 'Wonderkid' : 'Academy Graduate');
    else if (isVeteran) traits.push('Experienced Backup');
    else traits.push('Squad Rotation');

    const newPlayer: Player = {
      id: `${clubId}_sq_${players.length + 1}`,
      name,
      position: pos,
      age,
      rating,
      morale: 68 + (nextRand() % 10),
      fitness: 95,
      form: 0,
      valueM,
      wageK,
      contractYears: isYouth ? 3 + (nextRand() % 3) : isVeteran ? 1 + (nextRand() % 2) : 1 + (nextRand() % 5),
      goals: 0,
      assists: 0,
      injuredWeeks: 0,
      suspendedWeeks: 0,
      isStarter: false,
      traits,
    };

    players.push(newPlayer);
  });

  return players;
}
