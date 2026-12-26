import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ImageUploadField } from './image-upload-field';

describe('ImageUploadField (SPEC-031)', () => {
  let fixture: ComponentFixture<ImageUploadField>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImageUploadField],
    }).compileComponents();
    fixture = TestBed.createComponent(ImageUploadField);
    fixture.componentRef.setInput('id', 'photoOne');
    fixture.componentRef.setInput('label', 'Foto Principal');
  });

  it('creates without (opcional) tag and renders initialPreview when provided', () => {
    fixture.componentRef.setInput('initialPreview', 'data:image/png;base64,abc');
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.optional-tag')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('(opcional)');
    expect(fixture.nativeElement.querySelector('.preview-box img')).not.toBeNull();
  });
});
