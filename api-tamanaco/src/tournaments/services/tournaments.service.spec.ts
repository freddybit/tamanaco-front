import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { StorageService } from '../../storage/services/storage.service';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { UpdateTournamentDto } from '../dto/update-tournament.dto';
import { DeleteTournamentQueryDto } from '../dto/delete-tournament-query.dto';
import { TournamentsService } from './tournaments.service';
import { TournamentRepository } from '../repositories/tournament.repository';
import { Tournament } from '../entities/tournament.entity';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { Participation } from '../entities/participation.entity';
import { Match } from '../entities/match.entity';
import { Charge } from '../../payments/entities/charge.entity';
import { Payment } from '../../payments/entities/payment.entity';
import { FinancesLedgerService } from '../../payments/services/finances-ledger.service';

describe('TournamentsService (SPEC-019 / SPEC-034)', () => {
  let service: TournamentsService;
  let repo: jest.Mocked<TournamentRepository>;
  let matchRepo: jest.Mocked<Repository<Match>>;
  let storageService: jest.Mocked<StorageService>;
  let ledgerService: jest.Mocked<FinancesLedgerService>;
  let queryRunner: any;
  let dataSource: DataSource;

  const actor: AuthUserDto = {
    profileKey: 2,
    email: 'staff@tamanaco.com',
    playerKey: null,
    displayName: 'Staff',
    roles: ['STAFF'],
    permissions: ['tournaments:create', 'tournaments:update', 'storage:upload'],
    player: null,
  };

  const baseTournament = (overrides: Partial<Tournament> = {}): Tournament =>
    new Tournament({
      tourKey: 1,
      tourName: 'Copa Tamanaco',
      tourDescription: 'Torneo anual',
      startDate: new Date('2026-12-20T00:00:00Z'),
      endDate: new Date('2026-12-28T00:00:00Z'),
      status: 'DRAFT',
      modality: 'DOUBLES',
      defaultFee: 50,
      logo: '/images/logos/tamanaco-logo.png',
      banner: null,
      sponsorImage: null,
      primaryColor: '#041162',
      secondaryColor: null,
      tertiaryColor: null,
      tennisCategory_catKey: 2,
      participations: [],
      TournamentStages: [],
      ...overrides,
    });

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      findById: jest.fn(),
      findAll: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    } as unknown as jest.Mocked<TournamentRepository>;

    matchRepo = {
      find: jest.fn().mockResolvedValue([]),
    } as unknown as jest.Mocked<Repository<Match>>;

    storageService = {
      isManagedObjectKey: jest.fn((v: string | null | undefined) => {
        if (!v) return false;
        const trimmed = v.trim();
        return Boolean(
          trimmed &&
            !trimmed.startsWith('/') &&
            !/^https?:\/\//i.test(trimmed) &&
            !trimmed.toLowerCase().startsWith('data:image/'),
        );
      }),
      resolvePublicUrl: jest.fn((v: string | null | undefined) => {
        if (!v) return null;
        const trimmed = v.trim();
        if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) return trimmed;
        return `https://cdn.tamanaco.test/${trimmed}`;
      }),
      confirmObjectWithRunner: jest.fn().mockResolvedValue({}),
      markPendingDeleteWithRunner: jest.fn().mockResolvedValue(undefined),
      deleteObjectsBestEffort: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<StorageService>;

    ledgerService = {
      lockAccount: jest.fn().mockResolvedValue({}),
      recalculateAccountAndPlayerStatus: jest.fn().mockResolvedValue({}),
    } as unknown as jest.Mocked<FinancesLedgerService>;

    queryRunner = {
      isTransactionActive: true,
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager: {
        create: jest.fn((_e, d) => d),
        find: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        save: jest.fn(async (_e, d) => ({ tourKey: 1, ...d })),
        update: jest.fn().mockResolvedValue({ affected: 1 }),
        delete: jest.fn().mockResolvedValue({ affected: 1 }),
      },
    };

    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
      manager: queryRunner.manager,
    } as unknown as DataSource;

    service = new TournamentsService(
      repo,
      matchRepo,
      dataSource,
      storageService,
      ledgerService,
    );
  });

  it('rejects endDate before startDate with 400 BadRequest', async () => {
    await expect(
      service.create({
        tourName: 'Inválido',
        modality: 'SINGLES',
        categoryKey: 1,
        logo: '/images/logos/tamanaco-logo.png',
        startDate: new Date('2026-12-28T00:00:00Z'),
        endDate: new Date('2026-12-20T00:00:00Z'),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a tournament confirming managed NOS keys per purpose and resolving *Url fields', async () => {
    const t = baseTournament({
      logo: 'tournaments/logos/l1.webp',
      banner: 'tournaments/banners/b1.webp',
      sponsorImage: 'tournaments/sponsors/s1.webp',
      primaryColor: '#1E40AF',
      secondaryColor: '#84CC16',
    });
    repo.findById.mockResolvedValue(t);

    const created = await service.create(
      {
        tourName: 'Copa Tamanaco',
        modality: 'DOUBLES',
        categoryKey: 2,
        defaultFee: 50,
        logo: 'tournaments/logos/l1.webp',
        banner: 'tournaments/banners/b1.webp',
        sponsorImage: 'tournaments/sponsors/s1.webp',
        primaryColor: '#1e40af',
        secondaryColor: '#84cc16',
        startDate: new Date('2026-12-20T00:00:00Z'),
        endDate: new Date('2026-12-28T00:00:00Z'),
      },
      actor,
    );

    expect(created.tourKey).toBe(1);
    expect(created.logoUrl).toBe('https://cdn.tamanaco.test/tournaments/logos/l1.webp');
    expect(created.bannerUrl).toBe('https://cdn.tamanaco.test/tournaments/banners/b1.webp');
    expect(created.sponsorImageUrl).toBe('https://cdn.tamanaco.test/tournaments/sponsors/s1.webp');
    expect(created.primaryColor).toBe('#1E40AF');
    expect(storageService.confirmObjectWithRunner).toHaveBeenCalledTimes(3);
    expect(storageService.confirmObjectWithRunner).toHaveBeenCalledWith(
      queryRunner,
      expect.objectContaining({ objectKey: 'tournaments/logos/l1.webp', purpose: 'tournament-logo', entityType: 'tournament', entityKey: 1, actor }),
    );
    expect(storageService.confirmObjectWithRunner).toHaveBeenCalledWith(
      queryRunner,
      expect.objectContaining({ objectKey: 'tournaments/banners/b1.webp', purpose: 'tournament-banner', entityType: 'tournament', entityKey: 1, actor }),
    );
    expect(storageService.confirmObjectWithRunner).toHaveBeenCalledWith(
      queryRunner,
      expect.objectContaining({ objectKey: 'tournaments/sponsors/s1.webp', purpose: 'tournament-sponsor', entityType: 'tournament', entityKey: 1, actor }),
    );
    expect(queryRunner.commitTransaction).toHaveBeenCalled();
  });

  it('never confirms or deletes local institutional fallback asset /images/...', async () => {
    const t = baseTournament({ logo: '/images/logos/tamanaco-logo.png' });
    repo.findById.mockResolvedValue(t);

    await service.create(
      {
        tourName: 'Copa Club',
        modality: 'SINGLES',
        categoryKey: 1,
        logo: '/images/logos/tamanaco-logo.png',
      },
      actor,
    );
    expect(storageService.confirmObjectWithRunner).not.toHaveBeenCalled();

    await service.remove(1);
    expect(storageService.markPendingDeleteWithRunner).not.toHaveBeenCalled();
    expect(storageService.deleteObjectsBestEffort).not.toHaveBeenCalled();
  });

  it('marks replaced/cleared images as PENDING_DELETE and deletes post-commit only', async () => {
    const existing = baseTournament({
      logo: 'tournaments/logos/old-logo.webp',
      banner: 'tournaments/banners/old-banner.webp',
      sponsorImage: 'tournaments/sponsors/old-sponsor.webp',
    });
    repo.findById.mockResolvedValue(existing);

    const callOrder: string[] = [];
    queryRunner.commitTransaction.mockImplementation(async () => {
      callOrder.push('commit');
    });
    storageService.deleteObjectsBestEffort.mockImplementation(async () => {
      callOrder.push('delete-nos');
    });

    await service.update(
      1,
      {
        banner: 'tournaments/banners/new-banner.webp',
        sponsorImage: null,
      },
      actor,
    );

    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      Tournament,
      { tourKey: 1 },
      expect.objectContaining({
        banner: 'tournaments/banners/new-banner.webp',
        sponsorImage: null,
      }),
    );
    expect(storageService.confirmObjectWithRunner).toHaveBeenCalledWith(
      queryRunner,
      expect.objectContaining({
        objectKey: 'tournaments/banners/new-banner.webp',
        purpose: 'tournament-banner',
      }),
    );
    expect(storageService.markPendingDeleteWithRunner).toHaveBeenCalledWith(
      queryRunner,
      'tournaments/banners/old-banner.webp',
    );
    expect(storageService.markPendingDeleteWithRunner).toHaveBeenCalledWith(
      queryRunner,
      'tournaments/sponsors/old-sponsor.webp',
    );
    expect(callOrder).toEqual(['commit', 'delete-nos']);
    expect(storageService.deleteObjectsBestEffort).toHaveBeenCalledWith([
      'tournaments/banners/old-banner.webp',
      'tournaments/sponsors/old-sponsor.webp',
    ]);
  });

  it('prevents changing modality when tournament already has participations', async () => {
    repo.findById.mockResolvedValue(
      baseTournament({ participations: [{ partKey: 10 } as any] }),
    );
    await expect(service.update(1, { modality: 'SINGLES' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('throws 404 when finding or deleting a missing tournament', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    await expect(service.remove(999)).rejects.toThrow(NotFoundException);
  });

  it('allows free deletion of IN_PROGRESS tournament with played matches and KEEP_CREDIT default (SPEC-037 Esc. 1)', async () => {
    repo.findById.mockResolvedValue(
      baseTournament({
        status: 'IN_PROGRESS',
        logo: 'tournaments/logos/old.webp',
      }),
    );
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === Charge) {
        return [
          {
            chargeKey: 100,
            account_accountKey: 20,
            paymentAllocations: [{ payment_paymentKey: 500, charge_chargeKey: 100, amountApplied: 50 }],
          },
          {
            chargeKey: 101,
            account_accountKey: 10,
            paymentAllocations: [{ payment_paymentKey: 501, charge_chargeKey: 101, amountApplied: 30 }],
          },
        ];
      }
      return [];
    });

    const callOrder: string[] = [];
    queryRunner.commitTransaction.mockImplementation(async () => {
      callOrder.push('commit');
    });
    storageService.deleteObjectsBestEffort.mockImplementation(async () => {
      callOrder.push('delete-nos');
    });

    const res = await service.remove(1);

    expect(res).toEqual({
      message: 'Torneo #1 eliminado exitosamente',
      deletedTourKey: 1,
      paymentHandling: 'KEEP_CREDIT',
      recalculatedAccountsCount: 2,
      deletedPaymentsCount: 0,
      adjustedPaymentsCount: 0,
    });
    // Accounts locked in ASC order to avoid deadlocks
    expect(ledgerService.lockAccount.mock.calls.map((c) => c[1])).toEqual([10, 20]);
    expect(queryRunner.manager.delete).not.toHaveBeenCalledWith(Payment, expect.anything());
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(Tournament, { tourKey: 1 });
    expect(ledgerService.recalculateAccountAndPlayerStatus).toHaveBeenCalledTimes(2);
    expect(storageService.markPendingDeleteWithRunner).toHaveBeenCalledWith(
      queryRunner,
      'tournaments/logos/old.webp',
    );
    expect(callOrder).toEqual(['commit', 'delete-nos']);
  });

  it('deletes exclusive payment and proportionally adjusts shared VES payment on REVERSE_APPLIED_PAYMENTS', async () => {
    repo.findById.mockResolvedValue(baseTournament({ status: 'COMPLETED' }));
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === Charge) {
        return [
          {
            chargeKey: 100,
            account_accountKey: 10,
            paymentAllocations: [{ payment_paymentKey: 500, charge_chargeKey: 100, amountApplied: 50 }],
          },
          {
            chargeKey: 101,
            account_accountKey: 12,
            paymentAllocations: [{ payment_paymentKey: 501, charge_chargeKey: 101, amountApplied: 40 }],
          },
        ];
      }
      if (entity === Payment) {
        return [
          {
            paymentKey: 500,
            paymentAmount: 50,
            originalAmount: 50,
            badge: 'USD',
            paymentAllocations: [{ payment_paymentKey: 500, charge_chargeKey: 100, amountApplied: 50 }],
          },
          {
            paymentKey: 501,
            paymentAmount: 100,
            originalAmount: 4000,
            badge: 'VES',
            paymentAllocations: [
              { payment_paymentKey: 501, charge_chargeKey: 101, amountApplied: 40 },
              { payment_paymentKey: 501, charge_chargeKey: 999, amountApplied: 60 },
            ],
          },
        ];
      }
      return [];
    });

    const res = await service.remove(1, 'REVERSE_APPLIED_PAYMENTS');

    expect(res.paymentHandling).toBe('REVERSE_APPLIED_PAYMENTS');
    expect(res.deletedPaymentsCount).toBe(1);
    expect(res.adjustedPaymentsCount).toBe(1);
    expect(res.recalculatedAccountsCount).toBe(2);
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(Payment, { paymentKey: 500 });
    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      Payment,
      { paymentKey: 501 },
      { paymentAmount: 60, originalAmount: 2400 },
    );
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(Tournament, { tourKey: 1 });
  });

  it('computes delete impact with exclusive vs shared applied payments', async () => {
    repo.findById.mockResolvedValue(baseTournament({ status: 'IN_PROGRESS' }));
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === TournamentStage) return [{ tournamentStageKey: 1 }, { tournamentStageKey: 2 }];
      if (entity === Charge) {
        return [
          {
            chargeKey: 10,
            account_accountKey: 5,
            paymentAllocations: [
              { payment_paymentKey: 1, charge_chargeKey: 10, amountApplied: 50 },
              { payment_paymentKey: 2, charge_chargeKey: 10, amountApplied: 25 },
            ],
          },
        ];
      }
      if (entity === Payment) {
        return [
          {
            paymentKey: 1,
            paymentAmount: 50,
            paymentAllocations: [{ payment_paymentKey: 1, charge_chargeKey: 10, amountApplied: 50 }],
          },
          {
            paymentKey: 2,
            paymentAmount: 60,
            paymentAllocations: [
              { payment_paymentKey: 2, charge_chargeKey: 10, amountApplied: 25 },
              { payment_paymentKey: 2, charge_chargeKey: 99, amountApplied: 35 },
            ],
          },
        ];
      }
      return [];
    });
    queryRunner.manager.count.mockImplementation(async (entity: any) => {
      if (entity === Participation) return 8;
      return 0;
    });
    matchRepo.find.mockResolvedValue([
      {
        matchKey: 1,
        recordStatusMatches: [{ dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } }],
      } as any,
      {
        matchKey: 2,
        recordStatusMatches: [{ dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'PENDING' } }],
      } as any,
    ]);

    const impact = await service.getDeleteImpact(1);
    expect(impact).toEqual({
      tourKey: 1,
      tourName: 'Copa Tamanaco',
      status: 'IN_PROGRESS',
      stagesCount: 2,
      matchesCount: 2,
      playedMatchesCount: 1,
      participationsCount: 8,
      chargesCount: 1,
      appliedPaymentsCount: 2,
      appliedPaymentsTotalUsd: 75,
      exclusivePaymentsCount: 1,
      sharedPaymentsCount: 1,
    });
  });

  it('validates DeleteTournamentQueryDto values', async () => {
    const valid = plainToInstance(DeleteTournamentQueryDto, {
      paymentHandling: 'REVERSE_APPLIED_PAYMENTS',
    });
    expect(await validate(valid)).toHaveLength(0);

    const invalid = plainToInstance(DeleteTournamentQueryDto, {
      paymentHandling: 'INVALID_OPTION',
    });
    const errors = await validate(invalid);
    expect(errors.some((e) => e.property === 'paymentHandling')).toBe(true);
  });

  describe('DTO validation (CreateTournamentDto / UpdateTournamentDto)', () => {
    it('rejects POST without logo and invalid hex colors', async () => {
      const missingLogo = plainToInstance(CreateTournamentDto, {
        tourName: 'Torneo',
        modality: 'SINGLES',
        categoryKey: 1,
      });
      const missingLogoErrors = await validate(missingLogo);
      expect(missingLogoErrors.some((e) => e.property === 'logo')).toBe(true);

      const badColor = plainToInstance(CreateTournamentDto, {
        tourName: 'Torneo',
        modality: 'SINGLES',
        categoryKey: 1,
        logo: 'tournaments/logos/x.webp',
        primaryColor: 'blue',
        secondaryColor: '#12345',
      });
      const badColorErrors = await validate(badColor);
      expect(badColorErrors.some((e) => e.property === 'primaryColor')).toBe(true);
      expect(badColorErrors.some((e) => e.property === 'secondaryColor')).toBe(true);
    });

    it('rejects PATCH with null/empty logo or null primaryColor and normalizes valid hex', async () => {
      const nullLogo = plainToInstance(UpdateTournamentDto, {
        logo: null,
        primaryColor: null,
      });
      const nullErrors = await validate(nullLogo);
      expect(nullErrors.some((e) => e.property === 'logo')).toBe(true);
      expect(nullErrors.some((e) => e.property === 'primaryColor')).toBe(true);

      const validLower = plainToInstance(UpdateTournamentDto, {
        primaryColor: '#1e40af',
        secondaryColor: '',
        sponsorImage: '',
      });
      expect(validLower.primaryColor).toBe('#1E40AF');
      expect(validLower.secondaryColor).toBeNull();
      expect(validLower.sponsorImage).toBeNull();
      expect(await validate(validLower)).toHaveLength(0);
    });
  });
});
