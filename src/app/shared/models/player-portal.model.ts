import type {
  GlobalStandingsResponse,
  MatchNode,
  MatchScheduleStatus,
  StageStandings,
  TournamentBranch,
  TournamentGraph,
  TournamentModality,
  TournamentStatus,
} from '../../features/tournaments/models/tournament.model';
import type { TamanacoCategoryItem } from './tamanaco-category.model';

export interface DirectoryClub {
  clubKey: number;
  clubName: string;
}

export interface DirectoryTennisCategory {
  catKey: number;
  categoryName: string;
  rankingName: string | null;
  rankingPoints: number;
  lastUpdate?: string | null;
}

export interface DirectoryStats {
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  averageMatchesWon?: number;
  setsWon: number;
  setsLost: number;
  gamesWon: number;
  gamesLost: number;
  currentWinStreak?: number;
  bestWinStreak?: number;
}

export interface DirectoryPlayerSummary {
  profileKey: number;
  firstName: string;
  secondName: string | null;
  firstLastname: string;
  secondLastname: string | null;
  fullName: string;
  sex: string;
  age: number | null;
  photoOneUrl: string | null;
  tamanacoCategoryKey?: number | null;
  tamanacoCategory?: TamanacoCategoryItem | null;
  identityDocument: { type: string; docNumber: string } | null;
  clubs: DirectoryClub[];
  tennisCategories: DirectoryTennisCategory[];
  stats: DirectoryStats | null;
}

export interface DirectoryPlayerDetail extends DirectoryPlayerSummary {
  photoTwoUrl: string | null;
}

export interface PortalTournamentSummary {
  tourKey: number;
  tourName: string;
  tourDescription: string | null;
  status: TournamentStatus;
  modality: TournamentModality;
  branch?: TournamentBranch;
  startDate: string | null;
  endDate: string | null;
  logo: string;
  banner: string | null;
  sponsorImage: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  sponsorImageUrl: string | null;
  primaryColor: string;
  secondaryColor: string | null;
  tertiaryColor: string | null;
  categoryName: string | null;
  participantsCount: number;
  isEnrolled: boolean;
  myParticipationKey: number | null;
  myLabel: string | null;
}

export interface PortalParticipant {
  partKey: number;
  label: string;
  players: Array<{
    profileKey: number;
    fullName: string;
    photoUrl: string | null;
  }>;
}

export interface PortalMyMatch extends MatchNode {
  stageName: string;
  stageFormat: string;
  mySlot?: 1 | 2 | null;
  activeProposal?: PortalMatchProposalSummary | null;
  actions?: MatchProposalActions;
}

export interface PortalTournamentDetail {
  tournament: PortalTournamentSummary;
  isEnrolled: boolean;
  myParticipationKey: number | null;
  participations: PortalParticipant[];
  graph: TournamentGraph;
  standingsByStage: StageStandings[];
  globalStandings: GlobalStandingsResponse | null;
  myMatches: PortalMyMatch[];
}

export interface MyPlayerProfile {
  profileKey: number;
  firstName: string;
  secondName: string | null;
  firstLastname: string;
  secondLastname: string | null;
  birthday: string | null;
  sex: string;
  photoOne: string | null;
  photoTwo: string | null;
  photoOneUrl: string | null;
  photoTwoUrl: string | null;
  place_placeKey: number | null;
  tamanacoCategoryKey?: number | null;
  tamanacoCategory?: TamanacoCategoryItem | null;
  place?: {
    placeKey: number;
    name?: string;
    place?: {
      placeKey: number;
      place?: { placeKey: number } | null;
    } | null;
  } | null;
  identityDocument?: { type: string; docNumber: string } | null;
  emails?: Array<{ emailKey: number; address: string }>;
  phones?: Array<{
    phoneKey?: number;
    areaCode: string;
    operatorCode: string;
    phoneNumber: string;
  }>;
  playerClubs?: Array<{ club: { clubKey: number; clubName: string } }>;
  playerTennisCategories?: Array<{
    rankingPoints: number;
    lastUpdate?: string | null;
    tennisCategory: {
      catKey: number;
      categoryName: string;
      ranking?: { name: string } | null;
    };
  }>;
  stats?: DirectoryStats | null;
}

