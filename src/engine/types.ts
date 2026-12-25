export type Position = 'GOL' | 'DEF' | 'MEI' | 'ATA';

export type Trait =
  | 'PAREDAO'
  | 'XERIFE'
  | 'VOLANTE_CAO'
  | 'MAESTRO'
  | 'MOTORZINHO'
  | 'GARCOM'
  | 'VELOCISTA'
  | 'PIVO'
  | 'ARTILHEIRO'
  | 'DECISIVO';

export type Formation =
  | '4-4-2'
  | '4-3-3'
  | '3-5-2'
  | '4-5-1'
  | '5-3-2'
  | '3-4-3'
  | '4-2-4'
  | '5-4-1'
  | '3-6-1';

export type PlayStyle = 'EQUILIBRADO' | 'OFENSIVO' | 'CONTRA_ATAQUE' | 'RETRANCA';

export type PressingLevel = 'BAIXA' | 'MEDIA' | 'ALTA';

export type AttackFocus = 'EQUILIBRADO' | 'PONTAS' | 'CENTRO';

export type AutoPickMode = 'FORCA' | 'FISICO' | 'ENTROSAMENTO' | 'BASE';

export type WeeklyTraining = 'EQUILIBRADO' | 'BOLAS_PARADAS' | 'TATICO' | 'REGENERATIVO';

export type LateGameOrder = 'NORMAL' | 'ABAFA' | 'FECHAR';

export type InjuryProne = 'FERRO' | 'NORMAL' | 'VIDRO';

export type GrowthCurve = 'EXPLOSIVO' | 'CONSTANTE' | 'TARDIO';

export type PreferredFoot = 'DIREITO' | 'ESQUERDO' | 'AMBIDESTRO';

export type TicketPricing = 'POPULAR' | 'JUSTO' | 'CARO';

export type SponsorType = 'SEGURO' | 'PERFORMANCE' | 'VITRINE_JOVEM';

export interface SponsorDeal {
  id: string;
  brandName: string;
  type: SponsorType;
  fixedPerRound: number;
  winBonus: number;
  u21GoalBonus: number;
  description: string;
}

export interface RoundFinancialReport {
  round: number;
  ticketIncome: number;
  membersIncome: number;
  sponsorIncome: number;
  tvQuota: number;
  wageBill: number;
  netBalance: number;
  membersDelta: number;
  attendancePct?: number;
}

export interface SeasonFinancialSummary {
  roundsCounted: number;
  totalTicket: number;
  totalMembers: number;
  totalSponsorAndTv: number;
  totalWages: number;
  netBalance: number;
}

export interface PlayerAttributes {
  fin: number; // Finalização / Ataque (30..99)
  cri: number; // Criação / Passe (30..99)
  mar: number; // Marcação / Defesa (30..99)
  fis: number; // Físico / Velocidade (30..99)
}

export interface ClubFacilities {
  academy: number; // 1..5 (Base Sub-19)
  medical: number; // 1..5 (Departamento Médico)
  scouting: number; // 1..5 (Olheiros / Scout)
  coaching: number; // 1..5 (Comissão Técnica / Preparação)
  stadium?: number; // 1..5 (Capacidade do Estádio: 15k -> 68k)
}

export type MatchWeather = 'SOL' | 'CHUVA' | 'CALDEIRAO';

export interface FormationSlots {
  GOL: number;
  DEF: number;
  MEI: number;
  ATA: number;
}

export const FORMATION_SLOTS: Record<Formation, FormationSlots> = {
  '4-4-2': { GOL: 1, DEF: 4, MEI: 4, ATA: 2 },
  '4-3-3': { GOL: 1, DEF: 4, MEI: 3, ATA: 3 },
  '3-5-2': { GOL: 1, DEF: 3, MEI: 5, ATA: 2 },
  '4-5-1': { GOL: 1, DEF: 4, MEI: 5, ATA: 1 },
  '5-3-2': { GOL: 1, DEF: 5, MEI: 3, ATA: 2 },
  '3-4-3': { GOL: 1, DEF: 3, MEI: 4, ATA: 3 },
  '4-2-4': { GOL: 1, DEF: 4, MEI: 2, ATA: 4 },
  '5-4-1': { GOL: 1, DEF: 5, MEI: 4, ATA: 1 },
  '3-6-1': { GOL: 1, DEF: 3, MEI: 6, ATA: 1 },
};

