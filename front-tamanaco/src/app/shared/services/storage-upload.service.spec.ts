import { HttpEventType, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, lastValueFrom, toArray } from 'rxjs';
import { StorageUploadService } from './storage-upload.service';

describe('StorageUploadService (SPEC-033)', () => {
  let service: StorageUploadService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([
            (req, next) =>
              next(
                req.clone({
                  setHeaders: { Authorization: 'Bearer fake-jwt-token' },
                }),
              ),
          ]),
        ),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(StorageUploadService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('uses authenticated HttpClient for POST /storage/presign-upload', async () => {
    const promise = firstValueFrom(
      service.presignUpload({
        purpose: 'player-photo',
        contentType: 'image/webp',
        fileSize: 2048,
      }),
    );

    const req = httpMock.expectOne((r) => r.url.endsWith('/storage/presign-upload'));
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Authorization')).toBe('Bearer fake-jwt-token');
    req.flush({
      mediaKey: 1,
      objectKey: 'players/uuid.webp',
      uploadUrl: 'https://nos.example.com/presigned',
      publicUrl: 'https://cdn.example.com/players/uuid.webp',
      contentType: 'image/webp',
      expiresIn: 300,
    });

    const res = await promise;
    expect(res.objectKey).toBe('players/uuid.webp');
  });

  it('uses raw HttpBackend WITHOUT Authorization header for direct NOS PUT and reports progress', async () => {
    const blob = new Blob(['webp-binary'], { type: 'image/webp' });
    const promise = lastValueFrom(
      service
        .uploadBlobToPresignedUrl(
          'https://nos.example.com/presigned-put',
          blob,
          'image/webp',
        )
        .pipe(toArray()),
    );

    const req = httpMock.expectOne('https://nos.example.com/presigned-put');
    expect(req.request.method).toBe('PUT');
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.headers.get('Content-Type')).toBe('image/webp');

    req.event({ type: HttpEventType.UploadProgress, loaded: 5, total: 10 });
    req.flush('', { status: 200, statusText: 'OK' });

    const events = await promise;
    expect(events[0]).toEqual({ progress: 50, done: false });
    expect(events[events.length - 1]).toEqual({ progress: 100, done: true });
  });
});
