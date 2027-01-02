export type TournamentStatus = 'DRAFT' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type TournamentModality = 'SINGLES' | 'DOUBLES';
export type TournamentBranch = 'MALE' | 'FEMALE' | 'MIXED';
export type MatchScheduleStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'DECLINED';
export type MatchRescheduleReason = 'SLOT_1' | 'SLOT_2' | 'CLUB';
export type MatchScheduleRespondAction = 'CONFIRM' | 'DECLINE';

export interface ScheduleMatchPayload {
  pitchKey: number;
  matchDate: string;
  matchTime: string;
}

export interface MatchScheduleResponse {
  matchKey: number;
  pitchKey: number | null;
  pitchName: string | null;
  matchDate: string | null;
  matchTime: string | null;
  scheduleStatus: MatchScheduleStatus | null;
  scheduledAt: string | null;
  slot1ConfirmedAt: string | null;
  slot2ConfirmedAt: string | null;
  slot1RescheduleCount: number;
  slot2RescheduleCount: number;
}

export interface RescheduleMatchResponse extends MatchScheduleResponse {
  status: 'PENDING';
  reason: MatchRescheduleReason;
  counterIncremented: boolean;
}

export interface RespondMatchScheduleResponse extends MatchScheduleResponse {
  respondedBySlot: 1 | 2;
  action: MatchScheduleRespondAction;
}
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

export type TournamentTemplateType =
  | 'ROUND_ROBIN'
  | 'SINGLE_ELIMINATION'
  | 'GROUPS_TO_KNOCKOUT'
  | 'QUALY_TO_MAIN'
  | 'DOUBLE_ELIMINATION'
  | 'SWISS';

export interface StageConfig {
  groupCount?: number;
  roundsPerPair?: number;
  advanceCount?: number;
  bestRunnersUpCount?: number;
  hasThirdPlaceMatch?: boolean;
  includeConsolation?: boolean;
  doublesSeedingMode?: 'SUM' | 'AVG' | 'MANUAL';
  pointsWin?: number;
  pointsLoss?: number;
  pointsWalkoverWin?: number;
  pointsWalkoverLoss?: number;
  pointsDraw?: number;
  tiebreakers?: TiebreakerCriterion[];
}

export interface TournamentItem {
  tourKey: number;
  tourName: string;
  tourDescription: string | null;
  startDate: string | null;
  endDate: string | null;
  status: TournamentStatus;
  modality: TournamentModality;
  branch?: TournamentBranch;
  defaultFee: number;
  logo?: string;
  banner?: string | null;
  sponsorImage?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  sponsorImageUrl?: string | null;
  primaryColor?: string;
  secondaryColor?: string | null;
  tertiaryColor?: string | null;
  tennisCategory_catKey?: number;
  tennisCategory?: {
    catKey: number;
    categoryName: string;
  } | null;
  participantsCount?: number;
  stagesCount?: number;
  openDisputesCount?: number;
}

export interface ParticipationPlayerInfo {
  profileKey: number;
  fullName: string;
  docNumber: string | null;
  delinquencyStatus: string;
  rankingPoints: number | null;
  photoUrl?: string | null;
}

export interface ParticipationChargeInfo {
  chargeKey: number;
  account_accountKey: number;
  chargeAmount: number;
  paidAmount: number;
  balanceRemaining: number;
  chargeStatus: string;
}

export interface ParticipationDetail {
  partKey: number;
  tournament_tourKey: number;
  tournamentAmount: number;
  startDate: string | null;
  endDate: string | null;
  player_profileKey: number | null;
  double_doubleKey: number | null;
  label: string;
  players: ParticipationPlayerInfo[];
  charges: ParticipationChargeInfo[];
}

export interface TournamentWarning {
  code: 'PLAYER_DELINQUENT';
  playerKey: number;
  playerName: string;
  message: string;
}

export interface TournamentDetail extends TournamentItem {
  participations: ParticipationDetail[];
}

export interface MatchSlot {
  slotNumber: 1 | 2;
  participationKey: number | null;
  label: string;
  seedNumber: number | null;
  entryType: string | null;
}

export interface MatchSetScore {
  setKey?: number;
  setNumber: number;
  gamesPlayerOne: number;
  gamesPlayerTwo: number;
  tieBreak?: boolean;
  tiePlayerOne?: number | null;
  tiePlayerTwo?: number | null;
  superTieBreak?: boolean;
}

export interface MatchNode {
  matchKey: number;
  stageKey: number;
  roundNumber: number;
  matchOrder: number;
  isBye: boolean;
  isWalkover: boolean;
  isRetired: boolean;
  status: string;
  scheduledAt?: string | null;
  pitchKey?: number | null;
  pitchName?: string | null;
  matchDate?: string | null;
  matchTime?: string | null;
  scheduleStatus?: MatchScheduleStatus | null;
  slot1ConfirmedAt?: string | null;
  slot2ConfirmedAt?: string | null;
  slot1RescheduleCount?: number;
  slot2RescheduleCount?: number;
  nextWinnerMatchKey: number | null;
  nextWinnerSlot: 1 | 2 | null;
  nextLoserMatchKey: number | null;
  nextLoserSlot: 1 | 2 | null;
  winnerParticipationKey: number | null;
  slots: MatchSlot[];
  sets: MatchSetScore[];
}

