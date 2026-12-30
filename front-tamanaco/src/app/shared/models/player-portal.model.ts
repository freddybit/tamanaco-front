import type {
  GlobalStandingsResponse,
  MatchNode,
  StageStandings,
  TournamentGraph,
  TournamentModality,
  TournamentStatus,
} from '../../features/tournaments/models/tournament.model';

export interface DirectoryClub {
  clubKey: number;
  clubName: string;
}

export interface DirectoryTennisCategory {
  catKey: number;
  categoryName: string;
  rankingName: string | null;
  rankingPosition: number;
}

export interface DirectoryStats {
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  setsWon: number;
  setsLost: number;
  gamesWon: number;
  gamesLost: number;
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
    rankingPosition: number;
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
}

export interface PlayerMatchHistoryResponse {
  profileKey: number;
  summary: PlayerMatchHistorySummary;
  matches: PlayerMatchHistoryItem[];
}
