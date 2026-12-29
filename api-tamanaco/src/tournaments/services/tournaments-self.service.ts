import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { StorageService } from '../../storage/services/storage.service';
import { Participation } from '../entities/participation.entity';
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
}
