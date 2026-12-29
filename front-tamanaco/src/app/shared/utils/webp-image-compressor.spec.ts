import {
  calculateTargetDimensions,
  compressImageToWebp,
} from './webp-image-compressor';

describe('webp-image-compressor (SPEC-033)', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalImage = globalThis.Image;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-preview-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    globalThis.Image = originalImage;
    vi.restoreAllMocks();
  });

  it('calculates proportional target dimensions without upscaling', () => {
    expect(calculateTargetDimensions(2400, 1800, 1200)).toEqual({
      width: 1200,
      height: 900,
    });
    expect(calculateTargetDimensions(900, 1800, 1200)).toEqual({
      width: 600,
      height: 1200,
    });
    expect(calculateTargetDimensions(800, 600, 1200)).toEqual({
      width: 800,
      height: 600,
    });
  });

  it('rejects disallowed MIME types and oversized source files', async () => {
    const gifFile = new File(['abc'], 'anim.gif', { type: 'image/gif' });
    await expect(compressImageToWebp(gifFile)).rejects.toThrow(/Formato no permitido/i);

    const bigBytes = new Uint8Array(10 * 1024 * 1024 + 10);
    const bigFile = new File([bigBytes], 'big.jpg', { type: 'image/jpeg' });
    await expect(compressImageToWebp(bigFile)).rejects.toThrow(/10 MB/);
  });

  it('compresses valid image to WebP and revokes ObjectURL', async () => {
    globalThis.Image = class MockImage {
      naturalWidth = 2400;
      naturalHeight = 1600;
      width = 2400;
      height = 1600;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    } as unknown as typeof Image;

    const fakeCtx = { drawImage: vi.fn() };
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => fakeCtx),
      toBlob: vi.fn((cb: (b: Blob | null) => void, type: string) => {
        expect(type).toBe('image/webp');
        cb(new Blob(['webp-data'], { type: 'image/webp' }));
      }),
    };
    vi.spyOn(document, 'createElement').mockReturnValue(
      fakeCanvas as unknown as HTMLCanvasElement,
    );

    const input = new File(['raw-png'], 'photo.png', { type: 'image/png' });
    const result = await compressImageToWebp(input);

    expect(result.contentType).toBe('image/webp');
    expect(result.width).toBe(1200);
    expect(result.height).toBe(800);
    expect(fakeCtx.drawImage).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-preview-url');
  });

  it('fails clearly without returning raw file when browser lacks WebP encoding', async () => {
    globalThis.Image = class MockImage {
      naturalWidth = 800;
      naturalHeight = 600;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    } as unknown as typeof Image;

    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ drawImage: vi.fn() })),
      toBlob: vi.fn((cb: (b: Blob | null) => void) => {
        // Browsers without WebP encoder fall back to image/png
        cb(new Blob(['png-fallback'], { type: 'image/png' }));
      }),
    };
    vi.spyOn(document, 'createElement').mockReturnValue(
      fakeCanvas as unknown as HTMLCanvasElement,
    );

    const input = new File(['raw-jpg'], 'photo.jpg', { type: 'image/jpeg' });
    await expect(compressImageToWebp(input)).rejects.toThrow(
      /no soporta codificación WebP/i,
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-preview-url');
  });
});
