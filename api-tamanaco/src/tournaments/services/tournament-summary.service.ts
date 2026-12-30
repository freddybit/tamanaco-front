import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { StorageService } from '../../storage/services/storage.service';
import { Tournament } from '../entities/tournament.entity';
import { Participation } from '../entities/participation.entity';
import { StagesService } from './stages.service';
import { StandingsService } from './standings.service';
import {
  DEFAULT_TOURNAMENT_LOGO,
  DEFAULT_TOURNAMENT_PRIMARY_COLOR,
  TERMINAL_MATCH_STATUSES,
} from '../interfaces/tournament.interfaces';
import { formatParticipationLabel } from '../utils/tournament-helpers.util';

interface GraphSet {
  setNumber: number;
  gamesPlayerOne: number;
  gamesPlayerTwo: number;
  tieBreak?: boolean;
  tiePlayerOne?: number | null;
  tiePlayerTwo?: number | null;
  superTieBreak?: boolean;
}

interface GraphMatch {
  matchKey: number;
  roundNumber: number;
  matchOrder: number;
  isBye: boolean;
  isWalkover?: boolean;
  isRetired?: boolean;
  status: string;
  bracketSide?: string | null;
  winnerParticipationKey: number | null;
  slots?: Array<{
    slotNumber: 1 | 2;
    participationKey: number | null;
    label: string;
  }>;
  sets?: GraphSet[];
}

