import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { StorageService } from '../../storage/services/storage.service';
import { Participation } from '../entities/participation.entity';
import { Tournament } from '../entities/tournament.entity';
import { TournamentsQueryDto } from '../dto/tournaments-query.dto';
import { StagesService } from './stages.service';
import { StandingsService } from './standings.service';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import {
  DEFAULT_TOURNAMENT_LOGO,
  DEFAULT_TOURNAMENT_PRIMARY_COLOR,
} from '../interfaces/tournament.interfaces';
import { formatParticipationLabel } from '../utils/tournament-helpers.util';

@Injectable()
export class TournamentsSelfService {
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

  async findMyParticipationKeyInTournament(
    user: AuthUserDto,
    tourKey: number,
  ): Promise<number> {
    if (user.playerKey == null) {
      throw new ForbiddenException(
        'Tu cuenta no está vinculada a un jugador inscrito.',
      );
    }

    const row = await this.dataSource
      .getRepository(Participation)
      .createQueryBuilder('part')
      .select(['part.partKey'])
      .where('part.tournament_tourKey = :tourKey', { tourKey })
      .andWhere(
        `(part.player_profileKey = :playerKey OR EXISTS (SELECT 1 FROM playerdouble pd_filter WHERE pd_filter.double_doublekey = part.double_doublekey AND pd_filter.player_profilekey = :playerKey))`,
        { playerKey: user.playerKey },
      )
      .getOne();

    if (!row) {
      throw new ForbiddenException(
        'No tienes permiso para acceder a datos o reportes de un torneo en el que no participas.',
      );
    }
    return row.partKey;
  }

  async assertPlayerEnrolledInTournament(
    user: AuthUserDto,
    tourKey: number,
  ): Promise<void> {
    await this.findMyParticipationKeyInTournament(user, tourKey);
  }

  async getMyTournaments(user: AuthUserDto) {
    if (user.playerKey == null) {
      return [];
    }

    const participations = await this.dataSource
      .getRepository(Participation)
      .createQueryBuilder('part')
      .leftJoinAndSelect('part.tournament', 'tournament')
      .leftJoinAndSelect('tournament.tennisCategory', 'category')
      .leftJoinAndSelect('part.player', 'player')
      .leftJoinAndSelect('part.double', 'double')
      .leftJoinAndSelect('double.playerDoubles', 'pd')
      .leftJoinAndSelect('pd.player', 'pdPlayer')
      .where(
        `(part.player_profileKey = :playerKey OR EXISTS (SELECT 1 FROM playerdouble pd_filter WHERE pd_filter.double_doublekey = part.double_doublekey AND pd_filter.player_profilekey = :playerKey))`,
        { playerKey: user.playerKey },
      )
      .orderBy('tournament.startDate', 'DESC')
      .getMany();

    const uniqueTours = new Map<number, Participation>();
    for (const p of participations) {
      if (!uniqueTours.has(p.tournament_tourKey)) {
        uniqueTours.set(p.tournament_tourKey, p);
      }
    }

    const views: Array<Record<string, any>> = [];
    for (const [tourKey, myPart] of uniqueTours.entries()) {
      const tour = myPart.tournament;
      const graph = await this.stagesService.getTournamentGraph(tourKey);

      const standingsByStage: Array<Record<string, any>> = [];
      for (const stage of graph.stages) {
        if (
          stage.parentStageKey == null &&
          (stage.format === 'ROUND_ROBIN' || stage.format === 'SWISS')
        ) {
          const st = await this.standingsService.getStageStandings(
            tourKey,
            stage.tournamentStageKey,
          );
          standingsByStage.push(st);
        }
      }

      const logo = tour.logo?.trim() || DEFAULT_TOURNAMENT_LOGO;
      const banner = tour.banner?.trim() || null;
      const sponsorImage = tour.sponsorImage?.trim() || null;
      const primaryColor = (tour.primaryColor || DEFAULT_TOURNAMENT_PRIMARY_COLOR).toUpperCase();
      const secondaryColor = tour.secondaryColor ? tour.secondaryColor.toUpperCase() : null;
      const tertiaryColor = tour.tertiaryColor ? tour.tertiaryColor.toUpperCase() : null;

      views.push({
        tourKey,
        tourName: tour.tourName,
        tourDescription: tour.tourDescription,
        status: tour.status,
        modality: tour.modality,
        startDate: tour.startDate,
        endDate: tour.endDate,
        logo,
        banner,
        sponsorImage,
        logoUrl: this.resolveMediaUrl(logo),
        bannerUrl: this.resolveMediaUrl(banner),
        sponsorImageUrl: this.resolveMediaUrl(sponsorImage),
        primaryColor,
        secondaryColor,
        tertiaryColor,
        categoryName: tour.tennisCategory?.categoryName ?? null,
        myParticipationKey: myPart.partKey,
        myLabel: formatParticipationLabel(myPart),
        stages: graph.stages,
        links: graph.links,
        standings: standingsByStage,
      });
    }

    return views;
  }

