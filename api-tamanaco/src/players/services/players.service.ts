import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { StorageService } from '../../storage/services/storage.service';
import { CreatePlayerDto } from '../dto/create-player.dto';
import { UpdatePlayerDto } from '../dto/update-player.dto';
import { PlayerRepository } from '../repositories/player.repository';
import { Player } from '../entities/player.entity';
import { IdentityDocumentService } from '../../shared/services/identity-document.service';
import { EmailService } from '../../shared/services/email.service';
import { PhoneService } from '../../shared/services/phone.service';
import { DataSource, QueryFailedError } from 'typeorm';
import { StatsService } from '../../shared/services/stats.service';
import { PlayerClub } from '../../shared/entities/player-club.entity';
import { PlayerTennisCategory } from '../../tennis-categories/entities/player-tennis-category.entity';
import { Account } from '../../payments/entities/account.entity';
import { Status } from '../../shared/entities/status.entity';
import { PlayerStatus } from '../../shared/entities/player-status.entity';
import { Email } from '../../shared/entities/email.entity';
import { Phone } from '../../shared/entities/phone.entity';
import { IdentityDocument } from '../../shared/entities/identity-document.entity';

export type PlayerWithPhotoUrls = Player & {
  photoOneUrl: string | null;
  photoTwoUrl: string | null;
};

@Injectable()
export class PlayersService {

  private readonly dataSource: DataSource;
  private readonly playerRepository: PlayerRepository;
  private readonly identityDocumentService: IdentityDocumentService;
  private readonly emailService: EmailService;
  private readonly phoneService: PhoneService;
  private readonly statsService: StatsService;
  private readonly storageService?: StorageService;

  constructor(
    playerRepository: PlayerRepository,
    identityDocumentService: IdentityDocumentService,
    emailService: EmailService,
    phoneService: PhoneService,
    statsService: StatsService,
    dataSource: DataSource,
    @Optional() storageService?: StorageService,
  ) {
    this.playerRepository = playerRepository;
    this.identityDocumentService = identityDocumentService;
    this.emailService = emailService;
    this.phoneService = phoneService;
    this.statsService = statsService;
    this.dataSource = dataSource;
    this.storageService = storageService;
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
}
