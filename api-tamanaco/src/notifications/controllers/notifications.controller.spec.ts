import {
  BadRequestException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { RegisterDeviceTokenDto } from '../dto/register-device-token.dto';
import type { NotificationsService } from '../services/notifications.service';
import { NotificationsController } from './notifications.controller';

describe('NotificationsController', () => {
  const userA: AuthUserDto = {
    profileKey: 10,
    email: 'a@tamanaco.test',
    playerKey: 100,
    displayName: 'Jugador A',
    roles: ['PLAYER'],
    permissions: [],
    player: { profileKey: 100, firstName: 'Jugador', firstLastname: 'A' },
  };

  let service: jest.Mocked<NotificationsService>;
  let controller: NotificationsController;
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  beforeEach(() => {
    service = {
      registerDevice: jest.fn().mockResolvedValue({
        deviceTokenKey: '1',
        platform: 'ANDROID',
        deviceName: 'Pixel',
        isActive: true,
        lastSeenAt: new Date(),
      }),
      unregisterDevice: jest.fn().mockResolvedValue({ deactivated: true }),
    } as unknown as jest.Mocked<NotificationsService>;

    controller = new NotificationsController(service);
  });

  it('rejects unauthenticated requests when @CurrentUser is missing', () => {
    expect(() =>
      controller.registerDevice(undefined, {
        token: 'fcm-token-1234567890',
        platform: 'ANDROID',
      }),
    ).toThrow(UnauthorizedException);

    expect(() =>
      controller.unregisterDevice(undefined, 'fcm-token-1234567890'),
    ).toThrow(UnauthorizedException);
  });

  it('rejects anti-IDOR injection of userKey/user_key/profileKey via ValidationPipe', async () => {
    await expect(
      pipe.transform(
        {
          token: 'fcm-token-1234567890',
          platform: 'android',
          userKey: 999,
        },
        { type: 'body', metatype: RegisterDeviceTokenDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform(
        {
          token: 'fcm-token-1234567890',
          platform: 'ios',
          user_key: 999,
        },
        { type: 'body', metatype: RegisterDeviceTokenDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform(
        {
          token: 'fcm-token-1234567890',
          platform: 'IOS',
          profileKey: 999,
        },
        { type: 'body', metatype: RegisterDeviceTokenDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('delegates registration and deactivation scoped to authenticated user', async () => {
    const dto = (await pipe.transform(
      {
        token: '  fcm-token-1234567890  ',
        platform: 'android',
        deviceName: '  Pixel 9  ',
      },
      { type: 'body', metatype: RegisterDeviceTokenDto },
    )) as RegisterDeviceTokenDto;

    await controller.registerDevice(userA, dto);
    expect(service.registerDevice).toHaveBeenCalledWith(userA, {
      token: 'fcm-token-1234567890',
      platform: 'ANDROID',
      deviceName: 'Pixel 9',
    });

    await controller.unregisterDevice(userA, 'fcm-token-1234567890');
    expect(service.unregisterDevice).toHaveBeenCalledWith(
      userA,
      'fcm-token-1234567890',
    );
  });
});
