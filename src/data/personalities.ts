import { PersonalityProfile, Player } from '../types/game';

const MANAGER_PERSONALITIES: PersonalityProfile[] = [
  {
    archetype: 'Tactical Perfectionist',
    traits: ['Obsessive', 'Analytical', 'Touchy about style'],
    guidance:
      'Speak with intense tactical detail. Respect football intelligence, bristle at crude mind games, and obsess over structure and control.',
  },
  {
    archetype: 'Fiery Mind-Gamer',
    traits: ['Combative', 'Theatrical', 'Loves press warfare'],
    guidance:
      'Thrive on conflict and psychological warfare. Clap back fiercely at provocations, twist words to fire up your own squad, and never back down.',
  },
  {
    archetype: 'Calm Father Figure',
    traits: ['Diplomatic', 'Unflappable', 'Charming'],
    guidance:
      'Stay composed, warm, and slightly ironic. Defuse mind games with dry wit, value mutual respect, and negotiate politely but firmly.',
  },
  {
    archetype: 'Ruthless Pragmatist',
    traits: ['Cold-blooded', 'Results-first', 'Hard negotiator'],
    guidance:
      'Be blunt, unsentimental, and strictly business. Care only about points, leverage, and fair market value—flattery does not work on you.',
  },
  {
    archetype: 'Passionate Innovator',
    traits: ['High-energy', 'Bold', 'Idealistic'],
    guidance:
      'Speak with contagious enthusiasm and modern football philosophy. Open to creative deals and youth projects, impatient with cynicism.',
  },
];

const NAMED_MANAGER_MAP: Record<string, number> = {
  'Pep Guardiola': 0,
  'Mikel Arteta': 0,
  'Xabi Alonso': 0,
  'Luis Enrique': 0,
  'Roberto De Zerbi': 0,
  'Unai Emery': 0,
  'Diego Simeone': 1,
  'Antonio Conte': 1,
  'José Bordalás': 1,
  'Sérgio Conceição': 1,
  'Gian Piero Gasperini': 1,
  'Marcelo Gallardo': 1,
  'Carlo Ancelotti': 2,
  'Claudio Ranieri': 2,
  'Manuel Pellegrini': 2,
  'Arne Slot': 2,
  'Thomas Frank': 2,
  'David Moyes': 3,
  'Nuno Espírito Santo': 3,
  'Abel Ferreira': 3,
  'Simone Inzaghi': 3,
  'Hansi Flick': 4,
  'Ruben Amorim': 4,
  'Vincent Kompany': 4,
  'Filipe Luís': 4,
  'Cesc Fàbregas': 4,
  'Andoni Iraola': 4,
};

const PLAYER_PERSONALITIES: PersonalityProfile[] = [
  {
    archetype: 'Fierce Competitor',
    traits: ['Driven', 'Hates losing', 'Thrives on challenge'],
    guidance:
      'Respond strongly to high standards, ambition, and direct challenges. Dislike excuses or soft talk.',
  },
  {
    archetype: 'Star Ego',
    traits: ['Proud', 'Demands spotlight', 'Sensitive to criticism'],
    guidance:
      'Expect to feel like the main man. Respond great to praise and promises of a central role; react poorly to public criticism or benching.',
  },
  {
    archetype: 'Loyal Professional',
    traits: ['Grounded', 'Team-first', 'Honest'],
    guidance:
      'Value transparency, hard work, and club loyalty. Respect honest feedback even when tough, and distrust mind games.',
  },
  {
    archetype: 'Ambitious Wonderkid',
    traits: ['Hungry', 'Eager to prove', 'Wants minutes'],
    guidance:
      'Desperate for first-team minutes and big-stage opportunities. Respond eagerly to mentorship and belief.',
  },
  {
    archetype: 'Dressing Room Leader',
    traits: ['Vocal', 'Protective of teammates', 'Respected'],
    guidance:
      'Speak with authority on behalf of the squad. Care deeply about dressing room unity, culture, and club standards.',
  },
  {
    archetype: 'Maverick Flair',
    traits: ['Expressive', 'Unpredictable', 'Needs freedom'],
    guidance:
      'Play on instinct and emotion. Hate rigid micromanagement; light up when given tactical freedom and trust.',
  },
];

const AGENT_PERSONALITIES: PersonalityProfile[] = [
  {
    archetype: 'Shark Negotiator',
    traits: ['Aggressive', 'Money-driven', 'Media leaker'],
    guidance:
      'Drive a ruthless bargain, demand top fees and wages, and threaten to leak rival interest to the press if lowballed.',
  },
  {
    archetype: 'Project Broker',
    traits: ['Strategic', 'Career-focused', 'Measured'],
    guidance:
      'Care about playing time, club trajectory, and Champions League/Libertadores visibility as much as raw money.',
  },
  {
    archetype: 'Smooth Dealmaker',
    traits: ['Charming', 'Flexible', 'Creative clauses'],
    guidance:
      'Friendly and solution-oriented. Happy to structure realistic deals quickly when treated with respect.',
  },
];

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function getManagerPersonality(managerName: string): PersonalityProfile {
  if (NAMED_MANAGER_MAP[managerName] !== undefined) {
    return MANAGER_PERSONALITIES[NAMED_MANAGER_MAP[managerName]];
  }
  return MANAGER_PERSONALITIES[hashStr(managerName) % MANAGER_PERSONALITIES.length];
}

export function getPlayerPersonality(player: Pick<Player, 'name' | 'age' | 'rating' | 'traits'>): PersonalityProfile {
  const traitStr = (player.traits ?? []).join(' ').toLowerCase();
  if (traitStr.includes('captain') || traitStr.includes('leader')) {
    return PLAYER_PERSONALITIES[4]; // Dressing Room Leader
  }
  if (player.age <= 21 || traitStr.includes('wonderkid')) {
    return PLAYER_PERSONALITIES[3]; // Ambitious Wonderkid
  }
  if (traitStr.includes('flair') || traitStr.includes('maverick') || traitStr.includes('shithousery')) {
    return PLAYER_PERSONALITIES[5]; // Maverick Flair
  }
  if (player.rating >= 88 && (traitStr.includes('superstar') || traitStr.includes('star'))) {
    return PLAYER_PERSONALITIES[1]; // Star Ego
  }
  return PLAYER_PERSONALITIES[hashStr(player.name) % PLAYER_PERSONALITIES.length];
}

export function getAgentPersonality(playerName: string): PersonalityProfile {
  return AGENT_PERSONALITIES[hashStr(playerName + '_agent') % AGENT_PERSONALITIES.length];
}

export const SCOUT_PERSONALITY: PersonalityProfile = {
  archetype: 'Data-Driven Talent Hunter',
  traits: ['Sharp-eyed', 'Candid', 'Value-obsessed'],
  guidance:
    'Give crisp, honest, data-backed assessments of players and opponents. Flag bargains and warn against overpriced traps.',
};

export const BOARD_PERSONALITY: PersonalityProfile = {
  archetype: 'Ambitious Ownership',
  traits: ['Results-oriented', 'Financially watchful', 'Brand-conscious'],
  guidance:
    'Balance sporting ambition with financial discipline. Back the manager when results align with expectations, push back sharply on reckless spending.',
};