  private mapPortalTournamentSummary(
    tour: Tournament,
    myPart?: Participation | null,
    participantsCount = 0,
  ) {
    const logo = tour.logo?.trim() || DEFAULT_TOURNAMENT_LOGO;
    const banner = tour.banner?.trim() || null;
    const sponsorImage = tour.sponsorImage?.trim() || null;
    return {
      tourKey: tour.tourKey,
      tourName: tour.tourName,
      tourDescription: tour.tourDescription ?? null,
      status: tour.status,
      modality: tour.modality,
      startDate: tour.startDate ?? null,
      endDate: tour.endDate ?? null,
      logo,
      banner,
      sponsorImage,
      logoUrl: this.resolveMediaUrl(logo),
      bannerUrl: this.resolveMediaUrl(banner),
      sponsorImageUrl: this.resolveMediaUrl(sponsorImage),
      primaryColor: (tour.primaryColor || DEFAULT_TOURNAMENT_PRIMARY_COLOR).toUpperCase(),
      secondaryColor: tour.secondaryColor ? tour.secondaryColor.toUpperCase() : null,
      tertiaryColor: tour.tertiaryColor ? tour.tertiaryColor.toUpperCase() : null,
      categoryName: tour.tennisCategory?.categoryName ?? null,
      participantsCount,
      isEnrolled: Boolean(myPart),
      myParticipationKey: myPart?.partKey ?? null,
      myLabel: myPart ? formatParticipationLabel(myPart) : null,
    };
  }

  private async countParticipantsByTourKeys(tourKeys: number[]): Promise<Map<number, number>> {
    const counts = new Map<number, number>();
    if (tourKeys.length === 0) return counts;
    const rows: Array<{ tourkey: string | number; cnt: string | number }> = await this.dataSource
      .getRepository(Participation)
      .createQueryBuilder('part')
      .select('part.tournament_tourKey', 'tourkey')
      .addSelect('COUNT(part.partKey)', 'cnt')
      .where('part.tournament_tourKey IN (:...tourKeys)', { tourKeys })
      .groupBy('part.tournament_tourKey')
      .getRawMany();

    for (const r of rows) {
      counts.set(Number(r.tourkey), Number(r.cnt));
    }
    return counts;
  }

  async getMyTournamentsSummary(user: AuthUserDto) {
    if (user.playerKey == null) {
      return [];
    }

    const participations = await this.dataSource
      .getRepository(Participation)
      .createQueryBuilder('part')
      .leftJoinAndSelect('part.tournament', 'tournament')
      .leftJoinAndSelect('tournament.tennisCategory', 'category')
      .leftJoinAndSelect('part.player', 'player')
      .leftJoinAndSelect('part.double', 'double')
      .leftJoinAndSelect('double.playerDoubles', 'pd')
      .leftJoinAndSelect('pd.player', 'pdPlayer')
      .where(
        `(part.player_profileKey = :playerKey OR EXISTS (SELECT 1 FROM playerdouble pd_filter WHERE pd_filter.double_doublekey = part.double_doublekey AND pd_filter.player_profilekey = :playerKey))`,
        { playerKey: user.playerKey },
      )
      .orderBy('tournament.startDate', 'DESC')
      .getMany();

    const uniqueTours = new Map<number, Participation>();
    for (const p of participations) {
      if (!uniqueTours.has(p.tournament_tourKey)) {
        uniqueTours.set(p.tournament_tourKey, p);
      }
    }

    const counts = await this.countParticipantsByTourKeys([...uniqueTours.keys()]);
    return [...uniqueTours.values()].map((p) =>
      this.mapPortalTournamentSummary(p.tournament, p, counts.get(p.tournament_tourKey) ?? 0),
    );
  }

