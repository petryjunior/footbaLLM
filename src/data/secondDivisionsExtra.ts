import { LeagueId } from '../types/game';

export type MiniClub = [
  id: string,
  leagueId: LeagueId,
  name: string,
  shortName: string,
  primaryColor: string,
  secondaryColor: string,
  stadium: string,
  manager: string,
  budgetM: number,
  reputation: number,
  baseOvr: number
];

export const EXTRA_TIER_2_CLUBS: MiniClub[] = [
  // ENGLAND — EFL Championship (+12 -> 20 clubs)
  ['watford', 'championship', 'Watford FC', 'WAT', '#FBEE23', '#ED2127', 'Vicarage Road', 'Tom Cleverley', 15, 72, 71],
  ['blackburn', 'championship', 'Blackburn Rovers', 'BLA', '#009EE0', '#FFFFFF', 'Ewood Park', 'Valérien Ismaël', 14, 71, 71],
  ['bristolcity', 'championship', 'Bristol City', 'BRC', '#E21A23', '#FFFFFF', 'Ashton Gate', 'Liam Manning', 13, 71, 71],
  ['millwall', 'championship', 'Millwall FC', 'MIL', '#001D5E', '#FFFFFF', 'The Den', 'Alex Neil', 12, 70, 70],
  ['preston', 'championship', 'Preston North End', 'PNE', '#FFFFFF', '#0038A8', 'Deepdale', 'Paul Heckingbottom', 12, 70, 70],
  ['qpr', 'championship', 'Queens Park Rangers', 'QPR', '#1D5BA4', '#FFFFFF', 'Loftus Road', 'Martí Cifuentes', 13, 71, 70],
  ['sheffwed', 'championship', 'Sheffield Wednesday', 'SHW', '#0055A4', '#FFFFFF', 'Hillsborough', 'Danny Röhl', 13, 71, 71],
  ['stoke', 'championship', 'Stoke City', 'STK', '#E03A3E', '#FFFFFF', 'bet365 Stadium', 'Mark Robins', 15, 71, 71],
  ['swansea', 'championship', 'Swansea City', 'SWA', '#FFFFFF', '#000000', 'Swansea.com Stadium', 'Alan Sheehan', 12, 71, 70],
  ['hull', 'championship', 'Hull City', 'HUL', '#F5A12D', '#000000', 'MKM Stadium', 'Rubén Sellés', 14, 71, 71],
  ['cardiff', 'championship', 'Cardiff City', 'CAR', '#0070B5', '#FFFFFF', 'Cardiff City Stadium', 'Omer Riza', 12, 70, 70],
  ['luton', 'championship', 'Luton Town', 'LUT', '#F78F1E', '#002D62', 'Kenilworth Road', 'Matt Bloomfield', 16, 72, 71],

  // SPAIN — La Liga 2 (+12 -> 20 clubs)
  ['cadiz', 'la_liga_2', 'Cádiz CF', 'CAD', '#FFDD00', '#0038A8', 'Nuevo Mirandilla', 'Gaizka Garitano', 12, 71, 71],
  ['huesca', 'la_liga_2', 'SD Huesca', 'HUE', '#0038A8', '#C8102E', 'El Alcoraz', 'Antonio Hidalgo', 9, 70, 70],
  ['mirandes', 'la_liga_2', 'CD Mirandés', 'MIR', '#E30613', '#000000', 'Anduva', 'Alessio Lisci', 8, 69, 70],
  ['burgos', 'la_liga_2', 'Burgos CF', 'BUR', '#FFFFFF', '#000000', 'El Plantío', 'Luis Miguel Ramis', 8, 69, 69],
  ['eibar', 'la_liga_2', 'SD Eibar', 'EIB', '#0038A8', '#C8102E', 'Ipurua', 'Beñat San José', 11, 71, 70],
  ['cordoba', 'la_liga_2', 'Córdoba CF', 'COR', '#008057', '#FFFFFF', 'El Arcángel', 'Iván Ania', 9, 69, 69],
  ['malaga', 'la_liga_2', 'Málaga CF', 'MAL', '#009EE0', '#FFFFFF', 'La Rosaleda', 'Sergio Pellicer', 10, 71, 70],
  ['deportivo', 'la_liga_2', 'Deportivo La Coruña', 'DEP', '#0055A4', '#FFFFFF', 'Riazor', 'Óscar Gilsanz', 12, 72, 70],
  ['castellon', 'la_liga_2', 'CD Castellón', 'CAS', '#000000', '#FFFFFF', 'Castalia', 'Johan Plat', 9, 69, 69],
  ['albacete', 'la_liga_2', 'Albacete Balompié', 'ALB', '#FFFFFF', '#E30613', 'Carlos Belmonte', 'Alberto González', 8, 69, 69],
  ['tenerife', 'la_liga_2', 'CD Tenerife', 'TEN', '#0055A4', '#FFFFFF', 'Heliodoro Rodríguez', 'Álvaro Cervera', 10, 70, 69],
  ['eldense', 'la_liga_2', 'CD Eldense', 'ELD', '#0038A8', '#C8102E', 'Nuevo Pepico Amat', 'José Luis Oltra', 7, 68, 68],

  // ITALY — Serie B (+12 -> 20 clubs)
  ['catanzaro', 'serie_b', 'US Catanzaro', 'CAT', '#FFDD00', '#E30613', 'Nicola Ceravolo', 'Fabio Caserta', 9, 70, 70],
  ['cesena', 'serie_b', 'Cesena FC', 'CES', '#FFFFFF', '#000000', 'Dino Manuzzi', 'Michele Mignani', 9, 70, 70],
  ['juvestabia', 'serie_b', 'SS Juve Stabia', 'JVS', '#FFDD00', '#0038A8', 'Romeo Menti', 'Guido Pagliuca', 8, 69, 69],
  ['modena', 'serie_b', 'Modena FC', 'MOD', '#FFDD00', '#0038A8', 'Alberto Braglia', 'Paolo Mandelli', 9, 70, 70],
  ['reggiana', 'serie_b', 'AC Reggiana', 'REG', '#8A1538', '#FFFFFF', 'Mapei Stadium', 'William Viali', 8, 69, 69],
  ['sudtirol', 'serie_b', 'FC Südtirol', 'SUD', '#FFFFFF', '#E30613', 'Druso', 'Fabrizio Castori', 8, 69, 69],
  ['mantova', 'serie_b', 'Mantova 1911', 'MAN', '#FFFFFF', '#E30613', 'Danilo Martelli', 'Davide Possanzini', 8, 69, 69],
  ['carrarese', 'serie_b', 'Carrarese Calcio', 'CRR', '#FFDD00', '#0055A4', 'Dei Marmi', 'Antonio Calabro', 7, 68, 68],
  ['salernitana', 'serie_b', 'US Salernitana', 'SAL', '#8A1538', '#FFFFFF', 'Arechi', 'Roberto Breda', 12, 71, 70],
  ['frosinone', 'serie_b', 'Frosinone Calcio', 'FRO', '#FFDD00', '#0055A4', 'Benito Stirpe', 'Paolo Bianco', 11, 70, 70],
  ['cittadella', 'serie_b', 'AS Cittadella', 'CIT', '#8A1538', '#FFFFFF', 'Pier Cesare Tombolato', 'Alessandro Dal Canto', 7, 69, 69],
  ['cosenza', 'serie_b', 'Cosenza Calcio', 'COS', '#0038A8', '#E30613', 'San Vito-Gigi Marulla', 'Massimiliano Alvini', 7, 68, 68],

  // GERMANY — 2. Bundesliga (+10 -> 18 clubs)
  ['paderborn', 'bundesliga_2', 'SC Paderborn 07', 'SCP', '#0055A4', '#000000', 'Home Deluxe Arena', 'Lukas Kwasniok', 10, 71, 71],
  ['karlsruhe', 'bundesliga_2', 'Karlsruher SC', 'KSC', '#0055A4', '#FFFFFF', 'BBBank Wildpark', 'Christian Eichner', 10, 71, 70],
  ['magdeburg', 'bundesliga_2', '1. FC Magdeburg', 'FCM', '#0055A4', '#FFFFFF', 'Avnet Arena', 'Christian Titz', 10, 71, 71],
  ['elversberg', 'bundesliga_2', 'SV Elversberg', 'SVE', '#FFFFFF', '#000000', 'Ursapharm-Arena', 'Horst Steffen', 9, 70, 70],
  ['furth', 'bundesliga_2', 'SpVgg Greuther Fürth', 'SGF', '#008057', '#FFFFFF', 'Sportpark Ronhof', 'Jan Siewert', 9, 70, 70],
  ['darmstadt', 'bundesliga_2', 'SV Darmstadt 98', 'D98', '#0055A4', '#FFFFFF', 'Böllenfalltor', 'Florian Kohfeldt', 11, 71, 70],
  ['munster', 'bundesliga_2', 'SC Preußen Münster', 'PRM', '#008057', '#000000', 'Preußenstadion', 'Sascha Hildmann', 8, 69, 69],
  ['ulm', 'bundesliga_2', 'SSV Ulm 1846', 'ULM', '#FFFFFF', '#000000', 'Donaustadion', 'Thomas Wörle', 7, 68, 68],
  ['regensburg', 'bundesliga_2', 'SSV Jahn Regensburg', 'SSV', '#E30613', '#FFFFFF', 'Jahnstadion', 'Andreas Patz', 7, 68, 68],
  ['braunschweig', 'bundesliga_2', 'Eintracht Braunschweig', 'EBS', '#FFDD00', '#0038A8', 'Eintracht-Stadion', 'Daniel Scherning', 8, 69, 69],

  // FRANCE — Ligue 2 (+12 -> 18 clubs)
  ['annecy', 'ligue_2', 'FC Annecy', 'FCA', '#E30613', '#FFFFFF', 'Parc des Sports', 'Laurent Guyot', 7, 69, 69],
  ['laval', 'ligue_2', 'Stade Lavallois', 'LAV', '#F37021', '#000000', 'Francis Le Basser', 'Olivier Frapolli', 7, 69, 69],
  ['bastia', 'ligue_2', 'SC Bastia', 'SCB', '#0055A4', '#FFFFFF', 'Armand-Cesari', 'Benoît Tavenot', 8, 70, 69],
  ['pau', 'ligue_2', 'Pau FC', 'PAU', '#FFDD00', '#0038A8', 'Nouste Camp', 'Nicolas Usaï', 7, 69, 69],
  ['grenoble', 'ligue_2', 'Grenoble Foot 38', 'GF3', '#0055A4', '#FFFFFF', 'Stade des Alpes', 'Franck Rizzetto', 8, 69, 69],
  ['amiens', 'ligue_2', 'Amiens SC', 'ASC', '#FFFFFF', '#000000', 'Stade de la Licorne', 'Omar Daf', 8, 70, 69],
  ['troyes', 'ligue_2', 'ESTAC Troyes', 'EST', '#0055A4', '#FFFFFF', 'Stade de l\'Aube', 'Stéphane Dumont', 11, 70, 70],
  ['clermont', 'ligue_2', 'Clermont Foot 63', 'CF6', '#C8102E', '#002855', 'Gabriel-Montpied', 'Laurent Batlles', 9, 70, 69],
  ['redstar', 'ligue_2', 'Red Star FC', 'RED', '#008057', '#FFFFFF', 'Stade Bauer', 'Grégory Poirier', 7, 69, 69],
  ['ajaccio', 'ligue_2', 'AC Ajaccio', 'ACA', '#E30613', '#FFFFFF', 'Michel-Moretti', 'Thierry Debès', 8, 69, 69],
  ['rodez', 'ligue_2', 'Rodez AF', 'RAF', '#E30613', '#FFDD00', 'Paul-Lignon', 'Didier Santini', 7, 69, 69],
  ['martigues', 'ligue_2', 'FC Martigues', 'FCM', '#FFDD00', '#E30613', 'Francis-Turcan', 'Hakim Malek', 6, 67, 68],

  // PORTUGAL — Liga Portugal 2 (+6 -> 12 clubs)
  ['penafiel', 'liga_portugal_2', 'FC Penafiel', 'PEN', '#E30613', '#000000', '25 de Abril', 'Hélder Cristóvão', 5, 68, 68],
  ['alverca', 'liga_portugal_2', 'FC Alverca', 'ALV', '#0038A8', '#E30613', 'Complexo de Alverca', 'Vasco Botelho da Costa', 6, 68, 68],
  ['torreense', 'liga_portugal_2', 'SCU Torreense', 'TOR', '#0038A8', '#E30613', 'Manuel Marques', 'Tiago Fernandes', 5, 68, 68],
  ['leixoes', 'liga_portugal_2', 'Leixões SC', 'LEI', '#E30613', '#FFFFFF', 'Estádio do Mar', 'José Mota', 5, 68, 68],
  ['feirense', 'liga_portugal_2', 'CD Feirense', 'FEI', '#0055A4', '#FFFFFF', 'Marcolino de Castro', 'Vítor Martins', 5, 68, 68],
  ['leiria', 'liga_portugal_2', 'União de Leiria', 'UDL', '#FFFFFF', '#000000', 'Dr. Magalhães Pessoa', 'Silas', 6, 68, 68],

  // NETHERLANDS — Eerste Divisie (+6 -> 12 clubs)
  ['dordrecht', 'eerste_divisie', 'FC Dordrecht', 'DOR', '#008057', '#FFFFFF', 'M-Scores Stadion', 'Melvin Boel', 5, 68, 68],
  ['telstar', 'eerste_divisie', 'SC Telstar', 'TEL', '#FFFFFF', '#0055A4', '711 Stadion', 'Anthony Correia', 4, 67, 68],
  ['rodajc', 'eerste_divisie', 'Roda JC Kerkrade', 'ROD', '#FFDD00', '#000000', 'Parkstad Limburg', 'Bas Sibum', 6, 69, 68],
  ['emmen', 'eerste_divisie', 'FC Emmen', 'EMM', '#E30613', '#FFFFFF', 'De Oude Meerdijk', 'Robin Peter', 6, 68, 68],
  ['helmond', 'eerste_divisie', 'Helmond Sport', 'HEL', '#E30613', '#000000', 'GS Staalwerken', 'Kevin Hofland', 4, 67, 68],
  ['denbosch', 'eerste_divisie', 'FC Den Bosch', 'FDB', '#0055A4', '#FFFFFF', 'De Vliert', 'Ulrich Landvreugd', 5, 68, 68],

  // BRAZIL — Brasileirão Série B (+10 -> 16 clubs)
  ['mirassol', 'brasileirao_b', 'Mirassol FC', 'MIR', '#FFDD00', '#008057', 'Maião', 'Eduardo Barroca', 11, 72, 71],
  ['novorizontino', 'brasileirao_b', 'Grêmio Novorizontino', 'NOV', '#FFDD00', '#000000', 'Jorge Ismael de Biasi', 'Eduardo Baptista', 10, 71, 71],
  ['vilanova', 'brasileirao_b', 'Vila Nova FC', 'VIL', '#E30613', '#FFFFFF', 'OBA', 'Rafael Lacerda', 9, 70, 70],
  ['operario', 'brasileirao_b', 'Operário Ferroviário', 'OPE', '#000000', '#FFFFFF', 'Germano Krüger', 'Bruno Pivetti', 8, 70, 70],
  ['pontepreta', 'brasileirao_b', 'AA Ponte Preta', 'PON', '#FFFFFF', '#000000', 'Moisés Lucarelli', 'Alberto Valentim', 9, 71, 70],
  ['guarani', 'brasileirao_b', 'Guarani FC', 'GUA', '#008057', '#FFFFFF', 'Brinco de Ouro', 'Maurício Souza', 9, 71, 70],
  ['chapecoense', 'brasileirao_b', 'Chapecoense', 'CHA', '#008057', '#FFFFFF', 'Arena Condá', 'Gilmar Dal Pozzo', 8, 70, 70],
  ['botafogosp', 'brasileirao_b', 'Botafogo-SP', 'BSP', '#E30613', '#FFFFFF', 'Santa Cruz', 'Márcio Zanardi', 8, 69, 69],
  ['crb', 'brasileirao_b', 'CRB', 'CRB', '#E30613', '#FFFFFF', 'Rei Pelé', 'Umberto Louzer', 9, 70, 70],
  ['paysandu', 'brasileirao_b', 'Paysandu SC', 'PAY', '#009EE0', '#FFFFFF', 'Curuzu', 'Luizinho Lopes', 8, 70, 70],

  // ARGENTINA — Primera Nacional (+8 -> 14 clubs)
  ['gimnasiajujuy', 'primera_nacional', 'Gimnasia de Jujuy', 'GEJ', '#69B3E7', '#FFFFFF', '23 de Agosto', 'Matías Módolo', 6, 69, 69],
  ['chacarita', 'primera_nacional', 'Chacarita Juniors', 'CHA', '#E30613', '#000000', 'Chacarita Juniors', 'Juan Manuel Azconzábal', 7, 70, 69],
  ['santelmo', 'primera_nacional', 'CA San Telmo', 'TEL', '#0038A8', '#69B3E7', 'Osvaldo Baletto', 'César Monasterio', 6, 68, 68],
  ['atlanta', 'primera_nacional', 'CA Atlanta', 'ATL', '#FFDD00', '#0038A8', 'León Kolbowski', 'Luis García', 6, 69, 69],
  ['almirante', 'primera_nacional', 'Almirante Brown', 'ALM', '#FFDD00', '#000000', 'Fragata Sarmiento', 'Fabián Nardozza', 6, 69, 68],
  ['allboys', 'primera_nacional', 'CA All Boys', 'ALL', '#FFFFFF', '#000000', 'Islas Malvinas', 'Mariano Campodónico', 6, 69, 68],
  ['temperley', 'primera_nacional', 'CA Temperley', 'TEM', '#69B3E7', '#FFFFFF', 'Alfredo Beranger', 'Aníbal Biggeri', 6, 69, 68],
  ['patronato', 'primera_nacional', 'CA Patronato', 'PAT', '#E30613', '#000000', 'Presbítero Bartolomé Grella', 'Gabriel Gómez', 7, 69, 69],
];
