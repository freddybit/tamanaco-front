export type PitchOriginType = 'HEADQUARTERS' | 'CLUB';

export interface HeadquartersItem {
  headquartersKey: number;
  name: string;
  address: string | null;
  place_placeKey: number;
  place?: {
    placeKey: number;
    name: string;
  } | null;
}

export interface PitchItem {
  pitchKey: number;
  pitchNumber: number;
  description: string | null;
  place_placeKey: number;
  club_clubKey: number | null;
  headquarters_headquartersKey: number | null;
  club?: {
    clubKey: number;
    clubName: string;
  } | null;
  headquarters?: {
    headquartersKey: number;
    name: string;
  } | null;
}
