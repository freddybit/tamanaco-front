import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppSkeleton } from './app-skeleton';

describe('AppSkeleton (SPEC-030)', () => {
  let fixture: ComponentFixture<AppSkeleton>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppSkeleton],
    }).compileComponents();
    fixture = TestBed.createComponent(AppSkeleton);
  });

  it('renders accessible loading status for table variant by default', () => {
    fixture.componentRef.setInput('rows', 4);
    fixture.componentRef.setInput('columns', 3);
    fixture.detectChanges();

    const wrap = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(wrap.getAttribute('aria-busy')).toBe('true');
    const rows = fixture.nativeElement.querySelectorAll('.skel-table-row');
    expect(rows.length).toBe(5);
  });

  it('renders kpi and detail variants', () => {
    fixture.componentRef.setInput('variant', 'kpi');
    fixture.componentRef.setInput('count', 3);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.skel-kpi-card').length).toBe(3);

    fixture.componentRef.setInput('variant', 'detail');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.skel-hero')).toBeTruthy();
  });
});
