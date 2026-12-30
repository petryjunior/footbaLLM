export type Position = 'GK' | 'DEF' | 'MID' | 'FWD';
export type Continent = 'Europe' | 'South America';
export type LeagueId =
  | 'premier_league'
  | 'championship'
  | 'la_liga'
  | 'la_liga_2'
  | 'serie_a'
  | 'serie_b'
  | 'bundesliga'
  | 'bundesliga_2'
  | 'ligue_1'
  | 'ligue_2'
  | 'primeira_liga'
  | 'liga_portugal_2'
  | 'eredivisie'
  | 'eerste_divisie'
  | 'brasileirao'
  | 'brasileirao_b'
  | 'liga_argentina'
  | 'primera_nacional';

export type ContinentalCompId = 'ucl' | 'libertadores';

export interface PersonalityProfile {
  archetype: string;
  traits: string[];
  guidance: string; // concise behavioral instruction for the AI
}

export interface LeagueInfo {
  id: LeagueId;
  name: string;
  shortName: string;
  country: string;
  continent: Continent;
  tier: 1 | 2;
  promotesTo?: LeagueId;
  relegatesTo?: LeagueId;
  promotionSpots?: number;
  maxWeeks: number;
  uclSpots: number;
  uelSpots: number;
  relegationSpots: number;
  mediaOutlets: string[];
}

export interface PlayerSeasonHistory {
  season: string;
  clubId?: string;
  clubName: string;
  leagueShortName?: string;
  appearances: number;
  goals: number;
  assists: number;
  avgRating?: number;
}

export interface Player {
  id: string;
  name: string;
  position: Position;
  age: number;
  rating: number; // 1-99 overall
  morale: number; // 0-100
  fitness: number; // 0-100
  form: number; // -5 to +5
  valueM: number; // transfer value in £M
  wageK: number; // weekly wage in £k
  contractYears?: number; // 1-5 years remaining (0 for free agents)
  nationality?: string;
  goals: number;
  assists: number;
  yellowCards?: number;
  redCards?: number;
  appearances?: number;
  ratingSum?: number;
  lastMatchRating?: number;
  injuredWeeks: number;
  suspendedWeeks: number;
  isStarter: boolean;
  listedForSale?: boolean;
  askingPriceM?: number;
  retiringAtSeasonEnd?: boolean;
  retirementDecisionSeason?: string;
  promisedStaffRole?: StaffRole;
  careerHistory?: PlayerSeasonHistory[];
  traits?: string[];
  personality?: PersonalityProfile;
}

export type Formation = '4-3-3' | '4-2-3-1' | '3-5-2' | '4-4-2' | '5-3-2' | '3-4-3' | 'Custom';
export type Mentality = 'Ultra-Defensive' | 'Defensive' | 'Balanced' | 'Attacking' | 'All-Out Attack';
export type Pressing = 'Low Block' | 'Mid Block' | 'High Press' | 'Gegenpress';

export interface SavedTacticsPreset {
  id: string;
  name: string;
  formation: Formation;
  mentality: Mentality;
  pressing: Pressing;
  customPositions?: [number, number][];
  lineupOrder: string[];
}

export interface Tactics {
  formation: Formation;
  mentality: Mentality;
  pressing: Pressing;
  customPositions?: [number, number][]; // 11 normalized [x, y] (attacking left -> right)
  lineupOrder?: string[]; // fixed player IDs for slots 0..10 so swaps never shuffle other players
}

export interface StadiumProject {
  type: 'renovate' | 'new_stadium';
  targetName: string;
  addedCapacity: number;
  targetCapacity: number;
  costM: number;
  weeksRemaining: number;
  totalWeeks: number;
}

export interface ClubTrophyRecord {
  season: string;
  competition: string;
  type: 'league' | 'continental';
}

export interface YouthProspect {
  id: string;
  name: string;
  position: Position;
  age: number; // 16-19
  rating: number;
  potential: number;
  nationality: string;
  traits: string[];
  wageDemandK: number;
}

export interface TransferInstallment {
  id: string;
  playerName: string;
  toClubId?: string;
  toClubName: string;
  totalDeferredM: number;
  annualPaymentM: number;
  yearsRemaining: number;
  createdSeason: string;
}

export interface FinanceLedgerEntry {
  id: string;
  season: string;
  week: number;
  category: 'prize' | 'tv' | 'transfer_in' | 'transfer_out' | 'installment' | 'board' | 'other';
  label: string;
  amountM: number; // positive = inflow, negative = outflow
}

export interface Club {
  id: string;
  leagueId: LeagueId;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  stadium: string;
  stadiumCapacity?: number;
  stadiumProject?: StadiumProject | null;
  trophiesWon?: ClubTrophyRecord[];
  ticketPolicy?: 'low' | 'standard' | 'high';
  academyLevel?: 'minimal' | 'standard' | 'elite';
  sponsorBoosts?: Record<string, { multiplier: number; negotiatedSeason: string; extraYears?: number }>;
  youthProspects?: YouthProspect[];
  transferInstallments?: TransferInstallment[];
  manager: string;
  managerPersonality?: PersonalityProfile;
  rivals: string[]; // club ids
  budgetM: number; // transfer budget in £M
  boardExpectation: string;
  reputation: number; // 1-100
  morale: number; // 0-100
  boardConfidence: number; // 0-100
  fanSupport: number; // 0-100
  tactics: Tactics;
  players: Player[];
  // Season table stats
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  recentForm: ('W' | 'D' | 'L')[];
  financeLedger?: FinanceLedgerEntry[];
}

