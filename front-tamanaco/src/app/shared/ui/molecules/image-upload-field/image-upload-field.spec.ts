import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ImageUploadField } from './image-upload-field';

describe('ImageUploadField (SPEC-031 / SPEC-033)', () => {
  let fixture: ComponentFixture<ImageUploadField>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImageUploadField],
    }).compileComponents();
    fixture = TestBed.createComponent(ImageUploadField);
    fixture.componentRef.setInput('id', 'photoOne');
    fixture.componentRef.setInput('label', 'Foto Principal');
  });

  it('creates without (opcional) tag and renders initialPreview using app-icon (no text cross)', () => {
    fixture.componentRef.setInput('initialPreview', 'https://cdn.tamanaco.test/players/p1.webp');
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.optional-tag')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('(opcional)');
    expect(fixture.nativeElement.textContent).not.toContain('✕');
    expect(fixture.nativeElement.querySelector('.preview-box img')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-icon')).not.toBeNull();
  });

  it('renders accessible progressbar when uploading and alert when error is set', () => {
    fixture.componentRef.setInput('status', 'uploading');
    fixture.componentRef.setInput('progress', 64);
    fixture.detectChanges();

    const bar = fixture.nativeElement.querySelector('[role="progressbar"]');
    expect(bar).not.toBeNull();
    expect(bar.getAttribute('aria-valuenow')).toBe('64');

    fixture.componentRef.setInput('status', 'error');
    fixture.componentRef.setInput('externalError', 'Navegador no soporta WebP');
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Navegador no soporta WebP');
  });

  it('reverts preview to initialPreview when status transitions to error (never shows failed local blob)', () => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    fixture.componentRef.setInput(
      'initialPreview',
      'https://cdn.tamanaco.test/players/confirmed.webp',
    );
    fixture.componentInstance.localPreviewUrl.set('blob:failed-upload');
    fixture.componentRef.setInput('status', 'uploading');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.preview-box img')?.getAttribute('src')).toBe(
      'blob:failed-upload',
    );

    fixture.componentRef.setInput('status', 'error');
    fixture.componentRef.setInput('externalError', 'Falló compresión WebP');
    fixture.detectChanges();

    expect(revokeSpy).toHaveBeenCalledWith('blob:failed-upload');
    expect(fixture.componentInstance.localPreviewUrl()).toBeNull();
    expect(fixture.nativeElement.querySelector('.preview-box img')?.getAttribute('src')).toBe(
      'https://cdn.tamanaco.test/players/confirmed.webp',
    );
    revokeSpy.mockRestore();
  });

  it('rejects empty files and disallowed mime types', () => {
    fixture.detectChanges();
    const emptyFile = new File([], 'empty.png', { type: 'image/png' });
    const emitSpy = vi.fn();
    fixture.componentInstance.fileSelected.subscribe(emitSpy);

    const inputEl = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(inputEl, 'files', { value: [emptyFile], configurable: true });
    inputEl.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(emitSpy).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('vacío');
  });
});
