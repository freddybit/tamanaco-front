import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  Injectable,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AccountsController } from './controllers/accounts.controller';
import { AccountsService } from './services/accounts.service';
import { PermissionsGuard } from './guards/permissions.guard';
import type { AuthUserDto } from './interfaces/auth.interfaces';

const USERS: Record<string, AuthUserDto> = {
  admin: {
    profileKey: 1,
    email: 'admin@tamanaco.test',
    playerKey: null,
    displayName: 'Admin',
    roles: ['ADMIN'],
    permissions: [
      'backoffice:access',
      'accounts:read',
      'accounts:manage',
      'players:read',
    ],
    player: null,
  },
  staff: {
    profileKey: 2,
    email: 'staff@tamanaco.test',
    playerKey: null,
    displayName: 'Staff',
    roles: ['STAFF'],
    permissions: [
      'backoffice:access',
      'players:read',
      'players:create',
      'players:update',
      'players:delete',
      'payments:read',
      'categories:read',
      'tournaments:read',
      'matches:read',
    ],
    player: null,
  },
  player: {
    profileKey: 3,
    email: 'player@tamanaco.test',
    playerKey: 101,
    displayName: 'Player',
    roles: ['PLAYER'],
    permissions: ['players:read_self', 'payments:read_self', 'tournaments:read_self'],
    player: { profileKey: 101, firstName: 'Carlos', firstLastname: 'Mendoza' },
  },
};

@Injectable()
class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthUserDto;
    }>();
    const key = req.headers['x-test-user'];
    if (!key || !USERS[key]) {
      throw new UnauthorizedException('Token de autenticación requerido');
    }
    req.user = USERS[key];
    return true;
  }
}

describe('Accounts RBAC HTTP Matrix (SPEC-028)', () => {
  let app: INestApplication;

  const sampleProfile = {
    profileKey: 10,
    email: 'staff.nuevo@tamanaco.test',
    playerKey: null,
    displayName: 'staff.nuevo',
    profileCreationDate: new Date('2026-12-26T12:00:00Z'),
    roles: ['STAFF'],
    permissions: ['backoffice:access'],
    player: null,
  };

  const accountsServiceMock = {
    listProfiles: jest.fn(async () => [sampleProfile]),
    listRoles: jest.fn(async () => [
      { roleKey: 1, roleName: 'ADMIN', roleDescription: null, permissions: [] },
    ]),
    listUnlinkedPlayers: jest.fn(async () => [
      {
        playerKey: 25,
        firstName: 'Ana',
        firstLastname: 'Perez',
        fullName: 'Ana Perez',
        identityDocument: { type: 'V', docNumber: '25000111' },
        emails: [{ emailKey: 5, address: 'ana@tamanaco.test' }],
      },
    ]),
    createProfile: jest.fn(async () => sampleProfile),
    updateProfileRoles: jest.fn(async () => sampleProfile),
    updateProfileEmail: jest.fn(async () => sampleProfile),
    resetProfilePassword: jest.fn(async () => ({
      message: 'Contraseña actualizada correctamente.',
      profileKey: 10,
    })),
    deleteProfile: jest.fn(async () => ({
      message: 'Cuenta eliminada correctamente.',
      profileKey: 10,
      preservedPlayerKey: null,
    })),
  };

  const endpoints: Array<{
    method: 'get' | 'post' | 'put' | 'patch' | 'delete';
    path: string;
    body?: Record<string, unknown>;
    adminStatus: number;
  }> = [
    { method: 'get', path: '/accounts/profiles', adminStatus: 200 },
    { method: 'get', path: '/accounts/roles', adminStatus: 200 },
    { method: 'get', path: '/accounts/unlinked-players', adminStatus: 200 },
    {
      method: 'post',
      path: '/accounts/profiles',
      body: { email: 'new@tamanaco.test', password: 'Password123!', roleNames: ['STAFF'] },
      adminStatus: 201,
    },
    {
      method: 'put',
      path: '/accounts/profiles/10/roles',
      body: { roleNames: ['STAFF'] },
      adminStatus: 200,
    },
    {
      method: 'patch',
      path: '/accounts/profiles/10/email',
      body: { email: 'updated@tamanaco.test' },
      adminStatus: 200,
    },
    {
      method: 'patch',
      path: '/accounts/profiles/10/password',
      body: { password: 'NewPassword123!' },
      adminStatus: 200,
    },
    { method: 'delete', path: '/accounts/profiles/10', adminStatus: 200 },
  ];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AccountsController],
      providers: [
        { provide: AccountsService, useValue: accountsServiceMock },
        { provide: APP_GUARD, useClass: TestAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 401 Unauthorized on all 8 /accounts/** endpoints without auth header', async () => {
    for (const ep of endpoints) {
      const req = request(app.getHttpServer())[ep.method](ep.path);
      if (ep.body) req.send(ep.body);
      await req.expect(401);
    }
  });

  it('returns 403 Forbidden for STAFF on all 8 /accounts/** endpoints', async () => {
    for (const ep of endpoints) {
      const req = request(app.getHttpServer())
        [ep.method](ep.path)
        .set('x-test-user', 'staff');
      if (ep.body) req.send(ep.body);
      await req.expect(403);
    }
  });

  it('returns 403 Forbidden for PLAYER on all 8 /accounts/** endpoints', async () => {
    for (const ep of endpoints) {
      const req = request(app.getHttpServer())
        [ep.method](ep.path)
        .set('x-test-user', 'player');
      if (ep.body) req.send(ep.body);
      await req.expect(403);
    }
  });

  it('allows ADMIN on all 8 /accounts/** endpoints', async () => {
    for (const ep of endpoints) {
      const req = request(app.getHttpServer())
        [ep.method](ep.path)
        .set('x-test-user', 'admin');
      if (ep.body) req.send(ep.body);
      await req.expect(ep.adminStatus);
    }
  });

  it('enforces DTO validation and forbidNonWhitelisted on email/password endpoints', async () => {
    await request(app.getHttpServer())
      .patch('/accounts/profiles/10/email')
      .set('x-test-user', 'admin')
      .send({ email: 'not-an-email' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/accounts/profiles/10/email')
      .set('x-test-user', 'admin')
      .send({ email: 'ok@tamanaco.test', extraField: true })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/accounts/profiles/10/password')
      .set('x-test-user', 'admin')
      .send({ password: 'short' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/accounts/profiles/10/password')
      .set('x-test-user', 'admin')
      .send({ password: 'ValidPassword123!', hashPassword: 'hack' })
      .expect(400);

    await request(app.getHttpServer())
      .delete('/accounts/profiles/not-a-number')
      .set('x-test-user', 'admin')
      .expect(400);
  });
});
