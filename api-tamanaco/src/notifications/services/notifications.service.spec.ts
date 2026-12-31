import { BadRequestException } from '@nestjs/common';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import type { DeviceTokenRepository } from '../repositories/device-token.repository';
import type { FcmService } from './fcm.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  const userA: AuthUserDto = {
    profileKey: 10,
    email: 'a@tamanaco.test',
    playerKey: 100,
    displayName: 'Jugador A',
    roles: ['PLAYER'],
    permissions: [],
    player: { profileKey: 100, firstName: 'Jugador', firstLastname: 'A' },
  };

  let repo: jest.Mocked<DeviceTokenRepository>;
  let fcm: jest.Mocked<FcmService>;
  let service: NotificationsService;

  beforeEach(() => {
    repo = {
      upsertForUser: jest.fn(),
      deactivateForUser: jest.fn(),
      findActiveTokensByUserKeys: jest.fn(),
      deactivateTokens: jest.fn(),
      findActiveProfileKeysByPlayerKeys: jest.fn(),
    } as unknown as jest.Mocked<DeviceTokenRepository>;

    fcm = {
      isEnabled: jest.fn().mockReturnValue(true),
      sendMulticast: jest.fn().mockResolvedValue({
        successCount: 1,
        failureCount: 0,
        invalidTokens: [],
      }),
    } as unknown as jest.Mocked<FcmService>;

    service = new NotificationsService(repo, fcm);
  });

  it('registerDevice derives user_key exclusively from authenticated JWT user', async () => {
    const now = new Date('2026-12-31T00:00:00.000Z');
    repo.upsertForUser.mockResolvedValue({
      deviceTokenKey: '1',
      userKey: 10,
      token: 'fcm-token-abcdefghij',
      platform: 'ANDROID',
      deviceName: 'Pixel 9',
      isActive: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const res = await service.registerDevice(userA, {
      token: 'fcm-token-abcdefghij',
      platform: 'ANDROID',
      deviceName: 'Pixel 9',
    });

    expect(repo.upsertForUser).toHaveBeenCalledWith(
      10,
      'fcm-token-abcdefghij',
      'ANDROID',
      'Pixel 9',
    );
    expect(res).toEqual({
      deviceTokenKey: '1',
      platform: 'ANDROID',
      deviceName: 'Pixel 9',
      isActive: true,
      lastSeenAt: now,
    });
  });

  it('unregisterDevice enforces anti-IDOR ownership filter via user.profileKey', async () => {
    repo.deactivateForUser.mockResolvedValue(0);
    const res = await service.unregisterDevice(userA, ' token-of-user-b ');
    expect(repo.deactivateForUser).toHaveBeenCalledWith(10, 'token-of-user-b');
    expect(res).toEqual({ deactivated: false });

    await expect(service.unregisterDevice(userA, '   ')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('deactivates invalid tokens reported by FcmService automatically', async () => {
    repo.findActiveTokensByUserKeys.mockResolvedValue([
      { token: 'valid-token-1' } as never,
      { token: 'stale-token-2' } as never,
    ]);
    fcm.sendMulticast.mockResolvedValue({
      successCount: 1,
      failureCount: 1,
      invalidTokens: ['stale-token-2'],
    });

    await service.sendToProfileKeys([10, 10], {
      title: 'T',
      body: 'B',
      channelId: 'tamanaco_match_results',
      data: { route: '/portal/pending-results' },
    });

    expect(repo.findActiveTokensByUserKeys).toHaveBeenCalledWith([10]);
    expect(repo.deactivateTokens).toHaveBeenCalledWith(['stale-token-2']);
  });

  it('swallows FCM and repository errors so callers never abort transactions', async () => {
    repo.findActiveProfileKeysByPlayerKeys.mockRejectedValue(
      new Error('db hiccup'),
    );
    await expect(
      service.notifyChargeRegistered({
        playerKey: 100,
        chargeKey: 5,
        amount: 25,
        currency: 'USD',
        concept: 'Inscripción',
      }),
    ).resolves.toBeUndefined();

    repo.findActiveProfileKeysByPlayerKeys.mockResolvedValue([10]);
    repo.findActiveTokensByUserKeys.mockResolvedValue([
      { token: 'tok-1234567890' } as never,
    ]);
    fcm.sendMulticast.mockRejectedValue(new Error('fcm exploded'));

    await expect(
      service.notifyAccountPendingRegularization({ playerKey: 100 }),
    ).resolves.toBeUndefined();
  });

  it('dispatches domain payloads with expected channels, deep-link routes, and no credit wording', async () => {
    repo.findActiveProfileKeysByPlayerKeys.mockResolvedValue([10, 11]);
    repo.findActiveTokensByUserKeys.mockResolvedValue([
      { token: 'tok-1234567890' } as never,
    ]);

    await service.notifyMatchProposalCreated({
      recipientPlayerKeys: [100],
      tourKey: 7,
      tourName: 'Open Tamanaco',
      matchKey: 42,
      proposerLabel: 'Carlos Pérez',
      scoreSummary: '6-4, 6-2',
    });

    await service.notifyMatchProposalDisputed({
      recipientProfileKeys: [10],
      recipientPlayerKeys: [101],
      excludeProfileKey: 11,
      tourKey: 7,
      tourName: 'Open Tamanaco',
      matchKey: 42,
      disputerLabel: 'Luis Paz',
    });

    await service.notifyMatchResultOfficial({
      recipientPlayerKeys: [100, 101],
      tourKey: 7,
      tourName: 'Open Tamanaco',
      matchKey: 42,
      slot1Label: 'Carlos Pérez',
      slot2Label: 'Luis Paz',
      scoreSummary: '6-4, 6-2',
    });

    await service.notifyMatchAssignedOrUpdated({
      recipientPlayerKeys: [100, 101],
      tourKey: 7,
      tourName: 'Open Tamanaco',
      matchKey: 43,
      matchLabel: 'Carlos Pérez vs Luis Paz',
      isScheduleChange: true,
    });

    await service.notifyChargeRegistered({
      playerKey: 100,
      chargeKey: 99,
      amount: 35.5,
      currency: 'USD',
      concept: 'Inscripción · Open Tamanaco',
    });

    await service.notifyAccountPendingRegularization({ playerKey: 100 });

    const calls = fcm.sendMulticast.mock.calls.map((c) => c[0]);
    expect(calls).toHaveLength(6);

    expect(calls[0].channelId).toBe('tamanaco_match_results');
    expect(calls[0].data).toMatchObject({
      route: '/portal/pending-results',
      matchesTab: 'results',
      tourKey: '7',
      matchKey: '42',
    });

    expect(calls[1].channelId).toBe('tamanaco_match_results');
    expect(calls[1].data).toMatchObject({
      route: '/portal/pending-results',
      matchesTab: 'results',
    });

    expect(calls[2].channelId).toBe('tamanaco_match_results');
    expect(calls[2].data).toMatchObject({
      route: '/portal/tournaments/7',
      tourKey: '7',
      matchKey: '42',
    });

    expect(calls[3].channelId).toBe('tamanaco_match_reminders');
    expect(calls[3].data).toMatchObject({
      route: '/portal/pending-results',
      matchesTab: 'toPlay',
      type: 'match_schedule_changed',
    });

    expect(calls[4].channelId).toBe('tamanaco_account');
    expect(calls[4].data).toMatchObject({
      route: '/portal/profile/account',
      chargeKey: '99',
    });

    expect(calls[5].channelId).toBe('tamanaco_account');
    expect(calls[5].data).toMatchObject({
      route: '/portal/profile/account',
    });

    for (const c of calls) {
      expect(`${c.title} ${c.body}`).not.toMatch(/cr[eé]dito|l[ií]mite/i);
    }
  });
});
