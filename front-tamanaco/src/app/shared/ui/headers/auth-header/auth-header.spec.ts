import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthHeader } from './auth-header';

describe('AuthHeader (SPEC-030)', () => {
  let component: AuthHeader;
  let fixture: ComponentFixture<AuthHeader>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuthHeader],
    }).compileComponents();

    fixture = TestBed.createComponent(AuthHeader);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create with official logo and unified institutional branding', () => {
    expect(component).toBeTruthy();
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('/images/logos/tamanaco-logo.webp');
    expect(fixture.nativeElement.textContent).toContain('Tamanaco Asociación Deportiva');
    expect(fixture.nativeElement.textContent).not.toContain('LIGA DE TENIS');
  });
});
