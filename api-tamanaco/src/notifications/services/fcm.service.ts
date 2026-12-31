import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type App,
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} from 'firebase-admin/app';
import { getMessaging, type MulticastMessage } from 'firebase-admin/messaging';

export interface FcmMulticastRequest {
  tokens: string[];
  title: string;
  body: string;
  channelId: string;
  data?: Record<string, string>;
}

export interface FcmMulticastResult {
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
}

const FCM_APP_NAME = 'tamanaco-fcm';
const FCM_BATCH_LIMIT = 500;
const INVALID_TOKEN_ERROR_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-argument',
]);

@Injectable()
export class FcmService implements OnModuleInit {
  private readonly logger = new Logger(FcmService.name);
  private app: App | null = null;
  private enabled = false;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit(): void {
    this.initialize();
  }

  isEnabled(): boolean {
    return this.enabled && this.app !== null;
  }

  private normalizePrivateKey(raw: string): string {
    let key = raw.trim();
    if (
      (key.startsWith('"') && key.endsWith('"')) ||
      (key.startsWith("'") && key.endsWith("'"))
    ) {
      key = key.slice(1, -1);
    }
    return key.replace(/\\n/g, '\n');
  }

  private initialize(): void {
    try {
      const existing = getApps().find((a) => a.name === FCM_APP_NAME);
      if (existing) {
        this.app = existing;
        this.enabled = true;
        return;
      }

      const projectId = this.configService.get<string>('FIREBASE_PROJECT_ID')?.trim();
      const clientEmail = this.configService.get<string>('FIREBASE_CLIENT_EMAIL')?.trim();
      const rawPrivateKey = this.configService.get<string>('FIREBASE_PRIVATE_KEY');

      if (projectId && clientEmail && rawPrivateKey?.trim()) {
        const privateKey = this.normalizePrivateKey(rawPrivateKey);
        this.app = initializeApp(
          {
            credential: cert({
              projectId,
              clientEmail,
              privateKey,
            }),
            projectId,
          },
          FCM_APP_NAME,
        );
        this.enabled = true;
        this.logger.log(
          `Firebase Admin inicializado con credenciales explícitas (proyecto: ${projectId}).`,
        );
        return;
      }

      const gac = this.configService
        .get<string>('GOOGLE_APPLICATION_CREDENTIALS')
        ?.trim();
      const useAdc =
        (this.configService.get<string>('FIREBASE_USE_ADC') ?? '')
          .trim()
          .toLowerCase() === 'true';

      if (gac || useAdc) {
        this.app = initializeApp(
          {
            credential: applicationDefault(),
            ...(projectId ? { projectId } : {}),
          },
          FCM_APP_NAME,
        );
        this.enabled = true;
        this.logger.log(
          'Firebase Admin inicializado con Application Default Credentials.',
        );
        return;
      }

      this.enabled = false;
      this.logger.warn(
        'Firebase Admin no configurado; el envío de notificaciones push FCM queda deshabilitado.',
      );
    } catch (error) {
      this.app = null;
      this.enabled = false;
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `No se pudo inicializar Firebase Admin (${msg}); el envío push FCM queda deshabilitado.`,
      );
    }
  }

  async sendMulticast(
    request: FcmMulticastRequest,
  ): Promise<FcmMulticastResult> {
    if (!this.isEnabled() || !this.app) {
      return { successCount: 0, failureCount: 0, invalidTokens: [] };
    }

    const uniqueTokens = [
      ...new Set(
        request.tokens.filter((t) => typeof t === 'string' && t.trim().length > 0),
      ),
    ];
    if (uniqueTokens.length === 0) {
      return { successCount: 0, failureCount: 0, invalidTokens: [] };
    }

    const stringData: Record<string, string> = {};
    if (request.data) {
      for (const [k, v] of Object.entries(request.data)) {
        if (v !== undefined && v !== null) {
          stringData[k] = String(v);
        }
      }
    }
    stringData.channelId = request.channelId;

    let successCount = 0;
    let failureCount = 0;
    const invalidTokens: string[] = [];
    const messaging = getMessaging(this.app);

    for (let i = 0; i < uniqueTokens.length; i += FCM_BATCH_LIMIT) {
      const batch = uniqueTokens.slice(i, i + FCM_BATCH_LIMIT);
      const message: MulticastMessage = {
        tokens: batch,
        notification: {
          title: request.title,
          body: request.body,
        },
        data: stringData,
        android: {
          priority: 'high',
          notification: {
            channelId: request.channelId,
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
      };

      try {
        const response = await messaging.sendEachForMulticast(message);
        successCount += response.successCount;
        failureCount += response.failureCount;

        response.responses.forEach((resp, idx) => {
          if (!resp.success) {
            const code = resp.error?.code;
            if (code && INVALID_TOKEN_ERROR_CODES.has(code)) {
              invalidTokens.push(batch[idx]);
            }
          }
        });
      } catch (error) {
        failureCount += batch.length;
        const msg = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Error enviando lote FCM: ${msg}`);
      }
    }

    return {
      successCount,
      failureCount,
      invalidTokens: [...new Set(invalidTokens)],
    };
  }
}
