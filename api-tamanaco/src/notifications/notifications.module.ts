import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Profile } from '../shared/entities/profile.entity';
import { DeviceToken } from './entities/device-token.entity';
import { DeviceTokenRepository } from './repositories/device-token.repository';
import { FcmService } from './services/fcm.service';
import { NotificationsService } from './services/notifications.service';
import { NotificationsController } from './controllers/notifications.controller';

@Module({
  imports: [TypeOrmModule.forFeature([DeviceToken, Profile])],
  controllers: [NotificationsController],
  providers: [DeviceTokenRepository, FcmService, NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
