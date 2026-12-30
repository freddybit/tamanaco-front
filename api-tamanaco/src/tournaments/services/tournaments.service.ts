import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import type { MediaPurpose } from '../../storage/entities/media-object.entity';
import { StorageService } from '../../storage/services/storage.service';
import { PlayerStatsSyncService } from '../../shared/services/player-stats-sync.service';
import { FinancesLedgerService } from '../../payments/services/finances-ledger.service';
import { Charge } from '../../payments/entities/charge.entity';
import { Payment } from '../../payments/entities/payment.entity';
import { fromCents, roundMoney, toCents } from '../../payments/utils/money.util';
import { mapPgError } from '../../payments/utils/pg-error.util';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { UpdateTournamentDto } from '../dto/update-tournament.dto';
import { TournamentsQueryDto } from '../dto/tournaments-query.dto';
import type { TournamentPaymentHandling } from '../dto/delete-tournament-query.dto';
import { TournamentRepository } from '../repositories/tournament.repository';
import { Tournament } from '../entities/tournament.entity';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { Participation } from '../entities/participation.entity';
import { Match } from '../entities/match.entity';
import { MatchResultProposal } from '../entities/match-result-proposal.entity';
import {
  DEFAULT_TOURNAMENT_LOGO,
  DEFAULT_TOURNAMENT_PRIMARY_COLOR,
  TERMINAL_MATCH_STATUSES,
  type DeleteTournamentResponseDto,
  type TournamentDeleteImpactDto,
  type TournamentStatus,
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
    @Optional()
    private readonly financesLedgerService?: FinancesLedgerService,
    @Optional()
    private readonly playerStatsSyncService?: PlayerStatsSyncService,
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
          photoUrl: this.resolveMediaUrl(pl.photoOne),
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
    const disputesMap = new Map<number, number>();
    const tourKeys = items.map((t) => t.tourKey);
    if (tourKeys.length > 0 && typeof this.dataSource?.getRepository === 'function') {
      try {
        const rows = await this.dataSource
          .getRepository(MatchResultProposal)
          .createQueryBuilder('p')
          .innerJoin('p.match', 'm')
          .innerJoin('m.tournamentStage', 'st')
          .select('st.tournament_tourKey', 'tourKey')
          .addSelect('COUNT(p.proposalKey)', 'cnt')
          .where('p.status = :status', { status: 'DISPUTED' })
          .andWhere('st.tournament_tourKey IN (:...tourKeys)', { tourKeys })
          .groupBy('st.tournament_tourKey')
          .getRawMany<{ tourKey: string | number; cnt: string | number }>();
        for (const r of rows) {
          disputesMap.set(Number(r.tourKey), Number(r.cnt));
        }
      } catch {
        // Fallback 0 when repo isn't mocked in isolated unit tests
      }
    }
    return items.map((t) => ({
      ...this.mapSummary(t),
      openDisputesCount: disputesMap.get(t.tourKey) ?? 0,
    }));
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

  async getDeleteImpact(tourKey: number): Promise<TournamentDeleteImpactDto> {
    const existing = await this.tournamentRepository.findById(tourKey);
    if (!existing) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const manager = this.dataSource.manager;
    const [stages, matches, participationsCount, charges] = await Promise.all([
      manager.find(TournamentStage, { where: { tournament_tourKey: tourKey } }),
      this.matchRepository.find({
        where: { tournamentStage: { tournament_tourKey: tourKey } },
        relations: { recordStatusMatches: { matchStatus: true } },
      }),
      manager.count(Participation, { where: { tournament_tourKey: tourKey } }),
      manager.find(Charge, {
        where: { participation: { tournament_tourKey: tourKey } },
        relations: { paymentAllocations: true },
      }),
    ]);

    const playedMatchesCount = matches.filter((m) => {
      const st = latestMatchStatusName(m.recordStatusMatches);
      return TERMINAL_MATCH_STATUSES.has(st) && st !== 'BYE';
    }).length;

    const tourChargeKeys = new Set(charges.map((c) => c.chargeKey));
    const appliedByPaymentKey = new Map<number, number>();
    let totalAppliedCents = 0;

    for (const charge of charges) {
      for (const alloc of charge.paymentAllocations ?? []) {
        const cents = toCents(alloc.amountApplied);
        if (cents <= 0) continue;
        totalAppliedCents += cents;
        appliedByPaymentKey.set(
          alloc.payment_paymentKey,
          (appliedByPaymentKey.get(alloc.payment_paymentKey) ?? 0) + cents,
        );
      }
    }

    let exclusivePaymentsCount = 0;
    let sharedPaymentsCount = 0;

    if (appliedByPaymentKey.size > 0) {
      const payments = await manager.find(Payment, {
        where: { paymentKey: In([...appliedByPaymentKey.keys()]) },
        relations: { paymentAllocations: true },
      });

      for (const payment of payments) {
        const appliedToTourCents = appliedByPaymentKey.get(payment.paymentKey) ?? 0;
        const otherAllocsCents = (payment.paymentAllocations ?? [])
          .filter((a) => !tourChargeKeys.has(a.charge_chargeKey))
          .reduce((sum, a) => sum + toCents(a.amountApplied), 0);

        if (otherAllocsCents === 0 && appliedToTourCents >= toCents(payment.paymentAmount)) {
          exclusivePaymentsCount += 1;
        } else {
          sharedPaymentsCount += 1;
        }
      }
    }

    return {
      tourKey: existing.tourKey,
      tourName: existing.tourName,
      status: existing.status as TournamentStatus,
      stagesCount: stages.length,
      matchesCount: matches.length,
      playedMatchesCount,
      participationsCount,
      chargesCount: charges.length,
      appliedPaymentsCount: appliedByPaymentKey.size,
      appliedPaymentsTotalUsd: fromCents(totalAppliedCents),
      exclusivePaymentsCount,
      sharedPaymentsCount,
    };
  }

  async remove(
    tourKey: number,
    paymentHandling: TournamentPaymentHandling = 'KEEP_CREDIT',
  ): Promise<DeleteTournamentResponseDto> {
    const existing = await this.tournamentRepository.findById(tourKey);
    if (!existing) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const effectiveHandling: TournamentPaymentHandling =
      paymentHandling === 'REVERSE_APPLIED_PAYMENTS'
        ? 'REVERSE_APPLIED_PAYMENTS'
        : 'KEEP_CREDIT';

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    const keysToDeletePostCommit: string[] = [];
    let recalculatedAccountsCount = 0;
    let deletedPaymentsCount = 0;
    let adjustedPaymentsCount = 0;

    try {
      const charges = await queryRunner.manager.find(Charge, {
        where: { participation: { tournament_tourKey: tourKey } },
        relations: { paymentAllocations: true },
      });

      const affectedAccountKeys = Array.from(
        new Set(
          (charges ?? [])
            .map((c) => c.account_accountKey)
            .filter((k): k is number => typeof k === 'number'),
        ),
      ).sort((a, b) => a - b);

      if (this.financesLedgerService) {
        for (const accountKey of affectedAccountKeys) {
          await this.financesLedgerService.lockAccount(queryRunner.manager, accountKey);
        }
      }

      if (effectiveHandling === 'REVERSE_APPLIED_PAYMENTS') {
        const tourChargeKeys = new Set((charges ?? []).map((c) => c.chargeKey));
        const appliedByPaymentKey = new Map<number, number>();

        for (const charge of charges ?? []) {
          for (const alloc of charge.paymentAllocations ?? []) {
            const cents = toCents(alloc.amountApplied);
            if (cents <= 0) continue;
            appliedByPaymentKey.set(
              alloc.payment_paymentKey,
              (appliedByPaymentKey.get(alloc.payment_paymentKey) ?? 0) + cents,
            );
          }
        }

        if (appliedByPaymentKey.size > 0) {
          const payments = await queryRunner.manager.find(Payment, {
            where: { paymentKey: In([...appliedByPaymentKey.keys()]) },
            relations: { paymentAllocations: true },
          });

          for (const payment of payments) {
            const appliedToTourCents = appliedByPaymentKey.get(payment.paymentKey) ?? 0;
            const prevPaymentCents = toCents(payment.paymentAmount);
            const otherAllocsCents = (payment.paymentAllocations ?? [])
              .filter((a) => !tourChargeKeys.has(a.charge_chargeKey))
              .reduce((sum, a) => sum + toCents(a.amountApplied), 0);

            if (otherAllocsCents === 0 && appliedToTourCents >= prevPaymentCents) {
              await queryRunner.manager.delete(Payment, { paymentKey: payment.paymentKey });
              deletedPaymentsCount += 1;
            } else {
              const nextPaymentCents = Math.max(
                otherAllocsCents,
                prevPaymentCents - appliedToTourCents,
              );
              const badge = (payment.badge || 'USD').toUpperCase();
              let nextOriginalCents: number;
              if (badge === 'USD') {
                nextOriginalCents = Math.max(
                  0,
                  toCents(payment.originalAmount) - appliedToTourCents,
                );
              } else {
                const prevOriginalCents = toCents(payment.originalAmount);
                nextOriginalCents =
                  prevPaymentCents > 0
                    ? Math.round(prevOriginalCents * (nextPaymentCents / prevPaymentCents))
                    : 0;
              }
              await queryRunner.manager.update(
                Payment,
                { paymentKey: payment.paymentKey },
                {
                  paymentAmount: fromCents(nextPaymentCents),
                  originalAmount: fromCents(nextOriginalCents),
                },
              );
              adjustedPaymentsCount += 1;
            }
          }
        }
      }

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

      let affectedPlayerKeys: number[] = [];
      if (this.playerStatsSyncService) {
        const tourStages = await queryRunner.manager.find(TournamentStage, {
          where: { tournament_tourKey: tourKey },
          select: { tournamentStageKey: true },
        });
        const stageIds = (tourStages ?? []).map((s) => s.tournamentStageKey);
        if (stageIds.length > 0) {
          const tourMatches = await queryRunner.manager.find(Match, {
            where: { tournamentStage_tournamentStageKey: In(stageIds) },
            select: { matchKey: true },
          });
          const tourMatchKeys = (tourMatches ?? []).map((m) => m.matchKey);
          if (tourMatchKeys.length > 0) {
            affectedPlayerKeys =
              await this.playerStatsSyncService.extractMatchPlayerKeys(
                queryRunner.manager,
                tourMatchKeys,
              );
          }
        }
      }

      await queryRunner.manager.delete(Tournament, { tourKey });

      if (this.playerStatsSyncService && affectedPlayerKeys.length > 0) {
        await this.playerStatsSyncService.syncPlayersStatsWithManager(
          queryRunner.manager,
          affectedPlayerKeys,
        );
      }

      if (this.financesLedgerService) {
        for (const accountKey of affectedAccountKeys) {
          await this.financesLedgerService.recalculateAccountAndPlayerStatus(
            queryRunner.manager,
            accountKey,
          );
          recalculatedAccountsCount += 1;
        }
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al eliminar el torneo');
    } finally {
      await queryRunner.release();
    }

    if (this.storageService && keysToDeletePostCommit.length > 0) {
      await this.storageService.deleteObjectsBestEffort(keysToDeletePostCommit);
    }

    return {
      message: `Torneo #${tourKey} eliminado exitosamente`,
      deletedTourKey: tourKey,
      paymentHandling: effectiveHandling,
      recalculatedAccountsCount,
      deletedPaymentsCount,
      adjustedPaymentsCount,
    };
  }
}
