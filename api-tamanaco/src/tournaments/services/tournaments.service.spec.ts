import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { StorageService } from '../../storage/services/storage.service';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { UpdateTournamentDto } from '../dto/update-tournament.dto';
import { TournamentsService } from './tournaments.service';
import { TournamentRepository } from '../repositories/tournament.repository';
import { Tournament } from '../entities/tournament.entity';
import { Match } from '../entities/match.entity';

describe('TournamentsService (SPEC-019 / SPEC-034)', () => {
  let service: TournamentsService;
  let repo: jest.Mocked<TournamentRepository>;
  let matchRepo: jest.Mocked<Repository<Match>>;
  let storageService: jest.Mocked<StorageService>;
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

    queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager: {
        create: jest.fn((_e, d) => d),
        save: jest.fn(async (_e, d) => ({ tourKey: 1, ...d })),
        update: jest.fn().mockResolvedValue({ affected: 1 }),
        delete: jest.fn().mockResolvedValue({ affected: 1 }),
      },
    };

    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
    } as unknown as DataSource;

    service = new TournamentsService(repo, matchRepo, dataSource, storageService);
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

  it('blocks deletion with 409 if tournament has played matches', async () => {
    repo.findById.mockResolvedValue(baseTournament());
    matchRepo.find.mockResolvedValue([
      {
        matchKey: 5,
        recordStatusMatches: [
          {
            recordStatusMatchKey: 1,
            dateRecordStatusMatch: new Date(),
            matchStatus: { statusName: 'COMPLETED' },
          },
        ],
      } as any,
    ]);
    await expect(service.remove(1)).rejects.toThrow(ConflictException);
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
