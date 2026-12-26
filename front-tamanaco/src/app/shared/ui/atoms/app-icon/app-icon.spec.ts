import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppIcon } from './app-icon';
import { ICON_REGISTRY, IconName } from './icon-registry';

describe('AppIcon (SPEC-030)', () => {
  let fixture: ComponentFixture<AppIcon>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppIcon],
    }).compileComponents();
    fixture = TestBed.createComponent(AppIcon);
  });

  it('renders Lucide SVG attributes with currentColor and stroke-width 2', () => {
    fixture.componentRef.setInput('name', 'trophy');
    fixture.componentRef.setInput('size', 20);
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    expect(svg).toBeTruthy();
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(svg.getAttribute('stroke-width')).toBe('2');
    expect(svg.getAttribute('stroke-linecap')).toBe('round');
    expect(svg.getAttribute('stroke-linejoin')).toBe('round');
    expect(svg.getAttribute('width')).toBe('20');
    expect(svg.getAttribute('height')).toBe('20');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.children.length).toBe(ICON_REGISTRY.trophy.length);
  });

  it('sets role="img" and aria-label when ariaLabel is provided', () => {
    fixture.componentRef.setInput('name', 'search');
    fixture.componentRef.setInput('ariaLabel', 'Buscar');
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Buscar');
    expect(svg.getAttribute('aria-hidden')).toBeNull();
  });

  it('renders primitives for every registered icon without errors', () => {
    const names = Object.keys(ICON_REGISTRY) as IconName[];
    expect(names.length).toBeGreaterThanOrEqual(41);
    for (const iconName of names) {
      fixture.componentRef.setInput('name', iconName);
      fixture.detectChanges();
      const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
      expect(svg.children.length).toBeGreaterThan(0);
    }
  });
});
