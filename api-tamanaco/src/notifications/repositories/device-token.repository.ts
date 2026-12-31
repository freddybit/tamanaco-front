import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Profile } from '../../shared/entities/profile.entity';
import {
  DevicePlatform,
  DeviceToken,
} from '../entities/device-token.entity';

@Injectable()
export class DeviceTokenRepository {
  constructor(
    @InjectRepository(DeviceToken)
    private readonly deviceTokenRepo: Repository<DeviceToken>,
    @InjectRepository(Profile)
    private readonly profileRepo: Repository<Profile>,
  ) {}

  async upsertForUser(
    userKey: number,
    token: string,
    platform: DevicePlatform,
    deviceName: string | null,
  ): Promise<DeviceToken> {
    const now = new Date();
    await this.deviceTokenRepo
      .createQueryBuilder()
      .insert()
      .into(DeviceToken)
      .values({
        userKey,
        token,
        platform,
        deviceName,
        isActive: true,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .orUpdate(
        [
          'user_key',
          'platform',
          'device_name',
          'is_active',
          'last_seen_at',
          'updated_at',
        ],
        ['token'],
      )
      .execute();

    const saved = await this.deviceTokenRepo.findOne({ where: { token } });
    if (saved) {
      return saved;
    }

    return new DeviceToken({
      userKey,
      token,
      platform,
      deviceName,
      isActive: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }

  async deactivateForUser(userKey: number, token: string): Promise<number> {
    const result = await this.deviceTokenRepo.update(
      { userKey, token },
      { isActive: false, updatedAt: new Date() },
    );
    return result.affected ?? 0;
  }

  async findActiveTokensByUserKeys(userKeys: number[]): Promise<DeviceToken[]> {
    const uniqueKeys = [...new Set(userKeys.filter((k) => Number.isInteger(k) && k > 0))];
    if (uniqueKeys.length === 0) {
      return [];
    }
    return this.deviceTokenRepo.find({
      where: {
        userKey: In(uniqueKeys),
        isActive: true,
      },
    });
  }

  async deactivateTokens(tokens: string[]): Promise<void> {
    const uniqueTokens = [...new Set(tokens.filter((t) => typeof t === 'string' && t.length > 0))];
    if (uniqueTokens.length === 0) {
      return;
    }
    await this.deviceTokenRepo.update(
      { token: In(uniqueTokens) },
      { isActive: false, updatedAt: new Date() },
    );
  }

  async findActiveProfileKeysByPlayerKeys(playerKeys: number[]): Promise<number[]> {
    const uniqueKeys = [...new Set(playerKeys.filter((k) => Number.isInteger(k) && k > 0))];
    if (uniqueKeys.length === 0) {
      return [];
    }
    const profiles = await this.profileRepo.find({
      where: {
        player_profileKey: In(uniqueKeys),
        isActive: true,
      },
      select: { profileKey: true },
    });
    return [...new Set(profiles.map((p) => p.profileKey))];
  }
}
