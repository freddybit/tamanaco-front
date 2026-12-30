import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { StorageService } from '../../storage/services/storage.service';
import { CreatePlayerDto } from '../dto/create-player.dto';
import { UpdatePlayerDto } from '../dto/update-player.dto';
import { UpdateMyPlayerProfileDto } from '../dto/update-my-player-profile.dto';
import { DeactivateMyProfileDto } from '../dto/deactivate-my-profile.dto';
import { DirectoryQueryDto } from '../dto/directory-query.dto';
import { PlayerRepository } from '../repositories/player.repository';
import { Player } from '../entities/player.entity';
import { IdentityDocumentService } from '../../shared/services/identity-document.service';
import { EmailService } from '../../shared/services/email.service';
import { PhoneService } from '../../shared/services/phone.service';
import { DataSource, In, QueryFailedError } from 'typeorm';
import { StatsService } from '../../shared/services/stats.service';
import {
  PlayerStatsSyncService,
  type ComputedPlayerStats,
} from '../../shared/services/player-stats-sync.service';
import { PlayerClub } from '../../shared/entities/player-club.entity';
import { PlayerTennisCategory } from '../../tennis-categories/entities/player-tennis-category.entity';
import { Account } from '../../payments/entities/account.entity';
import { Status } from '../../shared/entities/status.entity';
import { PlayerStatus } from '../../shared/entities/player-status.entity';
import { Email } from '../../shared/entities/email.entity';
import { Phone } from '../../shared/entities/phone.entity';
import { IdentityDocument } from '../../shared/entities/identity-document.entity';
import { Profile } from '../../shared/entities/profile.entity';
import { PlayerDouble } from '../entities/player-double.entity';
import { Match } from '../../tournaments/entities/match.entity';
import { PlayerMatch } from '../../tournaments/entities/player-match.entity';
import { TERMINAL_MATCH_STATUSES } from '../../tournaments/interfaces/tournament.interfaces';
import { latestMatchStatusName } from '../../tournaments/utils/tournament-helpers.util';

export type PlayerWithPhotoUrls = Player & {
  photoOneUrl: string | null;
  photoTwoUrl: string | null;
};

export interface PlayerMatchHistoryPerson {
  profileKey: number;
  fullName: string;
  isActive: boolean;
}

export interface PlayerMatchHistoryItem {
  matchKey: number;
  tourKey: number;
  tourName: string;
  modality: string;
  stageKey: number;
  stageName: string;
  stageFormat: string;
  roundNumber: number;
  matchOrder: number;
  matchDate: string | null;
  status: string;
  outcome: 'WIN' | 'LOSS' | 'PENDING' | 'BYE';
  isBye: boolean;
  isWalkover: boolean;
  isRetired: boolean;
  partner: PlayerMatchHistoryPerson | null;
  opponents: PlayerMatchHistoryPerson[];
  opponentLabel: string;
  scoreFormatted: string;
  setsFor: number;
  setsAgainst: number;
  gamesFor: number;
  gamesAgainst: number;
}

export interface PlayerMatchHistoryResponse {
  profileKey: number;
  summary: {
    total: number;
    played: number;
    won: number;
    lost: number;
    pending: number;
    byes: number;
    currentWinStreak: number;
    bestWinStreak: number;
  };
  matches: PlayerMatchHistoryItem[];
}

@Injectable()
export class PlayersService {

  private readonly dataSource: DataSource;
  private readonly playerRepository: PlayerRepository;
  private readonly identityDocumentService: IdentityDocumentService;
  private readonly emailService: EmailService;
  private readonly phoneService: PhoneService;
  private readonly statsService: StatsService;
  private readonly storageService?: StorageService;
  private readonly playerStatsSyncService?: PlayerStatsSyncService;

  constructor(
    playerRepository: PlayerRepository,
    identityDocumentService: IdentityDocumentService,
    emailService: EmailService,
    phoneService: PhoneService,
    statsService: StatsService,
    dataSource: DataSource,
    @Optional() storageService?: StorageService,
    @Optional() playerStatsSyncService?: PlayerStatsSyncService,
  ) {
    this.playerRepository = playerRepository;
    this.identityDocumentService = identityDocumentService;
    this.emailService = emailService;
    this.phoneService = phoneService;
    this.statsService = statsService;
    this.dataSource = dataSource;
    this.storageService = storageService;
    this.playerStatsSyncService = playerStatsSyncService;
  }

  private async computeStatsMapSafe(
    playerKeys: number[],
  ): Promise<Map<number, ComputedPlayerStats>> {
    if (
      !this.playerStatsSyncService ||
      playerKeys.length === 0 ||
      !this.dataSource?.manager
    ) {
      return new Map();
    }
    try {
      return await this.playerStatsSyncService.computeForPlayers(
        this.dataSource.manager,
        playerKeys,
      );
    } catch {
      return new Map();
    }
  }

