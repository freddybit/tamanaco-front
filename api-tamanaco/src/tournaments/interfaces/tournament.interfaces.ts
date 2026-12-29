export type TournamentStatus = 'DRAFT' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type TournamentModality = 'SINGLES' | 'DOUBLES';
export type StageFormat =
  | 'ROUND_ROBIN'
  | 'SINGLE_ELIMINATION'
  | 'DOUBLE_ELIMINATION'
  | 'SWISS'
  | 'CUSTOM';
export type StageControlMode = 'AUTO' | 'SEMI_MANUAL' | 'MANUAL';
export type StageStatus = 'DRAFT' | 'READY' | 'IN_PROGRESS' | 'COMPLETED';
export type StageLinkType = 'QUALIFIERS' | 'LOSERS' | 'BEST_RUNNERS_UP' | 'MANUAL';
export type EntryType = 'RANKING_BYE' | 'WILDCARD' | 'QUALIFIED' | 'MANUAL';
export type DoublesSeedingMode = 'SUM' | 'AVG' | 'MANUAL';
export type TiebreakerCriterion =
  | 'POINTS'
  | 'WINS'
  | 'HEAD_TO_HEAD'
  | 'SETS_DIFF'
  | 'GAMES_DIFF'
  | 'SETS_WON'
  | 'GAMES_WON'
  | 'RANKING'
  | 'MANUAL';

export type MatchStatusName =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'WALKOVER'
  | 'RETIRED'
  | 'BYE'
  | 'CANCELLED';

export interface StageConfig {
  groupCount?: number;
  roundsPerPair?: number;
  advanceCount?: number;
  bestRunnersUpCount?: number;
  hasThirdPlaceMatch?: boolean;
  includeConsolation?: boolean;
  doublesSeedingMode?: DoublesSeedingMode;
  pointsWin?: number;
  pointsLoss?: number;
  pointsWalkoverWin?: number;
  pointsWalkoverLoss?: number;
  pointsDraw?: number;
  tiebreakers?: TiebreakerCriterion[];
}

export interface TournamentWarning {
  code: 'PLAYER_DELINQUENT';
  playerKey: number;
  playerName: string;
  message: string;
}

export interface ParticipationDisplay {
  partKey: number;
  tournament_tourKey: number;
  tournamentAmount: number;
  startDate: Date | null;
  endDate: Date | null;
  player_profileKey: number | null;
  double_doubleKey: number | null;
  label: string;
  players: Array<{
    profileKey: number;
    fullName: string;
    docNumber: string | null;
    delinquencyStatus: string;
    rankingPosition: number | null;
  }>;
  charges: Array<{
    chargeKey: number;
    account_accountKey: number;
    chargeAmount: number;
    paidAmount: number;
    balanceRemaining: number;
    chargeStatus: string;
  }>;
}

export interface StandingRowDto {
  participationKey: number;
  label: string;
  seedNumber: number | null;
  position: number;
  played: number;
  won: number;
  lost: number;
  winPct: number;
  walkoverWins: number;
  walkoverLosses: number;
  setsPlayed: number;
  setsWon: number;
  setsLost: number;
  setsDiff: number;
  setsWinPct: number;
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  gamesDiff: number;
  gamesWinPct: number;
  points: number;
  rankingPosition: number | null;
  manualTiebreakRank: number | null;
  qualified: boolean;
  qualifiedVia?: 'GROUP' | 'BEST_RUNNER_UP' | null;
  isTied: boolean;
  groupStageKey: number;
  groupName: string;
}

export interface ParticipantMatchHistoryItemDto {
  matchKey: number;
  stageKey: number;
  stageName: string;
  parentStageName: string | null;
  roundNumber: number;
  matchOrder: number;
  opponentParticipationKey: number | null;
  opponentLabel: string;
  status: string;
  outcome: 'WIN' | 'LOSS' | 'BYE' | 'PENDING';
  scoreFormatted: string;
  setsFor: number;
  setsAgainst: number;
  gamesFor: number;
  gamesAgainst: number;
  isWalkover: boolean;
  isRetired: boolean;
  isBye: boolean;
}

export interface ParticipantStageStatsDto {
  stageKey: number;
  stageName: string;
  format: StageFormat;
  played: number;
  won: number;
  lost: number;
  winPct: number;
  setsPlayed: number;
  setsWon: number;
  setsLost: number;
  setsDiff: number;
  setsWinPct: number;
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  gamesDiff: number;
  gamesWinPct: number;
}

