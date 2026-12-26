import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ErrorState } from './error-state';

describe('ErrorState (SPEC-030)', () => {
  let fixture: ComponentFixture<ErrorState>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ErrorState],
    }).compileComponents();
    fixture = TestBed.createComponent(ErrorState);
  });

  it('renders role=alert message and emits retry event', () => {
    const spy = vi.fn();
    fixture.componentRef.setInput('message', 'Error de red');
    fixture.componentInstance.retry.subscribe(spy);
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('Error de red');
    (alert.querySelector('button') as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('hides retry button in compact mode', () => {
    fixture.componentRef.setInput('message', 'Credenciales inválidas');
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });
});
