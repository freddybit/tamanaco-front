import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  Injectable,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { FinancesAccountsController } from './controllers/finances-accounts.controller';
import { ChargesController } from './controllers/charges.controller';
import { PaymentsController } from './controllers/payments.controller';
import { FinancesAccountsService } from './services/finances-accounts.service';
import { FinancesLedgerService } from './services/finances-ledger.service';
import { FinancesExportService } from './services/finances-export.service';
import { StatementExportService } from './services/statement-export.service';
import { ChargesService } from './services/charges.service';
import { PaymentsService } from './services/payments.service';
import { AccountRepository } from './repositories/account.repository';
import { ChargeRepository } from './repositories/charge.repository';
import { PaymentRepository } from './repositories/payment.repository';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import type { AuthUserDto } from '../auth/interfaces/auth.interfaces';

const USERS: Record<string, AuthUserDto> = {
  playerA: {
    profileKey: 1,
    email: 'player.a@tamanaco.test',
    playerKey: 101,
    displayName: 'Player A',
    roles: ['PLAYER'],
    permissions: ['players:read_self', 'payments:read_self', 'tournaments:read_self'],
    player: { profileKey: 101, firstName: 'Player', firstLastname: 'Alpha' },
  },
  playerB: {
    profileKey: 2,
    email: 'player.b@tamanaco.test',
    playerKey: 202,
    displayName: 'Player B',
    roles: ['PLAYER'],
    permissions: ['players:read_self', 'payments:read_self', 'tournaments:read_self'],
    player: { profileKey: 202, firstName: 'Player', firstLastname: 'Beta' },
  },
  staff: {
    profileKey: 3,
    email: 'staff@tamanaco.test',
    playerKey: null,
    displayName: 'Staff User',
    roles: ['STAFF'],
    permissions: ['backoffice:access', 'payments:read'],
    player: null,
  },
  admin: {
    profileKey: 4,
    email: 'admin@tamanaco.test',
    playerKey: null,
    displayName: 'Admin User',
    roles: ['ADMIN'],
    permissions: [
      'backoffice:access',
      'payments:read',
      'payments:create',
      'payments:update',
      'payments:delete',
      'payments:read_self',
    ],
    player: null,
  },
};

const makeAccountEntity = (accountKey: number, playerKey: number, name: string, doc: string) => ({
  accountKey,
  accountNumber: 100000 + playerKey,
  statusAccount: 'ACTIVE',
  balance: -25,
  creditLimit: 50,
  currency: 'USD',
  lastPaymentDate: new Date('2026-12-01T12:00:00Z'),
  lastChargeDate: new Date('2026-12-02T12:00:00Z'),
  createdAt: new Date('2026-11-01T12:00:00Z'),
  updatedAt: new Date('2026-12-02T12:00:00Z'),
  player_profileKey: playerKey,
  player: {
    profileKey: playerKey,
    firstName: name,
    secondName: null,
    firstLastname: 'SecretCheck',
    secondLastname: null,
    identityDocument: { type: 'V', docNumber: doc },
    playerClubs: [{ club: { clubName: 'Club Tamanaco' } }],
    playerStatus: [
      { playerStatusKey: 1, playerStatusDate: new Date('2026-12-02T12:00:00Z'), status: { statusName: 'Al día' } },
    ],
  },
  charges: [
    {
      chargeKey: accountKey * 10,
      chargeAmount: '25.00',
      chargeDate: new Date('2026-12-02T12:00:00Z'),
      chargeStatus: 'PENDING',
      paidAmount: '0.00',
      balanceRemaining: '25.00',
      currency: 'USD',
      product_productKey: 1,
      participation_parKey: null,
      account_accountKey: accountKey,
      product: { productDescription: `Cargo privado ${name}`, productPrice: '25.00' },
      paymentAllocations: [],
    },
  ],
  payments: [],
});

@Injectable()
class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ headers: Record<string, string>; user?: AuthUserDto }>();
    const roleKey = req.headers['x-test-user'];
    if (roleKey && USERS[roleKey]) {
      req.user = USERS[roleKey];
    }
    return true;
  }
}

