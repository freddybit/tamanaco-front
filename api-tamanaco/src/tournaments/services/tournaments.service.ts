import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import type { MediaPurpose } from '../../storage/entities/media-object.entity';
import { StorageService } from '../../storage/services/storage.service';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { UpdateTournamentDto } from '../dto/update-tournament.dto';
import { TournamentsQueryDto } from '../dto/tournaments-query.dto';
import { TournamentRepository } from '../repositories/tournament.repository';
import { Tournament } from '../entities/tournament.entity';
import { Match } from '../entities/match.entity';
import { roundMoney } from '../../payments/utils/money.util';
import { mapPgError } from '../../payments/utils/pg-error.util';
import {
  DEFAULT_TOURNAMENT_LOGO,
  DEFAULT_TOURNAMENT_PRIMARY_COLOR,
  TERMINAL_MATCH_STATUSES,
} from '../interfaces/tournament.interfaces';
import {
  formatParticipationLabel,
  formatPlayerShortName,
  getPlayerRankingInCategory,
  latestDelinquencyStatus,
  latestMatchStatusName,
} from '../utils/tournament-helpers.util';

type TournamentImageField = 'logo' | 'banner' | 'sponsorImage';

const TOURNAMENT_IMAGE_FIELDS: Array<{
  field: TournamentImageField;
  purpose: MediaPurpose;
}> = [
  { field: 'logo', purpose: 'tournament-logo' },
  { field: 'banner', purpose: 'tournament-banner' },
  { field: 'sponsorImage', purpose: 'tournament-sponsor' },
];

@Injectable()
export class TournamentsService {
  constructor(
    private readonly tournamentRepository: TournamentRepository,
    @InjectRepository(Match)
    private readonly matchRepository: Repository<Match>,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly storageService?: StorageService,
  ) {}

  private assertDateRange(startDate?: Date | null, endDate?: Date | null): void {
    if (startDate && endDate && new Date(endDate).getTime() < new Date(startDate).getTime()) {
      throw new BadRequestException(
        'La fecha de cierre no puede ser anterior a la fecha de inicio.',
      );
    }
  }

  private resolveMediaUrl(value: string | null | undefined): string | null {
    if (!value) return null;
    if (this.storageService) {
      return this.storageService.resolvePublicUrl(value);
    }
    return value;
  }

  private isManagedKey(value: string | null | undefined): value is string {
    return Boolean(this.storageService?.isManagedObjectKey(value));
  }

  private mapSummary(t: Tournament) {
    const logo = t.logo?.trim() || DEFAULT_TOURNAMENT_LOGO;
    const banner = t.banner?.trim() || null;
    const sponsorImage = t.sponsorImage?.trim() || null;
    const primaryColor = (t.primaryColor || DEFAULT_TOURNAMENT_PRIMARY_COLOR).toUpperCase();
    const secondaryColor = t.secondaryColor ? t.secondaryColor.toUpperCase() : null;
    const tertiaryColor = t.tertiaryColor ? t.tertiaryColor.toUpperCase() : null;

    return {
      tourKey: t.tourKey,
      tourName: t.tourName,
      tourDescription: t.tourDescription,
      startDate: t.startDate,
      endDate: t.endDate,
      status: t.status,
      modality: t.modality,
      defaultFee: roundMoney(t.defaultFee ?? 0),
      logo,
      banner,
      sponsorImage,
      logoUrl: this.resolveMediaUrl(logo),
      bannerUrl: this.resolveMediaUrl(banner),
      sponsorImageUrl: this.resolveMediaUrl(sponsorImage),
      primaryColor,
      secondaryColor,
      tertiaryColor,
      tennisCategory_catKey: t.tennisCategory_catKey,
      tennisCategory: t.tennisCategory
        ? {
            catKey: t.tennisCategory.catKey,
            categoryName: t.tennisCategory.categoryName,
          }
        : null,
      participantsCount: t.participations?.length ?? 0,
      stagesCount: (t.TournamentStages ?? []).filter(
        (s) => s.tournamentStage_tournamentStageKey == null,
      ).length,
    };
  }

