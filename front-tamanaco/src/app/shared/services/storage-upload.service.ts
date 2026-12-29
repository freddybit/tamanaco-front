import { HttpBackend, HttpClient, HttpEventType, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { filter, from, map, Observable, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  compressImageToWebp,
  WebpCompressionOptions,
} from '../utils/webp-image-compressor';

export type MediaUploadPurpose =
  | 'player-photo'
  | 'club-logo'
  | 'tournament-cover'
  | 'tournament-logo'
  | 'tournament-banner'
  | 'tournament-sponsor';

export interface PresignUploadRequest {
  purpose: MediaUploadPurpose;
  contentType: 'image/webp';
  fileSize: number;
}

export interface PresignUploadResponse {
  mediaKey: number;
  objectKey: string;
  uploadUrl: string;
  publicUrl: string;
  contentType: 'image/webp';
  expiresIn: number;
}

export interface UploadProgressEvent {
  stage: 'compressing' | 'uploading' | 'done';
  progress: number;
  objectKey?: string;
  publicUrl?: string;
}

@Injectable({ providedIn: 'root' })
export class StorageUploadService {
  private readonly http = inject(HttpClient);
  private readonly rawHttp = new HttpClient(inject(HttpBackend));
  private readonly apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');

  presignUpload(request: PresignUploadRequest): Observable<PresignUploadResponse> {
    return this.http.post<PresignUploadResponse>(
      `${this.apiBaseUrl}/storage/presign-upload`,
      request,
    );
  }

  extractManagedObjectKey(urlOrKey: string | null | undefined): string | null {
    if (!urlOrKey) return null;
    const trimmed = urlOrKey.trim();
    if (!trimmed || trimmed.startsWith('/') || trimmed.toLowerCase().startsWith('data:')) {
      return null;
    }
    const clean = trimmed.split(/[?#]/)[0];
    const match = clean.match(
      /((?:players|clubs|tournaments\/(?:logos|banners|sponsors)|tournaments)\/[^?#]+)$/i,
    );
    return match ? match[1] : null;
  }

  getMediaBlob(objectKey: string): Observable<Blob> {
    return this.http.get(`${this.apiBaseUrl}/storage/media`, {
      params: { key: objectKey },
      responseType: 'blob',
    });
  }

  uploadBlobToPresignedUrl(
    uploadUrl: string,
    blob: Blob,
    contentType: 'image/webp',
  ): Observable<{ progress: number; done: boolean }> {
    const headers = new HttpHeaders({
      'Content-Type': contentType,
    });

    return this.rawHttp
      .put(uploadUrl, blob, {
        headers,
        reportProgress: true,
        observe: 'events',
        responseType: 'text',
      })
      .pipe(
        filter(
          (event) =>
            event.type === HttpEventType.UploadProgress ||
            event.type === HttpEventType.Response,
        ),
        map((event) => {
          if (event.type === HttpEventType.UploadProgress) {
            const total = event.total ?? blob.size;
            const progress = total > 0 ? Math.min(99, Math.round((event.loaded / total) * 100)) : 50;
            return { progress, done: false };
          }
          return { progress: 100, done: true };
        }),
      );
  }

  compressAndUpload(
    file: File,
    purpose: MediaUploadPurpose,
    options?: WebpCompressionOptions,
  ): Observable<UploadProgressEvent> {
    return from(compressImageToWebp(file, options)).pipe(
      switchMap((compressed) =>
        this.presignUpload({
          purpose,
          contentType: compressed.contentType,
          fileSize: compressed.size,
        }).pipe(
          switchMap((presign) =>
            this.uploadBlobToPresignedUrl(
              presign.uploadUrl,
              compressed.blob,
              compressed.contentType,
            ).pipe(
              map((evt) => ({
                stage: evt.done ? ('done' as const) : ('uploading' as const),
                progress: evt.progress,
                objectKey: evt.done ? presign.objectKey : undefined,
                publicUrl: evt.done ? presign.publicUrl : undefined,
              })),
            ),
          ),
        ),
      ),
    );
  }
}