describe('Payments Anti-IDOR HTTP Matrix (SPEC-023 & SPEC-024)', () => {
  let app: INestApplication;
  const accountA = makeAccountEntity(1, 101, 'Alpha', '11111111');
  const accountB = makeAccountEntity(2, 202, 'Beta', '22222222');

  const accountRepositoryMock = {
    findAllWithSummary: jest.fn(async () => [accountA, accountB]),
    findDetailById: jest.fn(async (id: number) =>
      id === 1 ? accountA : id === 2 ? accountB : null,
    ),
    findDetailByPlayerKey: jest.fn(async (pk: number) =>
      pk === 101 ? accountA : pk === 202 ? accountB : null,
    ),
    findAvailableParticipationsByPlayer: jest.fn(async () => []),
  };

  const chargeRepositoryMock = {
    findById: jest.fn(async () => null),
    countByFilters: jest.fn(async () => 0),
    findAll: jest.fn(async () => []),
  };

  const paymentRepositoryMock = {
    findById: jest.fn(async () => null),
    countByFilters: jest.fn(async () => 0),
    findAll: jest.fn(async () => []),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        FinancesAccountsController,
        ChargesController,
        PaymentsController,
      ],
      providers: [
        FinancesAccountsService,
        FinancesExportService,
        StatementExportService,
        ChargesService,
        PaymentsService,
        { provide: FinancesLedgerService, useValue: {} },
        { provide: DataSource, useValue: {} },
        { provide: AccountRepository, useValue: accountRepositoryMock },
        { provide: ChargeRepository, useValue: chargeRepositoryMock },
        { provide: PaymentRepository, useValue: paymentRepositoryMock },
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

  it('allows PLAYER A to view and export ONLY their own statement (JSON and PDF)', async () => {
    const stmtRes = await request(app.getHttpServer())
      .get('/finances/my-account/statement')
      .set('x-test-user', 'playerA')
      .expect(200);
    expect(stmtRes.body.player.profileKey).toBe(101);
    expect(stmtRes.body.charges[0].description).toBe('Cargo privado Alpha');
    expect(JSON.stringify(stmtRes.body)).not.toContain('Beta');

    const pdfRes = await request(app.getHttpServer())
      .get('/finances/my-account/statement/export?format=pdf')
      .set('x-test-user', 'playerA')
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(pdfRes.headers['cache-control']).toBe('no-store');
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.headers['content-disposition']).toContain('attachment; filename="relacion-cuenta-100101-');
    expect((pdfRes.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Default format without query param also returns PDF
    const defaultPdfRes = await request(app.getHttpServer())
      .get('/finances/my-account/statement/export')
      .set('x-test-user', 'playerA')
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((defaultPdfRes.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('rejects csv and xlsx export formats with 400 Bad Request on all 4 endpoints (SPEC-027)', async () => {
    const invalidCases: Array<{ url: string; user: string }> = [
      { url: '/charges/export?format=csv', user: 'admin' },
      { url: '/charges/export?format=xlsx', user: 'staff' },
      { url: '/payments/export?format=csv', user: 'admin' },
      { url: '/payments/export?format=xlsx', user: 'staff' },
      { url: '/finances/my-account/statement/export?format=csv', user: 'playerA' },
      { url: '/finances/my-account/statement/export?format=xlsx', user: 'playerA' },
      { url: '/finances/accounts/2/statement/export?format=csv', user: 'admin' },
      { url: '/finances/accounts/2/statement/export?format=xlsx', user: 'staff' },
    ];
    for (const c of invalidCases) {
      await request(app.getHttpServer())
        .get(c.url)
        .set('x-test-user', c.user)
        .expect(400);
    }
  });

  it('rejects query parameter injection (playerKey/accountKey/profileKey) on /finances/my-account/** with 400', async () => {
    await request(app.getHttpServer())
      .get('/finances/my-account?playerKey=202')
      .set('x-test-user', 'playerA')
      .expect(400);

    await request(app.getHttpServer())
      .get('/finances/my-account/statement?playerKey=202')
      .set('x-test-user', 'playerA')
      .expect(400);

    await request(app.getHttpServer())
      .get('/finances/my-account/statement?accountKey=2')
      .set('x-test-user', 'playerA')
      .expect(400);

    await request(app.getHttpServer())
      .get('/finances/my-account/statement/export?format=pdf&accountKey=2')
      .set('x-test-user', 'playerA')
      .expect(400);

    await request(app.getHttpServer())
      .get('/finances/my-account/statement/export?format=pdf&profileKey=202')
      .set('x-test-user', 'playerA')
      .expect(400);
  });

  it('blocks PLAYER A from ALL administrative and PLAYER B endpoints with 403 Forbidden', async () => {
    const blockedRoutes = [
      '/finances/summary',
      '/finances/accounts',
      '/finances/accounts/2',
      '/finances/accounts/2/statement/export?format=pdf',
      '/finances/accounts/player/202',
      '/charges',
      '/charges/20',
      '/charges/export?format=pdf',
      '/payments',
      '/payments/1',
      '/payments/export?format=pdf',
    ];

    for (const route of blockedRoutes) {
      await request(app.getHttpServer())
        .get(route)
        .set('x-test-user', 'playerA')
        .expect(403);
    }
  });

  it('allows STAFF and ADMIN to export PDF backoffice reports and account statements', async () => {
    for (const user of ['staff', 'admin']) {
      const chRes = await request(app.getHttpServer())
        .get('/charges/export?format=pdf')
        .set('x-test-user', user)
        .expect(200);
      expect(chRes.headers['content-type']).toContain('application/pdf');

      const payRes = await request(app.getHttpServer())
        .get('/payments/export')
        .set('x-test-user', user)
        .expect(200);
      expect(payRes.headers['content-type']).toContain('application/pdf');

      const stmtRes = await request(app.getHttpServer())
        .get('/finances/accounts/2/statement/export?format=pdf')
        .set('x-test-user', user)
        .expect(200);
      expect(stmtRes.headers['content-type']).toContain('application/pdf');
    }
  });

  it('returns 404 when an ADMIN without linked player requests /finances/my-account/statement', async () => {
    await request(app.getHttpServer())
      .get('/finances/my-account/statement')
      .set('x-test-user', 'admin')
      .expect(404);
  });
});
