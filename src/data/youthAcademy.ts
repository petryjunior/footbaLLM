import { Club, LeagueId, LeagueInfo, Position, YouthProspect } from '../types/game';
import { fairWeeklyWageK } from './freeAgents';

const YOUTH_FIRST: Record<string, string[]> = {
  England: ['Oliver', 'Jack', 'Harry', 'George', 'Noah', 'Charlie', 'Alfie', 'Freddie', 'Theo', 'Leo', 'Ethan', 'Jude', 'Kobbie', 'Rico', 'Harvey'],
  Scotland: ['Callum', 'Rory', 'Ewan', 'Fraser', 'Liam', 'Kieran', 'Lewis', 'Aiden', 'Cameron', 'Scott'],
  Ireland: ['Cian', 'Sean', 'Oisín', 'Conor', 'Darragh', 'Finn', 'Liam', 'Evan', 'Callum', 'Troy'],
  Wales: ['Brennan', 'Neco', 'Rhys', 'Owen', 'Dylan', 'Gareth', 'Morgan', 'Ben', 'Charlie', 'Rubin'],
  Spain: ['Pablo', 'Marc', 'Pau', 'Iker', 'Alejandro', 'Hugo', 'Martín', 'Mateo', 'Álvaro', 'Diego', 'Raúl', 'Unai', 'Yeremy', 'Lamine', 'Héctor'],
  Italy: ['Francesco', 'Lorenzo', 'Matteo', 'Alessandro', 'Federico', 'Simone', 'Niccolò', 'Tommaso', 'Andrea', 'Davide', 'Riccardo', 'Gabriele', 'Pietro'],
  Germany: ['Florian', 'Paul', 'Lukas', 'Jonas', 'Maximilian', 'Felix', 'Leon', 'Tim', 'Finn', 'Noah', 'Tom', 'Lennart', 'Bjarne', 'Emre', 'Can'],
  Austria: ['Lukas', 'Moritz', 'Fabian', 'Tobias', 'David', 'Philipp', 'Jakob', 'Niklas', 'Sebastian', 'Paul'],
  Turkey: ['Arda', 'Kenan', 'Emre', 'Kerem', 'Yusuf', 'Mert', 'Kaan', 'Barış', 'Semih', 'Can'],
  France: ['Warren', 'Leny', 'Mathys', 'Désiré', 'Enzo', 'Lucas', 'Nathan', 'Théo', 'Jules', 'Raphaël', 'Sacha', 'Nolan', 'Rayane', 'Hugo', 'Clément'],
  Belgium: ['Arthur', 'Mika', 'Malick', 'Noah', 'Lucas', 'Thomas', 'Maxim', 'Jérémy', 'Senne', 'Koni'],
  Portugal: ['João', 'Rodrigo', 'Martim', 'Afonso', 'Diogo', 'Gonçalo', 'Tiago', 'Francisco', 'Duarte', 'Tomás', 'Vasco', 'Rafael', 'Simão'],
  Netherlands: ['Jorrel', 'Kees', 'Daan', 'Sem', 'Lucas', 'Milan', 'Bram', 'Jesse', 'Thijs', 'Stijn', 'Sven', 'Gijs', 'Ruben', 'Tijn'],
  Brazil: ['Estêvão', 'Kauã', 'Vitor', 'Gabriel', 'Matheus', 'Lucas', 'Pedro', 'João Pedro', 'Breno', 'Caio', 'Rayan', 'Lorran', 'Thalys', 'Luighi', 'Rafael'],
  Argentina: ['Franco', 'Claudio', 'Valentín', 'Thiago', 'Agustín', 'Santino', 'Mateo', 'Lautaro', 'Bautista', 'Benjamín', 'Ian', 'Tomás', 'Luciano'],
  Uruguay: ['Facundo', 'Santiago', 'Nicolás', 'Matías', 'Sebastián', 'Joaquín', 'Rodrigo', 'Lucas', 'Agustín', 'Bruno'],
  Colombia: ['Yáser', 'Jhon', 'Carlos', 'Andrés', 'Daniel', 'Luis', 'Miguel', 'Juan', 'Camilo', 'Mateo'],
  Paraguay: ['Julio', 'Diego', 'Matías', 'Gustavo', 'Ramón', 'Enso', 'Lucas', 'Alex', 'Gabriel', 'Hugo'],
  Chile: ['Darío', 'Lucas', 'Vicente', 'Benjamín', 'Felipe', 'César', 'Ignacio', 'Matías', 'Diego', 'Tomás'],
  Senegal: ['Lamine', 'Pape', 'Mamadou', 'Ibrahima', 'Cheikh', 'Oumar', 'Bamba', 'Ismaïla', 'Amadou', 'Moussa'],
  Morocco: ['Bilal', 'Eliesse', 'Yassine', 'Ilias', 'Sofiane', 'Ayoub', 'Zakaria', 'Anass', 'Hakim', 'Mehdi'],
  Algeria: ['Amine', 'Rayan', 'Farid', 'Yanis', 'Ilan', 'Hicham', 'Nabil', 'Sami', 'Karim', 'Adel'],
  'Ivory Coast': ['Oumar', 'Sékou', 'Amad', 'Simon', 'Wilfried', 'Karim', 'Youssouf', 'Guéla', 'Ibrahim', 'Konan'],
  Mali: ['Kamory', 'Lassine', 'Amadou', 'Sékou', 'Moussa', 'Cheick', 'Youssouf', 'Ibrahima', 'Ballo', 'Mahamadou'],
  Cameroon: ['Carlos', 'Bryan', 'Samuel', 'André', 'Christian', 'Franck', 'Eric', 'Junior', 'Kevin', 'Jean'],
  Nigeria: ['Samuel', 'Victor', 'Emmanuel', 'Chidera', 'Taiwo', 'Kelechi', 'Isaac', 'Daniel', 'Michael', 'Bright'],
  Ghana: ['Kwame', 'Kofi', 'Gideon', 'Kamaldeen', 'Ernest', 'Mohammed', 'Abdul', 'Francis', 'Isaac', 'Joseph'],
  Angola: ['Zito', 'Mário', 'Pedro', 'João', 'Bruno', 'Afonso', 'Kialonda', 'Mateus', 'André', 'Tiago'],
  'Cape Verde': ['Logan', 'Wagner', 'Jovane', 'Ryan', 'Diogo', 'Tiago', 'Kevin', 'Bruno', 'Hélio', 'Rui'],
  Suriname: ['Jayden', 'Denzel', 'Ryan', 'Givairo', 'Quinten', 'Crysencio', 'Tyrone', 'Shaquille', 'Jair', 'Damil'],
  Albania: ['Medon', 'Ardian', 'Ylber', 'Armando', 'Kristjan', 'Marash', 'Ernest', 'Mario', 'Enis', 'Altin'],
  Croatia: ['Luka', 'Mateo', 'Ante', 'Josip', 'Ivan', 'Marko', 'Lovro', 'Martin', 'Petar', 'Bruno'],
  Poland: ['Kacper', 'Jakub', 'Szymon', 'Michał', 'Dawid', 'Kamil', 'Filip', 'Mateusz', 'Piotr', 'Jan'],
};

