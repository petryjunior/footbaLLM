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

const EXTRA_POOLS: Record<string, NamePool> = {
  africa_fr: {
    first: ['Mamadou', 'Ibrahima', 'Youssouf', 'Ismaël', 'Amadou', 'Moussa', 'Cheikh', 'Pape', 'Sadio', 'Karim', 'Mehdi', 'Sofiane', 'Yassine', 'Hakim', 'Bilal', 'Abdou', 'Oumar', 'Lamine', 'Sékou', 'Bamba'],
    last: ['Diallo', 'Traoré', 'Kouyaté', 'Koné', 'Camara', 'Sarr', 'Ndiaye', 'Cissé', 'Diouf', 'Toure', 'Bensebaini', 'Benali', 'Ziani', 'Amrabat', 'Bounou', 'Sangaré', 'Fofana', 'Kessié', 'Ballo', 'Mendy'],
  },
  africa_en: {
    first: ['Samuel', 'Victor', 'Emmanuel', 'Daniel', 'Joseph', 'Michael', 'Isaac', 'Kwame', 'Kofi', 'Gideon', 'Taiwo', 'Kelechi', 'Chidera', 'Francis', 'Wilfred', 'Bright', 'Ebenezer', 'Dennis'],
    last: ['Okafor', 'Chukwu', 'Adeyemi', 'Bassey', 'Ndidi', 'Mensah', 'Boateng', 'Appiah', 'Asamoah', 'Osei', 'Eze', 'Aina', 'Iwobi', 'Onuachu', 'Sulemana', 'Partey', 'Kudus', 'Onyeka'],
  },
  scandinavia: {
    first: ['Mikkel', 'Kasper', 'Rasmus', 'Anders', 'Jonas', 'Emil', 'Viktor', 'Filip', 'Oskar', 'Erik', 'Sander', 'Magnus', 'Kristian', 'Henrik', 'Tobias', 'Joakim', 'Mads', 'Lukas'],
    last: ['Nielsen', 'Jensen', 'Hansen', 'Pedersen', 'Andersen', 'Lindqvist', 'Larsson', 'Berg', 'Holm', 'Svensson', 'Johansson', 'Solberg', 'Bakke', 'Eriksen', 'Dahl', 'Olsen', 'Kvist', 'Vestergaard'],
  },
  balkans: {
    first: ['Luka', 'Nikola', 'Marko', 'Ivan', 'Mateo', 'Filip', 'Stefan', 'Miloš', 'Dušan', 'Nemanja', 'Ante', 'Mario', 'Josip', 'Andrej', 'Darko', 'Milan', 'Lazar', 'Petar'],
    last: ['Kovačić', 'Petrović', 'Jovanović', 'Marković', 'Nikolić', 'Popović', 'Babić', 'Horvat', 'Kovač', 'Vuković', 'Tomić', 'Barić', 'Matić', 'Ilić', 'Savić', 'Đorđević', 'Pavlović', 'Radić'],
  },
  poland: {
    first: ['Jakub', 'Kacper', 'Piotr', 'Mateusz', 'Michał', 'Dawid', 'Kamil', 'Szymon', 'Filip', 'Tomasz', 'Bartosz', 'Paweł', 'Jan', 'Maciej'],
    last: ['Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kowalczyk', 'Kamiński', 'Lewandowski', 'Zieliński', 'Szymański', 'Woźniak', 'Dąbrowski', 'Kozłowski', 'Jankowski', 'Mazur'],
  },
  japan: {
    first: ['Takumi', 'Kaoru', 'Daichi', 'Ritsu', 'Koki', 'Junya', 'Keito', 'Ao', 'Yuki', 'Haruto', 'Ren', 'Sota', 'Kaito', 'Shuto'],
    last: ['Tanaka', 'Sato', 'Suzuki', 'Takahashi', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Sasaki', 'Yamada', 'Matsumoto'],
  },
  uk_ireland: {
    first: ['Callum', 'Liam', 'Sean', 'Connor', 'Aiden', 'Rory', 'Ewan', 'Gareth', 'Aaron', 'Rhys', 'Cian', 'Kieran', 'Ryan', 'Scott'],
    last: ['MacLeod', 'Campbell', 'Stewart', 'Robertson', 'Fraser', 'Murphy', 'Kelly', 'O\'Connor', 'Walsh', 'Byrne', 'Davies', 'Evans', 'Jones', 'Williams'],
  },
  belgium: {
    first: ['Thibaut', 'Arthur', 'Jérémy', 'Loïs', 'Charles', 'Roméo', 'Senne', 'Wout', 'Koni', 'Maxim', 'Lucas', 'Noah', 'Thomas', 'Dries'],
    last: ['De Bruyne', 'Peeters', 'Janssens', 'Maes', 'Jacobs', 'Mertens', 'Willems', 'Claes', 'Goossens', 'Wouters', 'De Smet', 'Vermeulen', 'Pauwels', 'Hermans'],
  },
  sa_spanish: {
    first: ['Matías', 'Santiago', 'Nicolás', 'Sebastián', 'Facundo', 'Lucas', 'Agustín', 'Diego', 'Carlos', 'Luis', 'Andrés', 'Juan', 'Cristian', 'Esteban', 'Miguel', 'Rodrigo'],
    last: ['Rojas', 'Vargas', 'Salazar', 'Mendoza', 'Castillo', 'Herrera', 'Paredes', 'Morales', 'Acosta', 'Benítez', 'Cabrera', 'Cardozo', 'Gómez', 'Silva', 'Pereira', 'Medina'],
  },
};

type WeightedCountry = [country: string, weight: number, poolKey: string];

const LEAGUE_NATIONALITY_MIX: Record<LeagueId, WeightedCountry[]> = {
  premier_league: [
    ['England', 44, 'england'],
    ['Scotland', 7, 'uk_ireland'],
    ['Ireland', 5, 'uk_ireland'],
    ['Wales', 4, 'uk_ireland'],
    ['France', 7, 'france'],
    ['Spain', 6, 'spain'],
    ['Portugal', 5, 'portugal'],
    ['Netherlands', 5, 'netherlands'],
    ['Brazil', 5, 'brazil'],
    ['Germany', 3, 'germany'],
    ['Belgium', 3, 'belgium'],
    ['Nigeria', 3, 'africa_en'],
    ['Denmark', 3, 'scandinavia'],
  ],
  championship: [
    ['England', 52, 'england'],
    ['Scotland', 9, 'uk_ireland'],
    ['Ireland', 9, 'uk_ireland'],
    ['Wales', 6, 'uk_ireland'],
    ['France', 5, 'france'],
    ['Netherlands', 4, 'netherlands'],
    ['Denmark', 4, 'scandinavia'],
    ['Nigeria', 4, 'africa_en'],
    ['Spain', 4, 'spain'],
    ['Portugal', 3, 'portugal'],
  ],
  la_liga: [
    ['Spain', 60, 'spain'],
    ['Argentina', 8, 'argentina'],
    ['Brazil', 6, 'brazil'],
    ['France', 6, 'france'],
    ['Uruguay', 5, 'sa_spanish'],
    ['Colombia', 4, 'sa_spanish'],
    ['Portugal', 4, 'portugal'],
    ['Morocco', 4, 'africa_fr'],
    ['Serbia', 3, 'balkans'],
  ],
  la_liga_2: [
    ['Spain', 72, 'spain'],
    ['Argentina', 6, 'argentina'],
    ['Uruguay', 4, 'sa_spanish'],
    ['Colombia', 4, 'sa_spanish'],
    ['France', 4, 'france'],
    ['Portugal', 4, 'portugal'],
    ['Morocco', 3, 'africa_fr'],
    ['Serbia', 3, 'balkans'],
  ],
  serie_a: [
    ['Italy', 52, 'italy'],
    ['Argentina', 8, 'argentina'],
    ['France', 7, 'france'],
    ['Brazil', 6, 'brazil'],
    ['Croatia', 5, 'balkans'],
    ['Serbia', 5, 'balkans'],
    ['Netherlands', 5, 'netherlands'],
    ['Poland', 4, 'poland'],
    ['Nigeria', 4, 'africa_en'],
    ['Spain', 4, 'spain'],
  ],
  serie_b: [
    ['Italy', 68, 'italy'],
    ['Argentina', 6, 'argentina'],
    ['Croatia', 5, 'balkans'],
    ['Serbia', 4, 'balkans'],
    ['France', 5, 'france'],
    ['Poland', 4, 'poland'],
    ['Brazil', 4, 'brazil'],
    ['Senegal', 4, 'africa_fr'],
  ],
  bundesliga: [
    ['Germany', 52, 'germany'],
    ['Austria', 8, 'germany'],
    ['France', 7, 'france'],
    ['Netherlands', 6, 'netherlands'],
    ['Switzerland', 5, 'germany'],
    ['Croatia', 5, 'balkans'],
    ['Denmark', 5, 'scandinavia'],
    ['Japan', 4, 'japan'],
    ['Poland', 4, 'poland'],
    ['Nigeria', 4, 'africa_en'],
  ],
  bundesliga_2: [
    ['Germany', 64, 'germany'],
    ['Austria', 7, 'germany'],
    ['Poland', 6, 'poland'],
    ['Croatia', 5, 'balkans'],
    ['Netherlands', 5, 'netherlands'],
    ['Denmark', 4, 'scandinavia'],
    ['France', 5, 'france'],
    ['Ghana', 4, 'africa_en'],
  ],
  ligue_1: [
    ['France', 48, 'france'],
    ['Senegal', 9, 'africa_fr'],
    ['Morocco', 8, 'africa_fr'],
    ['Algeria', 7, 'africa_fr'],
    ['Ivory Coast', 6, 'africa_fr'],
    ['Cameroon', 4, 'africa_fr'],
    ['Mali', 4, 'africa_fr'],
    ['Brazil', 5, 'brazil'],
    ['Belgium', 4, 'belgium'],
    ['Portugal', 5, 'portugal'],
  ],
  ligue_2: [
    ['France', 54, 'france'],
    ['Senegal', 9, 'africa_fr'],
    ['Morocco', 8, 'africa_fr'],
    ['Algeria', 8, 'africa_fr'],
    ['Ivory Coast', 6, 'africa_fr'],
    ['Mali', 5, 'africa_fr'],
    ['Cameroon', 4, 'africa_fr'],
    ['Belgium', 3, 'belgium'],
    ['Portugal', 3, 'portugal'],
  ],
  primeira_liga: [
    ['Portugal', 48, 'portugal'],
    ['Brazil', 26, 'brazil'],
    ['Spain', 6, 'spain'],
    ['Argentina', 5, 'argentina'],
    ['Colombia', 4, 'sa_spanish'],
    ['Senegal', 4, 'africa_fr'],
    ['Nigeria', 4, 'africa_en'],
    ['Japan', 3, 'japan'],
  ],
  liga_portugal_2: [
    ['Portugal', 56, 'portugal'],
    ['Brazil', 24, 'brazil'],
    ['Angola', 5, 'portugal'],
    ['Cape Verde', 5, 'portugal'],
    ['Spain', 4, 'spain'],
    ['Nigeria', 3, 'africa_en'],
    ['Colombia', 3, 'sa_spanish'],
  ],
  eredivisie: [
    ['Netherlands', 54, 'netherlands'],
    ['Belgium', 8, 'belgium'],
    ['Morocco', 7, 'africa_fr'],
    ['Germany', 6, 'germany'],
    ['Denmark', 6, 'scandinavia'],
    ['Sweden', 5, 'scandinavia'],
    ['Japan', 4, 'japan'],
    ['Brazil', 5, 'brazil'],
    ['France', 5, 'france'],
  ],
  eerste_divisie: [
    ['Netherlands', 64, 'netherlands'],
    ['Belgium', 8, 'belgium'],
    ['Morocco', 8, 'africa_fr'],
    ['Germany', 6, 'germany'],
    ['France', 5, 'france'],
    ['Denmark', 5, 'scandinavia'],
    ['Nigeria', 4, 'africa_en'],
  ],
  brasileirao: [
    ['Brazil', 82, 'brazil'],
    ['Argentina', 6, 'argentina'],
    ['Uruguay', 4, 'sa_spanish'],
    ['Colombia', 4, 'sa_spanish'],
    ['Paraguay', 2, 'sa_spanish'],
    ['Ecuador', 2, 'sa_spanish'],
  ],
  brasileirao_b: [
    ['Brazil', 90, 'brazil'],
    ['Argentina', 4, 'argentina'],
    ['Uruguay', 2, 'sa_spanish'],
    ['Paraguay', 2, 'sa_spanish'],
    ['Colombia', 2, 'sa_spanish'],
  ],
  liga_argentina: [
    ['Argentina', 84, 'argentina'],
    ['Uruguay', 5, 'sa_spanish'],
    ['Paraguay', 4, 'sa_spanish'],
    ['Colombia', 4, 'sa_spanish'],
    ['Chile', 3, 'sa_spanish'],
  ],
  primera_nacional: [
    ['Argentina', 90, 'argentina'],
    ['Uruguay', 4, 'sa_spanish'],
    ['Paraguay', 3, 'sa_spanish'],
    ['Colombia', 3, 'sa_spanish'],
  ],
};

function getPoolByKey(poolKey: string): NamePool {
  return POOLS[poolKey] ?? EXTRA_POOLS[poolKey] ?? POOLS.england;
}

export function pickNationalityForLeague(
  leagueId: LeagueId,
  nextRand: () => number
): { nationality: string; pool: NamePool } {
  const mix = LEAGUE_NATIONALITY_MIX[leagueId] ?? LEAGUE_NATIONALITY_MIX.premier_league;
  const total = mix.reduce((s, item) => s + item[1], 0);
  let r = nextRand() % total;
  for (const [country, weight, poolKey] of mix) {
    if (r < weight) {
      return { nationality: country, pool: getPoolByKey(poolKey) };
    }
    r -= weight;
  }
  return { nationality: mix[0][0], pool: getPoolByKey(mix[0][2]) };
}

const globalUsedNames = new Set<string>();

export function resetGlobalNameRegistry(): void {
  globalUsedNames.clear();
}

export function claimUniquePlayerWithNationality(
  leagueId: LeagueId,
  nextRand: () => number,
  localUsed: Set<string>,
  fallbackIdx: number
): { name: string; nationality: string } {
  const { nationality, pool } = pickNationalityForLeague(leagueId, nextRand);
  for (let tries = 0; tries < 80; tries++) {
    const f = pool.first[nextRand() % pool.first.length];
    const l = pool.last[nextRand() % pool.last.length];
    const candidate = `${f} ${l}`;
    const key = candidate.toLowerCase();
    if (!localUsed.has(key) && !globalUsedNames.has(key)) {
      localUsed.add(key);
      globalUsedNames.add(key);
      return { name: candidate, nationality };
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
        return { name: candidate, nationality };
      }
    }
  }
  const fallback = `${pool.first[fallbackIdx % pool.first.length]} ${pool.last[(fallbackIdx * 3) % pool.last.length]} Jr.`;
  localUsed.add(fallback.toLowerCase());
  globalUsedNames.add(fallback.toLowerCase());
  return { name: fallback, nationality };
}

export function claimUniquePlayerName(
  leagueId: LeagueId,
  nextRand: () => number,
  localUsed: Set<string>,
  fallbackIdx: number
): string {
  return claimUniquePlayerWithNationality(leagueId, nextRand, localUsed, fallbackIdx).name;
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
    const { name, nationality } = claimUniquePlayerWithNationality(leagueId, nextRand, usedNames, idx);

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
      nationality,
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
