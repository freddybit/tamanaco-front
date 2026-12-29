export const OBJECT_STORAGE_PORT = Symbol('OBJECT_STORAGE_PORT');

export interface PresignedUploadRequest {
  objectKey: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds: number;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  bucket: string;
  objectKey: string;
  expiresIn: number;
}

export interface DeleteObjectsBatchResult {
  deleted: string[];
  failed: string[];
}

export interface ObjectStoragePort {
  readonly bucket: string;
  isConfigured(): boolean;
  createPresignedUploadUrl(
    request: PresignedUploadRequest,
  ): Promise<PresignedUploadResult>;
  deleteObject(objectKey: string): Promise<void>;
  deleteObjects(objectKeys: string[]): Promise<DeleteObjectsBatchResult>;
  buildPublicUrl(objectKey: string): string;
}