export interface MatchEvent {
  minute: number;
  addedMinute?: number;
  type: 'goal' | 'yellow' | 'red' | 'chance' | 'tactical' | 'injury';
  clubId: string;
  playerName?: string;
  assistName?: string;
  description: string;
}

export interface PlayerMatchGrade {
  playerId: string;
  name: string;
  position: Position;
  rating: number; // 1.0 - 10.0
  goals: number;
  assists: number;
  isMotm?: boolean;
}

export interface Fixture {
  id: string;
  leagueId: LeagueId;
  week: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  events?: MatchEvent[];
  appliedModifiers?: string[];
  playerRatings?: PlayerMatchGrade[];
  pressConferenceDone?: boolean;
  pressConferenceReport?: {
    question: string;
    answer: string;
    reaction: string;
    effectsSummary: string[];
  };
}

export interface MatchModifier {
  id: string;
  targetClubId: string;
  label: string;
  sourceAction: string;
  attackDelta: number; // e.g. -6 to +6
  midfieldDelta: number;
  defenseDelta: number;
  moraleBoost: number; // applied during match calc
  remainingWeeks: number;
}

export interface ActiveStoryline {
  id: string;
  title: string;
  summary: string;
  severity: 'low' | 'medium' | 'high';
  createdWeek: number;
}

export interface NewsItem {
  id: string;
  week: number;
  outlet: string;
  headline: string;
  body: string;
  category: 'transfer' | 'drama' | 'match' | 'board' | 'media';
}

export interface InboxMessage {
  id: string;
  week: number;
  sender: string;
  role: string;
  subject: string;
  body: string;
  read: boolean;
  tone: 'positive' | 'neutral' | 'warning' | 'urgent';
  threadId?: string;
}

export interface ActionRecord {
  id: string;
  week: number;
  directives: string[];
  narrative: string;
  effectsSummary: string[];
  tokensUsed?: { input: number; output: number };
}

export type LLMProvider = 'gemini' | 'openrouter' | 'openai' | 'demo';

export type Language = 'en' | 'pt-BR';

export interface AISettings {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  language?: Language;
}

export interface AIAdjudicationResult {
  narrative: string;
  headlines: Array<{
    outlet: string;
    headline: string;
    body: string;
    category: 'transfer' | 'drama' | 'match' | 'board' | 'media';
  }>;
  inboxMessages: Array<{
    sender: string;
    role: string;
    subject: string;
    body: string;
    tone: 'positive' | 'neutral' | 'warning' | 'urgent';
  }>;
  effects: {
    teamMoraleDelta?: number;
    boardConfidenceDelta?: number;
    fanSupportDelta?: number;
    budgetDeltaM?: number;
    playerUpdates?: Array<{
      playerName: string;
      moraleDelta?: number;
      formDelta?: number;
      fitnessDelta?: number;
      ratingDelta?: number;
      injuredWeeksDelta?: number;
      suspendedWeeksDelta?: number;
    }>;
    transfers?: Array<{
      type: 'sign' | 'sell';
      playerName: string;
      position?: Position;
      age?: number;
      rating?: number;
      feeM: number;
      installmentYears?: number;
      otherClubName?: string;
    }>;
    matchModifiers?: Array<{
      target: 'user' | 'next_opponent' | 'club';
      clubName?: string;
      label: string;
      attackDelta: number;
      midfieldDelta: number;
      defenseDelta: number;
      moraleBoost: number;
      durationWeeks: number;
    }>;
    newStorylines?: Array<{
      title: string;
      summary: string;
      severity: 'low' | 'medium' | 'high';
    }>;
    resolvedStorylineTitles?: string[];
    relationshipChanges?: Array<{
      targetType: 'manager' | 'player' | 'board';
      name: string;
      delta: number;
      reason: string;
    }>;
    sponsorAgreement?: {
      slot: 'shirt' | 'kit' | 'sleeve';
      increasePct: number; // e.g. 15 to 40
      extraYears?: number; // e.g. 1 to 3
    };
  };
  tokensUsed?: { input: number; output: number };
}

export type ContactCategory = 'manager' | 'player' | 'agent' | 'scout' | 'board' | 'psychologist' | 'sponsor';

export type StaffRole = 'assistant' | 'scout' | 'physio' | 'psychologist' | 'youth_coach';

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  rating: number; // 60-95
  specialty: string;
  specialtyPt: string;
  wageK: number;
  signingFeeM: number;
  nationality: string;
}

export interface ScoutReportEntry {
  playerId: string;
  playerName: string;
  clubId?: string;
  clubName: string;
  position: Position;
  age: number;
  rating: number;
  valueM: number;
  wageK: number;
  nationality?: string;
  isFreeAgent?: boolean;
}

