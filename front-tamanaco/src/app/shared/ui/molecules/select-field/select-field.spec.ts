import { FormControl } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SelectField } from './select-field';

describe('SelectField (SPEC-031)', () => {
  let fixture: ComponentFixture<SelectField>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SelectField],
    }).compileComponents();
    fixture = TestBed.createComponent(SelectField);
    fixture.componentRef.setInput('id', 'sex');
    fixture.componentRef.setInput('label', 'Sexo');
    fixture.componentRef.setInput('control', new FormControl(''));
    fixture.componentRef.setInput('options', [{ label: 'Masculino', value: 'M' }]);
  });

  it('renders without red asterisk when required is true', () => {
    fixture.componentRef.setInput('required', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.required-mark')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('*');
  });

  it('renders (opcional) only when optional is true', () => {
    fixture.componentRef.setInput('optional', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.optional-tag')?.textContent?.trim()).toBe('(opcional)');
  });
});
