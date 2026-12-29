import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { AccountsService } from './accounts.service';
import { AuthRepository } from '../repositories/auth.repository';
import { AuthService } from './auth.service';
import { Email } from '../../shared/entities/email.entity';
import { Player } from '../../players/entities/player.entity';
import { Profile } from '../../shared/entities/profile.entity';
import { ProfileRole } from '../../shared/entities/profile-role.entity';

describe('AccountsService (SPEC-014)', () => {
  let service: AccountsService;
  let authRepository: jest.Mocked<AuthRepository>;
  let authService: jest.Mocked<AuthService>;
  let dataSource: { createQueryRunner: jest.Mock };

  const makeQueryRunner = (repos: Map<unknown, Record<string, jest.Mock>>) => ({
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager: {
      getRepository: jest.fn((entity: unknown) => repos.get(entity)),
    },
  });

  beforeEach(() => {
    authRepository = {
      findAllProfiles: jest.fn(),
      findAllRolesWithPermissions: jest.fn(),
      findRolesByNames: jest.fn(),
      findProfileById: jest.fn(),
      countProfilesWithRole: jest.fn(),
      findUnlinkedPlayers: jest.fn(),
    } as unknown as jest.Mocked<AuthRepository>;

    authService = {
      hashPassword: jest.fn().mockResolvedValue('$2a$10$hashed'),
      toAuthUser: jest.fn((p: Profile) => ({
        profileKey: p.profileKey,
        email: p.email?.address ?? '',
        playerKey: p.player_profileKey ?? null,
        displayName: p.player
          ? `${p.player.firstName} ${p.player.firstLastname}`
          : (p.email?.address ?? '').split('@')[0],
        roles: (p.profileRoles ?? []).map((pr) => pr.role?.roleName).filter(Boolean),
        permissions: [],
        player: p.player
          ? {
              profileKey: p.player.profileKey,
              firstName: p.player.firstName,
              firstLastname: p.player.firstLastname,
            }
          : null,
      })),
    } as unknown as jest.Mocked<AuthService>;

    dataSource = { createQueryRunner: jest.fn() };

    service = new AccountsService(
      authRepository,
      authService,
      dataSource as unknown as DataSource,
    );
  });

  it('creates a STAFF account without Player (Player_profileKey = NULL)', async () => {
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 2, roleName: 'STAFF' } as never,
    ]);

    const emailQb = {
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    };
    const emailRepo = {
      createQueryBuilder: jest.fn(() => emailQb),
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ emailKey: 20, address: 'staff@tamanaco.com', Player_profileKey: null }),
    };
    const profileRepo = {
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileKey: 7, email_emailKey: 20, player_profileKey: null }),
    };
    const profileRoleRepo = {
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileRoleKey: 1 }),
    };
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, emailRepo],
        [Player, {}],
        [Profile, profileRepo],
        [ProfileRole, profileRoleRepo],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValue(qr);

    authRepository.findProfileById.mockResolvedValue({
      profileKey: 7,
      profileCreationDate: new Date(),
      player_profileKey: null,
      email: { emailKey: 20, address: 'staff@tamanaco.com' },
      player: null,
      profileRoles: [{ role: { roleName: 'STAFF' } }],
    } as unknown as Profile);

    const created = await service.createProfile({
      email: 'STAFF@tamanaco.com',
      password: 'Password123!',
      roleNames: ['staff'],
    });

    expect(created.profileKey).toBe(7);
    expect(created.playerKey).toBeNull();
    expect(created.roles).toEqual(['STAFF']);
    expect((created as unknown as Record<string, unknown>).hashPassword).toBeUndefined();
    expect(qr.commitTransaction).toHaveBeenCalledTimes(1);
  });

  it('activates a Profile linked to an existing Player reusing their unique Email', async () => {
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 3, roleName: 'PLAYER' } as never,
    ]);

    const playerRepo = {
      findOne: jest.fn().mockResolvedValue({
        profileKey: 10,
        firstName: 'Luis',
        firstLastname: 'Gomez',
        emails: [{ emailKey: 33, address: 'luis@tamanaco.com', Player_profileKey: 10 }],
        profile: null,
      }),
    };
    const profileRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileKey: 8, email_emailKey: 33, player_profileKey: 10 }),
    };
    const profileRoleRepo = {
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileRoleKey: 2 }),
    };
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, {}],
        [Player, playerRepo],
        [Profile, profileRepo],
        [ProfileRole, profileRoleRepo],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValue(qr);

    authRepository.findProfileById.mockResolvedValue({
      profileKey: 8,
      profileCreationDate: new Date(),
      player_profileKey: 10,
      email: { emailKey: 33, address: 'luis@tamanaco.com' },
      player: { profileKey: 10, firstName: 'Luis', firstLastname: 'Gomez' },
      profileRoles: [{ role: { roleName: 'PLAYER' } }],
    } as unknown as Profile);

    const created = await service.createProfile({
      playerKey: 10,
      password: 'Password123!',
    });

    expect(created.playerKey).toBe(10);
    expect(created.roles).toEqual(['PLAYER']);
    expect(qr.commitTransaction).toHaveBeenCalledTimes(1);
  });

  it('rejects activating a Profile when Player already has one (409 Conflict)', async () => {
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 3, roleName: 'PLAYER' } as never,
    ]);
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, {}],
        [
          Player,
          {
            findOne: jest.fn().mockResolvedValue({
              profileKey: 10,
              profile: { profileKey: 8 },
              emails: [],
            }),
          },
        ],
        [Profile, {}],
        [ProfileRole, {}],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValue(qr);

    await expect(
      service.createProfile({ playerKey: 10, password: 'Password123!' }),
    ).rejects.toThrow(ConflictException);
    expect(qr.rollbackTransaction).toHaveBeenCalledTimes(1);
  });

  it('rejects activating a Profile for non-existent Player (404 Not Found)', async () => {
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 3, roleName: 'PLAYER' } as never,
    ]);
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, {}],
        [Player, { findOne: jest.fn().mockResolvedValue(null) }],
        [Profile, {}],
        [ProfileRole, {}],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValue(qr);

    await expect(
      service.createProfile({ playerKey: 999, password: 'Password123!' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('blocks removing ADMIN role from the last active ADMIN (anti-lockout 400)', async () => {
    authRepository.findProfileById.mockResolvedValue({
      profileKey: 1,
      profileRoles: [{ role: { roleName: 'ADMIN' } }],
    } as unknown as Profile);
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 2, roleName: 'STAFF' } as never,
    ]);
    authRepository.countProfilesWithRole.mockResolvedValue(1);

    await expect(
      service.updateProfileRoles(1, { roleNames: ['STAFF'] }),
    ).rejects.toThrow(BadRequestException);
    expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
  });

  it('replaces profile roles transactionally on updateProfileRoles() happy path', async () => {
    authRepository.findProfileById
      .mockResolvedValueOnce({
        profileKey: 2,
        profileRoles: [{ role: { roleName: 'PLAYER' } }],
      } as unknown as Profile)
      .mockResolvedValueOnce({
        profileKey: 2,
        profileCreationDate: new Date(),
        player_profileKey: null,
        email: { emailKey: 20, address: 'staff@tamanaco.com' },
        player: null,
        profileRoles: [{ role: { roleName: 'STAFF' } }],
      } as unknown as Profile);
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 2, roleName: 'STAFF' } as never,
    ]);

    const profileRoleRepo = {
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileRoleKey: 10 }),
    };
    const qr = makeQueryRunner(new Map<unknown, Record<string, jest.Mock>>([[ProfileRole, profileRoleRepo]]));
    dataSource.createQueryRunner.mockReturnValue(qr);

    const updated = await service.updateProfileRoles(2, { roleNames: ['staff'] });

    expect(profileRoleRepo.delete).toHaveBeenCalledWith({ profile_profileKey: 2 });
    expect(profileRoleRepo.save).toHaveBeenCalledWith({ profile_profileKey: 2, role_roleKey: 2 });
    expect(qr.commitTransaction).toHaveBeenCalledTimes(1);
    expect(updated.roles).toEqual(['STAFF']);
  });

  // --- SPEC-028 ---

  it('SPEC-028: lists unlinked players with sorted emails and nullable identityDocument', async () => {
    authRepository.findUnlinkedPlayers.mockResolvedValue([
      {
        profileKey: 15,
        firstName: 'Ana',
        firstLastname: 'Perez',
        identityDocument: { type: 'V', docNumber: '20123456' },
        emails: [
          { emailKey: 5, address: 'ana.alt@tamanaco.com' },
          { emailKey: 2, address: 'ana@tamanaco.com' },
        ],
      },
      {
        profileKey: 16,
        firstName: 'Juan',
        firstLastname: 'Soto',
        identityDocument: null,
        emails: [],
      },
    ] as never);

    const result = await service.listUnlinkedPlayers();
    expect(result).toEqual([
      {
        playerKey: 15,
        firstName: 'Ana',
        firstLastname: 'Perez',
        fullName: 'Ana Perez',
        identityDocument: { type: 'V', docNumber: '20123456' },
        emails: [
          { emailKey: 2, address: 'ana@tamanaco.com' },
          { emailKey: 5, address: 'ana.alt@tamanaco.com' },
        ],
      },
      {
        playerKey: 16,
        firstName: 'Juan',
        firstLastname: 'Soto',
        fullName: 'Juan Soto',
        identityDocument: null,
        emails: [],
      },
    ]);
  });

  it('SPEC-028: rejects assigning PLAYER role to account without playerKey on create and update', async () => {
    await expect(
      service.createProfile({
        email: 'otro@tamanaco.com',
        password: 'Password123!',
        roleNames: ['PLAYER'],
      }),
    ).rejects.toThrow(BadRequestException);

    authRepository.findProfileById.mockResolvedValue({
      profileKey: 3,
      player_profileKey: null,
      profileRoles: [{ role: { roleName: 'STAFF' } }],
    } as unknown as Profile);

    await expect(
      service.updateProfileRoles(3, { roleNames: ['STAFF', 'PLAYER'] }),
    ).rejects.toThrow(BadRequestException);
    expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
  });

  it('SPEC-028: updateProfileEmail handles no-op, update, player email repoint, 409 and 404', async () => {
    authRepository.findProfileById.mockResolvedValueOnce(null);
    await expect(
      service.updateProfileEmail(999, { email: 'new@tamanaco.com' }),
    ).rejects.toThrow(NotFoundException);

    // No-op when normalized email matches current email
    authRepository.findProfileById.mockResolvedValueOnce({
      profileKey: 2,
      profileCreationDate: new Date(),
      player_profileKey: null,
      email_emailKey: 20,
      email: { emailKey: 20, address: 'staff@tamanaco.com' },
      player: null,
      profileRoles: [{ role: { roleName: 'STAFF' } }],
    } as unknown as Profile);

    const noopRes = await service.updateProfileEmail(2, { email: ' STAFF@tamanaco.com ' });
    expect(noopRes.email).toBe('staff@tamanaco.com');
    expect(dataSource.createQueryRunner).not.toHaveBeenCalled();

    // Update email address when available
    authRepository.findProfileById
      .mockResolvedValueOnce({
        profileKey: 2,
        email_emailKey: 20,
        player_profileKey: null,
        email: { emailKey: 20, address: 'staff@tamanaco.com' },
        profileRoles: [{ role: { roleName: 'STAFF' } }],
      } as unknown as Profile)
      .mockResolvedValueOnce({
        profileKey: 2,
        profileCreationDate: new Date(),
        player_profileKey: null,
        email_emailKey: 20,
        email: { emailKey: 20, address: 'nuevo@tamanaco.com' },
        player: null,
        profileRoles: [{ role: { roleName: 'STAFF' } }],
      } as unknown as Profile);

    const emailQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    };
    const emailRepo = {
      createQueryBuilder: jest.fn(() => emailQb),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const profileRepo = { update: jest.fn().mockResolvedValue({ affected: 1 }) };
    const qrUpdate = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, emailRepo],
        [Profile, profileRepo],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qrUpdate);

    const updated = await service.updateProfileEmail(2, { email: 'NUEVO@tamanaco.com' });
    expect(emailRepo.update).toHaveBeenCalledWith(
      { emailKey: 20 },
      { address: 'nuevo@tamanaco.com' },
    );
    expect(qrUpdate.commitTransaction).toHaveBeenCalledTimes(1);
    expect(updated.email).toBe('nuevo@tamanaco.com');

    // Repoint to another email owned by the same player without Profile
    authRepository.findProfileById
      .mockResolvedValueOnce({
        profileKey: 8,
        email_emailKey: 33,
        player_profileKey: 10,
        email: { emailKey: 33, address: 'luis@tamanaco.com' },
        profileRoles: [{ role: { roleName: 'PLAYER' } }],
      } as unknown as Profile)
      .mockResolvedValueOnce({
        profileKey: 8,
        profileCreationDate: new Date(),
        player_profileKey: 10,
        email_emailKey: 34,
        email: { emailKey: 34, address: 'luis.alt@tamanaco.com' },
        player: { profileKey: 10, firstName: 'Luis', firstLastname: 'Gomez' },
        profileRoles: [{ role: { roleName: 'PLAYER' } }],
      } as unknown as Profile);

    const repointQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({
        emailKey: 34,
        address: 'luis.alt@tamanaco.com',
        Player_profileKey: 10,
        profiles: [],
      }),
    };
    const qrRepoint = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, { createQueryBuilder: jest.fn(() => repointQb), update: jest.fn() }],
        [Profile, { update: jest.fn().mockResolvedValue({ affected: 1 }) }],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qrRepoint);

    const repointed = await service.updateProfileEmail(8, { email: 'luis.alt@tamanaco.com' });
    expect(qrRepoint.manager.getRepository(Profile).update).toHaveBeenCalledWith(
      { profileKey: 8 },
      { email_emailKey: 34 },
    );
    expect(repointed.email).toBe('luis.alt@tamanaco.com');

    // Conflict when email belongs to another account
    authRepository.findProfileById.mockResolvedValueOnce({
      profileKey: 2,
      email_emailKey: 20,
      player_profileKey: null,
      email: { emailKey: 20, address: 'staff@tamanaco.com' },
      profileRoles: [{ role: { roleName: 'STAFF' } }],
    } as unknown as Profile);
    const conflictQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({
        emailKey: 99,
        address: 'taken@tamanaco.com',
        Player_profileKey: null,
        profiles: [{ profileKey: 1 }],
      }),
    };
    const qrConflict = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, { createQueryBuilder: jest.fn(() => conflictQb), update: jest.fn() }],
        [Profile, { update: jest.fn() }],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qrConflict);

    await expect(
      service.updateProfileEmail(2, { email: 'taken@tamanaco.com' }),
    ).rejects.toThrow(ConflictException);
    expect(qrConflict.rollbackTransaction).toHaveBeenCalledTimes(1);
  });

  it('SPEC-028: resetProfilePassword hashes password and never exposes hash', async () => {
    authRepository.findProfileById.mockResolvedValueOnce(null);
    await expect(
      service.resetProfilePassword(404, { password: 'NewPassword123!' }),
    ).rejects.toThrow(NotFoundException);

    authRepository.findProfileById.mockResolvedValueOnce({
      profileKey: 5,
      email_emailKey: 20,
    } as unknown as Profile);
    const profileRepo = { update: jest.fn().mockResolvedValue({ affected: 1 }) };
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([[Profile, profileRepo]]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qr);

    const res = await service.resetProfilePassword(5, { password: 'NewPassword123!' });
    expect(authService.hashPassword).toHaveBeenCalledWith('NewPassword123!');
    expect(profileRepo.update).toHaveBeenCalledWith(
      { profileKey: 5 },
      { hashPassword: '$2a$10$hashed' },
    );
    expect(qr.commitTransaction).toHaveBeenCalledTimes(1);
    expect(res).toEqual({
      message: 'Contraseña actualizada correctamente.',
      profileKey: 5,
    });
    expect((res as unknown as Record<string, unknown>).hashPassword).toBeUndefined();
  });

  it('SPEC-028: deleteProfile enforces last-ADMIN anti-lockout, cleans orphan Email for STAFF, and preserves Player', async () => {
    authRepository.findProfileById.mockResolvedValueOnce(null);
    await expect(service.deleteProfile(999)).rejects.toThrow(NotFoundException);

    // Block deleting the last ADMIN
    authRepository.findProfileById.mockResolvedValueOnce({
      profileKey: 1,
      player_profileKey: null,
      email_emailKey: 10,
      email: { emailKey: 10, Player_profileKey: null },
      profileRoles: [{ role: { roleName: 'ADMIN' } }],
    } as unknown as Profile);
    authRepository.countProfilesWithRole.mockResolvedValueOnce(1);

    await expect(service.deleteProfile(1)).rejects.toThrow(BadRequestException);
    expect(dataSource.createQueryRunner).not.toHaveBeenCalled();

    // Delete STAFF without Player -> removes orphan Email too
    authRepository.findProfileById.mockResolvedValueOnce({
      profileKey: 7,
      player_profileKey: null,
      email_emailKey: 20,
      email: { emailKey: 20, Player_profileKey: null },
      profileRoles: [{ role: { roleName: 'STAFF' } }],
    } as unknown as Profile);
    const staffEmailRepo = { delete: jest.fn().mockResolvedValue({ affected: 1 }) };
    const staffProfileRepo = { delete: jest.fn().mockResolvedValue({ affected: 1 }) };
    const staffRoleRepo = { delete: jest.fn().mockResolvedValue({ affected: 1 }) };
    const qrStaff = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [ProfileRole, staffRoleRepo],
        [Profile, staffProfileRepo],
        [Email, staffEmailRepo],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qrStaff);

    const delStaff = await service.deleteProfile(7);
    expect(staffRoleRepo.delete).toHaveBeenCalledWith({ profile_profileKey: 7 });
    expect(staffProfileRepo.delete).toHaveBeenCalledWith({ profileKey: 7 });
    expect(staffEmailRepo.delete).toHaveBeenCalledWith({ emailKey: 20 });
    expect(delStaff.preservedPlayerKey).toBeNull();

    // Delete linked PLAYER -> preserves Player and Email
    authRepository.findProfileById.mockResolvedValueOnce({
      profileKey: 8,
      player_profileKey: 10,
      email_emailKey: 33,
      email: { emailKey: 33, Player_profileKey: 10 },
      profileRoles: [{ role: { roleName: 'PLAYER' } }],
    } as unknown as Profile);
    const playerEmailRepo = { delete: jest.fn() };
    const playerProfileRepo = { delete: jest.fn().mockResolvedValue({ affected: 1 }) };
    const playerRoleRepo = { delete: jest.fn().mockResolvedValue({ affected: 1 }) };
    const qrPlayer = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [ProfileRole, playerRoleRepo],
        [Profile, playerProfileRepo],
        [Email, playerEmailRepo],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qrPlayer);

    const delPlayer = await service.deleteProfile(8);
    expect(playerEmailRepo.delete).not.toHaveBeenCalled();
    expect(delPlayer.preservedPlayerKey).toBe(10);

    // Delete one ADMIN when >= 2 ADMINs exist -> allowed
    authRepository.findProfileById.mockResolvedValueOnce({
      profileKey: 2,
      player_profileKey: null,
      email_emailKey: 11,
      email: { emailKey: 11, Player_profileKey: null },
      profileRoles: [{ role: { roleName: 'ADMIN' } }],
    } as unknown as Profile);
    authRepository.countProfilesWithRole.mockResolvedValueOnce(2);
    const qrAdmin2 = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [ProfileRole, { delete: jest.fn().mockResolvedValue({ affected: 1 }) }],
        [Profile, { delete: jest.fn().mockResolvedValue({ affected: 1 }) }],
        [Email, { delete: jest.fn().mockResolvedValue({ affected: 1 }) }],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qrAdmin2);

    const delAdmin2 = await service.deleteProfile(2);
    expect(delAdmin2.profileKey).toBe(2);
    expect(qrAdmin2.commitTransaction).toHaveBeenCalledTimes(1);
  });

  it('deleteProfile rolls back with 404 when profileRepo.delete affects 0 rows', async () => {
    authRepository.findProfileById.mockResolvedValueOnce({
      profileKey: 77,
      player_profileKey: null,
      email_emailKey: 50,
      email: { emailKey: 50, Player_profileKey: null },
      profileRoles: [{ role: { roleName: 'STAFF' } }],
    } as unknown as Profile);
    const emailRepo = { delete: jest.fn() };
    const profileRepo = { delete: jest.fn().mockResolvedValue({ affected: 0 }) };
    const roleRepo = { delete: jest.fn().mockResolvedValue({ affected: 0 }) };
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [ProfileRole, roleRepo],
        [Profile, profileRepo],
        [Email, emailRepo],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qr);

    await expect(service.deleteProfile(77)).rejects.toThrow(NotFoundException);
    expect(emailRepo.delete).not.toHaveBeenCalled();
    expect(qr.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(qr.commitTransaction).not.toHaveBeenCalled();
  });

  it('deleteProfile maps PG 23503 to ConflictException (409) and 23502 to BadRequestException (400)', async () => {
    const mockStaffProfile = {
      profileKey: 78,
      player_profileKey: null,
      email_emailKey: 51,
      email: { emailKey: 51, Player_profileKey: null },
      profileRoles: [{ role: { roleName: 'STAFF' } }],
    } as unknown as Profile;

    const fkErr = new QueryFailedError('DELETE FROM profile', [], {
      code: '23503',
      detail: 'still referenced',
    } as unknown as Error);
    authRepository.findProfileById.mockResolvedValueOnce(mockStaffProfile);
    const qrFk = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [ProfileRole, { delete: jest.fn().mockResolvedValue({ affected: 1 }) }],
        [Profile, { delete: jest.fn().mockRejectedValue(fkErr) }],
        [Email, { delete: jest.fn() }],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qrFk);

    await expect(service.deleteProfile(78)).rejects.toThrow(ConflictException);
    expect(qrFk.rollbackTransaction).toHaveBeenCalledTimes(1);

    const notNullErr = new QueryFailedError('DELETE FROM profile', [], {
      code: '23502',
      detail: 'null value',
    } as unknown as Error);
    authRepository.findProfileById.mockResolvedValueOnce(mockStaffProfile);
    const qrNotNull = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [ProfileRole, { delete: jest.fn().mockResolvedValue({ affected: 1 }) }],
        [Profile, { delete: jest.fn().mockRejectedValue(notNullErr) }],
        [Email, { delete: jest.fn() }],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValueOnce(qrNotNull);

    await expect(service.deleteProfile(78)).rejects.toThrow(BadRequestException);
    expect(qrNotNull.rollbackTransaction).toHaveBeenCalledTimes(1);
  });
});