export interface ScoutReport {
  id: string;
  week: number;
  season: string;
  query: string;
  summary: string;
  players: ScoutReportEntry[];
}

export interface ChatMessage {
  id: string;
  week: number;
  sender: 'user' | 'contact';
  text: string;
  effectsSummary?: string[];
  scoutedPlayers?: ScoutReportEntry[];
}

export interface ConversationThread {
  id: string;
  contactId: string;
  contactName: string;
  role: string;
  clubId?: string;
  clubName?: string;
  category: ContactCategory;
  personality?: PersonalityProfile;
  relationship: number; // -100 to 100
  mood?: string;
  messages: ChatMessage[];
  lastUpdatedWeek: number;
  messagesThisWeek?: number;
  hasUnread?: boolean;
  memories?: string[];
}

export interface AIChatResult {
  reply: string;
  relationshipDelta: number;
  mood: string;
  headlines?: AIAdjudicationResult['headlines'];
  effects: AIAdjudicationResult['effects'];
  tokensUsed?: { input: number; output: number };
}

export interface ContinentalGroupStanding {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export interface ContinentalMatch {
  id: string;
  compId: ContinentalCompId;
  stage: 'group' | 'qf' | 'sf' | 'final';
  groupName?: string; // 'A' | 'B' | 'C' | 'D'
  scheduledWeek: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  winnerClubId?: string; // used for knockouts (includes penalties if tied)
  penaltiesNote?: string;
}

export interface ContinentalCompetition {
  id: ContinentalCompId;
  name: string;
  shortName: string;
  continent: Continent;
  groups: Record<string, string[]>; // Group A..D -> clubIds
  matches: ContinentalMatch[];
  championClubId?: string;
}

export interface TransferBid {
  id: string;
  week: number;
  playerId: string;
  playerName: string;
  position: Position;
  age: number;
  rating: number;
  fromClubId: string;
  fromClubName: string;
  offeredFeeM: number;
  installmentsM?: number;
  installmentYears?: number;
  counterFeeM?: number;
  counterUpfrontM?: number;
  counterInstallmentsM?: number;
  counterInstallmentYears?: number;
  demandedWageK?: number;
  status: 'accepted' | 'countered' | 'rejected' | 'completed';
  sellerMessage: string;
}

export interface TransferOffer {
  id: string;
  season: string;
  week: number;
  expiresWeek: number;
  playerId: string;
  playerName: string;
  position: Position;
  age: number;
  rating: number;
  fromClubId: string;
  fromClubName: string;
  offerM: number;
  /** Hidden max the buyer would really pay */
  ceilingM: number;
  status: 'pending' | 'completed' | 'declined' | 'expired';
  clubMessage: string;
}

export interface TransferRecord {
  id: string;
  season?: string;
  week: number;
  date?: string;
  type: 'in' | 'out' | 'world';
  playerName: string;
  position: Position;
  age?: number;
  rating: number;
  otherClubName: string;
  fromClubId?: string;
  fromClubName?: string;
  fromLeagueId?: LeagueId;
  toClubId?: string;
  toClubName?: string;
  toLeagueId?: LeagueId;
  feeM: number;
  isFreeAgent?: boolean;
}

export interface JobOffer {
  id: string;
  clubId: string;
  clubName: string;
  leagueId: LeagueId;
  week: number;
  budgetM: number;
  reputation: number;
  currentRank: number;
  message: string;
}

export interface ManagerChangeRecord {
  id: string;
  week: number;
  clubId: string;
  clubName: string;
  leagueId: LeagueId;
  oldManager: string;
  newManager: string;
  reason: string;
}

export interface UnemployedState {
  sackedFromClubId: string;
  sackedFromClubName: string;
  sackedWeek: number;
  reason: string;
  jobOffers: JobOffer[];
}

export interface GameState {
  season: string;
  week: number; // 1 to maxWeeks
  maxWeeks: number;
  userLeagueId: LeagueId;
  userClubId: string;
  managerName: string;
  leagues: Record<LeagueId, LeagueInfo>;
  clubs: Record<string, Club>;
  fixtures: Fixture[];
  continental: Record<ContinentalCompId, ContinentalCompetition>;
  modifiers: MatchModifier[];
  storylines: ActiveStoryline[];
  news: NewsItem[];
  inbox: InboxMessage[];
  actionLog: ActionRecord[];
  threads: Record<string, ConversationThread>;
  transferBids?: TransferBid[];
  incomingOffers?: TransferOffer[];
  transferHistory?: TransferRecord[];
  freeAgents?: Player[];
  clubStaff?: StaffMember[];
  staffMarket?: StaffMember[];
  scoutReports?: ScoutReport[];
  savedFormations?: SavedTacticsPreset[];
  unemployed?: UnemployedState | null;
  managerPool?: string[];
  managerChanges?: ManagerChangeRecord[];
  actionsRemainingThisWeek: number;
  maxActionsPerWeek: number;
  weekActionsResolved: boolean;
  lastMatchFixtureId?: string;
  totalTokensUsed: { input: number; output: number };
}
