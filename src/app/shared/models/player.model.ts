import { Club } from './club.model';
import { Email } from './email.model';
import { IdentityDocument } from './identity-document.model';
import { Phone } from './phone.model';
import { Place } from './place.model';
import { Ranking } from './ranking.model';
import { TamanacoCategoryItem } from './tamanaco-category.model';
import { TennisCategory } from './tennis-category.model';

export interface PlayerClubRelation {
  playerClubKey: number;
  Player_profileKey: number;
  Club_clubKey: number;
  club?: Club;
}

export interface PlayerTennisCategoryRelation {
  plaTenCatKey: number;
  rankingPoints: number;
  lastUpdate?: string | null;
  player_profileKey: number;
  tennisCategory_catKey: number;
  tennisCategory?: TennisCategory & { ranking?: Ranking };
}

export interface PlayerStatusRelation {
  playerStatusKey: number;
  playerStatusDate: string;
  Status_statusKey: number;
  Player_profileKey: number;
  status?: {
    statusKey: number;
    statusName: string;
    statusDescription?: string | null;
  };
}

export interface PlayerAccountSummary {
  accountKey: number;
  accountNumber: number;
  statusAccount: string;
  balance: number;
  creditLimit: number;
  currency: string;
  lastPaymentDate: string;
  lastChargeDate?: string | null;
}

export interface PlayerStatsSummary {
  statsKey: number;
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  averageMatchesWon: number;
  setsWon: number;
  setsLost: number;
  averageSetsWon: number;
  gamesWon: number;
  gamesLost: number;
  averageGamesWon: number;
  currentWinStreak?: number;
  bestWinStreak?: number;
}

export interface PlaceHierarchy extends Place {
  place?: PlaceHierarchy | null;
}

export interface Player {
  profileKey: number;
  firstName: string;
  secondName?: string | null;
  firstLastname: string;
  secondLastname?: string | null;
  birthday?: string | null;
  sex: string;
  photoOne?: string | null;
  photoTwo?: string | null;
  photoOneUrl?: string | null;
  photoTwoUrl?: string | null;
  place_placeKey?: number | null;
  place?: PlaceHierarchy | null;
  tamanacoCategoryKey?: number | null;
  tamanacoCategory?: TamanacoCategoryItem | null;
  identityDocument?: IdentityDocument | null;
  emails?: Email[];
  phones?: Phone[];
  playerClubs?: PlayerClubRelation[];
  playerTennisCategories?: PlayerTennisCategoryRelation[];
  playerStatus?: PlayerStatusRelation[];
  account?: PlayerAccountSummary | null;
  stats?: PlayerStatsSummary | null;
}

export interface PlayerTable {
  profileKey: number;
  firstName: string;
  secondName?: string | null;
  firstLastname: string;
  secondLastname?: string | null;
  birthday?: string | null;
  sex: string;
  photoOne?: string | null;
  photoOneUrl?: string | null;
  docType?: string | null;
  docNumber?: string | null;
  emails?: string[] | null;
  clubName?: string[] | null;
  categories?: string[] | null;
}

export interface CreatePlayerPayload {
  firstName: string;
  secondName: string | null;
  firstLastname: string;
  secondLastname: string | null;
  birthday: Date | null;
  sex: string;
  place_placeKey?: number | null;
  tamanacoCategoryKey: number;
  photoOne: string | null;
  photoTwo: string | null;

  identityDocuments?: IdentityDocument | null;
  emails?: Email[] | null;
  phones?:
    | {
        areaCode: string;
        operatorCode: string;
        phoneNumber: string;
      }[]
    | null;
  tennisCategoriesKeys?: number[] | null;
  tennisCategories?:
    | {
        tennisCategory_catKey: number;
        rankingPoints?: number | null;
        lastUpdate?: string | null;
      }[]
    | null;
  clubsKeys?: number[] | null;
}
