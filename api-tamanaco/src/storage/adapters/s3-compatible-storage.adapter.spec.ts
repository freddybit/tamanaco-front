import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3CompatibleStorageAdapter } from './s3-compatible-storage.adapter';

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest
    .fn()
    .mockResolvedValue('https://nos.example.com/signed-put-url?sig=abc'),
}));

describe('S3CompatibleStorageAdapter (SPEC-033)', () => {
  const makeConfig = (overrides: Record<string, string | undefined> = {}) => {
    const values: Record<string, string | undefined> = {
      STORAGE_S3_ENDPOINT: 'https://nos.example.com',
      STORAGE_S3_REGION: 'us-east-1',
      STORAGE_S3_BUCKET: 'tamanaco-media',
      STORAGE_S3_ACCESS_KEY_ID: 'test-key-id',
      STORAGE_S3_SECRET_ACCESS_KEY: 'test-secret',
      STORAGE_S3_FORCE_PATH_STYLE: 'true',
      STORAGE_PUBLIC_BASE_URL: 'https://cdn.tamanaco.test/',
      ...overrides,
    };
    return {
      get: jest.fn((key: string) => values[key]),
    } as unknown as ConfigService;
  };

  it('reports configured when all required env vars exist and builds clean public URLs', () => {
    const adapter = new S3CompatibleStorageAdapter(makeConfig());
    expect(adapter.isConfigured()).toBe(true);
    expect(adapter.bucket).toBe('tamanaco-media');
    expect(adapter.buildPublicUrl('/players/abc.webp')).toBe(
      'https://cdn.tamanaco.test/players/abc.webp',
    );
    expect(adapter.buildPublicUrl('https://legacy.host/photo.png')).toBe(
      'https://legacy.host/photo.png',
    );
    expect(adapter.buildPublicUrl('data:image/png;base64,xyz')).toBe(
      'data:image/png;base64,xyz',
    );
  });

  it('throws 503 ServiceUnavailableException when missing config', async () => {
    const adapter = new S3CompatibleStorageAdapter(
      makeConfig({ STORAGE_S3_SECRET_ACCESS_KEY: '' }),
    );
    expect(adapter.isConfigured()).toBe(false);
    await expect(
      adapter.createPresignedUploadUrl({
        objectKey: 'players/a.webp',
        contentType: 'image/webp',
        contentLength: 1024,
        expiresInSeconds: 300,
      }),
    ).rejects.toThrow(ServiceUnavailableException);

    await expect(
      adapter.deleteObjects(['players/a.webp']),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('signs PUT URL with ContentType and ContentLength headers', async () => {
    const { getSignedUrl } = jest.requireMock('@aws-sdk/s3-request-presigner');
    const adapter = new S3CompatibleStorageAdapter(makeConfig());

    const result = await adapter.createPresignedUploadUrl({
      objectKey: 'players/uuid-1.webp',
      contentType: 'image/webp',
      contentLength: 4096,
      expiresInSeconds: 300,
    });

    expect(result).toEqual({
      uploadUrl: 'https://nos.example.com/signed-put-url?sig=abc',
      bucket: 'tamanaco-media',
      objectKey: 'players/uuid-1.webp',
      expiresIn: 300,
    });
    expect(getSignedUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        input: expect.objectContaining({
          Bucket: 'tamanaco-media',
          Key: 'players/uuid-1.webp',
          ContentType: 'image/webp',
          ContentLength: 4096,
        }),
      }),
      expect.objectContaining({
        expiresIn: 300,
        signableHeaders: expect.any(Set),
      }),
    );
  });

  it('deleteObjects reports deleted and failed keys without throwing on partial errors', async () => {
    const adapter = new S3CompatibleStorageAdapter(makeConfig());
    const deleteSpy = jest
      .spyOn(adapter, 'deleteObject')
      .mockImplementation(async (key: string) => {
        if (key === 'players/fail.webp') {
          throw new Error('NOS timeout');
        }
      });

    const result = await adapter.deleteObjects([
      'players/ok.webp',
      'players/fail.webp',
      'players/ok.webp',
    ]);

    expect(deleteSpy).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      deleted: ['players/ok.webp'],
      failed: ['players/fail.webp'],
    });
  });
});