  async getExploreTournaments(user: AuthUserDto, filters?: TournamentsQueryDto) {
    const qb = this.dataSource
      .getRepository(Tournament)
      .createQueryBuilder('tournament')
      .leftJoinAndSelect('tournament.tennisCategory', 'category');

    if (user.playerKey != null) {
      qb.andWhere(
        `NOT EXISTS (
          SELECT 1 FROM participation p_ex
          WHERE p_ex.tournament_tourkey = tournament.tourKey
            AND (
              p_ex.player_profilekey = :playerKey
              OR EXISTS (
                SELECT 1 FROM playerdouble pd_ex
                WHERE pd_ex.double_doublekey = p_ex.double_doublekey
                  AND pd_ex.player_profilekey = :playerKey
              )
            )
        )`,
        { playerKey: user.playerKey },
      );
    }

    if (filters?.status) {
      qb.andWhere('tournament.status = :status', { status: filters.status });
    }
    if (filters?.modality) {
      qb.andWhere('tournament.modality = :modality', { modality: filters.modality });
    }
    if (filters?.categoryKey) {
      qb.andWhere('tournament.tennisCategory_catKey = :categoryKey', {
        categoryKey: filters.categoryKey,
      });
    }
    if (filters?.search?.trim()) {
      qb.andWhere('LOWER(tournament.tourName) LIKE :search', {
        search: `%${filters.search.trim().toLowerCase()}%`,
      });
    }

    const tours = await qb.orderBy('tournament.startDate', 'DESC').getMany();
    const counts = await this.countParticipantsByTourKeys(tours.map((t) => t.tourKey));
    return tours.map((t) =>
      this.mapPortalTournamentSummary(t, null, counts.get(t.tourKey) ?? 0),
    );
  }

  async getPortalTournamentDetail(user: AuthUserDto, tourKey: number) {
    const tour = await this.dataSource
      .getRepository(Tournament)
      .createQueryBuilder('tournament')
      .leftJoinAndSelect('tournament.tennisCategory', 'category')
      .where('tournament.tourKey = :tourKey', { tourKey })
      .getOne();

    if (!tour) {
      throw new NotFoundException(`No se encontró el torneo #${tourKey}.`);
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

    let myPart: Participation | null = null;
    if (user.playerKey != null) {
      myPart =
        participations.find(
          (p) =>
            p.player_profileKey === user.playerKey ||
            (p.double?.playerDoubles ?? []).some(
              (pd) => pd.player_profileKey === user.playerKey,
            ),
        ) ?? null;
    }

    // Strict portal sanitization: NO delinquencyStatus, charges, tournamentAmount, docNumber, emails, phones
    const sanitizedParticipations = participations.map((p) => {
      const players = p.player
        ? [
            {
              profileKey: p.player.profileKey,
              fullName: `${p.player.firstName} ${p.player.firstLastname}`.trim(),
              photoUrl: this.resolveMediaUrl(p.player.photoOne),
            },
          ]
        : (p.double?.playerDoubles ?? [])
            .filter((pd) => pd.player)
            .map((pd) => ({
              profileKey: pd.player.profileKey,
              fullName: `${pd.player.firstName} ${pd.player.firstLastname}`.trim(),
              photoUrl: this.resolveMediaUrl(pd.player.photoOne),
            }));

      return {
        partKey: p.partKey,
        label: formatParticipationLabel(p),
        players,
      };
    });

    const graph = await this.stagesService.getTournamentGraph(tourKey);

    const standingsByStage: Array<Record<string, any>> = [];
    for (const stage of graph.stages) {
      if (
        stage.parentStageKey == null &&
        (stage.format === 'ROUND_ROBIN' || stage.format === 'SWISS')
      ) {
        const st = await this.standingsService.getStageStandings(
          tourKey,
          stage.tournamentStageKey,
        );
        standingsByStage.push(st);
      }
    }

    const globalStandings = await this.standingsService.getGlobalStandings(tourKey, {});

    const myMatches: Array<Record<string, any>> = [];
    if (myPart) {
      for (const st of graph.stages) {
        for (const m of st.matches ?? []) {
          const involvesMe = (m.slots ?? []).some(
            (sl) => sl.participationKey === myPart!.partKey,
          );
          if (involvesMe) {
            myMatches.push({
              ...m,
              stageName: st.stageName,
              stageFormat: st.format,
            });
          }
        }
      }
    }

    return {
      tournament: this.mapPortalTournamentSummary(tour, myPart, participations.length),
      isEnrolled: Boolean(myPart),
      myParticipationKey: myPart?.partKey ?? null,
      participations: sanitizedParticipations,
      graph,
      standingsByStage,
      globalStandings,
      myMatches,
    };
  }

  async getPortalParticipantStats(user: AuthUserDto, tourKey: number, parKey: number) {
    const stats = await this.standingsService.getParticipantTournamentStats(tourKey, parKey);
    return {
      ...stats,
      players: stats.players.map((pl) => ({
        ...pl,
        docNumber: pl.profileKey === user.playerKey ? pl.docNumber : null,
      })),
    };
  }
}
