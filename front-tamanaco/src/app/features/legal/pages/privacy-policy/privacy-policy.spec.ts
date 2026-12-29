import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PrivacyPolicy } from './privacy-policy';

describe('PrivacyPolicy (SPEC-038)', () => {
  let fixture: ComponentFixture<PrivacyPolicy>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PrivacyPolicy],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(PrivacyPolicy);
    fixture.detectChanges();
  });

  it('renders institutional privacy disclosures, contact email, providers and LOPNNA reference', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Política de Privacidad y Protección de Datos');
    expect(text).toContain('Tamanaco Asociación Deportiva');
    expect(text).toContain('tamanaco.ven@gmail.com');
    expect(text).toContain('Neon');
    expect(text).toContain('Google Cloud Run');
    expect(text).toContain('Vercel');
    expect(text).toContain('localStorage');
    expect(text).toContain('LOPNNA');
    expect(text).toContain('flyers');
  });
});