export const TRAIT_META: Record<
  Trait,
  { label: string; short: string; description: string }
> = {
  PAREDAO: {
    label: 'Paredão',
    short: 'PAR',
    description: 'Goleiro seguro em chutes difíceis (+4 DEF).',
  },
  XERIFE: {
    label: 'Xerife',
    short: 'XER',
    description: 'Imposição defensiva; em dupla ativa Muralha Dupla (+5 DEF).',
  },
  VOLANTE_CAO: {
    label: 'Cão de Guarda',
    short: 'CAO',
    description: 'Desarme pesado; com Motorzinho ativa Meio de Guerra.',
  },
  MAESTRO: {
    label: 'Maestro',
    short: 'MAE',
    description: 'Controla o ritmo; comba com Velocista, Pivô ou outro Maestro.',
  },
  MOTORZINHO: {
    label: 'Motorzinho',
    short: 'MOT',
    description: 'Alta intensidade; em dupla reduz queda física no 2º tempo.',
  },
  GARCOM: {
    label: 'Garçom',
    short: 'GAR',
    description: 'Especialista em passes e cruzamentos; brilha com Pivô e Artilheiro.',
  },
  VELOCISTA: {
    label: 'Velocista',
    short: 'VEL',
    description: 'Explosão no contra-ataque; brilha com Maestro e no Tridente.',
  },
  PIVO: {
    label: 'Pivô',
    short: 'PIV',
    description: 'Presença de área; brilha com Garçom e Maestro.',
  },
  ARTILHEIRO: {
    label: 'Artilheiro',
    short: 'ART',
    description: 'Faro de gol na área; letal com Garçom e no Tridente.',
  },
  DECISIVO: {
    label: 'Decisivo',
    short: 'DEC',
    description: 'Cresce nos minutos finais (após 70\').',
  },
};

export interface Player {
  id: string;
  name: string;
  position: Position;
  rating: number; // 40..99
  age: number; // 17..39
  potential: number; // 45..99
  trait: Trait;
  stamina: number; // 0..100
  morale: number; // 0..100
  wage: number; // por rodada
  value: number; // valor de mercado
  goals: number;
  assists: number;
  yellowCards: number;
  suspendedRounds: number;
  injuredRounds: number;
  injuryProne?: InjuryProne;
  retiringAfterSeason?: boolean;
  attributes?: PlayerAttributes;
  preferredFoot?: PreferredFoot;
  contractYears?: number; // 1..4
  matchesPlayed?: number;
  ratingSum?: number;
  mvpCount?: number;
  cleanSheets?: number;
  careerGoals?: number;
  careerAssists?: number;
  formerClubIds?: string[];
  hotStreak?: number; // >= 2 = EM CHAMAS!
  loanedFromClubId?: string; // se emprestado por 1 temporada, volta ao clube de origem na virada
  signedSeason?: number; // temporada em que foi contratado (evita compra e revenda imediata)
  signedRound?: number; // rodada em que foi contratado
  growthIv?: number; // 0..31 (IV de potencial/evolução estilo Pokémon)
  growthCurve?: GrowthCurve; // curva de desenvolvimento
  notForSale?: boolean; // marcado como Inegociável (silencia ofertas da IA)
  clubMatches?: number; // jogos acumulados pelo clube atual
  clubTitles?: number; // títulos conquistados pelo clube atual
  mentorId?: string; // veterano (30+) mentorando este jovem (<=21)
}

export type CrestPattern =
  | 'stripes-h'
  | 'stripes-v'
  | 'circle'
  | 'sash'
  | 'star'
  | 'halves'
  | 'tricolor'
  | 'diamond';

