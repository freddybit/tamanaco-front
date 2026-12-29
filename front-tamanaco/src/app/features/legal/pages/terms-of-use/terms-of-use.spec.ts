import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TermsOfUse } from './terms-of-use';

describe('TermsOfUse (SPEC-038)', () => {
  let fixture: ComponentFixture<TermsOfUse>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TermsOfUse],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(TermsOfUse);
    fixture.detectChanges();
  });

  it('renders terms of use with official contact email, roles and minors clause', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Términos y Condiciones de Uso');
    expect(text).toContain('Tamanaco Asociación Deportiva');
    expect(text).toContain('tamanaco.ven@gmail.com');
    expect(text).toContain('PLAYER');
    expect(text).toContain('LOPNNA');
    expect(text).toContain('flyers');
  });
});