  private mapDetail(t: Tournament) {
    const base = this.mapSummary(t);
    const participations = (t.participations ?? []).map((p) => {
      const playerList = p.player
        ? [p.player]
        : (p.double?.playerDoubles ?? [])
            .map((pd) => pd.player)
            .filter((pl): pl is NonNullable<typeof pl> => Boolean(pl));

      return {
        partKey: p.partKey,
        tournament_tourKey: p.tournament_tourKey,
        tournamentAmount: roundMoney(p.tournamentAmount),
        startDate: p.startDate,
        endDate: p.endDate,
        player_profileKey: p.player_profileKey,
        double_doubleKey: p.double_doubleKey,
        label: formatParticipationLabel(p),
        players: playerList.map((pl) => ({
          profileKey: pl.profileKey,
          fullName: formatPlayerShortName(pl),
          docNumber: pl.identityDocument?.docNumber ?? null,
          delinquencyStatus: latestDelinquencyStatus(pl),
          rankingPosition: getPlayerRankingInCategory(pl, t.tennisCategory_catKey),
        })),
        charges: (p.charges ?? []).map((ch) => ({
          chargeKey: ch.chargeKey,
          account_accountKey: ch.account_accountKey,
          chargeAmount: roundMoney(ch.chargeAmount),
          paidAmount: roundMoney(ch.paidAmount),
          balanceRemaining: roundMoney(ch.balanceRemaining),
          chargeStatus: ch.chargeStatus,
        })),
      };
    });

    return {
      ...base,
      participations,
    };
  }

  async create(dto: CreateTournamentDto, actor?: AuthUserDto) {
    this.assertDateRange(dto.startDate, dto.endDate);
    const logo = dto.logo?.trim();
    if (!logo) {
      throw new BadRequestException('El logo del torneo es obligatorio.');
    }
    const primaryColor = (dto.primaryColor ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR)
      .trim()
      .toUpperCase();

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let savedTourKey: number;
    try {
      const entity = queryRunner.manager.create(Tournament, {
        tourName: dto.tourName.trim(),
        tourDescription: dto.tourDescription?.trim() || null,
        startDate: dto.startDate ?? null,
        endDate: dto.endDate ?? null,
        status: dto.status ?? 'DRAFT',
        modality: dto.modality,
        defaultFee: roundMoney(dto.defaultFee ?? 0),
        logo,
        banner: dto.banner?.trim() || null,
        sponsorImage: dto.sponsorImage?.trim() || null,
        primaryColor,
        secondaryColor: dto.secondaryColor?.trim().toUpperCase() || null,
        tertiaryColor: dto.tertiaryColor?.trim().toUpperCase() || null,
        tennisCategory_catKey: dto.categoryKey,
      });
      const saved = await queryRunner.manager.save(Tournament, entity);
      savedTourKey = saved.tourKey;

      if (this.storageService) {
        for (const { field, purpose } of TOURNAMENT_IMAGE_FIELDS) {
          const val = saved[field];
          if (this.isManagedKey(val)) {
            await this.storageService.confirmObjectWithRunner(queryRunner, {
              objectKey: val.trim(),
              purpose,
              entityType: 'tournament',
              entityKey: saved.tourKey,
              actor,
            });
          }
        }
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al crear el torneo');
    } finally {
      await queryRunner.release();
    }

    return await this.findOne(savedTourKey!);
  }

  async findAll(filters?: TournamentsQueryDto) {
    const items = await this.tournamentRepository.findAll(filters);
    return items.map((t) => this.mapSummary(t));
  }

  async findOne(tourKey: number) {
    const tournament = await this.tournamentRepository.findById(tourKey);
    if (!tournament) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }
    return this.mapDetail(tournament);
  }

