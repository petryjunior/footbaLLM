import { Club } from '../types/game';

/**
 * Curated pool of realistic free-agent managers across Europe and South America.
 * Used when clubs sack their manager and hire a replacement, and recycled when
 * AI managers are dismissed.
 */
export const FREE_AGENT_MANAGERS: string[] = [
  'José Mourinho',
  'Jürgen Klopp',
  'Zinedine Zidane',
  'Massimiliano Allegri',
  'Erik ten Hag',
  'Graham Potter',
  'Gareth Southgate',
  'Mauricio Pochettino',
  'Maurizio Sarri',
  'Stefano Pioli',
  'Niko Kovač',
  'Joachim Löw',
  'Lucien Favre',
  'Rudi Garcia',
  'Laurent Blanc',
  'Patrick Vieira',
  'Quique Setién',
  'Julen Lopetegui',
  'Sergio Conceição',
  'Roger Schmidt',
  'Bruno Lage',
  'Vítor Pereira',
  'Jorge Jesus',
  'Ruud van Nistelrooy',
  'Giovanni van Bronckhorst',
  'Mark van Bommel',
  'Frank Lampard',
  'Steven Gerrard',
  'Rafael Benítez',
  'Roberto Mancini',
  'Walter Mazzarri',
  'Tite',
  'Jorge Sampaoli',
  'Fernando Diniz',
  'Mano Menezes',
  'Vanderlei Luxemburgo',
  'Eduardo Coudet',
  'Cuca',
  'Odair Hellmann',
  'Renato Gaúcho',
  'Hernán Crespo',
  'Gabriel Milito',
  'Martín Demichelis',
  'Sebastián Beccacece',
  'Ricardo Gareca',
  'Diego Alonso',
  'Antonio Mohamed',
  'Luis Zubeldía',
];

/**
 * Builds the initial available manager pool excluding anyone already managing a club.
 */
export function buildInitialManagerPool(clubs: Record<string, Club>): string[] {
  const employed = new Set(
    Object.values(clubs).map((c) => c.manager.trim().toLowerCase())
  );
  return FREE_AGENT_MANAGERS.filter((name) => !employed.has(name.toLowerCase()));
}
