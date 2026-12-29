import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  DeleteObjectsBatchResult,
  ObjectStoragePort,
  PresignedUploadRequest,
  PresignedUploadResult,
  StoredObjectPayload,
} from '../ports/object-storage.port';

@Injectable()
export class S3CompatibleStorageAdapter implements ObjectStoragePort {
  private readonly logger = new Logger(S3CompatibleStorageAdapter.name);
  private readonly client: S3Client | null;
  private readonly endpoint: string;
  private readonly region: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly publicBaseUrl: string;
  private readonly forcePathStyle: boolean;
  readonly bucket: string;

  constructor(private readonly configService: ConfigService) {
    this.endpoint = (
      this.configService.get<string>('STORAGE_S3_ENDPOINT') ?? ''
    ).trim();
    this.region = (
      this.configService.get<string>('STORAGE_S3_REGION') ?? 'us-east-1'
    ).trim();
    this.bucket = (
      this.configService.get<string>('STORAGE_S3_BUCKET') ?? ''
    ).trim();
    this.accessKeyId = (
      this.configService.get<string>('STORAGE_S3_ACCESS_KEY_ID') ?? ''
    ).trim();
    this.secretAccessKey = (
      this.configService.get<string>('STORAGE_S3_SECRET_ACCESS_KEY') ?? ''
    ).trim();
    this.publicBaseUrl = (
      this.configService.get<string>('STORAGE_PUBLIC_BASE_URL') ?? ''
    )
      .trim()
      .replace(/\/+$/, '');
    const forcePathStyleRaw = (
      this.configService.get<string>('STORAGE_S3_FORCE_PATH_STYLE') ?? 'true'
    )
      .trim()
      .toLowerCase();
    this.forcePathStyle =
      forcePathStyleRaw !== 'false' && forcePathStyleRaw !== '0';

    if (this.isConfigured()) {
      this.client = new S3Client({
        endpoint: this.endpoint,
        region: this.region,
        forcePathStyle: this.forcePathStyle,
        credentials: {
          accessKeyId: this.accessKeyId,
          secretAccessKey: this.secretAccessKey,
        },
      });
    } else {
      this.client = null;
      this.logger.warn(
        'Object Storage S3 no está completamente configurado; los endpoints de subida/limpieza responderán 503.',
      );
    }
  }

  isConfigured(): boolean {
    return Boolean(
      this.endpoint &&
        this.bucket &&
        this.accessKeyId &&
        this.secretAccessKey &&
        this.publicBaseUrl,
    );
  }

  private getClientOrThrow(): S3Client {
    if (!this.client || !this.isConfigured()) {
      throw new ServiceUnavailableException(
        'El servicio de almacenamiento de objetos no está configurado en el servidor.',
      );
    }
    return this.client;
  }

  async createPresignedUploadUrl(
    request: PresignedUploadRequest,
  ): Promise<PresignedUploadResult> {
    const client = this.getClientOrThrow();
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: request.objectKey,
      ContentType: request.contentType,
      ContentLength: request.contentLength,
    });

    const uploadUrl = await getSignedUrl(client, command, {
      expiresIn: request.expiresInSeconds,
      signableHeaders: new Set(['content-type', 'content-length']),
    });

    return {
      uploadUrl,
      bucket: this.bucket,
      objectKey: request.objectKey,
      expiresIn: request.expiresInSeconds,
    };
  }

  async getObject(objectKey: string): Promise<StoredObjectPayload | null> {
    const client = this.getClientOrThrow();
    try {
      const res = await client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );
      if (!res.Body) return null;
      const bytes = await res.Body.transformToByteArray();
      return {
        buffer: Buffer.from(bytes),
        contentType: res.ContentType || 'image/webp',
      };
    } catch (error) {
      const err = error as {
        name?: string;
        Code?: string;
        $metadata?: { httpStatusCode?: number };
      };
      if (
        err?.name === 'NoSuchKey' ||
        err?.Code === 'NoSuchKey' ||
        err?.$metadata?.httpStatusCode === 404
      ) {
        return null;
      }
      throw error;
    }
  }

  async deleteObject(objectKey: string): Promise<void> {
    const client = this.getClientOrThrow();
    await client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
      }),
    );
  }

  async deleteObjects(objectKeys: string[]): Promise<DeleteObjectsBatchResult> {
    const uniqueKeys = Array.from(
      new Set(objectKeys.map((k) => k.trim()).filter(Boolean)),
    );
    if (uniqueKeys.length === 0) {
      return { deleted: [], failed: [] };
    }

    this.getClientOrThrow();

    const deleted: string[] = [];
    const failed: string[] = [];

    for (const key of uniqueKeys) {
      try {
        await this.deleteObject(key);
        deleted.push(key);
      } catch (error) {
        this.logger.warn(
          `No se pudo eliminar el objeto "${key}" en storage: ${(error as Error).message}`,
        );
        failed.push(key);
      }
    }

    return { deleted, failed };
  }

  buildPublicUrl(objectKey: string): string {
    const trimmed = objectKey.trim();
    if (
      /^https?:\/\//i.test(trimmed) ||
      trimmed.toLowerCase().startsWith('data:image/')
    ) {
      return trimmed;
    }
    const cleanKey = trimmed.replace(/^\/+/, '');
    if (!this.publicBaseUrl) {
      return cleanKey;
    }
    return `${this.publicBaseUrl}/${cleanKey}`;
  }
}