const YOUTH_LAST: Record<string, string[]> = {
  England: ['Taylor', 'Davies', 'Evans', 'Roberts', 'Walker', 'Wright', 'Green', 'Hall', 'Wood', 'Clarke', 'Hughes', 'Edwards', 'Ward', 'Palmer', 'Brooks'],
  Scotland: ['MacLeod', 'Campbell', 'Stewart', 'Robertson', 'Fraser', 'Ferguson', 'Murray', 'McGinn', 'Reid', 'Henderson'],
  Ireland: ['Murphy', 'Kelly', "O'Connor", 'Walsh', 'Byrne', 'Collins', 'Doyle', 'Brennan', 'Gallagher', 'Ryan'],
  Wales: ['Davies', 'Evans', 'Jones', 'Williams', 'Roberts', 'Thomas', 'Morgan', 'Lewis', 'Edwards', 'James'],
  Spain: ['García', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Alonso', 'Navarro', 'Torres'],
  Italy: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'Mancini'],
  Germany: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'Koch', 'Bauer', 'Richter', 'Klein'],
  Austria: ['Gruber', 'Huber', 'Bauer', 'Wagner', 'Pichler', 'Steiner', 'Moser', 'Mayer', 'Hofer', 'Leitner'],
  Turkey: ['Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Koç'],
  France: ['Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent', 'Simon', 'Michel', 'Lefèvre', 'Roux'],
  Belgium: ['Peeters', 'Janssens', 'Maes', 'Jacobs', 'Mertens', 'Willems', 'Claes', 'Goossens', 'Vermeulen', 'De Smet'],
  Portugal: ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Sousa', 'Fernandes', 'Gonçalves', 'Mora', 'Mendes'],
  Netherlands: ['de Jong', 'Jansen', 'de Vries', 'van den Berg', 'van Dijk', 'Bakker', 'Visser', 'Smit', 'Meijer', 'de Boer', 'Mulder', 'de Groot', 'Bos'],
  Brazil: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Lima', 'Araújo', 'Fernandes', 'Carvalho', 'Rocha'],
  Argentina: ['González', 'Rodríguez', 'Gómez', 'Fernández', 'López', 'Díaz', 'Martínez', 'Pérez', 'Romero', 'Sánchez', 'Álvarez', 'Torres', 'Ruiz', 'Medina'],
  Uruguay: ['Rodríguez', 'González', 'Martínez', 'Fernández', 'Pérez', 'García', 'Silva', 'López', 'Pereira', 'Sosa'],
  Colombia: ['Rodríguez', 'Gómez', 'González', 'Martínez', 'García', 'López', 'Hernández', 'Sánchez', 'Ramírez', 'Vargas'],
  Paraguay: ['González', 'Benítez', 'Martínez', 'López', 'Giménez', 'Vera', 'Duarte', 'Ramírez', 'Villalba', 'Rojas'],
  Chile: ['González', 'Muñoz', 'Rojas', 'Díaz', 'Pérez', 'Soto', 'Contreras', 'Silva', 'Martínez', 'Sepúlveda'],
  Senegal: ['Diallo', 'Ndiaye', 'Sarr', 'Diouf', 'Cissé', 'Camara', 'Gueye', 'Diop', 'Faye', 'Ba'],
  Morocco: ['Benali', 'El Khannouss', 'Amrabat', 'Ziani', 'Hakimi', 'Bennani', 'Tazi', 'Chakir', 'Idrissi', 'Berrada'],
  Algeria: ['Bensebaini', 'Mahrez', 'Gouiri', 'Bennacer', 'Belkebla', 'Ziani', 'Brahimi', 'Slimani', 'Feghouli', 'Mandi'],
  'Ivory Coast': ['Traoré', 'Koné', 'Kessié', 'Diallo', 'Sangaré', 'Fofana', 'Bamba', 'Diomandé', 'Adingra', 'Doué'],
  Mali: ['Traoré', 'Diarra', 'Kouyaté', 'Doumbia', 'Camara', 'Sissoko', 'Haidara', 'Keita', 'Sacko', 'Coulibaly'],
  Cameroon: ['Nkoulou', 'Mbeumo', 'Onana', 'Baleba', 'Aboubakar', 'Choupo', 'Anguissa', 'Njié', 'Tchatchoua', 'Eto\'o'],
  Nigeria: ['Okafor', 'Chukwu', 'Adeyemi', 'Bassey', 'Ndidi', 'Eze', 'Aina', 'Iwobi', 'Onyeka', 'Lookman'],
  Ghana: ['Mensah', 'Boateng', 'Appiah', 'Asamoah', 'Osei', 'Partey', 'Kudus', 'Sulemana', 'Ayew', 'Lamptey'],
  Angola: ['Silva', 'Ferreira', 'Costa', 'Mendes', 'Gaspar', 'Luvumbo', 'Bastos', 'Gomes', 'Santos', 'Tavares'],
  'Cape Verde': ['Tavares', 'Mendes', 'Lopes', 'Rodrigues', 'Semedo', 'Monteiro', 'Cabral', 'Borges', 'Pina', 'Costa'],
  Suriname: ['Kluivert', 'Seedorf', 'Wijnaldum', 'van Dijk', 'Blind', 'Rijkaard', 'Hasselbaink', 'Vorm', 'Summerville', 'Gravenberch'],
  Albania: ['Broja', 'Asllani', 'Kumbulla', 'Ismajli', 'Ramadani', 'Berisha', 'Hysaj', 'Bajrami', 'Gjasula', 'Muçi'],
  Croatia: ['Kovačić', 'Modrić', 'Babić', 'Horvat', 'Kovač', 'Vuković', 'Tomić', 'Barić', 'Jurić', 'Perić'],
  Poland: ['Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kowalczyk', 'Kamiński', 'Zieliński', 'Szymański', 'Mazur', 'Kozłowski'],
};