export type Division = 1 | 2;

export type ClubAiProfile = 'FORMADOR' | 'COMPRADOR' | 'OPORTUNISTA' | 'CONSERVADOR';

export interface Club {
  id: string;
  name: string;
  shortName: string;
  division: Division;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  crestPattern?: CrestPattern;
  fanbase: number; // 1..100
  reputation: number; // 1..100
  budget: number;
  formation: Formation;
  playStyle: PlayStyle;
  pressing: PressingLevel;
  attackFocus: AttackFocus;
  weeklyTraining?: WeeklyTraining;
  autoSubs?: boolean;
  setPieceTakerId?: string;
  captainId?: string;
  aiProfile?: ClubAiProfile;
  facilities?: ClubFacilities;
  youthAcademy?: Player[];
  members?: number; // sócios-torcedores ativos
  ticketPricing?: TicketPricing;
  sponsor?: SponsorDeal | null;
  lastFinance?: RoundFinancialReport | null;
  seasonFinance?: SeasonFinancialSummary | null;
  starterIds: string[];
  roster: Player[];
}

export interface SynergyBonus {
  id: string;
  name: string;
  description: string;
  defBonus: number;
  meiBonus: number;
  ataBonus: number;
  staminaMitigation: number; // 0..1
  lateGameBonus: number;
}

export interface MatchEvent {
  minute: number;
  type: 'GOAL' | 'YELLOW' | 'RED' | 'INJURY' | 'SUB';
  clubId: string;
  playerId: string;
  playerName: string;
  assistPlayerName?: string;
  detail: string;
  injurySeverity?: 'LEVE' | 'MUSCULAR' | 'GRAVE';
}

export interface Fixture {
  id: string;
  round: number;
  division: Division;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  result?: MatchResult;
}

export interface MatchStats {
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
}

export interface HeadlineNews {
  kicker: string;
  headline: string;
  fanComments: string[];
}

export interface MatchResult {
  fixtureId: string;
  round: number;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  homePossession: number;
  awayPossession: number;
  stats: MatchStats;
  events: MatchEvent[];
  diagnostics: string[];
  headline?: HeadlineNews;
  homeSynergies: SynergyBonus[];
  awaySynergies: SynergyBonus[];
  cupStage?: CupStage;
  homePenalties?: number;
  awayPenalties?: number;
  penaltySequence?: {
    homeKicks: boolean[];
    awayKicks: boolean[];
  };
  winnerClubId?: string;
  cupPrizeEarned?: number;
  playerRatings?: Record<string, number>;
  mvp?: {
    playerId: string;
    playerName: string;
    clubId: string;
    clubShortName: string;
    rating: number;
    summary: string;
  };
  isClassic?: boolean;
  leiDoExTriggered?: boolean;
  weather?: MatchWeather;
  isContinental?: boolean;
}

export interface LiveMatchSession {
  fixture: Fixture;
  phase: 'FIRST_HALF' | 'HALFTIME' | 'SECOND_HALF' | 'DECISION_75' | 'FINISHED';
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  homePossession: number;
  awayPossession: number;
  stats: MatchStats;
  events: MatchEvent[];
  sentOffIds: string[];
  homeRedPenalty: number;
  awayRedPenalty: number;
  subsUsed: number;
  maxSubs: number;
  subbedOutIds: string[];
  lateOrder: LateGameOrder;
  halftimeTips: string[];
  seed: number;
  otherRoundResults: MatchResult[];
  cupContext?: {
    stage: CupStage;
    matchId: string;
    isContinental?: boolean;
  };
}

export interface StandingRow {
  clubId: string;
  clubName: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  crestPattern?: CrestPattern;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form: Array<'V' | 'E' | 'D'>;
}

export type CupStage = 'PRIMEIRA_FASE' | 'OITAVAS' | 'QUARTAS' | 'SEMIFINAL' | 'FINAL';

