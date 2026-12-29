import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaObject } from './entities/media-object.entity';
import { MediaObjectRepository } from './repositories/media-object.repository';
import { StorageService } from './services/storage.service';
import { StorageController } from './controllers/storage.controller';
import { OBJECT_STORAGE_PORT } from './ports/object-storage.port';
import { S3CompatibleStorageAdapter } from './adapters/s3-compatible-storage.adapter';

@Module({
  imports: [TypeOrmModule.forFeature([MediaObject])],
  controllers: [StorageController],
  providers: [
    MediaObjectRepository,
    S3CompatibleStorageAdapter,
    {
      provide: OBJECT_STORAGE_PORT,
      useExisting: S3CompatibleStorageAdapter,
    },
    StorageService,
  ],
  exports: [StorageService, OBJECT_STORAGE_PORT],
})
export class StorageModule {}
