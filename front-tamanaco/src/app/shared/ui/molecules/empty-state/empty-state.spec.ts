import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EmptyState } from './empty-state';

describe('EmptyState (SPEC-030)', () => {
  let fixture: ComponentFixture<EmptyState>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmptyState],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(EmptyState);
  });

  it('renders icon, title, description, and emits action on button click', () => {
    const spy = vi.fn();
    fixture.componentRef.setInput('icon', 'users');
    fixture.componentRef.setInput('title', 'Sin resultados');
    fixture.componentRef.setInput('description', 'Prueba otro filtro.');
    fixture.componentRef.setInput('actionLabel', 'Limpiar');
    fixture.componentInstance.action.subscribe(spy);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Sin resultados');
    expect(text).toContain('Prueba otro filtro.');
    expect(fixture.nativeElement.querySelector('app-icon svg')).toBeTruthy();

    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
