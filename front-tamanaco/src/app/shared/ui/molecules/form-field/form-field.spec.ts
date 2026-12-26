import { FormControl, Validators } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormField } from './form-field';

describe('FormField (SPEC-031)', () => {
  let fixture: ComponentFixture<FormField>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormField],
    }).compileComponents();
    fixture = TestBed.createComponent(FormField);
    fixture.componentRef.setInput('id', 'firstName');
    fixture.componentRef.setInput('label', 'Primer Nombre');
    fixture.componentRef.setInput('control', new FormControl('', [Validators.required]));
  });

  it('renders red asterisk when required is true and no (opcional) tag', () => {
    fixture.componentRef.setInput('required', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.required-mark')?.textContent?.trim()).toBe('*');
    expect(fixture.nativeElement.textContent).not.toContain('(opcional)');
  });

  it('does not render asterisk or (opcional) when required is false', () => {
    fixture.componentRef.setInput('required', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.required-mark')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('*');
    expect(fixture.nativeElement.textContent).not.toContain('(opcional)');
  });
});