/**
 * Realistic Youth Academy nationality pipelines per league (high domestic share reflecting FIFA
 * minor-transfer rules + authentic local diaspora / neighboring pipelines).
 */
export const YOUTH_ACADEMY_MIX: Record<LeagueId, [country: string, weight: number][]> = {
  premier_league: [['England', 76], ['Scotland', 6], ['Ireland', 6], ['Wales', 4], ['Nigeria', 3], ['France', 3], ['Ghana', 2]],
  championship: [['England', 80], ['Ireland', 7], ['Scotland', 6], ['Wales', 5], ['Nigeria', 2]],
  la_liga: [['Spain', 84], ['Morocco', 5], ['Argentina', 4], ['Uruguay', 3], ['Colombia', 2], ['France', 2]],
  la_liga_2: [['Spain', 88], ['Morocco', 4], ['Argentina', 3], ['Uruguay', 3], ['Colombia', 2]],
  serie_a: [['Italy', 82], ['Albania', 5], ['Argentina', 4], ['Brazil', 3], ['Senegal', 3], ['Croatia', 3]],
  serie_b: [['Italy', 88], ['Albania', 4], ['Argentina', 3], ['Croatia', 3], ['Senegal', 2]],
  bundesliga: [['Germany', 78], ['Turkey', 8], ['Austria', 5], ['Poland', 3], ['Croatia', 3], ['France', 3]],
  bundesliga_2: [['Germany', 84], ['Turkey', 6], ['Austria', 4], ['Poland', 3], ['Croatia', 3]],
  ligue_1: [['France', 74], ['Senegal', 6], ['Morocco', 6], ['Algeria', 5], ['Ivory Coast', 4], ['Mali', 3], ['Cameroon', 2]],
  ligue_2: [['France', 78], ['Senegal', 5], ['Morocco', 5], ['Algeria', 5], ['Ivory Coast', 3], ['Mali', 2], ['Cameroon', 2]],
  primeira_liga: [['Portugal', 76], ['Brazil', 10], ['Angola', 7], ['Cape Verde', 7]],
  liga_portugal_2: [['Portugal', 80], ['Brazil', 8], ['Angola', 6], ['Cape Verde', 6]],
  eredivisie: [['Netherlands', 76], ['Morocco', 9], ['Suriname', 7], ['Belgium', 5], ['Germany', 3]],
  eerste_divisie: [['Netherlands', 80], ['Morocco', 8], ['Suriname', 6], ['Belgium', 4], ['Germany', 2]],
  brasileirao: [['Brazil', 94], ['Argentina', 2], ['Uruguay', 2], ['Paraguay', 1], ['Colombia', 1]],
  brasileirao_b: [['Brazil', 96], ['Paraguay', 2], ['Uruguay', 1], ['Argentina', 1]],
  liga_argentina: [['Argentina', 94], ['Uruguay', 2], ['Paraguay', 2], ['Colombia', 1], ['Chile', 1]],
  primera_nacional: [['Argentina', 96], ['Paraguay', 2], ['Uruguay', 2]],
};

