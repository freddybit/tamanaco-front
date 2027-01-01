import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { AppIcon } from '../../atoms/app-icon/app-icon';

export type ImageUploadStatus = 'idle' | 'compressing' | 'uploading' | 'done' | 'error';

@Component({
  selector: 'image-upload-field',
  standalone: true,
  imports: [AppIcon],
  templateUrl: './image-upload-field.html',
  styleUrl: './image-upload-field.css',
})
export class ImageUploadField {
  private readonly destroyRef = inject(DestroyRef);

  readonly id = input.required<string>();
  readonly label = input.required<string>();
  readonly required = input<boolean>(false);
  readonly initialPreview = input<string | null>(null);
  readonly status = input<ImageUploadStatus>('idle');
  readonly progress = input<number>(0);
  readonly externalError = input<string | null>(null);
  readonly disabled = input<boolean>(false);
  readonly accept = input<string>('image/jpeg,image/png,image/webp');

  readonly fileSelected = output<File>();
  readonly fileRemoved = output<void>();

  readonly localPreviewUrl = signal<string | null>(null);
  readonly isDragging = signal<boolean>(false);
  readonly localError = signal<string | null>(null);

  private readonly allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  private lastInitialPreview: string | null | undefined;

  readonly displayedPreview = computed(() =>
    this.status() === 'error'
      ? this.initialPreview()
      : this.localPreviewUrl() || this.initialPreview(),
  );
  readonly displayedError = computed(() => this.externalError() || this.localError());
  readonly isBusy = computed(
    () => this.status() === 'compressing' || this.status() === 'uploading',
  );
  readonly statusLabel = computed(() => {
    switch (this.status()) {
      case 'compressing':
        return 'Optimizando imagen a WebP...';
      case 'uploading':
        return `Subiendo imagen... ${this.progress()}%`;
      case 'done':
        return 'Imagen lista (WebP)';
      default:
        return '';
    }
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.revokeLocalPreview());

    effect(() => {
      const currentStatus = this.status();
      if (currentStatus === 'error') {
        this.revokeLocalPreview();
      }
    });

    effect(() => {
      const preview = this.initialPreview();
      if (this.lastInitialPreview !== undefined && preview !== this.lastInitialPreview) {
        this.revokeLocalPreview();
      }
      this.lastInitialPreview = preview;
    });
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.disabled() || this.isBusy()) return;
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
    if (this.disabled() || this.isBusy()) return;

    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.processFile(event.dataTransfer.files[0]);
    }
  }

  onFileChange(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    if (inputEl.files && inputEl.files.length > 0) {
      this.processFile(inputEl.files[0]);
    }
    inputEl.value = '';
  }

  openPicker(fileInput: HTMLInputElement): void {
    if (this.disabled() || this.isBusy()) return;
    fileInput.click();
  }

  onDropzoneKeydown(event: Event, fileInput: HTMLInputElement): void {
    event.preventDefault();
    this.openPicker(fileInput);
  }

  removeImage(event: Event): void {
    event.stopPropagation();
    if (this.disabled() || this.isBusy()) return;
    this.revokeLocalPreview();
    this.localError.set(null);
    this.fileRemoved.emit();
  }

  private processFile(file: File): void {
    const normalizedType = (file.type || '').toLowerCase();
    if (!this.allowedTypes.includes(normalizedType)) {
      this.localError.set(
        'Formato no permitido. Usa únicamente imágenes .JPG, .PNG o .WebP.',
      );
      return;
    }

    if (file.size <= 0) {
      this.localError.set('El archivo seleccionado está vacío.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      this.localError.set('La imagen supera el peso máximo de origen (10 MB).');
      return;
    }

    this.localError.set(null);

    if (typeof window !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      this.revokeLocalPreview();
      this.localPreviewUrl.set(URL.createObjectURL(file));
    }

    this.fileSelected.emit(file);
  }

  private revokeLocalPreview(): void {
    const current = this.localPreviewUrl();
    if (current && typeof URL !== 'undefined' && current.startsWith('blob:')) {
      URL.revokeObjectURL(current);
    }
    this.localPreviewUrl.set(null);
  }
}