export interface CupMatch {
  id: string;
  stage: CupStage;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  homePenalties?: number;
  awayPenalties?: number;
  penaltySequence?: {
    homeKicks: boolean[];
    awayKicks: boolean[];
  };
  winnerClubId?: string;
}

export interface CupBracket {
  season: number;
  matches: CupMatch[];
  currentStage: CupStage | 'FINISHED';
  championClubId?: string;
  championName?: string;
}

export interface SeasonSummary {
  seasonNumber: number;
  championClubId: string;
  championName: string;
  runnerUpName: string;
  cupChampionName?: string;
  topScorerName: string;
  topScorerClubName: string;
  topScorerGoals: number;
  totalGoals: number;
  avgGoalsPerMatch: number;
}

export interface SeasonAwardWinner {
  playerId: string;
  playerName: string;
  clubId: string;
  clubName: string;
  clubShortName: string;
  position: Position;
  valueLabel: string;
}

export interface SeasonAwards {
  season: number;
  goldenBall: SeasonAwardWinner;
  goldenBoot: SeasonAwardWinner;
  playmaker: SeasonAwardWinner;
  goldenGlove: SeasonAwardWinner;
  bestYoungPlayer?: SeasonAwardWinner;
  teamOfTheSeason: SeasonAwardWinner[];
}

export interface IncomingTransferOffer {
  id: string;
  round: number;
  buyerClubId: string;
  buyerClubName: string;
  playerId: string;
  playerName: string;
  playerPosition: Position;
  playerRating: number;
  offerAmount: number;
  countered?: boolean;
  isForeign?: boolean;
}

export interface ContinentalBracket {
  season: number;
  foreignClubs: Club[];
  matches: CupMatch[];
  currentStage: 'QUARTAS' | 'SEMIFINAL' | 'FINAL' | 'FINISHED';
  championClubId?: string;
  championName?: string;
}

export interface LoanedOutPlayer {
  player: Player;
  toClubId: string;
  toClubName: string;
}

export interface PreContractAgreement {
  playerId: string;
  playerName: string;
  position: Position;
  rating: number;
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
}

export interface CareerJobOffer {
  clubId: string;
  clubName: string;
  division: Division;
  budget: number;
  reason: string;
}

export interface ManagerSeasonEntry {
  season: number;
  clubId: string;
  clubName: string;
  division: Division;
  finalRank: number;
  points: number;
  wonLeague: boolean;
  wonCup: boolean;
  wonContinental: boolean;
}

export interface HallOfFame {
  titlesByClub: Record<string, number>;
  cupTitlesByClub?: Record<string, number>;
  continentalTitlesByClub?: Record<string, number>;
  goldenBalls?: Array<{
    season: number;
    playerName: string;
    clubName: string;
    avgRating: number;
    goals: number;
  }>;
  clubIdols?: Record<
    string,
    { playerName: string; goals: number; assists: number; matches: number }
  >;
  biggestWin?: {
    season: number;
    round: number;
    winnerName: string;
    loserName: string;
    score: string;
    diff: number;
  };
  bestSeasonScorer?: {
    season: number;
    playerName: string;
    clubName: string;
    goals: number;
  };
}

export interface DataPackClubSpec {
  id: string;
  name: string;
  shortName: string;
  division: Division;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  crestPattern: CrestPattern;
  tier: 1 | 2 | 3 | 4;
  fanbase: number;
}

export interface DataPack {
  id: string;
  name: string;
  version: string;
  clubs: DataPackClubSpec[];
}

export interface ResaleClause {
  playerId: string;
  playerName: string;
  percentage: number; // ex: 20
  beneficiaryClubId: string;
}

export interface FlashAuction {
  id: string;
  round: number;
  player: Player;
  sellerClubId: string;
  sellerClubName: string;
  currentBid: number;
  highestBidderClubId: string;
  highestBidderName: string;
  step: 1 | 2 | 3; // 3 lances rápidos
  aiMaxBid: number;
  status: 'OPEN' | 'WON' | 'LOST';
}