  private applyComputedStatsToPlayer(
    player: Player | null,
    computed?: ComputedPlayerStats,
  ): void {
    if (!player || !computed) return;
    const base = (player.stats ?? {
      statsKey: 0,
      player_profileKey: player.profileKey,
      participation_parKey: null,
    }) as any;
    player.stats = Object.assign(base, {
      matchesPlayed: computed.matchesPlayed,
      matchesWon: computed.matchesWon,
      matchesLost: computed.matchesLost,
      averageMatchesWon: computed.averageMatchesWon,
      setsWon: computed.setsWon,
      setsLost: computed.setsLost,
      averageSetsWon: computed.averageSetsWon,
      gamesWon: computed.gamesWon,
      gamesLost: computed.gamesLost,
      averageGamesWon: computed.averageGamesWon,
      currentWinStreak: computed.currentWinStreak,
      bestWinStreak: computed.bestWinStreak,
    });
  }

  private resolvePhotoUrl(value: string | null | undefined): string | null {
    if (!value) return null;
    if (this.storageService) {
      return this.storageService.resolvePublicUrl(value);
    }
    return value;
  }

  private attachPhotoUrls(player: Player): PlayerWithPhotoUrls;
  private attachPhotoUrls(player: null): null;
  private attachPhotoUrls(
    player: Player | null,
  ): PlayerWithPhotoUrls | null;
  private attachPhotoUrls(
    player: Player | null,
  ): PlayerWithPhotoUrls | null {
    if (!player) return null;
    return Object.assign(player, {
      photoOneUrl: this.resolvePhotoUrl(player.photoOne),
      photoTwoUrl: this.resolvePhotoUrl(player.photoTwo),
    }) as PlayerWithPhotoUrls;
  }

  private isManagedKey(value: string | null | undefined): value is string {
    return Boolean(this.storageService?.isManagedObjectKey(value));
  }

async create(
    createPlayerDto: CreatePlayerDto,
    actor?: AuthUserDto,
  ): Promise<PlayerWithPhotoUrls> {
    if (!createPlayerDto) {
      throw new BadRequestException('El cuerpo de la petición no puede estar vacío');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const newPlayer = new Player({
        firstName: createPlayerDto.firstName,
        secondName: createPlayerDto.secondName ?? null,
        firstLastname: createPlayerDto.firstLastname,
        secondLastname: createPlayerDto.secondLastname ?? null,
        birthday: createPlayerDto.birthday ?? null,
        sex: createPlayerDto.sex,
        place_placeKey: createPlayerDto.place_placeKey ?? null,
        photoOne:
          typeof createPlayerDto.photoOne === 'string'
            ? createPlayerDto.photoOne.trim() || null
            : null,
        photoTwo:
          typeof createPlayerDto.photoTwo === 'string'
            ? createPlayerDto.photoTwo.trim() || null
            : null,
        participations: [],
      });

      const savedPlayer = await queryRunner.manager.save(Player, newPlayer);

      if (createPlayerDto.identityDocuments) {
        await this.identityDocumentService.createWithRunner(queryRunner, {
          type: createPlayerDto.identityDocuments.type,
          docNumber: createPlayerDto.identityDocuments.docNumber,
          Player_profileKey: savedPlayer.profileKey,
        });
      }

      if (createPlayerDto.emails && createPlayerDto.emails.length > 0) {
        for (const email of createPlayerDto.emails) {
          await this.emailService.createWithRunner(queryRunner, {
            address: email.address,
            Player_profileKey: savedPlayer.profileKey,
          });
        }
      }

      if (createPlayerDto.phones && createPlayerDto.phones.length > 0) {
        for (const phone of createPlayerDto.phones) {
          await this.phoneService.createWithRunner(queryRunner, {
            areaCode: phone.areaCode,
            operatorCode: phone.operatorCode,
            phoneNumber: phone.phoneNumber,
            Player_profileKey: savedPlayer.profileKey,
          });
        }
      }

      if (createPlayerDto.tennisCategoriesKeys && createPlayerDto.tennisCategoriesKeys.length > 0) {
        const uniqueCategoryKeys = Array.from(new Set(createPlayerDto.tennisCategoriesKeys));
        const now = new Date();
        for (const tennisCategoryKey of uniqueCategoryKeys) {
          const playerTennisCategory = new PlayerTennisCategory({
            player_profileKey: savedPlayer.profileKey,
            tennisCategory_catKey: tennisCategoryKey,
            rankingPosition: 0,
            lastUpdate: now,
          });
          await queryRunner.manager.save(PlayerTennisCategory, playerTennisCategory);
        }
      }

      if (createPlayerDto.clubsKeys && createPlayerDto.clubsKeys.length > 0) {
        const uniqueClubKeys = Array.from(new Set(createPlayerDto.clubsKeys));
        for (const clubKey of uniqueClubKeys) {
          const playerClub = new PlayerClub({
            Player_profileKey: savedPlayer.profileKey,
            Club_clubKey: clubKey,
          });
          await queryRunner.manager.save(PlayerClub, playerClub);
        }
      }

      await this.statsService.createWithRunner(queryRunner, {
        matchesPlayed: 0,
        matchesWon: 0,
        matchesLost: 0,
        averageMatchesWon: 0,
        setsWon: 0,
        setsLost: 0,
        averageSetsWon: 0,
        gamesWon: 0,
        gamesLost: 0,
        averageGamesWon: 0,
      }, savedPlayer.profileKey);

      const createdAt = new Date();
      const newAccount = new Account({
        accountNumber: 100000 + savedPlayer.profileKey,
        statusAccount: 'ACTIVE',
        balance: 0,
        creditLimit: 0,
        currency: 'USD',
        lastPaymentDate: createdAt,
        lastChargeDate: null,
        createdAt,
        updatedAt: createdAt,
        player_profileKey: savedPlayer.profileKey,
      });
      await queryRunner.manager.save(Account, newAccount);

      const initialStatus =
        (await queryRunner.manager.findOne(Status, {
          where: { statusName: 'Al día' },
        })) ??
        (await queryRunner.manager.findOne(Status, {
          where: { statusKey: 1 },
        }));

      if (!initialStatus) {
        throw new InternalServerErrorException(
          'No se encontró el estado inicial "Al día" en la tabla status.',
        );
      }

      const newPlayerStatus = new PlayerStatus({
        playerStatusDate: createdAt,
        Player_profileKey: savedPlayer.profileKey,
        Status_statusKey: initialStatus.statusKey,
      });
      await queryRunner.manager.save(PlayerStatus, newPlayerStatus);

      if (this.storageService) {
        const photoKeysToConfirm = Array.from(
          new Set(
            [savedPlayer.photoOne, savedPlayer.photoTwo].filter((k): k is string =>
              this.isManagedKey(k),
            ),
          ),
        );
        for (const objectKey of photoKeysToConfirm) {
          await this.storageService.confirmObjectWithRunner(queryRunner, {
            objectKey,
            purpose: 'player-photo',
            entityType: 'player',
            entityKey: savedPlayer.profileKey,
            actor,
          });
        }
      }

      await queryRunner.commitTransaction();

      return this.attachPhotoUrls(savedPlayer);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.handleDatabaseError(error, 'Error al crear el jugador');
    } finally {
      await queryRunner.release();
    }
  }