export interface ParticipantTournamentStatsDto {
  tourKey: number;
  tourName: string;
  modality: TournamentModality;
  categoryName: string | null;
  participationKey: number;
  label: string;
  players: Array<{
    profileKey: number;
    fullName: string;
    docNumber: string | null;
    rankingPosition: number | null;
  }>;
  totals: {
    played: number;
    won: number;
    lost: number;
    winPct: number;
    walkoverWins: number;
    walkoverLosses: number;
    retiredWins: number;
    retiredLosses: number;
    byes: number;
    pending: number;
    setsPlayed: number;
    setsWon: number;
    setsLost: number;
    setsDiff: number;
    setsWinPct: number;
    tiebreaksWon: number;
    tiebreaksLost: number;
    superTiebreaksWon: number;
    superTiebreaksLost: number;
    gamesPlayed: number;
    gamesWon: number;
    gamesLost: number;
    gamesDiff: number;
    gamesWinPct: number;
    avgGamesWonPerMatch: number;
    avgGamesLostPerMatch: number;
  };
  stages: ParticipantStageStatsDto[];
  matches: ParticipantMatchHistoryItemDto[];
}

export interface GlobalStandingGroupRef {
  stageKey: number;
  stageName: string;
  groupStageKey: number;
  groupName: string;
  groupPosition: number;
}

export interface GlobalStandingRowDto extends StandingRowDto {
  groupPosition: number;
  stageKey: number;
  stageName: string;
  groupsSummary?: GlobalStandingGroupRef[];
  pointsPerMatch: number;
  setsDiffPerMatch: number;
  gamesDiffPerMatch: number;
}

export interface GlobalStandingsResponseDto {
  tourKey: number;
  tourName: string;
  modality: TournamentModality;
  scope: 'ALL_GROUP_STAGES' | 'SINGLE_STAGE';
  stageKeys: number[];
  availableStages: Array<{
    stageKey: number;
    stageName: string;
    format: 'ROUND_ROBIN' | 'SWISS';
  }>;
  referenceStageKey: number | null;
  referenceStageName: string | null;
  normalizeByPlayed: boolean;
  appliedTiebreakers: TiebreakerCriterion[];
  appliedPoints: {
    pointsWin: number;
    pointsLoss: number;
    pointsWalkoverWin: number;
    pointsWalkoverLoss: number;
  };
  rows: GlobalStandingRowDto[];
}

export const DEFAULT_TIEBREAKERS: TiebreakerCriterion[] = [
  'POINTS',
  'HEAD_TO_HEAD',
  'SETS_DIFF',
  'GAMES_DIFF',
  'RANKING',
  'MANUAL',
];

export const ALLOWED_TIEBREAKERS: TiebreakerCriterion[] = [
  'POINTS',
  'WINS',
  'HEAD_TO_HEAD',
  'SETS_DIFF',
  'GAMES_DIFF',
  'SETS_WON',
  'GAMES_WON',
  'RANKING',
  'MANUAL',
];

export const DEFAULT_STAGE_CONFIG: Required<StageConfig> = {
  groupCount: 2,
  roundsPerPair: 1,
  advanceCount: 2,
  bestRunnersUpCount: 0,
  hasThirdPlaceMatch: false,
  includeConsolation: false,
  doublesSeedingMode: 'AVG',
  pointsWin: 3,
  pointsLoss: 1,
  pointsWalkoverWin: 3,
  pointsWalkoverLoss: 0,
  pointsDraw: 1,
  tiebreakers: [...DEFAULT_TIEBREAKERS],
};

export const DEFAULT_TOURNAMENT_LOGO = '/images/logos/tamanaco-logo.png';
export const DEFAULT_TOURNAMENT_PRIMARY_COLOR = '#041162';

export const TERMINAL_MATCH_STATUSES: ReadonlySet<string> = new Set([
  'COMPLETED',
  'WALKOVER',
  'RETIRED',
  'BYE',
]);

export interface TournamentDeleteImpactDto {
  tourKey: number;
  tourName: string;
  status: TournamentStatus;
  stagesCount: number;
  matchesCount: number;
  playedMatchesCount: number;
  participationsCount: number;
  chargesCount: number;
  appliedPaymentsCount: number;
  appliedPaymentsTotalUsd: number;
  exclusivePaymentsCount: number;
  sharedPaymentsCount: number;
}

export interface DeleteTournamentResponseDto {
  message: string;
  deletedTourKey: number;
  paymentHandling: 'KEEP_CREDIT' | 'REVERSE_APPLIED_PAYMENTS';
  recalculatedAccountsCount: number;
  deletedPaymentsCount: number;
  adjustedPaymentsCount: number;
}

export interface DeleteStageResponseDto {
  message: string;
  deletedStageKey: number;
  deletedSubStagesCount: number;
  deletedMatchesCount: number;
  deletedLinksCount: number;
}

export interface ReplaceParticipantResponseDto {
  groupStageKey: number;
  outgoingParticipationKey: number;
  incomingParticipationKey: number;
  updatedMatches: number;
  resetMatchesCount: number;
}
