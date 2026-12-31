import { ConfigService } from '@nestjs/config';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { FcmService } from './fcm.service';

jest.mock('firebase-admin/app', () => ({
  getApps: jest.fn(() => []),
  initializeApp: jest.fn(),
  cert: jest.fn((cfg) => ({ type: 'cert', cfg })),
  applicationDefault: jest.fn(() => ({ type: 'adc' })),
}));

jest.mock('firebase-admin/messaging', () => ({
  getMessaging: jest.fn(),
}));

describe('FcmService', () => {
  const mockedGetApps = getApps as jest.Mock;
  const mockedInitializeApp = initializeApp as jest.Mock;
  const mockedCert = cert as jest.Mock;
  const mockedApplicationDefault = applicationDefault as jest.Mock;
  const mockedGetMessaging = getMessaging as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetApps.mockReturnValue([]);
  });

  function createConfig(values: Record<string, string | undefined>): ConfigService {
    return {
      get: jest.fn((key: string) => values[key]),
    } as unknown as ConfigService;
  }

  it('degrades gracefully without throwing when Firebase env vars are missing', async () => {
    const service = new FcmService(createConfig({}));
    expect(() => service.onModuleInit()).not.toThrow();
    expect(service.isEnabled()).toBe(false);

    const res = await service.sendMulticast({
      tokens: ['token-1234567890'],
      title: 'Hola',
      body: 'Prueba',
      channelId: 'tamanaco_match_results',
    });
    expect(res).toEqual({
      successCount: 0,
      failureCount: 0,
      invalidTokens: [],
    });
    expect(mockedInitializeApp).not.toHaveBeenCalled();
  });

  it('normalizes escaped newlines in FIREBASE_PRIVATE_KEY and sends properly shaped multicast message', async () => {
    const sendEachForMulticast = jest.fn().mockResolvedValue({
      successCount: 1,
      failureCount: 2,
      responses: [
        { success: true },
        {
          success: false,
          error: { code: 'messaging/registration-token-not-registered' },
        },
        {
          success: false,
          error: { code: 'messaging/internal-error' },
        },
      ],
    });

    mockedInitializeApp.mockReturnValue({ name: 'tamanaco-fcm' });
    mockedGetMessaging.mockReturnValue({ sendEachForMulticast });

    const service = new FcmService(
      createConfig({
        FIREBASE_PROJECT_ID: 'tamanaco-prod',
        FIREBASE_CLIENT_EMAIL: 'fcm@tamanaco-prod.iam.gserviceaccount.com',
        FIREBASE_PRIVATE_KEY: '"-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n"',
      }),
    );

    service.onModuleInit();
    expect(service.isEnabled()).toBe(true);
    expect(mockedCert).toHaveBeenCalledWith({
      projectId: 'tamanaco-prod',
      clientEmail: 'fcm@tamanaco-prod.iam.gserviceaccount.com',
      privateKey: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n',
    });

    const res = await service.sendMulticast({
      tokens: ['tok-ok-123', 'tok-gone-456', 'tok-transient-789'],
      title: 'Resultado por confirmar',
      body: 'Ana Pérez reportó un resultado',
      channelId: 'tamanaco_match_results',
      data: {
        route: '/portal/pending-results',
        matchesTab: 'results',
        tourKey: '7',
      },
    });

    expect(sendEachForMulticast).toHaveBeenCalledWith({
      tokens: ['tok-ok-123', 'tok-gone-456', 'tok-transient-789'],
      notification: {
        title: 'Resultado por confirmar',
        body: 'Ana Pérez reportó un resultado',
      },
      data: {
        route: '/portal/pending-results',
        matchesTab: 'results',
        tourKey: '7',
        channelId: 'tamanaco_match_results',
      },
      android: {
        priority: 'high',
        notification: {
          channelId: 'tamanaco_match_results',
          icon: 'ic_stat_tamanaco',
          sound: 'default',
        },
      },
      apns: {
        headers: {
          'apns-priority': '10',
        },
        payload: {
          aps: {
            sound: 'default',
          },
        },
      },
    });

    expect(res).toEqual({
      successCount: 1,
      failureCount: 2,
      invalidTokens: ['tok-gone-456'],
    });
  });

  it('catches invalid-argument tokens as invalidTokens and never throws on transport errors', async () => {
    const sendEachForMulticast = jest
      .fn()
      .mockResolvedValueOnce({
        successCount: 0,
        failureCount: 1,
        responses: [
          {
            success: false,
            error: { code: 'messaging/invalid-argument' },
          },
        ],
      })
      .mockRejectedValueOnce(new Error('network down'));

    mockedInitializeApp.mockReturnValue({ name: 'tamanaco-fcm' });
    mockedGetMessaging.mockReturnValue({ sendEachForMulticast });

    const service = new FcmService(
      createConfig({
        GOOGLE_APPLICATION_CREDENTIALS: '/tmp/fake-creds.json',
      }),
    );
    service.onModuleInit();
    expect(mockedApplicationDefault).toHaveBeenCalledTimes(1);

    const first = await service.sendMulticast({
      tokens: ['bad-token-12345'],
      title: 'T',
      body: 'B',
      channelId: 'tamanaco_account',
    });
    expect(first.invalidTokens).toEqual(['bad-token-12345']);

    const second = await service.sendMulticast({
      tokens: ['ok-token-12345'],
      title: 'T',
      body: 'B',
      channelId: 'tamanaco_account',
    });
    expect(second).toEqual({
      successCount: 0,
      failureCount: 1,
      invalidTokens: [],
    });
  });
});