  private handleDatabaseError(error: unknown, fallbackMessage: string): never {
    if (error instanceof HttpException) {
      throw error;
    }

    if (error instanceof QueryFailedError) {
      const driverError = (error as QueryFailedError & {
        driverError?: { code?: string; constraint?: string; detail?: string };
      }).driverError;

      if (driverError?.code === '23505') {
        const constraint = (driverError.constraint ?? '').toLowerCase();
        if (constraint.includes('email_address')) {
          throw new ConflictException('Ya existe un registro con ese correo electrónico.');
        }
        throw new ConflictException(
          `Conflicto de unicidad en base de datos${driverError.detail ? `: ${driverError.detail}` : '.'}`,
        );
      }

      if (driverError?.code === '23503') {
        throw new BadRequestException(
          `Referencia inválida en base de datos (ubicación, club o categoría inexistente)${driverError.detail ? `: ${driverError.detail}` : '.'}`,
        );
      }

      if (driverError?.code === '23502' || driverError?.code === '22P02') {
        throw new BadRequestException(
          `Datos inválidos o campo obligatorio nulo en base de datos${driverError.detail ? `: ${driverError.detail}` : '.'}`,
        );
      }
    }

    throw new InternalServerErrorException(
      `${fallbackMessage}: ${(error as Error).message}`,
    );
  }

  async findAll() {
    const players = await this.playerRepository.findAll();
    return players.map((p) => this.attachPhotoUrls(p));
  }

  async findAllWithRelations() {
    const players = await this.playerRepository.findAllWithRelations();
    return players.map((p) => this.attachPhotoUrls(p));
  }

  async findById(id: number) {
    const player = await this.playerRepository.findById(id);
    if (player) {
      const statsMap = await this.computeStatsMapSafe([player.profileKey]);
      this.applyComputedStatsToPlayer(player, statsMap.get(player.profileKey));
    }
    return this.attachPhotoUrls(player);
  }

