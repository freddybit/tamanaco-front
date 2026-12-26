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

  it('does not render red asterisk for required fields', () => {
    fixture.componentRef.setInput('required', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.required-mark')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('*');
    expect(fixture.nativeElement.textContent).not.toContain('(opcional)');
  });

  it('renders discrete (opcional) tag only when optional is true', () => {
    fixture.componentRef.setInput('optional', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.optional-tag')?.textContent?.trim()).toBe('(opcional)');
  });
});
