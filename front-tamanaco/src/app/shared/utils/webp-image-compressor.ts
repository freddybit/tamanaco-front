export interface WebpCompressionOptions {
  maxDimension?: number;
  quality?: number;
  maxSourceBytes?: number;
  maxOutputBytes?: number;
  allowedMimeTypes?: readonly string[];
}

export interface WebpCompressionResult {
  blob: Blob;
  contentType: 'image/webp';
  size: number;
  width: number;
  height: number;
  originalSize: number;
}

export const DEFAULT_ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const DEFAULT_MAX_DIMENSION = 1200;
export const DEFAULT_WEBP_QUALITY = 0.8;
export const DEFAULT_MAX_SOURCE_BYTES = 10 * 1024 * 1024; // 10 MB
export const DEFAULT_MAX_OUTPUT_BYTES = 2 * 1024 * 1024; // 2 MB

export async function compressImageToWebp(
  file: File,
  options: WebpCompressionOptions = {},
): Promise<WebpCompressionResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error(
      'La compresión de imágenes solo está disponible en el navegador.',
    );
  }

  const allowedTypes = options.allowedMimeTypes ?? DEFAULT_ALLOWED_IMAGE_MIMES;
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const quality = options.quality ?? DEFAULT_WEBP_QUALITY;
  const maxSourceBytes = options.maxSourceBytes ?? DEFAULT_MAX_SOURCE_BYTES;
  const maxOutputBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;

  const normalizedType = (file.type || '').toLowerCase();
  if (!allowedTypes.includes(normalizedType)) {
    throw new Error(
      'Formato no permitido. Usa únicamente imágenes .JPG, .PNG o .WebP.',
    );
  }

  if (file.size <= 0) {
    throw new Error('El archivo seleccionado está vacío.');
  }

  if (file.size > maxSourceBytes) {
    const maxMb = Math.round(maxSourceBytes / (1024 * 1024));
    throw new Error(
      `La imagen supera el peso máximo de origen (${maxMb} MB).`,
    );
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const { width, height } = calculateTargetDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      maxDimension,
    );

    if (width <= 0 || height <= 0) {
      throw new Error('No se pudieron determinar las dimensiones de la imagen.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error(
        'No se pudo inicializar el procesador gráfico para comprimir a WebP.',
      );
    }

    ctx.drawImage(img, 0, 0, width, height);

    const blob = await canvasToWebpBlob(canvas, quality);
    if (!blob || blob.type !== 'image/webp') {
      throw new Error(
        'Tu navegador no soporta codificación WebP. Intenta con un navegador actualizado (Chrome, Edge, Firefox o Safari). No se subió el archivo original.',
      );
    }

    if (blob.size > maxOutputBytes) {
      const maxOutMb = Math.round((maxOutputBytes / (1024 * 1024)) * 10) / 10;
      throw new Error(
        `La imagen comprimida sigue superando el límite permitido (${maxOutMb} MB). Intenta con una foto más liviana.`,
      );
    }

    return {
      blob,
      contentType: 'image/webp',
      size: blob.size,
      width,
      height,
      originalSize: file.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function calculateTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxDimension: number,
): { width: number; height: number } {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return { width: 0, height: 0 };
  }
  const longest = Math.max(sourceWidth, sourceHeight);
  if (longest <= maxDimension) {
    return { width: sourceWidth, height: sourceHeight };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    img.src = src;
  });
}

function canvasToWebpBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/webp', quality);
    } catch {
      reject(
        new Error(
          'Falló la compresión a WebP en el navegador. No se subió el archivo original.',
        ),
      );
    }
  });
}