  async update(
    id: number,
    updatePlayerDto: UpdatePlayerDto,
    actor?: AuthUserDto,
  ): Promise<PlayerWithPhotoUrls | null> {
    if (!updatePlayerDto) {
      throw new BadRequestException('El cuerpo de la petición no puede estar vacío');
    }

    const existingPlayer = await this.playerRepository.findById(id);
    if (!existingPlayer) {
      throw new NotFoundException(`No se encontró un jugador con el ID ${id}`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    const keysToDeletePostCommit: string[] = [];

    try {
      const scalarPatch: Partial<Player> = {};
      if (updatePlayerDto.firstName !== undefined) {
        if (updatePlayerDto.firstName === null) {
          throw new BadRequestException('firstName no puede ser nulo');
        }
        scalarPatch.firstName = updatePlayerDto.firstName;
      }
      if (updatePlayerDto.secondName !== undefined) scalarPatch.secondName = updatePlayerDto.secondName ?? null;
      if (updatePlayerDto.firstLastname !== undefined) {
        if (updatePlayerDto.firstLastname === null) {
          throw new BadRequestException('firstLastname no puede ser nulo');
        }
        scalarPatch.firstLastname = updatePlayerDto.firstLastname;
      }
      if (updatePlayerDto.secondLastname !== undefined) scalarPatch.secondLastname = updatePlayerDto.secondLastname ?? null;
      if (updatePlayerDto.birthday !== undefined) scalarPatch.birthday = updatePlayerDto.birthday ?? null;
      if (updatePlayerDto.sex !== undefined) {
        if (updatePlayerDto.sex === null) {
          throw new BadRequestException('sex no puede ser nulo');
        }
        scalarPatch.sex = updatePlayerDto.sex;
      }
      if (updatePlayerDto.place_placeKey !== undefined) {
        scalarPatch.place_placeKey = updatePlayerDto.place_placeKey ?? null;
      }
      if (updatePlayerDto.photoOne !== undefined) {
        scalarPatch.photoOne =
          typeof updatePlayerDto.photoOne === 'string'
            ? updatePlayerDto.photoOne.trim() || null
            : null;
      }
      if (updatePlayerDto.photoTwo !== undefined) {
        scalarPatch.photoTwo =
          typeof updatePlayerDto.photoTwo === 'string'
            ? updatePlayerDto.photoTwo.trim() || null
            : null;
      }

      if (Object.keys(scalarPatch).length > 0) {
        await queryRunner.manager.update(Player, { profileKey: id }, scalarPatch);
      }

      if (updatePlayerDto.identityDocuments !== undefined && updatePlayerDto.identityDocuments !== null) {
        const existingDoc = await queryRunner.manager.findOne(IdentityDocument, {
          where: { Player_profileKey: id },
        });
        if (existingDoc) {
          await queryRunner.manager.update(
            IdentityDocument,
            { docKey: existingDoc.docKey },
            {
              type: updatePlayerDto.identityDocuments.type,
              docNumber: updatePlayerDto.identityDocuments.docNumber,
            },
          );
        } else {
          await this.identityDocumentService.createWithRunner(queryRunner, {
            type: updatePlayerDto.identityDocuments.type,
            docNumber: updatePlayerDto.identityDocuments.docNumber,
            Player_profileKey: id,
          });
        }
      }

      if (updatePlayerDto.emails !== undefined && updatePlayerDto.emails !== null) {
        const desiredAddresses = Array.from(
          new Set(updatePlayerDto.emails.map((e) => e.address.trim())),
        );
        const currentEmails = await queryRunner.manager.find(Email, {
          where: { Player_profileKey: id },
        });
        const currentByAddress = new Map(currentEmails.map((e) => [e.address, e]));

        for (const existing of currentEmails) {
          if (!desiredAddresses.includes(existing.address)) {
            await queryRunner.manager.delete(Email, { emailKey: existing.emailKey });
          }
        }
        for (const address of desiredAddresses) {
          if (!currentByAddress.has(address)) {
            await this.emailService.createWithRunner(queryRunner, {
              address,
              Player_profileKey: id,
            });
          }
        }
      }

      if (updatePlayerDto.phones !== undefined && updatePlayerDto.phones !== null) {
        await queryRunner.manager.delete(Phone, { Player_profileKey: id });
        for (const phone of updatePlayerDto.phones) {
          await this.phoneService.createWithRunner(queryRunner, {
            areaCode: phone.areaCode,
            operatorCode: phone.operatorCode,
            phoneNumber: phone.phoneNumber,
            Player_profileKey: id,
          });
        }
      }

      if (updatePlayerDto.clubsKeys !== undefined && updatePlayerDto.clubsKeys !== null) {
        const desiredClubs = new Set(updatePlayerDto.clubsKeys);
        const currentClubs = await queryRunner.manager.find(PlayerClub, {
          where: { Player_profileKey: id },
        });
        const currentClubIds = new Set(currentClubs.map((c) => c.Club_clubKey));

        for (const existingClub of currentClubs) {
          if (!desiredClubs.has(existingClub.Club_clubKey)) {
            await queryRunner.manager.delete(PlayerClub, {
              playerClubKey: existingClub.playerClubKey,
            });
          }
        }
        for (const clubKey of desiredClubs) {
          if (!currentClubIds.has(clubKey)) {
            await queryRunner.manager.save(
              PlayerClub,
              new PlayerClub({ Player_profileKey: id, Club_clubKey: clubKey }),
            );
          }
        }
      }

      if (
        updatePlayerDto.tennisCategoriesKeys !== undefined &&
        updatePlayerDto.tennisCategoriesKeys !== null
      ) {
        const desiredCategories = new Set(updatePlayerDto.tennisCategoriesKeys);
        const currentCategories = await queryRunner.manager.find(PlayerTennisCategory, {
          where: { player_profileKey: id },
        });
        const currentCategoryIds = new Set(
          currentCategories.map((c) => c.tennisCategory_catKey),
        );

        for (const existingCat of currentCategories) {
          if (!desiredCategories.has(existingCat.tennisCategory_catKey)) {
            await queryRunner.manager.delete(PlayerTennisCategory, {
              plaTenCatKey: existingCat.plaTenCatKey,
            });
          }
        }
        const now = new Date();
        for (const catKey of desiredCategories) {
          if (!currentCategoryIds.has(catKey)) {
            await queryRunner.manager.save(
              PlayerTennisCategory,
              new PlayerTennisCategory({
                player_profileKey: id,
                tennisCategory_catKey: catKey,
                rankingPosition: 0,
                lastUpdate: now,
              }),
            );
          }
        }
      }

      if (this.storageService) {
        const previousKeys = [
          existingPlayer.photoOne,
          existingPlayer.photoTwo,
        ]
          .filter((k): k is string => this.isManagedKey(k))
          .map((k) => k.trim());
        const previousKeySet = new Set(previousKeys);

        const nextPhotoOne =
          updatePlayerDto.photoOne !== undefined
            ? (scalarPatch.photoOne ?? null)
            : (existingPlayer.photoOne ?? null);
        const nextPhotoTwo =
          updatePlayerDto.photoTwo !== undefined
            ? (scalarPatch.photoTwo ?? null)
            : (existingPlayer.photoTwo ?? null);

        const nextKeys = [nextPhotoOne, nextPhotoTwo]
          .filter((k): k is string => this.isManagedKey(k))
          .map((k) => k.trim());
        const nextKeySet = new Set(nextKeys);

        const keysToConfirm = Array.from(nextKeySet).filter(
          (k) => !previousKeySet.has(k),
        );
        for (const objectKey of keysToConfirm) {
          await this.storageService.confirmObjectWithRunner(queryRunner, {
            objectKey,
            purpose: 'player-photo',
            entityType: 'player',
            entityKey: id,
            actor,
          });
        }

        const keysToMarkDelete = Array.from(previousKeySet).filter(
          (k) => !nextKeySet.has(k),
        );
        for (const objectKey of keysToMarkDelete) {
          await this.storageService.markPendingDeleteWithRunner(
            queryRunner,
            objectKey,
          );
          keysToDeletePostCommit.push(objectKey);
        }
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.handleDatabaseError(error, 'Error al actualizar el jugador');
    } finally {
      await queryRunner.release();
    }

    if (this.storageService && keysToDeletePostCommit.length > 0) {
      await this.storageService.deleteObjectsBestEffort(keysToDeletePostCommit);
    }

    const updated = await this.playerRepository.findById(id);
    return this.attachPhotoUrls(updated);
  }

  async deleteById(id: number): Promise<{ deleted: boolean; profileKey: number }> {
    if (!this.storageService) {
      const result = await this.playerRepository.deleteById(id);
      if (!result.affected) {
        throw new NotFoundException(`No se encontró un jugador con el ID ${id}`);
      }
      return { deleted: true, profileKey: id };
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    const keysToDeletePostCommit: string[] = [];

    try {
      const existingPlayer = await queryRunner.manager.findOne(Player, {
        where: { profileKey: id },
      });
      if (!existingPlayer) {
        throw new NotFoundException(`No se encontró un jugador con el ID ${id}`);
      }

      const photoKeys = Array.from(
        new Set(
          [existingPlayer.photoOne, existingPlayer.photoTwo].filter(
            (k): k is string => this.isManagedKey(k),
          ),
        ),
      );
      for (const objectKey of photoKeys) {
        await this.storageService.markPendingDeleteWithRunner(
          queryRunner,
          objectKey,
        );
        keysToDeletePostCommit.push(objectKey);
      }

      const result = await queryRunner.manager.delete(Player, {
        profileKey: id,
      });
      if (!result.affected) {
        throw new NotFoundException(`No se encontró un jugador con el ID ${id}`);
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.handleDatabaseError(error, 'Error al eliminar el jugador');
    } finally {
      await queryRunner.release();
    }

    if (keysToDeletePostCommit.length > 0) {
      await this.storageService.deleteObjectsBestEffort(keysToDeletePostCommit);
    }

    return { deleted: true, profileKey: id };
  }

  private computeAgeUtc(birthday: Date | string | null | undefined): number | null {
    if (!birthday) return null;
    const raw =
      typeof birthday === 'string'
        ? birthday.slice(0, 10)
        : birthday.toISOString().slice(0, 10);
    const parts = raw.split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
    const [birthYear, birthMonth, birthDay] = parts;
    const now = new Date();
    let age = now.getUTCFullYear() - birthYear;
    const monthDiff = now.getUTCMonth() + 1 - birthMonth;
    if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < birthDay)) {
      age -= 1;
    }
    return age >= 0 && age <= 130 ? age : null;
  }

  private formatDirectoryPlayer(
    player: Player,
    includeSecondaryPhoto: boolean,
    computed?: ComputedPlayerStats,
  ) {
    const fullName = [
      player.firstName,
      player.secondName,
      player.firstLastname,
      player.secondLastname,
    ]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(' ');

    const base = {
      profileKey: player.profileKey,
      firstName: player.firstName,
      secondName: player.secondName ?? null,
      firstLastname: player.firstLastname,
      secondLastname: player.secondLastname ?? null,
      fullName,
      sex: player.sex,
      age: this.computeAgeUtc(player.birthday),
      photoOneUrl: this.resolvePhotoUrl(player.photoOne),
      identityDocument: player.identityDocument
        ? {
            type: player.identityDocument.type,
            docNumber: player.identityDocument.docNumber,
          }
        : null,
      clubs: (player.playerClubs ?? [])
        .filter((pc) => pc.club)
        .map((pc) => ({
          clubKey: pc.club.clubKey,
          clubName: pc.club.clubName,
        })),
      tennisCategories: (player.playerTennisCategories ?? [])
        .filter((ptc) => ptc.tennisCategory)
        .map((ptc) => ({
          catKey: ptc.tennisCategory.catKey,
          categoryName: ptc.tennisCategory.categoryName,
          rankingName: ptc.tennisCategory.ranking?.name ?? null,
          rankingPosition: ptc.rankingPosition ?? 0,
        })),
      stats: computed
        ? {
            matchesPlayed: computed.matchesPlayed,
            matchesWon: computed.matchesWon,
            matchesLost: computed.matchesLost,
            averageMatchesWon: computed.averageMatchesWon,
            setsWon: computed.setsWon,
            setsLost: computed.setsLost,
            gamesWon: computed.gamesWon,
            gamesLost: computed.gamesLost,
            currentWinStreak: computed.currentWinStreak,
            bestWinStreak: computed.bestWinStreak,
          }
        : player.stats
          ? {
              matchesPlayed: player.stats.matchesPlayed,
              matchesWon: player.stats.matchesWon,
              matchesLost: player.stats.matchesLost,
              averageMatchesWon: Number(player.stats.averageMatchesWon ?? 0),
              setsWon: player.stats.setsWon,
              setsLost: player.stats.setsLost,
              gamesWon: player.stats.gamesWon,
              gamesLost: player.stats.gamesLost,
              currentWinStreak: 0,
              bestWinStreak: 0,
            }
          : null,
    };

    if (includeSecondaryPhoto) {
      return {
        ...base,
        photoTwoUrl: this.resolvePhotoUrl(player.photoTwo),
      };
    }

    return base;
  }

  private assertLinkedActivePlayerKey(user?: AuthUserDto): number {
    if (!user || user.playerKey == null) {
      throw new ForbiddenException(
        'Tu cuenta no está vinculada a una ficha de jugador.',
      );
    }
    return user.playerKey;
  }

  async getMyProfile(user?: AuthUserDto): Promise<PlayerWithPhotoUrls> {
    const playerKey = this.assertLinkedActivePlayerKey(user);
    const player = await this.playerRepository.findById(playerKey);
    if (!player || !player.isActive) {
      throw new NotFoundException('No se encontró una ficha de jugador activa.');
    }
    const statsMap = await this.computeStatsMapSafe([player.profileKey]);
    this.applyComputedStatsToPlayer(player, statsMap.get(player.profileKey));
    return this.attachPhotoUrls(player);
  }

  async updateMyProfile(
    user: AuthUserDto | undefined,
    dto: UpdateMyPlayerProfileDto,
  ): Promise<PlayerWithPhotoUrls | null> {
    const playerKey = this.assertLinkedActivePlayerKey(user);
    const existing = await this.playerRepository.findById(playerKey);
    if (!existing || !existing.isActive) {
      throw new NotFoundException('No se encontró una ficha de jugador activa.');
    }

    // Explicitly forward ONLY self-editable fields (never tennisCategories/emails/status/isActive)
    return this.update(
      playerKey,
      {
        firstName: dto.firstName,
        secondName: dto.secondName,
        firstLastname: dto.firstLastname,
        secondLastname: dto.secondLastname,
        birthday: dto.birthday,
        sex: dto.sex,
        place_placeKey: dto.place_placeKey,
        photoOne: dto.photoOne,
        photoTwo: dto.photoTwo,
        identityDocuments: dto.identityDocuments,
        phones: dto.phones,
        clubsKeys: dto.clubsKeys,
      },
      user,
    );
  }

  async deactivateMyProfile(
    user: AuthUserDto | undefined,
    dto: DeactivateMyProfileDto,
  ): Promise<{ deactivated: true }> {
    const playerKey = this.assertLinkedActivePlayerKey(user);
    if (!user) {
      throw new UnauthorizedException('Sesión no autenticada');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const profile = await queryRunner.manager
        .createQueryBuilder(Profile, 'profile')
        .addSelect('profile.hashPassword')
        .where('profile.profileKey = :profileKey', { profileKey: user.profileKey })
        .getOne();

      if (!profile || !profile.isActive) {
        throw new UnauthorizedException('La cuenta ya se encuentra desactivada.');
      }

      const passwordOk = await bcrypt.compare(dto.currentPassword, profile.hashPassword);
      if (!passwordOk) {
        throw new UnauthorizedException('La contraseña actual es incorrecta.');
      }

      const now = new Date();
      await queryRunner.manager.update(
        Profile,
        { profileKey: user.profileKey },
        { isActive: false, deletedAt: now },
      );
      await queryRunner.manager.update(
        Player,
        { profileKey: playerKey },
        { isActive: false, deletedAt: now },
      );

      await queryRunner.commitTransaction();
      return { deactivated: true };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      this.handleDatabaseError(error, 'Error al dar de baja el perfil');
    } finally {
      await queryRunner.release();
    }
  }

  async listDirectory(filters: DirectoryQueryDto) {
    const players = await this.playerRepository.findDirectoryPlayers({
      search: filters.search,
      sex: filters.sex,
      clubKey: filters.clubKey,
      categoryKey: filters.categoryKey,
    });
    const statsMap = await this.computeStatsMapSafe(
      players.map((p) => p.profileKey),
    );
    return players.map((p) =>
      this.formatDirectoryPlayer(p, false, statsMap.get(p.profileKey)),
    );
  }

  async getDirectoryProfile(profileKey: number) {
    const player = await this.playerRepository.findDirectoryPlayerById(profileKey);
    if (!player) {
      throw new NotFoundException('No se encontró un jugador activo en el directorio.');
    }
    const statsMap = await this.computeStatsMapSafe([player.profileKey]);
    return this.formatDirectoryPlayer(player, true, statsMap.get(player.profileKey));
  }

  private formatPublicPerson(player: Player): PlayerMatchHistoryPerson {
    const fullName = [
      player.firstName,
      player.secondName,
      player.firstLastname,
      player.secondLastname,
    ]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(' ');
    return {
      profileKey: player.profileKey,
      fullName: fullName || `Jugador #${player.profileKey}`,
      isActive: player.isActive !== false,
    };
  }

  async getMyMatchHistory(user?: AuthUserDto): Promise<PlayerMatchHistoryResponse> {
    const playerKey = this.assertLinkedActivePlayerKey(user);
    return this.getPlayerMatchHistory(playerKey, { requireActive: true });
  }

  async getPlayerMatchHistory(
    playerKey: number,
    options?: { requireActive?: boolean },
  ): Promise<PlayerMatchHistoryResponse> {
    if (options?.requireActive) {
      const activePlayer = await this.playerRepository.findDirectoryPlayerById(playerKey);
      if (!activePlayer) {
        throw new NotFoundException('No se encontró un jugador activo en el directorio.');
      }
    } else {
      const exists = await this.dataSource
        .getRepository(Player)
        .existsBy({ profileKey: playerKey });
      if (!exists) {
        throw new NotFoundException(`No se encontró un jugador con el ID ${playerKey}`);
      }
    }

    const playerDoubles = await this.dataSource.getRepository(PlayerDouble).find({
      where: { player_profileKey: playerKey },
      select: { double_doubleKey: true },
    });
    const doubleKeys = Array.from(
      new Set(
        playerDoubles
          .map((pd) => pd.double_doubleKey)
          .filter((k): k is number => typeof k === 'number'),
      ),
    );
    const doubleKeySet = new Set<number>(doubleKeys);

    const pmQb = this.dataSource
      .getRepository(PlayerMatch)
      .createQueryBuilder('pm')
      .select('DISTINCT pm.match_matchKey', 'matchKey')
      .where('pm.player_profileKey = :playerKey', { playerKey });

    if (doubleKeys.length > 0) {
      pmQb.orWhere('pm.double_doubleKey IN (:...doubleKeys)', { doubleKeys });
    }

    const rawRows = await pmQb.getRawMany<{ matchKey: number }>();
    const matchKeys = Array.from(
      new Set(
        rawRows
          .map((r) => Number(r.matchKey))
          .filter((k) => Number.isInteger(k) && k > 0),
      ),
    );

    if (matchKeys.length === 0) {
      return {
        profileKey: playerKey,
        summary: {
          total: 0,
          played: 0,
          won: 0,
          lost: 0,
          pending: 0,
          byes: 0,
          currentWinStreak: 0,
          bestWinStreak: 0,
        },
        matches: [],
      };
    }

    const matches = await this.dataSource.getRepository(Match).find({
      where: { matchKey: In(matchKeys) },
      relations: {
        tournamentStage: {
          parentStage: true,
          Tournament: true,
        },
        playerMatches: {
          player: true,
          double: {
            playerDoubles: {
              player: true,
            },
          },
        },
        sets: true,
        recordStatusMatches: {
          matchStatus: true,
        },
        winnerParticipation: {
          double: {
            playerDoubles: true,
          },
        },
      },
    });

    const items: PlayerMatchHistoryItem[] = [];
    let won = 0;
    let lost = 0;
    let pending = 0;
    let byes = 0;

    for (const m of matches) {
      const pms = m.playerMatches ?? [];
      const myPm = pms.find(
        (pm) =>
          pm.player_profileKey === playerKey ||
          (pm.double_doubleKey != null && doubleKeySet.has(pm.double_doubleKey)),
      );
      if (!myPm) continue;

      const oppPm = pms.find((pm) => pm.slotNumber !== myPm.slotNumber);
      const isSlot1 = myPm.slotNumber === 1;

      let partner: PlayerMatchHistoryPerson | null = null;
      if (myPm.double?.playerDoubles) {
        const partnerPd = myPm.double.playerDoubles.find(
          (pd) => pd.player && pd.player.profileKey !== playerKey,
        );
        if (partnerPd?.player) {
          partner = this.formatPublicPerson(partnerPd.player);
        }
      }

      let opponents: PlayerMatchHistoryPerson[] = [];
      if (oppPm?.player) {
        opponents = [this.formatPublicPerson(oppPm.player)];
      } else if (oppPm?.double?.playerDoubles) {
        opponents = oppPm.double.playerDoubles
          .map((pd) => pd.player)
          .filter((p): p is Player => Boolean(p))
          .map((p) => this.formatPublicPerson(p))
          .sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
      }

      const status = latestMatchStatusName(m.recordStatusMatches);
      const isBye = Boolean(m.isBye) || status === 'BYE';
      const isWalkover = Boolean(m.isWalkover) || status === 'WALKOVER';
      const isRetired = Boolean(m.isRetired) || status === 'RETIRED';
      const isTerminal = TERMINAL_MATCH_STATUSES.has(status) && !isBye;

      const sortedSets = [...(m.sets ?? [])].sort((a, b) => a.setNumber - b.setNumber);
      let setsFor = 0;
      let setsAgainst = 0;
      let gamesFor = 0;
      let gamesAgainst = 0;
      const formattedSets: string[] = [];

      for (const st of sortedSets) {
        const gFor = isSlot1 ? st.gamesPlayerOne : st.gamesPlayerTwo;
        const gAg = isSlot1 ? st.gamesPlayerTwo : st.gamesPlayerOne;
        gamesFor += gFor;
        gamesAgainst += gAg;

        const tFor = isSlot1 ? st.tiePlayerOne : st.tiePlayerTwo;
        const tAg = isSlot1 ? st.tiePlayerTwo : st.tiePlayerOne;

        if (st.superTieBreak) {
          if (gFor > gAg || (gFor === gAg && (tFor ?? 0) > (tAg ?? 0))) {
            setsFor += 1;
          } else if (gAg > gFor || (gFor === gAg && (tAg ?? 0) > (tFor ?? 0))) {
            setsAgainst += 1;
          }
          formattedSets.push(`[${gFor}-${gAg}]`);
        } else {
          if (gFor > gAg) {
            setsFor += 1;
          } else if (gAg > gFor) {
            setsAgainst += 1;
          } else if (st.tieBreak) {
            if ((tFor ?? 0) > (tAg ?? 0)) {
              setsFor += 1;
            } else if ((tAg ?? 0) > (tFor ?? 0)) {
              setsAgainst += 1;
            }
          }
          if (st.tieBreak && tFor != null && tAg != null) {
            formattedSets.push(`${gFor}-${gAg}(${Math.min(tFor, tAg)})`);
          } else {
            formattedSets.push(`${gFor}-${gAg}`);
          }
        }
      }

      let scoreFormatted = '—';
      if (isBye) {
        scoreFormatted = 'BYE';
      } else if (formattedSets.length > 0) {
        const suffix = isWalkover ? ' (W.O.)' : isRetired ? ' (Ret.)' : '';
        scoreFormatted = `${formattedSets.join(', ')}${suffix}`;
      } else if (isWalkover) {
        scoreFormatted = 'W.O.';
      } else if (isRetired) {
        scoreFormatted = 'Retiro';
      }

      if (isBye || !isTerminal) {
        continue;
      }

      let didWin: boolean;
      if (m.winnerParticipation) {
        didWin =
          m.winnerParticipation.player_profileKey === playerKey ||
          (m.winnerParticipation.double_doubleKey != null &&
            doubleKeySet.has(m.winnerParticipation.double_doubleKey));
      } else {
        didWin = setsFor > setsAgainst;
      }
      const outcome: 'WIN' | 'LOSS' = didWin ? 'WIN' : 'LOSS';
      if (didWin) {
        won += 1;
      } else {
        lost += 1;
      }

      const stage = m.tournamentStage;
      const stageName = stage?.parentStage
        ? `${stage.parentStage.stageName} · ${stage.stageName}`
        : stage?.stageName ?? 'Fase';
      const tournament = stage?.Tournament;
      const rawDate = myPm.matchDate ?? oppPm?.matchDate ?? null;
      const matchDate = rawDate ? new Date(rawDate).toISOString() : null;
      const opponentLabel = isBye
        ? 'BYE'
        : opponents.length > 0
          ? opponents.map((o) => o.fullName).join(' / ')
          : 'Por definir';

      items.push({
        matchKey: m.matchKey,
        tourKey: tournament?.tourKey ?? stage?.tournament_tourKey ?? 0,
        tourName: tournament?.tourName ?? 'Torneo',
        modality: tournament?.modality ?? (partner || myPm.double_doubleKey != null ? 'DOUBLES' : 'SINGLES'),
        stageKey: stage?.tournamentStageKey ?? m.tournamentStage_tournamentStageKey,
        stageName,
        stageFormat: stage?.format ?? 'CUSTOM',
        roundNumber: m.roundNumber,
        matchOrder: m.matchOrder,
        matchDate,
        status,
        outcome,
        isBye,
        isWalkover,
        isRetired,
        partner,
        opponents,
        opponentLabel,
        scoreFormatted,
        setsFor,
        setsAgainst,
        gamesFor,
        gamesAgainst,
      });
    }

    items.sort((a, b) => {
      const timeA = a.matchDate ? new Date(a.matchDate).getTime() : Number.NEGATIVE_INFINITY;
      const timeB = b.matchDate ? new Date(b.matchDate).getTime() : Number.NEGATIVE_INFINITY;
      if (timeA !== timeB) return timeB - timeA;
      if (a.tourKey !== b.tourKey) return b.tourKey - a.tourKey;
      if (a.roundNumber !== b.roundNumber) return b.roundNumber - a.roundNumber;
      return b.matchKey - a.matchKey;
    });

    // items is sorted DESC chronologically; iterate ASC (reverse) to compute streaks
    let run = 0;
    let bestWinStreak = 0;
    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (items[i].outcome === 'WIN') {
        run += 1;
        if (run > bestWinStreak) bestWinStreak = run;
      } else {
        run = 0;
      }
    }

    return {
      profileKey: playerKey,
      summary: {
        total: items.length,
        played: won + lost,
        won,
        lost,
        pending,
        byes,
        currentWinStreak: run,
        bestWinStreak,
      },
      matches: items,
    };
  }
}
