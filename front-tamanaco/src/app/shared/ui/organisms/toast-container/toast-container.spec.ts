import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastService } from '../../../services/toast.service';
import { ToastContainer } from './toast-container';

describe('ToastContainer (SPEC-030)', () => {
  let fixture: ComponentFixture<ToastContainer>;
  let toastService: ToastService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToastContainer],
    }).compileComponents();
    fixture = TestBed.createComponent(ToastContainer);
    toastService = TestBed.inject(ToastService);
    toastService.clear();
  });

  afterEach(() => toastService.clear());

  it('renders toast items and dismisses on close button click', () => {
    toastService.success('Operación completada', 'Listo', 0);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Listo');
    expect(text).toContain('Operación completada');

    (fixture.nativeElement.querySelector('.toast-close') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.toast-item').length).toBe(0);
  });
});