export interface ActiveScenario {
  id: string;
  title: string;
  targetLabel: string;
  startRound: number;
}

export interface ScenarioOutcome {
  scenarioId: string;
  title: string;
  targetLabel: string;
  succeeded: boolean;
  summary: string;
}

export interface SeasonTransitionReport {
  seasonCompleted: number;
  retired: Array<{ name: string; age: number; position: Position }>;
  improved: Array<{ name: string; from: number; to: number }>;
  declined: Array<{ name: string; from: number; to: number }>;
  youthIntakeCount: number;
  promotedToA?: string[];
  relegatedToB?: string[];
  awards?: SeasonAwards;
  returnedFromLoan?: Array<{ name: string; from: number; to: number }>;
  arrivedPreContracts?: string[];
  lostFreeContracts?: string[];
  mentorshipsCompleted?: Array<{ mentorName: string; menteeName: string; traitLabel: string }>;
  scenarioOutcome?: ScenarioOutcome;
}

export interface BoardObjective {
  id: string;
  label: string;
  targetType: 'RANK' | 'CUP' | 'YOUTH';
  targetValue: number;
  reward: number;
  completed?: boolean;
}

export interface H2HRecord {
  wins: number;
  draws: number;
  losses: number;
  lastResults: Array<'V' | 'E' | 'D'>;
}

export interface SeasonCelebration {
  seasonCompleted: number;
  userClubName: string;
  userClubShortName: string;
  userClubPrimaryColor: string;
  userClubSecondaryColor: string;
  userDivision: Division;
  userFinalRank: number;
  wonLeague: boolean;
  wonDivisionB: boolean;
  promoted: boolean;
  relegated: boolean;
  wonCup: boolean;
  wonContinental: boolean;
  campaignRecord: {
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
    points: number;
  };
  topScorer?: { name: string; goals: number };
  mvpPlayer?: { name: string; avgRating: number };
  totalClubLeagueTitles: number;
  totalClubCupTitles: number;
  objectivesSummary: Array<{ label: string; completed: boolean; reward: number }>;
  fired?: boolean;
}

export interface ClubDilemmaOption {
  id: 'A' | 'B';
  label: string;
  effectHint: string;
}

export interface ClubDilemma {
  id: string;
  round: number;
  category: 'VESTIARIO' | 'DIRETORIA' | 'TORCIDA' | 'OLHEIRO';
  title: string;
  description: string;
  options: [ClubDilemmaOption, ClubDilemmaOption];
}

export interface GameState {
  seed: number;
  season: number;
  currentRound: number;
  totalRounds: number;
  userClubId: string;
  clubs: Club[];
  fixtures: Fixture[];
  lastRoundResults: MatchResult[];
  history: SeasonSummary[];
  hallOfFame: HallOfFame;
  seasonFinished: boolean;
  resaleClauses?: ResaleClause[];
  activeAuction?: FlashAuction | null;
  lastTransitionReport?: SeasonTransitionReport | null;
  scoutWatchlist?: string[];
  freeAgents?: Player[];
  activeDilemma?: ClubDilemma | null;
  incomingOffer?: IncomingTransferOffer | null;
  marketNews?: string[];
  cup?: CupBracket;
  continentalCup?: ContinentalBracket;
  loanedOutPlayers?: LoanedOutPlayer[];
  preContracts?: PreContractAgreement[];
  realisticTransferWindow?: boolean;
  boardConfidence?: number; // 0..100
  careerOffers?: CareerJobOffer[];
  rejectedOfferCooldowns?: Record<string, number>; // "clubId:playerId" -> rodada limite
  h2hHistory?: Record<string, H2HRecord>; // opponentClubId -> retrospecto do usuário
  boardObjectives?: BoardObjective[];
  pendingCelebration?: SeasonCelebration | null;
  managerCareer?: ManagerSeasonEntry[];
  packId?: string;
  saveVersion?: number;
  activeScenario?: ActiveScenario;
}