export interface StageParticipant {
  stageParticipationKey: number;
  participationKey: number;
  label: string;
  seedNumber: number | null;
  entryType: EntryType;
  manualSlot: number | null;
  manualTiebreakRank: number | null;
}

export interface TournamentStageNode {
  tournamentStageKey: number;
  stageName: string;
  tournamentStageType: string;
  stageOrder: number;
  format: StageFormat;
  controlMode: StageControlMode;
  status: StageStatus;
  stageConfig: StageConfig;
  tournament_tourKey: number;
  parentStageKey: number | null;
  topologicalLevel: number;
  participants: StageParticipant[];
  matches: MatchNode[];
}

export interface TournamentStageLink {
  stageLinkKey: number;
  sourceStageKey: number;
  targetStageKey: number;
  linkType: StageLinkType;
  linkRule: Record<string, any>;
}

export interface TournamentGraph {
  stages: TournamentStageNode[];
  links: TournamentStageLink[];
}

export interface StandingRow {
  participationKey: number;
  label: string;
  seedNumber: number | null;
  position: number;
  played: number;
  won: number;
  lost: number;
  winPct?: number;
  walkoverWins: number;
  walkoverLosses: number;
  setsPlayed?: number;
  setsWon: number;
  setsLost: number;
  setsDiff: number;
  setsWinPct?: number;
  gamesPlayed?: number;
  gamesWon: number;
  gamesLost: number;
  gamesDiff: number;
  gamesWinPct?: number;
  points: number;
  rankingPoints: number | null;
  manualTiebreakRank: number | null;
  qualified: boolean;
  qualifiedVia?: 'GROUP' | 'BEST_RUNNER_UP' | null;
  isTied: boolean;
  groupStageKey: number;
  groupName: string;
}

export interface GroupStandings {
  groupStageKey: number;
  groupName: string;
  rows: StandingRow[];
}

export interface StageStandings {
  stageKey: number;
  stageName: string;
  appliedTiebreakers: TiebreakerCriterion[];
  advanceCount: number;
  bestRunnersUpCount: number;
  groups: GroupStandings[];
  bestRunnersUp: StandingRow[];
}

export interface GlobalStandingGroupRef {
  stageKey: number;
  stageName: string;
  groupStageKey: number;
  groupName: string;
  groupPosition: number;
}

export interface GlobalStandingRow extends StandingRow {
  groupPosition: number;
  stageKey: number;
  stageName: string;
  groupsSummary?: GlobalStandingGroupRef[];
  pointsPerMatch: number;
  setsDiffPerMatch: number;
  gamesDiffPerMatch: number;
}

export interface GlobalStandingsResponse {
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
  rows: GlobalStandingRow[];
}

export interface PlayerTournamentView {
  tourKey: number;
  tourName: string;
  tourDescription: string | null;
  status: TournamentStatus;
  modality: TournamentModality;
  branch?: TournamentBranch;
  startDate: string | null;
  endDate: string | null;
  logo?: string;
  banner?: string | null;
  sponsorImage?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  sponsorImageUrl?: string | null;
  primaryColor?: string;
  secondaryColor?: string | null;
  tertiaryColor?: string | null;
  categoryName: string | null;
  myParticipationKey: number;
  myLabel: string;
  stages: TournamentStageNode[];
  links: TournamentStageLink[];
  standings: StageStandings[];
}

export interface CategoryOption {
  catKey: number;
  categoryName: string;
  type?: string | null;
}

export interface PlayerOption {
  profileKey: number;
  firstName: string;
  firstLastname: string;
  docNumber?: string | null;
  statusName?: string;
  sex?: string | null;
  birthday?: string | null;
}

export interface PlayerDetailsApiItem {
  profileKey: number;
  firstName: string;
  firstLastname: string;
  sex?: string | null;
  birthday?: string | null;
  identityDocument?: { docNumber?: string | null } | null;
  playerStatus?: Array<{
    playerStatusKey?: number;
    playerStatusDate?: string;
    status?: { statusName?: string } | null;
  }>;
}

export type TournamentPaymentHandling = 'KEEP_CREDIT' | 'REVERSE_APPLIED_PAYMENTS';

