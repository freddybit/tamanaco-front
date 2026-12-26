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

  it('creates and displays (opcional) when marked optional', () => {
    fixture.componentRef.setInput('optional', true);
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.optional-tag')?.textContent?.trim()).toBe('(opcional)');
  });
});
