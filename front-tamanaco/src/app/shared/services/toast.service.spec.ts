import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('ToastService (SPEC-030)', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
    service.clear();
  });

  afterEach(() => {
    service.clear();
    vi.useRealTimers();
  });

  it('adds, caps at 4 toasts, and auto-dismisses after timeout', () => {
    service.success('Uno');
    service.info('Dos');
    service.warning('Tres');
    service.error('Cuatro');
    service.success('Cinco');

    expect(service.toasts().length).toBe(4);
    expect(service.toasts()[0].message).toBe('Dos');

    vi.advanceTimersByTime(4500);
    expect(service.toasts().some((t) => t.kind === 'success')).toBe(false);
    expect(service.toasts().some((t) => t.kind === 'error')).toBe(true);

    vi.advanceTimersByTime(2000);
    expect(service.toasts().length).toBe(0);
  });

  it('dismisses manually and ignores empty messages', () => {
    expect(service.success('   ')).toBe(-1);
    const id = service.info('Guardado');
    expect(service.toasts().length).toBe(1);
    service.dismiss(id);
    expect(service.toasts().length).toBe(0);
  });
});