export interface TournamentDeleteImpact {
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

export interface DeleteTournamentResponse {
  message: string;
  deletedTourKey: number;
  paymentHandling: TournamentPaymentHandling;
  recalculatedAccountsCount: number;
  deletedPaymentsCount: number;
  adjustedPaymentsCount: number;
}

export interface DeleteStageResponse {
  message: string;
  deletedStageKey: number;
  deletedSubStagesCount: number;
  deletedMatchesCount: number;
  deletedLinksCount: number;
}

export interface ReplaceParticipantResponse {
  groupStageKey: number;
  outgoingParticipationKey: number;
  incomingParticipationKey: number;
  updatedMatches: number;
  resetMatchesCount: number;
}

export interface ParticipantMatchHistoryItem {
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

export interface ParticipantStageStats {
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

export interface ParticipantTournamentStats {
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
    rankingPoints: number | null;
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
  stages: ParticipantStageStats[];
  matches: ParticipantMatchHistoryItem[];
}

export interface TournamentDisputeItem {
  proposalKey: number;
  matchKey: number;
  stageKey: number;
  stageName: string;
  roundNumber: number;
  slot1Label: string;
  slot2Label: string;
  proposerSlot: 1 | 2;
  proposedByName: string | null;
  proposedStatus: 'COMPLETED' | 'WALKOVER' | 'RETIRED';
  proposedWinnerSlot: 1 | 2 | null;
  proposedSets: MatchSetScore[];
  status: 'DISPUTED' | 'RESOLVED_BY_ADMIN';
  respondedByName: string | null;
  respondedAt: string | null;
  disputeReason: string | null;
  counterStatus: 'COMPLETED' | 'WALKOVER' | 'RETIRED' | null;
  counterWinnerSlot: 1 | 2 | null;
  counterSets: MatchSetScore[] | null;
  hasCounterResult: boolean;
  resolvedByName: string | null;
  resolvedAt: string | null;
  resolutionSource: string | null;
  adminNote: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ResolveDisputePayload {
  mode: 'ACCEPT_PROPOSER' | 'ACCEPT_COUNTER' | 'CUSTOM';
  customResult?: {
    status: 'COMPLETED' | 'WALKOVER' | 'RETIRED';
    winnerSlot?: 1 | 2;
    sets?: MatchSetScore[];
  };
  adminNote?: string;
}

export interface TournamentSummaryPlayerInfo {
  profileKey: number;
  fullName: string;
  photoUrl: string | null;
}

export interface TournamentSummaryPodiumEntry {
  participationKey: number;
  label: string;
  players: TournamentSummaryPlayerInfo[];
}

export interface TournamentSummaryClosestMatch {
  matchKey: number;
  stageName: string;
  roundNumber: number;
  slot1Label: string;
  slot2Label: string;
  winnerLabel: string | null;
  scoreFormatted: string;
  setsCount: number;
  tieBreaksCount: number;
  totalGamesDiff: number;
  isRetired: boolean;
}

export interface TournamentSummaryResponse {
  tournament: {
    tourKey: number;
    tourName: string;
    status: TournamentStatus;
    modality: TournamentModality;
    categoryName: string | null;
    startDate: string | null;
    endDate: string | null;
    logo: string;
    logoUrl: string | null;
    sponsorImage: string | null;
    sponsorImageUrl: string | null;
    primaryColor: string;
    secondaryColor: string | null;
    tertiaryColor: string | null;
  };
  isPreliminary: boolean;
  participantsCount: number;
  totals: {
    totalScheduledMatches: number;
    matchesPlayed: number;
    matchesPending: number;
    walkovers: number;
    retirements: number;
    totalSets: number;
    totalGames: number;
  };
  podiumSource: 'ELIMINATION_FINAL' | 'STANDINGS' | 'PENDING';
  champion: TournamentSummaryPodiumEntry | null;
  runnerUp: TournamentSummaryPodiumEntry | null;
  closestMatch: TournamentSummaryClosestMatch | null;
}

export interface AdminPendingMatchSlot {
  slotNumber: 1 | 2;
  participationKey: number | null;
  label: string;
}

export interface AdminPendingMatchItem {
  tourKey: number;
  tourName: string;
  modality: TournamentModality;
  branch: string;
  stageKey: number;
  stageName: string;
  roundNumber: number;
  matchOrder: number;
  matchKey: number;
  status: string;
  isBye: boolean;
  isWalkover: boolean;
  isRetired: boolean;
  scheduledAt: string | null;
  pitchKey?: number | null;
  pitchName: string | null;
  matchDate?: string | null;
  matchTime?: string | null;
  scheduleStatus?: MatchScheduleStatus | null;
  slot1ConfirmedAt?: string | null;
  slot2ConfirmedAt?: string | null;
  slot1RescheduleCount?: number;
  slot2RescheduleCount?: number;
  slot1Label: string;
  slot2Label: string;
  slots: AdminPendingMatchSlot[];
  sets: MatchSetScore[];
  hasPendingProposal: boolean;
  proposalStatus: string | null;
  activeProposal: {
    proposalKey: number;
    status: string;
    proposerSlot: 1 | 2;
    proposedByName?: string | null;
    proposedStatus: 'COMPLETED' | 'WALKOVER' | 'RETIRED';
    proposedWinnerSlot: 1 | 2 | null;
    proposedSets: MatchSetScore[];
    disputeReason?: string | null;
    createdAt?: string | null;
    updatedAt?: string | null;
  } | null;
}

export interface AdminPendingTournamentFacet {
  tourKey: number;
  tourName: string;
  pendingCount: number;
  pendingConfirmationCount: number;
}

export interface AdminPendingMatchesResponse {
  items: AdminPendingMatchItem[];
  summary: {
    total: number;
    pendingConfirmationCount: number;
    disputedCount: number;
    awaitingPlayCount: number;
  };
  tournaments: AdminPendingTournamentFacet[];
}