function pickYouthNationality(leagueId: LeagueId, fallbackCountry: string): string {
  const mix = YOUTH_ACADEMY_MIX[leagueId];
  if (!mix) return fallbackCountry;
  const total = mix.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [country, weight] of mix) {
    if (r < weight) return country;
    r -= weight;
  }
  return mix[0][0];
}

const YOUTH_TRAITS = [
  'Wonderkid',
  'Fearless Dribbler',
  'Dead-Ball Specialist',
  'High Workrate',
  'Composed Finisher',
  'Ball-Playing Defender',
  'Box-to-Box Engine',
  'Quick Reflexes',
  'Visionary Passer',
  'Local Fan Favorite',
];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Generates a realistic youth academy intake (5-7 prospects, ages 16-19) scaled by club
 * reputation, league tier, academyLevel ('minimal' | 'standard' | 'elite'), and Youth Coach rating.
 */
export function generateYouthProspects(
  club: Club,
  league: LeagueInfo | undefined,
  count?: number,
  youthCoachRating?: number
): YouthProspect[] {
  const n = count ?? 5 + Math.floor(Math.random() * 3); // 5 to 7 prospects
  const country = league?.country ?? 'England';
  const tier = league?.tier ?? 1;
  const acad = club.academyLevel ?? 'standard';

  const coachBonus =
    youthCoachRating !== undefined
      ? youthCoachRating >= 88
        ? 3
        : youthCoachRating >= 82
        ? 2
        : youthCoachRating >= 75
        ? 1
        : 0
      : 0;
  const ovrMod = (acad === 'elite' ? 3 : acad === 'minimal' ? -3 : 0) + Math.ceil(coachBonus / 2);
  const potMod = (acad === 'elite' ? 6 : acad === 'minimal' ? -5 : 0) + coachBonus;

  const positions: Position[] = ['GK', 'DEF', 'DEF', 'MID', 'MID', 'FWD', 'FWD'];
  const list: YouthProspect[] = [];
  const usedNames = new Set<string>([
    ...club.players.map((p) => p.name.toLowerCase()),
    ...(club.youthProspects ?? []).map((p) => p.name.toLowerCase()),
  ]);

  for (let i = 0; i < n; i++) {
    const pos = positions[i % positions.length];
    const nat = pickYouthNationality(club.leagueId, country);
    const firstPool = YOUTH_FIRST[nat] ?? YOUTH_FIRST.England;
    const lastPool = YOUTH_LAST[nat] ?? YOUTH_LAST.England;

    let name = `${firstPool[Math.floor(Math.random() * firstPool.length)]} ${lastPool[Math.floor(Math.random() * lastPool.length)]}`;
    for (let tries = 0; tries < 12; tries++) {
      const cand = `${firstPool[Math.floor(Math.random() * firstPool.length)]} ${lastPool[Math.floor(Math.random() * lastPool.length)]}`;
      if (!usedNames.has(cand.toLowerCase())) {
        name = cand;
        break;
      }
    }
    usedNames.add(name.toLowerCase());

    const age = 16 + Math.floor(Math.random() * 4); // 16-19
    const baseOvr =
      (tier === 1 ? 61 : 56) +
      Math.round((club.reputation - 65) * 0.35) +
      (age - 16) * 2 +
      ovrMod +
      Math.floor(Math.random() * 7) -
      3;
    const rating = clamp(baseOvr, 52, 76);

    // Occasional breakout wonderkid gem!
    const isGem = Math.random() < (acad === 'elite' ? 0.32 : acad === 'minimal' ? 0.08 : 0.18);
    const potBase =
      rating + 8 + Math.floor(Math.random() * 10) + potMod + (isGem ? 6 : 0);
    const potential = clamp(potBase, rating + 4, acad === 'elite' ? 94 : 90);

    const traits: string[] = [];
    if (potential >= 84) traits.push('Wonderkid');
    const t2 = YOUTH_TRAITS[1 + Math.floor(Math.random() * (YOUTH_TRAITS.length - 1))];
    traits.push(t2);

    const wageDemandK = Math.max(3, Math.round(fairWeeklyWageK(rating, age) * 0.72));

    list.push({
      id: `yp_${club.id}_${Date.now()}_${i}_${Math.floor(Math.random() * 10000)}`,
      name,
      position: pos,
      age,
      rating,
      potential,
      nationality: nat,
      traits,
      wageDemandK,
    });
  }

  return list.sort((a, b) => b.potential - a.potential || b.rating - a.rating);
}
