import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, QueryRunner, Repository } from 'typeorm';
import { MediaObject } from '../entities/media-object.entity';

@Injectable()
export class MediaObjectRepository {
  constructor(
    @InjectRepository(MediaObject)
    private readonly repo: Repository<MediaObject>,
  ) {}

  async createAndSave(data: Partial<MediaObject>): Promise<MediaObject> {
    const entity = this.repo.create(data);
    return this.repo.save(entity);
  }

  async findByObjectKey(objectKey: string): Promise<MediaObject | null> {
    return this.repo.findOne({ where: { objectKey } });
  }

  async findByObjectKeyWithRunner(
    queryRunner: QueryRunner,
    objectKey: string,
    forUpdate = false,
  ): Promise<MediaObject | null> {
    return queryRunner.manager.findOne(MediaObject, {
      where: { objectKey },
      ...(forUpdate ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
  }

  async saveWithRunner(
    queryRunner: QueryRunner,
    mediaObject: MediaObject,
  ): Promise<MediaObject> {
    return queryRunner.manager.save(MediaObject, mediaObject);
  }

  async countActivePendingByProfile(
    profileKey: number,
    now: Date = new Date(),
  ): Promise<number> {
    return this.repo.count({
      where: {
        uploadedByProfileKey: profileKey,
        status: 'PENDING',
        expiresAt: MoreThan(now),
      },
    });
  }

  async findOrphansForCleanup(
    limit: number,
    now: Date = new Date(),
  ): Promise<MediaObject[]> {
    return this.repo
      .createQueryBuilder('m')
      .where(
        `(m.status = :pendingStatus AND m.expiresAt < :now) OR m.status = :deleteStatus`,
        {
          pendingStatus: 'PENDING',
          deleteStatus: 'PENDING_DELETE',
          now,
        },
      )
      .orderBy('m.createdAt', 'ASC')
      .take(limit)
      .getMany();
  }

  async deleteByObjectKeys(objectKeys: string[]): Promise<number> {
    if (objectKeys.length === 0) return 0;
    const result = await this.repo.delete({ objectKey: In(objectKeys) });
    return result.affected ?? 0;
  }
}
