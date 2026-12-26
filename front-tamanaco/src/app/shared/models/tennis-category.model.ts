import { Ranking } from "./ranking.model";

export interface TennisCategory {
  catKey: number;
  categoryName: string;
  description?: string | null;
  type?: string | null;
  ranking_rankingKey: number;
}
