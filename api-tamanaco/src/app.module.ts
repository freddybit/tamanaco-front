import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlayersModule } from './players/players.module';
import { SharedModule } from './shared/shared.module';
import { TournamentsModule } from './tournaments/tournaments.module';
import { TennisCategoriesModule } from './tennis-categories/tennis-categories.module';
import { PaymentsModule } from './payments/payments.module';
import { AuthModule } from './auth/auth.module';
import { StorageModule } from './storage/storage.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          ttl: Number(configService.get('THROTTLE_TTL_MS')) || 60_000,
          limit: Number(configService.get('THROTTLE_GLOBAL_LIMIT')) || 120,
        },
      ],
    }),
    PlayersModule,
    SharedModule,
    AuthModule,
    StorageModule,
    NotificationsModule,
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dbUrl = configService.get<string>('DATABASE_URL') ?? '';
        let isLocal = false;
        try {
          const hostname = new URL(dbUrl).hostname.toLowerCase();
          isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
        } catch {
          isLocal = false;
        }
        const rejectUnauthorized =
          (configService.get<string>('DB_SSL_REJECT_UNAUTHORIZED') ?? 'true')
            .trim()
            .toLowerCase() !== 'false';
        return {
          type: 'postgres',
          url: dbUrl,
          ssl: isLocal ? false : { rejectUnauthorized },
          autoLoadEntities: true,
          synchronize: false,
        };
      },
    }),
    TournamentsModule,
    TennisCategoriesModule,
    PaymentsModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