export interface UpdateMyPlayerProfilePayload {
  firstName?: string;
  secondName?: string | null;
  firstLastname?: string;
  secondLastname?: string | null;
  birthday?: string | null;
  sex?: string;
  place_placeKey?: number | null;
  photoOne?: string | null;
  photoTwo?: string | null;
  identityDocuments?: { type: string; docNumber: string } | null;
  phones?: Array<{ areaCode: string; operatorCode: string; phoneNumber: string }>;
  clubsKeys?: number[];
}

export interface UpdateMyEmailPayload {
  currentPassword: string;
  newEmail: string;
}

export interface UpdateMyPasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface DeactivateProfilePayload {
  currentPassword: string;
}

export interface PlayerMatchHistoryPerson {
  profileKey: number;
  fullName: string;
  isActive: boolean;
}

export interface PlayerMatchHistoryItem {
  matchKey: number;
  tourKey: number;
  tourName: string;
  modality: string;
  stageKey: number;
  stageName: string;
  stageFormat: string;
  roundNumber: number;
  matchOrder: number;
  matchDate: string | null;
  status: string;
  outcome: 'WIN' | 'LOSS' | 'PENDING' | 'BYE';
  isBye: boolean;
  isWalkover: boolean;
  isRetired: boolean;
  partner: PlayerMatchHistoryPerson | null;
  opponents: PlayerMatchHistoryPerson[];
  opponentLabel: string;
  scoreFormatted: string;
  setsFor: number;
  setsAgainst: number;
  gamesFor: number;
  gamesAgainst: number;
}

export interface PlayerMatchHistorySummary {
  total: number;
  played: number;
  won: number;
  lost: number;
  pending: number;
  byes: number;
  currentWinStreak?: number;
  bestWinStreak?: number;
}

export interface PlayerMatchHistoryResponse {
  profileKey: number;
  summary: PlayerMatchHistorySummary;
  matches: PlayerMatchHistoryItem[];
}

export type MatchProposalResultStatus = 'COMPLETED' | 'WALKOVER' | 'RETIRED';

export type MatchProposalStatus =
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'DISPUTED'
  | 'CANCELLED'
  | 'RESOLVED_BY_ADMIN';

export interface MatchProposalActions {
  canPropose: boolean;
  canEdit: boolean;
  canCancel: boolean;
  canConfirm: boolean;
  canDispute: boolean;
}

export interface ProposalSetScore {
  setNumber: number;
  gamesPlayerOne: number;
  gamesPlayerTwo: number;
  tieBreak?: boolean;
  tiePlayerOne?: number | null;
  tiePlayerTwo?: number | null;
  superTieBreak?: boolean;
}

export interface PortalMatchProposalSummary {
  proposalKey: number;
  matchKey: number;
  proposerSlot: 1 | 2;
  proposedByName: string | null;
  proposedStatus: MatchProposalResultStatus;
  proposedWinnerSlot: 1 | 2 | null;
  proposedSets: ProposalSetScore[];
  status: MatchProposalStatus;
  respondedByName: string | null;
  respondedAt: string | null;
  disputeReason: string | null;
  counterStatus: MatchProposalResultStatus | null;
  counterWinnerSlot: 1 | 2 | null;
  counterSets: ProposalSetScore[] | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  resolutionSource: string | null;
  adminNote: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PendingResultMatchItem {
  tourKey: number;
  tourName: string;
  modality: TournamentModality;
  stageName: string;
  roundNumber: number;
  matchKey: number;
  matchStatus: string;
  mySlot: 1 | 2;
  slot1Label: string;
  slot2Label: string;
  proposal: PortalMatchProposalSummary;
}

export interface PendingResultsSummaryResponse {
  awaitingMyConfirmation: PendingResultMatchItem[];
  submittedByMe: PendingResultMatchItem[];
  disputed: PendingResultMatchItem[];
  totalActionable: number;
}

export interface CreateMatchProposalPayload {
  status: MatchProposalResultStatus;
  winnerSlot?: 1 | 2;
  sets?: ProposalSetScore[];
}

export interface DisputeMatchProposalPayload {
  disputeReason: string;
  counterResult?: CreateMatchProposalPayload;
}

export interface PortalUpcomingMatchItem {
  tourKey: number;
  tourName: string;
  modality: TournamentModality;
  stageName: string;
  roundNumber: number;
  matchKey: number;
  status: 'PENDING' | 'IN_PROGRESS';
  mySlot: 1 | 2;
  slot1Label: string;
  slot2Label: string;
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
  hasBothSlots: boolean;
}