interface GraphStage {
  tournamentStageKey: number;
  parentStageKey: number | null;
  stageName: string;
  format: string;
  stageOrder?: number | null;
  matches?: GraphMatch[];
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
    status: string;
    modality: string;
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

function formatScore(sets: GraphSet[] | undefined): string {
  const sorted = [...(sets ?? [])].sort((a, b) => a.setNumber - b.setNumber);
  return sorted
    .map((s) => {
      if (s.superTieBreak) {
        return `[${s.gamesPlayerOne}-${s.gamesPlayerTwo}]`;
      }
      if (s.tieBreak && s.tiePlayerOne != null && s.tiePlayerTwo != null) {
        return `${s.gamesPlayerOne}-${s.gamesPlayerTwo}(${Math.min(s.tiePlayerOne, s.tiePlayerTwo)})`;
      }
      return `${s.gamesPlayerOne}-${s.gamesPlayerTwo}`;
    })
    .join(', ');
}

function isEliminationFormat(format: string): boolean {
  return format === 'SINGLE_ELIMINATION' || format === 'DOUBLE_ELIMINATION';
}

function isAuxiliaryMatch(stageName: string, match: GraphMatch): boolean {
  const name = (stageName || '').toLowerCase();
  if (name.includes('tercer') || name.includes('3er') || name.includes('consolac')) {
    return true;
  }
  if (match.bracketSide && match.bracketSide.toUpperCase() === 'THIRD_PLACE') {
    return true;
  }
  if (match.bracketSide && match.bracketSide.toUpperCase() === 'LOSERS') {
    return true;
  }
  return false;
}

@Injectable()
export class TournamentSummaryService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly stagesService: StagesService,
    private readonly standingsService: StandingsService,
    @Optional()
    private readonly storageService?: StorageService,
  ) {}

  private resolveMediaUrl(value: string | null | undefined): string | null {
    if (!value) return null;
    if (this.storageService) {
      return this.storageService.resolvePublicUrl(value);
    }
    return value;
  }

  private toPodiumEntry(
    par: Participation | undefined,
  ): TournamentSummaryPodiumEntry | null {
    if (!par) return null;
    const players: TournamentSummaryPlayerInfo[] = par.player
      ? [
          {
            profileKey: par.player.profileKey,
            fullName: `${par.player.firstName} ${par.player.firstLastname}`.trim(),
            photoUrl: this.resolveMediaUrl(par.player.photoOne),
          },
        ]
      : (par.double?.playerDoubles ?? [])
          .filter((pd) => Boolean(pd.player))
          .map((pd) => ({
            profileKey: pd.player.profileKey,
            fullName: `${pd.player.firstName} ${pd.player.firstLastname}`.trim(),
            photoUrl: this.resolveMediaUrl(pd.player.photoOne),
          }));

    return {
      participationKey: par.partKey,
      label: formatParticipationLabel(par),
      players,
    };
  }

  async getTournamentSummary(tourKey: number): Promise<TournamentSummaryResponse> {
    const tour = await this.dataSource
      .getRepository(Tournament)
      .createQueryBuilder('tournament')
      .leftJoinAndSelect('tournament.tennisCategory', 'category')
      .where('tournament.tourKey = :tourKey', { tourKey })
      .getOne();

    if (!tour) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const participations = await this.dataSource
      .getRepository(Participation)
      .createQueryBuilder('part')
      .leftJoinAndSelect('part.player', 'player')
      .leftJoinAndSelect('part.double', 'double')
      .leftJoinAndSelect('double.playerDoubles', 'pd')
      .leftJoinAndSelect('pd.player', 'pdPlayer')
      .where('part.tournament_tourKey = :tourKey', { tourKey })
      .orderBy('part.partKey', 'ASC')
      .getMany();

    const parByKey = new Map<number, Participation>();
    for (const p of participations ?? []) {
      parByKey.set(p.partKey, p);
    }

    const graph = await this.stagesService.getTournamentGraph(tourKey);
    const stages = (graph.stages ?? []) as GraphStage[];

    let totalScheduledMatches = 0;
    let matchesPlayed = 0;
    let matchesPending = 0;
    let walkovers = 0;
    let retirements = 0;
    let totalSets = 0;
    let totalGames = 0;

    interface CandidateMatch {
      match: GraphMatch;
      stageName: string;
      setsCount: number;
      tieBreaksCount: number;
      totalGamesDiff: number;
      lastSetDiff: number;
    }

    const closestCandidates: CandidateMatch[] = [];
    const seenMatchKeys = new Set<number>();

    for (const stage of stages) {
      for (const m of stage.matches ?? []) {
        if (seenMatchKeys.has(m.matchKey)) continue;
        seenMatchKeys.add(m.matchKey);

        if (m.isBye || m.status === 'BYE') continue;
        totalScheduledMatches += 1;

        const isTerminal = TERMINAL_MATCH_STATUSES.has(m.status);
        if (isTerminal) {
          matchesPlayed += 1;
          if (m.status === 'WALKOVER' || m.isWalkover) walkovers += 1;
          if (m.status === 'RETIRED' || m.isRetired) retirements += 1;
        } else if (
          m.status === 'PENDING' ||
          m.status === 'SCHEDULED' ||
          m.status === 'IN_PROGRESS'
        ) {
          matchesPending += 1;
        }

        const sets = [...(m.sets ?? [])].sort((a, b) => a.setNumber - b.setNumber);
        if (isTerminal && sets.length > 0) {
          totalSets += sets.length;
          let atpGames1 = 0;
          let atpGames2 = 0;
          let tieBreaksCount = 0;

          for (const s of sets) {
            totalGames += (s.gamesPlayerOne ?? 0) + (s.gamesPlayerTwo ?? 0);
            if (s.tieBreak || s.superTieBreak) tieBreaksCount += 1;

            if (s.superTieBreak) {
              const g1 = s.gamesPlayerOne ?? 0;
              const g2 = s.gamesPlayerTwo ?? 0;
              const t1 = s.tiePlayerOne ?? 0;
              const t2 = s.tiePlayerTwo ?? 0;
              if (g1 > g2 || (g1 === g2 && t1 > t2)) {
                atpGames1 += 1;
              } else if (g2 > g1 || (g1 === g2 && t2 > t1)) {
                atpGames2 += 1;
              }
            } else {
              atpGames1 += s.gamesPlayerOne ?? 0;
              atpGames2 += s.gamesPlayerTwo ?? 0;
            }
          }

          const hasBothSlots =
            m.slots?.[0]?.participationKey != null &&
            m.slots?.[1]?.participationKey != null;
          if (hasBothSlots && (m.status === 'COMPLETED' || m.status === 'RETIRED')) {
            const last = sets[sets.length - 1];
            const gDiff = Math.abs((last.gamesPlayerOne ?? 0) - (last.gamesPlayerTwo ?? 0));
            const lastSetDiff =
              gDiff === 0 && (last.tieBreak || last.superTieBreak)
                ? Math.abs((last.tiePlayerOne ?? 0) - (last.tiePlayerTwo ?? 0))
                : gDiff;

            closestCandidates.push({
              match: m,
              stageName: stage.stageName,
              setsCount: sets.length,
              tieBreaksCount,
              totalGamesDiff: Math.abs(atpGames1 - atpGames2),
              lastSetDiff,
            });
          }
        }
      }
    }

    closestCandidates.sort((a, b) => {
      if (b.setsCount !== a.setsCount) return b.setsCount - a.setsCount;
      if (b.tieBreaksCount !== a.tieBreaksCount) {
        return b.tieBreaksCount - a.tieBreaksCount;
      }
      if (a.totalGamesDiff !== b.totalGamesDiff) {
        return a.totalGamesDiff - b.totalGamesDiff;
      }
      if (a.lastSetDiff !== b.lastSetDiff) return a.lastSetDiff - b.lastSetDiff;
      if (b.match.roundNumber !== a.match.roundNumber) {
        return b.match.roundNumber - a.match.roundNumber;
      }
      return b.match.matchKey - a.match.matchKey;
    });

    let closestMatch: TournamentSummaryClosestMatch | null = null;
    if (closestCandidates.length > 0) {
      const top = closestCandidates[0];
      const slot1 = top.match.slots?.[0];
      const slot2 = top.match.slots?.[1];
      const winnerLabel =
        top.match.winnerParticipationKey != null
          ? slot1?.participationKey === top.match.winnerParticipationKey
            ? slot1.label
            : slot2?.participationKey === top.match.winnerParticipationKey
              ? slot2.label
              : null
          : null;
      const baseScore = formatScore(top.match.sets);
      closestMatch = {
        matchKey: top.match.matchKey,
        stageName: top.stageName,
        roundNumber: top.match.roundNumber,
        slot1Label: slot1?.label || 'Por definir',
        slot2Label: slot2?.label || 'Por definir',
        winnerLabel,
        scoreFormatted: top.match.isRetired ? `${baseScore} (Ret.)` : baseScore,
        setsCount: top.setsCount,
        tieBreaksCount: top.tieBreaksCount,
        totalGamesDiff: top.totalGamesDiff,
        isRetired: Boolean(top.match.isRetired),
      };
    }

    // Podium determination (RN-7)
    let podiumSource: 'ELIMINATION_FINAL' | 'STANDINGS' | 'PENDING' = 'PENDING';
    let champion: TournamentSummaryPodiumEntry | null = null;
    let runnerUp: TournamentSummaryPodiumEntry | null = null;

    const elimStages: GraphStage[] = stages
      .filter((s) => s.parentStageKey == null && isEliminationFormat(s.format))
      .sort((a, b) => (a.stageOrder ?? 0) - (b.stageOrder ?? 0));

    if (elimStages.length > 0) {
      const mainStage = elimStages[elimStages.length - 1];
      const mainMatches = (mainStage.matches ?? []).filter(
        (m) => !m.isBye && m.status !== 'BYE' && !isAuxiliaryMatch(mainStage.stageName, m),
      );
      if (mainMatches.length > 0) {
        const maxRound = Math.max(...mainMatches.map((m) => m.roundNumber));
        const finalMatches = mainMatches
          .filter((m) => m.roundNumber === maxRound)
          .sort((a, b) => a.matchOrder - b.matchOrder || a.matchKey - b.matchKey);
        const finalMatch = finalMatches[0];
        if (
          finalMatch &&
          TERMINAL_MATCH_STATUSES.has(finalMatch.status) &&
          finalMatch.winnerParticipationKey != null
        ) {
          const loserSlot = (finalMatch.slots ?? []).find(
            (sl) =>
              sl.participationKey != null &&
              sl.participationKey !== finalMatch.winnerParticipationKey,
          );
          champion = this.toPodiumEntry(parByKey.get(finalMatch.winnerParticipationKey));
          runnerUp = loserSlot?.participationKey
            ? this.toPodiumEntry(parByKey.get(loserSlot.participationKey))
            : null;
          if (champion) {
            podiumSource = 'ELIMINATION_FINAL';
          }
        }
      }
    } else if (
      matchesPlayed > 0 &&
      (tour.status === 'COMPLETED' || matchesPending === 0)
    ) {
      const global = await this.standingsService.getGlobalStandings(tourKey, {});
      const rows = global?.rows ?? [];
      if (rows.length > 0) {
        champion = this.toPodiumEntry(parByKey.get(rows[0].participationKey));
        runnerUp =
          rows.length > 1
            ? this.toPodiumEntry(parByKey.get(rows[1].participationKey))
            : null;
        if (champion) {
          podiumSource = 'STANDINGS';
        }
      }
    }

    const logo = tour.logo?.trim() || DEFAULT_TOURNAMENT_LOGO;
    const sponsorImage = tour.sponsorImage?.trim() || null;

    return {
      tournament: {
        tourKey: tour.tourKey,
        tourName: tour.tourName,
        status: tour.status,
        modality: tour.modality,
        categoryName: tour.tennisCategory?.categoryName ?? null,
        startDate: tour.startDate ? new Date(tour.startDate).toISOString() : null,
        endDate: tour.endDate ? new Date(tour.endDate).toISOString() : null,
        logo,
        logoUrl: this.resolveMediaUrl(logo),
        sponsorImage,
        sponsorImageUrl: this.resolveMediaUrl(sponsorImage),
        primaryColor: (tour.primaryColor || DEFAULT_TOURNAMENT_PRIMARY_COLOR).toUpperCase(),
        secondaryColor: tour.secondaryColor ? tour.secondaryColor.toUpperCase() : null,
        tertiaryColor: tour.tertiaryColor ? tour.tertiaryColor.toUpperCase() : null,
      },
      isPreliminary: tour.status !== 'COMPLETED' || podiumSource === 'PENDING',
      participantsCount: participations.length,
      totals: {
        totalScheduledMatches,
        matchesPlayed,
        matchesPending,
        walkovers,
        retirements,
        totalSets,
        totalGames,
      },
      podiumSource,
      champion,
      runnerUp,
      closestMatch,
    };
  }
}
