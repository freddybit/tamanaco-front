import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { RegisterDeviceTokenDto } from '../dto/register-device-token.dto';
import { DeviceTokenRepository } from '../repositories/device-token.repository';
import { FcmService } from './fcm.service';

export interface PushNotificationPayload {
  title: string;
  body: string;
  channelId:
    | 'tamanaco_match_results'
    | 'tamanaco_match_reminders'
    | 'tamanaco_account'
    | 'tamanaco_tournaments';
  data: Record<string, string>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly deviceTokenRepository: DeviceTokenRepository,
    private readonly fcmService: FcmService,
  ) {}

  async registerDevice(user: AuthUserDto, dto: RegisterDeviceTokenDto) {
    const saved = await this.deviceTokenRepository.upsertForUser(
      user.profileKey,
      dto.token,
      dto.platform,
      dto.deviceName ?? null,
    );

    return {
      deviceTokenKey: saved.deviceTokenKey,
      platform: saved.platform,
      deviceName: saved.deviceName,
      isActive: saved.isActive,
      lastSeenAt: saved.lastSeenAt,
    };
  }

  async unregisterDevice(user: AuthUserDto, rawToken: string) {
    const token = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!token) {
      throw new BadRequestException('El token del dispositivo es obligatorio.');
    }

    const affected = await this.deviceTokenRepository.deactivateForUser(
      user.profileKey,
      token,
    );
    return { deactivated: affected > 0 };
  }

  async sendToProfileKeys(
    profileKeys: number[],
    payload: PushNotificationPayload,
  ): Promise<void> {
    try {
      const uniqueProfileKeys = [
        ...new Set(profileKeys.filter((k) => Number.isInteger(k) && k > 0)),
      ];
      if (uniqueProfileKeys.length === 0) {
        return;
      }

      const activeDevices =
        await this.deviceTokenRepository.findActiveTokensByUserKeys(
          uniqueProfileKeys,
        );
      if (activeDevices.length === 0) {
        return;
      }

      const tokens = activeDevices.map((d) => d.token);
      const result = await this.fcmService.sendMulticast({
        tokens,
        title: payload.title,
        body: payload.body,
        channelId: payload.channelId,
        data: {
          ...payload.data,
          channelId: payload.channelId,
        },
      });

      if (result.invalidTokens.length > 0) {
        await this.deviceTokenRepository.deactivateTokens(result.invalidTokens);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `No se pudo despachar notificación push a perfiles: ${msg}`,
      );
    }
  }

  async sendToPlayerKeys(
    playerKeys: number[],
    payload: PushNotificationPayload,
  ): Promise<void> {
    try {
      const uniquePlayerKeys = [
        ...new Set(playerKeys.filter((k) => Number.isInteger(k) && k > 0)),
      ];
      if (uniquePlayerKeys.length === 0) {
        return;
      }

      const profileKeys =
        await this.deviceTokenRepository.findActiveProfileKeysByPlayerKeys(
          uniquePlayerKeys,
        );
      if (profileKeys.length === 0) {
        return;
      }

      await this.sendToProfileKeys(profileKeys, payload);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `No se pudo resolver destinatarios de notificación push: ${msg}`,
      );
    }
  }

  async notifyMatchProposalCreated(params: {
    recipientPlayerKeys: number[];
    tourKey: number;
    tourName: string;
    matchKey: number;
    proposerLabel: string;
    scoreSummary?: string | null;
  }): Promise<void> {
    const scorePart = params.scoreSummary ? ` (${params.scoreSummary})` : '';
    await this.sendToPlayerKeys(params.recipientPlayerKeys, {
      title: 'Resultado por confirmar',
      body: `${params.proposerLabel} reportó un resultado${scorePart} · ${params.tourName}`,
      channelId: 'tamanaco_match_results',
      data: {
        type: 'match_proposal_created',
        route: '/portal/pending-results',
        matchesTab: 'results',
        tourKey: String(params.tourKey),
        matchKey: String(params.matchKey),
        channelId: 'tamanaco_match_results',
      },
    });
  }

  async notifyMatchProposalDisputed(params: {
    recipientProfileKeys?: Array<number | null | undefined>;
    recipientPlayerKeys?: number[];
    excludeProfileKey?: number | null;
    tourKey: number;
    tourName: string;
    matchKey: number;
    disputerLabel: string;
  }): Promise<void> {
    try {
      const resolvedFromPlayers =
        params.recipientPlayerKeys && params.recipientPlayerKeys.length > 0
          ? await this.deviceTokenRepository.findActiveProfileKeysByPlayerKeys(
              params.recipientPlayerKeys,
            )
          : [];

      const explicitProfiles = (params.recipientProfileKeys ?? []).filter(
        (k): k is number => typeof k === 'number' && Number.isInteger(k) && k > 0,
      );

      const recipients = [
        ...new Set([...explicitProfiles, ...resolvedFromPlayers]),
      ].filter((k) => k !== params.excludeProfileKey);

      if (recipients.length === 0) {
        return;
      }

      await this.sendToProfileKeys(recipients, {
        title: 'Resultado en disputa',
        body: `${params.disputerLabel} disputó el resultado del partido · ${params.tourName}`,
        channelId: 'tamanaco_match_results',
        data: {
          type: 'match_proposal_disputed',
          route: '/portal/pending-results',
          matchesTab: 'results',
          tourKey: String(params.tourKey),
          matchKey: String(params.matchKey),
          channelId: 'tamanaco_match_results',
        },
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `No se pudo enviar notificación de disputa: ${msg}`,
      );
    }
  }

  async notifyMatchResultOfficial(params: {
    recipientPlayerKeys: number[];
    tourKey: number;
    tourName: string;
    matchKey: number;
    slot1Label?: string | null;
    slot2Label?: string | null;
    scoreSummary?: string | null;
  }): Promise<void> {
    const matchLabel =
      params.slot1Label && params.slot2Label
        ? `${params.slot1Label} vs ${params.slot2Label}`
        : 'Tu partido';
    const scorePart = params.scoreSummary ? ` (${params.scoreSummary})` : '';

    await this.sendToPlayerKeys(params.recipientPlayerKeys, {
      title: 'Resultado oficial confirmado',
      body: `${matchLabel}${scorePart} · ${params.tourName}`,
      channelId: 'tamanaco_match_results',
      data: {
        type: 'match_result_official',
        route: `/portal/tournaments/${params.tourKey}`,
        tourKey: String(params.tourKey),
        matchKey: String(params.matchKey),
        channelId: 'tamanaco_match_results',
      },
    });
  }

  async notifyMatchAssignedOrUpdated(params: {
    recipientPlayerKeys: number[];
    tourKey: number;
    tourName: string;
    matchKey?: number | null;
    matchLabel?: string | null;
    scheduleSummary?: string | null;
    isScheduleChange?: boolean;
    matchCount?: number;
  }): Promise<void> {
    const isScheduleChange = Boolean(params.isScheduleChange);
    const title = isScheduleChange
      ? 'Cambio de horario o cancha'
      : params.matchCount && params.matchCount > 1
        ? 'Nuevos partidos asignados'
        : 'Nuevo partido asignado';

    let body: string;
    if (params.matchLabel) {
      const schedulePart = params.scheduleSummary
        ? ` · ${params.scheduleSummary}`
        : '';
      body = `${params.matchLabel}${schedulePart} · ${params.tourName}`;
    } else if (params.matchCount && params.matchCount > 1) {
      body = `Tienes ${params.matchCount} nuevos partidos programados en ${params.tourName}.`;
    } else {
      const schedulePart = params.scheduleSummary
        ? ` · ${params.scheduleSummary}`
        : '';
      body = `Revisa tu partido en ${params.tourName}${schedulePart}.`;
    }

    const data: Record<string, string> = {
      type: isScheduleChange ? 'match_schedule_changed' : 'match_assigned',
      route: '/portal/pending-results',
      matchesTab: 'toPlay',
      tourKey: String(params.tourKey),
      channelId: 'tamanaco_match_reminders',
    };
    if (params.matchKey != null) {
      data.matchKey = String(params.matchKey);
    }

    await this.sendToPlayerKeys(params.recipientPlayerKeys, {
      title,
      body,
      channelId: 'tamanaco_match_reminders',
      data,
    });
  }

  async notifyChargeRegistered(params: {
    playerKey: number;
    chargeKey: number;
    amount: number;
    currency: string;
    concept: string;
  }): Promise<void> {
    await this.sendToPlayerKeys([params.playerKey], {
      title: 'Nuevo cargo registrado',
      body: `${params.concept} · ${params.currency} ${params.amount.toFixed(2)}`,
      channelId: 'tamanaco_account',
      data: {
        type: 'charge_registered',
        route: '/portal/profile/account',
        chargeKey: String(params.chargeKey),
        channelId: 'tamanaco_account',
      },
    });
  }

  async notifyAccountPendingRegularization(params: {
    playerKey: number;
  }): Promise<void> {
    await this.sendToPlayerKeys([params.playerKey], {
      title: 'Aviso de estado de cuenta',
      body: 'Tu cuenta presenta cargos pendientes por regularizar.',
      channelId: 'tamanaco_account',
      data: {
        type: 'account_pending_regularization',
        route: '/portal/profile/account',
        channelId: 'tamanaco_account',
      },
    });
  }
}