  async update(tourKey: number, dto: UpdateTournamentDto, actor?: AuthUserDto) {
    const existing = await this.tournamentRepository.findById(tourKey);
    if (!existing) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const nextStart = dto.startDate !== undefined ? dto.startDate : existing.startDate;
    const nextEnd = dto.endDate !== undefined ? dto.endDate : existing.endDate;
    this.assertDateRange(nextStart, nextEnd);

    if (
      dto.modality !== undefined &&
      dto.modality !== existing.modality &&
      (existing.participations?.length ?? 0) > 0
    ) {
      throw new ConflictException(
        'No se puede cambiar la modalidad de un torneo que ya tiene inscripciones.',
      );
    }

    const scalarPatch: Partial<Tournament> = {};
    if (dto.tourName !== undefined) scalarPatch.tourName = dto.tourName.trim();
    if (dto.tourDescription !== undefined) {
      scalarPatch.tourDescription = dto.tourDescription?.trim() || null;
    }
    if (dto.startDate !== undefined) scalarPatch.startDate = dto.startDate;
    if (dto.endDate !== undefined) scalarPatch.endDate = dto.endDate;
    if (dto.status !== undefined) scalarPatch.status = dto.status;
    if (dto.modality !== undefined) scalarPatch.modality = dto.modality;
    if (dto.defaultFee !== undefined) scalarPatch.defaultFee = roundMoney(dto.defaultFee);
    if (dto.categoryKey !== undefined) scalarPatch.tennisCategory_catKey = dto.categoryKey;

    if (dto.logo !== undefined) {
      const cleanedLogo = dto.logo?.trim();
      if (!cleanedLogo) {
        throw new BadRequestException('El logo del torneo no puede quedar vacío.');
      }
      scalarPatch.logo = cleanedLogo;
    }
    if (dto.banner !== undefined) {
      scalarPatch.banner = dto.banner?.trim() || null;
    }
    if (dto.sponsorImage !== undefined) {
      scalarPatch.sponsorImage = dto.sponsorImage?.trim() || null;
    }
    if (dto.primaryColor !== undefined) {
      const cleanedPrimary = dto.primaryColor?.trim().toUpperCase();
      if (!cleanedPrimary) {
        throw new BadRequestException('primaryColor no puede quedar vacío.');
      }
      scalarPatch.primaryColor = cleanedPrimary;
    }
    if (dto.secondaryColor !== undefined) {
      scalarPatch.secondaryColor = dto.secondaryColor?.trim().toUpperCase() || null;
    }
    if (dto.tertiaryColor !== undefined) {
      scalarPatch.tertiaryColor = dto.tertiaryColor?.trim().toUpperCase() || null;
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    const keysToDeletePostCommit: string[] = [];

    try {
      if (Object.keys(scalarPatch).length > 0) {
        await queryRunner.manager.update(Tournament, { tourKey }, scalarPatch);
      }

      if (this.storageService) {
        const nextValues: Record<TournamentImageField, string | null> = {
          logo: dto.logo !== undefined ? (scalarPatch.logo ?? null) : (existing.logo ?? null),
          banner:
            dto.banner !== undefined
              ? (scalarPatch.banner ?? null)
              : (existing.banner ?? null),
          sponsorImage:
            dto.sponsorImage !== undefined
              ? (scalarPatch.sponsorImage ?? null)
              : (existing.sponsorImage ?? null),
        };
        const prevValues: Record<TournamentImageField, string | null> = {
          logo: existing.logo ?? null,
          banner: existing.banner ?? null,
          sponsorImage: existing.sponsorImage ?? null,
        };

        const nextManagedSet = new Set(
          Object.values(nextValues)
            .filter((k): k is string => this.isManagedKey(k))
            .map((k) => k.trim()),
        );
        const prevManagedSet = new Set(
          Object.values(prevValues)
            .filter((k): k is string => this.isManagedKey(k))
            .map((k) => k.trim()),
        );

        const confirmedThisTx = new Set<string>();
        for (const { field, purpose } of TOURNAMENT_IMAGE_FIELDS) {
          const nextKey = nextValues[field];
          if (
            this.isManagedKey(nextKey) &&
            !prevManagedSet.has(nextKey.trim()) &&
            !confirmedThisTx.has(nextKey.trim())
          ) {
            await this.storageService.confirmObjectWithRunner(queryRunner, {
              objectKey: nextKey.trim(),
              purpose,
              entityType: 'tournament',
              entityKey: tourKey,
              actor,
            });
            confirmedThisTx.add(nextKey.trim());
          }
        }

        for (const prevKey of prevManagedSet) {
          if (!nextManagedSet.has(prevKey)) {
            await this.storageService.markPendingDeleteWithRunner(
              queryRunner,
              prevKey,
            );
            keysToDeletePostCommit.push(prevKey);
          }
        }
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al actualizar el torneo');
    } finally {
      await queryRunner.release();
    }

    if (this.storageService && keysToDeletePostCommit.length > 0) {
      await this.storageService.deleteObjectsBestEffort(keysToDeletePostCommit);
    }

    return await this.findOne(tourKey);
  }

  async remove(tourKey: number) {
    const existing = await this.tournamentRepository.findById(tourKey);
    if (!existing) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const matches = await this.matchRepository.find({
      where: { tournamentStage: { tournament_tourKey: tourKey } },
      relations: { recordStatusMatches: { matchStatus: true } },
    });
    const hasPlayedMatch = matches.some((m) => {
      const st = latestMatchStatusName(m.recordStatusMatches);
      return TERMINAL_MATCH_STATUSES.has(st) && st !== 'BYE';
    });
    if (hasPlayedMatch) {
      throw new ConflictException(
        `El torneo #${tourKey} tiene partidos finalizados y no puede eliminarse.`,
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    const keysToDeletePostCommit: string[] = [];

    try {
      if (this.storageService) {
        const managedKeys = Array.from(
          new Set(
            [existing.logo, existing.banner, existing.sponsorImage]
              .filter((k): k is string => this.isManagedKey(k))
              .map((k) => k.trim()),
          ),
        );
        for (const key of managedKeys) {
          await this.storageService.markPendingDeleteWithRunner(queryRunner, key);
          keysToDeletePostCommit.push(key);
        }
      }

      await queryRunner.manager.delete(Tournament, { tourKey });
      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al eliminar el torneo');
    } finally {
      await queryRunner.release();
    }

    if (this.storageService && keysToDeletePostCommit.length > 0) {
      await this.storageService.deleteObjectsBestEffort(keysToDeletePostCommit);
    }

    return { message: `Torneo #${tourKey} eliminado exitosamente` };
  }
}
